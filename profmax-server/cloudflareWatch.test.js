const test = require('node:test');
const assert = require('node:assert/strict');
const { start, fetchEvents, summarize, ENDPOINT, LAG_MS } = require('./cloudflareWatch');

const event = (over = {}) => ({
  action: 'block',
  clientCountryName: 'NL',
  clientIP: '5.6.7.8',
  clientRequestPath: '/api/auth/login',
  datetime: '2026-09-14T18:00:00Z',
  source: 'firewallManaged',
  ...over,
});

const ENV = { CLOUDFLARE_API_TOKEN: 'secret-token', CLOUDFLARE_ZONE_ID: 'zone123', CF_ALERT_MIN_EVENTS: '3' };

test('запит іде на GraphQL Cloudflare з токеном у заголовку й часовим вікном', async () => {
  const calls = [];
  const http = {
    post: async (url, body, options) => {
      calls.push({ url, body, options });
      return { data: { data: { viewer: { zones: [{ firewallEventsAdaptive: [event()] }] } } } };
    },
  };
  const events = await fetchEvents({
    since: new Date('2026-09-14T18:00:00Z'),
    until: new Date('2026-09-14T18:05:00Z'),
    token: 'secret-token',
    zoneTag: 'zone123',
    http,
  });

  assert.equal(events.length, 1);
  assert.equal(calls[0].url, ENDPOINT);
  assert.equal(calls[0].options.headers.Authorization, 'Bearer secret-token');
  assert.deepEqual(calls[0].body.variables, {
    zoneTag: 'zone123',
    filter: { datetime_geq: '2026-09-14T18:00:00.000Z', datetime_leq: '2026-09-14T18:05:00.000Z' },
  });
  assert.match(calls[0].body.query, /firewallEventsAdaptive/);
});

test('помилка GraphQL стає винятком із текстом Cloudflare', async () => {
  const http = { post: async () => ({ data: { errors: [{ message: 'zone does not have access to the path' }] } }) };
  await assert.rejects(
    fetchEvents({ since: new Date(0), until: new Date(1), token: 't', zoneTag: 'z', http }),
    (err) => err.cloudflare === true && /does not have access/.test(err.message),
  );
});

test('зведення: дії, найактивніші IP і шляхи — за кількістю', () => {
  const events = [
    event(),
    event(),
    event({ clientIP: '1.2.3.4', clientCountryName: 'RU', clientRequestPath: '/wp-login.php', action: 'managed_challenge', source: 'botFight' }),
  ];
  const from = Date.parse('2026-09-14T18:00:00Z');
  const text = summarize(events, { from, to: from + 5 * 60000 });

  assert.match(text, /^Cloudflare: 3 подій безпеки за 5 хв/);
  assert.match(text, /заблоковано 2 · перевірка 1/);
  assert.match(text, /• 5\.6\.7\.8 \(NL\) — 2\n\s+• 1\.2\.3\.4 \(RU\) — 1/);
  assert.match(text, /• \/api\/auth\/login — 2/);
  assert.match(text, /WAF \(керовані правила\) 2 · Bot Fight Mode 1/);
  // Київський час, а не UTC: 18:00 UTC у вересні — це 21:00 за Києвом.
  assert.match(text, /21:00–21:05 за Києвом/);
});

test('без токена чи зони нагляд не запускається', () => {
  assert.equal(start({ env: {}, requireTelegram: false, schedule: false }), null);
  assert.equal(start({ env: { CLOUDFLARE_API_TOKEN: 't' }, requireTelegram: false, schedule: false }), null);
});

/** Фальшивий Cloudflare: віддає лише ті події, що потрапили в запитане вікно. */
function fakeCloudflare(store, windows = []) {
  return {
    post: async (url, body) => {
      const { datetime_geq: geq, datetime_leq: leq } = body.variables.filter;
      windows.push({ geq, leq });
      const events = store.filter((e) => e.datetime >= geq && e.datetime <= leq);
      return { data: { data: { viewer: { zones: [{ firewallEventsAdaptive: events }] } } } };
    },
  };
}

const at = (iso) => event({ datetime: new Date(iso).toISOString() });

test('пачка на межі старих 5-хвилинних вікон не губиться (ковзне вікно)', async () => {
  // Той самий випадок, що наживо 21.09.2026: 25 блокувань за 20 секунд.
  // У нерухомих вікнах 18:50–18:55 і 18:55–19:00 вони ділилися 12 + 13
  // і не досягали порога 20 жодного разу.
  const store = [];
  for (let i = 0; i < 25; i++) store.push(at(Date.parse('2026-09-21T18:54:58Z') + i * 800));
  let clock = Date.parse('2026-09-21T18:50:00Z');
  const alerts = [];
  const watch = start({
    env: { ...ENV, CF_ALERT_MIN_EVENTS: '20' },
    now: () => clock,
    http: fakeCloudflare(store),
    alert: async (key, text) => alerts.push({ key, text }),
    requireTelegram: false,
    schedule: false,
  });

  // Щохвилинні запити протягом 15 хвилин.
  for (let i = 0; i < 15; i++) {
    clock += 60 * 1000;
    await watch.tick();
  }
  assert.equal(alerts.length, 1, 'рівно одне сповіщення на всю пачку');
  assert.match(alerts[0].text, /^Cloudflare: 25 подій безпеки/);
});

test('одну атаку не повідомляємо щохвилини, а нову — повідомляємо', async () => {
  const store = [];
  for (let i = 0; i < 5; i++) store.push(at(Date.parse('2026-09-14T18:00:10Z') + i * 1000));
  let clock = Date.parse('2026-09-14T18:00:00Z');
  const alerts = [];
  const watch = start({
    env: ENV, // поріг 3
    now: () => clock,
    http: fakeCloudflare(store),
    alert: async (key, text) => alerts.push({ key, text }),
    requireTelegram: false,
    schedule: false,
  });

  for (let i = 0; i < 6; i++) {
    clock += 60 * 1000;
    await watch.tick();
  }
  assert.equal(alerts.length, 1);
  assert.match(alerts[0].key, /^cloudflare:\d+$/);

  // Нова хвиля — нове сповіщення, лише з новими подіями.
  for (let i = 0; i < 4; i++) store.push(at(Date.parse('2026-09-14T18:07:00Z') + i * 1000));
  for (let i = 0; i < 6; i++) {
    clock += 60 * 1000;
    await watch.tick();
  }
  assert.equal(alerts.length, 2);
  assert.match(alerts[1].text, /^Cloudflare: 4 подій безпеки/);
});

test('нижче порога — тиша; запит охоплює останні CF_WATCH_MINUTES хвилин до LAG', async () => {
  const store = [at('2026-09-14T18:01:00Z'), at('2026-09-14T18:02:00Z')];
  let clock = Date.parse('2026-09-14T18:00:00Z');
  const alerts = [];
  const windows = [];
  const watch = start({
    env: ENV,
    now: () => clock,
    http: fakeCloudflare(store, windows),
    alert: async (key, text) => alerts.push({ key, text }),
    requireTelegram: false,
    schedule: false,
  });

  clock += 10 * 60 * 1000;
  await watch.tick();
  assert.equal(alerts.length, 0);
  const last = windows.at(-1);
  assert.equal(Date.parse(last.leq), clock - LAG_MS);
  assert.equal(Date.parse(last.leq) - Date.parse(last.geq), 5 * 60 * 1000);
});

test('збій запиту: сповіщення з причиною, без токена в тексті', async () => {
  let clock = Date.parse('2026-09-14T18:00:00Z');
  const alerts = [];
  const http = {
    post: async () => {
      const err = new Error('Request failed with status code 403');
      err.response = { status: 403 };
      throw err;
    },
  };
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    const watch = start({
      env: ENV,
      now: () => clock,
      http,
      alert: async (key, text) => alerts.push({ key, text }),
      requireTelegram: false,
      schedule: false,
    });
    clock += 60 * 1000;
    await watch.tick();
    assert.equal(alerts[0].key, 'cloudflare-error:HTTP 403');
    assert.doesNotMatch(alerts[0].text, /secret-token/);
  } finally {
    console.warn = originalWarn;
  }
});

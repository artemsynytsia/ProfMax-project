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

test('від порога — сповіщення, нижче порога — тиша; вікно зсувається після успіху', async () => {
  let clock = Date.parse('2026-09-14T18:00:00Z');
  const alerts = [];
  const windows = [];
  let batch = [event(), event(), event()];
  const http = {
    post: async (url, body) => {
      windows.push(body.variables.filter);
      return { data: { data: { viewer: { zones: [{ firewallEventsAdaptive: batch }] } } } };
    },
  };

  const watch = start({
    env: ENV,
    now: () => clock,
    http,
    alert: async (key, text) => alerts.push({ key, text }),
    requireTelegram: false,
    schedule: false,
  });

  clock += 5 * 60000;
  await watch.tick();
  assert.equal(alerts.length, 1);
  assert.match(alerts[0].key, /^cloudflare:\d+$/);

  batch = [event()];
  clock += 5 * 60000;
  await watch.tick();
  assert.equal(alerts.length, 1, 'одна подія — нижче порога 3');

  // Друге вікно починається там, де закінчилось перше.
  assert.equal(windows[1].datetime_geq, windows[0].datetime_leq);
  assert.equal(Date.parse(windows[0].datetime_leq), clock - 5 * 60000 - LAG_MS);
});

test('збій запиту: сповіщення з причиною, і вікно не губиться', async () => {
  let clock = Date.parse('2026-09-14T18:00:00Z');
  const alerts = [];
  const windows = [];
  let fail = true;
  const http = {
    post: async (url, body) => {
      windows.push(body.variables.filter);
      if (fail) {
        const err = new Error('Request failed with status code 403');
        err.response = { status: 403 };
        throw err;
      }
      return { data: { data: { viewer: { zones: [{ firewallEventsAdaptive: [] }] } } } };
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

    clock += 5 * 60000;
    await watch.tick();
    assert.equal(alerts[0].key, 'cloudflare-error:HTTP 403');
    assert.doesNotMatch(alerts[0].text, /secret-token/);

    fail = false;
    clock += 5 * 60000;
    await watch.tick();
    // Після збою наступний запит починається з того самого місця.
    assert.equal(windows[1].datetime_geq, windows[0].datetime_geq);
  } finally {
    console.warn = originalWarn;
  }
});

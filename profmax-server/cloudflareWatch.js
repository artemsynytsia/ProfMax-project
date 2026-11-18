// ============================================================
//  cloudflareWatch.js — події безпеки Cloudflare у Telegram
//
//  НАВІЩО ТАК. Cloudflare на безкоштовному плані в Telegram нічого не
//  надсилає: вебхуки в сповіщеннях доступні лише від плану Pro, а
//  сповіщення про події WAF — від Business. Пошта є, але атаку, про яку
//  дізнаєшся з листа наступного ранку, вже ніхто не зупинить.
//
//  Тому бекенд сам раз на кілька хвилин питає в Cloudflare, що той
//  заблокував, і надсилає зведення тим самим ботом, що й решту
//  сповіщень безпеки (securityAlerts.js): хто, звідки, куди стукав і що
//  Cloudflare зробив.
//
//  НАЛАШТУВАННЯ — змінні в .env (див. .env.example):
//    CLOUDFLARE_API_TOKEN  — токен лише з правом Zone · Analytics · Read
//    CLOUDFLARE_ZONE_ID    — Zone ID домену profmax.in.ua
//    CF_WATCH_MINUTES      — за скільки останніх хвилин рахувати події (5);
//                            питаємо щохвилини, вікно ковзне
//    CF_ALERT_MIN_EVENTS   — з якої кількості подій за цей час писати (20)
//  Не задано — модуль нічого не робить.
//
//  Поріг потрібен, бо боти стукають постійно: кілька заблокованих
//  запитів за п'ять хвилин — звичайний фон, а не атака, і повідомлення
//  про кожен швидко навчили б їх не читати.
//
//  Токен ніде не логується: він іде лише в заголовок Authorization.
// ============================================================

const axios = require('axios');
const { securityAlert, isConfigured: telegramConfigured } = require('./securityAlerts');

const ENDPOINT = 'https://api.cloudflare.com/client/v4/graphql';

// Події з'являються в аналітиці Cloudflare із запізненням. Вікно
// закінчується трохи в минулому, щоб свіжі події не проскакували між двома
// запитами.
const LAG_MS = 2 * 60 * 1000;

/** Як часто питати Cloudflare. Вікно ковзне — див. start(). */
const POLL_MS = 60 * 1000;

const QUERY = `query ProfmaxSecurityEvents($zoneTag: string, $filter: FirewallEventsAdaptiveFilter_InputObject) {
  viewer {
    zones(filter: { zoneTag: $zoneTag }) {
      firewallEventsAdaptive(filter: $filter, limit: 1000, orderBy: [datetime_DESC]) {
        action
        clientCountryName
        clientIP
        clientRequestPath
        datetime
        source
      }
    }
  }
}`;

const ACTION_LABEL = {
  block: 'заблоковано',
  managed_challenge: 'перевірка',
  challenge: 'перевірка',
  jschallenge: 'перевірка',
  challenge_solved: 'перевірку пройдено',
  challenge_failed: 'перевірку провалено',
  log: 'лише записано',
  allow: 'пропущено',
  skip: 'пропущено',
};

const SOURCE_LABEL = {
  firewallManaged: 'WAF (керовані правила)',
  firewallCustom: 'власні правила',
  firewallRules: 'правила фаєрвола',
  ratelimit: 'ліміт частоти',
  securitylevel: 'рівень безпеки',
  bic: 'перевірка браузера',
  hot: 'захист від хотлінків',
  l7ddos: 'захист від DDoS',
  botFight: 'Bot Fight Mode',
  botManagement: 'керування ботами',
  uablock: 'блок за User-Agent',
  iprules: 'правила за IP',
  country: 'правила за країною',
  validation: 'перевірка запиту',
};

function isConfigured(env = process.env) {
  return Boolean(env.CLOUDFLARE_API_TOKEN && env.CLOUDFLARE_ZONE_ID);
}

function clampInt(value, fallback, min, max) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

/** Події безпеки за проміжок часу. Кидає виняток із cloudflare: true на помилку API. */
async function fetchEvents({ since, until, token, zoneTag, http = axios }) {
  const { data } = await http.post(
    ENDPOINT,
    {
      query: QUERY,
      variables: {
        zoneTag,
        filter: { datetime_geq: since.toISOString(), datetime_leq: until.toISOString() },
      },
    },
    {
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      timeout: 15000,
    },
  );

  if (Array.isArray(data?.errors) && data.errors.length) {
    const err = new Error(data.errors.map((e) => e.message).join('; '));
    err.cloudflare = true;
    throw err;
  }
  return data?.data?.viewer?.zones?.[0]?.firewallEventsAdaptive ?? [];
}

function counts(values) {
  const map = new Map();
  for (const value of values) map.set(value, (map.get(value) || 0) + 1);
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

function kyivTime(ms) {
  return new Date(ms).toLocaleTimeString('uk-UA', {
    timeZone: 'Europe/Kyiv',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Текст зведення для Telegram — звичайний текст, без розмітки. */
function summarize(events, { from, to }) {
  const minutes = Math.max(Math.round((to - from) / 60000), 1);

  const actions = counts(events.map((e) => ACTION_LABEL[e.action] || e.action))
    .map(([label, n]) => `${label} ${n}`)
    .join(' · ');

  const ips = counts(
    events.map((e) => (e.clientCountryName ? `${e.clientIP} (${e.clientCountryName})` : e.clientIP)),
  )
    .slice(0, 5)
    .map(([ip, n]) => `  • ${ip} — ${n}`);

  const paths = counts(events.map((e) => e.clientRequestPath || '/'))
    .slice(0, 5)
    .map(([path, n]) => `  • ${path} — ${n}`);

  const sources = counts(events.map((e) => SOURCE_LABEL[e.source] || e.source))
    .slice(0, 3)
    .map(([source, n]) => `${source} ${n}`)
    .join(' · ');

  return [
    `Cloudflare: ${events.length} подій безпеки за ${minutes} хв (${kyivTime(from)}–${kyivTime(to)} за Києвом)`,
    `Дії: ${actions}`,
    'Звідки:',
    ...ips,
    'Куди стукали:',
    ...paths,
    `Що спрацювало: ${sources}`,
    events.length >= 1000 ? '(показано перші 1000 подій — насправді їх більше)' : null,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Запустити нагляд. Повертає { tick, stop } або null, якщо не налаштовано.
 * Параметри — для тестів; у роботі викликається без аргументів.
 *
 * КОВЗНЕ ВІКНО. Раніше події рахувались у сусідніх нерухомих вікнах по
 * CF_WATCH_MINUTES, і пачка, що припала на межу двох вікон, ділилася
 * навпіл: 25 заблокованих запитів за 20 секунд дали 12 + 13, обидва
 * нижче порога 20, і сповіщення не прийшло зовсім (перевірено наживо
 * 21.09.2026). Тепер запит іде щохвилини й щоразу охоплює ОСТАННІ
 * CF_WATCH_MINUTES хвилин: будь-яка пачка, коротша за вікно, колись
 * опиниться в ньому цілою. Той самий перекрив ловить і події, які
 * Cloudflare показує в аналітиці із запізненням довшим за LAG_MS.
 *
 * Щоб одну атаку не повідомляти щохвилини, після сповіщення рахуємо
 * лише події, новіші за вже повідомлені (reportedUntil).
 */
function start({
  env = process.env,
  now = () => Date.now(),
  http = axios,
  alert = securityAlert,
  requireTelegram = true,
  schedule = true,
} = {}) {
  if (!isConfigured(env)) return null;
  if (requireTelegram && !telegramConfigured()) {
    console.warn('Cloudflare-нагляд вимкнено: немає TELEGRAM_BOT_TOKEN або TELEGRAM_CHAT_ID');
    return null;
  }

  const minutes = clampInt(env.CF_WATCH_MINUTES, 5, 1, 60);
  const threshold = clampInt(env.CF_ALERT_MIN_EVENTS, 20, 1, 1_000_000);
  const windowMs = minutes * 60 * 1000;

  // Усе до цього моменту вже повідомлено (або було до запуску).
  let reportedUntil = now() - LAG_MS - windowMs;

  async function tick() {
    const windowEnd = now() - LAG_MS;
    const windowStart = Math.max(windowEnd - windowMs, reportedUntil);
    if (windowEnd <= windowStart) return;

    try {
      const events = (
        await fetchEvents({
          since: new Date(windowStart),
          until: new Date(windowEnd),
          token: env.CLOUDFLARE_API_TOKEN,
          zoneTag: env.CLOUDFLARE_ZONE_ID,
          http,
        })
      ).filter((e) => Date.parse(e.datetime) > reportedUntil);

      if (events.length >= threshold) {
        const latest = Math.max(...events.map((e) => Date.parse(e.datetime)));
        const from = Math.min(...events.map((e) => Date.parse(e.datetime)));
        await alert(`cloudflare:${latest}`, summarize(events, { from, to: latest }));
        reportedUntil = latest;
      }
    } catch (err) {
      // Ні токена, ні тіла відповіді в текст не беремо — лише причину.
      const reason = err.cloudflare
        ? err.message
        : err.response?.status
          ? `HTTP ${err.response.status}`
          : err.message;
      console.warn('Cloudflare-нагляд: запит не вдався —', reason);
      await alert(
        `cloudflare-error:${reason}`,
        `Не вдалося отримати події безпеки з Cloudflare: ${reason}\n` +
          'Перевірте CLOUDFLARE_API_TOKEN (право Zone · Analytics · Read) і CLOUDFLARE_ZONE_ID. ' +
          'Якщо Cloudflare пише про відсутність доступу — на цьому плані ці дані недоступні.',
      );
    }
  }

  let timer = null;
  if (schedule) {
    timer = setInterval(tick, POLL_MS);
    timer.unref();
    console.log(`🛡 Cloudflare-нагляд: щохвилини за останні ${minutes} хв, сповіщення від ${threshold} подій`);
  }

  return {
    tick,
    stop: () => timer && clearInterval(timer),
  };
}

module.exports = { start, fetchEvents, summarize, isConfigured, ENDPOINT, LAG_MS, POLL_MS };

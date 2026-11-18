// ============================================================
//  middleware/rateLimit.js — обмеження частоти запитів
//
//  Вхід персоналу, реєстрація клієнта й заявка на замір не мали жодних
//  лімітів. Пароль менеджера можна було перебирати без кінця (fail2ban
//  на сервері стереже лише SSH), а форму заявки — засипати тисячами
//  фейкових заявок, кожна з яких будить менеджерів push-сповіщенням.
//
//  Лічильник живе в пам'яті процесу: бекенд один, і зовнішнє сховище
//  на кшталт Redis тут було б зайвою залежністю. Після перезапуску
//  лічильники обнуляються — для захисту від перебору це прийнятно.
//
//  Вікно фіксоване: перший запит відкриває вікно на windowMs, і в ньому
//  пропускається не більше max запитів.
// ============================================================

const { clientIp } = require('../clientIp');

/** Лічильник без прив'язки до Express — ним же рахуються невдалі входи. */
function createLimiter({ windowMs, max }) {
  const hits = new Map();

  const current = (key, now) => {
    const entry = hits.get(key);
    if (!entry || now - entry.start >= windowMs) return null;
    return entry;
  };

  return {
    /** Зарахувати спробу. */
    hit(key, now = Date.now()) {
      let entry = current(key, now);
      if (!entry) {
        entry = { start: now, count: 0 };
        hits.set(key, entry);
      }
      entry.count += 1;
      return {
        allowed: entry.count <= max,
        count: entry.count,
        retryAfterMs: Math.max(windowMs - (now - entry.start), 0),
      };
    },

    /** Подивитися, не зараховуючи. */
    peek(key, now = Date.now()) {
      const entry = current(key, now);
      const count = entry ? entry.count : 0;
      return { count, blocked: count >= max };
    },

    reset(key) {
      hits.delete(key);
    },

    /** Прибрати вікна, що вже закінчились, — інакше Map росте без кінця. */
    sweep(now = Date.now()) {
      for (const [key, entry] of hits) {
        if (now - entry.start >= windowMs) hits.delete(key);
      }
    },

    size: () => hits.size,
  };
}

/**
 * Middleware для Express.
 *
 * onLimit викликається ОДИН раз на вікно — на першому відхиленому
 * запиті, а не на кожному: інакше атака з тисячею запитів дала б тисячу
 * сповіщень.
 */
function rateLimit({ windowMs, max, message, keyFn = clientIp, onLimit }) {
  const limiter = createLimiter({ windowMs, max });

  const timer = setInterval(() => limiter.sweep(), Math.min(windowMs, 10 * 60 * 1000));
  // Таймер прибирання не має тримати процес живим — ні в тестах, ні
  // при зупинці сервера.
  timer.unref();

  function middleware(req, res, next) {
    const key = keyFn(req);
    const result = limiter.hit(key);
    if (result.allowed) return next();

    if (onLimit && result.count === max + 1) {
      try {
        onLimit(req, key);
      } catch (err) {
        console.warn('Обробник перевищення ліміту впав:', err.message);
      }
    }

    res.set('Retry-After', String(Math.ceil(result.retryAfterMs / 1000)));
    return res.status(429).json({ error: message });
  }

  middleware.limiter = limiter;
  return middleware;
}

module.exports = { createLimiter, rateLimit };

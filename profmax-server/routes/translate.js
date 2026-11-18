// ============================================================
//  routes/translate.js — переклад динамічного контенту
//
//  POST /api/translate  { texts: string[], target: 'uk'|'en', source? }
//                    -> { translations: string[] }
//
//  Ендпоінт відкритий (гість теж має бачити переклад), тому тут стоять
//  запобіжники: переклад тарифікується за символи, і без обмежень цим
//  можна було б крутити рахунок власника ключа.
// ============================================================

const router = require('express').Router();
const { translateTexts, isConfigured } = require('../translate');
const { clientIp } = require('../clientIp');

const SUPPORTED = new Set(['uk', 'en']);
const MAX_TEXTS = 60;
const MAX_CHARS_PER_TEXT = 1200;
const MAX_TOTAL_CHARS = 8000;

// Простий ліміт на IP у пам'яті. Не заміна повноцінному rate-limit у
// продакшні, але вже не дає одним скриптом висадити квоту.
const WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 60;
const hits = new Map();

function rateLimit(req, res, next) {
  const ip = clientIp(req);
  const now = Date.now();
  const entry = hits.get(ip);

  if (!entry || now - entry.start > WINDOW_MS) {
    hits.set(ip, { start: now, count: 1 });
    return next();
  }

  entry.count += 1;
  if (entry.count > MAX_REQUESTS_PER_WINDOW) {
    return res.status(429).json({ error: 'Занадто багато запитів на переклад. Спробуйте за хвилину.' });
  }
  next();
}

router.get('/status', (req, res) => {
  res.json({ enabled: isConfigured, languages: [...SUPPORTED] });
});

router.post('/', rateLimit, async (req, res, next) => {
  try {
    const { texts, target, source } = req.body || {};

    if (!Array.isArray(texts) || texts.length === 0) {
      return res.status(400).json({ error: 'texts має бути непорожнім масивом' });
    }
    if (!SUPPORTED.has(target)) {
      return res.status(400).json({ error: `target має бути одним із: ${[...SUPPORTED].join(', ')}` });
    }
    if (source && !SUPPORTED.has(source)) {
      return res.status(400).json({ error: `source має бути одним із: ${[...SUPPORTED].join(', ')}` });
    }
    if (texts.length > MAX_TEXTS) {
      return res.status(413).json({ error: `За один запит не більше ${MAX_TEXTS} рядків` });
    }
    if (texts.some((t) => typeof t !== 'string')) {
      return res.status(400).json({ error: 'Усі елементи texts мають бути рядками' });
    }
    if (texts.some((t) => t.length > MAX_CHARS_PER_TEXT)) {
      return res.status(413).json({ error: `Максимальна довжина рядка — ${MAX_CHARS_PER_TEXT} символів` });
    }
    const totalChars = texts.reduce((sum, t) => sum + t.length, 0);
    if (totalChars > MAX_TOTAL_CHARS) {
      return res.status(413).json({ error: `Разом не більше ${MAX_TOTAL_CHARS} символів за запит` });
    }

    const translations = await translateTexts(texts, target, source);
    res.json({ translations });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

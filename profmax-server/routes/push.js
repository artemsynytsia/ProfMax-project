// ============================================================
//  routes/push.js — підписка браузера на push-сповіщення
//
//  GET  /api/push/public-key  — публічний VAPID-ключ для підписки
//  POST /api/push/subscribe   — зберегти підписку поточного користувача
//  POST /api/push/unsubscribe — видалити підписку
// ============================================================

const router = require('express').Router();
const auth = require('../middleware/auth');
const { saveSubscription, removeSubscription, isConfigured } = require('../push');

// Публічний ключ не секретний — його зашивають у клієнт при підписці.
// Віддаємо з сервера, щоб не дублювати те саме значення у двох .env.
router.get('/public-key', (req, res) => {
  if (!isConfigured) {
    return res.status(503).json({ error: 'Push-сповіщення не налаштовані на сервері' });
  }
  res.json({ publicKey: process.env.VAPID_PUBLIC_KEY });
});

router.post('/subscribe', auth, async (req, res, next) => {
  try {
    await saveSubscription(req.user, req.body?.subscription || {});
    res.status(201).json({ message: 'Підписку збережено' });
  } catch (err) {
    next(err);
  }
});

router.post('/unsubscribe', auth, async (req, res, next) => {
  try {
    const { endpoint } = req.body || {};
    if (!endpoint) return res.status(400).json({ error: 'endpoint обов\'язковий' });
    await removeSubscription(endpoint, req.user);
    res.json({ message: 'Підписку видалено' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

// ============================================================
//  push.js — відправка web push сповіщень
//
//  Працює в парі з WebSocket, а не замість нього:
//    • сокет доставляє повідомлення, поки застосунок відкритий;
//    • push потрібен саме тоді, коли застосунок закритий — інакше
//      користувач дізнається про відповідь лише зайшовши на сайт.
//
//  Ключі VAPID лежать у .env (він у .gitignore). Без них модуль просто
//  вимикається, щоб сервер піднімався й на машині без налаштувань.
// ============================================================

const webpush = require('web-push');
const pool = require('./db');

const isConfigured = Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

if (isConfigured) {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:admin@profmax.local',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY,
  );
} else {
  console.warn('⚠️  VAPID-ключі не задані — push-сповіщення вимкнені');
}

// ─── Зберегти підписку браузера ───────────────────────────────
async function saveSubscription(user, subscription) {
  const { endpoint, keys } = subscription;
  if (!endpoint || !keys?.p256dh || !keys?.auth) {
    throw Object.assign(new Error('Некорректна підписка'), { status: 400 });
  }

  // Один і той самий браузер може перепідписатися — endpoint унікальний,
  // тому просто оновлюємо власника й ключі.
  await pool.query(
    `INSERT INTO push_subscription (user_id, user_role, endpoint, p256dh, auth)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (endpoint) DO UPDATE
       SET user_id = EXCLUDED.user_id,
           user_role = EXCLUDED.user_role,
           p256dh = EXCLUDED.p256dh,
           auth = EXCLUDED.auth`,
    [user.id, user.role, endpoint, keys.p256dh, keys.auth],
  );
}

async function removeSubscription(endpoint, user) {
  // Власник відомий (запит від користувача) — видаляємо лише його
  // підписку. Без власника (сервер прибирає протухлу після 410) — будь-чию.
  if (user) {
    await pool.query(
      'DELETE FROM push_subscription WHERE endpoint = $1 AND user_id = $2 AND user_role = $3',
      [endpoint, user.id, user.role],
    );
    return;
  }
  await pool.query('DELETE FROM push_subscription WHERE endpoint = $1', [endpoint]);
}

// ─── Надіслати сповіщення конкретному користувачу ─────────────
// payload: { title, body, url }
async function sendToUser(role, userId, payload) {
  if (!isConfigured) return { sent: 0, skipped: true };

  const { rows } = await pool.query(
    'SELECT endpoint, p256dh, auth FROM push_subscription WHERE user_role = $1 AND user_id = $2',
    [role, userId],
  );

  let sent = 0;
  await Promise.all(
    rows.map(async (row) => {
      try {
        await webpush.sendNotification(
          { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
          JSON.stringify(payload),
        );
        sent += 1;
      } catch (err) {
        // 404/410 — підписка мертва (браузер видалено, дозвіл відкликано).
        // Тримати її далі немає сенсу, інакше таблиця обростає сміттям.
        if (err.statusCode === 404 || err.statusCode === 410) {
          await removeSubscription(row.endpoint);
        } else {
          console.error('❌ Помилка надсилання push:', err.statusCode, err.body || err.message);
        }
      }
    }),
  );

  return { sent, skipped: false };
}

// ─── Надіслати всім активним менеджерам ───────────────────────
//
// Окрема функція, бо адресат тут не людина, а РОЛЬ: заявку візьме той
// менеджер, хто перший її відкриє, і наперед невідомо, хто це буде.
// Той самий запит уже жив усередині chat.js — тепер він один.
//
// Помилка НЕ піднімається вище: заявку вже створено й збережено, і
// втратити її через недоставлене сповіщення було б набагато гірше, ніж
// лишити менеджера без звуку.
async function sendToManagers(payload) {
  if (!isConfigured) return { sent: 0, skipped: true };

  try {
    const { rows } = await pool.query(
      "SELECT id FROM employee WHERE role = 'manager' AND is_active = TRUE",
    );

    const results = await Promise.all(rows.map((row) => sendToUser('manager', row.id, payload)));
    return { sent: results.reduce((total, r) => total + r.sent, 0), skipped: false };
  } catch (err) {
    console.error('❌ Не вдалося сповістити менеджерів:', err.message);
    return { sent: 0, skipped: false, failed: true };
  }
}

module.exports = { saveSubscription, removeSubscription, sendToUser, sendToManagers, isConfigured };

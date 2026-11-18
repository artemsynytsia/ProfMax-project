// ============================================================
//  securityAlerts.js — сповіщення про підозрілі події в Telegram
//
//  Про перебір пароля чи засипання форми заявками досі ніхто не
//  дізнавався: сервер мовчки відповідав і все. Тепер такі події
//  приходять повідомленням у Telegram.
//
//  Налаштування — дві змінні в .env:
//    TELEGRAM_BOT_TOKEN — токен бота від @BotFather
//    TELEGRAM_CHAT_ID   — куди слати (ваш id або id групи)
//  Не задано — сповіщень просто немає, решта працює як і раніше.
//
//  Одна й та сама подія (той самий ключ) повідомляється не частіше
//  разу на 10 хвилин: атака з тисячею запитів не має перетворитися на
//  тисячу повідомлень.
//
//  Токен бота ніде не логується: у разі помилки в журнал іде лише її
//  текст від axios, де адреси запиту немає.
// ============================================================

const axios = require('axios');

const THROTTLE_MS = 10 * 60 * 1000;
const lastSent = new Map();

function isConfigured() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
}

/** true — цю подію можна повідомити зараз; і запам'ятовує, що повідомили. */
function shouldSend(key, now = Date.now()) {
  const last = lastSent.get(key);
  if (last !== undefined && now - last < THROTTLE_MS) return false;
  lastSent.set(key, now);
  // Прибирання: ключі з IP-адресами накопичувались би без кінця.
  if (lastSent.size > 5000) {
    for (const [k, at] of lastSent) {
      if (now - at >= THROTTLE_MS) lastSent.delete(k);
    }
  }
  return true;
}

function sendToTelegram(text) {
  return axios.post(
    `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`,
    {
      chat_id: process.env.TELEGRAM_CHAT_ID,
      // Звичайний текст, без parse_mode: у повідомлення потрапляє те, що
      // ввели в поле логіна, і розмітка там була б лазівкою.
      text: `🛡 ProfMax\n${text}`,
      disable_web_page_preview: true,
    },
    { timeout: 5000 },
  );
}

/**
 * Повідомити про подію безпеки. Ніколи не кидає виняток і не затримує
 * відповідь користувачу: викликати можна без await.
 */
async function securityAlert(key, text, { send = sendToTelegram } = {}) {
  if (!isConfigured()) return false;
  if (!shouldSend(key)) return false;
  try {
    await send(text);
    return true;
  } catch (err) {
    console.warn('Сповіщення безпеки не пішло:', err.message);
    return false;
  }
}

function _resetForTests() {
  lastSent.clear();
}

module.exports = { securityAlert, isConfigured, shouldSend, _resetForTests };

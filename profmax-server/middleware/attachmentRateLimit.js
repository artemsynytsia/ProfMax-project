// ============================================================
//  middleware/attachmentRateLimit.js — скільки файлів можна залити
//
//  Без обмеження форма вкладень це відкритий канал на диск сервера:
//  один акаунт може залити стільки відео, скільки влізе.
//
//  Лічильник живе в пам'яті процесу. Наслідки, про які варто знати:
//    • після перезапуску сервера лічильники обнуляються;
//    • якщо колись запустиш кілька копій сервера за балансувальником,
//      кожна рахуватиме окремо. Тоді це треба буде перенести в Redis
//      або в таблицю БД.
//  Для одного процесу цього досить, і воно нічого не коштує.
// ============================================================

/** Скільки вкладень дозволено одному акаунту за вікно. */
const MAX_UPLOADS = 10;

/** Довжина вікна. Ліміт "ковзний": рахуються завантаження за останню годину. */
const WINDOW_MS = 60 * 60 * 1000;

/** ключ акаунта -> масив часових міток завантажень */
const uploads = new Map();

const keyFor = (user) => `${user.role}:${user.id}`;

/** Прибирає мітки, що вийшли за вікно, і повертає ті, що лишились. */
function recent(key, now) {
  const all = uploads.get(key) ?? [];
  const fresh = all.filter((ts) => now - ts < WINDOW_MS);
  if (fresh.length) uploads.set(key, fresh);
  else uploads.delete(key);
  return fresh;
}

/**
 * Ставиться ПЕРЕД multer — щоб відмовити ще до того, як файл почне
 * писатись на диск. Запити без файлу (звичайний текст) пропускає.
 */
function attachmentRateLimit(req, res, next) {
  const isMultipart = (req.headers['content-type'] || '').startsWith('multipart/form-data');
  if (!isMultipart) return next();

  const fresh = recent(keyFor(req.user), Date.now());

  if (fresh.length >= MAX_UPLOADS) {
    // Скільки лишилось чекати до звільнення найстарішого слота
    const minutes = Math.ceil((WINDOW_MS - (Date.now() - fresh[0])) / 60000);
    return res.status(429).json({
      error: `Можна надіслати не більше ${MAX_UPLOADS} файлів на годину. Спробуйте за ${minutes} хв.`,
    });
  }

  next();
}

/** Викликається вже ПІСЛЯ вдалого запису — невдала спроба слот не з'їдає. */
function recordUpload(user) {
  const key = keyFor(user);
  const fresh = recent(key, Date.now());
  uploads.set(key, [...fresh, Date.now()]);
}

module.exports = attachmentRateLimit;
module.exports.recordUpload = recordUpload;
module.exports.MAX_UPLOADS = MAX_UPLOADS;

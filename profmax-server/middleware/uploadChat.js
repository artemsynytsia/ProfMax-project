// ============================================================
//  middleware/uploadChat.js — вкладення до повідомлень чату
//
//  Окремо від upload.js: той налаштований під аватари — 5 МБ і лише
//  зображення. Відео в такі межі не вміщається, та й складати ролики
//  в теку avatars було б дивно.
// ============================================================

const multer = require('multer');
const path = require('path');
const fs = require('fs');

const DEST = path.join(__dirname, '..', 'uploads', 'chat');

// Теку тримаємо тут, а не покладаємось на те, що її створили руками:
// перше ж вкладення на чистій машині інакше впало б з ENOENT.
fs.mkdirSync(DEST, { recursive: true });

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];

/**
 * Документи: замір у PDF, прайс таблицею, кілька фото в архіві.
 *
 * Перелік, а не «усе, крім небезпечного». Файл лягає на НАШ диск і
 * потім віддається назад по HTTP — тобто все, що браузер уміє виконати
 * у нашому домені, стає діркою. Тому свідомо немає:
 *
 *   • text/html і image/svg+xml — виконуються як сторінка з нашого
 *     домену, тобто мають доступ до кук і можуть писати від імені
 *     людини;
 *   • виконуваних файлів — ми не файлообмінник.
 *
 * Додати сюди рядок — правка на хвилину. Прибирати наслідки
 * завантаженого html — ні.
 */
const DOC_TYPES = [
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip',
  'application/x-zip-compressed',
  'application/x-7z-compressed',
  'application/vnd.rar',
  'application/x-rar-compressed',
];

/** 'image' | 'video' | 'file' | null — те, що лягає в attachment_type. */
function attachmentKind(mimetype) {
  if (IMAGE_TYPES.includes(mimetype)) return 'image';
  if (VIDEO_TYPES.includes(mimetype)) return 'video';
  if (DOC_TYPES.includes(mimetype)) return 'file';
  return null;
}

/**
 * Назва для показу в стрічці.
 *
 * На диск файл лягає під згенерованим іменем, бо в оригінальному може
 * бути будь-що. А показати треба саме те, що надіслала людина: один
 * документ від іншого відрізняє тільки назва.
 *
 * Слеші й зворотні слеші прибираємо — рядок піде в розмітку, і шлях у
 * ньому не має сенсу, крім спроби когось обдурити.
 */
function attachmentName(originalname) {
  const cleaned = String(originalname == null ? '' : originalname)
    .split('\\').join(' ')
    .split('/').join(' ')
    .trim()
    .slice(0, 120);
  return cleaned || null;
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, DEST),
  filename: (req, file, cb) => {
    // Розширення беремо з оригінальної назви, але саму назву не
    // використовуємо: у ній може бути будь-що, включно зі слешами.
    const ext = path.extname(file.originalname).slice(0, 10) || '.bin';
    cb(null, `${req.user.role}-${req.user.id}-${Date.now()}${ext}`);
  },
});

const MAX_MB = 50;

const uploadChat = multer({
  storage,
  limits: { fileSize: MAX_MB * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!attachmentKind(file.mimetype)) {
      return cb(
        new Error(
          'Дозволені зображення (PNG, JPEG, WebP, GIF), відео (MP4, WebM, MOV) ' +
            'і документи (PDF, Word, Excel, CSV, TXT, ZIP, RAR, 7z)',
        ),
      );
    }
    cb(null, true);
  },
});

/**
 * Обгортка над uploadChat.single, яка перекладає помилки multer.
 *
 * Без неї вони летять у глобальний обробник, а там немає ні err.status,
 * ні української мови — клієнт отримував би 500 і "File too large"
 * замість зрозумілого пояснення, що саме не так.
 */
function singleAttachment(req, res, next) {
  uploadChat.single('attachment')(req, res, (err) => {
    if (!err) return next();

    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: `Файл завеликий — максимум ${MAX_MB} МБ` });
    }
    // fileFilter кидає звичайний Error із уже готовим текстом
    return res.status(415).json({ error: err.message || 'Не вдалося прийняти файл' });
  });
}

module.exports = uploadChat;
module.exports.attachmentKind = attachmentKind;
module.exports.attachmentName = attachmentName;
module.exports.singleAttachment = singleAttachment;
module.exports.MAX_MB = MAX_MB;

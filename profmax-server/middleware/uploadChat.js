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

/** 'image' | 'video' | null — те, що потім лягає в attachment_type. */
function attachmentKind(mimetype) {
  if (IMAGE_TYPES.includes(mimetype)) return 'image';
  if (VIDEO_TYPES.includes(mimetype)) return 'video';
  return null;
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

const uploadChat = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!attachmentKind(file.mimetype)) {
      return cb(new Error('Дозволені лише зображення (PNG, JPEG, WebP, GIF) та відео (MP4, WebM, MOV)'));
    }
    cb(null, true);
  },
});

module.exports = uploadChat;
module.exports.attachmentKind = attachmentKind;

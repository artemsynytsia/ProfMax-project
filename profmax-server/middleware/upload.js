// ============================================================
//  middleware/upload.js — приймання файлів (multer)
//  Аватари зберігаємо на диску в uploads/avatars, а в БД — лише шлях.
// ============================================================

const multer = require('multer');
const path = require('path');

// Розширення на диску — ЛИШЕ з цього переліку.
//
// Доти воно бралося з імені файлу, а тип — із заголовка, який підставляє
// сам відправник. Файл «x.html» з типом image/png проходив перевірку,
// зберігався як .html і віддавався з домену сайту як сторінка — тобто
// виконувався від імені того, хто його відкрив.
const AVATAR_EXT = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp' };

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '..', 'uploads', 'avatars'));
  },
  filename: (req, file, cb) => {
    const ext = AVATAR_EXT[file.mimetype] || '.jpg';
    cb(null, `${req.user.role}-${req.user.id}-${Date.now()}${ext}`);
  },
});

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

const uploadAvatar = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_TYPES.includes(file.mimetype)) {
      return cb(Object.assign(new Error('Дозволені лише зображення PNG, JPEG або WebP'), { status: 415 }));
    }
    cb(null, true);
  },
});

module.exports = uploadAvatar;

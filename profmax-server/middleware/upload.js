// ============================================================
//  middleware/upload.js — приймання файлів (multer)
//  Аватари зберігаємо на диску в uploads/avatars, а в БД — лише шлях.
// ============================================================

const multer = require('multer');
const path = require('path');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '..', 'uploads', 'avatars'));
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, `${req.user.role}-${req.user.id}-${Date.now()}${ext}`);
  },
});

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

const uploadAvatar = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_TYPES.includes(file.mimetype)) {
      return cb(new Error('Дозволені лише зображення PNG, JPEG або WebP'));
    }
    cb(null, true);
  },
});

module.exports = uploadAvatar;

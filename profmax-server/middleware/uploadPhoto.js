// ============================================================
//  middleware/uploadPhoto.js — приймання ОДНОГО зображення товару
//
//  Окремо від uploadPrice: там .xlsx до 25 МБ, тут картинка до 5. Один
//  мідлвар на двох означав би або 25 МБ на фото (сховище засмічується
//  чиїмось випадковим RAW), або 5 МБ на прайс (важкі файли з фото
//  перестали б завантажуватись зовсім).
//
//  Пам'ять, а не диск: далі буфер іде в saveImage(), який сам кладе
//  файл під іменем-хешем. Проміжна копія на диску лишалася б сміттям.
// ============================================================

const multer = require('multer');

const MAX_BYTES = 5 * 1024 * 1024;

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp']);

const uploadPhoto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    // Розширення вирішує, MIME лише відсіює стороннє — так само, як в
    // uploadPrice: тип із браузера ненадійний.
    const okExt = /\.(jpe?g|png|webp)$/i.test(file.originalname);
    if (!okExt || !ALLOWED.has(file.mimetype)) {
      return cb(Object.assign(new Error('Потрібне зображення — JPG, PNG або WebP'), { status: 415 }));
    }
    cb(null, true);
  },
});

module.exports = uploadPhoto;

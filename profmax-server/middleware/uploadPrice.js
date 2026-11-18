// ============================================================
//  middleware/uploadPrice.js — приймання прайс-файлів
//
//  Тримаємо файл у пам'яті, а не на диску: він потрібен рівно на час
//  розбору, а після запису в базу не має жодної цінності. Зберігати
//  його означало б накопичувати десятки мегабайтів сміття.
// ============================================================

const multer = require('multer');

const MAX_BYTES = 25 * 1024 * 1024;

const ALLOWED = new Set([
  'application/vnd.ms-excel',                                             // .xls
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',    // .xlsx
  'application/vnd.ms-excel.sheet.macroEnabled.12',                       // .xlsm
  'application/octet-stream',   // деякі браузери шлють саме так для .xls
]);

const uploadPrice = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    // Тип із браузера ненадійний, тому вирішує розширення, а MIME лише
    // відсіює зовсім стороннє
    const okExt = /\.(xlsx?|xlsm)$/i.test(file.originalname);
    if (!okExt || !ALLOWED.has(file.mimetype)) {
      return cb(Object.assign(new Error('Потрібен файл Excel — .xls або .xlsx'), { status: 415 }));
    }
    cb(null, true);
  },
});

module.exports = uploadPrice;

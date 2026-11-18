// ============================================================
//  importers/gorgania/photos.js — прив'язка зображень до моделей
//
//  Спільний photoMatch.js тут не годиться: він шукає товар, найближчий
//  до якоря зображення, а модель Gorgania — це 10–20 товарів (декори ×
//  комплектація) з однією спільною картинкою. Найближчий рядок віддав
//  би фото одному декору з десяти.
//
//  Зате будова тут простіша, ніж у Terminus: таблиця на аркуші одна,
//  дзеркальних панелей немає. Тому й межа блоку відома точно — doorList
//  уже порахував її, коли шукав моделі. Зображення належить моделі,
//  якщо його якір стоїть УСЕРЕДИНІ її блоку; усе, що вище першого
//  блоку, — це шапка прайсу з логотипом, і товару воно не належить.
//
//  Серед кількох картинок одного блоку виграє НАЙБІЛЬША: над полотном
//  часто висить порожня біла заглушка вагою в пару кілобайт, а саме
//  фото важить десятки.
// ============================================================

/** Якір інколи зачіпається на рядок вище початку блоку — дозволяємо один. */
const { imageSize } = require('../sheetImages');

const TOLERANCE_ABOVE = 1;

/** Товари, згруповані в моделі: аркуш → блок → його рядки. */
function groupModels(rows) {
  const bySheet = new Map();

  for (const row of rows) {
    if (!row.photo) continue;
    const models = bySheet.get(row.sheet) ?? new Map();
    bySheet.set(row.sheet, models);

    const key = String(row.photo.modelRow);
    const model = models.get(key) ?? { ...row.photo, rows: [] };
    model.rows.push(row);
    models.set(key, model);
  }

  return bySheet;
}

function matchPhotos(rows, imagesBySheet = {}, { includeUnsupported = false } = {}) {
  const bySheet = groupModels(rows);

  const photos = new Map();
  let imagesTotal = 0;
  let withPhoto = 0;

  for (const [sheetName, images] of Object.entries(imagesBySheet)) {
    imagesTotal += images.length;

    const models = [...(bySheet.get(sheetName)?.values() ?? [])];
    if (!models.length) continue;

    // Спершу кожне зображення знаходить свою модель, і лише потім
    // модель обирає з них найбільше. Якби вибір робився на льоту,
    // результат залежав би від того, яке зображення трапилось першим.
    const best = new Map();

    for (const image of images) {
      // Excel also embeds EMF: browsers cannot display these bytes. Normal
      // imports retain the previous photo when no browser-supported candidate exists.
      const supported = /\.(png|jpe?g|webp|gif)$/i.test(image.file || '');
      if (!supported && !includeUnsupported) continue;
      const model = models.find(
        (m) => image.row >= m.start - TOLERANCE_ABOVE && image.row <= m.end,
      );
      if (!model) continue;

      const key = String(model.modelRow);
      const current = best.get(key);
      const currentSupported = /\.(png|jpe?g|webp|gif)$/i.test(current?.image.file || '');
      if (!current || (supported && !currentSupported) || (supported === currentSupported && imageSize(image) > imageSize(current.image))) {
        best.set(key, { model, image });
      }
    }

    for (const { model, image } of best.values()) {
      for (const row of model.rows) photos.set(row.sku, image);
    }
    withPhoto += best.size;
  }

  const models = [...bySheet.values()].reduce((total, sheet) => total + sheet.size, 0);

  return {
    photos,
    coverage: {
      models,
      withPhoto,
      imagesTotal,
      // Решта — логотип у шапці, схеми відкривання та другі картинки
      // тих самих моделей
      imagesUnassigned: imagesTotal - withPhoto,
    },
  };
}

module.exports = { matchPhotos };

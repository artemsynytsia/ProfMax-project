// ============================================================
//  importers/terminus/photos.js — прив'язка зображень до моделей
//
//  Спільний photoMatch.js тут не годиться з двох причин:
//
//  1) ВІН НЕ ДИВИТЬСЯ НА КОЛОНКУ. В аркушах Terminus дві дзеркальні
//     таблиці стоять на одних рядках, тому фото ПК-01 (колонка 0) і
//     ПК-02 (колонка 7) висять навпроти того самого рядка. Матчер, що
//     шукає найближчий рядок, віддав би обидва одній моделі.
//
//  2) ВІН ПРИВ'ЯЗУЄ ФОТО ДО ОДНОГО ТОВАРУ. Модель Terminus — це 10–15
//     товарів (декори × кромки), і картинка в них спільна.
//
//  Заміряно на справжньому файлі: якір зображення стоїть на 2–11 рядків
//  НИЖЧЕ заголовка своєї моделі, всередині її блоку. Тому модель — це
//  найближчий заголовок на тому ж рядку або вище.
//
//  Одній моделі нерідко належить кілька зображень, і перше згори — не
//  обов'язково фото. В аркуші NEO над кожним полотном висить порожня
//  біла заглушка, а сам товар намальований нижче. Тому серед кандидатів
//  виграє НАЙБІЛЬШЕ зображення: заглушки й декоративні фігури важать
//  під 2 КБ, справжні фото — десятки.
// ============================================================

/** Фото інколи чіпляється на рядок вище заголовка — дозволяємо один. */
const { imageSize } = require('../sheetImages');

const TOLERANCE_ABOVE = 1;

/** Групує рядки в моделі: аркуш + панель + рядок заголовка. */
function groupModels(rows) {
  const bySheet = new Map();

  for (const row of rows) {
    if (!row.photo) continue;
    const models = bySheet.get(row.sheet) ?? new Map();
    bySheet.set(row.sheet, models);

    const key = `${row.photo.panelCol}|${row.photo.modelRow}`;
    const model = models.get(key)
      ?? { ...row.photo, rows: [] };
    model.rows.push(row);
    models.set(key, model);
  }

  return bySheet;
}

function matchPhotos(rows, imagesBySheet = {}) {
  const bySheet = groupModels(rows);

  const photos = new Map();
  let imagesTotal = 0;
  let withPhoto = 0;

  for (const [sheetName, images] of Object.entries(imagesBySheet)) {
    imagesTotal += images.length;

    const models = [...(bySheet.get(sheetName)?.values() ?? [])].sort((a, b) => a.modelRow - b.modelRow);
    if (!models.length) continue;

    const panels = [...new Set(models.map((m) => m.panelCol))].sort((a, b) => a - b);

    // Спершу кожне зображення знаходить свою модель, і лише потім модель
    // обирає з них найбільше. Якби вибір робився на льоту, результат
    // залежав би від того, яке зображення трапилось першим.
    const best = new Map();

    for (const image of images) {
      const panelCol = panels.filter((start) => start <= image.col).pop();
      if (panelCol === undefined) continue;

      const candidates = models.filter(
        (m) => m.panelCol === panelCol
          && (!m.exactColumn || image.col === m.panelCol)
          && m.modelRow <= image.row + (m.exactColumn ? 0 : TOLERANCE_ABOVE)
          && (m.modelEndRow === undefined || image.row <= m.modelEndRow),
      );
      const model = candidates[candidates.length - 1];
      if (!model) continue;

      const key = `${model.panelCol}|${model.modelRow}`;
      const current = best.get(key);
      if (!current || imageSize(image) > imageSize(current.image)) {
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
      // Решта — логотипи, схеми відкривання, зразки скла й другі
      // картинки тих самих моделей
      imagesUnassigned: imagesTotal - withPhoto,
    },
  };
}

module.exports = { matchPhotos };

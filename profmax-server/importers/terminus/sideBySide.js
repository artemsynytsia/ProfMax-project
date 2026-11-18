// ============================================================
//  importers/terminus/sideBySide.js — SOLID 1/2/WOOD і Modern
//
//  Дві таблиці поряд, панелі починаються з колонок 0 і 6:
//
//    Модель / фото | Схема відкр. | Кромка     | Дилер | РРЦ
//    # 801         | Зовнішнє     | ABS        | ----- | -----
//                  |              | ТАП сірий  | 5990  | 7989
//
//  Аркуші схожі, але ключова колонка різна: у SOLID товар відрізняє
//  КРОМКА, у Modern — ДЕКОР, і колонка кромки там порожня. Тому які
//  колонки що означають, вирішує meta, а не читач. Інакше Modern
//  віддавав би нуль рядків, і це виглядало б як порожній аркуш.
//
//  Рядок заголовка моделі несе ще й дані: у SOLID саме там стоїть перша
//  схема відкривання. Тому він обробляється далі, а не пропускається.
//
//  Схема відкривання входить у ключ: одна модель продається і на
//  зовнішнє, і на внутрішнє відкривання за різними цінами, і без неї
//  друга затирала б першу.
//
//  Нижче заголовка «ПОГОНАЖНІ ВИРОБИ» починається інша розкладка —
//  назва й ціна в одному рядку. Її читає trim.js, тому тут читання
//  зупиняється.
// ============================================================

const { clean, isNum, shortenSku } = require('../shared');
const { pickPrice, splitDecors, findPanelStarts, isMissing } = require('./cell');

const PANEL_HEADER = /^(модель\s*\/\s*фото|фото)$/i;
const NOT_A_MODEL = /^(модель\s*\/\s*фото|фото)$|прайс|погонаж|особливост|типи скла/i;
const TRIM_MARKER = /погонажні вироби/i;

/** Заголовок моделі: текст у першій колонці панелі, який не є шапкою. */
function modelAt(row, start) {
  const head = clean(row[start]);
  if (!head || NOT_A_MODEL.test(head)) return null;
  return head;
}

function readSideBySide(grid, meta, sheetName, out) {
  const panels = findPanelStarts(grid, PANEL_HEADER);
  if (!panels.length) return;

  // Усе, що вище шапки, — заголовок прайсу й дата (46183). Читаємо нижче.
  const headerRow = grid.findIndex((row) => row.map(clean).some((c) => PANEL_HEADER.test(c)));

  // Двері закінчуються там, де починається погонаж
  const trimStart = grid.findIndex((row) => row.some((cell) => TRIM_MARKER.test(clean(cell))));
  const lastRow = trimStart === -1 ? grid.length : trimStart;

  for (const start of panels) {
    let model = null;
    let modelRow = -1;
    let carried = null;

    for (let r = headerRow; r < lastRow; r++) {
      const row = grid[r];

      const found = modelAt(row, start);
      if (found) {
        model = found;
        modelRow = r;
        carried = null;
        // навмисно без continue: у SOLID цей же рядок несе схему й кромку
      }
      if (!model) continue;

      if (meta.carry) {
        const carryText = clean(row[start + meta.carry.col]);
        if (carryText && !isMissing(carryText)) carried = carryText;
      }

      const picked = pickPrice(row[start + meta.dealerCol], row[start + meta.retailCol]);
      const variants = splitDecors(row[start + meta.variant.col]);

      if (!variants.length) {
        // Ціна без назви варіанта — в Modern так стоять вісім рядків по
        // 7590: назви в клітинці немає взагалі. Вигадувати її не можна,
        // але й проковтнути мовчки теж: без запису у звіті це виглядало
        // б як повністю прочитаний аркуш.
        if (picked) out.skip(sheetName, 'ціна є, але назви варіанта немає');
        continue;
      }

      if (!picked) {
        out.skip(sheetName, 'ціна відсутня або варіанта не існує');
        continue;
      }

      const extraText = meta.extra ? clean(row[start + meta.extra.col]) : '';

      for (const variant of variants) {
        const specs = { 'Серія': meta.title, 'Модель': model, [meta.variant.label]: variant };
        if (carried && meta.carry) specs[meta.carry.label] = carried;
        if (extraText && !isMissing(extraText) && meta.extra) specs[meta.extra.label] = extraText;

        out.rows.push({
          sheet: sheetName,
          sku: shortenSku(`terminus/${sheetName}/${model}/${carried ?? ''}/${variant}`.toLowerCase()),
          name: `${meta.title} ${model}`,
          category: meta.category,
          subcategory: meta.subcategory,
          costOriginal: picked.cost,
          currency: 'UAH',
          priceUnit: 'item',
          markupPercent: picked.markupPercent,
          specs,
          maxWidthMm: null,
          maxHeightMm: null,
          maxAreaM2: null,
          photo: { modelRow, panelCol: start },
          sourceRow: r,
        });
      }
    }
  }
}

module.exports = { readSideBySide };

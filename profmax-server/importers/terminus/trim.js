// ============================================================
//  importers/terminus/trim.js — погонаж під аркушами SOLID
//
//    ПОГОНАЖНІ ВИРОБИ СЕРІЇ "SOLID"
//    Найменування погонажних виробів |  |  | Дилер | РРЦ
//    КОМПЛАНАРНИЙ ПОГОНАЖ
//    Коробка пласка (URBAN 44мм)     |  |  |  860  | 1149
//
//  На відміну від дверей вище, тут назва й ціна стоять в ОДНОМУ рядку.
//  Читається лише те, що нижче заголовка погонажу: вище — полотна, які
//  вже прочитав sideBySide, і повторне читання зробило б із них короби.
//
//  У правій колонці нижче йде ще й нумерований перелік особливостей
//  серії. Ціни в нього не заходять, тому рядки без ціни відсіюються
//  самі, а текстові підзаголовки стають назвою групи.
// ============================================================

const { clean, shortenSku } = require('../shared');
const { pickPrice } = require('./cell');

const TRIM_START = /погонажні вироби/i;
const HEADER = /^найменування|^дилер$|^ррц$/i;
const GROUP = /погонаж$|^типи скла|^особливост/i;

function readTrim(grid, meta, sheetName, out) {
  const start = grid.findIndex((row) => row.some((cell) => TRIM_START.test(clean(cell))));
  if (start === -1) return;

  for (const panel of meta.trimPanels) {
    let group = null;

    for (let r = start + 1; r < grid.length; r++) {
      const row = grid[r];
      const name = clean(row[panel + meta.trimNameCol]);
      if (!name || HEADER.test(name)) continue;

      const picked = pickPrice(row[panel + meta.trimDealerCol], row[panel + meta.trimRetailCol]);

      // Текст без ціни — це підзаголовок групи або примітка
      if (!picked) {
        if (GROUP.test(name)) group = name;
        continue;
      }

      const specs = { 'Серія': meta.title, 'Найменування': name };
      if (group) specs['Група'] = group;

      out.rows.push({
        sheet: sheetName,
        sku: shortenSku(`terminus/${sheetName}/погонаж/${name}`.toLowerCase()),
        name,
        category: meta.category,
        subcategory: 'frames',
        costOriginal: picked.cost,
        currency: 'UAH',
        priceUnit: 'item',
        markupPercent: picked.markupPercent,
        specs,
        maxWidthMm: null,
        maxHeightMm: null,
        maxAreaM2: null,
        photo: null,
        sourceRow: r,
      });
    }
  }
}

module.exports = { readTrim };

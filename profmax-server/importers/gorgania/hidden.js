// ============================================================
//  importers/gorgania/hidden.js — двері прихованого монтажу (ДППМ)
//
//  Два аркуші, по одному на напрям відкривання, і на кожному лише одна
//  цінова стрічка на два кольори фурнітури:
//
//              | Матовий хром  |      Чорний
//              |  ОПТ  |  РРЦ  |  ОПТ  |     | РРЦ
//    Загальна  | 13140 | 17800 | 14265 |     | 19315
//    сума за блок
//
//  Далі йде опис блоку — конструкція полотна, торець, наповнення. Це
//  характеристики товару, а не окремі позиції: полотно продається
//  тільки цілим блоком, і ціна в аркуші одна.
//
//  Дві пастки:
//
//  1) РРЦ ЧОРНОГО СТОЇТЬ ЧЕРЕЗ ПОРОЖНЮ КОЛОНКУ. Читач, що бере дві
//     сусідні клітинки після кольору, знайде порожнечу замість 19315.
//     Тому колонки шукаються за підписами ОПТ/РРЦ у межах кольору.
//
//  2) У ПЕРШОМУ РЯДКУ АРКУША ЛЕЖИТЬ ЧИСЛО 46188. Це не ціна, а дата
//     15.06.2026 у сирому вигляді, якій забули поставити формат. Ціни
//     беруться ЛИШЕ з рядка «Загальна сума за блок» — саме тому тут не
//     шукається «перше число зверху».
// ============================================================

const { clean, shortenSku } = require('../shared');
const { pickPrice } = require('./cell');

const OPT = /^опт$/i;
const RRC = /^ррц$/i;
const TOTAL = /^загальна сума за блок/i;

/** Характеристика — це підпис із двокрапкою, у якого є значення. */
const SPEC_LABEL = /^(.+?)\s*:$/;

/**
 * Кольори фурнітури й цінові колонки кожного.
 * Колір відкриває свою смугу, ОПТ і РРЦ шукаються всередині неї —
 * до початку наступного кольору.
 */
function findColourBands(grid) {
  for (let r = 1; r < grid.length; r++) {
    const marks = [];
    grid[r].forEach((cellValue, col) => {
      const text = clean(cellValue);
      if (OPT.test(text) || RRC.test(text)) marks.push({ kind: OPT.test(text) ? 'dealer' : 'retail', col });
    });
    if (!marks.length) continue;

    const colours = [];
    (grid[r - 1] ?? []).forEach((cellValue, col) => {
      const text = clean(cellValue);
      if (text) colours.push({ name: text, col });
    });
    if (!colours.length) continue;

    return colours.map((colour, i) => {
      const until = colours[i + 1]?.col ?? Infinity;
      const inside = marks.filter((mark) => mark.col >= colour.col && mark.col < until);
      return {
        name: colour.name,
        dealer: inside.find((mark) => mark.kind === 'dealer')?.col ?? null,
        retail: inside.find((mark) => mark.kind === 'retail')?.col ?? null,
      };
    });
  }
  return [];
}

/** Опис блоку під рядком ціни: «Наповнення: Сота». */
function readSpecs(grid, meta) {
  const specs = {};
  for (const row of grid) {
    const label = SPEC_LABEL.exec(clean(row?.[meta.labelCol]));
    if (!label) continue;
    const value = clean(row[meta.valueCol]);
    if (value) specs[label[1]] = value;
  }
  return specs;
}

function readHidden(grid, meta, sheetName, out) {
  const bands = findColourBands(grid);
  if (!bands.length) return;

  const totalRow = grid.find((row) => TOTAL.test(clean(row?.[meta.labelCol])));
  if (!totalRow) return;

  const shared = readSpecs(grid, meta);
  const totalRowIndex = grid.indexOf(totalRow);

  for (const band of bands) {
    const price = pickPrice(
      band.dealer === null ? null : totalRow[band.dealer],
      band.retail === null ? null : totalRow[band.retail],
    );

    if (!price) {
      out.skip(sheetName, 'ціна відсутня або ≤ 0');
      continue;
    }

    out.rows.push({
      sheet: sheetName,
      sku: shortenSku(`gorgania/${sheetName}/${band.name}`.toLowerCase()),
      name: `${meta.title}, ${band.name.toLowerCase()}`,
      category: meta.category,
      subcategory: meta.subcategory,
      costOriginal: price.cost,
      currency: 'UAH',
      priceUnit: 'item',
      markupPercent: price.markupPercent,
      specs: { ...shared, 'Колір фурнітури': band.name },
      maxWidthMm: null,
      maxHeightMm: null,
      maxAreaM2: null,
      // Блоків моделей тут немає, тому претендує весь аркуш: фото
      // дверей висить окремо від цінового рядка, інколи на десяток
      // рядків нижче. Логотип у шапці програє йому за розміром.
      photo: { modelRow: totalRowIndex, start: 0, end: grid.length },
      sourceRow: totalRowIndex,
    });
  }
}

module.exports = { readHidden };

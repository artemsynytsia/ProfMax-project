// ============================================================
//  importers/terminus/transposed.js — FREZZATO та CARDIUM PORTA
//
//  Єдиний аркуш, де таблиця повернута набік: моделі стоять у КОЛОНКАХ,
//  а ціни — в рядках під ними.
//
//    Назва моделі |        | 704.1. | 704.2. | 704.3.
//    ЦІНА, грн    |        |        |        |         | Щитове полотно…
//                 | Дилер  |  5360  |  5460  |  5560
//                 | Роздріб|  7149  |  7280  |  7415
//
//  Тому колонка моделі — це водночас і колонка її фото: якорі зображень
//  у цьому аркуші стоять саме там.
//
//  КОЛЬОРИ. Усі моделі йдуть у трьох стандартних емалях за однією ціною.
//  Блок «704.» єдиний, де показані всі три — тому назва моделі там
//  повторюється в трьох колонках. Це не три товари: полотно те саме.
//  Самих назв кольорів у клітинках НЕМАЄ — вони намальовані фігурами
//  поверх аркуша, і смуга з ними навіть не вирівняна по колонках
//  моделей. Тому кольори йдуть у характеристики переліком, як «Доступні
//  кольори» в підвіконнях VALKO, а однакові назви моделей зливаються в
//  один товар природно, через однаковий ключ.
// ============================================================

const { clean, shortenSku } = require('../shared');
const { pickPrice } = require('./cell');

const MODEL_HEADER = /^назва моделі$/i;
const DEALER = /^дилер$/i;
const RETAIL = /^роздріб$/i;
const NOTE = /^ціна/i;

/**
 * Рядки, що належать блоку моделей. Усе інше в першій колонці —
 * початок нової секції, і блок на ньому закінчується.
 *
 * Без цієї межі останній блок аркуша не мав де зупинитись і діставав
 * ціни з таблиці ТАП, що йде під ним: двері «Lira 04 ПГ» за 8399
 * отримували 1140 — вартість торцевого профілю.
 */
const INSIDE_BLOCK = /^(зображення|ціна)/i;

/** Де закінчується блок, що починається заголовком у рядку headerRow. */
function blockEnd(grid, headerRow) {
  for (let k = headerRow + 1; k < grid.length; k++) {
    const label = clean(grid[k][0]);
    if (label && !INSIDE_BLOCK.test(label)) return k;
  }
  return grid.length;
}

function readTransposed(grid, meta, sheetName, out) {
  for (let r = 0; r < grid.length; r++) {
    if (!MODEL_HEADER.test(clean(grid[r][0]))) continue;

    const headerRow = r;
    const models = [];
    for (let c = meta.firstModelCol; c < grid[headerRow].length; c++) {
      const name = clean(grid[headerRow][c]);
      if (name) models.push({ col: c, name });
    }
    if (!models.length) continue;

    // Рядки «Дилер» і «Роздріб» та опис шукаємо тільки в МЕЖАХ блоку
    let dealerRow = -1;
    let retailRow = -1;
    let note = '';

    const end = blockEnd(grid, headerRow);
    for (let k = headerRow + 1; k < end; k++) {
      const label = clean(grid[k][meta.labelCol]);
      if (DEALER.test(label)) dealerRow = k;
      if (RETAIL.test(label)) retailRow = k;
      if (NOTE.test(clean(grid[k][0])) && clean(grid[k][meta.noteCol])) note = clean(grid[k][meta.noteCol]);
    }
    if (dealerRow === -1 && retailRow === -1) continue;

    for (const model of models) {
      const picked = pickPrice(
        dealerRow === -1 ? null : grid[dealerRow][model.col],
        retailRow === -1 ? null : grid[retailRow][model.col],
      );
      if (!picked) {
        out.skip(sheetName, 'ціна відсутня або ≤ 0');
        continue;
      }

      const specs = { 'Серія': meta.title, 'Модель': model.name };
      if (note) specs['Опис'] = note;
      if (meta.colours) specs['Доступні кольори'] = meta.colours;

      out.rows.push({
        sheet: sheetName,
        sku: shortenSku(`terminus/${sheetName}/${model.name}`.toLowerCase()),
        name: `${meta.title} ${model.name}`,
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
        // A transposed table has one model per exact column. Adjacent note
        // illustrations must never compete with the model's portrait.
        photo: { modelRow: headerRow, modelEndRow: end - 1, panelCol: model.col, exactColumn: true },
        sourceRow: dealerRow === -1 ? retailRow : dealerRow,
      });
    }
  }
}

module.exports = { readTransposed };

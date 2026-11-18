// ============================================================
//  importers/terminus/partsBlock.js — INV Silver і INV Black
//
//  Аркуш розкладає блок на частини:
//
//    2000 мм | INV (xx) Короб Зовнішній Сірий            | 3980
//            | INV (xx) Полотно ЗОВН. ГРУНТ + ТАП сірий  | 6340
//            | Фурнітура_INV_Зовн._2000-2150             | 3640
//            | ЗАГАЛЬНА ВАРТІСТЬ БЛОКУ (H = 2000-2150)   | 13960
//
//  Товаром стає ПІДСУМОК. Полотно за 6340 без короба не продається, а
//  сума вже порахована в самому файлі — вигадувати нічого не треба.
//
//  Схема відкривання обов'язково входить у ключ: зовнішній і внутрішній
//  блоки мають однакові підписи висот, і без неї другий затирав би
//  перший.
// ============================================================

const { clean, shortenSku } = require('../shared');
const { pickPrice } = require('./cell');

const TOTAL = /^загальна вартість блоку/i;
const SCHEME = /відкривання/i;

function readPartsBlock(grid, meta, sheetName, out) {
  let scheme = null;
  let schemeRow = -1;

  for (let r = 0; r < grid.length; r++) {
    const row = grid[r];

    const first = clean(row.find((cell) => clean(cell)));
    if (first && SCHEME.test(first)) {
      scheme = first;
      schemeRow = r;
      continue;
    }

    const label = clean(row[meta.labelCol]);
    if (!label || !TOTAL.test(label)) continue;

    const picked = pickPrice(row[meta.dealerCol], row[meta.retailCol]);
    if (!picked) {
      out.skip(sheetName, 'підсумок блоку без ціни');
      continue;
    }

    // «ЗАГАЛЬНА ВАРТІСТЬ БЛОКУ (H = 2000 - 2150 мм)» → «H = 2000 - 2150 мм»
    // Спершу clean, і лише потім дужки: після вирізання підпису лишається
    // провідний пробіл, через який «^\(» не спрацьовує.
    const height = clean(label.replace(TOTAL, '')).replace(/^\(|\)$/g, '').trim();

    const specs = { 'Серія': meta.title };
    if (scheme) specs['Схема відкривання'] = scheme;
    if (height) specs['Висота полотна'] = height;

    out.rows.push({
      sheet: sheetName,
      sku: shortenSku(`terminus/${sheetName}/${scheme ?? ''}/${height}`.toLowerCase()),
      name: meta.title,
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
      photo: { modelRow: schemeRow, panelCol: 0 },
      sourceRow: r,
    });
  }
}

module.exports = { readPartsBlock };

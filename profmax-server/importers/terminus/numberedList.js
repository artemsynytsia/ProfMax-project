// ============================================================
//  importers/terminus/numberedList.js — аркуш ФУРНІТУРА
//
//    № | Найменування              | Модель      | Колір | Од. | Дилер
//    1 | Завіса прихована 30 х 110 | OTLAV IN300 | хром  | шт. | 1029
//
//  Пастка аркуша стоїть НИЖЧЕ товарів: там надрукована таблиця
//  «РЕКОМЕНДАЦІЇ по кількості завіс», де в ціновій колонці стоять 2, 3
//  і 4 — це кількість завіс, а ліворуч 1800…2300 — висота полотна.
//  Читач, який бере будь-яке число з цінової колонки, зробить товари
//  вартістю дві гривні. Тому потрібні заповнені № та найменування, і
//  читання зупиняється на заголовку рекомендацій.
// ============================================================

const { clean, isNum, shortenSku } = require('../shared');
const { pickPrice } = require('./cell');

const STOP = /рекомендац/i;

/** Перше правило, що збіглося, виграє. */
const SUBCATEGORY_RULES = [
  { when: /врізк|послуг/i, subcategory: null },   // робота, а не товар
  { when: /завіс|колпачок|ковпачок/i, subcategory: 'hinges' },
  { when: /замк|замок|планка/i, subcategory: 'locks' },
  { when: /ручк/i, subcategory: 'door' },
];

function pickSubcategory(name, fallback) {
  const rule = SUBCATEGORY_RULES.find((r) => r.when.test(name));
  if (!rule) return fallback;
  return rule.subcategory;
}

function readNumberedList(grid, meta, sheetName, out) {
  for (let r = 0; r < grid.length; r++) {
    const row = grid[r];

    const first = clean(row.find((cell) => clean(cell)));
    if (first && STOP.test(first)) return;

    // № і найменування мають бути на місці: саме це відрізняє товар від
    // рядка таблиці рекомендацій
    if (!isNum(row[meta.numCol])) continue;
    const name = clean(row[meta.nameCol]);
    if (!name) continue;

    const subcategory = pickSubcategory(name, meta.subcategory);
    if (!subcategory) {
      out.skip(sheetName, 'послуга, а не товар');
      continue;
    }

    const picked = pickPrice(row[meta.dealerCol], row[meta.retailCol]);
    if (!picked) {
      out.skip(sheetName, 'ціна відсутня або ≤ 0');
      continue;
    }

    const model = clean(row[meta.modelCol]);
    const colour = clean(row[meta.colourCol]);
    const unit = clean(row[meta.unitCol]);

    const specs = { 'Найменування': name };
    if (model) specs['Модель'] = model;
    if (colour) specs['Колір'] = colour;
    if (unit) specs['Одиниця'] = unit;

    out.rows.push({
      sheet: sheetName,
      sku: shortenSku(`terminus/${sheetName}/${name}/${model}/${colour}`.toLowerCase()),
      name,
      category: meta.category,
      subcategory,
      costOriginal: picked.cost,
      currency: 'UAH',
      priceUnit: 'item',
      markupPercent: picked.markupPercent,
      specs,
      maxWidthMm: null,
      maxHeightMm: null,
      maxAreaM2: null,
      photo: { modelRow: r, panelCol: 0 },
      sourceRow: r,
    });
  }
}

module.exports = { readNumberedList };

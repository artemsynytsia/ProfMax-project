// ============================================================
//  importers/gorgania/index.js — адаптер прайсу Gorgania
//
//  Gorgania продає міжкімнатні двері. Аркушів небагато й розкладок лише
//  три, тому читачів теж три, а тут лежить карта «аркуш → читач».
//
//  Постачальник розсилає той самий прайс двома нарізками: повною, де є
//  колонки «Гурт» і «Роздріб», і роздрібною, де є один аркуш і одні
//  ціни. Обидві читаються цим самим кодом — колонки шукаються за
//  текстом шапки. В обох форматах беремо роздрібну ціну без додаткової
//  націнки. Закупівельна знижка постачальника не змінює ціну покупця.
//
//  Ціни всюди в гривнях, тож курс євро цьому постачальнику не потрібен.
// ============================================================

const XLSX = require('xlsx');
const { createCollector } = require('./collector');
const { readDoorList } = require('./doorList');
const { readTrim } = require('./trim');
const { readHidden } = require('./hidden');
const { matchPhotos } = require('./photos');

const READERS = {
  doorList: (grid, meta, sheetName, out) => readDoorList(grid, meta, sheetName, out),
  // Погонаж живе в хвості аркуша з дверима й іде в інший розділ
  // каталогу: короб і лиштва — це не полотно.
  trim: (grid, meta, sheetName, out) =>
    readTrim(grid, { ...meta, subcategory: 'frames', nameCol: meta.modelCol }, sheetName, out),
  hidden: (grid, meta, sheetName, out) => readHidden(grid, meta, sheetName, out),
};

/** До якого розділу каталогу належить аркуш і як його читати. */
const SHEETS = {
  'прайс Горганія': {
    category: 'doors', subcategory: 'interior', kinds: ['doorList', 'trim'],
    title: 'Двері Gorgania',
    modelCol: 0, decorCol: 4, variantCol: 5, variantLabel: 'Скло',
  },
  'ЩИТОВІ': {
    category: 'doors', subcategory: 'interior', kinds: ['doorList', 'trim'],
    title: 'Двері щитові Gorgania',
    // Замість скла тут молдинг — єдина відмінність від аркуша вище
    modelCol: 0, decorCol: 4, variantCol: 5, variantLabel: 'Молдинг',
  },
  'ДППМ Внутрішнього відкривання': {
    category: 'doors', subcategory: 'hidden', kinds: ['hidden'],
    title: 'Двері прихованого монтажу, внутрішнє відкривання',
    labelCol: 2, valueCol: 5,
  },
  'ДППМ Зовнішнього відкривання': {
    category: 'doors', subcategory: 'hidden', kinds: ['hidden'],
    title: 'Двері прихованого монтажу, зовнішнє відкривання',
    labelCol: 2, valueCol: 5,
  },
};

/**
 * Назва аркуша в книзі не збігається з ключем буква в букву.
 * Excel ріже назви на 31 символі й дописує «(2)» до копій — саме тому
 * в файлі лежить «ДППМ Внутрішнього відкриван (2». Точне порівняння
 * втратило б цілий аркуш і не сказало б про це нічого.
 */
const PATTERNS = [
  [/^прайс\s+горган/i, 'прайс Горганія'],
  [/^щитов/i, 'ЩИТОВІ'],
  [/^дппм.*внутрішн/i, 'ДППМ Внутрішнього відкривання'],
  [/^дппм.*зовнішн/i, 'ДППМ Зовнішнього відкривання'],
];

function resolveSheet(name) {
  if (SHEETS[name]) return name;
  return PATTERNS.find(([pattern]) => pattern.test(String(name).trim()))?.[1] ?? null;
}

/**
 * Читає буфер файлу й повертає нормалізовані рядки.
 * Кидає помилку, якщо жодного знайомого аркуша немає: краще зупинитись
 * і сказати про це, ніж мовчки завантажити нуль товарів.
 */
function parse(buffer) {
  const wb = XLSX.read(buffer, { type: 'buffer' });

  const known = wb.SheetNames
    .map((name) => ({ name, key: resolveSheet(name) }))
    .filter((sheet) => sheet.key);

  if (known.length === 0) {
    throw Object.assign(
      new Error('Це не схоже на прайс Gorgania: жодного знайомого аркуша не знайдено'),
      { status: 422 },
    );
  }

  const out = createCollector();
  const perSheet = {};

  for (const { name, key } of known) {
    const meta = SHEETS[key];
    const grid = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, blankrows: false, defval: null });
    const before = out.rows.length;

    // Читачам іде СПРАВЖНЯ назва аркуша, а не ключ: за нею потім
    // знаходяться зображення цього аркуша.
    for (const kind of meta.kinds) READERS[kind](grid, meta, name, out);

    perSheet[name] = out.rows.length - before;
  }

  // Той самий ключ трапляється, коли постачальник повторює блок —
  // непокрите з'єднання для доборів стоїть у кожній групі плівки.
  // Лишаємо останнє значення: воно нижче у файлі, тобто свіжіше.
  const unique = new Map();
  for (const row of out.rows) unique.set(row.sku, row);

  return {
    rows: [...unique.values()],
    perSheet,
    skipped: out.skipped(),
    skippedSheets: wb.SheetNames.filter((name) => !resolveSheet(name)),
  };
}

module.exports = { parse, matchPhotos, SHEETS, reconcile: require('./reconcile').reconcile };

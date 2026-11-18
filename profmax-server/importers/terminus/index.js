// ============================================================
//  importers/terminus/index.js — адаптер прайсу Terminus
//
//  Terminus продає міжкімнатні двері. У файлі 17 аркушів і сім різних
//  розкладок, тому кожній відповідає свій читач у цій же папці, а тут
//  лежить лише карта «аркуш → читач» і збірка результату.
//
//  Ціни всюди в гривнях, тож курс євро цьому постачальнику не потрібен.
// ============================================================

const XLSX = require('xlsx');
const { createCollector } = require('./collector');
const { readTwinPanels } = require('./twinPanels');
const { readSideBySide } = require('./sideBySide');
const { readDecorList } = require('./decorList');
const { readPartsBlock } = require('./partsBlock');
const { readTransposed } = require('./transposed');
const { readNumberedList } = require('./numberedList');
const { readTrim } = require('./trim');
const { matchPhotos } = require('./photos');

const READERS = {
  twinPanels: readTwinPanels,
  sideBySide: readSideBySide,
  decorList: readDecorList,
  partsBlock: readPartsBlock,
  transposed: readTransposed,
  numberedList: readNumberedList,
  trim: readTrim,
};

/** До якої категорії каталогу належить аркуш і як його читати. */
const SHEETS = {
  'LITE': { category: 'doors', subcategory: 'interior', kinds: ['twinPanels'], title: 'Двері LITE' },
  'UD':   { category: 'doors', subcategory: 'interior', kinds: ['twinPanels'], title: 'Двері UKRAINIAN DOORS' },
  'NF':   { category: 'doors', subcategory: 'interior', kinds: ['twinPanels'], title: 'Двері NANOFLEX' },
  'ELIT': { category: 'doors', subcategory: 'interior', kinds: ['twinPanels'], title: 'Двері ELIT' },
  'NEO':  { category: 'doors', subcategory: 'interior', kinds: ['twinPanels'], title: 'Двері NEO' },

  'SOLID 1': {
    category: 'doors', subcategory: 'interior', kinds: ['sideBySide', 'trim'], title: 'Двері SOLID',
    carry: { col: 1, label: 'Схема відкривання' }, variant: { col: 2, label: 'Кромка' },
    extra: null, dealerCol: 3, retailCol: 4,
    trimPanels: [0, 6], trimNameCol: 0, trimDealerCol: 3, trimRetailCol: 4,
  },
  'SOLID 2': {
    category: 'doors', subcategory: 'interior', kinds: ['sideBySide', 'trim'], title: 'Двері SOLID',
    carry: { col: 1, label: 'Схема відкривання' }, variant: { col: 2, label: 'Кромка' },
    extra: null, dealerCol: 3, retailCol: 4,
    trimPanels: [0, 6], trimNameCol: 0, trimDealerCol: 3, trimRetailCol: 4,
  },
  'SOLID WOOD': {
    category: 'doors', subcategory: 'interior', kinds: ['sideBySide', 'trim'], title: 'Двері SOLID WOOD',
    carry: { col: 1, label: 'Схема відкривання' }, variant: { col: 2, label: 'Кромка' },
    extra: null, dealerCol: 3, retailCol: 4,
    trimPanels: [0, 6], trimNameCol: 0, trimDealerCol: 3, trimRetailCol: 4,
  },
  'Modern': {
    category: 'doors', subcategory: 'interior', kinds: ['sideBySide'], title: 'Двері MODERN',
    carry: null, variant: { col: 1, label: 'Декор' }, extra: { col: 2, label: 'Тип скла' },
    dealerCol: 3, retailCol: 4,
  },

  'Classic': {
    category: 'doors', subcategory: 'interior', kinds: ['decorList'], title: 'Двері CLASSIC',
    modelCol: 0, decorCol: 3, unitCol: 6, dealerCol: 7, retailCol: 8,
  },
  'Caro': {
    category: 'doors', subcategory: 'interior', kinds: ['decorList'], title: 'Двері CARO',
    modelCol: 0, decorCol: 3, unitCol: 6, dealerCol: 7, retailCol: 8,
  },

  'INV - Silver': {
    category: 'doors', subcategory: 'hidden', kinds: ['partsBlock'],
    title: 'Двері прихованого монтажу INVISIBLE SILVER',
    labelCol: 2, dealerCol: 7, retailCol: 8,
  },
  'INV - Black': {
    category: 'doors', subcategory: 'hidden', kinds: ['partsBlock'],
    title: 'Двері прихованого монтажу INVISIBLE BLACK',
    labelCol: 2, dealerCol: 7, retailCol: 8,
  },

  'FREZZATO - BRANDU': {
    category: 'doors', subcategory: 'interior', kinds: ['transposed'],
    title: 'Двері FREZZATO', labelCol: 1, firstModelCol: 2, noteCol: 7,
    // Назв кольорів у клітинках немає — вони намальовані поверх аркуша
    colours: 'Біла емаль, Crema емаль, Сіра емаль',
  },

  'ФУРНІТУРА': {
    category: 'handles', subcategory: 'hinges', kinds: ['numberedList'], title: 'Фурнітура Terminus',
    numCol: 0, nameCol: 1, modelCol: 4, colourCol: 6, unitCol: 7, dealerCol: 9, retailCol: 10,
  },
};

/**
 * Читає буфер файлу й повертає нормалізовані рядки.
 * Кидає помилку, якщо жодного знайомого аркуша немає: краще зупинитись
 * і сказати про це, ніж мовчки завантажити нуль товарів.
 */
function parse(buffer) {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const known = wb.SheetNames.filter((name) => SHEETS[name]);

  if (known.length === 0) {
    throw Object.assign(
      new Error('Це не схоже на прайс Terminus: жодного знайомого аркуша не знайдено'),
      { status: 422 },
    );
  }

  const out = createCollector();
  const perSheet = {};

  for (const name of known) {
    const meta = SHEETS[name];
    const grid = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, blankrows: false, defval: null });
    // Readers deliberately keep their compact grid for price parsing. Drawing
    // anchors, however, refer to absolute worksheet rows, including empty rows.
    const dense = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, blankrows: true, defval: null });
    const firstRow = XLSX.utils.decode_range(wb.Sheets[name]['!ref'] || 'A1').s.r;
    const worksheetRows = dense.flatMap((row, index) => row.some(value => value !== null && value !== undefined) ? [firstRow + index] : []);
    if (worksheetRows.length !== grid.length) throw new Error(`Cannot align image anchors for sheet ${name}`);
    const before = out.rows.length;

    for (const kind of meta.kinds) READERS[kind](grid, meta, name, out);
    for (const row of out.rows.slice(before)) {
      if (!row.photo) continue;
      row.photo.modelRow = worksheetRows[row.photo.modelRow];
      if (row.photo.modelEndRow !== undefined) row.photo.modelEndRow = worksheetRows[row.photo.modelEndRow];
    }

    perSheet[name] = out.rows.length - before;
  }

  // Той самий ключ може трапитись двічі, якщо постачальник продублював
  // блок. Лишаємо останнє значення — воно нижче у файлі, тобто свіжіше.
  const unique = new Map();
  for (const row of out.rows) unique.set(row.sku, row);

  return {
    rows: [...unique.values()],
    perSheet,
    skipped: out.skipped(),
    skippedSheets: wb.SheetNames.filter((name) => !SHEETS[name]),
  };
}

module.exports = { parse, matchPhotos, SHEETS };

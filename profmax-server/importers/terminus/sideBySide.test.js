const test = require('node:test');
const assert = require('node:assert');
const { readSideBySide } = require('./sideBySide');
const { createCollector } = require('./collector');

const SOLID_META = {
  category: 'doors', subcategory: 'interior', title: 'Двері SOLID',
  carry: { col: 1, label: 'Схема відкривання' },
  variant: { col: 2, label: 'Кромка' },
  extra: null, dealerCol: 3, retailCol: 4,
};

const MODERN_META = {
  category: 'doors', subcategory: 'interior', title: 'Двері MODERN',
  carry: null,
  variant: { col: 1, label: 'Декор' },
  extra: { col: 2, label: 'Тип скла' },
  dealerCol: 3, retailCol: 4,
};

function run(grid, meta, sheet) {
  const out = createCollector();
  readSideBySide(grid, meta, sheet, out);
  return out;
}

test('SOLID: схема відкривання протягується, кромка йде по рядку', () => {
  const grid = [
    [null, null, null, null, 46183, null, null, null, null, null, null],
    ['Модель / фото', 'Схема відкр.', 'Кромка', 'Дилер', 'РРЦ', null,
     'Модель / фото', 'Схема відкр.', 'Кромка', 'Дилер', 'РРЦ'],
    ['# 801', 'Зовнішнє\n(outside)', 'ABS', '-----', '-----', null,
     '# 802', 'Зовнішнє\n(outside)', 'ABS', '-----', '-----'],
    [null, null, 'ТАП сірий', 5990, 7989, null, null, null, 'ТАП сірий', 7200, 9599],
    [null, null, 'ТАП чорний', 6320, 8429, null, null, null, 'ТАП чорний', 7550, 10069],
  ];
  const { rows } = run(grid, SOLID_META, 'SOLID 1');

  assert.equal(rows.length, 4);
  const grey = rows.find((r) => r.specs['Модель'] === '# 801' && r.specs['Кромка'] === 'ТАП сірий');
  assert.equal(grey.costOriginal, 5990);
  assert.equal(grey.specs['Схема відкривання'], 'Зовнішнє (outside)');
  assert.equal(grey.photo.panelCol, 0);

  const right = rows.find((r) => r.specs['Модель'] === '# 802' && r.specs['Кромка'] === 'ТАП чорний');
  assert.equal(right.costOriginal, 7550);
  assert.equal(right.photo.panelCol, 6);
});

test('SOLID: рядок «-----» на місці ціни товаром не стає', () => {
  const grid = [
    ['Модель / фото', 'Схема відкр.', 'Кромка', 'Дилер', 'РРЦ'],
    ['# 801', 'Зовнішнє', 'ABS', '-----', '-----'],
    [null, null, 'ТАП сірий', 5990, 7989],
  ];
  const out = run(grid, SOLID_META, 'SOLID 1');
  assert.equal(out.rows.length, 1);
  assert.equal(out.rows[0].specs['Кромка'], 'ТАП сірий');
});

test('SOLID: одна модель має обидві схеми відкривання окремими товарами', () => {
  const grid = [
    ['Модель / фото', 'Схема відкр.', 'Кромка', 'Дилер', 'РРЦ'],
    ['# 801', 'Зовнішнє', 'ТАП сірий', 5990, 7989],
    [null, 'Внутрішнє', 'ТАП сірий', 6500, 8669],
  ];
  const { rows } = run(grid, SOLID_META, 'SOLID 1');
  assert.equal(rows.length, 2);
  assert.notEqual(rows[0].sku, rows[1].sku, 'схема входить у ключ, інакше друга ціна затерла б першу');
  assert.equal(rows.find((r) => r.specs['Схема відкривання'] === 'Внутрішнє').costOriginal, 6500);
});

test('Modern: товар відрізняє декор, і кома в ньому дає кілька товарів', () => {
  const grid = [
    ['Фото', 'Декор', 'Тип скла', 'ДИЛЕР, грн', 'РОЗДРІБ, грн', null,
     'Фото', 'Декор', 'Тип скла', 'ДИЛЕР, грн', 'РОЗДРІБ, грн'],
    ['МОДЕРН # CL-01', null, null, null, null, null, 'МОДЕРН #CL-02', null, null, null, null],
    [null, 'Дуб світлий', null, 5170, 6889, null, null, 'Дуб світлий', null, 5780, 7709],
    [null, 'Дуб Пряний, Дуб Меланж', null, 5690, 7589, null, null, null, null, null, null],
  ];
  const { rows } = run(grid, MODERN_META, 'Modern');

  assert.equal(rows.length, 4);
  const spicy = rows.find((r) => r.specs['Декор'] === 'Дуб Пряний');
  assert.equal(spicy.costOriginal, 5690);
  assert.equal(spicy.specs['Модель'], 'МОДЕРН # CL-01');
});

test('ціна без назви варіанта не зникає мовчки, а йде у звіт', () => {
  const grid = [
    ['Фото', 'Декор', 'Тип скла', 'ДИЛЕР, грн', 'РОЗДРІБ, грн'],
    ['МОДЕРН # CL-01', null, null, null, null],
    [null, 'Дуб світлий', null, 5170, 6889],
    [null, null, null, 7590, 10119],
  ];
  const out = run(grid, MODERN_META, 'Modern');
  assert.equal(out.rows.length, 1);
  assert.deepEqual(out.skipped(), [
    { sheet: 'Modern', reason: 'ціна є, але назви варіанта немає', count: 1 },
  ]);
});

test('дата в шапці ціною не стає', () => {
  const grid = [
    [null, null, null, 46183, null],
    ['Модель / фото', 'Схема відкр.', 'Кромка', 'Дилер', 'РРЦ'],
    ['# 801', 'Зовнішнє', 'ТАП сірий', 5990, 7989],
  ];
  const { rows } = run(grid, SOLID_META, 'SOLID 1');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].costOriginal, 5990);
});

test('погонаж під таблицею дверей читається окремим читачем, не цим', () => {
  const grid = [
    ['Модель / фото', 'Схема відкр.', 'Кромка', 'Дилер', 'РРЦ'],
    ['# 801', 'Зовнішнє', 'ТАП сірий', 5990, 7989],
    ['ПОГОНАЖНІ ВИРОБИ СЕРІЇ "SOLID"', null, null, null, null],
    ['Найменування погонажних виробів', null, null, 'Дилер', 'РРЦ'],
    ['Коробка пласка (URBAN 44мм)', null, null, 860, 1149],
  ];
  const { rows } = run(grid, SOLID_META, 'SOLID 1');
  assert.equal(rows.length, 1, 'нижче заголовка погонажу цей читач не працює');
  assert.equal(rows[0].specs['Модель'], '# 801');
});

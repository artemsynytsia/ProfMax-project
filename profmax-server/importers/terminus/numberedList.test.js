const test = require('node:test');
const assert = require('node:assert');
const { readNumberedList } = require('./numberedList');
const { createCollector } = require('./collector');

const META = {
  category: 'handles', subcategory: 'hinges', title: 'Фурнітура Terminus',
  numCol: 0, nameCol: 1, modelCol: 4, colourCol: 6, unitCol: 7, dealerCol: 9, retailCol: 10,
};

function gridFixture() {
  return [
    [null, null, null, null, 'ПРАЙС-ЛИСТ', null, null, null, null, null, null],
    ['№', 'Найменування', null, null, 'Модель', null, 'Колір', 'Од. вим.', null, 'Опт Дилер, грн', 'РОЗДРІБ, грн'],
    [1, 'Завіса прихована 30 х 110', null, null, 'OTLAV Invisacta IN300', null, 'мат.хром.', 'шт.', null, 1029, 1287],
    [2, 'Алюм. колпачок для завіси IN300', null, null, 'OTLAV Invisacta IN300', null, 'мат.хром.', 'шт.', null, 34, 43],
    [3, 'Механізм замка AGB Mediana Polaris', null, null, 'AGB', null, 'хром', 'шт.', null, 900, 1125],
    [4, 'Ручка COMIT TREND', null, null, 'COMIT', null, 'хром', 'шт.', null, 700, 875],
    [2, 'Врізка механізма замка (полотно)', null, null, null, null, null, 'шт.', null, 250, 250],
    ['РЕКОМЕНДАЦІЇ по кількості завіс', null, null, null, null, null, null, null, null, null, null],
    [null, null, null, 600, null, 700, null, 800, null, 900, null],
    [2300, null, null, 4, null, 4, null, 4, null, 4, null],
  ];
}

function run(grid) {
  const out = createCollector();
  readNumberedList(grid, META, 'ФУРНІТУРА', out);
  return out;
}

test('таблиця рекомендацій не стає товарами по дві гривні', () => {
  const { rows } = run(gridFixture());
  assert.ok(
    rows.every((r) => r.costOriginal > 10),
    'кількість завіс у ціновій колонці — не ціна: ' + JSON.stringify(rows.map((r) => r.costOriginal)),
  );
});

test('підрозділ визначається за найменуванням', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.find((r) => r.specs['Найменування'].startsWith('Завіса')).subcategory, 'hinges');
  assert.equal(rows.find((r) => r.specs['Найменування'].startsWith('Механізм замка')).subcategory, 'locks');
  assert.equal(rows.find((r) => r.specs['Найменування'].startsWith('Ручка')).subcategory, 'door');
  assert.equal(rows.find((r) => r.specs['Найменування'].startsWith('Алюм. колпачок')).subcategory, 'hinges');
});

test('послуга врізки товаром не стає', () => {
  const out = run(gridFixture());
  assert.equal(out.rows.some((r) => r.specs['Найменування'].startsWith('Врізка')), false);
  assert.ok(out.skipped().some((s) => s.reason === 'послуга, а не товар'));
});

test('колір входить у ключ — одна завіса буває двох кольорів', () => {
  const grid = gridFixture();
  grid.splice(3, 0, [3, 'Завіса прихована 30 х 110', null, null, 'OTLAV Invisacta IN300', null, 'ЧОРНИЙ', 'шт.', null, 1100, 1375]);
  const { rows } = run(grid);
  const hinges = rows.filter((r) => r.specs['Найменування'] === 'Завіса прихована 30 х 110');
  assert.equal(hinges.length, 2);
  assert.notEqual(hinges[0].sku, hinges[1].sku);
});

test('товари лягають у категорію ручок і фурнітури', () => {
  const { rows } = run(gridFixture());
  assert.ok(rows.every((r) => r.category === 'handles'));
});

test('рядок без номера або без назви товаром не стає', () => {
  const grid = gridFixture();
  grid.splice(6, 0, [null, null, null, null, null, null, null, null, null, 555, 700]);
  const { rows } = run(grid);
  assert.equal(rows.some((r) => r.costOriginal === 555), false);
});

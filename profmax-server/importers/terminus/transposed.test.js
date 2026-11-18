const test = require('node:test');
const assert = require('node:assert');
const { readTransposed } = require('./transposed');
const { createCollector } = require('./collector');

const META = {
  category: 'doors', subcategory: 'interior', title: 'Двері FREZZATO',
  labelCol: 1, firstModelCol: 2, noteCol: 7,
};

function gridFixture() {
  return [
    [null, null, null, 'ПРАЙС-ЛИСТ (10.06.2026)', null, null, null, null],
    ['Назва моделі', null, '704.1.', '704.2.', '704.3.', null, null, null],
    ['Зображення', null, null, null, null, null, null, null],
    ['ЦІНА, грн', null, null, null, null, null, null, 'Щитове полотно з пласкою поверхнею'],
    [null, 'Дилер', 5360, 5460, 5560, null, null, null],
    [null, 'Роздріб', 7149, 7280, 7415, null, null, null],
    ['Назва моделі', null, '24.1.', '24.2.', null, null, null, null],
    ['ЦІНА, грн', null, null, null, null, null, null, 'Щитове полотно з фрезеруванням'],
    [null, 'Дилер', 6060, 6060, null, null, null, null],
    [null, 'Роздріб', 8079, 8079, null, null, null, null],
  ];
}

function run(grid, meta = META) {
  const out = createCollector();
  readTransposed(grid, meta, 'FREZZATO - BRANDU', out);
  return out;
}

test('кожна колонка моделі стає товаром зі своєю ціною', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.length, 5);
  assert.equal(rows.find((r) => r.specs['Модель'] === '704.2.').costOriginal, 5460);
  assert.equal(rows.find((r) => r.specs['Модель'] === '24.1.').costOriginal, 6060);
});

test('опис блоку потрапляє в характеристики', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.find((r) => r.specs['Модель'] === '704.1.').specs['Опис'], 'Щитове полотно з пласкою поверхнею');
});

test('повторена назва моделі — це кольори того самого полотна, а не три товари', () => {
  const grid = gridFixture();
  grid[1] = ['Назва моделі', null, '704.', '704.', '704.', null, null, null];
  const out = run(grid, { ...META, colours: 'Біла емаль, Crema емаль, Сіра емаль' });

  const seven = out.rows.filter((r) => r.specs['Модель'] === '704.');
  assert.equal(seven.length, 3, 'читач віддає три рядки — злиття робить index.js за однаковим ключем');
  assert.equal(new Set(seven.map((r) => r.sku)).size, 1, 'ключ у них однаковий');
  assert.equal(seven[0].specs['Доступні кольори'], 'Біла емаль, Crema емаль, Сіра емаль');
});

test('фото шукається в колонці своєї моделі', () => {
  const { rows } = run(gridFixture());
  const model = rows.find((r) => r.specs['Модель'] === '704.3.');
  assert.equal(model.photo.panelCol, 4);
  assert.equal(model.photo.modelRow, 1);
});

test('без рядка «Дилер» береться «Роздріб» із нульовою націнкою', () => {
  const grid = gridFixture();
  grid[4][2] = null;
  const { rows } = run(grid);
  const first = rows.find((r) => r.specs['Модель'] === '704.1.');
  assert.equal(first.costOriginal, 7149);
  assert.equal(first.markupPercent, null);
});

test('останній блок не бере ціни з чужої таблиці нижче', () => {
  // У файлі під останнім блоком моделей іде таблиця ТАП — торцевих
  // профілів по 1140. Без межі блоку двері за 8399 діставали цю ціну.
  const grid = [
    ['Назва моделі', null, 'Lira 04 ПГ', 'Lira 01 ПО', null, null, null, null],
    ['Зображення', null, null, null, null, null, null, null],
    ['ЦІНА, грн', null, null, null, null, null, null, null],
    [null, 'Роздріб', 8399, 8909, null, null, null, null],
    ['ТАП( Торцевий алюмінієвий профіль)', null, null, null, null, null, null, null],
    [null, null, 'Зов.ТАП(С)', 'Зов.ТАП(Ч)', null, null, null, null],
    ['ЦІНА, грн', null, null, null, null, null, null, null],
    [null, 'Дилер', 1140, 1840, null, null, null, null],
  ];
  const { rows } = run(grid);
  assert.equal(rows.find((r) => r.specs['Модель'] === 'Lira 04 ПГ').costOriginal, 8399);
  assert.equal(rows.find((r) => r.specs['Модель'] === 'Lira 01 ПО').costOriginal, 8909);
});

test('блок без жодної ціни не дає товарів', () => {
  const grid = gridFixture();
  grid[4][2] = null; grid[5][2] = null;
  const out = run(grid);
  assert.equal(out.rows.some((r) => r.specs['Модель'] === '704.1.'), false);
  assert.equal(out.skipped()[0].reason, 'ціна відсутня або ≤ 0');
});

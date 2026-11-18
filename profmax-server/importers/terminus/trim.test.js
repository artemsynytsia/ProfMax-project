const test = require('node:test');
const assert = require('node:assert');
const { readTrim } = require('./trim');
const { createCollector } = require('./collector');

const META = {
  category: 'doors', title: 'Двері SOLID',
  trimPanels: [0, 6], trimNameCol: 0, trimDealerCol: 3, trimRetailCol: 4,
};

function gridFixture() {
  return [
    ['Модель / фото', 'Схема відкр.', 'Кромка', 'Дилер', 'РРЦ', null, 'Модель / фото', 'Схема відкр.', 'Кромка', 'Дилер', 'РРЦ'],
    ['# 801', 'Зовнішнє', 'ТАП сірий', 5990, 7989, null, '# 802', 'Зовнішнє', 'ТАП сірий', 7200, 9599],
    ['ПОГОНАЖНІ ВИРОБИ СЕРІЇ "SOLID" - покриття категорії №1', null, null, null, null, null, null, null, null, null, null],
    ['Найменування погонажних виробів', null, null, 'Дилер', 'РРЦ', null, 'Найменування погонажних виробів', null, null, 'Дилер', 'РРЦ'],
    ['КОМПЛАНАРНИЙ ПОГОНАЖ', null, null, null, null, null, 'INSIDE ПОГОНАЖ', null, null, null, null],
    ['Коробка пласка (URBAN 44мм) (1 стойова)', null, null, 860, 1149, null, 'Дверний короб INSIDE 44 (80*30*2100)', null, null, 950, 1269],
    ['Лиштва Urban зовнішня', null, null, 320, 429, null, 'Лиштва пласка INSIDE (91*10*2150)', null, null, 350, 469],
    [null, null, null, null, null, null, 'ОСОБЛИВОСТІ серії "SOLID"', null, null, null, null],
    [null, null, null, null, null, null, 1, 'Товщина всіх полотен складає 45 мм', null, null, null],
  ];
}

function run(grid) {
  const out = createCollector();
  readTrim(grid, META, 'SOLID 1', out);
  return out;
}

test('читається тільки те, що нижче заголовка погонажу', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.some((r) => r.costOriginal === 5990), false, 'двері не мають потрапити в погонаж');
  assert.equal(rows.length, 4);
});

test('обидві колонки погонажу прочитані', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.find((r) => r.name.startsWith('Коробка пласка')).costOriginal, 860);
  assert.equal(rows.find((r) => r.name.startsWith('Дверний короб INSIDE')).costOriginal, 950);
});

test('усе лягає в розділ коробів і лиштви', () => {
  const { rows } = run(gridFixture());
  assert.ok(rows.every((r) => r.subcategory === 'frames' && r.category === 'doors'));
});

test('підзаголовок групи стає характеристикою, а не товаром', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.some((r) => r.name === 'КОМПЛАНАРНИЙ ПОГОНАЖ'), false);
  assert.equal(rows.find((r) => r.name.startsWith('Коробка пласка')).specs['Група'], 'КОМПЛАНАРНИЙ ПОГОНАЖ');
});

test('нумерований перелік особливостей товарами не стає', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.some((r) => r.name.includes('Товщина всіх полотен')), false);
});

test('аркуш без погонажу не дає нічого', () => {
  const grid = [
    ['Модель / фото', 'Схема відкр.', 'Кромка', 'Дилер', 'РРЦ'],
    ['# 801', 'Зовнішнє', 'ТАП сірий', 5990, 7989],
  ];
  assert.equal(run(grid).rows.length, 0);
});

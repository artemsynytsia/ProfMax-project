const test = require('node:test');
const assert = require('node:assert');
const { readDecorList } = require('./decorList');
const { createCollector } = require('./collector');

const META = {
  category: 'doors', subcategory: 'interior', title: 'Двері CLASSIC',
  modelCol: 0, decorCol: 3, unitCol: 6, dealerCol: 7, retailCol: 8,
};

function gridFixture() {
  return [
    [null, null, null, null, 46183, null, null, null, null],
    ['Серія CLASSIC (натуральний шпон)', null, null, null, null, null, 'Од. вим.', 'ОПТ\nДилер', 'РОЗДРІБ'],
    ['03 ПГ (глухе)', null, null, 'Дуб Світлий', null, null, 'од.', 5230, 6969],
    [null, null, null, 'Дуб Темний', null, null, null, 5320, 7089],
    ['ПОГОНАЖНІ ВИРОБИ', null, null, null, null, null, null, null, null],
    ['Дверний короб Плаский телескоп. (80*36*2100)', null, null, 'Дуб Світлий', null, null, 'од.', 770, 1029],
    [null, null, null, 'Дуб Браун', null, null, null, 840, 1119],
  ];
}

function run(grid) {
  const out = createCollector();
  readDecorList(grid, META, 'Classic', out);
  return out;
}

test('назва моделі протягується вниз, ціна йде по рядку', () => {
  const { rows } = run(gridFixture());
  const dark = rows.find((r) => r.specs['Декор'] === 'Дуб Темний' && r.subcategory === 'interior');
  assert.equal(dark.specs['Модель'], '03 ПГ (глухе)');
  assert.equal(dark.costOriginal, 5320);
});

test('нижче «ПОГОНАЖНІ ВИРОБИ» товари йдуть у розділ коробів', () => {
  const { rows } = run(gridFixture());
  const frame = rows.find((r) => r.specs['Модель'].startsWith('Дверний короб'));
  assert.equal(frame.subcategory, 'frames');
  assert.equal(frame.costOriginal, 770);
  assert.equal(frame.name, 'Дверний короб Плаский телескоп. (80*36*2100)', 'без прefiксу «Двері CLASSIC»');

  const brown = rows.find((r) => r.specs['Декор'] === 'Дуб Браун');
  assert.equal(brown.subcategory, 'frames');
  assert.equal(brown.costOriginal, 840);
});

test('двері не потрапляють у розділ коробів', () => {
  const { rows } = run(gridFixture());
  const doors = rows.filter((r) => r.subcategory === 'interior');
  assert.equal(doors.length, 2);
});

test('комірка з переліком декорів дає товар на кожен', () => {
  const grid = gridFixture();
  grid[2][3] = 'Дуб Браун; Дуб Даймонд, Ясень Білий';
  const { rows } = run(grid);
  // Фільтруємо за ціною, а не за моделлю: «Дуб Темний» нижче має ту саму
  // модель, але свою ціну, і потрапив би в підрахунок
  const made = rows.filter((r) => r.costOriginal === 5230);
  assert.equal(made.length, 3);
  assert.deepEqual(
    made.map((r) => r.specs['Декор']).sort(),
    ['Дуб Браун', 'Дуб Даймонд', 'Ясень Білий'],
  );
});

test('заголовок серії моделлю не стає', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.some((r) => r.specs['Модель'].startsWith('Серія')), false);
});

test('усі декори однієї моделі мають спільний якір фото', () => {
  const { rows } = run(gridFixture());
  const doors = rows.filter((r) => r.specs['Модель'] === '03 ПГ (глухе)');
  assert.equal(doors.length, 2);
  assert.equal(doors[0].photo.modelRow, 2, 'якір — рядок, де стоїть назва моделі');
  assert.equal(doors[1].photo.modelRow, 2, 'а не власний рядок декора');
});

test('одиниця виміру зберігається як характеристика', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.find((r) => r.specs['Декор'] === 'Дуб Світлий').specs['Одиниця'], 'од.');
});

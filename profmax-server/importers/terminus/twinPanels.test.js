const test = require('node:test');
const assert = require('node:assert');
const { readTwinPanels } = require('./twinPanels');
const { createCollector } = require('./collector');

const META = { category: 'doors', subcategory: 'interior', title: 'Двері LITE' };

/** Дві дзеркальні таблиці: панелі починаються з колонок 0 і 7. */
function gridFixture() {
  return [
    [null, null, null, 'ПРАЙС-ЛИСТ "LIGHT" 10.06.2026', null, null, null, null, null, null, null, null, null],
    ['ФОТО', 'Декор', null, 'Тип Скла', 'Ціна\nДИЛЕР, грн', 'Ціна\nРОЗДРІБ, грн', null,
     'ФОТО', 'Декор', null, 'Тип Скла', 'Ціна\nДИЛЕР, грн', 'Ціна\nРОЗДРІБ, грн'],
    ['ПК-01', null, null, null, null, null, null, 'ПК-02', null, null, null, null, null],
    [null, 'Кат.1 (еко-шпон)', 'Дуб Перлинний', 'Глуха модель', 2640, 3519, null,
     null, 'Кат.1 (еко-шпон)', 'Дуб Перлинний', 'Глуха модель', 3890, 5189],
    [null, null, 'Дуб Класичний', null, null, null, null,
     null, null, 'Дуб Класичний', null, null, null],
  ];
}

function run(grid) {
  const out = createCollector();
  readTwinPanels(grid, META, 'LITE', out);
  return out;
}

test('ціна протягується вниз по групі декорів', () => {
  const { rows } = run(gridFixture());
  const classic = rows.find((r) => r.specs['Модель'] === 'ПК-01' && r.specs['Декор'] === 'Дуб Класичний');
  assert.equal(classic.costOriginal, 2640);
});

test('права панель — окрема модель зі своєю ціною', () => {
  const { rows } = run(gridFixture());
  const right = rows.find((r) => r.specs['Модель'] === 'ПК-02' && r.specs['Декор'] === 'Дуб Класичний');
  assert.equal(right.costOriginal, 3890);
  assert.equal(right.photo.panelCol, 7);
});

test('усі чотири комбінації стають товарами', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.length, 4);
});

test('рядок несе поля, на які покладається імпорт', () => {
  const { rows } = run(gridFixture());
  const row = rows.find((r) => r.specs['Модель'] === 'ПК-01' && r.specs['Декор'] === 'Дуб Перлинний');
  assert.equal(row.sheet, 'LITE');
  assert.equal(row.category, 'doors');
  assert.equal(row.subcategory, 'interior');
  assert.equal(row.currency, 'UAH');
  assert.equal(row.priceUnit, 'item');
  assert.equal(row.markupPercent, null);
  assert.equal(row.name, 'Двері LITE ПК-01');
  assert.equal(row.specs['Категорія покриття'], 'Кат.1 (еко-шпон)');
  assert.equal(row.photo.modelRow, 2);
  assert.equal(row.photo.panelCol, 0);
  assert.ok(row.sku.startsWith('terminus/lite/пк-01/'));
});

test('нульова ціна не стає товаром і потрапляє у звіт', () => {
  const grid = gridFixture();
  grid[3][4] = 0;      // дилер
  grid[3][5] = -1;     // роздріб
  const out = run(grid);

  const left = out.rows.filter((r) => r.photo.panelCol === 0);
  assert.equal(left.length, 0);
  assert.deepEqual(out.skipped().find((s) => s.sheet === 'LITE'), {
    sheet: 'LITE', reason: 'ціна відсутня або ≤ 0', count: 2,
  });
});

test('нуль перебиває успадковану ціну, а не проходить повз', () => {
  const grid = gridFixture();
  grid[4][4] = 0;      // у другого декора з'явився явний нуль
  grid[4][5] = -1;
  const out = run(grid);
  const classic = out.rows.find((r) => r.specs['Модель'] === 'ПК-01' && r.specs['Декор'] === 'Дуб Класичний');
  assert.equal(classic, undefined);
});

test('комірка з кількома декорами дає кілька товарів з однією ціною', () => {
  const grid = gridFixture();
  grid[3][2] = 'Дуб Браун; Дуб Даймонд';
  const { rows } = run(grid);
  const brown = rows.find((r) => r.specs['Декор'] === 'Дуб Браун');
  const diamond = rows.find((r) => r.specs['Декор'] === 'Дуб Даймонд');
  assert.equal(brown.costOriginal, 2640);
  assert.equal(diamond.costOriginal, 2640);
  assert.notEqual(brown.sku, diamond.sku);
});

test('нижче «ПОГОНАЖНІ ВИРОБИ» товари йдуть у розділ коробів', () => {
  const grid = gridFixture();
  grid.push(['ПОГОНАЖНІ ВИРОБИ', null, null, null, null, null, null, null, null, null, null, null, null]);
  grid.push(['Добір телескопічний 50х10х2070', null, null, null, null, null, null, null, null, null, null, null, null]);
  grid.push([null, 'Кат.1 (еко-шпон)', 'Дуб Перлинний', null, 140, 189, null,
             null, null, null, null, null, null]);

  const { rows } = run(grid);
  const trim = rows.find((r) => r.specs['Модель'] === 'Добір телескопічний 50х10х2070');
  assert.equal(trim.subcategory, 'frames');
  assert.equal(trim.costOriginal, 140);
  assert.equal(trim.name, 'Добір телескопічний 50х10х2070', 'короб не називається «Двері LITE …»');
  assert.equal(trim.specs['Серія'], 'Двері LITE', 'серія лишається в характеристиках');

  const door = rows.find((r) => r.specs['Модель'] === 'ПК-01');
  assert.equal(door.subcategory, 'interior', 'двері вище заголовка не мають стати погонажем');
});

test('заголовок погонажу діє на обидві панелі, навіть коли стоїть лише в лівій', () => {
  const grid = gridFixture();
  grid.push(['ПОГОНАЖНІ ВИРОБИ', null, null, null, null, null, null, null, null, null, null, null, null]);
  grid.push([null, null, null, null, null, null, null, 'Лиштва пласка телескопічна', null, null, null, null, null]);
  grid.push([null, null, null, null, null, null, null,
             null, 'Кат.1 (еко-шпон)', 'Дуб Перлинний', null, 210, 279]);

  const { rows } = run(grid);
  const right = rows.find((r) => r.specs['Модель'] === 'Лиштва пласка телескопічна');
  assert.equal(right.photo.panelCol, 7);
  assert.equal(right.subcategory, 'frames');
});

test('прочерк не стає характеристикою', () => {
  const grid = gridFixture();
  grid[3][3] = '-----';      // тип скла
  const { rows } = run(grid);
  const row = rows.find((r) => r.specs['Модель'] === 'ПК-01' && r.specs['Декор'] === 'Дуб Перлинний');
  assert.equal('Тип скла' in row.specs, false);
});

test('без дилерської ціни береться роздрібна, і націнка обнуляється', () => {
  const grid = gridFixture();
  grid[3][4] = null;
  const { rows } = run(grid);
  const row = rows.find((r) => r.specs['Модель'] === 'ПК-01' && r.specs['Декор'] === 'Дуб Перлинний');
  assert.equal(row.costOriginal, 3519);
  assert.equal(row.markupPercent, null);
});

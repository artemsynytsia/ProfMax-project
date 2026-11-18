const test = require('node:test');
const assert = require('node:assert');
const { pickPrice, findPriceColumns, readTrimHeader } = require('./cell');

// ── pickPrice ───────────────────────────────────────────────
test('роздрібна ціна має пріоритет над гуртовою без додаткової націнки', () => {
  assert.deepEqual(pickPrice(3690, 4990), { cost: 4990, markupPercent: 0 });
});

test('роздрібний прайс не успадковує націнку категорії', () => {
  assert.deepEqual(pickPrice(null, 4990), { cost: 4990, markupPercent: 0 });
});

test('без дійсної роздрібної ціни гуртова не видається за продажну', () => {
  for (const retail of [null, undefined, 0, -1, '4990', 'уточнюйте']) {
    assert.equal(pickPrice(3690, retail), null);
  }
});

test('нуль і від’ємне — це відсутність ціни, а не безкоштовно', () => {
  assert.equal(pickPrice(0, -1), null);
  assert.equal(pickPrice(0, 0), null);
});

test('текст на місці ціни не є ціною', () => {
  assert.equal(pickPrice('за домовленістю', 'уточнюйте'), null);
  assert.equal(pickPrice('3690', null), null);
});

// ── findPriceColumns ────────────────────────────────────────
test('у повному прайсі знаходить і гурт, і роздріб для полотна й комплекту', () => {
  const grid = [
    ['Модель', null, 'Фото', null, 'Декор', 'Скло', 'Ціна, грн/шт Гурт', null, null, null, 'Ціна, грн/шт Роздріб'],
    [null, null, null, null, null, null, 'Полотно', null, 'Копмлект (полотно, коробка 80, лиштва)', null, 'Полотно', null, 'Копмлект (полотно, коробка 80, лиштва)'],
  ];
  assert.deepEqual(findPriceColumns(grid), {
    headerRow: 0,
    blade: { dealer: 6, retail: 10 },
    set: { dealer: 8, retail: 12 },
  });
});

test('у роздрібному зрізі гуртових колонок немає', () => {
  const grid = [
    ['Модель', null, 'Фото', null, 'Декор', 'Скло', 'Ціна, грн/шт Роздріб'],
    [null, null, null, null, null, null, 'Полотно', null, 'Копмлект (полотно, коробка 80, лиштва)'],
  ];
  assert.deepEqual(findPriceColumns(grid), {
    headerRow: 0,
    blade: { dealer: null, retail: 6 },
    set: { dealer: null, retail: 8 },
  });
});

test('шапка знаходиться під рядками з датою й телефонами', () => {
  const grid = [
    [' 15.06.2026 '],
    ['Мар’яна - viber, telegram - 097 74'],
    ['Модель', null, 'Фото', null, 'Декор', 'молдинг', 'Ціна, грн / шт Гурт'],
    [null, null, null, null, null, null, 'Полотно', null, 'Копмлект (полотно, коробка 80, лиштва)'],
  ];
  assert.equal(findPriceColumns(grid).headerRow, 2);
  assert.equal(findPriceColumns(grid).blade.dealer, 6);
});

test('без шапки з цінами повертає null замість вгадування колонок', () => {
  assert.equal(findPriceColumns([['Модель', 'Декор']]), null);
});

// ── readTrimHeader ──────────────────────────────────────────
test('шапка погонажу розрізняє стійку й комплект у двох цінах', () => {
  const row = [null, null, null, null, null, null, 'Гурт стійка', null, 'Гурт комплект', null, 'Роздріб стійка', null, 'Роздріб комплект'];
  assert.deepEqual(readTrimHeader(row), {
    post: { dealer: 6, retail: 10 },
    set: { dealer: 8, retail: 12 },
  });
});

test('блок доборів продається лише стійками, комплекту в шапці немає', () => {
  const row = [null, null, null, null, null, null, 'Роздріб стійка'];
  assert.deepEqual(readTrimHeader(row), {
    post: { dealer: null, retail: 6 },
    set: { dealer: null, retail: null },
  });
});

test('рядок, що не є шапкою погонажу, шапкою не вважається', () => {
  assert.equal(readTrimHeader([null, null, 'Коробочний брус 80*2060', null, null, null, 780]), null);
  assert.equal(readTrimHeader(['ПП плівка: білий матовий']), null);
});

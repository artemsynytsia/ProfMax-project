const test = require('node:test');
const assert = require('node:assert');
const { pickPrice, splitDecors, findPanelStarts, isMissing } = require('./cell');

test('isMissing упізнає позначки «варіанта не існує»', () => {
  assert.equal(isMissing('-----'), true);
  assert.equal(isMissing('—'), true);
  assert.equal(isMissing('неможливо'), true);
  assert.equal(isMissing('Не можливо'), true);
  assert.equal(isMissing('Дуб Перлинний'), false);
  assert.equal(isMissing(''), false);
});

test('splitDecors не робить декором прочерк', () => {
  assert.deepEqual(splitDecors('-----'), []);
  assert.deepEqual(splitDecors('Дуб Браун, -----'), ['Дуб Браун']);
});

test('pickPrice бере дилерську ціну, а націнку лишає категорії', () => {
  assert.deepEqual(pickPrice(5990, 7989), { cost: 5990, markupPercent: null });
});

test('без дилерської ціни береться роздрібна, і націнка лишається за категорією', () => {
  assert.deepEqual(pickPrice('-----', 8079), { cost: 8079, markupPercent: null });
  assert.deepEqual(pickPrice(null, 8079), { cost: 8079, markupPercent: null });
});

test('нуль і мінус — це не ціна: саме так позначені ЕСКІМО та ФУНДУК у NF', () => {
  assert.equal(pickPrice(0, -1), null);
  assert.equal(pickPrice('неможливо', 'неможливо'), null);
  assert.equal(pickPrice(null, null), null);
});

test('текстове «5990» ціною не вважається', () => {
  assert.equal(pickPrice('5990', null), null);
});

test('splitDecors розбиває комірку з кількома декорами', () => {
  assert.deepEqual(
    splitDecors('Дуб Браун; Дуб Даймонд, Дуб Пряний'),
    ['Дуб Браун', 'Дуб Даймонд', 'Дуб Пряний'],
  );
  assert.deepEqual(splitDecors('Ясен Білий емаль,\nЯсен Крема'), ['Ясен Білий емаль', 'Ясен Крема']);
});

test('splitDecors лишає одиничну назву цілою', () => {
  assert.deepEqual(splitDecors('БІЛИЙ МАТ'), ['БІЛИЙ МАТ']);
  assert.deepEqual(splitDecors(null), []);
});

test('splitDecors відкидає уламки пунктуації', () => {
  assert.deepEqual(splitDecors('Бук, , ;'), ['Бук']);
});

test('findPanelStarts знаходить обидві дзеркальні таблиці', () => {
  const grid = [
    [null, null, 'ПРАЙС-ЛИСТ'],
    ['ФОТО', 'Декор', null, 'Тип скла', 'Дилер', 'Роздріб', null, 'ФОТО', 'Декор'],
  ];
  assert.deepEqual(findPanelStarts(grid, /^фото$/i), [0, 7]);
});

test('findPanelStarts повертає порожньо, якщо шапки немає', () => {
  assert.deepEqual(findPanelStarts([[null, 'щось']], /^фото$/i), []);
});

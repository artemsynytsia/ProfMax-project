const test = require('node:test');
const assert = require('node:assert');
const { normalizeSize, INVALID_SIZE, MIN_MM, MAX_MM } = require('./openingSize');

test('порожній крок — це не помилка, а «Пропустити»', () => {
  for (const body of [{}, { width_mm: '', height_mm: '' }, { width_mm: '   ', height_mm: null }]) {
    assert.equal(normalizeSize(body), null, `${JSON.stringify(body)} прийнято за розмір`);
  }
});

test('обидві сторони на місці — заявка йде в монтаж', () => {
  assert.deepEqual(normalizeSize({ width_mm: '1200', height_mm: '1400' }), { width: 1200, height: 1400 });
});

test('одна сторона без другої — це недописане поле, а не половина розміру', () => {
  assert.equal(normalizeSize({ width_mm: '1200' }), INVALID_SIZE);
  assert.equal(normalizeSize({ height_mm: '1400' }), INVALID_SIZE);
});

test('пробіл у «1 200» людина ставить сама — приймаємо', () => {
  assert.deepEqual(normalizeSize({ width_mm: '1 200', height_mm: 1400 }), { width: 1200, height: 1400 });
});

test('найтиповіші сантиметри відхиляємо', () => {
  // «120 на 140» — це сантиметри. Мовчки записати їх як міліметри
  // означало б замовити вікно завбільшки з поштову скриньку.
  assert.equal(normalizeSize({ width_mm: '120', height_mm: '140' }), INVALID_SIZE);
  // Але сама межа лишається придатним розміром: 300 мм — це кватирка,
  // а не помилка.
  assert.equal(normalizeSize({ width_mm: String(MIN_MM), height_mm: String(MIN_MM) }).width, MIN_MM);
});

test('зайвий нуль не проходить', () => {
  assert.equal(normalizeSize({ width_mm: String(MAX_MM + 1), height_mm: '1400' }), INVALID_SIZE);
});

test('нуль і мінус розміром не є', () => {
  assert.equal(normalizeSize({ width_mm: '0', height_mm: '0' }), INVALID_SIZE);
  assert.equal(normalizeSize({ width_mm: '-1200', height_mm: '1400' }), INVALID_SIZE);
});

test('літери в полі не стають числом', () => {
  assert.equal(normalizeSize({ width_mm: 'abc', height_mm: '1400' }), INVALID_SIZE);
  assert.equal(normalizeSize({ width_mm: '1200мм', height_mm: '1400' }), INVALID_SIZE);
});

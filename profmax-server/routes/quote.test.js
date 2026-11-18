const test = require('node:test');
const assert = require('node:assert');
const { parseMoney } = require('./quote');

test('порожнє поле означає «не міняти», а не нуль', () => {
  // COALESCE у запиті лишить те, що вже було. Якби порожнє поле давало
  // 0, майстер, уточнивши лише вартість робіт, обнуляв би товар.
  for (const empty of [undefined, null, '']) {
    assert.equal(parseMoney(empty), null, `${JSON.stringify(empty)} прийнято за суму`);
  }
});

test('звичайна сума розбирається', () => {
  assert.equal(parseMoney('8700'), 8700);
  assert.equal(parseMoney(8700), 8700);
});

test('кома як десятковий роздільник — звичний спосіб запису', () => {
  assert.equal(parseMoney('8700,50'), 8700.5);
  assert.equal(parseMoney('8700.50'), 8700.5);
});

test('пробіли всередині числа не заважають', () => {
  assert.equal(parseMoney('8 700'), 8700);
});

test('копійки округлюються до двох цифр — як і колонка в базі', () => {
  assert.equal(parseMoney('10.005'), 10.01);
  assert.equal(parseMoney('10.004'), 10);
});

test('нуль дозволений: монтаж буває безкоштовним', () => {
  assert.equal(parseMoney('0'), 0);
});

test('мінус і сміття відхиляються окремо від «не міняти»', () => {
  // undefined тут означає «введене сумою не є» — обробник відповість
  // 400. Це НЕ те саме, що null («поле не надсилали»).
  assert.equal(parseMoney('-100'), undefined);
  assert.equal(parseMoney('abc'), undefined);
  assert.equal(parseMoney('8700грн'), undefined);
});

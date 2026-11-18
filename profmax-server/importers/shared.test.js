const test = require('node:test');
const assert = require('node:assert');
const { clean, isNum, shortenSku } = require('./shared');

test('clean згортає пробіли й переноси рядків', () => {
  assert.equal(clean('  Дуб   Перлинний\n '), 'Дуб Перлинний');
  assert.equal(clean(null), '');
  assert.equal(clean(undefined), '');
});

test('isNum відкидає числові рядки — у прайсі «5990» текстом це не ціна', () => {
  assert.equal(isNum(10), true);
  assert.equal(isNum('10'), false);
  assert.equal(isNum(NaN), false);
  assert.equal(isNum(null), false);
});

test('shortenSku не чіпає ключ, що вміщається в колонку', () => {
  assert.equal(shortenSku('terminus/lite/пк-01'), 'terminus/lite/пк-01');
});

test('shortenSku тримається межі колонки й не зливає різні довгі ключі', () => {
  const a = shortenSku('x'.repeat(150) + 'а');
  const b = shortenSku('x'.repeat(150) + 'б');
  assert.ok(a.length <= 100);
  assert.ok(b.length <= 100);
  assert.notEqual(a, b);
});

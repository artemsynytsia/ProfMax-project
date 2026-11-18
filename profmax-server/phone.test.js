const test = require('node:test');
const assert = require('node:assert/strict');
const { phoneTail, samePhone } = require('./phone');

test('той самий номер у чотирьох написаннях дає той самий хвіст', () => {
  const tails = [
    '+380 50 123 45 67',
    '0501234567',
    '380501234567',
    '+380501234567',
  ].map(phoneTail);

  assert.deepEqual(new Set(tails), new Set(['501234567']));
});

test('закороткий номер не має хвоста — його ні з чим не порівнюють', () => {
  assert.equal(phoneTail('12345'), null);
  assert.equal(phoneTail(''), null);
  assert.equal(phoneTail(null), null);
});

test('різні написання одного номера — це та сама людина', () => {
  assert.ok(samePhone('+380 50 123 45 67', '0501234567'));
});

test('різні номери не збігаються', () => {
  assert.ok(!samePhone('0501234567', '0509999999'));
});

test('відсутній номер не збігається ні з чим, навіть із таким самим відсутнім', () => {
  assert.ok(!samePhone(null, null));
  assert.ok(!samePhone('', ''));
  assert.ok(!samePhone('0501234567', null));
});

test('закороткий номер не збігається з довгим, що ним закінчується', () => {
  // Інакше «34 45 67» віддало б заявку власникові 050 123 45 67.
  assert.ok(!samePhone('344567', '0501234567'));
});

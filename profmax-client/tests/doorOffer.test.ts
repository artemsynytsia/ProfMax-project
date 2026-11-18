import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doorOffer } from '../src/lib/doorOffer.ts';

const product = (value: string, categoryId = 'doors', subcategoryId = 'interior') => ({
  categoryId, subcategoryId, specs: [{ key: 'Комплектація', label: 'Комплектація', value }],
});

test('explicit leaf and standard set are distinguished without deriving prices', () => {
  assert.deepEqual(doorOffer(product('Полотно')), { kind: 'leaf', standardSet: false });
  assert.deepEqual(doorOffer(product('Дверне полотно, коробка 80 мм, лиштва з крилом 30 мм')), { kind: 'set', standardSet: true });
});
test('extensions and unspecified sets do not receive the standard no-extension description', () => {
  assert.deepEqual(doorOffer(product('Комплект')), { kind: 'set', standardSet: false });
  assert.deepEqual(doorOffer(product('Комплект: полотно, коробка, лиштва, добір')), { kind: 'set', standardSet: false });
  assert.deepEqual(doorOffer(product('Полотно, коробка, лиштва на 2 сторони')), { kind: 'set', standardSet: false });
});
test('accessories, hidden doors and missing composition are not classified', () => {
  assert.equal(doorOffer(product('Коробка')), null);
  assert.equal(doorOffer(product('Полотно', 'handles')), null);
  assert.equal(doorOffer(product('Комплект', 'doors', 'hidden')), null);
  assert.equal(doorOffer(product('')), null);
});

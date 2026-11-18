import { test } from 'node:test';
import assert from 'node:assert/strict';
import { updateCartQuantity } from '../src/lib/cartQuantity.ts';

const items = [
  { product: { id: 'configuration:800', orderProductId: 1 }, quantity: 2 },
  { product: { id: 'configuration:700', orderProductId: 1 }, quantity: 1 },
  { product: { id: 'configuration:leaf700', orderProductId: 2 }, quantity: 3 },
];

test('changing quantity targets configuration identity even when supplier product IDs match', () => {
  const result = updateCartQuantity(items, 'configuration:800', 4);
  assert.deepEqual(result.map((item) => item.quantity), [4, 1, 3]);
  assert.equal(result[1], items[1]);
  assert.equal(result[2], items[2]);
  assert.equal(result[0].product, items[0].product);
  assert.equal(items[0].quantity, 2);
});

test('quantity remains an integer between 1 and the server limit without deleting a line', () => {
  for (const [asked, expected] of [[0, 1], [-5, 1], [100, 99], [2.9, 2]]) {
    const result = updateCartQuantity(items, 'configuration:800', asked);
    assert.equal(result[0].quantity, expected);
    assert.equal(result.length, 3);
  }
  assert.equal(updateCartQuantity(items, 'configuration:800', NaN), items);
});

test('an absent configuration does not alter other lines', () => {
  assert.deepEqual(updateCartQuantity(items, 'configuration:absent', 5), items);
});

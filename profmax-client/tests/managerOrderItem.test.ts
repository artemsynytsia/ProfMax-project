import { test } from 'node:test';
import assert from 'node:assert/strict';
import { managerOrderItem } from '../src/lib/managerOrderItem.ts';
import type { Product } from '../src/type/product';

const product: Product = { id: '81', name: 'Двері', imageUrl: '', imagePath: '', specs: [], price: 100, inStock: true, categoryId: 'doors' };

test('ordinary products retain the manager item payload', () => {
  assert.deepEqual(managerOrderItem(product), { product_id: 81, quantity: 1 });
});
test('configured manager items use the exact database product and configuration', () => {
  assert.deepEqual(managerOrderItem({ ...product, id: 'configuration:42', orderProductId: 101, configurationId: 42 }), { product_id: 101, configuration_id: 42, quantity: 1 });
});
test('unpersisted and malformed choices never turn into a base product or null ID', () => {
  for (const invalid of [
    { ...product, previewOnly: true },
    { ...product, id: 'configuration:42', configurationId: 42 },
    { ...product, id: 'preview:gorgania' },
    { ...product, configurationId: -1, orderProductId: 101 },
    { ...product, configurationId: 0, orderProductId: 101 },
  ]) assert.throws(() => managerOrderItem(invalid));
});

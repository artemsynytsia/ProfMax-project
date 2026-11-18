const test = require('node:test');
const assert = require('node:assert');
const { createCollector } = require('./collector');

test('збирає рядки у звичайний масив', () => {
  const out = createCollector();
  out.rows.push({ sku: 'a' });
  assert.equal(out.rows.length, 1);
});

test('однакові пропуски рахуються разом, різні — окремо', () => {
  const out = createCollector();
  out.skip('NF', 'ціна ≤ 0');
  out.skip('NF', 'ціна ≤ 0');
  out.skip('NF', 'рядок без назви варіанта');
  out.skip('UD', 'ціна ≤ 0');

  assert.deepEqual(out.skipped().sort((a, b) => a.sheet.localeCompare(b.sheet) || a.reason.localeCompare(b.reason)), [
    { sheet: 'NF', reason: 'рядок без назви варіанта', count: 1 },
    { sheet: 'NF', reason: 'ціна ≤ 0', count: 2 },
    { sheet: 'UD', reason: 'ціна ≤ 0', count: 1 },
  ]);
});

test('без пропусків список порожній', () => {
  assert.deepEqual(createCollector().skipped(), []);
});

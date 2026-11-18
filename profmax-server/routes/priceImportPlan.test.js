const test = require('node:test');
const assert = require('node:assert/strict');
const { buildPlan, planIdentity, issueToken, verifyToken, PLAN_TTL } = require('./priceImportPlan');

const row = { sku: 'door-1', name: 'Двері', category: 'interior', costOriginal: 100, currency: 'UAH', priceUnit: 'item' };
const snapshot = { categories: [{ id: 1, type: 'interior' }], settings: [], products: [
  { supplier_sku: 'door-1', product_id: 1, cost_price: '90', is_available: true, edits: [{ id: 1 }] },
  { supplier_sku: 'old', product_id: 2, cost_price: '80', is_available: true, edits: [{ id: 2 }] },
] };

test('plan shows exact overwrite and hide scope, keeping unrelated manual edits', () => {
  const plan = buildPlan({ rows: [row] }, snapshot, 'replace');
  assert.equal(plan.canCommit, true);
  assert.deepEqual(plan.counts, { total: 1, created: 0, updated: 1, hidden: 1, failed: 0, manualEdits: 1, duplicates: 0, zeroPrices: 0 });
  assert.deepEqual(plan.priceChanges, [{ sku: row.sku, name: row.name, currentCost: 90, nextCost: 100 }]);
});

test('empty, duplicate, nonpositive and invalid category plans cannot commit', () => {
  for (const rows of [[], [row, row], [{ ...row, costOriginal: 0 }], [{ ...row, category: 'missing' }]]) {
    assert.equal(buildPlan({ rows }, snapshot, 'replace').canCommit, false);
  }
});

test('skipped price positions block replace but allow explicit additive import', () => {
  const parsed = { rows: [row], skipped: [{ reason: 'ціна відсутня або ≤ 0', count: 3 }] };
  assert.equal(buildPlan(parsed, snapshot, 'replace').canCommit, false);
  assert.equal(buildPlan(parsed, snapshot, 'add').canCommit, true);
  assert.equal(buildPlan(parsed, snapshot, 'add').counts.zeroPrices, 3);
});

test('foreign currency uses matching rate, absent USD cannot fall back to EUR', () => {
  const foreign = { ...snapshot, settings: [{ key: 'eur_rate', value: '45' }] };
  assert.equal(buildPlan({ rows: [{ ...row, currency: 'USD' }] }, foreign, 'add').canCommit, false);
  assert.equal(buildPlan({ rows: [{ ...row, currency: 'EUR' }] }, foreign, 'add').priceChanges[0].nextCost, 4500);
});

test('confirmation binds file, mode, employee, current database and adapter output', () => {
  const args = { supplierId: 1, employeeId: 2, mode: 'replace', buffer: Buffer.from('file'), snapshot, parsed: { rows: [row] } };
  const identity = planIdentity(args);
  const { previewToken } = issueToken(identity, 1000);
  assert.equal(verifyToken(previewToken, identity, 1001), true);
  assert.equal(verifyToken(previewToken, identity, 1000 + PLAN_TTL), false);
  for (const change of [{ mode: 'add' }, { employeeId: 3 }, { supplierId: 4 }, { buffer: Buffer.from('other') },
    { snapshot: { ...snapshot, settings: [{ key: 'eur_rate', value: 50 }] } }, { parsed: { rows: [{ ...row, costOriginal: 200 }] } }]) {
    assert.equal(verifyToken(previewToken, planIdentity({ ...args, ...change }), 1001), false);
  }
  assert.equal(verifyToken(`${previewToken}x`, identity, 1001), false);
});

test('legacy import rejects USD catalog suppliers including omitted replace/reconcile rows', () => {
  const usdSnapshot = { ...snapshot, products: snapshot.products.map((p) => ({ ...p,
    product: { catalog_price_currency: p.supplier_sku === 'old' ? 'USD' : 'UAH', catalog_price_amount: 48 },
  })) };
  for (const mode of ['add', 'replace']) {
    const plan = buildPlan({ rows: [row] }, usdSnapshot, mode);
    assert.equal(plan.canCommit, false);
    assert.ok(plan.errors.some((error) => error.sku === 'old' && /USD/.test(error.error)));
    const uahSnapshot = { ...usdSnapshot, products: usdSnapshot.products.map((p) => ({ ...p,
      product: { catalog_price_currency: 'UAH', catalog_price_amount: null },
    })) };
    assert.equal(buildPlan({ rows: [row] }, uahSnapshot, mode).canCommit, true);
  }
  const args = { supplierId: 1, employeeId: 2, mode: 'add', buffer: Buffer.from('file'), snapshot,
    parsed: { rows: [row] } };
  const token = issueToken(planIdentity(args)).previewToken;
  assert.equal(verifyToken(token, planIdentity({ ...args, snapshot: usdSnapshot })), false);
});

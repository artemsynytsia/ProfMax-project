const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

test('import transactions protect replacement, manual edits and durable journal', async (t) => {
  const rows = [
    { sku: 'good', name: 'Good', category: 'interior', costOriginal: 100, currency: 'UAH', priceUnit: 'item' },
    { sku: 'bad', name: 'Bad', category: 'interior', costOriginal: 200, currency: 'UAH', priceUnit: 'item' },
  ];
  let failSku = null, currentSku = null, photoWrites = 0, statements = [], log = null, journalId = 0, version = 1;
  let state, before, savepoint;
  const reset = () => {
    state = { touched: [], hidden: [], edits: [] };
    before = null; savepoint = null; log = null; statements = []; failSku = null; photoWrites = 0; version = 1;
  };
  const clone = (v) => structuredClone(v);
  const client = {
    release() {},
    async query(sql, params = []) {
      statements.push(sql);
      if (sql.startsWith('BEGIN')) { before = clone(state); return { rows: [] }; }
      if (sql === 'COMMIT') { before = null; return { rows: [] }; }
      if (sql === 'ROLLBACK') { if (before) state = before; before = null; return { rows: [] }; }
      if (sql === 'SAVEPOINT row_sp') { savepoint = clone(state); return { rows: [] }; }
      if (sql === 'ROLLBACK TO SAVEPOINT row_sp') { state = savepoint; return { rows: [] }; }
      if (sql.startsWith('RELEASE SAVEPOINT')) return { rows: [] };
      if (sql.startsWith('SELECT id, name, code FROM supplier')) return { rows: [{ id: 1, name: 'Test', code: 'test' }] };
      if (sql.startsWith('SELECT id FROM supplier')) return { rows: [{ id: 1 }] };
      if (sql.startsWith('SELECT p.id FROM product')) return { rows: [] };
      if (sql.startsWith('SELECT * FROM category') || sql.startsWith('SELECT id, type FROM category')) return { rows: [{ id: 1, type: 'interior' }] };
      if (sql.includes('FROM shop_setting')) return { rows: [] };
      if (sql.startsWith('SELECT sp.*')) return { rows: ['good', 'bad', 'untouched'].map((sku, i) => ({
        supplier_sku: sku, product_id: i + 1, cost_price: 50, is_available: true, product: { id: i + 1, version }, edits: [{ id: i + 1 }],
      })) };
      if (sql.startsWith('INSERT INTO price_import_log')) { log = { id: ++journalId, status: 'processing' }; return { rows: [log] }; }
      if (sql.startsWith('SELECT product_id FROM supplier_product')) { currentSku = params[1]; return { rows: currentSku === 'new' ? [] : [{ product_id: currentSku === 'good' ? 1 : 2 }] }; }
      if (sql.startsWith('INSERT INTO product (')) { state.touched.push(currentSku); return { rows: [{ id: 4 }] }; }
      if (sql.startsWith('UPDATE product\n')) { state.touched.push(currentSku); return { rows: [], rowCount: 1 }; }
      if (sql.startsWith('UPDATE product_characteristic')) {
        if (currentSku === failSku) throw new Error('injected characteristic failure');
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO supplier_product')) return { rows: [], rowCount: 1 };
      if (sql.includes('UPDATE supplier_product SET is_available')) { state.hidden.push('untouched'); return { rows: [], rowCount: 1 }; }
      if (sql.includes('UPDATE product_edit pe')) { state.edits = [...params[0]]; return { rows: [], rowCount: params[0].length }; }
      if (sql.includes('UPDATE price_import_log')) {
        if (sql.includes("status = 'failed'")) { log.status = 'failed'; log.created = 0; log.updated = 0; }
        else { log.status = params[0]; log.created = params[1]; log.updated = params[2]; }
        return { rows: [], rowCount: 1 };
      }
      throw new Error(`Unexpected query: ${sql}`);
    },
  };
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (parent?.filename.endsWith('routes\\priceImport.js') || parent?.filename.endsWith('routes/priceImport.js')) {
      if (request === '../db') return { connect: async () => client };
      if (request === '../middleware/auth') return (req, res, next) => { req.user = { id: 1 }; next(); };
      if (request === '../middleware/roles') return { requireRole: () => (req, res, next) => next() };
      if (request === '../importers') return { getAdapter: () => ({ parse: () => ({ rows }) }) };
      if (request === '../importers/sheetImages') return { extractImages: () => ({}), createPhotoSaver: () => async () => { photoWrites++; return null; } };
      if (request === '../importers/photoMatch') return { matchPhotos: () => new Map() };
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  let router;
  try { router = require('./priceImport'); } finally { Module._load = originalLoad; }
  const route = router.stack.find((layer) => layer.route?.methods.post).route;
  const handler = route.stack.at(-1).handle;
  const request = (path, fields = {}) => new Promise((resolve, reject) => {
    const req = { params: { supplierId: '1' }, path: '/1' + path, body: fields, user: { id: 1 },
      file: { buffer: Buffer.from('test-file'), originalname: 'test.xlsx' } };
    const res = { statusCode: 200, status(code) { this.statusCode = code; return this; },
      json(body) { resolve({ status: this.statusCode, body }); } };
    handler(req, res, reject).catch(reject);
  });
  await t.test('preview performs no writes or image saves', async () => {
    reset();
    const result = await request('/preview', { mode: 'replace' });
    assert.equal(result.status, 200);
    assert.equal(result.body.canCommit, true);
    assert.equal(result.body.counts.hidden, 1);
    assert.equal(log, null);
    assert.equal(photoWrites, 0);
    assert.equal(statements.some((s) => /^(INSERT|UPDATE|DELETE)/.test(s)), false);
  });
  await t.test('unpreviewed commit cannot mutate or save photographs', async () => {
    reset();
    const result = await request('', { mode: 'replace', confirmEdits: true });
    assert.equal(result.status, 409);
    assert.equal(result.body.needsPreview, true);
    assert.equal(log, null);
    assert.equal(photoWrites, 0);
  });
  await t.test('manual edits require explicit confirmation after preview', async () => {
    reset();
    const preview = await request('/preview', { mode: 'add' });
    const result = await request('', { mode: 'add', previewToken: preview.body.previewToken });
    assert.equal(result.status, 409);
    assert.equal(result.body.needsConfirm, true);
    assert.equal(log, null);
    assert.equal(photoWrites, 0);
  });
  await t.test('a changed catalog invalidates previously confirmed plan', async () => {
    reset();
    const preview = await request('/preview', { mode: 'add' });
    version++;
    const result = await request('', { mode: 'add', previewToken: preview.body.previewToken, confirmEdits: true });
    assert.equal(result.status, 409);
    assert.equal(result.body.needsPreview, true);
    assert.equal(log, null);
  });
  await t.test('add counts only released savepoints and marks only successfully updated manual edits', async () => {
    reset();
    const preview = await request('/preview', { mode: 'add' });
    failSku = 'bad';
    const result = await request('', { mode: 'add', previewToken: preview.body.previewToken, confirmEdits: true });
    assert.equal(result.status, 200);
    assert.equal(result.body.updated, 1);
    assert.equal(result.body.created, 0);
    assert.equal(result.body.failed, 1);
    assert.deepEqual(state.touched, ['good']);
    assert.deepEqual(state.edits, [1]);
    assert.deepEqual(state.hidden, []);
    assert.equal(log.updated, 1);
  });
  await t.test('new product rolled back to savepoint is not counted as created', async () => {
    reset();
    rows.push({ ...rows[0], sku: 'new' });
    try {
      const preview = await request('/preview', { mode: 'add' });
      failSku = 'new';
      const result = await request('', { mode: 'add', previewToken: preview.body.previewToken, confirmEdits: true });
      assert.equal(result.status, 200);
      assert.equal(result.body.created, 0);
      assert.equal(result.body.updated, 2);
      assert.equal(result.body.failed, 1);
      assert.deepEqual(state.touched, ['good', 'bad']);
    } finally { rows.pop(); }
  });
  await t.test('replace failure rolls back all rows and keeps failed journal outside transaction', async () => {
    reset();
    const preview = await request('/preview', { mode: 'replace' });
    failSku = 'bad';
    const result = await request('', { mode: 'replace', previewToken: preview.body.previewToken, confirmEdits: true });
    assert.equal(result.status, 422);
    assert.deepEqual(state, { touched: [], hidden: [], edits: [] });
    assert.equal(log.status, 'failed');
    assert.equal(log.updated, 0);
    assert.equal(statements.some((s) => s.includes('UPDATE supplier_product SET is_available')), false);
  });
});

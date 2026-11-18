const crypto = require('node:crypto');

const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
// Process-local signing key intentionally invalidates outstanding plans after restart.
const signingKey = crypto.randomBytes(32);
const PLAN_TTL = 10 * 60 * 1000;

async function readSnapshot(client, supplierId) {
  const { rows: categories } = await client.query('SELECT * FROM category ORDER BY id');
  const { rows: settings } = await client.query('SELECT key, value FROM shop_setting WHERE key = ANY($1) ORDER BY key', [['eur_rate', 'usd_rate']]);
  const { rows: products } = await client.query(`SELECT sp.*, row_to_json(p) AS product,
    (SELECT json_agg(pe ORDER BY pe.id) FROM product_edit pe
      WHERE pe.product_id = p.id AND pe.overwritten_at IS NULL) AS edits
    FROM supplier_product sp JOIN product p ON p.id = sp.product_id
    WHERE sp.supplier_id = $1 ORDER BY sp.supplier_sku`, [supplierId]);
  return { categories, settings, products };
}

function buildPlan(parsed, snapshot, mode) {
  const rows = Array.isArray(parsed.rows) ? parsed.rows : [];
  const categories = new Set(snapshot.categories.map((c) => c.type));
  const settings = Object.fromEntries(snapshot.settings.map((s) => [s.key, Number(s.value)]));
  const rates = { UAH: 1, EUR: settings.eur_rate, USD: settings.usd_rate };
  const existing = new Map(snapshot.products.map((p) => [p.supplier_sku, p]));
  const seen = new Set();
  const errors = [];
  // This importer maintains the legacy UAH ledger, not explicit catalog amounts.
  // Block the whole supplier plan: replace/reconcile can affect rows outside the file.
  for (const link of snapshot.products) {
    if (link.product?.catalog_price_currency === 'USD') {
      errors.push({ sku: link.supplier_sku,
        error: 'Постачальник має товари з каталоговою ціною в USD. Звичайний імпорт у гривнях заблоковано: потрібен імпорт валютних роздрібних цін.' });
    }
  }
  const priceChanges = [];
  const touched = new Set();
  let created = 0, updated = 0, duplicates = 0, zeroPrices = 0;
  for (const row of rows) {
    const issues = [];
    if (typeof row.sku !== 'string' || !row.sku.trim() || row.sku.length > 100) issues.push('Порожній або задовгий артикул');
    if (seen.has(row.sku)) { duplicates++; issues.push('Повторний артикул у файлі'); }
    seen.add(row.sku);
    if (typeof row.name !== 'string' || !row.name.trim() || row.name.length > 200) issues.push('Порожня або задовга назва');
    if (!categories.has(row.category)) issues.push(`Немає категорії «${row.category}»`);
    if (!Number.isFinite(row.costOriginal) || row.costOriginal <= 0) { zeroPrices++; issues.push('Ціна має бути додатним числом'); }
    if (!Number.isFinite(rates[row.currency]) || rates[row.currency] <= 0) issues.push(`Не задано курс валюти ${row.currency}`);
    if (!['item', 'm2', 'lm'].includes(row.priceUnit)) issues.push('Невідома одиниця ціни');
    if (row.markupPercent != null && (!Number.isFinite(row.markupPercent) || Math.abs(row.markupPercent) > 999.99)) issues.push('Некоректна націнка');
    for (const key of ['maxWidthMm', 'maxHeightMm', 'maxAreaM2']) {
      if (row[key] != null && (!Number.isFinite(row[key]) || row[key] <= 0)) issues.push(`Некоректний розмір ${key}`);
    }
    const nextCost = Math.round(row.costOriginal * rates[row.currency] * 100) / 100;
    if (nextCost > 99999999.99) issues.push('Ціна перевищує допустиму межу');
    if (issues.length) { errors.push({ sku: row.sku, error: issues.join('; ') }); continue; }
    const previous = existing.get(row.sku);
    if (previous) { updated++; touched.add(previous.product_id); } else created++;
    if (!previous || Number(previous.cost_price) !== nextCost) {
      priceChanges.push({ sku: row.sku, name: row.name, currentCost: previous ? Number(previous.cost_price) : null, nextCost });
    }
  }
  if (!rows.length) errors.push({ error: 'У файлі не знайдено жодної позиції з ціною' });
  const hiddenProducts = mode === 'replace' ? snapshot.products.filter((p) => p.is_available && !seen.has(p.supplier_sku)) : [];
  const manualEdits = snapshot.products.filter((p) => touched.has(p.product_id) && p.edits?.length).length;
  const warnings = [];
  const skippedPrices = (parsed.skipped ?? []).filter((s) => /ціна|ціни/i.test(s.reason ?? '') && !/підсумок/.test(s.reason ?? ''));
  const skippedCount = skippedPrices.reduce((n, s) => n + (s.count ?? 1), 0);
  if (skippedCount) {
    warnings.push(`Пропущено позицій без придатної ціни: ${skippedCount}`);
    if (mode === 'replace') errors.push({ error: 'Заміна заблокована: парсер пропустив позиції з цінами. Використайте додавання або виправте прайс.' });
  }
  if (hiddenProducts.length) warnings.push(`Буде приховано товарів: ${hiddenProducts.length}`);
  return { canCommit: errors.length === 0, counts: { total: rows.length, created, updated, hidden: hiddenProducts.length,
    failed: errors.length, manualEdits, duplicates, zeroPrices: zeroPrices + skippedCount },
  errors, warnings, priceChanges, rates };
}

function planIdentity({ supplierId, employeeId, mode, buffer, snapshot, parsed }) {
  return hash(JSON.stringify({ supplierId, employeeId, mode, file: hash(buffer), snapshot, rows: parsed.rows, skipped: parsed.skipped }));
}
function issueToken(identity, now = Date.now()) {
  const expiresAt = now + PLAN_TTL;
  const payload = Buffer.from(JSON.stringify({ identity, expiresAt })).toString('base64url');
  return { previewToken: `${payload}.${crypto.createHmac('sha256', signingKey).update(payload).digest('base64url')}`, expiresAt };
}
function verifyToken(token, identity, now = Date.now()) {
  try {
    const [payload, signature, extra] = String(token ?? '').split('.');
    if (!payload || !signature || extra) return false;
    const expected = crypto.createHmac('sha256', signingKey).update(payload).digest();
    const supplied = Buffer.from(signature, 'base64url');
    if (supplied.length !== expected.length || !crypto.timingSafeEqual(expected, supplied)) return false;
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return decoded.identity === identity && decoded.expiresAt > now;
  } catch { return false; }
}

module.exports = { readSnapshot, buildPlan, planIdentity, issueToken, verifyToken, PLAN_TTL };

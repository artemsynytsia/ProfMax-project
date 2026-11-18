const test = require('node:test');
const assert = require('node:assert');
const { buildSearchQuery } = require('./catalogQuery');

/** Скільки різних плейсхолдерів $N у тексті запиту. */
function placeholders(sql) {
  return new Set([...sql.matchAll(/\$(\d+)/g)].map((m) => Number(m[1])));
}

test('кількість параметрів збігається з плейсхолдерами', () => {
  const q = buildSearchQuery({ category_type: 'doors', subcategory: 'interior', sort: 'price_asc' });
  assert.equal(placeholders(q.sql).size, q.params.length);
  assert.equal(Math.max(...placeholders(q.sql)), q.params.length);
});

test('підрахунок не отримує limit і offset — вони лише в основному запиті', () => {
  const q = buildSearchQuery({ category_type: 'doors', limit: 24, offset: 48 });
  assert.equal(q.countParams.length, q.params.length - 2);
  assert.equal(placeholders(q.countSql).size, q.countParams.length);
  assert.deepEqual(q.params.slice(-2), [24, 48]);
});

test('фільтри доходять і до підрахунку — інакше пагінація бреше', () => {
  const q = buildSearchQuery({ category_type: 'doors', subcategory: 'frames', material: 'МДФ' });
  assert.ok(q.countSql.includes('c.type'));
  assert.ok(q.countSql.includes("extra->>'subcategory'"));
  assert.ok(q.countSql.includes('pc.material'));
  assert.deepEqual(q.countParams, q.params.slice(0, -2));
});

test('групування йде за назвою і фото', () => {
  const q = buildSearchQuery({});
  assert.ok(q.sql.includes("PARTITION BY p.name, COALESCE(p.image_url, ''), p.catalog_price_currency"));
  assert.ok(q.sql.includes("DISTINCT ON (name, COALESCE(image_url, ''), catalog_price_currency)"));
});

test('з групи береться найдешевший варіант', () => {
  const q = buildSearchQuery({});
  assert.match(q.sql, /ORDER BY name, COALESCE\(image_url, ''\), catalog_price_currency, COALESCE\(catalog_price_amount,sale_price\) ASC/);
});

test('підрахунок рахує групи, а не рядки', () => {
  const q = buildSearchQuery({});
  assert.ok(q.countSql.includes("SELECT DISTINCT p.name, COALESCE(p.image_url, '')"));
});

test('сортування посилається на колонки згорнутого набору, а не на p.*', () => {
  for (const sort of ['popular', 'price_asc', 'price_desc', 'new']) {
    const q = buildSearchQuery({ sort });
    const tail = q.sql.slice(q.sql.lastIndexOf('FROM grouped'));
    assert.equal(/\bp\./.test(tail), false, `сортування «${sort}» посилається на p.*`);
  }
});

test('невідоме сортування не ламає запит', () => {
  const q = buildSearchQuery({ sort: 'вигадане' });
  assert.ok(q.sql.includes('ORDER BY id ASC'));
});

test('відповідь несе кількість варіантів і найдорожчу ціну групи', () => {
  const q = buildSearchQuery({});
  assert.ok(q.sql.includes('AS variants'));
  assert.ok(q.sql.includes('AS price_max'));
});

// ── Текстовий пошук ──────────────────────────────────────────
test('запит за назвою шукає підрядок без огляду на регістр', () => {
  const q = buildSearchQuery({ q: 'бескид' });
  assert.match(q.sql, /p\.name ILIKE \$\d+/);
  assert.ok(q.params.includes('%бескид%'));
});

test('порожній запит фільтра не додає — інакше каталог показав би нуль товарів', () => {
  for (const empty of [undefined, null, '', '   ']) {
    const q = buildSearchQuery({ q: empty });
    assert.equal(/ILIKE/.test(q.sql.slice(0, q.sql.indexOf('WINDOW'))), false, `порожній запит «${empty}» додав фільтр`);
  }
});

test('пробіли на краях запиту обрізаються', () => {
  const q = buildSearchQuery({ q: '  плай  ' });
  assert.ok(q.params.includes('%плай%'));
});

test('відсоток і підкреслення в запиті не стають шаблоном LIKE', () => {
  // Без екранування «100%» знайшло б геть усе, а «_» — будь-який символ
  const q = buildSearchQuery({ q: '100%_дуб' });
  assert.ok(q.params.includes(String.raw`%100\%\_дуб%`), `у параметрах: ${JSON.stringify(q.params)}`);
});

test('текстовий запит доходить і до підрахунку', () => {
  const q = buildSearchQuery({ q: 'бескид' });
  assert.match(q.countSql, /p\.name ILIKE \$\d+/);
  assert.deepEqual(q.countParams, q.params.slice(0, -2));
});

test('запит працює разом із фільтрами, а не замість них', () => {
  const q = buildSearchQuery({ q: 'бескид', category_type: 'doors', sort: 'price_asc' });
  assert.equal(placeholders(q.sql).size, q.params.length);
  assert.match(q.sql, /c\.type = \$\d+/);
  assert.match(q.sql, /p\.name ILIKE \$\d+/);
});

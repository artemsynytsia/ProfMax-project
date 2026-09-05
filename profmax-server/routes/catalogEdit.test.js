const test = require('node:test');
const assert = require('node:assert');
const {
  MAX_MARKUP,
  maxPriceFor,
  markupFromPrice,
  normalizeEdit,
  applyExtra,
} = require('./catalogEdit');

// ── Зворотна націнка ──

test('націнка, порахована назад, дає рівно задану ціну', () => {
  const cost = 2640;
  const markup = markupFromPrice(3300, cost);
  // Так само рахує recalc_sale_price у базі
  assert.equal(Math.round(cost * (1 + markup / 100) * 100) / 100, 3300);
});

test('ціна нижча за собівартість дає відʼємну націнку, а не помилку', () => {
  // Продаж у мінус — рішення менеджера, а не помилка вводу: розпродаж
  // залишків існує. Забороняти це на рівні арифметики не наша справа.
  assert.ok(markupFromPrice(2000, 2640) < 0);
});

test('націнка округлена до сотих — стільки тримає NUMERIC(5,2)', () => {
  const markup = markupFromPrice(3333.33, 2640);
  assert.equal(markup, Math.round(markup * 100) / 100);
});

test('стеля ціни не перевищує того, що вміщає NUMERIC(5,2)', () => {
  const cost = 2640;
  assert.ok(markupFromPrice(maxPriceFor(cost), cost) <= MAX_MARKUP);
});

test('markupFromPrice повертає null без додатної собівартості', () => {
  // Товар без діючого постачальника не має собівартості: Infinity/NaN
  // дійшли б до NUMERIC(5,2) сирою помилкою бази замість пояснення.
  for (const cost of [0, -2640, NaN, undefined]) {
    assert.equal(markupFromPrice(3300, cost), null, `${cost} прийнято`);
  }
});

test('maxPriceFor повертає null без додатної собівартості', () => {
  for (const cost of [0, -2640, NaN, undefined]) {
    assert.equal(maxPriceFor(cost), null, `${cost} прийнято`);
  }
});

// ── Розбір тіла запиту ──

test('невідоме поле відхиляється', () => {
  const out = normalizeEdit({ field: 'sale_price', group: { name: 'ПК-01' } });
  assert.ok(out.error);
});

test('без назви групи правити нічого', () => {
  assert.ok(normalizeEdit({ field: 'name', value: 'Нова' }).error);
});

test('порожнє фото і null — той самий ключ групи, що й у каталозі', () => {
  const a = normalizeEdit({ field: 'name', value: 'Нова', group: { name: 'ПК-01', imageUrl: null } });
  const b = normalizeEdit({ field: 'name', value: 'Нова', group: { name: 'ПК-01', imageUrl: '' } });
  assert.equal(a.group.imageUrl, '');
  assert.deepEqual(a.group, b.group);
});

test('порожня назва відхиляється, пробіли всередині схлопуються', () => {
  assert.ok(normalizeEdit({ field: 'name', value: '   ', group: { name: 'ПК-01' } }).error);
  const ok = normalizeEdit({ field: 'name', value: '  Двері   Форте  ', group: { name: 'ПК-01' } });
  assert.equal(ok.value, 'Двері Форте');
});

test('ціна має бути додатним числом', () => {
  for (const value of ['', null, 0, -5, 'дорого']) {
    assert.ok(normalizeEdit({ field: 'price', value, group: { name: 'ПК-01' } }).error, `${value} прийнято`);
  }
  assert.equal(normalizeEdit({ field: 'price', value: '3300', group: { name: 'ПК-01' } }).value, 3300);
});

test('підкатегорію правити не можна — за нею працює навігація', () => {
  const out = normalizeEdit({ field: 'extra', key: 'subcategory', value: 'інше', group: { name: 'ПК-01' } });
  assert.ok(out.error);
});

test('видалення фото — це поле photo з ознакою remove', () => {
  const out = normalizeEdit({ field: 'photo', remove: true, group: { name: 'ПК-01' } });
  assert.equal(out.error, undefined);
  assert.equal(out.field, 'photo');
  assert.equal(out.remove, true);
});

test('multipart шле все рядками, тож remove може прийти як "true"', () => {
  assert.equal(normalizeEdit({ field: 'photo', remove: 'true', group: { name: 'ПК-01' } }).remove, true);
});

test('без remove поле photo лишається заміною, а не видаленням', () => {
  assert.equal(normalizeEdit({ field: 'photo', group: { name: 'ПК-01' } }).remove, false);
});

// ── Складання extra ──

test('новий ключ дописується, наявний переписується', () => {
  assert.deepEqual(applyExtra({ Профіль: 'WDS' }, 'Колір', 'дуб'), { Профіль: 'WDS', Колір: 'дуб' });
  assert.deepEqual(applyExtra({ Колір: 'сірий' }, 'Колір', 'дуб'), { Колір: 'дуб' });
});

test('порожнє значення прибирає характеристику', () => {
  assert.deepEqual(applyExtra({ Профіль: 'WDS', Колір: 'дуб' }, 'Колір', ''), { Профіль: 'WDS' });
});

test('subcategory переживає будь-яку правку extra', () => {
  const out = applyExtra({ subcategory: 'handles', Колір: 'дуб' }, 'Колір', 'сірий');
  assert.equal(out.subcategory, 'handles');
});

test('applyExtra не псує вхідний обʼєкт', () => {
  const current = { Колір: 'дуб' };
  applyExtra(current, 'Колір', 'сірий');
  assert.deepEqual(current, { Колір: 'дуб' });
});

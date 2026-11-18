const test = require('node:test');
const assert = require('node:assert');
const { readPartsBlock } = require('./partsBlock');
const { createCollector } = require('./collector');

const META = {
  category: 'doors', subcategory: 'hidden', title: 'Двері прихованого монтажу INVISIBLE SILVER',
  labelCol: 2, dealerCol: 7, retailCol: 8,
};

function gridFixture() {
  return [
    [null, null, null, 'ПРАЙС-ЛИСТ', null, null, null, null, null],
    ['ЗОВНІШНЄ ВІДКРИВАННЯ - OUTSIDE (короб та кромка сірого кольору)', null, null, null, null, null, null, null, null],
    [null, null, '2000 мм\n2050 мм\n2100 мм', 'INV (xx) Короб Зовнішній Сірий', null, null, null, 3980, 5309],
    [null, null, null, 'INV (xx) Полотно ЗОВН. ГРУНТ + ТАП сірий', null, null, null, 6340, 8449],
    [null, null, 'ЗАГАЛЬНА ВАРТІСТЬ БЛОКУ (H = 2000 - 2150 мм)', null, null, null, null, 13960, 18607],
    ['ВНУТРІШНЄ ВІДКРИВАННЯ - INSIDE (короб та кромка сірого кольору)', null, null, null, null, null, null, null, null],
    [null, null, 'ЗАГАЛЬНА ВАРТІСТЬ БЛОКУ (H = 2000 - 2150 мм)', null, null, null, null, 13370, 17817],
  ];
}

function run(grid) {
  const out = createCollector();
  readPartsBlock(grid, META, 'INV - Silver', out);
  return out;
}

test('товаром стає підсумок блоку, а не окрема частина', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => r.costOriginal === 13960 || r.costOriginal === 13370));
});

test('схема відкривання розрізняє два однакові підсумки', () => {
  const { rows } = run(gridFixture());
  const outside = rows.find((r) => r.specs['Схема відкривання'].startsWith('ЗОВНІШНЄ'));
  const inside = rows.find((r) => r.specs['Схема відкривання'].startsWith('ВНУТРІШНЄ'));
  assert.equal(outside.costOriginal, 13960);
  assert.equal(inside.costOriginal, 13370);
  assert.notEqual(outside.sku, inside.sku);
});

test('висота блоку зберігається в характеристиках', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows[0].specs['Висота полотна'], 'H = 2000 - 2150 мм');
  assert.equal(rows[0].subcategory, 'hidden');
});

test('частини блоку окремими товарами не стають', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.some((r) => r.costOriginal === 6340), false, 'полотно без короба не продається');
  assert.equal(rows.some((r) => r.costOriginal === 3980), false);
});

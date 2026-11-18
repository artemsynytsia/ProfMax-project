const test = require('node:test');
const assert = require('node:assert');
const XLSX = require('xlsx');
const { parse, SHEETS } = require('./index');

/** Мінімальний аркуш дверей у тій самій розкладці, що й у прайсі. */
const doorSheet = () => [
  [' 15.06.2026 '],
  ['Модель', null, 'Фото', null, 'Декор', 'Скло', 'Ціна, грн/шт Роздріб'],
  [null, null, null, null, null, null, 'Полотно', null, 'Копмлект (полотно, коробка 80, лиштва)'],
  [null, null, null, null, 'ПВХ сосна лофт', 'біле / чорне', 4990, null, 7765],
  ['БЕСКИД', null, null, null, 'ПВХ лате', 'біле / чорне'],
  ['ПОГОНАЖНІ ВИРОБИ телескоп'],
  ['ПВХ плівка: сосна лофт'],
  [null, null, null, null, null, null, 'Роздріб стійка', null, 'Роздріб комплект'],
  ['Коробочний брус 80*2060 (уп. 8 шт)', null, null, null, null, null, 780, null, 1950],
];

function workbook(sheets) {
  const wb = XLSX.utils.book_new();
  for (const [name, aoa] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), name);
  }
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

test('розбирає аркуш дверей разом із погонажем', () => {
  const parsed = parse(workbook({ 'прайс Горганія': doorSheet() }));
  const doors = parsed.rows.filter((r) => r.subcategory === 'interior');
  const frames = parsed.rows.filter((r) => r.subcategory === 'frames');
  assert.equal(doors.length, 4, 'два декори × полотно і комплект');
  assert.equal(frames.length, 2, 'брус стійкою і комплектом');
});

test('назва аркуша пізнається попри обрізання Excel і регістр', () => {
  const parsed = parse(workbook({ 'ДППМ Внутрішнього відкриван (2': [
    [null, null, null, 46188],
    [null, null, null, 'Матовий хром', null, 'Чорний'],
    [null, null, null, 'ОПТ', 'РРЦ', 'ОПТ', null, 'РРЦ'],
    [null, null, 'Загальна сума за блок', 13140, 17800, 14265, null, 19315],
  ] }));
  assert.equal(parsed.rows.length, 2);
  assert.ok(parsed.rows.every((r) => r.subcategory === 'hidden'));
});

test('незнайомий аркуш не читається, але про нього повідомляється', () => {
  const parsed = parse(workbook({
    'прайс Горганія': doorSheet(),
    'Умови співпраці': [['Оплата 100%']],
  }));
  assert.deepEqual(parsed.skippedSheets, ['Умови співпраці']);
});

test('файл чужого постачальника зупиняє імпорт, а не завантажує нуль позицій', () => {
  assert.throws(
    () => parse(workbook({ LITE: [['ФОТО', 'Декор']] })),
    (err) => err.status === 422 && /Gorgania/i.test(err.message),
  );
});

test('перелік позицій рахується по аркушах', () => {
  const parsed = parse(workbook({ 'прайс Горганія': doorSheet() }));
  assert.equal(parsed.perSheet['прайс Горганія'], 6);
});

test('однаковий ключ не дає двох товарів', () => {
  const twice = doorSheet();
  twice.push(['ПВХ плівка: сосна лофт']);
  twice.push([null, null, null, null, null, null, 'Роздріб стійка', null, 'Роздріб комплект']);
  twice.push(['Коробочний брус 80*2060 (уп. 8 шт)', null, null, null, null, null, 900, null, 2000]);
  const parsed = parse(workbook({ 'прайс Горганія': twice }));
  const brus = parsed.rows.filter((r) => r.specs['Назва'] === 'Коробочний брус 80*2060 (уп. 8 шт)'
    && r.specs['Комплектація'] === 'Стійка');
  assert.equal(brus.length, 1);
  assert.equal(brus[0].costOriginal, 900, 'лишитись мала нижча в файлі, тобто свіжіша, ціна');
});

test('кожен описаний аркуш має категорію каталогу й читачів', () => {
  for (const [name, meta] of Object.entries(SHEETS)) {
    assert.ok(meta.category, `${name}: немає категорії`);
    assert.ok(meta.kinds?.length, `${name}: немає читачів`);
    assert.ok(meta.title, `${name}: немає назви`);
  }
});

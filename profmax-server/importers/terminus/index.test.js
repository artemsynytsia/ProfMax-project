const test = require('node:test');
const assert = require('node:assert');
const XLSX = require('xlsx');
const { parse } = require('./index');

/** Робочу книгу будуємо в пам'яті — фікстур на 19 МБ у репозиторії не місце. */
function workbookOf(sheets) {
  const wb = XLSX.utils.book_new();
  for (const [name, aoa] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), name);
  }
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

const LITE = [
  [null, null, null, 'ПРАЙС-ЛИСТ', null, null, null, null, null, null, null, null, null],
  ['ФОТО', 'Декор', null, 'Тип Скла', 'Ціна\nДИЛЕР, грн', 'Ціна\nРОЗДРІБ, грн', null,
   'ФОТО', 'Декор', null, 'Тип Скла', 'Ціна\nДИЛЕР, грн', 'Ціна\nРОЗДРІБ, грн'],
  ['ПК-01', null, null, null, null, null, null, 'ПК-02', null, null, null, null, null],
  [null, 'Кат.1', 'Дуб Перлинний', 'Глуха', 2640, 3519, null,
   null, 'Кат.1', 'Дуб Перлинний', 'Глуха', 3890, 5189],
];

test('читає знайомий аркуш і рахує його позиції', () => {
  const result = parse(workbookOf({ 'LITE': LITE }));
  assert.equal(result.rows.length, 2);
  assert.equal(result.perSheet['LITE'], 2);
});

test('незнайомі аркуші називаються, а не мовчки зникають', () => {
  const result = parse(workbookOf({ 'LITE': LITE, 'ЗМІСТ': [['ЗМІСТ']] }));
  assert.deepEqual(result.skippedSheets, ['ЗМІСТ']);
});

test('однакові ключі зливаються в один товар', () => {
  const doubled = [...LITE, [null, 'Кат.1', 'Дуб Перлинний', 'Глуха', 9999, 9999, null, null, null, null, null, null, null]];
  const result = parse(workbookOf({ 'LITE': doubled }));
  const perlyny = result.rows.filter((r) => r.specs['Декор'] === 'Дуб Перлинний' && r.photo.panelCol === 0);
  assert.equal(perlyny.length, 1);
  assert.equal(perlyny[0].costOriginal, 9999, 'лишається останнє значення — воно нижче в файлі, тобто свіжіше');
});

test('чужий файл зупиняє імпорт, а не завантажує нуль товарів', () => {
  assert.throws(
    () => parse(workbookOf({ 'Аркуш1': [['щось']] })),
    (err) => err.status === 422,
  );
});

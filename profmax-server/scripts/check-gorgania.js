// ============================================================
//  scripts/check-gorgania.js — звірка розбору зі справжнім файлом
//
//  Тести перевіряють, що код робить те, що в ньому написано. Цей скрипт
//  перевіряє інше: що написане відповідає прайсу. Саме тут знаходяться
//  помилки, від яких розбір проходить чисто, а числа виходять не ті.
//
//  Запуск:
//    node scripts/check-gorgania.js "шлях до .xlsx"
// ============================================================

const fs = require('fs');
const { parse, matchPhotos } = require('../importers/gorgania');
const { extractImages } = require('../importers/sheetImages');

const file = process.argv[2]
  ?? 'C:/Users/synar/Downloads/Telegram Desktop/роздріб GORGANIA 15 06 26.xlsx';

const buffer = fs.readFileSync(file);
const parsed = parse(buffer);
const { photos, coverage } = matchPhotos(parsed.rows, extractImages(buffer));

console.log(`\nФайл: ${file}  (${(buffer.length / 1048576).toFixed(1)} МБ)`);
console.log(`Товарів: ${parsed.rows.length}\n`);

console.log('── Позицій з аркуша ─────────────────────');
for (const [name, count] of Object.entries(parsed.perSheet)) {
  console.log(String(count).padStart(6), name);
}

console.log('\n── Не прочитано ─────────────────────────');
console.log('аркуші:', parsed.skippedSheets.join(', ') || '—');
for (const item of parsed.skipped) {
  console.log(String(item.count).padStart(6), `${item.sheet}: ${item.reason}`);
}

console.log('\n── Розділи каталогу ─────────────────────');
const bySection = new Map();
for (const row of parsed.rows) {
  const key = `${row.category}/${row.subcategory}`;
  bySection.set(key, (bySection.get(key) ?? 0) + 1);
}
for (const [key, count] of [...bySection].sort()) console.log(String(count).padStart(6), key);

console.log('\n── Націнка ──────────────────────────────');
const zero = parsed.rows.filter((r) => r.markupPercent === 0).length;
console.log(`нульова (ціна роздрібна): ${zero}`);
console.log(`звичайна (ціна гуртова):  ${parsed.rows.length - zero}`);

console.log('\n── Фото ─────────────────────────────────');
console.log(`моделей: ${coverage.models}, з фото: ${coverage.withPhoto}`);
console.log(`зображень у файлі: ${coverage.imagesTotal}, не пристало: ${coverage.imagesUnassigned}`);
console.log(`товарів із фото: ${photos.size} з ${parsed.rows.length}`);

console.log('\n── Ціни для звірки очима ────────────────');
// Числа взяті з прайсу руками: аркуш «прайс Горганія», рядки 6, 14, 56, 67, 91, 227
const samples = [
  ['БЕСКИД', 'ПВХ сосна лофт', 'Полотно'],
  ['БЕСКИД', 'ПП білий мат', 'Полотно'],
  ['БЕСКИД', 'ПВХ сосна лофт', 'Комплект'],
  ['ОСІЙ', 'ПВХ сосна лофт', 'Полотно'],
  ['ОСІЙ', 'ППР темно-сірий мат', 'Полотно'],
  ['ОСІЙ+ СКЛО', 'ПП темно-сірий мат', 'Полотно'],
  ['ЯВОРИНА+', 'ПП айворі', 'Полотно'],
];
for (const [model, decor, kind] of samples) {
  const found = parsed.rows.filter((r) => r.specs['Модель'] === model
    && r.specs['Декор'] === decor
    && String(r.specs['Комплектація']).startsWith(kind));
  if (!found.length) { console.log(`  ${model} / ${decor} / ${kind}: НЕ ЗНАЙДЕНО`); continue; }
  for (const row of found) {
    const glass = row.specs['Скло'] ?? row.specs['Молдинг'] ?? '';
    console.log(`  ${model.padEnd(14)} ${decor.padEnd(22)} ${String(glass).padEnd(20)} = ${row.costOriginal}`);
  }
}

console.log('\n── Погонаж ──────────────────────────────');
for (const row of parsed.rows.filter((r) => r.subcategory === 'frames').slice(0, 12)) {
  console.log(`  ${String(row.specs['Покриття'] ?? 'без покриття').padEnd(12)} ${row.name.slice(0, 44).padEnd(46)} = ${row.costOriginal}`);
}

console.log('\n── Моделі та скільки в них товарів ──────');
const byModel = new Map();
for (const row of parsed.rows) {
  const model = row.specs['Модель'];
  if (model) byModel.set(model, (byModel.get(model) ?? 0) + 1);
}
for (const [model, count] of byModel) console.log(String(count).padStart(6), model);

console.log('\n── Нульові й підозрілі ціни ─────────────');
const cheap = parsed.rows.filter((r) => r.costOriginal < 50);
console.log(cheap.length
  ? cheap.slice(0, 10).map((r) => `${r.sheet}: ${r.name} = ${r.costOriginal}`).join('\n')
  : 'немає — добре');

console.log('');

// ============================================================
//  scripts/check-terminus.js — звірка розбору зі справжнім файлом
//
//  Тести перевіряють, що код робить те, що в ньому написано. Цей скрипт
//  перевіряє інше: що написане відповідає прайсу. Саме тут знаходяться
//  помилки, від яких розбір проходить чисто, а числа виходять не ті.
//
//  Запуск:
//    node scripts/check-terminus.js "шлях до .xlsx"
// ============================================================

const fs = require('fs');
const { parse, matchPhotos, SHEETS } = require('../importers/terminus');
const { extractImages } = require('../importers/sheetImages');

const file = process.argv[2]
  ?? 'C:/Users/synar/Downloads/Telegram Desktop/Terminus_Price_Дилер._(10.06.2026).xlsx';

const buffer = fs.readFileSync(file);
const parsed = parse(buffer);
const { photos, coverage } = matchPhotos(parsed.rows, extractImages(buffer));

console.log(`\nФайл: ${file}  (${(buffer.length / 1048576).toFixed(1)} МБ)`);
console.log(`Товарів: ${parsed.rows.length}\n`);

console.log('── Позицій з аркуша ─────────────────────');
for (const name of Object.keys(SHEETS)) {
  console.log(String(parsed.perSheet[name] ?? 0).padStart(6), name);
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

console.log('\n── Фото ─────────────────────────────────');
console.log(`моделей: ${coverage.models}, з фото: ${coverage.withPhoto}`);
console.log(`зображень у файлі: ${coverage.imagesTotal}, не пристало: ${coverage.imagesUnassigned}`);
console.log(`товарів із фото: ${photos.size} з ${parsed.rows.length}`);

console.log('\n── Ціни для звірки очима ────────────────');
const samples = [
  ['LITE', 'ПК-01'], ['UD', 'UD 1'], ['NF', 'модель # 104 ГЛУХА'],
  ['ELIT', 'модель # 109'], ['NEO', 'модель # 401 ГЛУХА (пласка філенка)'],
  ['SOLID 1', '# 801'], ['Caro', '41 ПГ (глухе)'], ['Classic', '03 ПГ (глухе)'],
];
for (const [sheet, model] of samples) {
  const found = parsed.rows.filter((r) => r.sheet === sheet && r.specs['Модель'] === model).slice(0, 3);
  if (!found.length) { console.log(`  ${sheet} / ${model}: НЕ ЗНАЙДЕНО`); continue; }
  for (const row of found) {
    const variant = row.specs['Декор'] ?? row.specs['Кромка'] ?? '';
    console.log(`  ${sheet.padEnd(9)} ${model.slice(0, 28).padEnd(28)} ${String(variant).slice(0, 20).padEnd(20)} = ${row.costOriginal}`);
  }
}

console.log('\n── Нульові й підозрілі ціни ─────────────');
const cheap = parsed.rows.filter((r) => r.costOriginal < 20);
console.log(cheap.length ? cheap.slice(0, 10).map((r) => `${r.sheet}: ${r.name} = ${r.costOriginal}`).join('\n') : 'немає — добре');

console.log('');

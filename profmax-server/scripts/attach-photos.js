#!/usr/bin/env node
// ============================================================
//  attach-photos.js — дописати фото до вже завантажених товарів
//
//  Навіщо окремий скрипт, коли є імпорт прайсу. Прив'язка фото живе в
//  адаптері й з часом стає кращою: виправили правило — і той самий
//  файл дає більше знімків. Але в базі лишається стан на день, коли
//  прайс завантажували востаннє. Наприклад прайс kupizamok заводили
//  2 вересня, тоді адаптер знаходив 34 фото; сьогодні той самий файл
//  дає 287.
//
//  Повторний імпорт це полагодив би, але заразом переписав би ЦІНИ —
//  а прайс міг застаріти, курс змінитися, і повертати старі числа
//  заради картинок ніхто не просив. Тому цей скрипт чіпає рівно одне
//  поле: image_url, і лише там, де його ще немає.
//
//  Використання:
//    node scripts/attach-photos.js <код постачальника> <файл.xlsx>
//    node scripts/attach-photos.js kupizamok price.xlsx --apply
// ============================================================

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const pool = require('../db');
const { getAdapter } = require('../importers');
const { extractImages, createPhotoSaver } = require('../importers/sheetImages');
const { matchPhotos } = require('../importers/photoMatch');

const [, , code, file] = process.argv;
const APPLY = process.argv.includes('--apply');

if (!code || !file) {
  console.error('Використання: node scripts/attach-photos.js <код постачальника> <файл.xlsx> [--apply]');
  process.exit(1);
}

(async () => {
  const { rows: sup } = await pool.query('SELECT id, name FROM supplier WHERE code = $1', [code]);
  if (!sup.length) {
    console.error(`Постачальника з кодом «${code}» немає.`);
    process.exit(1);
  }
  const supplierId = sup[0].id;

  const adapter = getAdapter(code);
  if (!adapter) {
    console.error(`Для «${code}» немає адаптера — невідомо, як читати таблицю.`);
    process.exit(1);
  }

  const buffer = fs.readFileSync(file);
  const parsed = adapter.parse(buffer);
  const images = extractImages(buffer);

  const photos = adapter.matchPhotos
    ? adapter.matchPhotos(parsed.rows, images).photos
    : matchPhotos(parsed.rows, images, parsed.captions ?? {});

  console.log(`${sup[0].name}: рядків ${parsed.rows.length}, зіставлено фото ${photos.size}`);

  const savePhoto = createPhotoSaver();
  let already = 0;
  let missing = 0;
  let set = 0;

  for (const row of parsed.rows) {
    const photo = photos.get(row.sku);
    if (!photo) continue;

    const { rows: found } = await pool.query(
      `SELECT p.id, p.image_url
         FROM supplier_product sp
         JOIN product p ON p.id = sp.product_id
        WHERE sp.supplier_id = $1 AND sp.supplier_sku = $2`,
      [supplierId, row.sku],
    );

    if (!found.length) { missing += 1; continue; }
    if (found[0].image_url) { already += 1; continue; }

    set += 1;
    if (APPLY) {
      const url = await savePhoto(photo);
      await pool.query('UPDATE product SET image_url = $1 WHERE id = $2', [url, found[0].id]);
    }
  }

  console.log(`\nуже мали фото: ${already}`);
  console.log(`товару в базі не знайшлося: ${missing}`);
  console.log(`${APPLY ? 'дописано' : 'буде дописано'} фото: ${set}`);
  console.log(APPLY ? '\nЗаписано в базу.' : '\nНічого не записано — запустіть із --apply.');

  await pool.end();
})().catch((err) => {
  console.error('Помилка:', err.message);
  pool.end();
  process.exit(1);
});

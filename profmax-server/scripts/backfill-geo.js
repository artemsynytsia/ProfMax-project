#!/usr/bin/env node
// ============================================================
//  backfill-geo.js — дописати координати заявкам, у яких їх немає
//
//  Навіщо. Карта в картці заявки малюється лише тоді, коли є lat і lng
//  (див. hasPoint у RequestCard.tsx). Адреса при цьому є завжди —
//  координат немає. Так сталося тому, що геокодування на сервері
//  місяцями поверталося з REQUEST_DENIED: серверному ключу Google
//  виставили обмеження за HTTP-referer, а Geocoding API таких ключів
//  не приймає взагалі («API keys with referer restrictions cannot be
//  used with this API»). Виклик проходив, відповідь була 200, у тілі
//  стояла відмова — і заявка лягала без координат мовчки.
//
//  Спершу полагодьте ключ у Google Cloud Console: серверному ключу
//  потрібне обмеження за IP-адресою (або жодного), а не за referer.
//  Скрипт сам перевіряє це першим запитом і зупиняється, якщо ключ
//  досі не той — щоб не молотити сотню відмов поспіль.
//
//  Використання:
//    node scripts/backfill-geo.js            подивитися, нічого не писати
//    node scripts/backfill-geo.js --apply    записати знайдене в базу
// ============================================================

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const axios = require('axios');
const pool = require('../db');

const APPLY = process.argv.includes('--apply');
const KEY = process.env.GOOGLE_MAPS_API_KEY;

// Місто дописуємо те саме, що й при створенні заявки (routes/orders.js):
// без нього «Головна 5» знаходиться в іншій області.
const CITY = 'Чернівці, Україна';

// Google радить не бити чергою без пауз. Пів секунди між запитами —
// повільно, зате жодного 429 на сотні адрес.
const DELAY_MS = 500;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function geocode(address) {
  const { data } = await axios.get('https://maps.googleapis.com/maps/api/geocode/json', {
    params: { address: `${address}, ${CITY}`, key: KEY, language: 'uk' },
  });
  return data;
}

(async () => {
  if (!KEY) {
    console.error('GOOGLE_MAPS_API_KEY не заданий — геокодувати нічим.');
    process.exit(1);
  }

  // Перевірка ключа окремим запитом. Якщо він налаштований неправильно,
  // краще дізнатися це один раз, а не сто.
  const probe = await geocode('Проспект Незалежності 131');
  if (probe.status !== 'OK') {
    console.error(`Google відмовляє: ${probe.status}`);
    if (probe.error_message) console.error(`  ${probe.error_message}`);
    console.error('\nСерверному ключу потрібне обмеження за IP-адресою, а не за HTTP-referer.');
    console.error('Google Cloud Console → Credentials → ключ → Application restrictions.');
    process.exit(1);
  }
  console.log('Ключ робочий.\n');

  const tables = ['measurement_request', 'installation_request'];
  let found = 0;
  let missed = 0;

  for (const table of tables) {
    const { rows } = await pool.query(
      `SELECT id, address FROM ${table}
        WHERE (lat IS NULL OR lng IS NULL) AND address IS NOT NULL AND address <> ''
        ORDER BY id`,
    );
    console.log(`=== ${table}: без координат ${rows.length} ===`);

    for (const r of rows) {
      await sleep(DELAY_MS);
      let data;
      try {
        data = await geocode(r.address);
      } catch (err) {
        console.log(`  #${r.id} — помилка мережі: ${err.message}`);
        missed += 1;
        continue;
      }

      if (data.status !== 'OK') {
        // ZERO_RESULTS означає, що адреса просто не розпізнається —
        // тут потрібна рука людини, а не повтор запиту.
        console.log(`  #${r.id} «${r.address}» — ${data.status}`);
        missed += 1;
        continue;
      }

      const { lat, lng } = data.results[0].geometry.location;
      found += 1;
      console.log(`  #${r.id} «${r.address}» → ${lat.toFixed(5)}, ${lng.toFixed(5)}`);

      if (APPLY) {
        await pool.query(`UPDATE ${table} SET lat = $1, lng = $2 WHERE id = $3`, [lat, lng, r.id]);
      }
    }
  }

  console.log(`\nЗнайдено координат: ${found}, не вдалося: ${missed}`);
  console.log(APPLY ? 'Записано в базу.' : 'Нічого не записано — запустіть із --apply.');

  await pool.end();
})().catch((err) => {
  console.error('Помилка:', err.message);
  pool.end();
  process.exit(1);
});

// ============================================================
//  scripts/dump-data.js — перенесення даних на інший сервер
//
//  Знімає ДАНІ (не структуру) з бази, вказаної в .env, і кладе їх у
//  один .sql файл. Структуру на тому боці створять міграції —
//  000-baseline.sql і решта, — тож дублювати її тут нема потреби.
//
//  pg_dump береться з образу postgres тієї ж версії, що й сама база,
//  клієнтських утиліт Postgres на машині розробника немає, і ставити
//  їх заради одного файлу — зайва залежність. Контейнер дістає базу
//  хоста через host.docker.internal.
//
//  Набори:
//    catalog (за замовчуванням) — товари, характеристики, категорії,
//      постачальники, налаштування магазину й співробітники. Тобто
//      все, щоб на новому сервері був наповнений каталог і було ким
//      увійти. Клієнтів і замовлень тут НЕМАЄ навмисно: це персональні
//      дані справжніх людей, і возити їх на бойовий сервер разом із
//      тестовими замовленнями немає підстав.
//    all — усе підряд, разом із клієнтами, замовленнями й листуванням.
//
//  Запуск:
//    node scripts/dump-data.js            # набір catalog
//    node scripts/dump-data.js --all      # усе
// ============================================================

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

// Порядок тут не має значення: нижче вмикається --disable-triggers,
// який на час відновлення знімає і перевірку зовнішніх ключів.
const CATALOG = [
  'category',
  'supplier',
  'shop_setting',
  'employee',
  'product',
  'product_characteristic',
  'product_surcharge',
  'supplier_product',
  'product_edit',
];

const pool = require('../db');

const all = process.argv.includes('--all');
const outDir = path.join(__dirname, '..', 'dump');
const outFile = path.join(outDir, all ? 'data-all.sql' : 'data-catalog.sql');

(async () => {
  // pg_dump має бути НЕ СТАРІШИМ за сервер — інакше він просто
  // відмовляється працювати. Тому версію питаємо в самої бази, а не
  // вписуємо: на цій машині Postgres 18, в docker-compose 15, і
  // вгадування тут коштувало б однієї незрозумілої помилки.
  const { rows } = await pool.query('SHOW server_version');
  const major = String(rows[0].server_version).split('.')[0];
  await pool.end();

  fs.mkdirSync(outDir, { recursive: true });

  const args = [
    'run', '--rm', '-i',
    '-e', `PGPASSWORD=${process.env.DB_PASSWORD}`,
    '--add-host=host.docker.internal:host-gateway',
    `postgres:${major}-alpine`,
    'pg_dump',
    '-h', 'host.docker.internal',
    '-p', String(process.env.DB_PORT || 5432),
    '-U', String(process.env.DB_USER || 'postgres'),
    '-d', String(process.env.DB_DATABASE || 'postgres'),
    '--data-only',
    // Знімає тригери на час вставки. Без цього
    // trg_measurement_result_price перерахував би unit_price кожного
    // рядка заміру за СЬОГОДНІШНЬОЮ ціною товару — тобто мовчки
    // переписав би історію на щось інше.
    '--disable-triggers',
    // Власника й права не переносимо: на тому боці користувач свій, і
    // прив'язка до тутешнього лише завадила б відновленню.
    '--no-owner',
    '--no-privileges',
  ];

  if (!all) for (const t of CATALOG) args.push('-t', t);

  console.log(`Набір: ${all ? 'усе підряд' : 'каталог і налаштування'}`);
  console.log(`Postgres на цій машині: ${major} — беру pg_dump тієї ж версії`);
  console.log('Знімаю…');

  const res = spawnSync('docker', args, { encoding: 'buffer', maxBuffer: 1024 * 1024 * 512 });

  if (res.status !== 0) {
    console.error('ПОМИЛКА pg_dump:\n' + (res.stderr ? res.stderr.toString('utf8') : ''));
    process.exit(1);
  }

  fs.writeFileSync(outFile, res.stdout);

  const mb = (res.stdout.length / 1048576).toFixed(2);
  console.log(`Записано: ${outFile}  (${mb} МБ)`);

  // Показуємо, скільки чого поїде — щоб на тому боці було з чим звірити.
  const text = res.stdout.toString('utf8');
  const counts = [...text.matchAll(/^COPY public\.(\w+) .*\n([\s\S]*?)^\\\.$/gm)]
    .map(([, table, body]) => [table, body.split('\n').filter((l) => l.trim()).length]);

  if (counts.length) {
    console.log('\nРядків у знімку:');
    for (const [table, n] of counts.sort((a, b) => b[1] - a[1])) {
      console.log(`  ${table.padEnd(26)} ${n}`);
    }
  }
})().catch((err) => {
  console.error('ПОМИЛКА:', err.message);
  process.exit(1);
});

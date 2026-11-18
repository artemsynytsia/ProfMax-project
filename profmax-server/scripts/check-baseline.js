// ============================================================
//  scripts/check-baseline.js — чи справді 000-baseline.sql будує базу
//
//  Знімок структури нічого не вартий, поки не доведено, що з нього
//  піднімається робоча база. Скрипт створює ОКРЕМУ тимчасову базу,
//  накочує туди всі міграції по черзі — так само, як це зробить
//  чистий сервер, — і звіряє результат із робочою: таблиці, типи,
//  функції, тригери, індекси.
//
//  Робочої бази не чіпає взагалі: єдине, що з нею роблять, — читають
//  перелік обʼєктів для звірки. Тимчасову базу видаляє за собою.
//
//  Запуск:
//    node scripts/check-baseline.js
// ============================================================

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

const TEMP_DB = 'profmax_baseline_check';
const MIGRATIONS = path.join(__dirname, '..', 'migrations');

const conf = (database) => ({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database,
});

/** Перелік обʼєктів схеми — те, за чим звіряємо дві бази. */
const INVENTORY = `
  SELECT 'таблиця: ' || c.relname AS item
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind = 'r'
  UNION ALL
  SELECT 'подання: ' || table_name FROM information_schema.views WHERE table_schema = 'public'
  UNION ALL
  SELECT 'тип: ' || t.typname
    FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
   WHERE n.nspname = 'public' AND t.typtype = 'e'
  UNION ALL
  SELECT 'функція: ' || p.proname
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public'
  UNION ALL
  SELECT 'тригер: ' || c.relname || '.' || t.tgname
    FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE NOT t.tgisinternal AND n.nspname = 'public'
  UNION ALL
  SELECT 'індекс: ' || indexname FROM pg_indexes WHERE schemaname = 'public'
  UNION ALL
  SELECT 'колонка: ' || c.relname || '.' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod)
    FROM pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped
  ORDER BY 1`;

async function inventory(client) {
  const { rows } = await client.query(INVENTORY);
  return new Set(rows.map((r) => r.item));
}

(async () => {
  const admin = new Client(conf(process.env.DB_DATABASE));
  await admin.connect();

  // Знімок робочої бази — ЛИШЕ читання.
  const expected = await inventory(admin);
  console.log(`Робоча база: ${expected.size} обʼєктів схеми`);

  await admin.query(`DROP DATABASE IF EXISTS ${TEMP_DB}`);
  await admin.query(`CREATE DATABASE ${TEMP_DB}`);
  await admin.end();

  const fresh = new Client(conf(TEMP_DB));
  await fresh.connect();

  try {
    // Те саме, що робить migrations/run.js на порожньому сервері.
    await fresh.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename   TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);

    const files = fs.readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort();

    for (const file of files) {
      const { rows } = await fresh.query('SELECT 1 FROM schema_migrations WHERE filename = $1', [file]);
      if (rows.length) {
        console.log(`• ${file} — позначено накоченим, пропускаємо`);
        continue;
      }

      const sql = fs.readFileSync(path.join(MIGRATIONS, file), 'utf8');
      try {
        await fresh.query('BEGIN');
        await fresh.query(sql);
        await fresh.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
        await fresh.query('COMMIT');
        console.log(`✓ ${file}`);
      } catch (err) {
        await fresh.query('ROLLBACK');
        console.error(`✗ ${file} — ${err.message}`);
        throw err;
      }
    }

    const built = await inventory(fresh);
    console.log(`\nЗібрана база: ${built.size} обʼєктів схеми`);

    const missing = [...expected].filter((x) => !built.has(x));
    const extra = [...built].filter((x) => !expected.has(x));

    if (missing.length) {
      console.log(`\n✘ НЕ ВИСТАЧАЄ (${missing.length}):`);
      missing.slice(0, 30).forEach((m) => console.log('   ' + m));
      if (missing.length > 30) console.log(`   … і ще ${missing.length - 30}`);
    }
    if (extra.length) {
      console.log(`\n⚠ ЗАЙВЕ (${extra.length}):`);
      extra.slice(0, 20).forEach((m) => console.log('   ' + m));
    }

    // Найголовніша перевірка: ціни. Тригер має рахувати sale_price сам.
    await fresh.query(`INSERT INTO category (id, type, display_name, markup_percent)
                       VALUES (999, 'doors', 'Перевірка', 50)`);
    await fresh.query(`INSERT INTO product (id, category_id, name, price_unit)
                       VALUES (999, 999, 'Тест', 'item')`);
    await fresh.query(`INSERT INTO supplier (id, name) VALUES (999, 'Тест')`);
    await fresh.query(`INSERT INTO supplier_product (supplier_id, product_id, supplier_sku, cost_price)
                       VALUES (999, 999, 'T-1', 1000)`);
    const { rows: priced } = await fresh.query('SELECT sale_price FROM product WHERE id = 999');
    const price = priced[0]?.sale_price;
    const ok = Number(price) === 1500;
    console.log(`\nЦіна від тригера: ${price} (собівартість 1000 + націнка 50%) — ${ok ? '✔ рахується' : '✘ НЕ рахується'}`);

    const clean = !missing.length && ok;
    console.log(`\n${clean ? '✔ Базу можна зібрати з нуля' : '✘ Є розбіжності — див. вище'}`);
    process.exitCode = clean ? 0 : 1;
  } finally {
    await fresh.end();
    const cleanup = new Client(conf(process.env.DB_DATABASE));
    await cleanup.connect();
    await cleanup.query(`DROP DATABASE IF EXISTS ${TEMP_DB}`);
    await cleanup.end();
    console.log('Тимчасову базу видалено.');
  }
})().catch((err) => {
  console.error('ПОМИЛКА:', err.message);
  process.exit(1);
});

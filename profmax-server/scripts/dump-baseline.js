// ============================================================
//  scripts/dump-baseline.js — знімок структури бази у файл міграції
//
//  НАВІЩО. Жодна з наявних міграцій не створює базові таблиці: вони
//  всі додаткові й правлять уже наявну базу. Саму структуру колись
//  завели вручну, і в репозиторії її не було зовсім — тобто на чистому
//  сервері накотити не було з чого. Цей скрипт знімає її з робочої
//  бази й записує як 000-baseline.sql, першу міграцію.
//
//  pg_dump не використовуємо навмисно: його немає в PATH на машині
//  розробника, а тягнути клієнтські утиліти Postgres заради одного
//  файлу — зайва залежність. Усе, що треба, Postgres уміє розповісти
//  про себе сам: pg_get_constraintdef, pg_get_indexdef,
//  pg_get_functiondef, pg_get_triggerdef.
//
//  Порядок у файлі не випадковий: типи → таблиці → обмеження →
//  індекси → подання → функції → тригери. Обмеження виносяться в
//  ALTER TABLE ПІСЛЯ всіх таблиць, щоб не мати справи з порядком
//  зовнішніх ключів: замовлення посилається на клієнта, клієнт на
//  нічого, і вгадувати цю послідовність — зайва робота.
//
//  Запуск:
//    node scripts/dump-baseline.js
// ============================================================

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const fs = require('fs');
const path = require('path');
const pool = require('../db');

/** Табличку-журнал створює сам migrations/run.js — тут вона зайва. */
const SKIP_TABLES = new Set(['schema_migrations']);

const out = [];
const say = (line = '') => out.push(line);

async function enums(client) {
  const { rows } = await client.query(`
    SELECT t.typname AS name,
           string_agg(quote_literal(e.enumlabel), ', ' ORDER BY e.enumsortorder) AS labels
      FROM pg_type t
      JOIN pg_enum e ON e.enumtypid = t.oid
      JOIN pg_namespace n ON n.oid = t.typnamespace
     WHERE n.nspname = 'public'
     GROUP BY t.typname
     ORDER BY t.typname`);

  if (!rows.length) return;
  say('-- ── Перелічувані типи ──');
  say('-- CREATE TYPE не має IF NOT EXISTS, тому кожен загорнутий у блок:');
  say('-- повторний запуск міграції не має падати через уже наявний тип.');
  say();
  for (const row of rows) {
    say('DO $$ BEGIN');
    say(`  CREATE TYPE ${row.name} AS ENUM (${row.labels});`);
    say('EXCEPTION WHEN duplicate_object THEN NULL;');
    say('END $$;');
    say();
  }
}

async function tables(client) {
  const { rows: names } = await client.query(`
    SELECT c.relname AS name
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind = 'r'
     ORDER BY c.relname`);

  say('-- ── Таблиці ──');
  say();

  for (const { name } of names) {
    if (SKIP_TABLES.has(name)) continue;

    const { rows: cols } = await client.query(
      `SELECT a.attname AS name,
              format_type(a.atttypid, a.atttypmod) AS type,
              a.attnotnull AS notnull,
              pg_get_expr(d.adbin, d.adrelid) AS default_expr
         FROM pg_attribute a
         LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
        WHERE a.attrelid = $1::regclass AND a.attnum > 0 AND NOT a.attisdropped
        ORDER BY a.attnum`,
      [`"${name}"`],
    );

    const lines = cols.map((col) => {
      // nextval(...) на цілому — це і є SERIAL. Пишемо саме так, а не
      // «integer DEFAULT nextval», щоб не заводити послідовності
      // окремими командами: SERIAL створює свою сам.
      const isSerial =
        col.default_expr &&
        /^nextval\(/.test(col.default_expr) &&
        ['integer', 'bigint', 'smallint'].includes(col.type);

      if (isSerial) {
        const serial = { integer: 'SERIAL', bigint: 'BIGSERIAL', smallint: 'SMALLSERIAL' }[col.type];
        return `  ${col.name} ${serial}`;
      }

      let line = `  ${col.name} ${col.type}`;
      if (col.default_expr) line += ` DEFAULT ${col.default_expr}`;
      if (col.notnull) line += ' NOT NULL';
      return line;
    });

    say(`CREATE TABLE IF NOT EXISTS "${name}" (`);
    say(lines.join(',\n'));
    say(');');
    say();
  }
}

async function constraints(client) {
  // Спершу первинні й унікальні, потім перевірки, і аж потім зовнішні
  // ключі: FK не можна створити на колонку, яка ще не унікальна.
  const order = { p: 1, u: 2, c: 3, f: 4 };

  const { rows } = await client.query(`
    SELECT conrelid::regclass::text AS tbl,
           conname AS name,
           contype AS kind,
           pg_get_constraintdef(oid) AS def
      FROM pg_constraint
     WHERE connamespace = 'public'::regnamespace
       AND contype IN ('p', 'u', 'c', 'f')
     ORDER BY conrelid::regclass::text, conname`);

  const usable = rows
    .filter((row) => !SKIP_TABLES.has(row.tbl.replace(/"/g, '')))
    .sort((a, b) => order[a.kind] - order[b.kind]);

  say('-- ── Обмеження ──');
  say('-- Окремими ALTER TABLE після всіх таблиць: так не треба вгадувати');
  say('-- порядок зовнішніх ключів. Спершу первинні й унікальні, потім');
  say('-- перевірки, і аж тоді FK — вони спираються на унікальність.');
  say();

  for (const row of usable) {
    say('DO $$ BEGIN');
    say(`  ALTER TABLE ${row.tbl} ADD CONSTRAINT ${row.name} ${row.def};`);
    say('EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;');
    say('END $$;');
  }
  say();
}

async function indexes(client) {
  const { rows } = await client.query(`
    SELECT indexdef
      FROM pg_indexes
     WHERE schemaname = 'public'
       AND indexname NOT IN (
         SELECT conname FROM pg_constraint WHERE connamespace = 'public'::regnamespace
       )
     ORDER BY tablename, indexname`);

  if (!rows.length) return;
  say('-- ── Індекси поза обмеженнями ──');
  say();
  for (const row of rows) {
    // Ті, що вже описані обмеженням, сюди не потрапляють — інакше
    // отримали б два однакові індекси під різними іменами.
    say(`${row.indexdef.replace(/^CREATE INDEX /, 'CREATE INDEX IF NOT EXISTS ')
      .replace(/^CREATE UNIQUE INDEX /, 'CREATE UNIQUE INDEX IF NOT EXISTS ')};`);
  }
  say();
}

async function views(client) {
  const { rows } = await client.query(`
    SELECT table_name AS name, pg_get_viewdef(('public.' || quote_ident(table_name))::regclass, true) AS def
      FROM information_schema.views
     WHERE table_schema = 'public'
     ORDER BY table_name`);

  if (!rows.length) return;
  say('-- ── Подання ──');
  say();
  for (const row of rows) {
    say(`CREATE OR REPLACE VIEW ${row.name} AS`);
    say(row.def.trim());
    say();
  }
}

async function functions(client) {
  const { rows } = await client.query(`
    SELECT pg_get_functiondef(p.oid) AS def
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
     ORDER BY p.proname`);

  if (!rows.length) return;
  say('-- ── Функції ──');
  say('--');
  say('-- САМЕ ТУТ живе ціноутворення каталогу. recalc_sale_price рахує');
  say('-- product.sale_price із собівартості та націнки, і без неї в жодного');
  say('-- товару не буде ціни взагалі. Жоден описувач схем (зокрема Prisma)');
  say('-- цього блоку не відтворить — він знає лише таблиці.');
  say();
  for (const row of rows) {
    say(`${row.def};`);
    say();
  }
}

async function triggers(client) {
  const { rows } = await client.query(`
    SELECT c.relname AS tbl, t.tgname AS name, pg_get_triggerdef(t.oid) AS def
      FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE NOT t.tgisinternal AND n.nspname = 'public'
     ORDER BY c.relname, t.tgname`);

  if (!rows.length) return;
  say('-- ── Тригери ──');
  say('-- DROP перед CREATE, бо CREATE TRIGGER не має IF NOT EXISTS.');
  say();
  for (const row of rows) {
    say(`DROP TRIGGER IF EXISTS ${row.name} ON "${row.tbl}";`);
    say(`${row.def};`);
    say();
  }
}

function seedMigrations() {
  const files = fs
    .readdirSync(path.join(__dirname, '..', 'migrations'))
    .filter((f) => f.endsWith('.sql') && !f.startsWith('000-'))
    .sort();

  say('-- ── Наявні міграції позначаємо накоченими ──');
  say('--');
  say('-- Знімок вище знятий із бази, яка ВЖЕ пройшла їх усі, тож їхній');
  say('-- результат тут і так є. Без цього блоку на чистому сервері вони');
  say('-- пішли б удруге: частина витримала б це (IF NOT EXISTS), частина');
  say('-- ні — і розгортання впало б на рівному місці.');
  say('--');
  say('-- ON CONFLICT, бо на вже наповненій базі частина рядків тут є.');
  say();
  say('INSERT INTO schema_migrations (filename) VALUES');
  say(files.map((f) => `  ('${f}')`).join(',\n'));
  say('ON CONFLICT (filename) DO NOTHING;');
  say();

  return files.length;
}

(async () => {
  const client = await pool.connect();
  try {
    const stamp = new Date().toISOString().slice(0, 10);

    say('-- ============================================================');
    say('--  000-baseline.sql — структура бази ProfMax, знімок');
    say('--');
    say(`--  Знято з робочої бази ${stamp} скриптом scripts/dump-baseline.js.`);
    say('--  Правити руками не варто: перезніміть скриптом.');
    say('--');
    say('--  НАВІЩО ЦЕЙ ФАЙЛ. Решта міграцій — додаткові: вони правлять');
    say('--  уже наявну базу й не створюють жодної базової таблиці. Саму');
    say('--  структуру колись завели вручну, і в репозиторії її не було');
    say('--  зовсім — на чистому сервері накотити не було з чого. Тепер є.');
    say('--');
    say('--  Тільки СТРУКТУРА, без даних: на новому сервері база');
    say('--  піднімається порожньою, а каталог наповнюється імпортом');
    say('--  прайсів, як і задумано.');
    say('-- ============================================================');
    say();

    await enums(client);
    await tables(client);
    await constraints(client);
    await indexes(client);
    await views(client);
    await functions(client);
    await triggers(client);
    const marked = seedMigrations();

    const target = path.join(__dirname, '..', 'migrations', '000-baseline.sql');
    fs.writeFileSync(target, out.join('\n'), 'utf8');

    console.log(`Записано: ${target}`);
    console.log(`Рядків: ${out.length}, позначено накоченими міграцій: ${marked}`);
  } finally {
    client.release();
    await pool.end();
  }
})().catch((err) => {
  console.error('ПОМИЛКА:', err.message);
  process.exit(1);
});

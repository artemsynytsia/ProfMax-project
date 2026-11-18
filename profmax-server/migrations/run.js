// ============================================================
//  migrations/run.js — накочування змін схеми бази
//
//  Навіщо це взагалі. Схема бази (які є таблиці й колонки) живе не в
//  коді, а всередині PostgreSQL. Коли код починає використовувати нову
//  колонку, база про неї ще не знає — і запит падає. Міграція це і є
//  той SQL, який доводить базу до стану, якого чекає код.
//
//  Головна ідея: кожен .sql файл виконується РІВНО ОДИН РАЗ. Щоб це
//  гарантувати, ми ведемо табличку schema_migrations — список уже
//  накочених файлів. Запустив удруге — нічого не станеться.
//
//  Запуск:
//    node migrations/run.js
//
//  Кожен файл виконується в транзакції: або він застосувався цілком,
//  або не застосувався зовсім. Половини міграції не буває.
// ============================================================

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const fs = require('fs');
const path = require('path');
const pool = require('../db');

async function run() {
  // Табличка-журнал. IF NOT EXISTS — щоб перший запуск нічим не
  // відрізнявся від усіх наступних.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename   TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);

  // Сортуємо за назвою — тому файли й нумеруються 000-, 001-, 002-, ...
  // Порядок важливий: пізніша міграція може спиратись на ранішу.
  const files = fs
    .readdirSync(__dirname)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  let ranAny = false;

  for (const file of files) {
    // Питаємо базу ПЕРЕД КОЖНИМ файлом, а не один список на весь цикл.
    //
    // Різниця не теоретична. 000-baseline.sql — знімок бази, яка вже
    // пройшла всі наступні міграції, тож він сам вписує їх у журнал як
    // накочені. Зі списком, прочитаним один раз на початку, цикл про це
    // не дізнавався б і йшов виконувати 001 — а її власний INSERT
    // бився б із рядком, який щойно вписав 000. На чистому сервері
    // розгортання падало саме тут, на першому ж запуску.
    const { rows } = await pool.query(
      'SELECT 1 FROM schema_migrations WHERE filename = $1',
      [file],
    );

    if (rows.length) {
      console.log(`• ${file} — вже накочено, пропускаємо`);
      continue;
    }

    // База, старша за сам механізм міграцій.
    //
    // 000-baseline.sql — знімок, ЗНЯТИЙ із машини розробника. На ній
    // самій він у журналі не значиться: журнал завели пізніше, і в
    // ньому лежать лише 001–016. Тому скрипт бачив базовий знімок як
    // ненакочений і намагався створити схему, що вже існує, — падаючи
    // на «таблиця "order" не може містити кілька первинних ключів».
    // Виглядало це так, ніби зламані міграції, хоча зламаний був лише
    // облік.
    //
    // Перевіряємо не порожність журналу, а наявність самої схеми:
    // журнал міг існувати й на порожній базі, а от таблиця chat_threads
    // означає, що будувати вже нічого.
    if (file === '000-baseline.sql') {
      const { rows: built } = await pool.query(
        `SELECT to_regclass('public.chat_threads') AS present`,
      );
      if (built[0].present) {
        await pool.query(
          'INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT DO NOTHING',
          [file],
        );
        console.log(`• ${file} — схема вже на місці, записую як накочений`);
        continue;
      }
    }

    const sql = fs.readFileSync(path.join(__dirname, file), 'utf8');
    // Окреме з'єднання, бо BEGIN/COMMIT мають піти в одне й те саме,
    // а pool.query кожного разу може взяти інше з пулу.
    const client = await pool.connect();

    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
      await client.query('COMMIT');
      console.log(`✓ ${file} — накочено`);
      ranAny = true;
    } catch (err) {
      await client.query('ROLLBACK');
      console.error(`✗ ${file} — помилка, зміни скасовано:\n  ${err.message}`);
      throw err;
    } finally {
      client.release();
    }
  }

  if (!ranAny) console.log('Нових міграцій немає — база вже актуальна.');
}

run()
  .then(() => pool.end())
  .catch(() => {
    pool.end();
    process.exit(1);
  });

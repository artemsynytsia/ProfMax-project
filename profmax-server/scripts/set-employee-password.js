#!/usr/bin/env node
// ============================================================
//  set-employee-password.js — задати пароль співробітнику
//
//  Пароль ніде не зберігається у відкритому вигляді: скрипт одразу
//  рахує bcrypt-хеш і кладе в базу лише його. Сам рядок живе тільки в
//  пам'яті процесу, поки той працює.
//
//  Використання:
//    node scripts/set-employee-password.js <логін> <пароль>
//
//  Приклад:
//    node scripts/set-employee-password.js AvelinaTkachyk 'Password123!'
//
//  Лапки навколо пароля обов'язкові, якщо в ньому є ! $ & або пробіли —
//  інакше оболонка з'їсть частину рядка, і в базу поїде не те, що ви
//  набрали. Саме так найчастіше й виникає «пароль правильний, а вхід не
//  працює».
// ============================================================

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const bcrypt = require('bcrypt');
const pool = require('../db');

const [, , login, password] = process.argv;

if (!login || !password) {
  console.error('Використання: node scripts/set-employee-password.js <логін> <пароль>');
  process.exit(1);
}

if (password.length < 8) {
  console.error('Пароль закороткий: щонайменше 8 символів.');
  process.exit(1);
}

(async () => {
  const { rows } = await pool.query(
    `SELECT id, full_name, role, is_active FROM employee WHERE lower(login) = lower($1)`,
    [login]
  );

  if (rows.length === 0) {
    console.error(`Співробітника з логіном "${login}" не знайдено.`);
    process.exit(1);
  }
  if (rows.length > 1) {
    // Унікальний індекс стоїть на самому login, а не на lower(login),
    // тому 'Manager' і 'manager' можуть співіснувати. Навмання не вгадуємо.
    console.error(`Знайдено ${rows.length} записів, що різняться лише регістром. Уточніть логін.`);
    process.exit(1);
  }

  const user = rows[0];
  const hash = await bcrypt.hash(password, 10);
  await pool.query('UPDATE employee SET password_hash = $1 WHERE id = $2', [hash, user.id]);

  // Одразу перевіряємо, що записане справді підходить: якщо оболонка
  // зіпсувала рядок, краще дізнатися про це тут, а не на екрані входу.
  const { rows: check } = await pool.query('SELECT password_hash FROM employee WHERE id = $1', [user.id]);
  const ok = await bcrypt.compare(password, check[0].password_hash);

  console.log(`Пароль оновлено: ${user.full_name} (${user.role}), id=${user.id}`);
  console.log(`Перевірка входу: ${ok ? 'успішно' : 'НЕ ПРОХОДИТЬ — перевірте лапки навколо пароля'}`);
  if (!user.is_active) {
    console.log('Увага: запис позначено як неактивний, вхід буде відхилено.');
  }

  await pool.end();
  process.exit(ok ? 0 : 1);
})().catch((err) => {
  console.error('Помилка:', err.message);
  pool.end();
  process.exit(1);
});

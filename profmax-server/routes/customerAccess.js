// ============================================================
//  routes/customerAccess.js — чи можна цій людині користуватися нами
//
//  Блокування має сенс рівно доти, доки перевіряється в КОЖНІЙ точці
//  входу. Заборонити тільки чат означало б, що заблокований далі
//  залишає заявки; заборонити тільки заявки — що він далі пише.
//
//  Тому перевірка одна й спільна, а місць виклику чотири:
//    • вхід за номером (POST /api/auth/register) — щоб узагалі не
//      видати токен;
//    • створення заявки;
//    • надсилання повідомлення в чат;
//    • хендшейк сокета — інакше вкладка, відкрита до блокування,
//      далі отримувала б живі події.
//
//  Не в middleware/auth: там перевірка ходила б у базу на КОЖЕН запит,
//  включно з читанням каталогу. Тут вона стоїть рівно там, де людина
//  щось робить, а не дивиться.
// ============================================================

const pool = require('../db');

/** Один текст на всі відмови: людина має розуміти, що це не збій. */
const BLOCKED_MESSAGE =
  'Доступ до сервісу обмежено. Зверніться до менеджера ProfMax за телефоном магазину.';

/**
 * @param {number|string} customerId
 * @returns {Promise<boolean>} true, якщо клієнта заблоковано
 */
async function isCustomerBlocked(customerId, queryRunner = pool) {
  if (!customerId) return false;

  const { rows } = await queryRunner.query(
    'SELECT blocked_at FROM customer WHERE id = $1',
    [customerId],
  );

  // Немає рядка — немає й блокування: неіснуючого клієнта відхилить
  // той, хто його шукав, і своєю помилкою, а не цією.
  return Boolean(rows[0]?.blocked_at);
}

/**
 * Middleware для маршрутів, де діє саме КЛІЄНТ.
 *
 * Співробітників пропускає без запиту в базу: блокування стосується
 * клієнтів, а доступ майстра чи менеджера закривається інакше —
 * прапорцем is_active у employee.
 */
async function requireUnblockedCustomer(req, res, next) {
  try {
    if (req.user?.role !== 'customer') return next();

    if (await isCustomerBlocked(req.user.id)) {
      return res.status(403).json({ error: BLOCKED_MESSAGE });
    }

    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { isCustomerBlocked, requireUnblockedCustomer, BLOCKED_MESSAGE };

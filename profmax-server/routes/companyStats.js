// ============================================================
//  routes/companyStats.js — числа під діаграмою
//
//  Одна відповідь на дві ролі, як і в quote.js. Майстер бачить ту саму
//  статистику, що менеджер, і це не щедрість: він однаково працює з
//  тими самими замовленнями, а «скільки нас сьогодні онлайн» і
//  «замірів проти монтажів» — питання про спільну роботу, а не про
//  чужу кухню.
//
//  Кожен показник — ЧАСТКИ ЦІЛОГО, а не одне число: діаграма кругова,
//  і метрика без поділу лишила б її суцільним кругом.
//
//  Ярлики категорій ідуть із бази (display_name), решту називає
//  інтерфейс: «Заміри» й «Гості» — це слова, і мову знає тільки він.
//
//  Один похід у базу на всі зрізи: три окремі означали б три запити
//  заради трьох чисел.
// ============================================================

const pool = require('../db');
const presence = require('../sockets/presence');

async function companyStats(req, res, next) {
  try {
    const [products, customers, requests] = await Promise.all([
      // Скільки штук продано в кожній категорії. LEFT JOIN, бо товар
      // може лишитися без категорії, і мовчки втратити його продажі
      // гірше, ніж показати їх окремим рядком.
      pool.query(
        `SELECT COALESCE(c.display_name, '—') AS label,
                SUM(oi.quantity)::int        AS value
           FROM order_item oi
           JOIN product p       ON p.id = oi.product_id
           LEFT JOIN category c ON c.id = p.category_id
          GROUP BY c.display_name
          HAVING SUM(oi.quantity) > 0
          ORDER BY value DESC`,
      ),

      // Гість — це рядок у customer без пароля: заявку лишити можна й
      // не реєструючись, і саме це співвідношення тут цікаве.
      //
      // Знеособлених не рахуємо взагалі: людини за цим рядком уже
      // немає, і тримати її в «зареєстрованих» означало б рахувати
      // того, кого на власне прохання стерли.
      pool.query(
        `SELECT COUNT(*) FILTER (WHERE password_hash IS NOT NULL)::int AS registered,
                COUNT(*) FILTER (WHERE password_hash IS NULL)::int     AS guests
           FROM customer
          WHERE anonymized_at IS NULL`,
      ),

      pool.query(
        `SELECT (SELECT COUNT(*)::int FROM measurement_request)  AS measurements,
                (SELECT COUNT(*)::int FROM installation_request) AS installations`,
      ),
    ]);

    res.json({
      products: products.rows,
      customers: customers.rows[0],
      requests: requests.rows[0],
      // Присутність приходить не з бази, а з пам'яті процесу: її там
      // просто немає, і жодна таблиця її не пам'ятає
      // (sockets/presence.js). Віддаємо разом з рештою, бо панель
      // однаково читає все одним запитом, а окремий ендпоінт заради
      // трьох чисел додав би ще один похід по мережі на кожне
      // оновлення.
      presence: presence.snapshot(),
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { companyStats };

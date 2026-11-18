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
//  ── ПЕРІОД ──
//  Доти всі числа рахувалися по ВСІЙ історії. Така статистика вміє
//  відповісти лише на «скільки всього», і з кожним місяцем відповідає
//  все гірше: свіже тоне в старому, а зміну помітити неможливо. Тепер
//  запит бере один місяць і поруч — попередній, щоб цифра мала з чим
//  порівнюватись. Число без порівняння мало про що говорить: «12
//  замірів» — це багато чи мало?
// ============================================================

const pool = require('../db');
const presence = require('../sockets/presence');

/** 'YYYY-MM' → перше число того місяця. Будь-що інше — поточний місяць. */
function monthStart(raw) {
  const now = new Date();
  const thisMonth = () => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  const match = typeof raw === 'string' && raw.match(/^(\d{4})-(\d{2})$/);
  if (!match) return thisMonth();

  const month = Number(match[2]);
  // Місяць поза 1..12 — це не «майже правильно», а зіпсований запит.
  // Підставити сусідній означало б показати чужі числа під назвою
  // запитаного місяця, і людина цього не помітила б.
  if (month < 1 || month > 12) return thisMonth();

  return new Date(Date.UTC(Number(match[1]), month - 1, 1));
}

/** Date → 'YYYY-MM'. Той самий вигляд, яким місяць приходить у запиті. */
function monthKey(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

/**
 * Три зрізи за один проміжок.
 *
 * `from` включно, `to` виключно: межа місяця має належати рівно одному
 * з двох, інакше замовлення, зроблене опівночі першого числа,
 * порахувалося б у обидва.
 */
async function sliceFor(from, to) {
  const [products, customers, requests] = await Promise.all([
    // Скільки штук продано в кожній категорії. LEFT JOIN на категорію,
    // бо товар може лишитися без неї, і мовчки втратити його продажі
    // гірше, ніж показати їх окремим рядком.
    //
    // Час беремо із ЗАМОВЛЕННЯ, а не з товару: питання тут про продажі
    // місяця, а не про те, коли позицію завели в каталог.
    pool.query(
      `SELECT COALESCE(c.display_name, '—') AS label,
              SUM(oi.quantity)::int        AS value
         FROM order_item oi
         JOIN "order" o       ON o.id = oi.order_id
         JOIN product p       ON p.id = oi.product_id
         LEFT JOIN category c ON c.id = p.category_id
        WHERE o.created_at >= $1 AND o.created_at < $2
        GROUP BY c.display_name
       HAVING SUM(oi.quantity) > 0
        ORDER BY value DESC`,
      [from, to],
    ),

    // Гість — це рядок у customer без пароля: заявку лишити можна й не
    // реєструючись, і саме це співвідношення тут цікаве.
    //
    // Знеособлених не рахуємо взагалі: людини за цим рядком уже немає,
    // і тримати її в «зареєстрованих» означало б рахувати того, кого
    // на власне прохання стерли.
    pool.query(
      `SELECT COUNT(*) FILTER (WHERE password_hash IS NOT NULL)::int AS registered,
              COUNT(*) FILTER (WHERE password_hash IS NULL)::int     AS guests
         FROM customer
        WHERE anonymized_at IS NULL
          AND created_at >= $1 AND created_at < $2`,
      [from, to],
    ),

    // У самих заявок часу створення немає — ані measurement_request,
    // ані installation_request такої колонки не мають узагалі. Тому час
    // беремо з їхнього замовлення: заявка й замовлення створюються
    // разом, тож це не наближення, а той самий момент з іншого боку.
    //
    // JOIN, а не LEFT JOIN, навмисно: заявка без замовлення не має
    // дати, а вигадувати її не можна — краще не порахувати, ніж
    // порахувати не в тому місяці.
    pool.query(
      `SELECT (SELECT COUNT(*)::int
                 FROM measurement_request mr
                 JOIN "order" o ON o.id = mr.order_id
                WHERE o.created_at >= $1 AND o.created_at < $2)  AS measurements,
              (SELECT COUNT(*)::int
                 FROM installation_request ir
                 JOIN "order" o ON o.id = ir.order_id
                WHERE o.created_at >= $1 AND o.created_at < $2) AS installations`,
      [from, to],
    ),
  ]);

  return {
    products: products.rows,
    customers: customers.rows[0],
    requests: requests.rows[0],
  };
}

async function companyStats(req, res, next) {
  try {
    const from = monthStart(req.query?.month);
    const to = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1));
    const prevFrom = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() - 1, 1));

    const [current, previous, months] = await Promise.all([
      sliceFor(from, to),
      sliceFor(prevFrom, from),

      // Місяці, у яких узагалі щось відбувалося. Перемикач має
      // пропонувати лише їх: порожній місяць у списку виглядав би як
      // поломка, хоч насправді тоді просто нічого не було.
      pool.query(
        `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month
           FROM "order"
          GROUP BY 1
          ORDER BY 1 DESC`,
      ),
    ]);

    res.json({
      month: monthKey(from),
      ...current,
      // Попередній місяць віддаємо ПОВНІСТЮ, а не готовою різницею: що
      // саме порівнювати — частку категорії, кількість гостей, заміри —
      // вирішує панель, і рахувати за неї тут означало б вгадувати.
      previous: { month: monthKey(prevFrom), ...previous },
      availableMonths: months.rows.map((row) => row.month),
      // Присутність приходить не з бази, а з пам'яті процесу: її там
      // просто немає, і жодна таблиця її не пам'ятає
      // (sockets/presence.js). Періоду в неї теж не буває — «онлайн
      // минулого місяця» не існує як факт, — тож вона однакова для
      // будь-якого обраного місяця.
      presence: presence.snapshot(),
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { companyStats };

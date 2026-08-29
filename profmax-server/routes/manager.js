// ============================================================
//  routes/manager.js — ендпоінти ТІЛЬКИ для менеджера
//
//  Кожен ендпоінт захищений подвійно:
//    auth        — перевіряє що токен валідний
//    requireRole — перевіряє що роль = 'manager'
//
//  GET  /api/manager/orders              — всі замовлення
//  GET  /api/manager/orders/:id          — деталі замовлення
//  GET  /api/manager/installations       — заявки на монтаж
//  PUT  /api/manager/orders/:id/status   — змінити статус
//  PUT  /api/manager/orders/:id/assign   — призначити робітника
//  GET  /api/manager/customers           — всі клієнти
//  GET  /api/manager/workers             — список робітників
//  POST /api/manager/workers             — додати робітника/менеджера
//  PUT  /api/manager/workers/:id         — редагувати робітника
// ============================================================

const router = require('express').Router();
const bcrypt = require('bcrypt');
const pool   = require('../db');
const auth   = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { emitRequestUpdated } = require('../sockets/chat');
const { sendToUser } = require('../push');
const { requestUpdated, installationCreated } = require('../pushPayloads');
const { setQuote } = require('./quote');
const { setSizes } = require('./measuredSizes');
const presence = require('../sockets/presence');
const { ensureInstallation } = require('./installation');
const { EVENT, logEvent, listEvents } = require('./orderEvents');

// Всі ендпоінти в цьому файлі потребують ролі 'manager'
router.use(auth, requireRole('manager'));

// ─── Позиції замовлення для списків ──────────────────────────
//
// Підзапит, а не JOIN із json_agg: JOIN розмножив би рядок замовлення
// по кожній позиції й змусив би дописувати GROUP BY до всіх двадцяти
// колонок обох списків.
//
// Потрібне саме СПИСКУ, а не лише деталям: картка менеджера доти не
// показувала товарів узагалі. Менеджер натискав «Додати товар», сервер
// чесно повертав 201 — і на екрані не змінювалося нічого. Дія виглядала
// як така, що не спрацювала, хоч позиція вже лежала в базі.
const ORDER_ITEMS_JSON = `
         COALESCE((
           SELECT json_agg(
                    json_build_object(
                      'product_id', oi.product_id,
                      'name',       p.name,
                      'quantity',   oi.quantity,
                      'price',      oi.price
                    ) ORDER BY oi.id
                  )
             FROM order_item oi
             JOIN product p ON p.id = oi.product_id
            WHERE oi.order_id = o.id
         ), '[]'::json) AS items`;

// ─── Сповістити клієнта про зміну в його заявці ──────────────
//
// ДВА канали, і вони не дублюють один одного:
//
//   сокет — тост тому, хто просто зараз дивиться в застосунок;
//   push  — тому, хто його закрив.
//
// Доти був лише сокет, тобто зміну бачив тільки той клієнт, який саме
// в цю секунду тримав сторінку відкритою. Для решти дії менеджера
// відбувалися мовчки.
//
// Помилка тут НЕ повинна валити відповідь: дію вже виконано й записано,
// і повернути 500 через недоставлене сповіщення означало б показати
// менеджеру збій там, де все спрацювало. Так само й push — без await:
// відповідь не має чекати браузерні push-сервіси.
function notifyCustomer(req, customerId, payload) {
  try {
    emitRequestUpdated(req.app.get('io'), customerId, payload);
  } catch (err) {
    console.error('❌ Сповіщення клієнту не пішло:', err.message);
  }

  sendToUser('customer', customerId, requestUpdated(payload)).catch((err) =>
    console.error('❌ Push клієнту не пішов:', err.message),
  );
}

// ─── ВСІ ЗАМОВЛЕННЯ ──────────────────────────────────────────
// Підтримує фільтр ?status=new&search=Артем
router.get('/orders', async (req, res, next) => {
  try {
    const { status, search } = req.query;

    const conditions = ['1=1'];
    const params     = [];

    if (status) {
      params.push(status);
      conditions.push(`o.status = $${params.length}`);
    }

    if (search) {
      params.push(`%${search}%`);
      conditions.push(
        `(c.first_name ILIKE $${params.length} OR c.last_name ILIKE $${params.length} OR c.phone ILIKE $${params.length})`
      );
    }

    const { rows } = await pool.query(
      `SELECT
         o.id,
         o.status,
         o.total_amount,
         -- Суми після заміру. Каталожна total_amount — це орієнтир до
         -- візиту, quoted_* — те, що назвала жива людина після нього.
         -- Картці потрібні обидві, і таймлайн менеджера відповідає на
         -- «прорахунок уже названо?» саме за quoted_goods.
         o.quoted_goods,
         o.quoted_service,
         -- Розміри, зняті на місці. Вільний текст, бо набір
         -- характеристик у ролети, сітки й дверей різний — див.
         -- routes/measuredSizes.js.
         o.measured_sizes,
         o.created_at,
         -- Потрібен кнопці «Написати»: вона веде в чат саме цього клієнта.
         o.customer_id,
         -- CONCAT_WS, а не «||»: у SQL NULL || щось дає NULL, і в кожної
         -- заявки від гостя (там заповнене лише ім'я) підпис зникав
         -- цілком — менеджер бачив картку без імені клієнта.
         NULLIF(TRIM(CONCAT_WS(' ', c.first_name, c.last_name)), '') AS customer_name,
         c.phone      AS customer_phone,
         c.avatar_url AS customer_avatar,
         -- Стан клієнта — щоб картка могла сказати про це вголос.
         -- Заявка від заблокованого нікуди не зникає (це облік), але
         -- дзвонити за її номером уже не варто, і знати про це треба
         -- ДО того, як менеджер набере номер.
         c.blocked_at    AS customer_blocked_at,
         c.anonymized_at AS customer_anonymized_at,
         o.employee_id,
         pay.payment_system,
         e.full_name  AS worker_name,
         mr.address,
         -- Координати потрібні картці заявки: без них карта не має що
         -- показати й лишається порожньою.
         mr.lat,
         mr.lng,
         mr.scheduled_at,
         mr.extra_notes,
         mr.status AS measurement_status,
         pay.status AS payment_status,${ORDER_ITEMS_JSON}
       FROM "order" o
       JOIN customer c                    ON c.id  = o.customer_id
       LEFT JOIN employee e               ON e.id  = o.employee_id
       LEFT JOIN measurement_request mr   ON mr.order_id = o.id
       LEFT JOIN payment pay              ON pay.order_id = o.id
       WHERE ${conditions.join(' AND ')}
       ORDER BY o.created_at DESC`,
      params
    );

    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// ─── ДЕТАЛІ ЗАМОВЛЕННЯ ───────────────────────────────────────
router.get('/orders/:id', async (req, res, next) => {
  try {
    const [orderResult, itemsResult] = await Promise.all([
      pool.query(
        `SELECT
           o.*,
           c.first_name, c.last_name, c.phone AS customer_phone, c.email,
           e.full_name  AS worker_name, e.phone AS worker_phone,
           mr.address, mr.lat, mr.lng, mr.scheduled_at AS measurement_date,
           mr.status AS measurement_status, mr.notes AS measurement_notes,
           ir.scheduled_at AS installation_date, ir.status AS installation_status,
           ir.service_cost,
           pay.payment_system, pay.status AS payment_status, pay.paid_at
         FROM "order" o
         JOIN customer c                    ON c.id = o.customer_id
         LEFT JOIN employee e               ON e.id = o.employee_id
         LEFT JOIN measurement_request mr   ON mr.order_id = o.id
         LEFT JOIN installation_request ir  ON ir.order_id = o.id
         LEFT JOIN payment pay              ON pay.order_id = o.id
         WHERE o.id = $1`,
        [req.params.id]
      ),
      pool.query(
        `SELECT oi.quantity, oi.price, p.id AS product_id, p.name, p.image_url
         FROM order_item oi
         JOIN product p ON p.id = oi.product_id
         WHERE oi.order_id = $1`,
        [req.params.id]
      ),
    ]);

    if (!orderResult.rows.length) {
      return res.status(404).json({ error: 'Замовлення не знайдено' });
    }

    res.json({ ...orderResult.rows[0], items: itemsResult.rows });
  } catch (err) {
    next(err);
  }
});

// ─── ЗМІНИТИ СТАТУС ЗАМОВЛЕННЯ ───────────────────────────────
// Тіло: { status: 'confirmed' | 'in_production' | 'ready' | 'delivered' | 'cancelled' }
router.put('/orders/:id/status', async (req, res, next) => {
  try {
    const { status } = req.body;
    const validStatuses = ['confirmed','in_production','ready','delivered','cancelled'];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: `Невірний статус. Допустимі: ${validStatuses.join(', ')}` });
    }

    const { rows } = await pool.query(
      `UPDATE "order" SET status=$1, updated_at=NOW()
       WHERE id=$2 RETURNING id, status, customer_id`,
      [status, req.params.id]
    );

    if (!rows.length) return res.status(404).json({ error: 'Замовлення не знайдено' });

    // Виробництво лягає в журнал подій нарівні з рештою кроків. Доти
    // цей обробник не писав нічого й не сповіщав нікого: замовлення
    // мовчки міняло статус, клієнт бачив зміну лише перезавантаживши
    // сторінку, а в історії замовлення виробництва не існувало взагалі.
    const EVENT_BY_STATUS = {
      in_production: EVENT.PRODUCTION_STARTED,
      ready: EVENT.PRODUCTION_DONE,
      delivered: EVENT.DELIVERED,
      cancelled: EVENT.CANCELLED,
    };
    if (EVENT_BY_STATUS[status]) {
      await logEvent(pool, {
        orderId: rows[0].id,
        kind: EVENT_BY_STATUS[status],
        actorRole: 'manager',
        actorId: req.user.id,
      });
    }

    // Виріб готовий — заводимо МОНТАЖ. Це і є момент, коли замовлення
    // отримує другий виїзд: до цього везти на адресу не було чого.
    //
    // Помилка тут НЕ повинна валити відповідь: статус уже змінено й
    // записано, і повернути 500 через незаведений монтаж означало б
    // показати менеджеру збій там, де головне спрацювало.
    if (status === 'ready') {
      try {
        const created = await ensureInstallation(pool, rows[0].id);
        // Сповіщаємо майстра так само, як при призначенні на замір:
        // сокет тому, хто в застосунку, push тому, хто його закрив.
        if (created?.employee_id) {
          const notice = installationCreated({ address: created.address });
          try {
            const io = req.app.get('io');
            if (io) io.to(`user:worker:${created.employee_id}`).emit('request:new', {
              orderId: rows[0].id,
              kind: 'installation',
            });
          } catch (err) {
            console.error('❌ Сокет майстрові про монтаж не пішов:', err.message);
          }
          sendToUser('worker', created.employee_id, notice).catch((err) =>
            console.error('❌ Push майстрові про монтаж не пішов:', err.message),
          );
        }
      } catch (err) {
        console.error('❌ Монтаж не заведено:', err.message);
      }
    }

    // Той самий набір адресатів, що й у решти дій менеджера: тост
    // тому, хто дивиться в екран, push тому, хто закрив застосунок.
    notifyCustomer(req, rows[0].customer_id, { orderId: rows[0].id, action: status });

    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── ПРИЗНАЧИТИ РОБІТНИКА ─────────────────────────────────────
// З дизайну видно: менеджер бачить картку клієнта і призначає робітника
// Тіло: { worker_id: 5 }
router.put('/orders/:id/assign', async (req, res, next) => {
  try {
    const { worker_id } = req.body;

    // Перевіряємо що такий робітник існує
    const { rows: workerRows } = await pool.query(
      `SELECT id FROM employee WHERE id=$1 AND role='measurer_installer' AND is_active=TRUE`,
      [worker_id]
    );

    if (!workerRows.length) {
      return res.status(404).json({ error: 'Робітника не знайдено' });
    }

    await pool.query(
      `UPDATE "order" SET employee_id=$1 WHERE id=$2`,
      [worker_id, req.params.id]
    );

    res.json({ message: 'Робітника призначено' });
  } catch (err) {
    next(err);
  }
});

// ─── ЗАЯВКИ НА МОНТАЖ ────────────────────────────────────────
//
//  Окремий ендпоінт, а не прапорець у /orders: заявка на монтаж — це
//  заявка, у якої є рядок у installation_request, і саме тому тут
//  ЗВИЧАЙНИЙ JOIN, а не LEFT. Це не та пастка, про яку попереджає
//  коментар до /orders: там JOIN до order_item ховав заявки без
//  позицій, тобто відсікав зайве. Тут відсікання і є змістом запиту.
//
//  Поля повторюють /orders один в один, включно з назвами: панель
//  малює обидва списки тим самим RequestCard, і будь-яке розходження
//  означало б другу картку замість спільної.
router.get('/installations', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT
         o.id,
         o.status,
         o.total_amount,
         -- Суми після заміру. Каталожна total_amount — це орієнтир до
         -- візиту, quoted_* — те, що назвала жива людина після нього.
         -- Картці потрібні обидві, і таймлайн менеджера відповідає на
         -- «прорахунок уже названо?» саме за quoted_goods.
         o.quoted_goods,
         o.quoted_service,
         -- Розміри, зняті на місці. Вільний текст, бо набір
         -- характеристик у ролети, сітки й дверей різний — див.
         -- routes/measuredSizes.js.
         o.measured_sizes,
         o.created_at,
         -- Потрібен кнопці «Написати»: вона веде в чат саме цього клієнта.
         o.customer_id,
         -- CONCAT_WS з тієї ж причини, що й у /orders: у гостя заповнене
         -- лише ім'я, а «||» з NULL з'їдає підпис цілком.
         NULLIF(TRIM(CONCAT_WS(' ', c.first_name, c.last_name)), '') AS customer_name,
         c.phone      AS customer_phone,
         c.avatar_url AS customer_avatar,
         -- Стан клієнта — щоб картка могла сказати про це вголос.
         -- Заявка від заблокованого нікуди не зникає (це облік), але
         -- дзвонити за її номером уже не варто, і знати про це треба
         -- ДО того, як менеджер набере номер.
         c.blocked_at    AS customer_blocked_at,
         c.anonymized_at AS customer_anonymized_at,
         o.employee_id,
         pay.payment_system,
         e.full_name  AS worker_name,
         ir.address,
         ir.lat,
         ir.lng,
         ir.scheduled_at,
         ir.extra_notes,
         -- Назва поля та сама, що для заміру: картка читає одне поле й
         -- не має знати, з якого списку прийшла заявка.
         ir.status AS measurement_status,
         -- Розміри картка поки не малює, але віддаємо: саме вони
         -- відрізняють монтаж від заміру, і додати рядок буде дешево.
         ir.width_mm,
         ir.height_mm,
         pay.status AS payment_status,${ORDER_ITEMS_JSON}
       FROM "order" o
       JOIN customer c                    ON c.id  = o.customer_id
       JOIN installation_request ir       ON ir.order_id = o.id
       LEFT JOIN employee e               ON e.id  = o.employee_id
       LEFT JOIN payment pay              ON pay.order_id = o.id
       ORDER BY o.created_at DESC`
    );

    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// ─── СТАТИСТИКА ДЛЯ ДІАГРАМИ ─────────────────────────────────
//
//  Доти діаграма малювала заглушку: три рівні сектори з «%» замість
//  чисел, бо джерела не існувало взагалі. Тепер кожен показник має свій
//  зріз, і кожен — це ЧАСТКИ ЦІЛОГО, а не одне число: кругова діаграма
//  вміє показувати саме частки, і мітрика без поділу лишила б її
//  суцільним кругом.
//
//  Ярлики категорій ідуть із бази (display_name), решту називає клієнт:
//  «Заміри» й «Гості» — це слова інтерфейсу, і мову знає тільки він.
//
//  Один запит на всі три зрізи: три окремі означали б три походи в базу
//  заради трьох чисел.
router.get('/stats', async (req, res, next) => {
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
      // не реєструючись, і саме це співвідношення менеджеру цікаве.
      pool.query(
        `SELECT COUNT(*) FILTER (WHERE password_hash IS NOT NULL)::int AS registered,
                COUNT(*) FILTER (WHERE password_hash IS NULL)::int     AS guests
           FROM customer`,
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
      // просто немає, і жодна таблиця її не пам'ятає (sockets/presence.js).
      // Віддаємо разом з рештою, бо панель однаково читає все одним
      // запитом, а окремий ендпоінт заради трьох чисел додав би ще один
      // похід по мережі на кожне оновлення.
      presence: presence.snapshot(),
    });
  } catch (err) {
    next(err);
  }
});

// ─── ВСІ КЛІЄНТИ ─────────────────────────────────────────────
router.get('/customers', async (req, res, next) => {
  try {
    const { search } = req.query;
    const params = [];
    let where = '';

    if (search) {
      params.push(`%${search}%`);
      where = `WHERE first_name ILIKE $1 OR last_name ILIKE $1 OR phone ILIKE $1`;
    }

    const { rows } = await pool.query(
      `SELECT
         c.id, c.first_name, c.last_name, c.phone, c.email, c.created_at,
         c.avatar_url,
         -- Стан доступу. Дві РІЗНІ речі, і плутати їх не можна:
         -- blocked_at — «більше не можна», оборотно;
         -- anonymized_at — «цієї людини в нас немає», необоротно.
         c.blocked_at,
         c.blocked_reason,
         c.anonymized_at,
         -- Гість — це рядок без пароля: заявку лишити можна й не
         -- реєструючись, і саме це співвідношення менеджеру цікаве.
         (c.password_hash IS NULL) AS is_guest,
         COUNT(o.id) AS orders_count,
         SUM(o.total_amount) AS total_spent
       FROM customer c
       LEFT JOIN "order" o ON o.customer_id = c.id
       ${where}
       GROUP BY c.id
       ORDER BY c.created_at DESC`,
      params
    );

    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// ─── СПИСОК ПОСТАЧАЛЬНИКІВ ───────────────────────────────────
// Кожен постачальник — окреме джерело прайсів. Поле code визначає, який
// саме адаптер читатиме його файл: будова таблиці в кожного своя.
// last_import — коли востаннє щось завантажували, щоб менеджер бачив,
// наскільки свіжі ціни, не відкриваючи журнал.
router.get('/suppliers', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT s.id, s.name, s.code, s.markup_percent,
              l.finished_at AS last_import_at,
              l.status      AS last_import_status,
              l.rows_created, l.rows_updated
       FROM supplier s
       LEFT JOIN LATERAL (
         SELECT finished_at, status, rows_created, rows_updated
         FROM price_import_log
         WHERE supplier_id = s.id
         ORDER BY started_at DESC
         LIMIT 1
       ) l ON TRUE
       ORDER BY s.name`
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// ─── СПИСОК РОБІТНИКІВ ───────────────────────────────────────
router.get('/workers', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT e.id, e.full_name, e.phone, e.email, e.role, e.is_active, e.avatar_url,
              -- «Зайнятий» — це не поле, а факт: чи висить на ньому
              -- незакрите замовлення. Окрема колонка розійшлася б із
              -- дійсністю в перший же день.
              EXISTS (
                SELECT 1 FROM "order" o
                 WHERE o.employee_id = e.id
                   AND o.status NOT IN ('delivered', 'cancelled')
              ) AS is_busy
         FROM employee e
        ORDER BY e.full_name`
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// ─── ПІДТВЕРДИТИ ЗАЯВКУ ──────────────────────────────────────
// Замовлення переходить у 'confirmed', а сам замір — у 'in_progress'.
// Два записи, бо це дві різні речі: замовлення живе далі за монтаж, а
// заявка на замір закривається візитом.
router.patch('/orders/:id/confirm', async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      `UPDATE "order" SET status = 'confirmed', updated_at = NOW()
        WHERE id = $1 RETURNING id, status, customer_id`,
      [req.params.id],
    );
    if (!rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Замовлення не знайдено' });
    }

    // Обидві таблиці, бо заявка буває або на замір, або на монтаж —
    // спрацює рівно один рядок. Доти тут стояв лише measurement_request,
    // і підтверджений монтаж лишався в базі зі статусом 'pending':
    // менеджер бачив «підтверджено», а таблиця — ні.
    // Статус САМОЇ заявки тут НЕ чіпаємо, і це виправлення.
    //
    // Доти підтвердження ставило заявці 'in_progress' — тобто рівно те
    // саме значення, яким майстер позначає «я виїхав». Два різні факти
    // ділили одне поле, і наслідки бачили обидві ролі: у майстра кнопка
    // «Я в дорозі» зникала ще до того, як він кудись рушив, а в
    // таймлайні клієнта етап «Майстер у дорозі» світився закритим від
    // самого підтвердження.
    //
    // «Заявку підтверджено» вже сказано статусом ЗАМОВЛЕННЯ (не 'new'),
    // і другого місця для цього факту не треба. Заявка лишається
    // 'pending', доки майстер справді не виїде.

    await client.query('COMMIT');

    notifyCustomer(req, rows[0].customer_id, { orderId: rows[0].id, action: 'confirm' });
    res.json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// ─── ДОДАТИ ТОВАР У ЗАМОВЛЕННЯ КЛІЄНТА ───────────────────────
// Тіло: { product_id, quantity }
//
// Крок вибору товару в заявці НЕОБОВʼЯЗКОВИЙ, і більшість клієнтів
// його пропускає — саме тому в картці й пишеться «менеджер додасть
// їх після розмови». Додати їх менеджеру досі не було чим: запис у
// order_item робив лише сам клієнт при створенні заявки.
//
// Ціну беремо з бази за id, як і скрізь: інакше вартість замовлення
// залежала б від того, що надіслав браузер.
router.post('/orders/:id/items', async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const productId = Number(req.body?.product_id);
    const quantity = Math.min(Math.max(Math.floor(Number(req.body?.quantity ?? 1)), 1), 99);

    if (!Number.isInteger(productId) || productId <= 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Потрібен product_id' });
    }

    const { rows: order } = await client.query(
      'SELECT id FROM "order" WHERE id = $1',
      [req.params.id],
    );
    if (!order.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Замовлення не знайдено' });
    }

    const { rows: product } = await client.query(
      'SELECT id, sale_price FROM product WHERE id = $1 AND is_active = TRUE',
      [productId],
    );
    if (!product.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Товар недоступний' });
    }

    // Той самий товар удруге НЕ дублюємо рядком, а додаємо кількість:
    // дві однакові позиції в замовленні читаються як помилка обліку.
    const { rows: existing } = await client.query(
      'SELECT id, quantity FROM order_item WHERE order_id = $1 AND product_id = $2',
      [req.params.id, productId],
    );

    if (existing.length) {
      await client.query(
        'UPDATE order_item SET quantity = LEAST($1, 99) WHERE id = $2',
        [existing[0].quantity + quantity, existing[0].id],
      );
    } else {
      await client.query(
        `INSERT INTO order_item (order_id, product_id, quantity, price)
         VALUES ($1, $2, $3, $4)`,
        [req.params.id, productId, quantity, product[0].sale_price],
      );
    }

    // Суму перераховуємо із самих позицій, а не додаванням до старої:
    // так вона не розійдеться з рядками, хоч би скільки разів її
    // правили.
    const { rows: total } = await client.query(
      `UPDATE "order" o
          SET total_amount = COALESCE((
                SELECT SUM(oi.price * oi.quantity) FROM order_item oi
                 WHERE oi.order_id = o.id
              ), 0),
              updated_at = NOW()
        WHERE o.id = $1
    RETURNING id, total_amount`,
      [req.params.id],
    );

    await client.query('COMMIT');
    res.status(201).json(total[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// ─── СУМА ПІСЛЯ ЗАМІРУ ───────────────────────────────────────
// Той самий обробник, що й у майстра: обидва вписують ПОВНУ суму й
// обидва можуть її змінити. Хто назвав останнім — видно з журналу.
router.patch('/orders/:id/quote', setQuote);

// ─── РОЗМІРИ, ЗНЯТІ НА МІСЦІ ─────────────────────────────────
// Обробник спільний із майстром (routes/measuredSizes.js): міряє
// зазвичай він, але половину замовлень уточнюють у дзвінку, і тоді
// вписує менеджер.
router.patch('/orders/:id/sizes', setSizes);

// ─── ІСТОРІЯ ЗАМОВЛЕННЯ ──────────────────────────────────────
// Менеджер веде замовлення й має бачити кожен крок майстра, не
// питаючи його окремо.
router.get('/orders/:id/events', async (req, res, next) => {
  try {
    res.json(await listEvents(pool, req.params.id));
  } catch (err) {
    next(err);
  }
});

// ─── ПРИЗНАЧИТИ ЧАС ВІЗИТУ ───────────────────────────────────
// Тіло: { scheduled_at } — ISO-рядок із дати й часу.
//
// Доти scheduled_at не заповнював НІХТО: заявка створювалася з null, і
// в картці назавжди лишалося «час узгоджується». Саме узгодження
// відбувається в дзвінку або чаті, а от записати його результат
// менеджеру не було куди.
//
// Оновлюємо обидві таблиці — заявка буває або на замір, або на монтаж,
// тож спрацює рівно один рядок.
router.patch('/orders/:id/schedule', async (req, res, next) => {
  try {
    const { scheduled_at } = req.body || {};

    const when = scheduled_at ? new Date(scheduled_at) : null;
    if (!when || Number.isNaN(when.getTime())) {
      return res.status(400).json({ error: 'Потрібні дата й час візиту' });
    }

    const { rows: order } = await pool.query(
      'SELECT id, customer_id FROM "order" WHERE id = $1',
      [req.params.id],
    );
    if (!order.length) return res.status(404).json({ error: 'Замовлення не знайдено' });

    const [measurement, installation] = await Promise.all([
      pool.query(
        // Тільки НЕЗАКРИТА заявка. Доти тут не було цієї умови, бо в
        // замовлення існувала рівно одна з двох. Тепер після заміру
        // з'являється ще й монтаж, і без фільтра призначення часу
        // переписувало б час уже виконаного візиту.
        `UPDATE measurement_request SET scheduled_at = $1
          WHERE order_id = $2 AND status <> 'completed' RETURNING id`,
        [when, req.params.id],
      ),
      pool.query(
        `UPDATE installation_request SET scheduled_at = $1
          WHERE order_id = $2 AND status <> 'completed' RETURNING id`,
        [when, req.params.id],
      ),
    ]);

    // Жодного рядка — це не «нічого страшного», а замовлення без
    // заявки: час призначено нікуди. Мовчазні 200 показали б менеджеру
    // час, якого в базі немає.
    if (!measurement.rowCount && !installation.rowCount) {
      return res.status(404).json({ error: 'У цього замовлення немає заявки' });
    }

    notifyCustomer(req, order[0].customer_id, {
      orderId: order[0].id,
      action: 'schedule',
      scheduledAt: when.toISOString(),
    });

    res.json({ scheduled_at: when.toISOString() });
  } catch (err) {
    next(err);
  }
});

// ─── ПРИЗНАЧИТИ РОБІТНИКА ────────────────────────────────────
// Тіло: { employee_id }
router.patch('/orders/:id/worker', async (req, res, next) => {
  try {
    const { employee_id } = req.body || {};
    if (!employee_id) return res.status(400).json({ error: 'Потрібен employee_id' });

    // Перевіряємо роль: менеджера на замір не відправляють, і мовчазна
    // згода тут обернулася б призначенням, якого ніхто не помітить.
    // Ім'я беремо тут же: у push воно головніше за сам факт
    // призначення — «Майстер: Іван Коваль» відповідає на питання, яке
    // клієнт задав би наступним.
    const { rows: worker } = await pool.query(
      "SELECT id, full_name FROM employee WHERE id = $1 AND role = 'measurer_installer' AND is_active = TRUE",
      [employee_id],
    );
    if (!worker.length) {
      return res.status(400).json({ error: 'Такого робітника немає або він неактивний' });
    }

    const { rows } = await pool.query(
      `UPDATE "order" SET employee_id = $1, updated_at = NOW()
        WHERE id = $2 RETURNING id, employee_id, customer_id`,
      [employee_id, req.params.id],
    );
    if (!rows.length) return res.status(404).json({ error: 'Замовлення не знайдено' });

    notifyCustomer(req, rows[0].customer_id, {
      orderId: rows[0].id,
      action: 'worker',
      workerName: worker[0].full_name,
    });

    // І САМОМУ МАЙСТРУ. Доти призначення бачив лише клієнт: майстер
    // дізнавався про нове замовлення, тільки відкривши застосунок
    // сам. Push тут — єдиний спосіб дістати того, хто в дорозі.
    sendToUser('worker', employee_id, {
      title: 'У вас нове замовлення',
      body: 'Заявку призначено на вас — подробиці в застосунку',
      url: '/worker',
      tag: 'profmax-worker-assigned',
    }).catch((err) => console.error('❌ Push майстру не пішов:', err.message));

    try {
      const io = req.app.get('io');
      if (io) io.to(`user:worker:${employee_id}`).emit('request:new', { orderId: rows[0].id });
    } catch (err) {
      console.error('❌ Сокет майстру не пішов:', err.message);
    }
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── СПОСІБ ОПЛАТИ ───────────────────────────────────────────
// Тіло: { payment_system } — обирає МЕНЕДЖЕР, клієнт бачить результат.
//
// Запис у payment, а не в "order": сума й статус оплати вже живуть там,
// і тримати спосіб окремо означало б два джерела правди про одну оплату.
router.patch('/orders/:id/payment', async (req, res, next) => {
  try {
    const { payment_system } = req.body || {};
    const allowed = ['cash', 'liqpay', 'fondy', 'wayforpay', 'bank_transfer'];
    if (!allowed.includes(payment_system)) {
      return res.status(400).json({ error: 'Невідомий спосіб оплати' });
    }

    const { rows: order } = await pool.query(
      'SELECT id, total_amount, customer_id FROM "order" WHERE id = $1',
      [req.params.id],
    );
    if (!order.length) return res.status(404).json({ error: 'Замовлення не знайдено' });

    // Один рядок оплати на замовлення: спосіб можна поміняти, доки
    // гроші не прийшли, тому UPDATE, а не ще один INSERT.
    const { rows } = await pool.query(
      `INSERT INTO payment (order_id, payment_system, status, amount)
       VALUES ($1, $2, 'pending', $3)
       ON CONFLICT (order_id) DO UPDATE
         SET payment_system = EXCLUDED.payment_system
       RETURNING id, payment_system, status, amount`,
      [req.params.id, payment_system, order[0].total_amount || 0],
    );

    notifyCustomer(req, order[0].customer_id, {
      orderId: order[0].id,
      action: 'payment',
      paymentSystem: rows[0].payment_system,
    });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── ДОДАТИ РОБІТНИКА / МЕНЕДЖЕРА ────────────────────────────
// Тіло: { full_name, login, phone, email, password, role }
//
// LOGIN ОБОВʼЯЗКОВИЙ, і доти його тут не було зовсім. Працівник
// створювався з login = NULL, а /api/auth/login шукає рядок саме за
// логіном (`login IS NOT NULL AND lower(login) = lower($1)`). Тобто
// КОЖЕН, кого додавали через панель, увійти не міг — і єдиним способом
// видати доступ лишалося правити базу руками.
router.post('/workers', async (req, res, next) => {
  try {
    const { full_name, login, phone, email, password, role } = req.body;

    if (!full_name || !phone || !password || !login) {
      return res.status(400).json({ error: 'ПІБ, логін, телефон і пароль обовʼязкові' });
    }

    const hash = await bcrypt.hash(password, 10);
    const { rows } = await pool.query(
      `INSERT INTO employee (full_name, login, phone, email, password_hash, role)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, full_name, login, phone, role`,
      [full_name, String(login).trim(), phone, email, hash, role || 'measurer_installer']
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      // Унікальних полів у таблиці три, і сказати «телефон уже
      // зареєстровано» на конфлікт логіна означало б відправити людину
      // шукати неіснуючу проблему.
      const detail = String(err.detail || '');
      const message = detail.includes('login')
        ? 'Такий логін уже зайнято'
        : detail.includes('email')
          ? 'Пошту вже зареєстровано'
          : 'Телефон вже зареєстровано';
      return res.status(409).json({ error: message });
    }
    next(err);
  }
});

// ─── РЕДАГУВАТИ РОБІТНИКА ─────────────────────────────────────
// Тіло: { full_name, phone, email, is_active, login?, password? }
//
// Логін і пароль НЕОБОВʼЯЗКОВІ й міняються лише тоді, коли їх надіслали:
// інакше редагування імені щоразу скидало б пароль. Доти змінити їх не
// було як узагалі — навіть забутий пароль лікувався правкою бази.
router.put('/workers/:id', async (req, res, next) => {
  try {
    const { full_name, phone, email, is_active, login, password } = req.body;

    // Порожній рядок означає «не міняти», а не «стерти логін»: людина
    // просто не заповнила поле у формі.
    const nextLogin = String(login ?? '').trim() || null;
    const rawPassword = String(password ?? '').trim();
    const nextHash = rawPassword ? await bcrypt.hash(rawPassword, 10) : null;

    const { rows } = await pool.query(
      `UPDATE employee
          SET full_name = $1,
              phone     = $2,
              email     = $3,
              is_active = $4,
              login         = COALESCE($6, login),
              password_hash = COALESCE($7, password_hash)
        WHERE id = $5
    RETURNING id, full_name, login, phone, role, is_active`,
      [full_name, phone, email, is_active ?? true, req.params.id, nextLogin, nextHash]
    );
    if (!rows.length) return res.status(404).json({ error: 'Не знайдено' });
    res.json(rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Такий логін уже зайнято' });
    }
    next(err);
  }
});

// ─── ЗАБЛОКУВАТИ / РОЗБЛОКУВАТИ КЛІЄНТА ──────────────────────
//
// Тіло: { blocked: boolean, reason?: string }
//
// Блокування закриває ДОСТУП, а не стирає людину: замовлення лишаються
// в панелі як були. Це облік, а не привілей клієнта — виручка й
// історія від блокування не міняються.
//
// Перевірок про всяк випадок тут дві, і обидві потрібні: сам прапорець
// у базі нічого не забороняє, забороняють його читачі —
// routes/customerAccess.js і хендшейк сокета.
router.patch('/customers/:id/block', async (req, res, next) => {
  try {
    const blocked = req.body?.blocked !== false;
    // Причина — текст для живої людини, тому лише обрізаємо довжину.
    const reason = String(req.body?.reason ?? '').trim().slice(0, 500) || null;

    const { rows } = await pool.query(
      `UPDATE customer
          SET blocked_at     = CASE WHEN $2 THEN COALESCE(blocked_at, NOW()) ELSE NULL END,
              blocked_reason = CASE WHEN $2 THEN $3 ELSE NULL END
        WHERE id = $1
    RETURNING id, blocked_at, blocked_reason`,
      [req.params.id, blocked, reason],
    );

    if (!rows.length) return res.status(404).json({ error: 'Клієнта не знайдено' });

    // COALESCE вище навмисно: повторне блокування не переписує дату
    // першого. «Коли саме закрили доступ» — питання, на яке має бути
    // одна відповідь, а не остання з натиснутих кнопок.
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── ЗНЕОСОБИТИ КЛІЄНТА ──────────────────────────────────────
//
// Це і є «видалити» — інакше не можна, і не через обережність.
// Зовнішні ключі на customer у order, measurement_request,
// installation_request і review стоять на RESTRICT: база ФІЗИЧНО не
// дасть видалити людину, за якою є хоч одне замовлення. Каскадом же
// зносити замовлення не можна — це виручка й податковий облік.
//
// Тому персональні дані стираємо, а рядок лишаємо: замовлення
// зберігають суми й дати, але більше не ведуть до живої людини.
// Позначка anonymized_at потрібна саме для того, щоб «Клієнт #34» без
// телефону читався як свідомо стертий, а не як зіпсований рядок.
//
// Разом із даними закривається й доступ: людини для нас більше немає,
// і лишити їй вхід означало б, що вона зайде й створить себе наново.
router.delete('/customers/:id', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `UPDATE customer
          SET first_name    = 'Видалений клієнт',
              last_name     = NULL,
              -- НЕ NULL: колонка оголошена NOT NULL, і спроба стерти
              -- телефон нулем валила весь запит — менеджер бачив голу
              -- помилку сервера замість видалення.
              --
              -- І не порожній рядок: телефон унікальний, тож другий
              -- стертий клієнт зіткнувся б із першим. Мітка з id
              -- унікальна за побудовою, а цифр у ній менше девʼяти —
              -- отже, пошук «за останніми девʼятьма» її не знайде
              -- ніколи, і на живого клієнта вона не наведе.
              phone         = 'deleted-' || id,
              email         = NULL,
              address       = NULL,
              avatar_url    = NULL,
              password_hash = NULL,
              anonymized_at = COALESCE(anonymized_at, NOW()),
              blocked_at    = COALESCE(blocked_at, NOW()),
              blocked_reason = COALESCE(blocked_reason, 'Дані видалено на запит')
        WHERE id = $1
    RETURNING id, anonymized_at`,
      [req.params.id],
    );

    if (!rows.length) return res.status(404).json({ error: 'Клієнта не знайдено' });

    // Листування йде разом із даними: воно теж персональне, і лишати
    // його після стирання профілю не має сенсу. Замовлення —
    // навпаки: вони облік, і їх ми не чіпаємо.
    await pool.query('DELETE FROM chat_threads WHERE customer_id = $1', [rows[0].id]);

    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── ВИДАЛИТИ СПІВРОБІТНИКА ───────────────────────────────────
//
// Видалення тут СПРАВЖНЄ, і саме тому воно обставлене умовами.
//
// Зовнішні ключі на employee налаштовані на SET NULL (замовлення,
// заміри, монтажі, відгуки) і на CASCADE (внутрішні розмови). Тобто
// звичайний DELETE не впаде — він тихо зробить гірше: живі замовлення
// лишаться без майстра, минулі втратять автора, а листування з ним
// зникне разом із ним. Дізнатися про це можна було б лише постфактум.
//
// Тому:
//   • свій власний запис не видаляємо взагалі — менеджер вимкнув би
//     сам себе з панелі, і повернути доступ було б нікому;
//   • за ким числиться бодай один виїзд, замовлення чи відгук — не
//     видаляємо, а пропонуємо ВИМКНУТИ (is_active = false). Вимкнений
//     не отримує нових виїздів і не може увійти, але історія лишається
//     з іменем;
//   • зовсім новий запис, за яким нічого немає, видаляємо назовсім:
//     помилку в імені при створенні не варто лікувати вимкненням.
router.delete('/workers/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Невірний ідентифікатор' });

    if (id === req.user.id) {
      return res.status(400).json({ error: 'Не можна видалити власний акаунт' });
    }

    // Один запит на всі сліди: три походи в базу заради трьох чисел не
    // додали б нічого, а відповідь тут все одно одна на всіх.
    const { rows: traces } = await pool.query(
      `SELECT
         (SELECT COUNT(*)::int FROM "order"                WHERE employee_id = $1) AS orders,
         (SELECT COUNT(*)::int FROM measurement_request    WHERE employee_id = $1) AS measurements,
         (SELECT COUNT(*)::int FROM installation_request   WHERE employee_id = $1) AS installations,
         (SELECT COUNT(*)::int FROM review                 WHERE employee_id = $1) AS reviews`,
      [id],
    );

    const trace = traces[0];
    const total = trace.orders + trace.measurements + trace.installations + trace.reviews;

    if (total > 0) {
      return res.status(409).json({
        error:
          'За цим співробітником уже числиться робота. Видалення стерло б її автора — вимкніть доступ замість цього.',
        // Числа потрібні самій панелі: вона показує їх у поясненні,
        // щоб відмова не виглядала як примха.
        trace,
      });
    }

    const { rowCount } = await pool.query('DELETE FROM employee WHERE id = $1', [id]);
    if (!rowCount) return res.status(404).json({ error: 'Не знайдено' });

    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
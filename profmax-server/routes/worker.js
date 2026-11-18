// ============================================================
//  routes/worker.js — ендпоінти ТІЛЬКИ для майстра
//
//  GET   /api/worker/orders             — заявки, призначені йому
//  GET   /api/worker/orders/:id/events  — історія замовлення
//  POST  /api/worker/orders/:id/event   — «в дорозі», «заміри зняті»
//  PATCH /api/worker/orders/:id/quote   — сума після заміру
//
//  Майстер рухає замовлення далі, і кожна його дія — подія в часі. Тому
//  тут не «зміна статусу», а запис у журнал order_event: статус
//  відповідає на питання «де замовлення зараз», журнал — «як воно туди
//  дійшло». Перше потрібне картці, друге таймлайну й сповіщенням.
// ============================================================

const router = require('express').Router();
const pool   = require('../db');
const auth   = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { EVENT, logEvent, listEvents } = require('./orderEvents');
const { setQuote } = require('./quote');
const { setSizes } = require('./measuredSizes');
const { companyStats } = require('./companyStats');
const { emitRequestUpdated } = require('../sockets/chat');
const { sendToUser, sendToManagers } = require('../push');
const { workerMoved } = require('../pushPayloads');

// Всі ендпоінти в цьому файлі потребують ролі 'worker'
router.use(auth, requireRole('worker'));

/** Які події майстер має право записувати сам. */
const ALLOWED = new Set([
  EVENT.MEASURE_ON_WAY,
  EVENT.MEASURE_DONE,
  EVENT.INSTALL_ON_WAY,
  EVENT.INSTALL_DONE,
]);

// ─── МОЇ ЗАЯВКИ ──────────────────────────────────────────────
//
// Поля один в один із панеллю менеджера: обидві сторони малює той самий
// RequestCard, і розходження в назвах означало б другу картку замість
// спільної.
router.get('/orders', async (req, res, next) => {
  try {
    // ДВА РЯДКИ НА ЗАМОВЛЕННЯ, а не один.
    //
    // Доти тут стояв COALESCE(mr.*, ir.*) — і це працювало рівно доти,
    // доки в замовлення існувала ОДНА заявка з двох. Тепер після
    // виробництва з'являється монтаж поруч із уже виконаним заміром,
    // і той самий COALESCE віддавав би статус ЗАМІРУ під позначкою
    // монтажу: майстер бачив би новий виїзд одразу «виконаним» і
    // ніколи б на нього не поїхав.
    //
    // UNION ALL: кожен виїзд — власний рядок із власним часом,
    // статусом і власним id заявки. Замовлення в них спільне, і саме
    // його id іде в дії — сервер розрізняє замір і монтаж за kind.
    const { rows } = await pool.query(
      `WITH base AS (
         SELECT o.id, o.status, o.total_amount, o.totals_by_currency, o.pricing_requires_conversion, o.quoted_goods, o.quoted_service,
                -- Розміри, зняті на місці: те саме поле, що бачить
                -- менеджер (routes/measuredSizes.js).
                o.measured_sizes,
                o.created_at, o.customer_id, o.employee_id,
                NULLIF(TRIM(CONCAT_WS(' ', c.first_name, c.last_name)), '') AS customer_name,
                c.phone AS customer_phone, c.avatar_url AS customer_avatar,
                e.full_name AS worker_name,
                pay.payment_system, pay.status AS payment_status
           FROM "order" o
           JOIN customer c      ON c.id = o.customer_id
           LEFT JOIN employee e ON e.id = o.employee_id
           LEFT JOIN payment pay ON pay.order_id = o.id
          WHERE o.employee_id = $1
            -- Скасовані в роботі не потрібні: майстер дивиться сюди,
            -- щоб зрозуміти, куди їхати сьогодні.
            AND o.status <> 'cancelled'
       )
       SELECT b.*, mr.id AS visit_id, mr.address, mr.lat, mr.lng,
              mr.scheduled_at, mr.status AS measurement_status,
              mr.extra_notes,
              NULL::int AS width_mm, NULL::int AS height_mm,
              FALSE AS is_installation
         FROM base b
         JOIN measurement_request mr ON mr.order_id = b.id
       UNION ALL
       SELECT b.*, ir.id AS visit_id, ir.address, ir.lat, ir.lng,
              ir.scheduled_at, ir.status AS measurement_status,
              ir.extra_notes,
              ir.width_mm, ir.height_mm,
              TRUE AS is_installation
         FROM base b
         JOIN installation_request ir ON ir.order_id = b.id
       ORDER BY scheduled_at NULLS LAST, created_at DESC`,
      [req.user.id],
    );

    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// ─── ІСТОРІЯ ЗАМОВЛЕННЯ ──────────────────────────────────────
router.get('/orders/:id/events', async (req, res, next) => {
  try {
    // Тільки свої: майстер не має бачити чужі виїзди.
    const { rows: own } = await pool.query(
      'SELECT id FROM "order" WHERE id = $1 AND employee_id = $2',
      [req.params.id, req.user.id],
    );
    if (!own.length) return res.status(404).json({ error: 'Замовлення не знайдено' });

    res.json(await listEvents(pool, req.params.id));
  } catch (err) {
    next(err);
  }
});

// ─── ПОДІЯ ВІД МАЙСТРА ───────────────────────────────────────
// Тіло: { kind }
router.post('/orders/:id/event', async (req, res, next) => {
  try {
    const kind = String(req.body?.kind || '');
    if (!ALLOWED.has(kind)) {
      return res.status(400).json({ error: 'Невідома дія' });
    }

    const { rows: order } = await pool.query(
      'SELECT id, customer_id FROM "order" WHERE id = $1 AND employee_id = $2',
      [req.params.id, req.user.id],
    );
    if (!order.length) return res.status(404).json({ error: 'Замовлення не знайдено' });

    const event = await logEvent(pool, {
      orderId: order[0].id,
      kind,
      actorRole: 'worker',
      actorId: req.user.id,
    });

    // «В дорозі» теж лягає в статус заявки, а не тільки в журнал.
    //
    // Доти цей крок жив ЛИШЕ подією в order_event, тобто його не бачив
    // ніхто, крім самого журналу: ні таймлайн клієнта, ні картка
    // менеджера в поля журналу не заглядають. Через це статус
    // 'in_progress' був недосяжним — він описаний у кольорах бейджа й
    // у словниках обох мов, але не існувало коду, який його ставить.
    //
    // Не чіпаємо вже закриту заявку: подія могла прилетіти повторно
    // (майстер натиснув двічі), і відкочувати 'completed' назад у
    // 'in_progress' було б брехнею.
    if (kind === EVENT.MEASURE_ON_WAY) {
      await pool.query(
        `UPDATE measurement_request
            SET status = 'in_progress'
          WHERE order_id = $1 AND status <> 'completed'`,
        [order[0].id],
      );
    }
    if (kind === EVENT.INSTALL_ON_WAY) {
      await pool.query(
        `UPDATE installation_request
            SET status = 'in_progress'
          WHERE order_id = $1 AND status <> 'completed'`,
        [order[0].id],
      );
    }

    // Візит закрито — закривається й сама заявка. Статус ЗАЯВКИ, а не
    // замовлення: замовлення живе далі за візит.
    if (kind === EVENT.MEASURE_DONE) {
      await pool.query(
        `UPDATE measurement_request SET status = 'completed' WHERE order_id = $1`,
        [order[0].id],
      );
    }
    if (kind === EVENT.INSTALL_DONE) {
      await pool.query(
        `UPDATE installation_request
            SET status = 'completed', completed_at = NOW()
          WHERE order_id = $1`,
        [order[0].id],
      );

      // Завершений монтаж САМ закриває замовлення.
      //
      // Доти його закривав менеджер окремою кнопкою «Видано» — тобто
      // рукою підтверджував те, що вже сталося й було записано. Зайвий
      // крок, який до того ж легко забути: виріб у клієнта, майстер
      // поїхав, а в системі замовлення висить незакритим.
      //
      // Кнопка менеджера лишається для САМОВИВОЗУ — там монтажу немає
      // взагалі, і закрити замовлення нема чому.
      const { rows: closed } = await pool.query(
        `UPDATE \"order\" SET status = 'delivered', updated_at = NOW()
          WHERE id = $1 AND status <> 'delivered'
      RETURNING id, customer_id`,
        [order[0].id],
      );

      if (closed.length) {
        await logEvent(pool, {
          orderId: order[0].id,
          kind: EVENT.DELIVERED,
          actorRole: 'worker',
          actorId: req.user.id,
        });
      }
    }

    // Бачать ОБИДВА: клієнт — бо чекає майстра, менеджер — бо веде
    // замовлення й має знати про кожен крок, не питаючи майстра.
    const payload = { orderId: order[0].id, action: 'worker-event', kind };
    const io = req.app.get('io');
    try {
      emitRequestUpdated(io, order[0].customer_id, payload);
      if (io) io.to('role:manager').emit('request:new', { kind, orderId: order[0].id });
    } catch (err) {
      console.error('❌ Сповіщення про дію майстра не пішло:', err.message);
    }

    const push = workerMoved(kind);
    sendToUser('customer', order[0].customer_id, push).catch((err) =>
      console.error('❌ Push клієнту не пішов:', err.message),
    );
    sendToManagers(push).catch((err) =>
      console.error('❌ Push менеджерам не пішов:', err.message),
    );

    res.status(201).json(event ?? { kind });
  } catch (err) {
    next(err);
  }
});

// ─── СУМА ПІСЛЯ ЗАМІРУ ───────────────────────────────────────
// Той самий обробник, що й у менеджера: обидва вписують повну суму й
// обидва можуть її змінити.
router.patch('/orders/:id/quote', setQuote);

// ─── РОЗМІРИ, ЗНЯТІ НА МІСЦІ ─────────────────────────────────
// Те саме поле, що в менеджера: розміри в замовлення одні, і два
// різні набори на одне вікно означали б, що правильний з них знає
// тільки той, хто його вписав.
router.patch('/orders/:id/sizes', setSizes);

// ─── СТАТИСТИКА ─────────────────────────────────────────────
// Та сама, що бачить менеджер, і той самий обробник. Майстер працює з
// тими самими замовленнями, а «скільки нас зараз онлайн» і «замірів
// проти монтажів» — питання про спільну роботу, не про чужу кухню.
router.get('/stats', companyStats);

module.exports = router;

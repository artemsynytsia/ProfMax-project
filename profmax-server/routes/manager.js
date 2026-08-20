// ============================================================
//  routes/manager.js — ендпоінти ТІЛЬКИ для менеджера
//
//  Кожен ендпоінт захищений подвійно:
//    auth        — перевіряє що токен валідний
//    requireRole — перевіряє що роль = 'manager'
//
//  GET  /api/manager/orders              — всі замовлення
//  GET  /api/manager/orders/:id          — деталі замовлення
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

// Всі ендпоінти в цьому файлі потребують ролі 'manager'
router.use(auth, requireRole('manager'));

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
         o.created_at,
         -- CONCAT_WS, а не «||»: у SQL NULL || щось дає NULL, і в кожної
         -- заявки від гостя (там заповнене лише ім'я) підпис зникав
         -- цілком — менеджер бачив картку без імені клієнта.
         NULLIF(TRIM(CONCAT_WS(' ', c.first_name, c.last_name)), '') AS customer_name,
         c.phone      AS customer_phone,
         e.full_name  AS worker_name,
         mr.address,
         mr.scheduled_at,
         mr.status AS measurement_status,
         pay.status AS payment_status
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
       WHERE id=$2 RETURNING id, status`,
      [status, req.params.id]
    );

    if (!rows.length) return res.status(404).json({ error: 'Замовлення не знайдено' });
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
      `SELECT id, full_name, phone, email, role, is_active
       FROM employee ORDER BY full_name`
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// ─── ДОДАТИ РОБІТНИКА / МЕНЕДЖЕРА ────────────────────────────
// Тіло: { full_name, phone, email, password, role: 'measurer_installer'|'manager' }
router.post('/workers', async (req, res, next) => {
  try {
    const { full_name, phone, email, password, role } = req.body;

    if (!full_name || !phone || !password) {
      return res.status(400).json({ error: 'ПІБ, телефон і пароль обов\'язкові' });
    }

    const hash = await bcrypt.hash(password, 10);
    const { rows } = await pool.query(
      `INSERT INTO employee (full_name, phone, email, password_hash, role)
       VALUES ($1,$2,$3,$4,$5)
       RETURNING id, full_name, phone, role`,
      [full_name, phone, email, hash, role || 'measurer_installer']
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Телефон вже зареєстровано' });
    }
    next(err);
  }
});

// ─── РЕДАГУВАТИ РОБІТНИКА ─────────────────────────────────────
router.put('/workers/:id', async (req, res, next) => {
  try {
    const { full_name, phone, email, is_active } = req.body;
    const { rows } = await pool.query(
      `UPDATE employee
       SET full_name=$1, phone=$2, email=$3, is_active=$4
       WHERE id=$5
       RETURNING id, full_name, phone, role, is_active`,
      [full_name, phone, email, is_active ?? true, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Не знайдено' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
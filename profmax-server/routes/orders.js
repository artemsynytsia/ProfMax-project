// ============================================================
//  routes/orders.js — замовлення, заміри, монтаж, оплата
// ============================================================

const router = require('express').Router();
const jwt    = require('jsonwebtoken');
const pool   = require('../db');
const auth   = require('../middleware/auth');

// Допоміжна функція для встановлення куки гостю (копіюємо з auth.js)
const setTokenCookie = (res, payload) => {
  const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '7d' });
  res.cookie('token', token, {
    httpOnly: true,
    secure:   process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge:   7 * 24 * 60 * 60 * 1000,
  });
  return token;
};

// ─── МОЇ ЗАМОВЛЕННЯ (Потрібна авторизація) ───────────────────
router.get('/', auth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT
         o.id,
         o.status,
         o.total_amount,
         o.notes,
         o.created_at,
         json_agg(json_build_object(
           'product_id', oi.product_id,
           'name',       p.name,
           'quantity',   oi.quantity,
           'price',      oi.price,
           'image_url',  p.image_url
         )) AS items
       FROM "order" o
       JOIN order_item oi ON oi.order_id = o.id
       JOIN product p     ON p.id = oi.product_id
       WHERE o.customer_id = $1
       GROUP BY o.id
       ORDER BY o.created_at DESC`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// ─── СТВОРИТИ ЗАМОВЛЕННЯ З КОШИКА (Потрібна авторизація) ─────
router.post('/', auth, async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { items, notes } = req.body;
    if (!items?.length) {
      return res.status(400).json({ error: 'Кошик порожній' });
    }

    const ids = items.map(i => i.product_id);
    const { rows: products } = await client.query(
      'SELECT id, sale_price, name FROM product WHERE id = ANY($1) AND is_active = TRUE',
      [ids]
    );

    if (products.length !== ids.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Деякі товари недоступні' });
    }

    const priceMap = Object.fromEntries(products.map(p => [p.id, p.sale_price]));
    const total    = items.reduce((sum, i) => sum + priceMap[i.product_id] * i.quantity, 0);

    const { rows: orderRows } = await client.query(
      `INSERT INTO "order" (customer_id, status, total_amount, notes)
       VALUES ($1, 'new', $2, $3)
       RETURNING id`,
      [req.user.id, total, notes]
    );
    const orderId = orderRows[0].id;

    for (const item of items) {
      await client.query(
        `INSERT INTO order_item (order_id, product_id, quantity, price)
         VALUES ($1, $2, $3, $4)`,
        [orderId, item.product_id, item.quantity, priceMap[item.product_id]]
      );
    }

    await client.query('COMMIT');
    res.status(201).json({ order_id: orderId, total });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// ─── ДЕТАЛІ ЗАМОВЛЕННЯ / ЗАЯВКИ (Потрібна авторизація) ───────
router.get('/:id', auth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT
         o.*,
         e.full_name  AS manager_name,
         e.phone      AS manager_phone,
         mr.id        AS measurement_id,
         mr.address,
         mr.lat,
         mr.lng,
         mr.scheduled_at AS measurement_date,
         mr.status    AS measurement_status,
         ir.id        AS installation_id,
         ir.scheduled_at AS installation_date,
         ir.status    AS installation_status,
         ir.service_cost,
         pay.status   AS payment_status,
         pay.payment_system,
         pay.amount   AS paid_amount,
         pay.paid_at
       FROM "order" o
       LEFT JOIN employee e              ON e.id = o.employee_id
       LEFT JOIN measurement_request mr  ON mr.order_id = o.id
       LEFT JOIN installation_request ir ON ir.order_id = o.id
       LEFT JOIN payment pay             ON pay.order_id = o.id
       WHERE o.id = $1 AND (o.customer_id = $2 OR $3 IN ('manager','worker'))`,
      [req.params.id, req.user.id, req.user.role]
    );

    if (!rows.length) return res.status(404).json({ error: 'Замовлення не знайдено' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── ЗАЯВКА НА ЗАМІР (УНІВЕРСАЛЬНА: ДЛЯ ГОСТЕЙ ТА КЛІЄНТІВ) ───
// Тіло: { first_name, phone, address, scheduled_at, notes }
// Мідлвар `auth` ТУТ НЕ СТАВИМО, перевіряємо токен вручну всередині!
router.post('/measurement', async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { first_name, phone, address, scheduled_at, notes } = req.body;
    if (!address) return res.status(400).json({ error: 'Адреса обов\'язкова' });

    let customerId = null;
    let customerName = first_name || 'Гість';
    let isNewGuest = false;

    // 1. ПЕРЕВІРКА АВТОРИЗАЦІЇ
    // Перевіряємо, чи є кука з токеном у запиті
    const token = req.cookies?.token;
    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        customerId = decoded.id;
        customerName = decoded.first_name;
      } catch (e) {
        // Якщо токен зламаний або протух — ігноруємо його і працюємо як з гостем
      }
    }

    // 2. ЯКЩО НЕ АВТОРИЗОВАНИЙ — ОФОРМЛЮЄМО ЯК ГОСТЯ
    if (!customerId) {
      if (!phone) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Для оформлення заявки потрібен номер телефону' });
      }

      // Перевіряємо, чи є вже такий покупець у базі
      const { rows: existingCustomer } = await client.query(
        'SELECT id, first_name FROM customer WHERE phone = $1', [phone]
      );

      if (existingCustomer.length > 0) {
        customerId = existingCustomer[0].id;
        customerName = existingCustomer[0].first_name;
      } else {
        // Створюємо нового гостя БЕЗ пароля (password_hash = NULL)
        const { rows: newCustomer } = await client.query(
          `INSERT INTO customer (first_name, phone, address) 
           VALUES ($1, $2, $3) 
           RETURNING id, first_name`,
          [first_name || 'Гість', phone, address]
        );
        customerId = newCustomer[0].id;
        customerName = newCustomer[0].first_name;
        isNewGuest = true;
      }
    }

    // 3. ГЕОКОДУВАННЯ (Твій код без змін)
    let lat = null, lng = null;
    if (process.env.GOOGLE_MAPS_API_KEY) {
      try {
        const axios = require('axios');
        const { data } = await axios.get(
          'https://maps.googleapis.com/maps/api/geocode/json',
          { params: { address: `${address}, Чернівці, Україна`, key: process.env.GOOGLE_MAPS_API_KEY, language: 'uk' } }
        );
        if (data.status === 'OK') {
          lat = data.results[0].geometry.location.lat;
          lng = data.results[0].geometry.location.lng;
        }
      } catch (e) {
        console.warn('Геокодування не вдалося:', e.message);
      }
    }

    // 4. СТВОРЕННЯ ЗАПИСУ В ТАБЛИЦІ "order" 
    // Щоб працював чат, замір обов'язково повинен мати свій order_id зі статусом на кшталт 'pending' або 'new'
    const { rows: orderRows } = await client.query(
      `INSERT INTO "order" (customer_id, status, total_amount, notes)
       VALUES ($1, 'pending', 0, $2)
       RETURNING id`,
      [customerId, notes || 'Заявка на замір']
    );
    const orderId = orderRows[0].id;

    // 5. СТВОРЕННЯ ЗАЯВКИ НА ЗАМІР
    const { rows: measurementRows } = await client.query(
      `INSERT INTO measurement_request
          (customer_id, order_id, address, scheduled_at, notes, lat, lng)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, status, address, lat, lng`,
      [customerId, orderId, address, scheduled_at || null, notes, lat, lng]
    );

    await client.query('COMMIT');

    // 6. МАГІЯ: ВИДАЄМО КУКУ ГОСТЮ, ЩОБ ВІН ОДРАЗУ ЗМІГ ЧАТИТИСЯ
    // Видаємо токен, навіть якщо це старий гість або новий (якщо у нього не було активного токена)
    if (!token) {
      setTokenCookie(res, { id: customerId, role: 'customer', first_name: customerName });
    }

    res.status(201).json({
      message: 'Заявку на замір успішно створено',
      order_id: orderId,
      measurement: measurementRows[0],
      suggest_registration: !token // прапорець для фронтенду: якщо true — показуємо форму "Зберегти акаунт"
    });

  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// ─── ОПЛАТА (Потрібна авторизація) ───────────────────────────
router.post('/:id/payment', auth, async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { payment_system } = req.body;
    const orderId = req.params.id;

    const { rows: orderRows } = await client.query(
      'SELECT * FROM "order" WHERE id = $1', [orderId]
    );
    if (!orderRows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Замовлення не знайдено' });
    }

    const order = orderRows[0];

    await client.query(
      `INSERT INTO payment (order_id, payment_system, status, amount, paid_at)
       VALUES ($1, $2, 'paid', $3, NOW())
       ON CONFLICT (order_id) DO UPDATE
         SET status='paid', paid_at=NOW(), payment_system=$2`,
      [orderId, payment_system, order.total_amount]
    );

    await client.query(
      `UPDATE "order" SET status='confirmed' WHERE id=$1`, [orderId]
    );

    await client.query('COMMIT');

    if (payment_system === 'cash') {
      res.json({ success: true, message: 'Готівку прийнято' });
    } else {
      res.json({ success: true, redirect_url: `/payment/${payment_system}/${orderId}` });
    }
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

module.exports = router;
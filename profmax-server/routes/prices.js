// ============================================================
//  routes/prices.js — парсинг товарів з XLSX та розрахунок ціни
// ============================================================
const router = require('express').Router();
const pool   = require('../db');
const auth   = require('../middleware/auth');

// ─── РОЗРАХУНОК ЦІНИ ПІСЛЯ ЗАМІРУ (Для Менеджера/Робітника) ────
// Тіло: { service_cost, markup_percentage }
router.put('/:orderId/calculate', auth, async (req, res, next) => {
  const client = await pool.connect();
  try {
    if (req.user.role === 'customer') {
      return res.status(403).json({ error: 'Доступ заборонено' });
    }

    await client.query('BEGIN');
    const { orderId } = req.params;
    const { service_cost, markup_percentage } = req.body; // service_cost - ціна монтажу від робітника

    
    const { rows: orderRows } = await client.query(
      'SELECT total_amount FROM "order" WHERE id = $1', [orderId]
    );
    if (!orderRows.length) return res.status(404).json({ error: 'Замовлення не знайдено' });

    const baseAmount = parseFloat(orderRows[0].total_amount);
    const markup = markup_percentage ? (1 + parseFloat(markup_percentage) / 100) : 1;
    
    // Формула: (Товари * Націнка) + Монтаж
    const finalAmount = (baseAmount * markup) + parseFloat(service_cost || 0);

    // 2. Оновлюємо фінальну суму замовлення та переводимо в статус 'calculated' (прораховано)
    await client.query(
      `UPDATE "order" 
       SET total_amount = $1, status = 'calculated' 
       WHERE id = $2`,
      [finalAmount, orderId]
    );

    // 3. Записуємо вартість монтажу в таблицю монтажу
    await client.query(
      `UPDATE installation_request 
       SET service_cost = $1 
       WHERE order_id = $2`,
      [service_cost, orderId]
    );

    await client.query('COMMIT');
    res.json({ message: 'Ціну успішно прораховано', finalAmount });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// ─── ЗАВАНТАЖЕННЯ ТОВАРІВ З XLSX (Менеджер) ───────────────────
// Фронтенд може парсити XLSX в JSON за допомогою бібліотеки 'xlsx' (SheetJS) 
// і надсилати на бекенд готовий масив об'єктів: [{ name, price, attributes: { ... } }]
router.post('/import-xlsx', auth, async (req, res, next) => {
  try {
    if (req.user.role !== 'manager') {
      return res.status(403).json({ error: 'Тільки менеджер може завантажувати прайси' });
    }

    const { products } = req.body; // Масив товарів з динамічними параметрами
    
    for (const prod of products) {
      // attributes — об'єкт з будь-якою купою специфічних параметрів постачальника
      await pool.query(
        `INSERT INTO product (name, sale_price, attributes, is_active)
         VALUES ($1, $2, $3, TRUE)
         ON CONFLICT (name) DO UPDATE 
         SET sale_price = $2, attributes = $3`,
        [prod.name, prod.price, JSON.stringify(prod.attributes || {})]
      );
    }

    res.json({ success: true, message: `Успішно імпортовано/оновлено ${products.length} товарів.` });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
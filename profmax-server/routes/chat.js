// ============================================================
//   routes/chat.js — чат між покупцем (включаючи гостей) та робітником/менеджером
// ============================================================

const router = require('express').Router();
const pool   = require('../db');
const auth   = require('../middleware/auth');

// ─── ПЕРЕВІРКА ДОСТУПУ ───────────────────────────────────────
// Тепер пускає і повноцінних клієнтів, і гостей із тимчасовим JWT,
// якщо у них є будь-яка активна заявка чи замовлення (наприклад, замір).
router.get('/access', auth, async (req, res, next) => {
  try {
    if (req.user.role !== 'customer') {
      // Менеджер і робітник мають доступ до чатів завжди
      return res.json({ hasAccess: true, role: req.user.role });
    }


    const { rows } = await pool.query(
      `SELECT id, status FROM "order"
       WHERE customer_id = $1
         AND status NOT IN ('delivered', 'cancelled')
       LIMIT 1`,
      [req.user.id]
    );

    res.json({
      hasAccess:     rows.length > 0,
      activeOrderId: rows[0]?.id || null,
      currentStatus: rows[0]?.status || null,
      reason: rows.length === 0 ? 'У вас немає активних заявок або замовлень для чату' : null,
    });
  } catch (err) {
    next(err);
  }
});

// ─── ОТРИМАТИ ПОВІДОМЛЕННЯ ────────────────────────────────────
router.get('/:orderId/messages', auth, async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const afterId     = req.query.after || 0;

    // Перевіряємо, чи взагалі існує це замовлення/заявка
    const { rows: orderRows } = await pool.query(
      `SELECT customer_id FROM "order" WHERE id = $1`, [orderId]
    );

    if (!orderRows.length) {
      return res.status(404).json({ error: 'Заявку або замовлення не знайдено' });
    }

    // Покупець (або гість) може читати ТІЛЬКИ свій чат
    if (req.user.role === 'customer' && orderRows[0].customer_id !== req.user.id) {
      return res.status(403).json({ error: 'Доступ заборонено' });
    }

    // Завантажуємо повідомлення
    const { rows } = await pool.query(
      `SELECT
         id,
         sender_role,
         sender_id,
         message,
         created_at
       FROM chat_message
       WHERE order_id = $1 AND id > $2
       ORDER BY created_at ASC`,
      [orderId, afterId]
    );

    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// ─── НАДІСЛАТИ ПОВІДОМЛЕННЯ ───────────────────────────────────
router.post('/:orderId/messages', auth, async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const { message } = req.body;

    if (!message?.trim()) {
      return res.status(400).json({ error: 'Повідомлення не може бути порожнім' });
    }

    const { rows: orderRows } = await pool.query(
      `SELECT customer_id FROM "order" WHERE id = $1`, [orderId]
    );

    if (!orderRows.length) {
      return res.status(404).json({ error: 'Заявку або замовлення не знайдено' });
    }

    // Перевірка прав для покупця/гостя
    if (req.user.role === 'customer' && orderRows[0].customer_id !== req.user.id) {
      return res.status(403).json({ error: 'Доступ заборонено' });
    }

    // Приводимо ролі до тих, що записані в базі даних
    const senderRole = req.user.role === 'customer' ? 'customer'
      : req.user.role === 'manager' ? 'manager'
      : 'worker'; // Якщо у базі роль робітника збережена як 'worker'

    const { rows } = await pool.query(
      `INSERT INTO chat_message (order_id, sender_id, sender_role, message)
       VALUES ($1, $2, $3, $4)
       RETURNING id, sender_role, sender_id, message, created_at`,
      [orderId, req.user.id, senderRole, message.trim()]
    );
    
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
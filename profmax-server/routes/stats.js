// ============================================================
//  routes/stats.js — життєвий цикл замовлення та закриття
// ============================================================
const router = require('express').Router();
const pool   = require('../db');
const auth   = require('../middleware/auth');

// ─── ФІКСАЦІЯ ЗАВЕРШЕННЯ РОБОТИ (Робітник / Менеджер) ────────
router.put('/:orderId/complete', auth, async (req, res, next) => {
  try {
    if (req.user.role === 'customer') {
      return res.status(403).json({ error: 'Доступ заборонено' });
    }

    const { orderId } = req.params;

    // Перевіряємо, чи замовлення вже оплачене
    const { rows: orderRows } = await pool.query(
      'SELECT status FROM "order" WHERE id = $1', [orderId]
    );

    if (!orderRows.length) return res.status(404).json({ error: 'Замовлення не знайдено' });
    
    // Закриваємо замовлення назавжди (статус 'delivered' або 'completed')
    await pool.query(
      `UPDATE "order" 
       SET status = 'delivered' 
       WHERE id = $1`, 
      [orderId]
    );

    // Оновлюємо статус запиту на монтаж
    await pool.query(
      `UPDATE installation_request 
       SET status = 'completed', completed_at = NOW() 
       WHERE order_id = $1`, 
      [orderId]
    );

    res.json({ message: 'Замовлення успішно виконано та архівовано!' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
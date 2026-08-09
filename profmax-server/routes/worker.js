// ============================================================
//  routes/worker.js — ендпоінти ТІЛЬКИ для робітника (замірника/монтажника)
//
//  GET /api/worker/orders — замовлення, призначені цьому робітнику
// ============================================================

const router = require('express').Router();
const pool   = require('../db');
const auth   = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');

// Всі ендпоінти в цьому файлі потребують ролі 'worker'
router.use(auth, requireRole('worker'));

// ─── МОЇ ЗАМОВЛЕННЯ ──────────────────────────────────────────
router.get('/orders', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT
         o.id,
         o.status,
         o.total_amount,
         o.created_at,
         c.first_name || ' ' || c.last_name AS customer_name,
         c.phone      AS customer_phone,
         mr.address,
         mr.scheduled_at,
         mr.status AS measurement_status
       FROM "order" o
       JOIN customer c                  ON c.id = o.customer_id
       LEFT JOIN measurement_request mr ON mr.order_id = o.id
       WHERE o.employee_id = $1
       ORDER BY o.created_at DESC`,
      [req.user.id]
    );

    res.json(rows);
  } catch (err) {
    next(err);
  }
});

module.exports = router;

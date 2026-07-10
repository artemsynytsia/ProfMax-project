//               карта для замовлення(сутність заявка на замір , в подальшому на монтаж товару),
//               карта для робітника і менеджера для відображення замовлень, які знаходяться в роботі (статус замовлення: замір, прорахунок, виготовлення, монтаж)
//               також для відображення всіх замовлень  тобто зберігання координат у БД, для відображення історії для ролей робітник, менеджер
// ============================================================
//  routes/map.js — точки на карті (активні та виконані замовлення)
// ============================================================
const router = require('express').Router();
const pool   = require('../db');
const auth   = require('../middleware/auth');

// ─── ОТРИМАТИ ТОЧКИ ДЛЯ КАРТИ ────────────────────────────────
// GET /api/map/jobs?status=all або /api/map/jobs?status=active
router.get('/jobs', auth, async (req, res, next) => {
  try {
    if (req.user.role === 'customer') {
      return res.status(403).json({ error: 'Доступ заборонено' });
    }

    const { status } = req.query; // 'active' або 'all'
    
    let sqlQuery = `
      SELECT 
        mr.id AS measurement_id,
        mr.order_id,
        mr.address,
        mr.lat,
        mr.lng,
        mr.status AS step_status,
        o.status AS order_status,
        o.created_at,
        c.first_name || ' ' || COALESCE(c.last_name, '') AS customer_name,
        c.phone AS customer_phone
      FROM measurement_request mr
      JOIN "order" o ON mr.order_id = o.id
      JOIN customer c ON mr.customer_id = c.id
      WHERE mr.lat IS NOT NULL AND mr.lng IS NOT NULL
    `;

    // Якщо фронтенд просить тільки активні — відсікаємо виконані та скасовані
    if (status === 'active') {
      sqlQuery += ` AND o.status NOT IN ('delivered', 'cancelled')`;
    }

    sqlQuery += ` ORDER BY o.created_at DESC`;

    const { rows } = await pool.query(sqlQuery);
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
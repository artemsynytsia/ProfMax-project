// ============================================================
//  routes/products.js — каталог товарів
//
//  GET  /api/products/categories      — список категорій
//  POST /api/products/search          — пошук/фільтрація товарів
//  GET  /api/products/:id             — картка одного товару
//  GET  /api/products/:id/similar     — схожі товари
// ============================================================

const router = require('express').Router();
const pool   = require('../db');
const auth   = require('../middleware/auth');
const { buildSearchQuery } = require('./catalogQuery');

// ─── КАТЕГОРІЇ ───────────────────────────────────────────────
router.get('/categories', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, type, display_name FROM category ORDER BY id'
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// ─── ПОШУК / ФІЛЬТРАЦІЯ ──────────────────────────────────────
// Використовуємо POST щоб передати складні фільтри в тілі запиту.
// Це зручніше ніж довгий URL з десятками параметрів.
//
// Тіло запиту (все необов'язкове):
// {
//   category_id: 1,          // фільтр по категорії
//   subcategory: 'вхідні',   // підкатегорія (з дизайну видно)
//   min_price: 0,
//   max_price: 50000,
//   height_mm: 2050,
//   width_mm: 860,
//   material: 'метал',
//   sort: 'price_asc',       // popular | price_asc | price_desc | new
//   limit: 12,               // скільки на сторінці
//   offset: 0,               // пропустити (для пагінації: стор.2 = offset 12)
// }
router.post('/search', async (req, res, next) => {
  try {
    const { sql, countSql, params, countParams } = buildSearchQuery(req.body);

    const [productsResult, countResult] = await Promise.all([
      pool.query(sql, params),
      pool.query(countSql, countParams),
    ]);

    res.json({
      products: productsResult.rows,
      total:    parseInt(countResult.rows[0].total),
      limit:    Number(req.body?.limit ?? 12),
      offset:   Number(req.body?.offset ?? 0),
    });
  } catch (err) {
    next(err);
  }
});

// ─── КАРТКА ТОВАРУ ───────────────────────────────────────────
router.get('/:id', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT
         p.id, p.name, p.description, p.sale_price, p.image_url,
         c.id AS category_id, c.display_name AS category_name,
         pc.height_mm, pc.width_mm, pc.material,
         pc.color, pc.fittings, pc.extra
       FROM product p
       JOIN category c ON c.id = p.category_id
       LEFT JOIN product_characteristic pc ON pc.product_id = p.id
       WHERE p.id = $1 AND p.is_active = TRUE`,
      [req.params.id]
    );

    if (!rows.length) {
      return res.status(404).json({ error: 'Товар не знайдено' });
    }

    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── СХОЖІ ТОВАРИ ────────────────────────────────────────────
router.get('/:id/similar', async (req, res, next) => {
  try {
    // Спочатку дізнаємось категорію поточного товару
    const { rows: current } = await pool.query(
      'SELECT category_id FROM product WHERE id = $1', [req.params.id]
    );

    if (!current.length) return res.json([]);

    const { rows } = await pool.query(
      `SELECT p.id, p.name, p.sale_price, p.image_url
       FROM product p
       WHERE p.category_id = $1
         AND p.id != $2
         AND p.is_active = TRUE
       ORDER BY RANDOM()
       LIMIT 4`,
      [current[0].category_id, req.params.id]
    );

    res.json(rows);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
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
    const {
      category_id,
      subcategory,
      min_price = 0,
      max_price = 9999999,
      height_mm,
      width_mm,
      material,
      sort   = 'popular',
      limit  = 12,
      offset = 0,
    } = req.body;

    // Будуємо умови WHERE динамічно
    // $1 і $2 вже зарезервовані для min_price і max_price
    const conditions = ['p.is_active = TRUE', 'p.sale_price >= $1', 'p.sale_price <= $2'];
    const params     = [min_price, max_price];

    const addFilter = (value, sql) => {
      if (value !== undefined && value !== null && value !== '') {
        params.push(value);
        conditions.push(sql.replace('?', `$${params.length}`));
      }
    };

    addFilter(category_id,  'p.category_id = ?');
    // Клієнт оперує слагами ('shutters'), а не числовими id: слаг видно в
    // URL каталогу, і тримати на фронтенді ще й таблицю відповідності
    // означало б мати два джерела правди, які рано чи пізно розійдуться.
    addFilter(req.body.category_type, 'c.type = ?');
    addFilter(height_mm,    'pc.height_mm = ?');
    addFilter(width_mm,     'pc.width_mm = ?');
    addFilter(material,     'pc.material ILIKE ?'); // ILIKE = без урахування регістру

    // Підкатегорія зберігається в extra JSON полі характеристик
    if (subcategory) {
      params.push(`%${subcategory}%`);
      conditions.push(`(pc.extra->>'subcategory' ILIKE $${params.length})`);
    }

    const orderMap = {
      popular:    'p.id ASC',
      price_asc:  'p.sale_price ASC',
      price_desc: 'p.sale_price DESC',
      new:        'p.created_at DESC',
    };

    params.push(Number(limit), Number(offset));
    const limitIdx  = params.length - 1;
    const offsetIdx = params.length;

    const sql = `
      SELECT
        p.id,
        p.name,
        p.description,
        p.sale_price,
        p.image_url,
        p.price_unit,
        c.display_name AS category_name,
        c.type         AS category_type,
        pc.height_mm,
        pc.width_mm,
        pc.material,
        pc.color,
        pc.fittings,
        pc.extra
      FROM product p
      JOIN category c ON c.id = p.category_id
      LEFT JOIN product_characteristic pc ON pc.product_id = p.id
      WHERE ${conditions.join(' AND ')}
      ORDER BY ${orderMap[sort] || orderMap.popular}
      LIMIT $${limitIdx} OFFSET $${offsetIdx}
    `;

    // Рахуємо загальну кількість для пагінації
    // JOIN category обов'язковий і тут: фільтр за слагом посилається на
    // c.type, і без цього приєднання підрахунок падав би з помилкою про
    // невідомий псевдонім — але тільки коли фільтр застосовано, тобто
    // поломка вилізла б не одразу.
    const countSql = `
      SELECT COUNT(*) AS total
      FROM product p
      JOIN category c ON c.id = p.category_id
      LEFT JOIN product_characteristic pc ON pc.product_id = p.id
      WHERE ${conditions.join(' AND ')}
    `;
    // conditions беремо ПОВНІСТЮ. Тут стояло slice(0, -2) — ніби треба
    // відкинути limit і offset, але їх у conditions ніколи й не було:
    // вони лише в params. Через це підрахунок втрачав два справжні
    // фільтри, а кількість параметрів переставала збігатися з кількістю
    // плейсхолдерів — запит падав, щойно з'являвся хоч один фільтр.

    const [productsResult, countResult] = await Promise.all([
      pool.query(sql, params),
      pool.query(countSql, params.slice(0, -2)),
    ]);

    res.json({
      products: productsResult.rows,
      total:    parseInt(countResult.rows[0].total),
      limit:    Number(limit),
      offset:   Number(offset),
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
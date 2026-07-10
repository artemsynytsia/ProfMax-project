// ============================================================
//  routes/auth.js — авторизація для ВСІХ трьох ролей + ГУСЬ/ГІСТЬ
// ============================================================

const router = require('express').Router();
const bcrypt = require('bcrypt');
const jwt    = require('jsonwebtoken');
const pool   = require('../db');
const auth   = require('../middleware/auth');

// Допоміжна функція: встановлює JWT у httpOnly cookie
const setTokenCookie = (res, payload) => {
  const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '7d' });
  res.cookie('token', token, {
    httpOnly: true,
    secure:   process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge:   7 * 24 * 60 * 60 * 1000, // 7 днів
  });
  return token;
};

// ─── РЕЄСТРАЦІЯ / ПЕРЕТВОРЕННЯ ГОСТЯ НА ПОКУПЦЯ ────────────────
// Працює у двох сценаріях:
// 1. Користувач залишив заявку (створився гість без пароля) і тепер натискає "Зберегти акаунт".
// 2. Користувач реєструється з нуля.
router.post('/register', async (req, res, next) => {
  try {
    const { first_name, last_name, phone, email, password, address } = req.body;

    if (!phone || !password) {
      return res.status(400).json({ error: 'Телефон та пароль обов\'язкові' });
    }

    const hash = await bcrypt.hash(password, 10);

    // Перевіряємо, чи є вже такий покупець (можливо, він створений як гість)
    const existingUser = await pool.query('SELECT id, password_hash FROM customer WHERE phone = $1', [phone]);

    let user;

    if (existingUser.rows.length > 0) {
      const existing = existingUser.rows[0];

      // Якщо у користувача вже є пароль, значить акаунт уже повноцінно зареєстрований
      if (existing.password_hash) {
        return res.status(409).json({ error: 'Акаунт із цим номером телефону вже зареєстрований' });
      }

      // Якщо пароля немає — це наш гість! Перетворюємо його на повноцінного клієнта
      const { rows } = await pool.query(
        `UPDATE customer 
         SET first_name = COALESCE($1, first_name), 
             last_name = COALESCE($2, last_name), 
             email = COALESCE($3, email), 
             address = COALESCE($4, address),
             password_hash = $5
         WHERE id = $6
         RETURNING id, first_name, last_name, phone, email, address`,
        [first_name, last_name, email || null, address || null, hash, existing.id]
      );
      user = rows[0];
    } else {
      // Якщо взагалися немає користувача з таким номером в БД — створюємо новий запис
      const { rows } = await pool.query(
        `INSERT INTO customer (first_name, last_name, phone, email, address, password_hash)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, first_name, last_name, phone, email, address`,
        [first_name || 'Гість', last_name || null, phone, email || null, address || null, hash]
      );
      user = rows[0];
    }

    // Автоматично логінимо після успішної реєстрації/активації
    setTokenCookie(res, { id: user.id, role: 'customer', first_name: user.first_name });
    res.status(201).json({ user });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Цей email або телефон вже використовуються' });
    }
    next(err);
  }
});

// ─── ВХІД (для всіх ролей) ───────────────────────────────────
router.post('/login', async (req, res, next) => {
  try {
    const { phone, password } = req.body;

    if (!phone || !password) {
      return res.status(400).json({ error: 'Телефон і пароль обов\'язкові' });
    }

    let user = null;
    let role = 'customer';

    // Шукаємо серед покупців
    const customerResult = await pool.query('SELECT * FROM customer WHERE phone = $1', [phone]);

    if (customerResult.rows.length) {
      user = customerResult.rows[0];

      // ВАЖЛИВО: якщо користувач є в БД, але у нього немає пароля (він гість) — не пускаємо його через логін!
      if (!user.password_hash) {
        return res.status(401).json({ error: 'Цей акаунт зареєстрований як гість. Будь ласка, встановіть пароль через форму реєстрації' });
      }
    } else {
      // Якщо не знайшли покупця — шукаємо серед працівників
      const employeeResult = await pool.query(
        'SELECT * FROM employee WHERE phone = $1 AND is_active = TRUE', [phone]
      );
      if (employeeResult.rows.length) {
        user = employeeResult.rows[0];
        role = user.role === 'manager' ? 'manager' : 'worker';
      }
    }

    // Якщо нікого не знайшли
    if (!user) {
      return res.status(401).json({ error: 'Невірний телефон або пароль' });
    }

    // Перевіряємо пароль
    const passwordOk = await bcrypt.compare(password, user.password_hash);
    if (!passwordOk) {
      return res.status(401).json({ error: 'Невірний telephone або пароль' });
    }

    setTokenCookie(res, { id: user.id, role, first_name: user.first_name || user.full_name });

    res.json({
      user: {
        id:         user.id,
        first_name: user.first_name || user.full_name,
        last_name:  user.last_name || null,
        phone:      user.phone,
        role,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ─── ВИХІД ───────────────────────────────────────────────────
router.post('/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ message: 'Ви вийшли з системи' });
});

// ─── ХТО Я? ──────────────────────────────────────────────────
router.get('/me', auth, async (req, res, next) => {
  try {
    let user;

    if (req.user.role === 'customer') {
      const { rows } = await pool.query(
        'SELECT id, first_name, last_name, phone, email, address FROM customer WHERE id = $1',
        [req.user.id]
      );
      user = { ...rows[0], role: 'customer' };
    } else {
      const { rows } = await pool.query(
        'SELECT id, full_name AS first_name, phone, email, role FROM employee WHERE id = $1',
        [req.user.id]
      );
      user = { ...rows[0], role: req.user.role };
    }

    res.json({ user });
  } catch (err) {
    next(err);
  }
});

// ─── ОНОВЛЕННЯ ПРОФІЛЮ ───────────────────────────────────────
router.put('/profile', auth, async (req, res, next) => {
  try {
    const { first_name, last_name, address, email } = req.body;

    if (req.user.role === 'customer') {
      const { rows } = await pool.query(
        `UPDATE customer
         SET first_name=$1, last_name=$2, address=$3, email=$4
         WHERE id=$5
         RETURNING id, first_name, last_name, phone, email, address`,
        [first_name, last_name, address, email, req.user.id]
      );
      res.json({ user: rows[0] });
    } else {
      const { rows } = await pool.query(
        `UPDATE employee SET full_name=$1, email=$2 WHERE id=$3
         RETURNING id, full_name, phone, email, role`,
        [`${first_name} ${last_name}`, email, req.user.id]
      );
      res.json({ user: rows[0] });
    }
  } catch (err) {
    next(err);
  }
});

module.exports = router;
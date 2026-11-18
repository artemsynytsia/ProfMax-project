// ============================================================
//  routes/auth.js — авторизація для ВСІХ трьох ролей + ГУСЬ/ГІСТЬ
// ============================================================

const router = require('express').Router();
const bcrypt = require('bcrypt');
const jwt    = require('jsonwebtoken');
const pool   = require('../db');
const auth   = require('../middleware/auth');
const uploadAvatar = require('../middleware/upload');
const { BLOCKED_MESSAGE } = require('./customerAccess');
const { phoneTail, TAIL_LENGTH } = require('../phone');
const { rateLimit, createLimiter } = require('../middleware/rateLimit');
const { clientIp } = require('../clientIp');
const { securityAlert } = require('../securityAlerts');

// ─── Ліміти ──────────────────────────────────────────────────
//
// Вхід персоналу — два незалежні запобіжники. Ліміт за IP зупиняє
// масовий перебір з однієї адреси. Ліміт невдалих спроб на ОДИН логін
// зупиняє перебір пароля конкретного менеджера з багатьох адрес — від
// цього ліміт за IP не рятує.
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_FAILURES_MAX = 8;

const loginPerIp = rateLimit({
  windowMs: LOGIN_WINDOW_MS,
  max: 30,
  message: 'Забагато спроб входу. Спробуйте за 15 хвилин.',
  onLimit: (req, ip) => securityAlert(`login-flood:${ip}`, `Масові спроби входу з IP ${ip}`),
});

const loginFailures = createLimiter({ windowMs: LOGIN_WINDOW_MS, max: LOGIN_FAILURES_MAX });

/** Невдалий вхід: зарахувати спробу й відповісти однаково для будь-якої причини. */
function rejectLogin(req, res, loginKey) {
  const { count } = loginFailures.hit(loginKey);
  if (count === LOGIN_FAILURES_MAX) {
    securityAlert(
      `login-bruteforce:${loginKey}`,
      `Перебір пароля: ${count} невдалих спроб для логіна «${loginKey}» за 15 хв. Остання з IP ${clientIp(req)}`,
    );
  }
  // Один текст і для «немає такого логіна», і для «не той пароль»: інакше
  // відповідь підказувала б, які логіни існують.
  return res.status(401).json({ error: 'Невірний логін або пароль' });
}

const registerPerIp = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: 'Забагато реєстрацій з цієї адреси. Спробуйте пізніше.',
  onLimit: (req, ip) => securityAlert(`register-flood:${ip}`, `Масові реєстрації з IP ${ip}`),
});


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

// ─── КЛІЄНТ: УВІЙТИ АБО СТВОРИТИСЯ ЗА НОМЕРОМ ТЕЛЕФОНУ ─────────
// Профіль клієнта тут не повноцінний акаунт, а лише спосіб впізнати
// постійного клієнта — тому без пароля: вхід і реєстрація — одна дія.
router.post('/register', registerPerIp, async (req, res, next) => {
  try {
    const { first_name, last_name, phone, email, address } = req.body;

    if (!phone) {
      return res.status(400).json({ error: 'Телефон обов\'язковий' });
    }

    // Шукаємо за ОСТАННІМИ ДЕВʼЯТЬМА ЦИФРАМИ, а не за рядком цілком.
    //
    // Той самий телефон люди пишуть щонайменше чотирма способами:
    // «+380 50 123 45 67», «0501234567», «380501234567». Як рядки це
    // різні значення, і точне порівняння створювало на кожен спосіб
    // окремого клієнта — рівно та вада, яку вже полікували у формі
    // заявки (routes/orders.js). Тут вона лишалася, і через неї
    // блокування обходилося тривіально: досить було набрати свій
    // номер в іншому форматі, щоб отримати новий, незаблокований
    // запис.
    //
    // Девʼять — стільки цифр в українському номері після коду країни.
    // Коротший номер не звіряємо взагалі: «12345» збіглося б із чиїмось
    // хвостом і віддало б чужий кабінет.
    // Правило одне на весь проєкт і живе в phone.js — там же й тести.
    // Друге написання того самого рано чи пізно розійшлося б із першим.
    const tail = phoneTail(phone);
    const existingUser = tail
      ? await pool.query(
          `SELECT id, blocked_at FROM customer
            WHERE right(regexp_replace(phone, '\D', '', 'g'), $2) = $1
            ORDER BY id
            LIMIT 1`,
          [tail, TAIL_LENGTH],
        )
      : await pool.query('SELECT id, blocked_at FROM customer WHERE phone = $1', [phone]);

    // Заблокованому не видаємо токен узагалі. Без цього блокування
    // трималося б лише на перевірках у діях, а сам вхід відбувався —
    // тобто людина заходила в кабінет, бачила свої замовлення й
    // натикалася на відмову вже в дії, без пояснення чому.
    if (existingUser.rows[0]?.blocked_at) {
      return res.status(403).json({ error: BLOCKED_MESSAGE });
    }

    let user;

    if (existingUser.rows.length > 0) {
      const { rows } = await pool.query(
        `UPDATE customer
         SET first_name = CASE WHEN first_name IS NULL OR first_name = 'Гість'
                               THEN COALESCE($1, first_name) ELSE first_name END,
             last_name = COALESCE(last_name, $2),
             email = COALESCE(email, $3),
             address = COALESCE(address, $4)
         WHERE id = $5
         RETURNING id, first_name, last_name, phone, email, address, avatar_url`,
        [first_name, last_name, email || null, address || null, existingUser.rows[0].id]
      );
      user = rows[0];
    } else {
      const { rows } = await pool.query(
        `INSERT INTO customer (first_name, last_name, phone, email, address)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, first_name, last_name, phone, email, address, avatar_url`,
        [first_name || 'Гість', last_name || null, phone, email || null, address || null]
      );
      user = rows[0];
    }

    setTokenCookie(res, { id: user.id, role: 'customer', first_name: user.first_name });
    res.status(201).json({ user });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Цей email вже використовується' });
    }
    next(err);
  }
});

// ─── ВХІД ПРАЦІВНИКА (менеджер / майстер монтажу) ──────────────
// Клієнти не логіняться паролем — для них є лише /register вище.
router.post('/login', loginPerIp, async (req, res, next) => {
  try {
    const { login, password } = req.body;

    if (!login || !password) {
      return res.status(400).json({ error: 'Логін і пароль обов\'язкові' });
    }

    // Регістр не має значення: логіни в базі змішані (DemianTkachyk), і
    // вимагати від людини пам'ятати, де там велика літера — марна вимога.
    //
    // Унікальний індекс у базі стоїть на самому login, а не на lower(login),
    // тому теоретично можуть існувати 'Manager' і 'manager' одночасно. Тоді
    // незрозуміло, кого пускати, — і ми не пускаємо нікого. Це надійніше за
    // мовчазний вибір першого-ліпшого запису.
    const loginKey = String(login).trim().toLowerCase();
    if (loginFailures.peek(loginKey).blocked) {
      return res.status(429).json({
        error: 'Забагато невдалих спроб для цього логіна. Спробуйте за 15 хвилин.',
      });
    }

    const employeeResult = await pool.query(
      `SELECT * FROM employee
       WHERE login IS NOT NULL AND lower(login) = lower($1) AND is_active = TRUE`,
      [login]
    );
   
    if (employeeResult.rows.length !== 1) {
      return rejectLogin(req, res, loginKey);
    }
   
    const user = employeeResult.rows[0];
    const role = user.role === 'manager' ? 'manager' : 'worker';

    const passwordOk = await bcrypt.compare(password, user.password_hash);
    if (!passwordOk) {
      // Той самий текст, що й для неіснуючого логіна: різні повідомлення
      // підказували б сторонньому, які логіни в системі існують.
      return rejectLogin(req, res, loginKey);
    }

    // Успішний вхід після серії невдалих — можливо, пароль таки
    // підібрали. Власник має про це знати.
    const priorFailures = loginFailures.peek(loginKey).count;
    loginFailures.reset(loginKey);
    if (priorFailures >= 3) {
      securityAlert(
        `login-after-failures:${loginKey}`,
        `Успішний вхід «${loginKey}» (${role}) після ${priorFailures} невдалих спроб. IP ${clientIp(req)}`,
      );
    }

    setTokenCookie(res, { id: user.id, role, first_name: user.full_name });

    res.json({
      user: {
        id:         user.id,
        first_name: user.full_name,
        login:      user.login,
        phone:      user.phone,
        avatar_url: user.avatar_url,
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
// ─── ХТО Я ───────────────────────────────────────────────────
//
// БЕЗ middleware auth, і це навмисно. «Хто я» — питання, на яке
// «ніхто» є нормальною відповіддю, а не помилкою: половина застосунку
// відкрита гостям, і саме цю відповідь вона й чекає. З auth сервер
// віддавав 401, браузер малював червоний рядок у консолі на кожен
// такий запит, і виходило, що звичайне відкриття головної виглядає як
// поламане.
//
// Токен розбираємо самі: є — віддаємо профіль, немає чи протух —
// віддаємо { user: null } зі статусом 200.
router.get('/me', async (req, res, next) => {
  try {
    const token = req.cookies?.token;
    if (!token) return res.json({ user: null });

    try {
      req.user = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      // Протухлий чи підроблений токен — той самий гість.
      return res.json({ user: null });
    }

    let user;

    if (req.user.role === 'customer') {
      const { rows } = await pool.query(
        'SELECT id, first_name, last_name, phone, email, address, avatar_url FROM customer WHERE id = $1',
        [req.user.id]
      );
      user = { ...rows[0], role: 'customer' };
    } else {
      const { rows } = await pool.query(
        'SELECT id, full_name AS first_name, phone, email, role, avatar_url FROM employee WHERE id = $1',
        [req.user.id]
      );
      user = { ...rows[0], role: req.user.role };
    }

    // Токен є, а рядка в базі вже немає — клієнта видалили, поки в
    // нього була відкрита вкладка. Це теж гість, а не помилка.
    res.json({ user: user?.id ? user : null });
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
         RETURNING id, first_name, last_name, phone, email, address, avatar_url`,
        [first_name, last_name, address, email, req.user.id]
      );
      res.json({ user: rows[0] });
    } else {
      const { rows } = await pool.query(
        `UPDATE employee SET full_name=$1, email=$2 WHERE id=$3
         RETURNING id, full_name, phone, email, role, avatar_url`,
        [`${first_name} ${last_name}`, email, req.user.id]
      );
      res.json({ user: rows[0] });
    }
  } catch (err) {
    next(err);
  }
});

// ─── АВАТАР ────────────────────────────────────────────────
// Файл лягає в uploads/avatars, у БД зберігаємо лише публічний шлях.
router.post('/avatar', auth, uploadAvatar.single('avatar'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Файл зображення обов\'язковий' });
    }

    const avatarUrl = `/uploads/avatars/${req.file.filename}`;
    const table = req.user.role === 'customer' ? 'customer' : 'employee';

    await pool.query(`UPDATE ${table} SET avatar_url = $1 WHERE id = $2`, [avatarUrl, req.user.id]);

    res.json({ avatar_url: avatarUrl });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
// ============================================================
//  middleware/auth.js — перевірка авторизації
//
//  Middleware — це функція яка виконується ДО того як запит
//  дійде до ендпоінту. Ми використовуємо її як "охоронець":
//  якщо токен невалідний — одразу повертаємо 401 і далі
//  не йдемо. Якщо валідний — додаємо req.user і пускаємо далі.
//
//  Токен зберігається в httpOnly cookie "token" — він
//  недоступний для JavaScript на фронтенді (захист від XSS).
// ============================================================

const jwt = require('jsonwebtoken');
const pool = require('../db');

// ─── Чи працівник досі активний ─────────────────────────────
//
// Токен живе 7 днів, і доти сервер вірив йому до кінця строку: звільнений
// працівник (is_active = FALSE) ще тиждень заходив у панель і бачив
// заявки, адреси й телефони клієнтів. Тепер активність перевіряється
// на кожному запиті персоналу.
//
// Відповідь кешується на 30 секунд — щоб панель менеджера, яка робить
// десятки запитів на хвилину, не била в базу щоразу. Тобто вимкнений
// обліковий запис втрачає доступ не пізніше ніж за пів хвилини.
const STAFF_CHECK_MS = 30 * 1000;
const staffChecked = new Map();

async function staffIsActive(id) {
  const now = Date.now();
  const cached = staffChecked.get(id);
  if (cached && now - cached.at < STAFF_CHECK_MS) return cached.active;

  const { rows } = await pool.query('SELECT is_active FROM employee WHERE id = $1', [id]);
  const active = rows[0]?.is_active === true;
  staffChecked.set(id, { active, at: now });
  return active;
}

const auth = async (req, res, next) => {
  const token = req.cookies?.token;

  if (!token) {
    return res.status(401).json({ error: 'Не авторизований. Увійдіть у систему.' });
  }

  let decoded;
  try {
    // Алгоритм вказаний явно: токен, підписаний чимось іншим, не приймається
    // навіть теоретично.
    decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (err) {
    return res.status(401).json({ error: 'Токен невалідний або термін дії вийшов' });
  }

  if (decoded.role === 'manager' || decoded.role === 'worker') {
    try {
      if (!(await staffIsActive(decoded.id))) {
        res.clearCookie('token');
        return res.status(401).json({ error: 'Обліковий запис вимкнено. Зверніться до керівника.' });
      }
    } catch (err) {
      return next(err);
    }
  }

  req.user = decoded;
  next();
};

module.exports = auth;
module.exports.staffIsActive = staffIsActive;

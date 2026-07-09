// ============================================================
//  middleware/roles.js — перевірка ролі
//
//  Використовується ПІСЛЯ auth.js. Якщо auth.js вже перевірив
//  токен і додав req.user, тут ми перевіряємо чи має цей
//  користувач потрібну роль для доступу до ендпоінту.
//
//  Використання в routes:
//    router.get('/...', auth, requireRole('manager'), handler)
//    router.get('/...', auth, requireRole('manager','worker'), handler)
// ============================================================

// Фабрика middleware — повертає функцію яка перевіряє роль
const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Не авторизований' });
  }

  if (!roles.includes(req.user.role)) {
    return res.status(403).json({
      error: `Доступ заборонено. Потрібна роль: ${roles.join(' або ')}`,
    });
  }

  next();
};


const getOrCreateChatThread = async (req, res, next) => {
  try {
    const userId = req.user.id;   // ID користувача з токена
    const role = req.user.role;   // 'client', 'worker', або 'manager'
    const { orderId, workerId, threadId } = req.body; 

    // --- СЦЕНАРІЙ 1: Пише МЕНЕДЖЕР ---
    // Менеджери просто заходять в уже існуючі чати за ID
    if (role === 'manager') {
      if (!threadId) return res.status(400).json({ error: 'Менеджер має передати threadId' });
      req.chatThreadId = threadId;
      return next();
    }

    // --- СЦЕНАРІЙ 2: Пише ПОКУПЕЦЬ (Клієнт) ---
    if (role === 'client') {
      if (orderId) {
        // Чат по замовленню
        const { rows } = await pool.query(
          `SELECT id FROM public.chat_threads WHERE customer_id = $1 AND order_id = $2 AND thread_type = 'order'`,
          [userId, orderId]
        );
        if (rows.length > 0) { req.chatThreadId = rows[0].id; return next(); }
        
        const newThread = await pool.query(
          `INSERT INTO public.chat_threads (customer_id, order_id, thread_type) VALUES ($1, $2, 'order') RETURNING id`,
          [userId, orderId]
        );
        req.chatThreadId = newThread.rows[0].id;
      } else {
        // Загальний чат підтримки
        const { rows } = await pool.query(
          `SELECT id FROM public.chat_threads WHERE customer_id = $1 AND order_id IS NULL AND thread_type = 'support' AND status = 'open'`,
          [userId]
        );
        if (rows.length > 0) { req.chatThreadId = rows[0].id; return next(); }

        const newThread = await pool.query(
          `INSERT INTO public.chat_threads (customer_id, thread_type) VALUES ($1, 'support') RETURNING id`,
          [userId]
        );
        req.chatThreadId = newThread.rows[0].id;
      }
      return next();
    }

    // --- СЦЕНАРІЙ 3: Пише РОБІТНИК (Геннадій) ---
    if (role === 'worker') {
      if (orderId) {
        // Робітник пише в чат замовлення (Менеджер цей чат теж бачить, бо він прив'язаний до order_id)
        // Перевіряємо, чи робітник призначений на замовлення
        const orderCheck = await pool.query(
          `SELECT customer_id FROM public."order" WHERE id = $1 AND worker_id = $2`,
          [orderId, userId]
        );
        if (!orderCheck.rows.length) return res.status(403).json({ error: 'Ви не призначені на це замовлення' });
        
        const customerId = orderCheck.rows[0].customer_id;

        const { rows } = await pool.query(
          `SELECT id FROM public.chat_threads WHERE order_id = $1 AND thread_type = 'order'`,
          [orderId]
        );
        if (rows.length > 0) { req.chatThreadId = rows[0].id; return next(); }

        const newThread = await pool.query(
          `INSERT INTO public.chat_threads (customer_id, order_id, thread_type) VALUES ($1, $2, 'order') RETURNING id`,
          [customerId, orderId]
        );
        req.chatThreadId = newThread.rows[0].id;
      } else {
        // ВНУТРІШНІЙ ЧАТ: Робітник пише менеджеру напряму (без замовлення)
        const { rows } = await pool.query(
          `SELECT id FROM public.chat_threads WHERE employee_id = $1 AND thread_type = 'internal' AND status = 'open'`,
          [userId]
        );
        if (rows.length > 0) { req.chatThreadId = rows[0].id; return next(); }

        const newThread = await pool.query(
          `INSERT INTO public.chat_threads (employee_id, thread_type) VALUES ($1, 'internal') RETURNING id`,
          [userId]
        );
        req.chatThreadId = newThread.rows[0].id;
      }
      return next();
    }

  } catch (err) {
    next(err);
  }
};

module.exports = { requireRole, getOrCreateChatThread };
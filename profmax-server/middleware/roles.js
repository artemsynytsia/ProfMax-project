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


module.exports = { requireRole };
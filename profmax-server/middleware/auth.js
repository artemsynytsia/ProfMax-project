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

const auth = (req, res, next) => {
  
  const token = req.cookies?.token;

  if (!token) {
    return res.status(401).json({ error: 'Не авторизований. Увійдіть у систему.' });
  }

  try {
   
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
 
    req.user = decoded; 
    next(); 
  } catch (err) {
    return res.status(401).json({ error: 'Токен невалідний або термін дії вийшов' });
  }
};

module.exports = auth;
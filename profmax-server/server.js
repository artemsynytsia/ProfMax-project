// ============================================================
//  server.js — головний файл сервера
//  Тут ми тільки ЗБИРАЄМО все разом:
//  підключаємо бібліотеки, middleware і маршрути.
//  Логіка кожного ендпоінту — в папці routes/
// ============================================================

const express      = require('express');
const http         = require('http');
const cors         = require('cors');
const cookieParser = require('cookie-parser');
const path         = require('path');
require('dotenv').config();

const { initChatSocket } = require('./sockets/chat');
const pool = require('./db');

// Підключаємо всі маршрути (routes)
const authRoutes     = require('./routes/auth');
const productRoutes  = require('./routes/products');
const orderRoutes    = require('./routes/orders');
const chatRoutes     = require('./routes/chat');
const mapRoutes      = require('./routes/map');
const managerRoutes  = require('./routes/manager');
const workerRoutes   = require('./routes/worker');
const priceRoutes    = require('./routes/prices');
const statsRoutes    = require('./routes/stats');
const pushRoutes     = require('./routes/push');
const translateRoutes = require('./routes/translate');
const priceImportRoutes = require('./routes/priceImport');
const catalogEditRoutes = require('./routes/catalogEditRoutes');

const app  = express();
const PORT = process.env.PORT || 5000;
if (process.env.PROFMAX_LOCAL_TEST === '1') {
  if (process.env.HOST !== '127.0.0.1' || process.env.DB_HOST !== '127.0.0.1' || !['55432', '55434'].includes(process.env.DB_PORT)) {
    throw new Error('Local test mode requires the isolated loopback database.');
  }
  app.get('/api/local-test/health', (_req, res) => res.json({ environment: 'profmax-local-test' }));
}

// ─── ЧИЯ АДРЕСА ВВАЖАЄТЬСЯ АДРЕСОЮ ВІДВІДУВАЧА ───────────────
//
// У розгортанні запит іде не напряму, а через шар проксі. Express про
// це не здогадується сам: без цього рядка req.ip повертає адресу
// найближчого сусіда — контейнера nginx. Вона однакова для ВСІХ
// відвідувачів.
//
// Це не косметика. На req.ip тримається обмеження частоти в
// routes/translate.js, яке боронить платну квоту Google Translate.
// Зі спільною адресою обмеження перетворюється на одне відро на весь
// сайт: кілька людей, що просто гортають каталог англійською,
// вичерпують ліміт — і решта отримує 429.
//
// Число — це скільки проксі стоїть попереду, рахуючи від бекенда.
// Довіряти всім підряд (true) не можна: тоді відвідувач може вписати
// собі будь-яку адресу в заголовок і обмеження обійти.
//   2 — nginx + Caddy (звичайне розгортання)
//   3 — те саме плюс Cloudflare
//   0 — прямий запуск без проксі (розробка)
app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 0));

// ─── MIDDLEWARE (виконуються для КОЖНОГО запиту) ─────────────

// CORS — дозволяємо запити з фронтенду (Vite, порт 5173).
// В дев-режимі дозволяємо і localhost, і будь-яку LAN IP-адресу на цьому ж
// порту — щоб можна було відкрити сайт з телефону в тій же мережі і не
// впертися в CORS. В продакшн задай FRONTEND_URL — дозволений буде лише він.
// credentials: true — обов'язково для роботи cookies
// Порт НЕ фіксуємо: якщо 5173 зайнятий, Vite тихо піднімається на 5174/5175,
// і тоді запити з браузера блокував CORS — у застосунку це виглядало як
// "Не вдалося з'єднатися з сервером". У проді працює лише FRONTEND_URL.
const devOriginPattern = /^http:\/\/(localhost|(\d{1,3}\.){3}\d{1,3}):\d{2,5}$/;

const corsOptions = {
  origin: process.env.FRONTEND_URL
    ? process.env.FRONTEND_URL
    // На бойовому сервері без FRONTEND_URL — жодних сторонніх джерел.
    // Доти пропускалися адреси виду http://будь-який-IP:порт із куками:
    // правило для розробки діяло й на проді. Сам сайт від цього не
    // страждає — він звертається до API з того самого домену.
    : process.env.NODE_ENV === 'production'
      ? false
      : (origin, callback) => callback(null, !origin || devOriginPattern.test(origin)),
  credentials: true,
};

app.use(cors(corsOptions));

// Парсимо JSON у тілі запиту (body)
app.use(express.json());

// Парсимо cookies (потрібно для JWT авторизації)
app.use(cookieParser());

// Статичні файли (завантажені зображення товарів)
// ── Завантажені файли — лише як файли, ніколи як сторінки ──
//
// Навіть якщо в теці колись опинився .html чи .svg (завантажений до
// виправлення розширень), браузер не виконає його на домені сайту:
//   nosniff      — тип не вгадується з вмісту;
//   CSP sandbox  — навіть відкритий документ живе в «пісочниці» без
//                  доступу до сайту, кук і скриптів;
//   attachment   — усе, що не картинка й не відео, скачується, а не
//                  відкривається у вкладці.
const INLINE_UPLOAD = /\.(png|jpe?g|webp|gif|mp4|webm|mov)$/i;
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), {
  dotfiles: 'deny',
  index: false,
  setHeaders: (res, filePath) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox",
    );
    if (!INLINE_UPLOAD.test(filePath)) res.setHeader('Content-Disposition', 'attachment');
  },
}));

// ─── МАРШРУТИ ────────────────────────────────────────────────
// Кожен router обробляє свою групу URL

app.use('/api/auth',     authRoutes);     // реєстрація, вхід, вихід
app.use('/api/nsd', require('./routes/nsd'));
app.use('/nsd/images', express.static(path.join(__dirname,'public/nsd/images')));
app.use('/api/products', productRoutes);  // каталог, пошук, картка товару
app.use('/api/orders',   orderRoutes);    // замовлення, заміри, монтаж
app.use('/api/chat',     chatRoutes);     // чат між покупцем і робітником
app.use('/api/map',      mapRoutes);      // карта магазину і замовлень
// Вужчий шлях монтуємо ПЕРШИМ: інакше запит спершу пройшов би крізь
// managerRoutes і покладався б на те, що той його не перехопить
app.use('/api/manager/import', priceImportRoutes); // завантаження прайсів
// Перед '/api/manager': Express бере ПЕРШИЙ збіг префікса, і загальний
// managerRoutes перехопив би цей шлях, віддавши 404 свого роутера.
app.use('/api/manager/catalog', catalogEditRoutes); // ручна правка товару
app.use('/api/manager',  managerRoutes);  // ендпоінти тільки для менеджера
app.use('/api/worker',   workerRoutes);   // ендпоінти тільки для робітника
app.use('/api/prices',   priceRoutes);    // ціни, націнки, xlsx імпорт
app.use('/api/stats',    statsRoutes);    // статистика
app.use('/api/push',     pushRoutes);     // підписка на push-сповіщення
app.use('/api/translate', translateRoutes); // переклад динамічного контенту

// Перевірка що сервер живий
app.get('/', (req, res) => res.json({ status: 'ProfMax сервер працює ✅' }));

// ─── ГЛОБАЛЬНА ОБРОБКА ПОМИЛОК ───────────────────────────────
// Якщо в будь-якому route трапиться throw або next(err) — потрапить сюди
app.use((err, req, res, next) => {
  console.error('❌ Помилка сервера:', err.message);

  if (err.code === '23514' && /^(Currency conversion required|Cannot add foreign currency)/.test(err.message || '')) {
    return res.status(409).json({ error: require('./routes/currency').CONVERSION_REQUIRED });
  }

  // Multer не ставить status у своїх помилках, тож завелике фото
  // діставало 500 і напис «Внутрішня помилка сервера». Людина при
  // цьому бачила поламаний застосунок замість простого «файл
  // завеликий» — і не мала жодної підказки, що робити далі.
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      error: 'Файл завеликий. Аватар і фото товару — до 5 МБ, прайс — до 25 МБ.',
    });
  }
  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    return res.status(400).json({ error: 'Надіслано файл у полі, якого сервер не чекав.' });
  }

  // Для 5xx — лише загальний текст. Доти клієнт отримував сирий текст
  // помилки бази: назви таблиць, колонок і обмежень. Подробиці лишаються
  // в журналі сервера (рядок console.error вище). Помилки 4xx свої тексти
  // зберігають — їх пишуть для людини навмисно.
  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    error: status >= 500 ? 'Внутрішня помилка сервера' : (err.message || 'Некоректний запит'),
  });
});

// ─── HTTP + WEBSOCKET ─────────────────────────────────────────
// Socket.IO навішується на той самий HTTP-сервер, що й Express —
// один порт, один процес. io доступний у роутах через req.app.get('io').
const httpServer = http.createServer(app);
const io = initChatSocket(httpServer, corsOptions);
app.set('io', io);

// Нагадування «через дві години замір». Тримаємо разом із запуском
// сервера: окремого процесу під планувальник у проєкті немає.
const { startVisitReminders } = require('./scheduler/visitReminders');
startVisitReminders({ pool });

// Події безпеки Cloudflare → Telegram (див. cloudflareWatch.js). Без
// CLOUDFLARE_API_TOKEN і CLOUDFLARE_ZONE_ID нічого не робить.
require('./cloudflareWatch').start();

httpServer.listen(PORT, process.env.HOST || '0.0.0.0', () => {
  console.log(`✅ ProfMax сервер запущений: http://localhost:${PORT}`);
});

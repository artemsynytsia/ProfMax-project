// ============================================================
//  sockets/chat.js — реалтайм-доставка повідомлень чату
//
//  REST (routes/chat.js) лишається єдиним джерелом правди — повідомлення
//  завжди спершу пишуться в БД через звичайний POST. Socket.IO тут лише
//  штовхає вже збережене повідомлення живим слухачам, замість того щоб
//  вони раз на кілька секунд самі перепитували сервер (polling).
//
//  Кімнати:
//    user:<role>:<id>  — особиста кімната кожного користувача
//    role:manager       — менеджери бачать усі розмови, тож сидять тут усі разом
// ============================================================

const cookie = require('cookie');
const { staffIsActive } = require('../middleware/auth');
const jwt    = require('jsonwebtoken');
const { Server } = require('socket.io');
const presence = require('./presence');
const { isCustomerBlocked } = require('../routes/customerAccess');

function userRoom(role, id) {
  return `user:${role}:${id}`;
}

function initChatSocket(httpServer, corsOptions) {
  const io = new Server(httpServer, { cors: corsOptions });

  // ─── Авторизація хендшейку тим самим JWT, що й REST (cookie "token") ──
  io.use(async (socket, next) => {
    try {
      const raw = socket.handshake.headers.cookie;
      const token = raw ? cookie.parse(raw).token : null;
      if (!token) return next(new Error('Не авторизований'));

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      // Вимкнений працівник не має й далі отримувати заявки й повідомлення
      // наживо — та сама перевірка, що в middleware/auth.js.
      if ((decoded.role === 'manager' || decoded.role === 'worker') && !(await staffIsActive(decoded.id))) {
        return next(new Error('Обліковий запис вимкнено'));
      }

      // Заблокованого не пускаємо навіть із чинним токеном: вкладка,
      // відкрита ДО блокування, інакше й далі отримувала б живі події
      // й лічилася в присутності. Кука сама собою не протухає.
      if (decoded.role === 'customer' && (await isCustomerBlocked(decoded.id))) {
        return next(new Error('Доступ обмежено'));
      }

      socket.user = decoded; // { id, role, first_name }
      next();
    } catch {
      next(new Error('Токен невалідний або термін дії вийшов'));
    }
  });

  io.on('connection', (socket) => {
    const { role, id } = socket.user;
    socket.join(userRoom(role, id));
    if (role === 'manager') socket.join('role:manager');

    // ── Присутність ──
    //
    // Рахуємо тут, а не окремим механізмом: з'єднання вже є, воно вже
    // впізнане, і його поява й зникнення — це рівно те, що означає
    // «людина в застосунку». Другий канал заради тих самих двох подій
    // був би дорожчим за сам показник.
    presence.join(socket.id, role, id);

    // Де саме людина — каже сама сторінка. Сервер маршруту браузера не
    // бачить, а різниця між «дивиться каталог» і «сидить у чаті» — це
    // весь сенс показника.
    socket.on('presence:where', (where) => presence.move(socket.id, where));

    socket.on('disconnect', () => presence.leave(socket.id));
  });

  // ── Живі числа менеджерам ──
  //
  // Присутність міняється щоразу, коли хтось відкрив або закрив
  // вкладку, тобто в контору з десятком клієнтів — десятки разів на
  // хвилину. Розсилати кожну таку зміну означало б смикати панель
  // безперервно, тому склеюємо їх у одну подію на секунду.
  //
  // У події немає самих чисел навмисно: панель перечитає їх запитом,
  // як і решту статистики. Інакше та сама відповідь складалася б у
  // двох місцях і розійшлася б із першої ж правки.
  let pending = null;
  presence.onChange(() => {
    if (pending) return;
    pending = setTimeout(() => {
      pending = null;
      io.to('role:manager').emit('presence:changed');
    }, 1000);
    // Таймер не тримає процес: живі числа не привід відкладати вихід.
    if (typeof pending.unref === 'function') pending.unref();
  });

  return io;
}

// Кімнати всіх, кого стосується цей тред
function roomsFor(thread) {
  const rooms = new Set(['role:manager']);
  if (thread.customer_id) rooms.add(userRoom('customer', thread.customer_id));
  if (thread.employee_id) rooms.add(userRoom('worker', thread.employee_id));
  return rooms;
}

// ─── Розіслати нове повідомлення учасникам треду ──────────────────────
// thread: рядок з chat_threads (customer_id, employee_id, thread_type)
function emitNewMessage(io, thread, message) {
  for (const room of roomsFor(thread)) {
    io.to(room).emit('chat:message', { threadId: thread.id, message });
  }
}

// ─── Змінене повідомлення ─────────────────────────────────────────────
// Окрема подія, а не повторний chat:message: приймач має замінити
// наявний рядок, а не додати ще один. Опитування сервера тут не
// допоможе — воно тягне лише повідомлення з id більшим за курсор.
function emitMessageUpdated(io, thread, message) {
  for (const room of roomsFor(thread)) {
    io.to(room).emit('chat:message-updated', { threadId: thread.id, message });
  }
}

// ─── Розмову прочитали ────────────────────────────────────────────────
//
// Окрема подія, бо змінилося не повідомлення, а стан розмови: приймач
// має пересунути напис «переглянуто», не чіпаючи саму стрічку.
//
// Надсилаємо обом сторонам, а не лише авторові повідомлень. Той, хто
// щойно прочитав, теж має оновити свій бік: він міг читати з другої
// вкладки або з телефона, і там напис лишився б старим.
function emitThreadRead(io, thread, payload) {
  for (const room of roomsFor(thread)) {
    io.to(room).emit('chat:read', { threadId: thread.id, ...payload });
  }
}

// ─── Видалене повідомлення ────────────────────────────────────────────
function emitMessageDeleted(io, thread, messageId) {
  for (const room of roomsFor(thread)) {
    io.to(room).emit('chat:message-deleted', { threadId: thread.id, messageId });
  }
}

// ─── Нова заявка — усім менеджерам ────────────────────────────────────
//
// Push і сокет тут не дублюють одне одного, а доповнюють: push будить
// того, хто застосунок закрив, сокет оновлює того, хто дивиться в
// панель просто зараз. Без сокета менеджер із відкритою панеллю
// дізнавався б про заявку лише перезавантаживши сторінку — а це саме
// той випадок, коли реакція потрібна за секунди.
//
// Кімната 'role:manager' уже існує для чату, і заявку беруть так само,
// як розмову: хто перший відкрив, той і веде.
function emitRequestCreated(io, payload) {
  if (!io) return;
  io.to('role:manager').emit('request:new', payload);
}

// ─── Зміна в заявці — її клієнтові ────────────────────────────────────
//
// Адресат тут конкретна людина, а не роль: підтвердження заміру
// стосується того, хто його замовив, і більше нікого.
function emitRequestUpdated(io, customerId, payload) {
  if (!io || !customerId) return;
  io.to(userRoom('customer', customerId)).emit('request:updated', payload);
}

// Чи є хоч одна відкрита вкладка цього користувача?
// Використовуємо, щоб не надсилати push тому, хто й так бачить чат.
async function isUserOnline(io, role, userId) {
  const sockets = await io.in(userRoom(role, userId)).fetchSockets();
  return sockets.length > 0;
}

module.exports = {
  initChatSocket,
  emitNewMessage,
  emitMessageUpdated,
  emitThreadRead,
  emitMessageDeleted,
  emitRequestCreated,
  emitRequestUpdated,
  isUserOnline,
  userRoom,
};

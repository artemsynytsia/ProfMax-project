// ============================================================
//  sockets/presence.js — хто зараз у застосунку
//
//  Четверта крапка статистики менеджера: онлайн, у чаті, оформлюють
//  заявку. Це єдиний показник панелі, який не можна дістати запитом до
//  бази — присутності там просто немає, і жодна таблиця її не пам'ятає.
//
//  Тому лічильник у ПАМ'ЯТІ процесу, а не таблиця. Присутність живе
//  рівно стільки, скільки відкрита вкладка: писати її в базу означало б
//  зберігати те, що застаріває за секунди, і потім вигадувати, коли
//  саме рядок «протух». Перезапуск сервера обнуляє картину — і це
//  правильно: після нього немає жодного з'єднання.
//
//  Рахуємо ЛЮДЕЙ, а не вкладки. Одна людина з телефоном і комп'ютером
//  поруч — це один онлайн, інакше двоє менеджерів у конторі
//  виглядали б як натовп.
//
//  Аутентифікація сокета вимагає токена (див. initChatSocket), тож сюди
//  потрапляють лише впізнані люди. Анонімний відвідувач каталогу в цю
//  статистику не входить — і сказати про це чесніше, ніж домальовувати
//  його з нізвідки.
// ============================================================

/**
 * Де саме людина зараз.
 *
 * Три значення, а не список сторінок: показник відповідає на питання
 * «чи потрібен я зараз комусь», і решта сторінок на нього відповідає
 * однаково — «людина просто дивиться».
 */
const WHERE = {
  CHAT: 'chat',
  REQUEST: 'request',
  APP: 'app',
};

const VALID_WHERE = new Set(Object.values(WHERE));

/** socket.id → { role, userId, where } */
const sockets = new Map();

/** Кого повідомляти про зміни. Підписник один — сам сокет-шар. */
const listeners = new Set();

/** Ключ людини. Роль обовʼязково: employee й customer нумеруються
    незалежно, і сам по собі id нічого не означає. */
const personKey = (role, userId) => `${role}:${userId}`;

function notify() {
  for (const listener of listeners) {
    try {
      listener(snapshot());
    } catch (err) {
      console.error('❌ Слухач присутності впав:', err.message);
    }
  }
}

/** Підписатися на зміни. Повертає функцію відписки. */
function onChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Нове з'єднання. Поки не сказали інакше — людина просто в застосунку. */
function join(socketId, role, userId) {
  sockets.set(socketId, { role, userId, where: WHERE.APP });
  notify();
}

/**
 * Людина перейшла на іншу сторінку.
 *
 * Мовчки ігноруємо невідоме значення: сюди приходить те, що надіслав
 * браузер, і завести з нього нову категорію в статистиці означало б
 * дати сторонньому коду малювати менеджеру що заманеться.
 */
function move(socketId, where) {
  const entry = sockets.get(socketId);
  if (!entry || !VALID_WHERE.has(where) || entry.where === where) return;
  entry.where = where;
  notify();
}

function leave(socketId) {
  if (sockets.delete(socketId)) notify();
}

/**
 * Зріз для діаграми.
 *
 * Частки, а не одне число: діаграма кругова, і «12 онлайн» лишило б її
 * суцільним кругом. Три сектори в сумі й дають онлайн.
 *
 * Людина рахується за НАЙВАЖЛИВІШИМ зі своїх вікон: відкритий чат
 * важить більше за каталог у сусідній вкладці, бо саме він означає, що
 * на тому кінці когось чекають.
 */
function snapshot() {
  const rank = { [WHERE.APP]: 0, [WHERE.REQUEST]: 1, [WHERE.CHAT]: 2 };
  const people = new Map();

  for (const { role, userId, where } of sockets.values()) {
    const key = personKey(role, userId);
    const known = people.get(key);
    if (!known || rank[where] > rank[known.where]) {
      people.set(key, { role, where });
    }
  }

  const counts = { chat: 0, request: 0, app: 0 };
  const roles = { customer: 0, manager: 0, worker: 0 };

  for (const { role, where } of people.values()) {
    counts[where] += 1;
    if (roles[role] !== undefined) roles[role] += 1;
  }

  return {
    online: people.size,
    chat: counts.chat,
    request: counts.request,
    /** Онлайн, але ні в чаті, ні в заявці — просто дивиться. */
    browsing: counts.app,
    roles,
  };
}

/**
 * Хто з цієї ролі зараз онлайн — від найзалученіших до решти.
 *
 * snapshot() віддає лише КІЛЬКОСТІ, і для діаграми цього досить. Але
 * чату треба знати саме особу: клієнт має бачити обличчя менеджера, з
 * яким говорить, а не безіменний значок.
 *
 * Порядок не випадковий. Першими йдуть ті, у кого відкритий сам чат:
 * якщо в застосунку двоє менеджерів, а в чаті лише один, відповість
 * майже напевно він.
 *
 * Одна людина може мати кілька вкладок; рахуємо її раз, за
 * найважливішим вікном — тим самим правилом, що й snapshot().
 */
function onlineByRole(role) {
  const rank = { [WHERE.APP]: 0, [WHERE.REQUEST]: 1, [WHERE.CHAT]: 2 };
  const best = new Map();

  for (const { role: r, userId, where } of sockets.values()) {
    if (r !== role || userId === undefined || userId === null) continue;
    const known = best.get(userId);
    if (known === undefined || rank[where] > rank[known]) best.set(userId, where);
  }

  return [...best.entries()]
    .sort((a, b) => rank[b[1]] - rank[a[1]])
    .map(([userId]) => userId);
}

module.exports = { WHERE, join, move, leave, snapshot, onChange, onlineByRole };

// ============================================================
//  routes/chatManager.js — обличчя менеджера в чаті
//
//  Клієнт пише «в підтримку», а відповідає жива людина. Доти в шапці
//  розмови не було нікого: аватарка бралася з customer_avatar або
//  worker_avatar, а для розмови клієнта з менеджером жодне з двох не
//  підходить. Виходило, що людина говорить із порожнім значком.
//
//  Правило вибору — три кроки, від найточнішого до запасного:
//
//    1. хто ВЖЕ веде цю розмову (chat_threads.employee_id). Якщо
//       менеджер відповів учора, він і лишається обличчям розмови,
//       навіть коли зараз офлайн: клієнт продовжує ту саму бесіду, а
//       не починає нову з незнайомцем;
//    2. хто з менеджерів ЗАРАЗ онлайн — першим той, у кого відкритий
//       сам чат (див. presence.onlineByRole);
//    3. менеджер за замовчуванням. Ним керує налаштування
//       default_manager_id у shop_setting, а якщо його не задали —
//       найперший активний менеджер за id.
//
//  Чому саме налаштування, а не логін у коді. Логіни в базі міняють
//  руками: «DemianTkachyk» уже ставав «DemianTkachuk». Код, прив'язаний
//  до рядка логіна, після такої правки мовчки перестав би знаходити
//  людину — і клієнт знову дивився б у порожнечу.
// ============================================================

const presence = require('../sockets/presence');

/** Поля, які потрібні шапці розмови, і жодного зайвого. */
const MANAGER_FIELDS = 'id, full_name, avatar_url';

async function activeManagerById(db, id) {
  if (!id) return null;
  const { rows } = await db.query(
    `SELECT ${MANAGER_FIELDS} FROM employee
      WHERE id = $1 AND role = 'manager' AND is_active = TRUE`,
    [id],
  );
  return rows[0] ?? null;
}

/**
 * Менеджер за замовчуванням.
 *
 * Спершу налаштування, потім найперший за id. Другий крок важливий:
 * без нього свіжа база без налаштувань лишила б чат зовсім без
 * обличчя, а це саме той випадок, який ця функція має закривати.
 */
async function defaultManager(db) {
  const { rows: setting } = await db.query(
    `SELECT value FROM shop_setting WHERE key = 'default_manager_id'`,
  );
  const configured = Number(setting[0]?.value);
  if (Number.isInteger(configured)) {
    const found = await activeManagerById(db, configured);
    if (found) return found;
  }

  const { rows } = await db.query(
    `SELECT ${MANAGER_FIELDS} FROM employee
      WHERE role = 'manager' AND is_active = TRUE
      ORDER BY id LIMIT 1`,
  );
  return rows[0] ?? null;
}

/**
 * Кого показати клієнтові як співрозмовника.
 *
 * @param {{query: Function}} db          пул або клієнт транзакції
 * @param {{employee_id?: number|null}} thread розмова; може бути й null
 * @returns {Promise<{id:number, full_name:string, avatar_url:string|null, online:boolean}|null>}
 */
async function resolveChatManager(db, thread) {
  const online = presence.onlineByRole('manager');
  const isOnline = (id) => online.includes(id);

  // 1. Той, хто вже веде розмову.
  const assigned = await activeManagerById(db, thread?.employee_id);
  if (assigned) return { ...assigned, online: isOnline(assigned.id) };

  // 2. Будь-хто з тих, хто зараз на місці.
  for (const id of online) {
    const found = await activeManagerById(db, id);
    if (found) return { ...found, online: true };
  }

  // 3. Запасний варіант — щоб порожнього значка не було ніколи.
  const fallback = await defaultManager(db);
  return fallback ? { ...fallback, online: false } : null;
}

module.exports = { resolveChatManager, defaultManager };

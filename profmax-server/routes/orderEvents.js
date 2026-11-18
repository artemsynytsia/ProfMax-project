// ============================================================
//  routes/orderEvents.js — журнал подій замовлення
//
//  Одне місце, де записано, ЩО взагалі може статися із замовленням.
//  Саме тому kind у базі текст, а не ENUM: додати крок має бути
//  правкою цього файлу, а не міграцією.
//
//  Записувати подію — не те саме, що міняти статус. Статус відповідає
//  на питання «де замовлення зараз», журнал — «як воно туди дійшло».
//  Перше потрібне картці, друге — таймлайну й сповіщенням.
// ============================================================

/**
 * Види подій.
 *
 * Значення дублюють ключ навмисно: у базі лежить саме рядок, і читати
 * SQL-вибірку з 'measure_on_way' простіше, ніж із числового коду.
 */
const EVENT = {
  // ── Замір ──
  MEASURE_ON_WAY: 'measure_on_way',
  MEASURE_DONE: 'measure_done',

  // ── Прорахунок ──
  // Суму називає майстер після заміру або менеджер у розмові. Обидва
  // пишуть в одні й ті самі поля замовлення, тож саме журнал і
  // відповідає, хто назвав останнім.
  QUOTE_SET: 'quote_set',

  /** Розміри, зняті на місці. Пише майстер, іноді уточнює менеджер —
   *  поле одне, тож саме журнал і відповідає, хто вписав останнім. */
  SIZES_SET: 'sizes_set',

  // ── Виробництво ──
  PRODUCTION_STARTED: 'production_started',
  PRODUCTION_DONE: 'production_done',

  // ── Видача ──
  // Самовивіз — рідкісний, але не виняток: клієнт забирає зі складу, і
  // заявки на монтаж не створюється взагалі.
  PICKUP_CHOSEN: 'pickup_chosen',
  /** Монтаж заведено автоматично, коли виріб став готовий. */
  INSTALL_CREATED: 'install_created',
  INSTALL_ON_WAY: 'install_on_way',
  INSTALL_DONE: 'install_done',

  /** Замовлення закрите: клієнт отримав виріб. Останній крок шляху —
   *  без нього журнал обривався на «виробництво завершено», хоч на
   *  екрані клієнта вже стояло «Замовлення виконано». */
  DELIVERED: 'delivered',

  CANCELLED: 'cancelled',

  /** Нагадування «через дві години замір» — щоб не надіслати двічі. */
  REMINDER_SENT: 'reminder_sent',
};

const KINDS = new Set(Object.values(EVENT));

/**
 * Записати подію.
 *
 * Помилка тут НЕ повинна валити дію: сама дія вже виконана й збережена,
 * а незаписана позначка в журналі — це втрачений рядок історії, не
 * втрачені гроші. Тому ковтаємо й логуємо.
 *
 * @param {import('pg').PoolClient|import('pg').Pool} db  пул або клієнт
 *   усередині транзакції — обидва мають .query
 * @param {object} event
 */
async function logEvent(db, { orderId, kind, actorRole, actorId = null, payload = {} }) {
  if (!KINDS.has(kind)) {
    // Друкарська помилка в назві події тихо створила б у журналі
    // сміттєвий рядок, який ніхто ніколи не прочитає.
    console.error('❌ Невідомий вид події замовлення:', kind);
    return null;
  }

  try {
    const { rows } = await db.query(
      `INSERT INTO order_event (order_id, kind, actor_role, actor_id, payload)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, kind, actor_role, actor_id, payload, created_at`,
      [orderId, kind, actorRole, actorId, payload],
    );
    return rows[0];
  } catch (err) {
    console.error('❌ Подію замовлення не записано:', err.message);
    return null;
  }
}

/** Історія замовлення в порядку часу. */
async function listEvents(db, orderId) {
  const { rows } = await db.query(
    `SELECT e.id, e.kind, e.actor_role, e.actor_id, e.payload, e.created_at,
            -- Ім'я потрібне клієнтові в таймлайні: «майстер Іван виїхав»
            -- читається інакше, ніж «виїхав».
            emp.full_name AS actor_name
       FROM order_event e
       LEFT JOIN employee emp
              ON emp.id = e.actor_id AND e.actor_role <> 'customer'
      WHERE e.order_id = $1
      ORDER BY e.created_at`,
    [orderId],
  );
  return rows;
}

/** Чи була вже подія такого виду. Потрібно нагадуванням і перевіркам. */
async function hasEvent(db, orderId, kind) {
  const { rows } = await db.query(
    'SELECT 1 FROM order_event WHERE order_id = $1 AND kind = $2 LIMIT 1',
    [orderId, kind],
  );
  return rows.length > 0;
}

module.exports = { EVENT, KINDS, logEvent, listEvents, hasEvent };

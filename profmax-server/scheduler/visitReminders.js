// ============================================================
//  visitReminders.js — «через дві години замір»
//
//  Планувальника в проєкті немає, а заводити cron заради одного
//  нагадування дорожче за сам setInterval при старті процесу.
//
//  Прапорець «уже нагадали» — подія reminder_sent у журналі замовлення,
//  а не колонка: журнал уже існує, константа вже оголошена, і окреме
//  поле стало б четвертим місцем, де зберігається те саме.
// ============================================================

const { EVENT, logEvent, hasEvent } = require('../routes/orderEvents');
const { sendToUser } = require('../push');
const { visitReminder } = require('../pushPayloads');

/** Крок планувальника. Він же ширина вікна — див. reminderWindow. */
const STEP_MS = 15 * 60 * 1000;

/** За скільки до виїзду попереджаємо. */
const LEAD_MS = 2 * 60 * 60 * 1000;

/**
 * Вікно вибірки на цей прохід.
 *
 * Ширина дорівнює кроку навмисно: вікна сусідніх проходів стикаються
 * краями, тож жоден виїзд не проскочить між ними й жоден не потрапить
 * у вибірку двічі.
 */
function reminderWindow(now = new Date()) {
  const from = new Date(now.getTime() + LEAD_MS);
  return { from, to: new Date(from.getTime() + STEP_MS) };
}

/** Виїзди, до яких лишилося рівно дві години. */
async function findDueVisits(db, now = new Date()) {
  const { from, to } = reminderWindow(now);
  const { rows } = await db.query(
    `SELECT o.id, o.employee_id,
            COALESCE(mr.scheduled_at, ir.scheduled_at) AS scheduled_at,
            COALESCE(mr.address, ir.address)           AS address,
            (ir.id IS NOT NULL)                        AS is_installation
       FROM "order" o
       LEFT JOIN measurement_request mr  ON mr.order_id = o.id
       LEFT JOIN installation_request ir ON ir.order_id = o.id
      WHERE o.employee_id IS NOT NULL
        AND o.status <> 'cancelled'
        AND COALESCE(mr.status, ir.status) <> 'completed'
        AND COALESCE(mr.scheduled_at, ir.scheduled_at) >= $1
        AND COALESCE(mr.scheduled_at, ir.scheduled_at) <  $2`,
    [from, to],
  );
  return rows;
}

/** Запустити нагадування. Повертає функцію зупинки. */
function startVisitReminders({ pool }) {
  const tick = async () => {
    try {
      for (const visit of await findDueVisits(pool)) {
        // Перевіряємо ПЕРЕД надсиланням: процес міг перезапуститися
        // всередині того самого вікна, і тоді прохід повторюється.
        if (await hasEvent(pool, visit.id, EVENT.REMINDER_SENT)) continue;

        await sendToUser('worker', visit.employee_id, visitReminder(visit));
        await logEvent(pool, {
          orderId: visit.id,
          kind: EVENT.REMINDER_SENT,
          actorRole: 'system',
        });
      }
    } catch (err) {
      console.error('❌ Нагадування про виїзд не пішли:', err.message);
    }
  };

  const timer = setInterval(tick, STEP_MS);
  // unref, щоб таймер не тримав процес живим сам по собі.
  timer.unref?.();
  return () => clearInterval(timer);
}

module.exports = { reminderWindow, findDueVisits, startVisitReminders, STEP_MS, LEAD_MS };

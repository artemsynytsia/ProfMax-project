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

// `../routes/orderEvents` тягне тільки визначення подій — бази не чіпає,
// тож лишається зверху. А от `../push` і `../pushPayloads` через нього
// одразу тягнуть підключення до бази (`./db` пробує конектитись при
// require). Якщо тягнути їх тут, `node --test` на цьому файлі — де
// перевіряється чиста функція `reminderWindow` — чекає ще ~60 секунд на
// невдалу автентифікацію. Тому обидва require переїхали всередину
// `startVisitReminders`, де вони й насправді потрібні: Node кешує
// модуль, тож повторний require нічого не коштує.
const { EVENT, logEvent, hasEvent } = require('../routes/orderEvents');

/** Крок планувальника. */
const STEP_MS = 15 * 60 * 1000;

/** За скільки до виїзду попереджаємо. */
const LEAD_MS = 2 * 60 * 60 * 1000;

/**
 * Вікно вибірки на цей прохід.
 *
 * Свідомо ширше за крок і з запасом назад: вікна сусідніх проходів
 * ПЕРЕКРИВАЮТЬСЯ. Стикові краї виглядали надійно лише на папері —
 * setInterval не гарантує точного кроку, і будь-яка затримка проходу
 * лишала між вікнами щілину, з якої виїзд уже не діставався ніколи.
 *
 * Ціна перекриття — нуль: той самий виїзд потрапляє у вибірку двічі,
 * але подія reminder_sent не дає надіслати push удруге. Втратити
 * нагадування дорожче, ніж вибрати зайвий рядок.
 */
function reminderWindow(now = new Date()) {
  const lead = now.getTime() + LEAD_MS;
  return { from: new Date(lead - STEP_MS), to: new Date(lead + STEP_MS) };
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

/**
 * Один прохід нагадувань.
 *
 * Винесений із таймера окремо навмисно: інакше перевірити його можна
 * було б лише чеканням чверті години, а «чому не прийшло сповіщення» —
 * питання, на яке відповідають зараз.
 */
async function runReminderPass({ pool }) {
  // Див. коментар зверху файлу: require тут, а не на верхньому рівні
  // модуля, щоб імпорт чистої функції reminderWindow не тягнув за собою
  // підключення до бази.
  const { sendToUser } = require('../push');
  const { visitReminder } = require('../pushPayloads');

  const tick = async () => {
    // Падіння самого запиту — це втрачений увесь прохід, тут ловити
    // нема що: без списку виїздів обробляти нічого.
    let visits;
    try {
      visits = await findDueVisits(pool);
    } catch (err) {
      console.error('❌ Вибірку виїздів на нагадування не отримано:', err.message);
      return;
    }

    for (const visit of visits) {
      try {
        // Перевіряємо ПЕРЕД надсиланням: процес міг перезапуститися
        // всередині того самого вікна, і тоді прохід повторюється.
        if (await hasEvent(pool, visit.id, EVENT.REMINDER_SENT)) continue;

        await sendToUser('worker', visit.employee_id, visitReminder(visit));
        await logEvent(pool, {
          orderId: visit.id,
          kind: EVENT.REMINDER_SENT,
          actorRole: 'system',
        });
      } catch (err) {
        // try/catch НАВКОЛО ОДНОГО виїзду навмисно: майстри не мають
        // залежати один від одного. Якщо впаде один push, решта
        // проходу однаково дійде до своїх адресатів, а не зникне мовчки
        // до наступного вікна (яке цей виїзд уже не побачить).
        console.error(`❌ Нагадування про виїзд ${visit.id} не пішло:`, err.message);
      }
    }
  };

  await tick();
}

/** Запустити нагадування за розкладом. Повертає функцію зупинки. */
function startVisitReminders({ pool }) {
  const timer = setInterval(() => {
    runReminderPass({ pool }).catch((err) =>
      console.error('❌ Прохід нагадувань упав:', err.message),
    );
  }, STEP_MS);
  // unref, щоб таймер не тримав процес живим сам по собі.
  timer.unref?.();
  return () => clearInterval(timer);
}

module.exports = {
  reminderWindow,
  findDueVisits,
  runReminderPass,
  startVisitReminders,
  STEP_MS,
  LEAD_MS,
};

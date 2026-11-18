// ============================================================
//  routes/chat.js — чат (клієнт ↔ робітник/менеджер, менеджер ↔ робітник)
//
//  Побудовано на реальній схемі БД:
//    chat_threads(id, customer_id, order_id, thread_type, status, employee_id)
//    chat_message(id, thread_id, sender_id, sender_role, message, created_at)
//
//  thread_type: 'order'   — прив'язаний до конкретного замовлення/заміру
//               'support' — загальна підтримка клієнта (без замовлення)
//               'internal'— робітник ↔ менеджер, без клієнта
//
//  GET    /api/chat/threads                        — мої розмови (менеджеру — ВСІ)
//  POST   /api/chat/threads                        — знайти або створити тред
//  GET    /api/chat/threads/:id/messages           — повідомлення треду
//  POST   /api/chat/threads/:id/messages           — надіслати повідомлення
//  PATCH  /api/chat/threads/:id/messages/:msgId    — змінити своє повідомлення
//  DELETE /api/chat/threads/:id/messages/:msgId    — видалити своє повідомлення
// ============================================================

const router = require('express').Router();
const fs     = require('fs');
const path   = require('path');
const pool   = require('../db');
const auth   = require('../middleware/auth');
const { requireUnblockedCustomer } = require('./customerAccess');
const { attachmentKind, attachmentName, singleAttachment } = require('../middleware/uploadChat');
const attachmentRateLimit = require('../middleware/attachmentRateLimit');
const { resolveChatManager } = require('./chatManager');
const { recordUpload } = require('../middleware/attachmentRateLimit');
const {
  emitNewMessage,
  emitMessageUpdated,
  emitThreadRead,
  emitMessageDeleted,
  isUserOnline,
} = require('../sockets/chat');
const { sendToUser } = require('../push');

// ─── Перевірка доступу користувача до треду ───────────────────
async function loadThreadWithAccess(threadId, user) {
  const { rows } = await pool.query(`SELECT * FROM chat_threads WHERE id = $1`, [threadId]);
  if (!rows.length) return { thread: null, allowed: false };
  const thread = rows[0];

  if (user.role === 'manager') return { thread, allowed: true };

  if (user.role === 'customer') {
    return { thread, allowed: thread.customer_id === user.id };
  }

  if (user.role === 'worker') {
    if (thread.employee_id === user.id) return { thread, allowed: true };
    if (thread.order_id) {
      const { rows: orderRows } = await pool.query(
        `SELECT 1 FROM "order" WHERE id = $1 AND employee_id = $2`,
        [thread.order_id, user.id]
      );
      return { thread, allowed: orderRows.length > 0 };
    }
    return { thread, allowed: false };
  }

  return { thread, allowed: false };
}

// ─── ОБЛИЧЧЯ МЕНЕДЖЕРА ДЛЯ ГОСТЯ ───────────────────────────────
//
// GET /api/chat/manager — без входу.
//
// /threads віддає менеджера лише тому, в кого розмова вже є. Гість, який
// ще нічого не написав, бачив у вкладці безликий значок «Менеджер», хоча
// відповідати йому буде та сама жива людина. Вибір той самий, що в
// chatManager.js, лише без розмови: хто зараз онлайн, інакше менеджер
// за замовчуванням. Віддаємо тільки ім'я, фото й «онлайн» — id
// співробітника стороннім ні до чого.
router.get('/manager', async (req, res, next) => {
  try {
    const manager = await resolveChatManager(pool, null);
    res.set('Cache-Control', 'no-store');
    res.json(
      manager
        ? { full_name: manager.full_name, avatar_url: manager.avatar_url, online: manager.online }
        : null,
    );
  } catch (err) {
    next(err);
  }
});

// ─── СПИСОК МОЇХ РОЗМОВ ────────────────────────────────────────
// customer — свої треди; worker — внутрішні + по своїх замовленнях; manager — усі
router.get('/threads', auth, async (req, res, next) => {
  try {
    const { role, id } = req.user;
    let where  = '';
    let params = [];

    if (role === 'customer') {
      where  = 'WHERE t.customer_id = $1';
      params = [id];
    } else if (role === 'worker') {
      where  = `WHERE t.employee_id = $1 OR t.order_id IN (SELECT id FROM "order" WHERE employee_id = $1)`;
      params = [id];
    }
    // manager — без WHERE, бачить усі розмови

    const { rows } = await pool.query(
      `SELECT
         t.id, t.customer_id, t.order_id, t.thread_type, t.status, t.employee_id,
         -- Час, до якого дочитала кожна сторона. Звідси клієнт рахує
         -- «переглянуто», не питаючи сервер про кожне повідомлення.
         t.customer_read_at, t.employee_read_at,
         -- CONCAT_WS, а не «||»: у SQL NULL || щось дає NULL, а прізвища
         -- в гостя немає ніколи — воно заповнюється лише при реєстрації.
         -- Через це ім'я зникало цілком, і менеджер бачив у списку розмов
         -- голий номер замість людини. Та сама пастка вже траплялася в
         -- routes/manager.js, там її описано докладніше.
         NULLIF(TRIM(CONCAT_WS(' ', c.first_name, c.last_name)), '') AS customer_name,
         c.phone AS customer_phone,
         -- Аватарки обох боків. Рядок без обличчя відрізняється від
         -- сусіднього лише написом, і потрібну розмову доводиться
         -- ЧИТАТИ, а не впізнавати поглядом.
         c.avatar_url AS customer_avatar,
         -- Стан клієнта: розмова із заблокованим лишається в списку —
         -- це історія, — але писати в неї вже нема кому, і сказати про
         -- це має сам рядок, а не мовчазна помилка при надсиланні.
         c.blocked_at    AS customer_blocked_at,
         c.anonymized_at AS customer_anonymized_at,
         -- Ім'я МАЙСТРА для внутрішніх розмов. Без нього тред без
         -- клієнта підписувався «Розмова #12» — менеджер бачив номер
         -- рядка замість людини, з якою говорить.
         e.full_name  AS worker_name,
         e.avatar_url AS worker_avatar,
         lm.message      AS last_message,
         lm.created_at   AS last_message_at,
         lm.sender_role  AS last_sender_role
       FROM chat_threads t
       LEFT JOIN customer c ON c.id = t.customer_id
       LEFT JOIN employee e ON e.id = t.employee_id
       LEFT JOIN LATERAL (
         SELECT message, created_at, sender_role
         FROM chat_message
         WHERE thread_id = t.id
         ORDER BY created_at DESC
         LIMIT 1
       ) lm ON true
       ${where}
       ORDER BY lm.created_at DESC NULLS LAST`,
      params
    );

    // Обличчя менеджера — тільки для клієнта.
    //
    // Менеджерові й майстрові воно ні до чого: перший бачить у списку
    // клієнтів, другий говорить із менеджером у власному треді.
    // Підставляти їм ще одну аватарку означало б плутати того, хто
    // пише, з тим, кому пишуть.
    //
    // Ходимо в базу один раз на всі розмови, а не на кожну: у клієнта
    // тредів одиниці, менеджер у них той самий, і повторний запит на
    // кожен рядок був би платою ні за що.
    if (role === 'customer' && rows.length) {
      const assigned = rows.find((t) => t.employee_id) ?? rows[0];
      const manager = await resolveChatManager(pool, assigned);
      for (const row of rows) row.manager = manager;
    }

    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// ─── ПОЗНАЧИТИ РОЗМОВУ ПРОЧИТАНОЮ ───────────────────────────────
//
// POST /api/chat/threads/:threadId/read
//
// Час пишемо на розмову, а не на кожне повідомлення: сторін тут дві й
// читають вони підряд, тож достатньо знати, до якої миті дочитала
// кожна. «Переглянуто» стає порівнянням часу — без запису на кожне
// повідомлення при кожному відкритті чату.
//
// Менеджер і майстер діляться одним стовпцем employee_read_at: у
// розмові вони ніколи не стоять по різні боки — клієнтові відповідає
// або один, або другий, і для клієнта це однаково «мене прочитали».
router.post('/threads/:threadId/read', auth, async (req, res, next) => {
  try {
    const threadId = Number(req.params.threadId);
    const { thread, allowed } = await loadThreadWithAccess(threadId, req.user);

    if (!thread) return res.status(404).json({ error: 'Розмову не знайдено' });
    if (!allowed) return res.status(403).json({ error: 'Немає доступу до цієї розмови' });

    const column = req.user.role === 'customer' ? 'customer_read_at' : 'employee_read_at';

    // GREATEST, а не просто NOW(): дві вкладки закривають чат у різному
    // порядку, і та, що відповіла пізніше, могла б відкотити позначку
    // назад. Час прочитання рухається тільки вперед.
    const { rows } = await pool.query(
      `UPDATE chat_threads
          SET ${column} = GREATEST(COALESCE(${column}, to_timestamp(0)), NOW())
        WHERE id = $1
        RETURNING customer_read_at, employee_read_at`,
      [threadId],
    );

    const io = req.app.get('io');
    if (io) {
      emitThreadRead(io, thread, {
        role: req.user.role === 'customer' ? 'customer' : 'employee',
        customer_read_at: rows[0].customer_read_at,
        employee_read_at: rows[0].employee_read_at,
      });
    }

    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── ЗНАЙТИ АБО СТВОРИТИ ТРЕД ───────────────────────────────────
// customer: { orderId? } — з orderId шукає/створює 'order'-тред, без — 'support'
// worker:   { orderId? } — з orderId тред по замовленню, без — 'internal' (з менеджером)
// manager новий тред не створює — заходить у вже існуючі
router.post('/threads', auth, async (req, res, next) => {
  try {
    const { role, id } = req.user;
    const { orderId } = req.body;

    if (role === 'customer') {
      if (orderId) {
        const { rows: orderCheck } = await pool.query(
          `SELECT id FROM "order" WHERE id = $1 AND customer_id = $2`, [orderId, id]
        );
        if (!orderCheck.length) return res.status(403).json({ error: 'Це не ваше замовлення' });

        const { rows } = await pool.query(
          `SELECT id FROM chat_threads WHERE customer_id = $1 AND order_id = $2 AND thread_type = 'order'`,
          [id, orderId]
        );
        if (rows.length) return res.json({ threadId: rows[0].id });

        // employee_id беремо із самого замовлення, а не лишаємо порожнім.
        //
        // Саме за цим полем sockets/chat.js будує кімнату майстра
        // (roomsFor), і за ним же нижче вирішується, кому слати push.
        // Тред без нього означав, що майстер не отримує ані живих
        // повідомлень, ані сповіщень — те, що виглядало як «у майстра в
        // чаті немає сокета».
        //
        // Підзапит, а не окремий SELECT: замовлення могло ще не мати
        // призначеного майстра, і тоді тут чесно лишиться NULL.
        const { rows: created } = await pool.query(
          `INSERT INTO chat_threads (customer_id, order_id, employee_id, thread_type, status)
           VALUES ($1, $2, (SELECT employee_id FROM "order" WHERE id = $2), 'order', 'open')
           RETURNING id`,
          [id, orderId]
        );
        return res.json({ threadId: created[0].id });
      }

      const { rows } = await pool.query(
        `SELECT id FROM chat_threads
         WHERE customer_id = $1 AND order_id IS NULL AND thread_type = 'support' AND status = 'open'`,
        [id]
      );
      if (rows.length) return res.json({ threadId: rows[0].id });

      const { rows: created } = await pool.query(
        `INSERT INTO chat_threads (customer_id, thread_type, status)
         VALUES ($1, 'support', 'open') RETURNING id`,
        [id]
      );
      return res.json({ threadId: created[0].id });
    }

    if (role === 'worker') {
      if (orderId) {
        const { rows: orderCheck } = await pool.query(
          `SELECT customer_id FROM "order" WHERE id = $1 AND employee_id = $2`, [orderId, id]
        );
        if (!orderCheck.length) return res.status(403).json({ error: 'Ви не призначені на це замовлення' });

        const { rows } = await pool.query(
          `SELECT id FROM chat_threads WHERE order_id = $1 AND thread_type = 'order'`, [orderId]
        );
        if (rows.length) return res.json({ threadId: rows[0].id });

        // Той самий employee_id, що й у гілці клієнта вище, і з тієї
        // самої причини. Тут його навіть не треба шукати: майстра щойно
        // звірили із замовленням у запиті вище, це він і є.
        const { rows: created } = await pool.query(
          `INSERT INTO chat_threads (customer_id, order_id, employee_id, thread_type, status)
           VALUES ($1, $2, $3, 'order', 'open') RETURNING id`,
          [orderCheck[0].customer_id, orderId, id]
        );
        return res.json({ threadId: created[0].id });
      }

      const { rows } = await pool.query(
        `SELECT id FROM chat_threads WHERE employee_id = $1 AND thread_type = 'internal' AND status = 'open'`,
        [id]
      );
      if (rows.length) return res.json({ threadId: rows[0].id });

      const { rows: created } = await pool.query(
        `INSERT INTO chat_threads (employee_id, thread_type, status)
         VALUES ($1, 'internal', 'open') RETURNING id`,
        [id]
      );
      return res.json({ threadId: created[0].id });
    }

    res.status(403).json({ error: 'Менеджер не створює нові розмови — лише переглядає існуючі' });
  } catch (err) {
    next(err);
  }
});

// ─── ОТРИМАТИ ПОВІДОМЛЕННЯ ──────────────────────────────────────
router.get('/threads/:threadId/messages', auth, async (req, res, next) => {
  try {
    const { threadId } = req.params;
    const afterId = req.query.after || 0;

    const { thread, allowed } = await loadThreadWithAccess(threadId, req.user);
    if (!thread) return res.status(404).json({ error: 'Розмову не знайдено' });
    if (!allowed) return res.status(403).json({ error: 'Доступ заборонено' });

    const { rows } = await pool.query(
      `SELECT id, sender_id, sender_role, message, created_at,
              attachment_url, attachment_type, attachment_name, edited_at
       FROM chat_message
       WHERE thread_id = $1 AND id > $2
       ORDER BY created_at ASC`,
      [threadId, afterId]
    );

    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// ─── Спільна перевірка для редагування та видалення ─────────────────
// Правити й видаляти можна лише СВОЄ повідомлення. Менеджер має доступ
// до всіх розмов, але це право читати чужу переписку, а не переписувати
// її — інакше в клієнта не було б жодної гарантії, що показане на
// екрані сказав саме він.
async function loadOwnMessage(threadId, messageId, user) {
  const { thread, allowed } = await loadThreadWithAccess(threadId, user);
  if (!thread) return { error: { status: 404, message: 'Розмову не знайдено' } };
  if (!allowed) return { error: { status: 403, message: 'Доступ заборонено' } };

  const { rows } = await pool.query(
    `SELECT * FROM chat_message WHERE id = $1 AND thread_id = $2`,
    [messageId, threadId]
  );
  if (!rows.length) return { error: { status: 404, message: 'Повідомлення не знайдено' } };

  const message = rows[0];
  const isAuthor = message.sender_id === user.id && message.sender_role === user.role;
  if (!isAuthor) return { error: { status: 403, message: 'Можна змінювати лише власні повідомлення' } };

  return { thread, message };
}

// ─── РЕДАГУВАТИ ПОВІДОМЛЕННЯ ────────────────────────────────────────
router.patch('/threads/:threadId/messages/:messageId', auth, async (req, res, next) => {
  try {
    const { threadId, messageId } = req.params;
    const text = req.body?.message?.trim() || '';

    const { thread, message, error } = await loadOwnMessage(threadId, messageId, req.user);
    if (error) return res.status(error.status).json({ error: error.message });

    // Текст можна прибрати повністю лише коли лишається вкладення —
    // те саме правило, що й у CHECK на рівні бази.
    if (!text && !message.attachment_url) {
      return res.status(400).json({ error: 'Повідомлення не може бути порожнім' });
    }

    const { rows } = await pool.query(
      `UPDATE chat_message
       SET message = $1, edited_at = now()
       WHERE id = $2
       RETURNING id, sender_id, sender_role, message, created_at,
                 attachment_url, attachment_type, attachment_name, edited_at`,
      [text, messageId]
    );

    const io = req.app.get('io');
    if (io) emitMessageUpdated(io, thread, rows[0]);

    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── ВИДАЛИТИ ПОВІДОМЛЕННЯ ──────────────────────────────────────────
router.delete('/threads/:threadId/messages/:messageId', auth, async (req, res, next) => {
  try {
    const { threadId, messageId } = req.params;

    const { thread, message, error } = await loadOwnMessage(threadId, messageId, req.user);
    if (error) return res.status(error.status).json({ error: error.message });

    await pool.query('DELETE FROM chat_message WHERE id = $1', [messageId]);

    // Файл теж прибираємо: інакше на диску назавжди лишалося б відео,
    // на яке вже ніщо не посилається.
    if (message.attachment_url) {
      const filePath = path.join(__dirname, '..', message.attachment_url.replace(/^\//, ''));
      fs.promises.unlink(filePath).catch((err) => {
        // Немає файлу — не привід валити видалення повідомлення
        if (err.code !== 'ENOENT') console.error('❌ Не вдалося видалити вкладення:', err.message);
      });
    }

    const io = req.app.get('io');
    if (io) emitMessageDeleted(io, thread, Number(messageId));

    res.json({ id: Number(messageId) });
  } catch (err) {
    next(err);
  }
});

// ─── Push тим учасникам, яких немає онлайн ──────────────────────
// Сокет уже доставив повідомлення всім, у кого відкритий застосунок.
// Push потрібен лише для тих, хто його закрив — інакше людина отримає
// і сповіщення в системі, і те саме повідомлення на екрані.
async function notifyOfflineParticipants(io, thread, message, sender) {
  const senderName = sender.first_name || 'ProfMax';

  // Вкладення можна надіслати без підпису, і тоді message порожній —
  // у сповіщенні замість пустого рядка показуємо, що саме прийшло.
  const ATTACHMENT_LABEL = { image: '📷 Фото', video: '🎥 Відео' };
  const text = message.message?.trim()
    || ATTACHMENT_LABEL[message.attachment_type]
    // Документ називаємо на ім'я: «Вкладення» на замкненому екрані не
    // відрізнити від будь-якого іншого, а «Замір Головна 10.pdf» —
    // уже відповідь на питання «що прийшло».
    || (message.attachment_name ? `📎 ${message.attachment_name}` : null)
    || 'Вкладення';

  const payload = {
    title: `Нове повідомлення від ${senderName}`,
    body: text.length > 120 ? `${text.slice(0, 117)}...` : text,
    url: '/chat',
  };

  // Кому це повідомлення адресоване: клієнт треду, призначений працівник
  // і менеджери. Автора виключаємо.
  const recipients = [];
  if (thread.customer_id) recipients.push({ role: 'customer', id: thread.customer_id });
  if (thread.employee_id) recipients.push({ role: 'worker', id: thread.employee_id });

  const { rows: managers } = await pool.query(
    "SELECT id FROM employee WHERE role = 'manager' AND is_active = TRUE",
  );
  managers.forEach((m) => recipients.push({ role: 'manager', id: m.id }));

  await Promise.all(
    recipients.map(async ({ role, id }) => {
      if (role === sender.role && id === sender.id) return;
      if (await isUserOnline(io, role, id)) return;
      await sendToUser(role, id, payload);
    }),
  );
}

// ─── НАДІСЛАТИ ПОВІДОМЛЕННЯ ─────────────────────────────────────
// uploadChat.single проходить і для звичайного JSON — без multipart він
// просто нічого не робить, тому окремого маршруту під текст не треба.
// Порядок middleware важливий: auth дає req.user, ліміт спирається на
// нього і відмовляє ще до запису файлу, і аж потім multer пише на диск.
// requireUnblockedCustomer ПЕРЕД завантаженням файлу: інакше вкладення
// заблокованого встигало б лягти на диск, і тільки потім ми відмовляли.
router.post('/threads/:threadId/messages', auth, requireUnblockedCustomer, attachmentRateLimit, singleAttachment, async (req, res, next) => {
  try {
    const { threadId } = req.params;
    const { message } = req.body;

    const text = message?.trim() || '';
    // Порожнє повідомлення без файлу — нічого надсилати. З файлом підпис
    // не обов'язковий: фото саме по собі вже зміст.
    if (!text && !req.file) {
      return res.status(400).json({ error: 'Повідомлення не може бути порожнім' });
    }

    const { thread, allowed } = await loadThreadWithAccess(threadId, req.user);
    if (!thread) return res.status(404).json({ error: 'Розмову не знайдено' });
    if (!allowed) return res.status(403).json({ error: 'Доступ заборонено' });

    const attachmentUrl = req.file ? `/uploads/chat/${req.file.filename}` : null;
    const attachmentType = req.file ? attachmentKind(req.file.mimetype) : null;
    // Назва потрібна документам: фото показує себе саме, а pdf від
    // сусіднього pdf відрізняє тільки ім'я. Зберігаємо для всіх —
    // розрізняти тут два випадки дорожче, ніж один зайвий рядок.
    const attachmentTitle = req.file ? attachmentName(req.file.originalname) : null;

    const { rows } = await pool.query(
      `INSERT INTO chat_message
         (thread_id, sender_id, sender_role, message, attachment_url, attachment_type, attachment_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, sender_id, sender_role, message, created_at,
                 attachment_url, attachment_type, attachment_name`,
      [threadId, req.user.id, req.user.role, text, attachmentUrl, attachmentType, attachmentTitle]
    );

    // Слот ліміту витрачаємо лише коли файл справді записаний і рядок
    // створений — невдала спроба квоту не з'їдає.
    if (req.file) recordUpload(req.user);

    const io = req.app.get('io');
    if (io) emitNewMessage(io, thread, rows[0]);

    // Відповідь клієнту не чекає на push — інакше повільний push-сервіс
    // гальмував би надсилання повідомлення.
    res.status(201).json(rows[0]);

    if (io) {
      notifyOfflineParticipants(io, thread, rows[0], req.user).catch((err) =>
        console.error('❌ Не вдалося надіслати push:', err.message),
      );
    }
    return;
  } catch (err) {
    next(err);
  }
});

module.exports = router;

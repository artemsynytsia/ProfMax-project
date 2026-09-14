// ============================================================
//  routes/orders.js — замовлення, заміри, монтаж, оплата
// ============================================================

const router = require('express').Router();
const jwt    = require('jsonwebtoken');
const pool   = require('../db');
const auth   = require('../middleware/auth');
const { isCustomerBlocked, requireUnblockedCustomer, BLOCKED_MESSAGE } = require('./customerAccess');
const { normalizeItems } = require('./orderItems');
const { normalizeSize, INVALID_SIZE } = require('./openingSize');
const { sendToManagers } = require('../push');
const { emitRequestCreated } = require('../sockets/chat');
const { measurementCreated, installationCreated } = require('../pushPayloads');
// Порівняння номерів живе окремо: те саме правило потрібне і пошуку
// клієнта за телефоном, і відповіді на питання «це та сама людина?».
const { phoneTail, samePhone } = require('../phone');
const { requireRole } = require('../middleware/roles');
const { rateLimit } = require('../middleware/rateLimit');
const { securityAlert } = require('../securityAlerts');

// Заявка на замір відкрита гостям, і кожна будить менеджерів
// push-сповіщенням. Без ліміту форму можна було засипати тисячами заявок.
const measurementPerIp = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 8,
  message: 'Забагато заявок з цієї адреси. Спробуйте пізніше або зателефонуйте нам.',
  onLimit: (req, ip) => securityAlert(`measurement-flood:${ip}`, `Масові заявки на замір з IP ${ip}`),
});

// Допоміжна функція для встановлення куки гостю (копіюємо з auth.js)
const setTokenCookie = (res, payload) => {
  const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '7d' });
  res.cookie('token', token, {
    httpOnly: true,
    secure:   process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge:   7 * 24 * 60 * 60 * 1000,
  });
  return token;
};

// ─── МОЇ ЗАМОВЛЕННЯ (Потрібна авторизація) ───────────────────
//
// LEFT JOIN, а не JOIN. Звичайний JOIN викидав із видачі замовлення без
// позицій — а саме таким є замір, у якому клієнт пропустив вибір
// товару. Заявка створювалася, гроші й адреса лягали в базу, і людина
// не бачила її в «Моїх замовленнях» узагалі.
//
// FILTER (WHERE oi.id IS NOT NULL) потрібен разом із LEFT JOIN: без
// нього json_agg на замовленні без позицій повертає [null], і клієнт
// малює порожню картку товару замість жодної.
router.get('/', auth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT
         o.id,
         o.status,
         o.total_amount,
         -- Каталожна сума лишається орієнтиром ДО заміру, quoted_* —
         -- те, що назвала жива людина після візиту. Клієнт має бачити
         -- «попередньо» до заміру й точну суму після, тож обидві.
         o.quoted_goods,
         o.quoted_service,
         o.notes,
         o.created_at,
         mr.id           AS measurement_id,
         mr.address      AS measurement_address,
         mr.scheduled_at AS measurement_date,
         mr.status       AS measurement_status,
         -- Монтаж поруч із заміром, а не замість нього. Заявка буває
         -- або та, або та, і клієнт із монтажем доти не бачив у себе
         -- НІЧОГО: ні адреси, ні часу — сторінка читала лише
         -- measurement_*, а в його замовлення там порожньо.
         ir.id           AS installation_id,
         ir.address      AS installation_address,
         ir.scheduled_at AS installation_date,
         ir.status       AS installation_status,
         ir.width_mm,
         ir.height_mm,
         COALESCE(mr.extra_notes, ir.extra_notes) AS extra_notes,
         -- Ім'я майстра потрібне таймлайну: етап «Майстер» інакше
         -- нічим закрити, а клієнт питає про це першим.
         e.full_name     AS worker_name,
         COALESCE(
           json_agg(
             json_build_object(
               'product_id', oi.product_id,
               'name',       p.name,
               'quantity',   oi.quantity,
               'price',      oi.price,
               'image_url',  p.image_url
             ) ORDER BY oi.id
           ) FILTER (WHERE oi.id IS NOT NULL),
           '[]'
         ) AS items
       FROM "order" o
       LEFT JOIN order_item oi ON oi.order_id = o.id
       LEFT JOIN product p     ON p.id = oi.product_id
       LEFT JOIN measurement_request mr  ON mr.order_id = o.id
       LEFT JOIN installation_request ir ON ir.order_id = o.id
       LEFT JOIN employee e              ON e.id = o.employee_id
       WHERE o.customer_id = $1
       GROUP BY o.id, mr.id, ir.id, e.id
       ORDER BY o.created_at DESC`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// ─── СТВОРИТИ ЗАМОВЛЕННЯ З КОШИКА (Потрібна авторизація) ─────
router.post('/', auth, requireUnblockedCustomer, async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { items, notes } = req.body;
    if (!items?.length) {
      return res.status(400).json({ error: 'Кошик порожній' });
    }

    const ids = items.map(i => i.product_id);
    const { rows: products } = await client.query(
      'SELECT id, sale_price, name FROM product WHERE id = ANY($1) AND is_active = TRUE',
      [ids]
    );

    if (products.length !== ids.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Деякі товари недоступні' });
    }

    const priceMap = Object.fromEntries(products.map(p => [p.id, p.sale_price]));
    const total    = items.reduce((sum, i) => sum + priceMap[i.product_id] * i.quantity, 0);

    const { rows: orderRows } = await client.query(
      `INSERT INTO "order" (customer_id, status, total_amount, notes)
       VALUES ($1, 'new', $2, $3)
       RETURNING id`,
      [req.user.id, total, notes]
    );
    const orderId = orderRows[0].id;

    for (const item of items) {
      await client.query(
        `INSERT INTO order_item (order_id, product_id, quantity, price)
         VALUES ($1, $2, $3, $4)`,
        [orderId, item.product_id, item.quantity, priceMap[item.product_id]]
      );
    }

    await client.query('COMMIT');
    res.status(201).json({ order_id: orderId, total });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// ─── ДЕТАЛІ ЗАМОВЛЕННЯ / ЗАЯВКИ (Потрібна авторизація) ───────
router.get('/:id', auth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT
         o.*,
         e.full_name  AS manager_name,
         e.phone      AS manager_phone,
         mr.id        AS measurement_id,
         mr.address,
         mr.lat,
         mr.lng,
         mr.scheduled_at AS measurement_date,
         mr.status    AS measurement_status,
         ir.id        AS installation_id,
         ir.scheduled_at AS installation_date,
         ir.status    AS installation_status,
         ir.service_cost,
         pay.status   AS payment_status,
         pay.payment_system,
         pay.amount   AS paid_amount,
         pay.paid_at
       FROM "order" o
       LEFT JOIN employee e              ON e.id = o.employee_id
       LEFT JOIN measurement_request mr  ON mr.order_id = o.id
       LEFT JOIN installation_request ir ON ir.order_id = o.id
       LEFT JOIN payment pay             ON pay.order_id = o.id
       WHERE o.id = $1 AND (o.customer_id = $2 OR $3 IN ('manager','worker'))`,
      [req.params.id, req.user.id, req.user.role]
    );

    if (!rows.length) return res.status(404).json({ error: 'Замовлення не знайдено' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── ЗАЯВКА НА ЗАМІР (УНІВЕРСАЛЬНА: ДЛЯ ГОСТЕЙ ТА КЛІЄНТІВ) ───
// Тіло: { first_name, phone, address, scheduled_at, notes }
// Мідлвар `auth` ТУТ НЕ СТАВИМО, перевіряємо токен вручну всередині!
/**
 * Координати з карти: або пара чисел у межах глобуса, або нічого.
 *
 * Числа приходять із браузера, тобто їх може підставити будь-хто.
 * Межі тут не для точності, а щоб у базу не лягло 1e300 чи текст:
 * карта менеджера на такій «точці» просто зламалася б.
 */
function normalizePoint(body) {
  const lat = Number(body?.lat);
  const lng = Number(body?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  // Рівно (0, 0) — точка в Атлантичному океані, і ставить її не
  // людина, а порожнє поле, яке десь по дорозі стало нулем.
  if (lat === 0 && lng === 0) return null;
  return { lat, lng };
}

router.post('/measurement', measurementPerIp, async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { first_name, phone, address, scheduled_at, notes } = req.body;

    // Вільний опис отвору з кроку розмірів. Валідації немає навмисно:
    // це людський текст, а не поле форми. Обрізаємо лише довжину —
    // щоб ніхто не поклав у заявку роман.
    const extraNotes = String(req.body.extra_notes ?? '').trim().slice(0, 2000) || null;

    /**
     * Точка, яку клієнт ткнув на карті.
     *
     * Досі ці координати пропадали: форма слала лише текст адреси, а
     * сервер розбирав його геокодером наново. Тобто ми викидали точне
     * місце, показане на екрані, і просили Google вгадати його за
     * рядком — з усіма наслідками, коли ключ відхилено або в адресі
     * є під'їзд і поверх, яких геокодер не знає.
     *
     * Тепер, якщо точка є, вона й лягає в базу. Геокодер лишається для
     * адрес, набраних руками.
     */
    const picked = normalizePoint(req.body);

    // Розміри з кроку «Знаєте розміри?». Обидва або жодного: одна
    // сторона — це не розмір, а недописане поле, і монтажник за ним
    // нічого не замовить.
    const size = normalizeSize(req.body);
    if (size === INVALID_SIZE) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Вкажіть і ширину, і висоту в міліметрах' });
    }

    if (!address) {
      // ROLLBACK тут не формальність: транзакція вже відкрита рядком
      // вище, і повернення без неї віддавало б у пул зʼєднання з
      // незакритим BEGIN.
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Адреса обов\'язкова' });
    }

    let customerId = null;
    let customerName = first_name || 'Гість';
    let isNewGuest = false;
    // Хто прийшов із власною сесією — щоб у відповіді віддати дані лише
    // його самого, а не людини, яку знайшло за номером телефону.
    let sessionCustomerId = null;

    // 1. ПЕРЕВІРКА АВТОРИЗАЦІЇ
    //
    // Роль перевіряємо ОБОВ'ЯЗКОВО. Доти бралося просто decoded.id — а
    // id у employee й customer нумеруються незалежно, тож заявка,
    // залишена з-під менеджера (id 11), лягала клієнтові з customer.id
    // = 11, тобто зовсім сторонній людині. Заявку від співробітника
    // приймаємо як від гостя: далі його впізнає номер телефону.
    const token = req.cookies?.token;
    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        if (decoded.role === 'customer') {
          customerId = decoded.id;
          sessionCustomerId = decoded.id;
          customerName = decoded.first_name;
        }
      } catch (e) {
        // Протухлий чи підроблений токен — просто вважаємо гостем.
      }
    }

    // 2. ХТО ЦЕ — ВПІЗНАЄМО ЗА НОМЕРОМ
    //
    // Порівнюємо ОСТАННІ ДЕВ'ЯТЬ ЦИФР, а не рядок цілком. Той самий
    // телефон люди пишуть щонайменше чотирма способами:
    //
    //   +380 50 123 45 67   0501234567   380501234567   +380501234567
    //
    // Як рядки це чотири різні значення, і кожне створювало в базі
    // окремого гостя: один клієнт розсипався на кілька карток, а
    // менеджер бачив кілька різних людей за однією адресою.
    //
    // Саме дев'ять, бо стільки цифр в українському номері після коду
    // країни (50 123 45 67). Відкидати самі лише пробіли й плюс мало:
    // «0501234567» і «380501234567» після такої чистки все одно різні.
    if (!customerId) {
      if (!phone) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Для оформлення заявки потрібен номер телефону' });
      }

      // Коротший за дев'ять цифр номер не звіряємо взагалі: «12345»
      // збіглося б із чиїмось хвостом і віддало б заявку чужій людині.
      const digitsOnly = String(phone).replace(/\D/g, '');
      const { rows: existingCustomer } = digitsOnly.length >= 9
        ? await client.query(
            `SELECT id, first_name FROM customer
              WHERE right(regexp_replace(phone, '\\D', '', 'g'), 9) = right($1, 9)
              ORDER BY id
              LIMIT 1`,
            [digitsOnly],
          )
        : { rows: [] };

      if (existingCustomer.length > 0) {
        customerId = existingCustomer[0].id;
        customerName = existingCustomer[0].first_name;
      } else {
        // Створюємо нового гостя БЕЗ пароля (password_hash = NULL)
        const { rows: newCustomer } = await client.query(
          `INSERT INTO customer (first_name, phone, address)
           VALUES ($1, $2, $3)
           RETURNING id, first_name`,
          [first_name || 'Гість', phone, address]
        );
        customerId = newCustomer[0].id;
        customerName = newCustomer[0].first_name;
        isNewGuest = true;
      }
    } else if (phone || first_name) {
      // 2.1 КУКА Є — АЛЕ ЧИ ТА САМА ЦЕ ЛЮДИНА?
      //
      // Доти будь-що введене у форму просто перезаписувало картку
      // власника куки. Через це заявка й дані «підтягувалися до того,
      // хто вводив», а не до того, чий номер у формі.
      //
      // Ламалося це на найзвичайнішому: один телефон або один комп'ютер
      // на двох. Сусід, дружина, клієнт у салоні на планшеті продавця —
      // кожен наступний переписував номер попереднього в тій самій
      // картці. У базі це вже сталося: чотири пари РІЗНИХ клієнтів
      // мають однаковий хвіст телефону (id 7 і 19, 5 і 18, 29 і 30,
      // 32 і 37), тобто пошук за номером тепер може віддати заявку
      // сторонній людині.
      //
      // Тому спершу питаємо, чия це заявка, і лише потім щось пишемо.
      const { rows: [owner] } = await client.query(
        `SELECT id, first_name, phone, password_hash IS NULL AS is_guest
           FROM customer WHERE id = $1`,
        [customerId],
      );

      // Номера у формі немає — питання «хто це» не виникає, лишається
      // той самий власник куки.
      const anotherHuman = phoneTail(phone) !== null && !samePhone(phone, owner?.phone);

      if (anotherHuman) {
        // Це ІНША людина за тим самим браузером. Картку власника куки не
        // чіпаємо взагалі — вона не має жодного стосунку до цієї заявки.
        const digitsOnly = String(phone).replace(/\D/g, '');
        const { rows: byPhone } = await client.query(
          `SELECT id, first_name FROM customer
            WHERE right(regexp_replace(phone, '\\D', '', 'g'), 9) = right($1, 9)
            ORDER BY id
            LIMIT 1`,
          [digitsOnly],
        );

        if (byPhone.length) {
          customerId = byPhone[0].id;
          customerName = byPhone[0].first_name;
          // Куку НЕ перевидаємо: інакше досить було б набрати чужий
          // номер, щоб отримати чужий кабінет разом із його історією.
        } else {
          const { rows: created } = await client.query(
            `INSERT INTO customer (first_name, phone, address)
             VALUES ($1, $2, $3)
             RETURNING id, first_name`,
            [first_name || 'Гість', phone, address],
          );
          customerId = created[0].id;
          customerName = created[0].first_name;
          // Картка щойно створена й нічого чужого не містить — цьому
          // браузеру можна віддати саме її.
          isNewGuest = true;
        }
      } else if (owner?.is_guest) {
        // Та сама людина уточнила себе. Оновлюємо тільки ГОСТЯ: у
        // зареєстрованого профіль веде він сам, і форма заявки не має
        // права мовчки переписувати його дані.
        //
        // COALESCE із NULLIF: порожнє поле форми не має стирати те, що
        // вже збережено.
        const { rows: updated } = await client.query(
          `UPDATE customer
              SET first_name = COALESCE(NULLIF($2, ''), first_name),
                  phone      = COALESCE(NULLIF($3, ''), phone),
                  address    = COALESCE(NULLIF($4, ''), address)
            WHERE id = $1 AND password_hash IS NULL
            RETURNING first_name`,
          [customerId, (first_name || '').trim(), (phone || '').trim(), (address || '').trim()],
        );
        if (updated.length) customerName = updated[0].first_name;
      }
    }

    // 2.5 ЗАБЛОКОВАНОМУ ЗАЯВКУ НЕ СТВОРЮЄМО
    //
    // Саме тут, а не на вході: до цього рядка ще не відомо, ХТО це.
    // Людина приходить сюди або кукою, або номером телефону, і обидва
    // шляхи сходяться щойно вище — перевіряти раніше означало б
    // перевіряти невідомо кого.
    //
    // Блокування не приховуємо за мовчазною відмовою: людина має
    // розуміти, що це рішення, а не збій, і кому дзвонити.
    if (await isCustomerBlocked(customerId)) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: BLOCKED_MESSAGE });
    }

    // 3. ГЕОКОДУВАННЯ — лише якщо точки з карти немає
    let lat = picked ? picked.lat : null;
    let lng = picked ? picked.lng : null;
    if (!picked && process.env.GOOGLE_MAPS_API_KEY) {
      try {
        const axios = require('axios');
        const { data } = await axios.get(
          'https://maps.googleapis.com/maps/api/geocode/json',
          { params: { address: `${address}, Чернівці, Україна`, key: process.env.GOOGLE_MAPS_API_KEY, language: 'uk' } }
        );
        if (data.status === 'OK') {
          lat = data.results[0].geometry.location.lat;
          lng = data.results[0].geometry.location.lng;
        } else {
          // Відмову Google віддає зі СТАТУСОМ 200 і полем status у тілі,
          // тому catch нижче її не бачить. Саме через це заявки місяцями
          // лягали без координат мовчки: ключ на місці, виклик проходить,
          // а в базі null. Найчастіша причина — REQUEST_DENIED через
          // вимкнений білінг у проєкті Google Cloud.
          console.warn(
            `Геокодування відхилено: ${data.status}`,
            data.error_message ? `— ${data.error_message}` : '',
          );
        }
      } catch (e) {
        console.warn('Геокодування не вдалося:', e.message);
      }
    }

    // 4. СТВОРЕННЯ ЗАПИСУ В ТАБЛИЦІ "order" 
    // Щоб працював чат, замір обов'язково повинен мати свій order_id.
    //
    // Статус саме 'new'. Тут стояло 'pending', якого в переліку
    // order_status немає зовсім (new, confirmed, in_production, ready,
    // delivered, cancelled) — і кожна заявка на замір падала з 500.
    // Помилку не було видно, бо цей шлях ніхто не викликав: кнопка
    // «Заявка на замір» досі нікуди не вела.
    const { rows: orderRows } = await client.query(
      `INSERT INTO "order" (customer_id, status, total_amount, notes)
       VALUES ($1, 'new', 0, $2)
       RETURNING id`,
      [customerId, notes || 'Заявка на замір']
    );
    const orderId = orderRows[0].id;

    // 4.1 ТОВАРИ, ЯКІ КЛІЄНТ ОБРАВ САМ (крок необовʼязковий)
    //
    // Ціни беруться з бази за id, а не з тіла запиту: інакше замовити
    // двері за гривню міг би будь-хто, підправивши запит у консолі.
    //
    // Зниклий чи вимкнений товар пропускаємо мовчки, а не відхиляємо
    // всю заявку: людина щойно заповнила три кроки, і втратити їх через
    // одну позицію гірше, ніж прийняти заявку без неї. Менеджер
    // однаково прив'язує товари сам — тому крок і не обовʼязковий.
    const items = normalizeItems(req.body.items);
    let total = 0;

    if (items.length) {
      const { rows: priced } = await client.query(
        'SELECT id, sale_price FROM product WHERE id = ANY($1) AND is_active = TRUE',
        [items.map((item) => item.product_id)],
      );
      const priceById = new Map(priced.map((row) => [row.id, Number(row.sale_price) || 0]));

      for (const item of items) {
        const price = priceById.get(item.product_id);
        if (price === undefined) continue;

        await client.query(
          `INSERT INTO order_item (order_id, product_id, quantity, price)
           VALUES ($1, $2, $3, $4)`,
          [orderId, item.product_id, item.quantity, price],
        );
        total += price * item.quantity;
      }

      if (total > 0) {
        await client.query('UPDATE "order" SET total_amount = $1 WHERE id = $2', [total, orderId]);
      }
    }

    // 5. СТВОРЕННЯ ЗАЯВКИ — ЗАМІР АБО ВІДРАЗУ МОНТАЖ
    //
    // Розміри, вказані клієнтом, міняють суть заявки: їхати міряти вже
    // нема чого, потрібен монтаж. Тому це РОЗВИЛКА, а не другий запис —
    // інакше та сама адреса стояла б одночасно у двох списках панелі, і
    // менеджер вважав би це двома різними заявками.
    //
    // installation_request досі не створював ніхто, хоча routes/prices.js
    // і routes/stats.js уже писали в неї. Колонки під розміри, lat/lng і
    // completed_at додає міграція 005.
    let measurement = null;
    let installation = null;

    if (size) {
      const { rows } = await client.query(
        `INSERT INTO installation_request
            (customer_id, order_id, address, scheduled_at, notes, lat, lng, width_mm, height_mm, extra_notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id, status, address, lat, lng, width_mm, height_mm, extra_notes`,
        [customerId, orderId, address, scheduled_at || null, notes, lat, lng, size.width, size.height, extraNotes]
      );
      installation = rows[0];
    } else {
      const { rows } = await client.query(
        `INSERT INTO measurement_request
            (customer_id, order_id, address, scheduled_at, notes, lat, lng, extra_notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, status, address, lat, lng, extra_notes`,
        [customerId, orderId, address, scheduled_at || null, notes, lat, lng, extraNotes]
      );
      measurement = rows[0];
    }

    await client.query('COMMIT');

    // 5.1 СПОВІЩЕННЯ МЕНЕДЖЕРАМ
    //
    // Саме ПІСЛЯ коміту, а не всередині транзакції: сповіщення про
    // заявку, якої в базі ще немає, менеджер відкриє в порожню панель.
    //
    // І без await: заявка вже збережена, відповідь клієнту не має
    // чекати, поки браузерні push-сервіси приймуть виклик. Помилки
    // sendToManagers ковтає сама — тут лишається тільки страховка на
    // випадок, якщо кине щось несподіване.
    sendToManagers(
      size
        ? installationCreated({ customerName, address, ...size })
        : measurementCreated({
            customerName,
            address,
            itemsCount: total > 0 ? items.length : 0,
          }),
    ).catch((err) => console.error('❌ Сповіщення про заявку не пішло:', err.message));

    // 5.2 ТЕ САМЕ СОКЕТОМ — ДЛЯ ВІДКРИТОЇ ПАНЕЛІ
    //
    // Push доходить до закритого браузера, але менеджера з відкритою
    // панеллю він не рятує: список заявок статичний, і нова заявка
    // з'явилася б у ньому лише після перезавантаження сторінки. Сокет
    // закриває саме цю дірку.
    //
    // Текст сповіщення складає КЛІЄНТ, а не сервер: він знає мову
    // інтерфейсу, а сервер — ні.
    emitRequestCreated(req.app.get('io'), {
      kind: size ? 'installation' : 'measurement',
      orderId,
      customerName,
      address,
    });

    // 6. МАГІЯ: ВИДАЄМО КУКУ ГОСТЮ, ЩОБ ВІН ОДРАЗУ ЗМІГ ЧАТИТИСЯ
    // Видаємо токен, навіть якщо це старий гість або новий (якщо у нього не було активного токена)
    // Сесію отримує лише щойно створений гість.
    //
    // Доти її отримував і клієнт, якого ЗНАЙШЛО за номером телефону. Тобто
    // будь-хто, знаючи чужий номер, подавав заявку з ним — і заходив в
    // акаунт тієї людини: її замовлення, адреси, листування. Заявка й
    // тепер прив'язується до знайденого клієнта, але увійти від його імені
    // вже не можна.
    const issueSession = !token && isNewGuest;
    if (issueSession) {
      setTokenCookie(res, { id: customerId, role: 'customer', first_name: customerName });
    }

    res.status(201).json({
      message: 'Заявку на замір успішно створено',
      order_id: orderId,
      // Скільки позицій справді записалося: клієнт міг надіслати товар,
      // який щойно вимкнули, і мовчазна різниця тут була б неприємною
      // несподіванкою в картці замовлення.
      items_added: total > 0 ? items.length : 0,
      total_amount: total,
      // Одне з двох завжди null: клієнт лишив або замір, або монтаж.
      measurement,
      installation,
      // Кого записано в заявку. Потрібно самому клієнтові: гість щойно
      // отримав куку, тобто перестав бути гостем, — і пристрій має його
      // запам'ятати. Без цих полів у браузера немає id, а без id профіль
      // нікуди покласти: у перемикачі його не буде, і повернутися в цей
      // акаунт після виходу не буде чим.
      // Дані клієнта — лише якщо це сам відправник: новий гість або той,
      // хто прийшов із власною сесією. Доти тут віддавались ім'я й id
      // людини, знайденої за чужим номером.
      customer: issueSession || (sessionCustomerId !== null && customerId === sessionCustomerId)
        ? { id: customerId, first_name: customerName, phone: (phone || '').trim() || null }
        : null,
      suggest_registration: !token // прапорець для фронтенду: якщо true — показуємо форму "Зберегти акаунт"
    });

  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// ─── ОПЛАТА (Потрібна авторизація) ───────────────────────────
// Позначити замовлення оплаченим може лише менеджер.
//
// Доти досить було будь-якої сесії — тобто будь-який клієнт позначав
// оплаченим і підтвердженим БУДЬ-ЯКЕ замовлення за його номером. Клієнтська
// частина цей маршрут не викликає; менеджер позначає оплату у своїй панелі.
router.post('/:id/payment', auth, requireRole('manager'), async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { payment_system } = req.body;
    const orderId = req.params.id;

    const { rows: orderRows } = await client.query(
      'SELECT * FROM "order" WHERE id = $1', [orderId]
    );
    if (!orderRows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Замовлення не знайдено' });
    }

    const order = orderRows[0];

    await client.query(
      `INSERT INTO payment (order_id, payment_system, status, amount, paid_at)
       VALUES ($1, $2, 'paid', $3, NOW())
       ON CONFLICT (order_id) DO UPDATE
         SET status='paid', paid_at=NOW(), payment_system=$2`,
      [orderId, payment_system, order.total_amount]
    );

    await client.query(
      `UPDATE "order" SET status='confirmed' WHERE id=$1`, [orderId]
    );

    await client.query('COMMIT');

    if (payment_system === 'cash') {
      res.json({ success: true, message: 'Готівку прийнято' });
    } else {
      res.json({ success: true, redirect_url: `/payment/${payment_system}/${orderId}` });
    }
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

module.exports = router;
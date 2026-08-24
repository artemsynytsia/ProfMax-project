-- ============================================================
--  007-order-lifecycle.sql — журнал подій, суми прорахунку, відгуки
--
--  Підстава під сторінку майстра. Досі система знала два стани заявки:
--  створена й підтверджена. Усе інше було роботою менеджера в дзвінку,
--  якої в базі не існувало.
--
--  Тепер замовлення рухає третій учасник: майстер їде, міряє, називає
--  суму, монтує. Кожна така дія — подія в часі, і без місця, куди їх
--  складати, ні таймлайн, ні сповіщення, ні відгуки не мають із чого
--  братися.
--
--  Запуск:  node migrations/run.js
-- ============================================================


-- ── 1. Журнал подій ──
--
--  Чому таблиця, а не колонки в "order". Спокуса додати went_out_at,
--  measured_at, production_done_at і так далі не годиться з двох причин:
--
--    • подій уже девʼять, і половина ПОВТОРЮЄТЬСЯ — «в дорозі» буває і
--      на замірі, і на монтажі. Колонками це перетворюється на
--      measure_started_at, install_started_at, і кожен новий крок
--      вимагає міграції;
--    • таймлайн зараз чесно каже, що не знає, КОЛИ саме щось сталося
--      (див. коментар у StageTimeline). Журнал лікує це раз і назавжди.
--
--  kind лишається текстом, а не ENUM: додати крок має бути правкою
--  одного файлу в коді, а не новою міграцією. Перелік значень —
--  у routes/orderEvents.js, там же й перевірка.
CREATE TABLE IF NOT EXISTS order_event (
  id          SERIAL PRIMARY KEY,
  order_id    INTEGER NOT NULL REFERENCES "order"(id) ON DELETE CASCADE,
  kind        TEXT    NOT NULL,

  -- Роль поруч з id обовʼязково: employee й customer нумеруються
  -- незалежно, і сам по собі actor_id нічого не означає. На цьому вже
  -- одного разу спіймалися — заявка з-під менеджера (employee 11)
  -- лягала клієнтові customer 11, тобто сторонній людині.
  actor_role  TEXT    NOT NULL,
  actor_id    INTEGER,

  -- Подробиці події: суми в quote_set, причина в cancelled. JSONB, бо
  -- в кожного виду свої поля, і розписувати їх колонками означало б
  -- таблицю з двадцяти NULL.
  payload     JSONB   NOT NULL DEFAULT '{}',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Читають журнал завжди по одному замовленню й у порядку часу — саме
-- під це й індекс.
CREATE INDEX IF NOT EXISTS order_event_order_id_idx
  ON order_event (order_id, created_at);


-- ── 2. Суми прорахунку ──
--
--  total_amount лишається КАТАЛОЖНОЮ сумою: він рахується з order_item
--  і потрібен, щоб клієнт бачив орієнтир до заміру.
--
--  quoted_* — те, що назвала жива людина після заміру. Розмір майже
--  завжди нестандартний, тож каталожна ціна після візиту не збігається
--  з реальною, і затирати одне одним не можна: клієнт має бачити
--  «попередньо» до заміру й точну суму після.
--
--  Пара полів ОДНА на замовлення, а не по одній на роль. І майстер, і
--  менеджер вписують повну суму й обидва можуть її змінити — тобто це
--  UPSERT в одні й ті самі колонки. Хто саме назвав останнім, видно з
--  журналу: подія quote_set несе actor_role та actor_id.
ALTER TABLE "order"
  ADD COLUMN IF NOT EXISTS quoted_goods   NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS quoted_service NUMERIC(12, 2);

ALTER TABLE "order"
  DROP CONSTRAINT IF EXISTS order_quoted_non_negative;

-- Нуль дозволений навмисно: монтаж буває безкоштовним при самовивозі.
-- А от мінус — це слід від помилки введення, і в картці він читався б
-- як знижка, якої немає.
ALTER TABLE "order"
  ADD CONSTRAINT order_quoted_non_negative
  CHECK (
    (quoted_goods   IS NULL OR quoted_goods   >= 0) AND
    (quoted_service IS NULL OR quoted_service >= 0)
  );


-- ── 3. Відгуки ──
--
--  Банер із проханням оцінити роботу зʼявляється після завершення
--  монтажу — або після видачі зі складу, якщо монтажу не було.
CREATE TABLE IF NOT EXISTS review (
  id          SERIAL PRIMARY KEY,

  -- UNIQUE: один відгук на замовлення. Без цього банер, який клієнт
  -- закрив і відкрив знову, плодив би дублікати, і середня оцінка
  -- майстра залежала б від того, скільки разів людина клікнула.
  order_id    INTEGER NOT NULL UNIQUE REFERENCES "order"(id) ON DELETE CASCADE,
  customer_id INTEGER NOT NULL REFERENCES customer(id) ON DELETE RESTRICT,

  -- Кого оцінюють. NULL, якщо монтажу не було: при самовивозі оцінка
  -- стосується магазину, а не конкретної людини.
  employee_id INTEGER REFERENCES employee(id) ON DELETE SET NULL,

  rating      SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS review_employee_idx ON review (employee_id);

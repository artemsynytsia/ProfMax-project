-- ============================================================
--  005-installation-request-from-client.sql — монтаж із заявки клієнта
--
--  Досі installation_request не створював НІХТО: у сервері немає
--  жодного INSERT у цю таблицю. Але два маршрути вже виходять із того,
--  що рядок є — routes/prices.js пише туди service_cost, routes/stats.js
--  ставить status = 'completed'. Тобто в таблиці були споживачі й не
--  було джерела.
--
--  Джерелом стає крок «Знаєте розміри?» у заявці клієнта: якщо розміри
--  вказані, людині потрібен уже не замір, а монтаж, і поруч із
--  measurement_request створюється installation_request.
--
--  Що саме міняємо і чому:
--
--  scheduled_at перестає бути обовʼязковим — рівно з тієї ж причини, що
--  й у міграції 003 для замірів: коли людина лишає заявку, часу візиту
--  не знає ніхто, його узгоджує менеджер після дзвінка. NOT NULL тут
--  змушував би писати в базу вигаданий час.
--
--  lat/lng — щоб картка монтажу в панелі менеджера малювала карту тим
--  самим компонентом, що й картка заміру. DOUBLE PRECISION, як у 003.
--
--  width_mm/height_mm — те, що клієнт увів на кроці розмірів. Міліметри
--  цілим числом: вікна міряють у міліметрах, і дробова частина тут не
--  буває.
--
--  completed_at — колонки не існувало зовсім, а routes/stats.js пише в
--  неї при завершенні монтажу. Досі це не було видно, бо запит не мав
--  на чому впасти: рядків у таблиці не було жодного.
--
--  Запуск:  node migrations/run.js
-- ============================================================

ALTER TABLE installation_request
  ADD COLUMN IF NOT EXISTS lat          DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS lng          DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS width_mm     INTEGER,
  ADD COLUMN IF NOT EXISTS height_mm    INTEGER,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

ALTER TABLE installation_request
  ALTER COLUMN scheduled_at DROP NOT NULL;

-- Розміри або додатні, або їх немає: нуль і мінус — це не розмір, а
-- слід від помилки введення, і в картці монтажу він читався б як факт.
ALTER TABLE installation_request
  DROP CONSTRAINT IF EXISTS installation_request_size_positive;

ALTER TABLE installation_request
  ADD CONSTRAINT installation_request_size_positive
  CHECK (
    (width_mm  IS NULL OR width_mm  > 0) AND
    (height_mm IS NULL OR height_mm > 0)
  );

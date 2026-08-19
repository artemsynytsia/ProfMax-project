-- ============================================================
--  003-measurement-coordinates.sql — координати й час заявки на замір
--
--  Код уже читає measurement_request.lat і .lng у трьох місцях:
--  routes/map.js будує з них карту заявок, routes/manager.js віддає їх
--  у панель, routes/orders.js — у деталі замовлення. Самих колонок у
--  базі не було, тому кожен із цих запитів падав, а створення заявки на
--  замір падало ще на вставці. Помітити це було ніде: кнопка «Заявка на
--  замір» на головній досі нікуди не вела.
--
--  DOUBLE PRECISION, а не NUMERIC: це географічні координати, з якими
--  рахують відстані, а не гроші, де важлива точна десяткова кома.
--
--  scheduled_at перестає бути обовʼязковим. На момент, коли людина
--  залишає заявку, часу візиту не знає ніхто — його узгоджує менеджер
--  після дзвінка. NOT NULL тут змушував би вигадувати час наперед і
--  писати в базу неправду.
--
--  Запуск:  node migrations/run.js
-- ============================================================

ALTER TABLE measurement_request
  ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION;

ALTER TABLE measurement_request
  ALTER COLUMN scheduled_at DROP NOT NULL;

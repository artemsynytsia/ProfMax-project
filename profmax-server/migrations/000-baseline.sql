-- ============================================================
--  000-baseline.sql — структура бази ProfMax, знімок
--
--  Знято з робочої бази 2026-09-06 скриптом scripts/dump-baseline.js.
--  Правити руками не варто: перезніміть скриптом.
--
--  НАВІЩО ЦЕЙ ФАЙЛ. Решта міграцій — додаткові: вони правлять
--  уже наявну базу й не створюють жодної базової таблиці. Саму
--  структуру колись завели вручну, і в репозиторії її не було
--  зовсім — на чистому сервері накотити не було з чого. Тепер є.
--
--  Тільки СТРУКТУРА, без даних: на новому сервері база
--  піднімається порожньою, а каталог наповнюється імпортом
--  прайсів, як і задумано.
-- ============================================================

-- ── Перелічувані типи ──
-- CREATE TYPE не має IF NOT EXISTS, тому кожен загорнутий у блок:
-- повторний запуск міграції не має падати через уже наявний тип.

DO $$ BEGIN
  CREATE TYPE employee_role AS ENUM ('manager', 'measurer_installer');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE import_status AS ENUM ('processing', 'completed', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE notification_channel AS ENUM ('sms', 'push', 'email');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE notification_type AS ENUM ('payment_received', 'installation_scheduled', 'order_ready', 'measurement_done');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE order_status AS ENUM ('new', 'confirmed', 'in_production', 'ready', 'delivered', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE payment_status AS ENUM ('pending', 'paid', 'failed', 'refunded');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE payment_system AS ENUM ('liqpay', 'fondy', 'wayforpay', 'cash', 'bank_transfer');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE product_category AS ENUM ('doors', 'windows', 'roller_blinds', 'mosquito_nets', 'shutters', 'nets', 'handles', 'windowsills');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE request_status AS ENUM ('pending', 'in_progress', 'completed', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ── Таблиці ──

CREATE TABLE IF NOT EXISTS "category" (
  id SERIAL,
  type product_category NOT NULL,
  display_name character varying(100) NOT NULL,
  markup_percent numeric(5,2)
);

CREATE TABLE IF NOT EXISTS "chat_message" (
  id SERIAL,
  thread_id integer NOT NULL,
  sender_id integer NOT NULL,
  sender_role character varying(20) NOT NULL,
  message text NOT NULL,
  created_at timestamp without time zone DEFAULT now(),
  attachment_url text,
  attachment_type text,
  edited_at timestamp with time zone,
  attachment_name text
);

CREATE TABLE IF NOT EXISTS "chat_threads" (
  id SERIAL,
  customer_id integer,
  order_id integer,
  thread_type character varying(15) DEFAULT 'support'::character varying,
  status character varying(10) DEFAULT 'open'::character varying,
  employee_id integer
);

CREATE TABLE IF NOT EXISTS "customer" (
  id SERIAL,
  first_name character varying(100) NOT NULL,
  last_name character varying(100),
  phone character varying(20) NOT NULL,
  email character varying(150),
  password_hash character varying(255),
  address text,
  created_at timestamp without time zone DEFAULT now() NOT NULL,
  avatar_url text,
  blocked_at timestamp with time zone,
  blocked_reason text,
  anonymized_at timestamp with time zone
);

CREATE TABLE IF NOT EXISTS "employee" (
  id SERIAL,
  full_name character varying(150) NOT NULL,
  phone character varying(20) NOT NULL,
  email character varying(150),
  password_hash character varying(255) NOT NULL,
  role employee_role NOT NULL,
  is_active boolean DEFAULT true NOT NULL,
  created_at timestamp without time zone DEFAULT now() NOT NULL,
  avatar_url text,
  login character varying(50)
);

CREATE TABLE IF NOT EXISTS "installation_request" (
  id SERIAL,
  customer_id integer NOT NULL,
  employee_id integer,
  order_id integer,
  address text NOT NULL,
  scheduled_at timestamp without time zone,
  status request_status DEFAULT 'pending'::request_status NOT NULL,
  service_cost numeric(10,2),
  notes text,
  lat double precision,
  lng double precision,
  width_mm integer,
  height_mm integer,
  completed_at timestamp with time zone,
  extra_notes text
);

CREATE TABLE IF NOT EXISTS "measurement_request" (
  id SERIAL,
  customer_id integer NOT NULL,
  employee_id integer,
  order_id integer,
  address text NOT NULL,
  scheduled_at timestamp without time zone,
  status request_status DEFAULT 'pending'::request_status NOT NULL,
  notes text,
  lat double precision,
  lng double precision,
  extra_notes text
);

CREATE TABLE IF NOT EXISTS "measurement_result" (
  id SERIAL,
  measurement_id integer NOT NULL,
  product_id integer NOT NULL,
  quantity integer DEFAULT 1 NOT NULL,
  measured_height_mm numeric(8,2),
  measured_width_mm numeric(8,2),
  notes text,
  unit_price numeric(10,2),
  subtotal numeric(12,2),
  created_at timestamp without time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "notification" (
  id SERIAL,
  customer_id integer NOT NULL,
  order_id integer,
  type notification_type NOT NULL,
  channel notification_channel DEFAULT 'sms'::notification_channel NOT NULL,
  message text NOT NULL,
  is_sent boolean DEFAULT false NOT NULL,
  created_at timestamp without time zone DEFAULT now() NOT NULL,
  sent_at timestamp without time zone
);

CREATE TABLE IF NOT EXISTS "order" (
  id SERIAL,
  customer_id integer NOT NULL,
  employee_id integer,
  status order_status DEFAULT 'new'::order_status NOT NULL,
  total_amount numeric(12,2),
  notes text,
  created_at timestamp without time zone DEFAULT now() NOT NULL,
  updated_at timestamp without time zone DEFAULT now() NOT NULL,
  quoted_goods numeric(12,2),
  quoted_service numeric(12,2),
  measured_sizes text
);

CREATE TABLE IF NOT EXISTS "order_event" (
  id SERIAL,
  order_id integer NOT NULL,
  kind text NOT NULL,
  actor_role text NOT NULL,
  actor_id integer,
  payload jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "order_item" (
  id SERIAL,
  order_id integer NOT NULL,
  product_id integer NOT NULL,
  quantity integer NOT NULL,
  price numeric(10,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS "payment" (
  id SERIAL,
  order_id integer NOT NULL,
  payment_system payment_system NOT NULL,
  status payment_status DEFAULT 'pending'::payment_status NOT NULL,
  amount numeric(12,2) NOT NULL,
  paid_at timestamp without time zone
);

CREATE TABLE IF NOT EXISTS "price_import_log" (
  id SERIAL,
  supplier_id integer NOT NULL,
  employee_id integer,
  file_name character varying(255) NOT NULL,
  status import_status DEFAULT 'processing'::import_status NOT NULL,
  rows_total integer DEFAULT 0 NOT NULL,
  rows_updated integer DEFAULT 0 NOT NULL,
  rows_created integer DEFAULT 0 NOT NULL,
  rows_failed integer DEFAULT 0 NOT NULL,
  error_log jsonb,
  started_at timestamp without time zone DEFAULT now() NOT NULL,
  finished_at timestamp without time zone
);

CREATE TABLE IF NOT EXISTS "product" (
  id SERIAL,
  category_id integer NOT NULL,
  name character varying(200) NOT NULL,
  description text,
  markup_percent numeric(5,2),
  sale_price numeric(10,2),
  image_url text,
  is_active boolean DEFAULT true NOT NULL,
  created_at timestamp without time zone DEFAULT now() NOT NULL,
  updated_at timestamp without time zone DEFAULT now() NOT NULL,
  price_unit text DEFAULT 'item'::text NOT NULL,
  max_width_mm integer,
  max_height_mm integer,
  max_area_m2 numeric
);

CREATE TABLE IF NOT EXISTS "product_characteristic" (
  id SERIAL,
  product_id integer NOT NULL,
  height_mm numeric(8,2),
  width_mm numeric(8,2),
  material character varying(100),
  color character varying(100),
  fittings character varying(200),
  extra jsonb
);

CREATE TABLE IF NOT EXISTS "product_edit" (
  id SERIAL,
  product_id integer NOT NULL,
  field text NOT NULL,
  old_value text,
  new_value text,
  employee_id integer,
  edited_at timestamp with time zone DEFAULT now() NOT NULL,
  overwritten_at timestamp with time zone
);

CREATE TABLE IF NOT EXISTS "product_surcharge" (
  id SERIAL,
  product_id integer NOT NULL,
  name text NOT NULL,
  price numeric NOT NULL,
  unit text DEFAULT 'lm'::text NOT NULL
);

CREATE TABLE IF NOT EXISTS "push_subscription" (
  id SERIAL,
  user_id integer NOT NULL,
  user_role character varying(20) NOT NULL,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamp without time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "review" (
  id SERIAL,
  order_id integer NOT NULL,
  customer_id integer NOT NULL,
  employee_id integer,
  rating smallint NOT NULL,
  comment text,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "shop_setting" (
  key character varying(100) NOT NULL,
  value character varying(200)
);

CREATE TABLE IF NOT EXISTS "supplier" (
  id SERIAL,
  name character varying(200) NOT NULL,
  created_at timestamp without time zone DEFAULT now() NOT NULL,
  code character varying(50),
  markup_percent numeric(5,2) DEFAULT 0.00
);

CREATE TABLE IF NOT EXISTS "supplier_product" (
  id SERIAL,
  supplier_id integer NOT NULL,
  product_id integer NOT NULL,
  supplier_sku character varying(100) NOT NULL,
  cost_price numeric(10,2) NOT NULL,
  is_available boolean DEFAULT true NOT NULL,
  last_updated_at timestamp without time zone DEFAULT now() NOT NULL,
  price_unit text DEFAULT 'item'::text NOT NULL,
  cost_currency text DEFAULT 'UAH'::text NOT NULL,
  cost_original numeric,
  exchange_rate numeric
);

-- ── Обмеження ──
-- Окремими ALTER TABLE після всіх таблиць: так не треба вгадувати
-- порядок зовнішніх ключів. Спершу первинні й унікальні, потім
-- перевірки, і аж тоді FK — вони спираються на унікальність.

DO $$ BEGIN
  ALTER TABLE "order" ADD CONSTRAINT order_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE category ADD CONSTRAINT category_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE chat_message ADD CONSTRAINT chat_message_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE chat_threads ADD CONSTRAINT chat_threads_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE customer ADD CONSTRAINT customer_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE employee ADD CONSTRAINT employee_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE installation_request ADD CONSTRAINT installation_request_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE measurement_request ADD CONSTRAINT measurement_request_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE measurement_result ADD CONSTRAINT measurement_result_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE notification ADD CONSTRAINT notification_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE order_event ADD CONSTRAINT order_event_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE order_item ADD CONSTRAINT order_item_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE payment ADD CONSTRAINT payment_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE price_import_log ADD CONSTRAINT price_import_log_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE product ADD CONSTRAINT product_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE product_characteristic ADD CONSTRAINT product_characteristic_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE product_edit ADD CONSTRAINT product_edit_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE product_surcharge ADD CONSTRAINT product_surcharge_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE push_subscription ADD CONSTRAINT push_subscription_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE review ADD CONSTRAINT review_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE shop_setting ADD CONSTRAINT shop_setting_pkey PRIMARY KEY (key);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE supplier ADD CONSTRAINT supplier_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE supplier_product ADD CONSTRAINT supplier_product_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE category ADD CONSTRAINT category_type_key UNIQUE (type);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE customer ADD CONSTRAINT customer_email_key UNIQUE (email);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE customer ADD CONSTRAINT customer_phone_key UNIQUE (phone);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE employee ADD CONSTRAINT employee_email_key UNIQUE (email);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE employee ADD CONSTRAINT employee_login_key UNIQUE (login);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE employee ADD CONSTRAINT employee_phone_key UNIQUE (phone);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE push_subscription ADD CONSTRAINT push_subscription_endpoint_key UNIQUE (endpoint);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE review ADD CONSTRAINT review_order_id_key UNIQUE (order_id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE supplier_product ADD CONSTRAINT supplier_product_supplier_id_supplier_sku_key UNIQUE (supplier_id, supplier_sku);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "order" ADD CONSTRAINT order_quoted_non_negative CHECK ((((quoted_goods IS NULL) OR (quoted_goods >= (0)::numeric)) AND ((quoted_service IS NULL) OR (quoted_service >= (0)::numeric))));
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "order" ADD CONSTRAINT order_total_amount_check CHECK ((total_amount >= (0)::numeric));
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE chat_message ADD CONSTRAINT chat_message_has_content CHECK ((((message IS NOT NULL) AND (btrim(message) <> ''::text)) OR (attachment_url IS NOT NULL)));
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE chat_message ADD CONSTRAINT chat_message_sender_role_check CHECK (((sender_role)::text = ANY (ARRAY['customer'::text, 'worker'::text, 'manager'::text])));
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE chat_threads ADD CONSTRAINT chat_threads_status_check CHECK (((status)::text = ANY ((ARRAY['open'::character varying, 'closed'::character varying])::text[])));
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE chat_threads ADD CONSTRAINT chat_threads_thread_type_check CHECK (((thread_type)::text = ANY ((ARRAY['support'::character varying, 'order'::character varying, 'internal'::character varying])::text[])));
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE installation_request ADD CONSTRAINT installation_request_service_cost_check CHECK ((service_cost >= (0)::numeric));
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE installation_request ADD CONSTRAINT installation_request_size_positive CHECK ((((width_mm IS NULL) OR (width_mm > 0)) AND ((height_mm IS NULL) OR (height_mm > 0))));
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE measurement_result ADD CONSTRAINT measurement_result_quantity_check CHECK ((quantity > 0));
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE order_item ADD CONSTRAINT order_item_price_check CHECK ((price >= (0)::numeric));
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE order_item ADD CONSTRAINT order_item_quantity_check CHECK ((quantity > 0));
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE payment ADD CONSTRAINT payment_amount_check CHECK ((amount >= (0)::numeric));
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE product ADD CONSTRAINT product_price_unit_check CHECK ((price_unit = ANY (ARRAY['item'::text, 'm2'::text, 'lm'::text])));
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE product_edit ADD CONSTRAINT product_edit_field_check CHECK ((field = ANY (ARRAY['name'::text, 'price'::text, 'photo'::text, 'extra'::text])));
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE product_surcharge ADD CONSTRAINT product_surcharge_unit_check CHECK ((unit = ANY (ARRAY['item'::text, 'm2'::text, 'lm'::text])));
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE review ADD CONSTRAINT review_rating_check CHECK (((rating >= 1) AND (rating <= 5)));
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE supplier_product ADD CONSTRAINT supplier_product_cost_price_check CHECK ((cost_price >= (0)::numeric));
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE supplier_product ADD CONSTRAINT supplier_product_price_unit_check CHECK ((price_unit = ANY (ARRAY['item'::text, 'm2'::text, 'lm'::text])));
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "order" ADD CONSTRAINT order_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES customer(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "order" ADD CONSTRAINT order_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES employee(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE chat_message ADD CONSTRAINT chat_message_thread_id_fkey FOREIGN KEY (thread_id) REFERENCES chat_threads(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE chat_threads ADD CONSTRAINT chat_threads_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES customer(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE chat_threads ADD CONSTRAINT chat_threads_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES employee(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE chat_threads ADD CONSTRAINT chat_threads_order_id_fkey FOREIGN KEY (order_id) REFERENCES "order"(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE installation_request ADD CONSTRAINT installation_request_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES customer(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE installation_request ADD CONSTRAINT installation_request_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES employee(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE installation_request ADD CONSTRAINT installation_request_order_id_fkey FOREIGN KEY (order_id) REFERENCES "order"(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE measurement_request ADD CONSTRAINT measurement_request_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES customer(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE measurement_request ADD CONSTRAINT measurement_request_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES employee(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE measurement_request ADD CONSTRAINT measurement_request_order_id_fkey FOREIGN KEY (order_id) REFERENCES "order"(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE measurement_result ADD CONSTRAINT measurement_result_measurement_id_fkey FOREIGN KEY (measurement_id) REFERENCES measurement_request(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE measurement_result ADD CONSTRAINT measurement_result_product_id_fkey FOREIGN KEY (product_id) REFERENCES product(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE notification ADD CONSTRAINT notification_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES customer(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE notification ADD CONSTRAINT notification_order_id_fkey FOREIGN KEY (order_id) REFERENCES "order"(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE order_event ADD CONSTRAINT order_event_order_id_fkey FOREIGN KEY (order_id) REFERENCES "order"(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE order_item ADD CONSTRAINT order_item_order_id_fkey FOREIGN KEY (order_id) REFERENCES "order"(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE order_item ADD CONSTRAINT order_item_product_id_fkey FOREIGN KEY (product_id) REFERENCES product(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE payment ADD CONSTRAINT payment_order_id_fkey FOREIGN KEY (order_id) REFERENCES "order"(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE price_import_log ADD CONSTRAINT price_import_log_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES employee(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE price_import_log ADD CONSTRAINT price_import_log_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES supplier(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE product ADD CONSTRAINT product_category_id_fkey FOREIGN KEY (category_id) REFERENCES category(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE product_characteristic ADD CONSTRAINT product_characteristic_product_id_fkey FOREIGN KEY (product_id) REFERENCES product(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE product_edit ADD CONSTRAINT product_edit_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES employee(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE product_edit ADD CONSTRAINT product_edit_product_id_fkey FOREIGN KEY (product_id) REFERENCES product(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE product_surcharge ADD CONSTRAINT product_surcharge_product_id_fkey FOREIGN KEY (product_id) REFERENCES product(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE review ADD CONSTRAINT review_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES customer(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE review ADD CONSTRAINT review_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES employee(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE review ADD CONSTRAINT review_order_id_fkey FOREIGN KEY (order_id) REFERENCES "order"(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE supplier_product ADD CONSTRAINT supplier_product_product_id_fkey FOREIGN KEY (product_id) REFERENCES product(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE supplier_product ADD CONSTRAINT supplier_product_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES supplier(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;

-- ── Індекси поза обмеженнями ──

CREATE INDEX IF NOT EXISTS customer_blocked_idx ON public.customer USING btree (blocked_at) WHERE (blocked_at IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_inst_customer ON public.installation_request USING btree (customer_id);
CREATE INDEX IF NOT EXISTS idx_inst_employee ON public.installation_request USING btree (employee_id);
CREATE INDEX IF NOT EXISTS idx_meas_customer ON public.measurement_request USING btree (customer_id);
CREATE INDEX IF NOT EXISTS idx_meas_employee ON public.measurement_request USING btree (employee_id);
CREATE INDEX IF NOT EXISTS idx_notification_customer ON public.notification USING btree (customer_id);
CREATE INDEX IF NOT EXISTS idx_notification_unsent ON public.notification USING btree (is_sent) WHERE (is_sent = false);
CREATE INDEX IF NOT EXISTS idx_order_customer ON public."order" USING btree (customer_id);
CREATE INDEX IF NOT EXISTS idx_order_employee ON public."order" USING btree (employee_id);
CREATE INDEX IF NOT EXISTS order_event_order_id_idx ON public.order_event USING btree (order_id, created_at);
CREATE INDEX IF NOT EXISTS idx_order_item_order ON public.order_item USING btree (order_id);
CREATE INDEX IF NOT EXISTS idx_payment_order ON public.payment USING btree (order_id);
CREATE UNIQUE INDEX IF NOT EXISTS payment_order_id_key ON public.payment USING btree (order_id);
CREATE INDEX IF NOT EXISTS product_edit_live_idx ON public.product_edit USING btree (product_id) WHERE (overwritten_at IS NULL);
CREATE INDEX IF NOT EXISTS product_surcharge_product_idx ON public.product_surcharge USING btree (product_id);
CREATE INDEX IF NOT EXISTS push_subscription_user_idx ON public.push_subscription USING btree (user_role, user_id);
CREATE INDEX IF NOT EXISTS review_employee_idx ON public.review USING btree (employee_id);
CREATE INDEX IF NOT EXISTS idx_sp_product ON public.supplier_product USING btree (product_id);
CREATE INDEX IF NOT EXISTS idx_sp_supplier ON public.supplier_product USING btree (supplier_id);

-- ── Подання ──

CREATE OR REPLACE VIEW measurement_estimate AS
SELECT mr.id AS measurement_id,
    mr.address,
    mr.scheduled_at,
    (c.first_name::text || ' '::text) || c.last_name::text AS customer_name,
    c.phone AS customer_phone,
    sum(r.subtotal) AS goods_total,
    COALESCE(inst.service_cost, 0::numeric) AS service_cost,
    sum(r.subtotal) + COALESCE(inst.service_cost, 0::numeric) AS grand_total
   FROM measurement_request mr
     JOIN customer c ON c.id = mr.customer_id
     LEFT JOIN measurement_result r ON r.measurement_id = mr.id
     LEFT JOIN installation_request inst ON inst.order_id = mr.order_id
  GROUP BY mr.id, mr.address, mr.scheduled_at, c.first_name, c.last_name, c.phone, inst.service_cost;

-- ── Функції ──
--
-- САМЕ ТУТ живе ціноутворення каталогу. recalc_sale_price рахує
-- product.sale_price із собівартості та націнки, і без неї в жодного
-- товару не буде ціни взагалі. Жоден описувач схем (зокрема Prisma)
-- цього блоку не відтворить — він знає лише таблиці.

CREATE OR REPLACE FUNCTION public._trg_after_payment_paid()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_customer_id   INT;
    v_customer_name TEXT;
    v_order_id      INT;
    v_meas_id       INT;
    v_inst_id       INT;
    v_total         NUMERIC(12,2);
    v_payment_type  TEXT;
BEGIN
    -- спрацьовуємо тільки коли status змінився саме на 'paid'
    IF NEW.status <> 'paid' OR OLD.status = 'paid' THEN
        RETURN NEW;
    END IF;

    -- беремо дані замовлення
    SELECT o.customer_id, o.total_amount,
           c.first_name || ' ' || c.last_name
    INTO v_customer_id, v_total, v_customer_name
    FROM "order" o
    JOIN customer c ON c.id = o.customer_id
    WHERE o.id = NEW.order_id;

    v_order_id    := NEW.order_id;
    v_payment_type := NEW.payment_system::TEXT;

    -- ДІЯ 1: сповіщення покупцю
    INSERT INTO notification (customer_id, order_id, type, channel, message)
    VALUES (
        v_customer_id,
        v_order_id,
        'payment_received',
        'sms',
        'Дякуємо, ' || v_customer_name || '! Оплату ' ||
        TO_CHAR(NEW.amount, 'FM999999.00') || ' грн прийнято (' ||
        v_payment_type || '). Замовлення №' || v_order_id || ' підтверджено.'
    );

    -- ДІЯ 2: замір → виконано
    UPDATE measurement_request
    SET status = 'completed'
    WHERE order_id = v_order_id AND status <> 'completed';

    -- ДІЯ 3: монтаж → in_progress (або створити якщо немає)
    SELECT id INTO v_inst_id
    FROM installation_request
    WHERE order_id = v_order_id
    LIMIT 1;

    IF v_inst_id IS NOT NULL THEN
        UPDATE installation_request
        SET status = 'in_progress'
        WHERE id = v_inst_id;
    ELSE
        -- якщо заявку на монтаж ще не створили — створюємо автоматично
        SELECT customer_id INTO v_customer_id FROM "order" WHERE id = v_order_id;
        INSERT INTO installation_request
            (customer_id, order_id, address, scheduled_at, status, notes)
        SELECT
            v_customer_id,
            v_order_id,
            mr.address,
            NOW() + INTERVAL '3 days',  -- дефолт: через 3 дні, менеджер уточнить
            'in_progress',
            'Створено автоматично після оплати'
        FROM measurement_request mr
        WHERE mr.order_id = v_order_id
        LIMIT 1;
    END IF;

    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public._trg_category_markup()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    -- Тільки коли відсоток справді змінився: перейменування категорії
    -- не привід перераховувати тисячі рядків.
    IF NEW.markup_percent IS DISTINCT FROM OLD.markup_percent THEN
        PERFORM recalc_category_prices(NEW.id);
    END IF;
    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public._trg_default_markup()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
    r RECORD;
BEGIN
    IF NEW.key = 'default_markup_percent'
       AND NEW.value IS DISTINCT FROM OLD.value THEN
        FOR r IN SELECT id FROM product LOOP
            PERFORM recalc_sale_price(r.id);
        END LOOP;
    END IF;
    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public._trg_measurement_result_price()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    SELECT sale_price INTO NEW.unit_price FROM product WHERE id = NEW.product_id;
    NEW.subtotal := ROUND(COALESCE(NEW.unit_price, 0) * NEW.quantity, 2);
    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public._trg_product_markup()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    PERFORM recalc_sale_price(NEW.id);
    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public._trg_set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public._trg_supplier_product()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    IF TG_OP = 'DELETE' THEN
        PERFORM recalc_sale_price(OLD.product_id);
        RETURN OLD;
    END IF;
    PERFORM recalc_sale_price(NEW.product_id);
    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.recalc_category_prices(p_category_id integer)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE
    r RECORD;
BEGIN
    FOR r IN SELECT id FROM product WHERE category_id = p_category_id LOOP
        PERFORM recalc_sale_price(r.id);
    END LOOP;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.recalc_sale_price(p_id integer)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_min_cost     NUMERIC(10,2);
    v_cat_id       INT;
    v_own_markup   NUMERIC(5,2);
    v_cat_markup   NUMERIC(5,2);
    v_def_markup   NUMERIC(5,2);
    v_markup       NUMERIC(5,2);
BEGIN
    SELECT MIN(cost_price) INTO v_min_cost
    FROM supplier_product
    WHERE product_id = p_id AND is_available = TRUE;

    -- немає жодного постачальника — ціна невідома
    IF v_min_cost IS NULL THEN
        UPDATE product SET sale_price = NULL, updated_at = NOW() WHERE id = p_id;
        RETURN;
    END IF;

    SELECT category_id, markup_percent INTO v_cat_id, v_own_markup
    FROM product WHERE id = p_id;

    IF v_own_markup IS NOT NULL THEN
        v_markup := v_own_markup;
    ELSE
        SELECT markup_percent INTO v_cat_markup FROM category WHERE id = v_cat_id;
        IF v_cat_markup IS NOT NULL THEN
            v_markup := v_cat_markup;
        ELSE
            SELECT value::NUMERIC INTO v_def_markup
            FROM shop_setting WHERE key = 'default_markup_percent';
            v_markup := COALESCE(v_def_markup, 30);
        END IF;
    END IF;

    UPDATE product
    SET sale_price = ROUND(v_min_cost * (1 + v_markup / 100), 2),
        updated_at = NOW()
    WHERE id = p_id;
END;
$function$
;

-- ── Тригери ──
-- DROP перед CREATE, бо CREATE TRIGGER не має IF NOT EXISTS.

DROP TRIGGER IF EXISTS trg_category_markup ON "category";
CREATE TRIGGER trg_category_markup AFTER UPDATE ON public.category FOR EACH ROW EXECUTE FUNCTION _trg_category_markup();

DROP TRIGGER IF EXISTS trg_measurement_result_price ON "measurement_result";
CREATE TRIGGER trg_measurement_result_price BEFORE INSERT OR UPDATE OF product_id, quantity ON public.measurement_result FOR EACH ROW EXECUTE FUNCTION _trg_measurement_result_price();

DROP TRIGGER IF EXISTS trg_order_updated_at ON "order";
CREATE TRIGGER trg_order_updated_at BEFORE UPDATE ON public."order" FOR EACH ROW EXECUTE FUNCTION _trg_set_updated_at();

DROP TRIGGER IF EXISTS trg_after_payment_paid ON "payment";
CREATE TRIGGER trg_after_payment_paid AFTER UPDATE OF status ON public.payment FOR EACH ROW EXECUTE FUNCTION _trg_after_payment_paid();

DROP TRIGGER IF EXISTS trg_product_markup ON "product";
CREATE TRIGGER trg_product_markup AFTER UPDATE OF markup_percent ON public.product FOR EACH ROW EXECUTE FUNCTION _trg_product_markup();

DROP TRIGGER IF EXISTS trg_default_markup ON "shop_setting";
CREATE TRIGGER trg_default_markup AFTER UPDATE ON public.shop_setting FOR EACH ROW EXECUTE FUNCTION _trg_default_markup();

DROP TRIGGER IF EXISTS trg_supplier_product ON "supplier_product";
CREATE TRIGGER trg_supplier_product AFTER INSERT OR DELETE OR UPDATE OF cost_price, is_available ON public.supplier_product FOR EACH ROW EXECUTE FUNCTION _trg_supplier_product();

-- ── Наявні міграції позначаємо накоченими ──
--
-- Знімок вище знятий із бази, яка ВЖЕ пройшла їх усі, тож їхній
-- результат тут і так є. Без цього блоку на чистому сервері вони
-- пішли б удруге: частина витримала б це (IF NOT EXISTS), частина
-- ні — і розгортання впало б на рівному місці.
--
-- ON CONFLICT, бо на вже наповненій базі частина рядків тут є.

INSERT INTO schema_migrations (filename) VALUES
  ('001-chat-attachments.sql'),
  ('002-chat-message-edited.sql'),
  ('003-measurement-coordinates.sql'),
  ('004-payment-one-per-order.sql'),
  ('005-installation-request-from-client.sql'),
  ('006-request-extra-notes.sql'),
  ('007-order-lifecycle.sql'),
  ('008-measured-sizes.sql'),
  ('009-customer-block.sql'),
  ('010-chat-attachment-name.sql'),
  ('011-category-markup-recalc.sql'),
  ('012-supplier-abwehr.sql'),
  ('013-clear-product-markup-overrides.sql'),
  ('014-chat-thread-employee-backfill.sql'),
  ('015-supplier-kupizamok.sql'),
  ('016-product-edit-journal.sql')
ON CONFLICT (filename) DO NOTHING;

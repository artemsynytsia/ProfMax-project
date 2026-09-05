# Редагування товару в каталозі менеджера — план реалізації

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Менеджер править назву, ціну, фото й характеристики товару
просто на картці каталогу; імпорт лишається сильнішим і попереджає перед
перезаписом.

**Architecture:** Правка йде на ГРУПУ згортання каталогу
(`name` + `image_url`), а не на один `product.id`. Ціна пишеться в
`product.markup_percent` зворотним рахунком — `sale_price` перераховує
наявний тригер `recalc_sale_price`. Кожна правка лягає в журнал
`product_edit`; імпорт бачить живі записи журналу й вимагає підтвердження.

**Tech Stack:** Node 20+ / Express 5 / PostgreSQL 15 / `pg` / multer 2 /
React 19 + TypeScript / Vite / CSS Modules. Тести — вбудований
`node --test` (`node:test` + `node:assert`).

**Спека:** `docs/superpowers/specs/2026-09-04-product-inline-edit-design.md`

## Global Constraints

- **Коментарі українською й пояснюють ПРИЧИНУ, а не дію.** Це стиль
  усього проєкту: не «сортуємо масив», а «сортуємо, бо інакше…». Кожен
  нетривіальний вибір несе рядок про те, що було б без нього.
- **Тести — тільки чисті функції, без бази.** Так побудовані всі наявні:
  `catalogQuery.test.js`, `openingSize.test.js`, `orderItems.test.js`.
  Запуск: `npm test` у `profmax-server` (це `node --test`).
- **Перевірка проти справжньої бази — скриптом у `scripts/`**, за зразком
  `scripts/check-gorgania.js`. Скрипт завжди закінчується `ROLLBACK`.
- **Надписи інтерфейсу — у `*.copy.ts`**, обома мовами (`uk`, `en`).
  Ніяких рядків прямо в JSX, окрім тих, що вже там є.
- **CSS Modules; токени оголошуються в самому модулі** (`--surface`,
  `--text`, `--border`…), глобального набору в проєкті немає.
- **Темна тема — через `:global(:root[data-theme='dark'])`.**
- **Будь-який ховер — тільки всередині
  `@media (hover: hover) and (pointer: fine)`**, інакше на тачскріні
  стан залипає назавжди.
- **Стеля націнки — `999.99`** (колонка `markup_percent` має тип
  `NUMERIC(5,2)`). Перевищення дає `numeric field overflow`.
- **Захищений ключ `extra` — `subcategory`.** За ним фільтрує
  `catalogQuery.js`; прибрати його означає прибрати товар із навігації.
- **Обводка редагування:** `outline: 2px solid var(--edit-outline,
  currentColor); outline-offset: 3px`. Ніякого `border` — він зсуває
  розкладку.

## File Structure

| Файл | Відповідальність |
|---|---|
| `profmax-server/migrations/016-product-edit-journal.sql` | Таблиця `product_edit` та індекс живих правок |
| `profmax-server/routes/catalogEdit.js` | Чисті помічники (валідація, зворотна націнка, `extra`) — нічого не require, щоб тест не тягнув базу |
| `profmax-server/routes/catalogEditRoutes.js` | Роутер `PATCH /product`. Окремо від помічників — так само, як catalogQuery.js і products.js |
| `profmax-server/routes/catalogEdit.test.js` | Тести чистих помічників |
| `profmax-server/middleware/uploadPhoto.js` | Приймання ОДНОГО зображення в пам'ять |
| `profmax-server/scripts/check-catalog-edit.js` | Звірка зі справжньою базою, завжди `ROLLBACK` |
| `profmax-server/server.js` | Монтування роутера (правка) |
| `profmax-server/routes/priceImport.js` | Перевірка `confirmEdits` (правка) |
| `profmax-server/routes/manager.js` | Лічильник власних цін у `/suppliers` (правка) |
| `profmax-client/src/type/product.ts` | Поле `imagePath` — сирий шлях, ключ групи (правка) |
| `profmax-client/src/lib/catalog.api.ts` | `imagePath` у `toProduct`; функції правки (правка) |
| `profmax-client/src/components/product/ProductCard.tsx` | Проп `onEdit`, олівці, обводка (правка) |
| `profmax-client/src/components/product/ProductCard.module.css` | `.editing`, `.editIcon` (правка) |
| `profmax-client/src/components/product/EditablePart.tsx` | Обгортка одного редагованого місця: олівець ПЕРЕД вмістом, обводка, утримання |
| `profmax-client/src/components/product/InlineField.tsx` | Поле вводу на місці тексту — назва, ціна, характеристика |
| `profmax-client/src/components/product/PhotoField.tsx` | Зона завантаження на місці фото, за зразком `.drop` з `ImportModal` |
| `profmax-client/src/components/product/InlineEdit.module.css` | Стилі обох полів правки |
| `profmax-client/src/hooks/useCatalogSearch.ts` | `refresh()` — заміна списку після правки (правка) |
| `profmax-client/src/components/pages/customer/catalog/ProductGrid.tsx` | Прокидає `onEdit`, `editing`, `editor` (правка) |
| `profmax-client/src/components/pages/customer/catalog/CatalogPage.tsx` | Стан правки, збереження, побудова поля (правка) |
| `profmax-client/src/components/pages/manager/ImportModal.tsx` | Смуга попередження, лічильник (правка) |
| `profmax-client/src/components/pages/manager/ImportModal.module.css` | `.warnRow` (правка) |
| `profmax-client/src/components/pages/manager/Manager.copy.ts` | Надписи попередження й лічильника (правка) |
| `profmax-client/src/components/pages/customer/catalog/Catalog.copy.ts` | Надписи правки (правка) |

---

### Task 1: Журнал правок у базі

**Files:**
- Create: `profmax-server/migrations/016-product-edit-journal.sql`

**Interfaces:**
- Consumes: нічого
- Produces: таблиця `product_edit(id, product_id, field, old_value,
  new_value, employee_id, edited_at, overwritten_at)` та частковий індекс
  `product_edit_live_idx`. Значення `field` — рівно
  `'name' | 'price' | 'photo' | 'extra'`.

- [ ] **Step 1: Написати міграцію**

Створити `profmax-server/migrations/016-product-edit-journal.sql`:

```sql
-- ============================================================
--  016 — журнал ручних правок каталогу
--
--  НАВІЩО ОКРЕМА ТАБЛИЦЯ, А НЕ КОЛОНКА-ПРАПОРЕЦЬ У product.
--
--  Прапорця «редаговано» вистачило б рівно на одне питання — «чи
--  чіпали?». Але їх три:
--
--    — скільки товарів постачальника мають ручну ціну (це число
--      показує рядок постачальника у вікні імпорту);
--    — чи є ЖИВІ правки, які новий прайс от-от затре (від цього
--      залежить, чи питати підтвердження);
--    — яким значення було до правки (щоб колись зробити відкат).
--
--  Прапорець не переживає перезапис: імпорт скинув би його, і історія
--  зникла б разом із можливістю порахувати перші два.
--
--  overwritten_at ставить сам імпорт. Живою вважається правка, у якої
--  він порожній.
-- ============================================================

CREATE TABLE IF NOT EXISTS product_edit (
    id             SERIAL PRIMARY KEY,
    product_id     INT  NOT NULL REFERENCES product(id)  ON DELETE CASCADE,
    field          TEXT NOT NULL CHECK (field IN ('name', 'price', 'photo', 'extra')),
    -- Значення зберігаємо текстом, бо поля різнотипні: назва це рядок,
    -- ціна — число, extra — шматок JSON. Окремі колонки під кожен тип
    -- дали б таблицю, де три з чотирьох завжди порожні.
    old_value      TEXT,
    new_value      TEXT,
    -- SET NULL, а не CASCADE: звільнення співробітника не привід
    -- викидати історію правок каталогу.
    employee_id    INT REFERENCES employee(id) ON DELETE SET NULL,
    edited_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    overwritten_at TIMESTAMPTZ
);

-- Частковий індекс: усі запити цієї таблиці питають саме про ЖИВІ
-- правки. Перезаписані потрібні лише історії, і тримати їх в індексі
-- означало б платити за рядки, яких ніхто не шукає.
CREATE INDEX IF NOT EXISTS product_edit_live_idx
    ON product_edit (product_id)
    WHERE overwritten_at IS NULL;
```

- [ ] **Step 2: Накотити міграцію**

```bash
cd profmax-server && node migrations/run.js
```

Очікується рядок про застосування `016-product-edit-journal.sql`.

- [ ] **Step 3: Переконатися, що таблиця й індекс на місці**

```bash
cd profmax-server && node -e "require('dotenv').config();const p=require('./db');(async()=>{const c=await p.query(\"select column_name,data_type from information_schema.columns where table_name='product_edit' order by ordinal_position\");console.table(c.rows);const i=await p.query(\"select indexname from pg_indexes where tablename='product_edit'\");console.log(i.rows);await p.end();})()"
```

Очікується 8 колонок і два індекси: `product_edit_pkey`,
`product_edit_live_idx`.

- [ ] **Step 4: Повторний запуск нічого не робить**

```bash
cd profmax-server && node migrations/run.js
```

Очікується: `016` більше не згадується — `schema_migrations` уже його
знає.

- [ ] **Step 5: Коміт**

```bash
git add profmax-server/migrations/016-product-edit-journal.sql
git commit -m "feat(db): журнал ручних правок каталогу

Окрема таблиця, а не колонка-прапорець у product: прапорець не
переживає перезапис імпортом, а з нього треба рахувати і скільки
товарів мають ручну ціну, і чи є живі правки, які новий прайс затре."
```

---

### Task 2: Чисті помічники правки

**Files:**
- Create: `profmax-server/routes/catalogEdit.js`
- Test: `profmax-server/routes/catalogEdit.test.js`

**Interfaces:**
- Consumes: нічого
- Produces (з `catalogEdit.js`):
  - `MAX_MARKUP: number` — `999.99`
  - `maxPriceFor(cost: number): number`
  - `markupFromPrice(price: number, cost: number): number`
  - `normalizeEdit(body: object): { error: string } | { group: { name: string, imageUrl: string }, field: 'name'|'price'|'photo'|'extra', value?: string|number, key?: string }`
  - `applyExtra(current: object|null, key: string, value: string|null): object`

- [ ] **Step 1: Написати тести, які падають**

Створити `profmax-server/routes/catalogEdit.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert');
const {
  MAX_MARKUP,
  maxPriceFor,
  markupFromPrice,
  normalizeEdit,
  applyExtra,
} = require('./catalogEdit');

// ── Зворотна націнка ──

test('націнка, порахована назад, дає рівно задану ціну', () => {
  const cost = 2640;
  const markup = markupFromPrice(3300, cost);
  // Так само рахує recalc_sale_price у базі
  assert.equal(Math.round(cost * (1 + markup / 100) * 100) / 100, 3300);
});

test('ціна нижча за собівартість дає відʼємну націнку, а не помилку', () => {
  // Продаж у мінус — рішення менеджера, а не помилка вводу: розпродаж
  // залишків існує. Забороняти це на рівні арифметики не наша справа.
  assert.ok(markupFromPrice(2000, 2640) < 0);
});

test('націнка округлена до сотих — стільки тримає NUMERIC(5,2)', () => {
  const markup = markupFromPrice(3333.33, 2640);
  assert.equal(markup, Math.round(markup * 100) / 100);
});

test('стеля ціни не перевищує того, що вміщає NUMERIC(5,2)', () => {
  const cost = 2640;
  assert.ok(markupFromPrice(maxPriceFor(cost), cost) <= MAX_MARKUP);
});

// ── Розбір тіла запиту ──

test('невідоме поле відхиляється', () => {
  const out = normalizeEdit({ field: 'sale_price', group: { name: 'ПК-01' } });
  assert.ok(out.error);
});

test('без назви групи правити нічого', () => {
  assert.ok(normalizeEdit({ field: 'name', value: 'Нова' }).error);
});

test('порожнє фото і null — той самий ключ групи, що й у каталозі', () => {
  const a = normalizeEdit({ field: 'name', value: 'Нова', group: { name: 'ПК-01', imageUrl: null } });
  const b = normalizeEdit({ field: 'name', value: 'Нова', group: { name: 'ПК-01', imageUrl: '' } });
  assert.equal(a.group.imageUrl, '');
  assert.deepEqual(a.group, b.group);
});

test('порожня назва відхиляється, пробіли всередині схлопуються', () => {
  assert.ok(normalizeEdit({ field: 'name', value: '   ', group: { name: 'ПК-01' } }).error);
  const ok = normalizeEdit({ field: 'name', value: '  Двері   Форте  ', group: { name: 'ПК-01' } });
  assert.equal(ok.value, 'Двері Форте');
});

test('ціна має бути додатним числом', () => {
  for (const value of ['', null, 0, -5, 'дорого']) {
    assert.ok(normalizeEdit({ field: 'price', value, group: { name: 'ПК-01' } }).error, `${value} прийнято`);
  }
  assert.equal(normalizeEdit({ field: 'price', value: '3300', group: { name: 'ПК-01' } }).value, 3300);
});

test('підкатегорію правити не можна — за нею працює навігація', () => {
  const out = normalizeEdit({ field: 'extra', key: 'subcategory', value: 'інше', group: { name: 'ПК-01' } });
  assert.ok(out.error);
});

// ── Складання extra ──

test('новий ключ дописується, наявний переписується', () => {
  assert.deepEqual(applyExtra({ Профіль: 'WDS' }, 'Колір', 'дуб'), { Профіль: 'WDS', Колір: 'дуб' });
  assert.deepEqual(applyExtra({ Колір: 'сірий' }, 'Колір', 'дуб'), { Колір: 'дуб' });
});

test('порожнє значення прибирає характеристику', () => {
  assert.deepEqual(applyExtra({ Профіль: 'WDS', Колір: 'дуб' }, 'Колір', ''), { Профіль: 'WDS' });
});

test('subcategory переживає будь-яку правку extra', () => {
  const out = applyExtra({ subcategory: 'handles', Колір: 'дуб' }, 'Колір', 'сірий');
  assert.equal(out.subcategory, 'handles');
});

test('applyExtra не псує вхідний обʼєкт', () => {
  const current = { Колір: 'дуб' };
  applyExtra(current, 'Колір', 'сірий');
  assert.deepEqual(current, { Колір: 'дуб' });
});
```

- [ ] **Step 2: Запустити тести — мають упасти**

```bash
cd profmax-server && npm test -- routes/catalogEdit.test.js
```

Очікується: `Cannot find module './catalogEdit'`.

- [ ] **Step 3: Написати помічники**

Створити `profmax-server/routes/catalogEdit.js`:

```js
// ============================================================
//  routes/catalogEdit.js — ручна правка товару в каталозі
//
//  Правка застосовується до ГРУПИ, а не до одного рядка. У каталозі
//  одна картка — це `DISTINCT ON (name, image_url)` над кількома
//  десятками рядків product (див. catalogQuery.js). Перейменування
//  представника розвалило б групу навпіл: одна картка з новою назвою і
//  вісімнадцять зі старою.
//
//  Ціни тут теж немає в тому вигляді, у якому її ввели. sale_price
//  рахує тригер recalc_sale_price із собівартості й націнки, і будь-яке
//  число, записане в цю колонку напряму, живе рівно до наступної зміни
//  курсу або прайсу. Тому правка ціни рахує НАЦІНКУ назад.
// ============================================================

/**
 * Стеля націнки.
 *
 * Не наша вигадка: колонка product.markup_percent має тип NUMERIC(5,2),
 * тобто більше за 999.99 в неї фізично не влізе. Без цієї перевірки
 * менеджер, який вписав завелику ціну, отримував би «numeric field
 * overflow» — тобто 500-ту замість пояснення.
 */
const MAX_MARKUP = 999.99;

const FIELDS = new Set(['name', 'price', 'photo', 'extra']);

/**
 * Ключі extra, які правити не можна.
 *
 * subcategory — не характеристика товару, а навігація каталогу: саме за
 * ним фільтрує `pc.extra->>'subcategory' ILIKE $n`. Прибрати його
 * означає прибрати товар із підкатегорії, тобто зробити його
 * недосяжним, не чіпаючи жодного видимого поля.
 */
const PROTECTED_EXTRA_KEYS = new Set(['subcategory']);

/** Найдорожча ціна, яку ще можна виразити націнкою від цієї собівартості. */
function maxPriceFor(cost) {
  // Вниз, а не за правилами: округлення вгору дало б ціну, яку функція
  // назвала допустимою, а база наступним рядком відхилила б.
  return Math.floor(cost * (1 + MAX_MARKUP / 100) * 100) / 100;
}

/** Націнка у відсотках, за якої recalc_sale_price дасть саме цю ціну. */
function markupFromPrice(price, cost) {
  // До сотих — рівно стільки тримає NUMERIC(5,2). Через це округлення
  // ціна може розійтися із заданою на копійку, тому ендпоїнт віддає
  // sale_price, перечитаний із бази, а не те число, яке ввели.
  return Math.round((price / cost - 1) * 10000) / 100;
}

/** Розбір тіла PATCH. Повертає або { error }, або готову правку. */
function normalizeEdit(body) {
  const field = String(body?.field ?? '');
  if (!FIELDS.has(field)) return { error: 'Невідоме поле для правки' };

  const rawName = body?.group?.name;
  if (typeof rawName !== 'string' || !rawName.trim()) {
    return { error: 'Не вказано, який товар правимо' };
  }

  // null і '' — той самий «без фото», яким групує каталог
  // (COALESCE(image_url, '')). Якби ми лишили null, запит не знайшов би
  // жодного рядка й правка тихо не сталася б.
  const rawImage = body?.group?.imageUrl;
  const group = {
    name: rawName,
    imageUrl: rawImage === null || rawImage === undefined ? '' : String(rawImage),
  };

  if (field === 'name') {
    // Пробіли схлопуються так само, як у clean() імпортера: інакше
    // «ПК-01» і «ПК-01 » стануть різними групами.
    const value = String(body?.value ?? '').replace(/\s+/g, ' ').trim();
    if (!value) return { error: 'Назва не може бути порожньою' };
    if (value.length > 255) return { error: 'Назва задовга — максимум 255 символів' };
    return { group, field, value };
  }

  if (field === 'price') {
    const value = Number(body?.value);
    if (!Number.isFinite(value) || value <= 0) {
      return { error: 'Ціна має бути додатним числом' };
    }
    return { group, field, value };
  }

  if (field === 'extra') {
    const key = String(body?.key ?? '').trim();
    if (!key) return { error: 'Не вказано, яку характеристику правимо' };
    if (PROTECTED_EXTRA_KEYS.has(key)) {
      return { error: 'Підкатегорію змінити не можна: за нею працює навігація каталогу' };
    }
    const value = body?.value === null || body?.value === undefined ? null : String(body.value).trim();
    return { group, field, key, value };
  }

  // photo — саме зображення приходить окремим полем форми, у тілі його немає
  return { group, field };
}

/** Новий вміст extra після правки одного ключа. */
function applyExtra(current, key, value) {
  const next = { ...(current ?? {}) };

  // Порожнє значення означає «прибрати характеристику»: окрема кнопка
  // видалення поруч із полем вводу дублювала б той самий намір.
  if (value === null || value === '') delete next[key];
  else next[key] = value;

  // Пояс поверх шлейок: normalizeEdit уже не пускає subcategory в key,
  // але відновлюємо його й тут — втратити його означає прибрати товар
  // із навігації, і ціна помилки надто висока для одного захисту.
  if (current?.subcategory !== undefined) next.subcategory = current.subcategory;

  return next;
}

module.exports = { MAX_MARKUP, maxPriceFor, markupFromPrice, normalizeEdit, applyExtra };
```

- [ ] **Step 4: Запустити тести — мають пройти**

```bash
cd profmax-server && npm test -- routes/catalogEdit.test.js
```

Очікується: усі тести `pass`, жодного `fail`.

- [ ] **Step 5: Переконатися, що решта тестів не зламалась**

```bash
cd profmax-server && npm test
```

Очікується: `fail 0`.

- [ ] **Step 6: Коміт**

```bash
git add profmax-server/routes/catalogEdit.js profmax-server/routes/catalogEdit.test.js
git commit -m "feat(catalog): чисті помічники ручної правки товару

Зворотна націнка, стеля NUMERIC(5,2), розбір тіла запиту й складання
extra із захистом subcategory. Без бази — усе перевіряється тестом."
```

---

### Task 3: Ендпоїнт правки

**Files:**
- Modify: `profmax-server/routes/catalogEdit.js` (дописати роутер)
- Create: `profmax-server/middleware/uploadPhoto.js`
- Modify: `profmax-server/server.js` (монтування)
- Create: `profmax-server/scripts/check-catalog-edit.js`

**Interfaces:**
- Consumes: `MAX_MARKUP`, `maxPriceFor`, `markupFromPrice`,
  `normalizeEdit`, `applyExtra` із Task 2; `saveImage(buffer,
  originalName): string` із `importers/sheetImages.js`;
  `requireRole('manager')` із `middleware/roles.js`.
- Produces: `PATCH /api/manager/catalog/product` →
  `{ updated: number, salePrice: number | null, imageUrl?: string }`.
  Помилка — `{ error: string }` зі статусом 400/404/409.

- [ ] **Step 1: Мідлвар для одного зображення**

Створити `profmax-server/middleware/uploadPhoto.js`:

```js
// ============================================================
//  middleware/uploadPhoto.js — приймання ОДНОГО зображення товару
//
//  Окремо від uploadPrice: там .xlsx до 25 МБ, тут картинка до 5. Один
//  мідлвар на двох означав би або 25 МБ на фото (сховище засмічується
//  чиїмось випадковим RAW), або 5 МБ на прайс (важкі файли з фото
//  перестали б завантажуватись зовсім).
//
//  Пам'ять, а не диск: далі буфер іде в saveImage(), який сам кладе
//  файл під іменем-хешем. Проміжна копія на диску лишалася б сміттям.
// ============================================================

const multer = require('multer');

const MAX_BYTES = 5 * 1024 * 1024;

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp']);

const uploadPhoto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    // Розширення вирішує, MIME лише відсіює стороннє — так само, як в
    // uploadPrice: тип із браузера ненадійний.
    const okExt = /\.(jpe?g|png|webp)$/i.test(file.originalname);
    if (!okExt || !ALLOWED.has(file.mimetype)) {
      return cb(Object.assign(new Error('Потрібне зображення — JPG, PNG або WebP'), { status: 415 }));
    }
    cb(null, true);
  },
});

module.exports = uploadPhoto;
```

- [ ] **Step 2: Дописати роутер у `catalogEdit.js`**

Замінити останній рядок `module.exports = {...}` на наступний блок
(решта файлу з Task 2 лишається без змін):

```js
// ── Роутер ──────────────────────────────────────────────────

const router = require('express').Router();
const pool = require('../db');
const auth = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const uploadPhoto = require('../middleware/uploadPhoto');
const { saveImage } = require('../importers/sheetImages');

router.use(auth, requireRole('manager'));

/**
 * PATCH /api/manager/catalog/product
 *
 * Тіло — або JSON, або multipart (коли міняють фото):
 *   group: { name, imageUrl }   ← АДРЕСА групи, тобто значення ДО правки
 *   field: 'name' | 'price' | 'photo' | 'extra'
 *   key                          ← лише для extra
 *   value                        ← нове значення (для photo — файл)
 *
 * group.name і value розведені навмисно. Одне поле `name` для обох
 * ролей — адреси й нового значення — найкоротший шлях до запиту, який
 * перейменовує не ту групу.
 */
router.patch('/product', uploadPhoto.single('photo'), async (req, res, next) => {
  const client = await pool.connect();
  try {
    // multipart приносить усе рядками, тому group приходить як JSON-текст
    const body = req.is('multipart/form-data')
      ? { ...req.body, group: JSON.parse(req.body.group ?? '{}') }
      : req.body;

    const edit = normalizeEdit(body);
    if (edit.error) return res.status(400).json({ error: edit.error });
    if (edit.field === 'photo' && !req.file) {
      return res.status(400).json({ error: 'Файл зображення не надіслано' });
    }

    await client.query('BEGIN');

    // FOR UPDATE: між читанням групи й записом сюди може прийти імпорт,
    // і половина рядків поїхала б за прайсом, а половина за правкою.
    const { rows: group } = await client.query(
      `SELECT p.id, p.sale_price,
              (SELECT MIN(sp.cost_price) FROM supplier_product sp
                WHERE sp.product_id = p.id AND sp.is_available) AS cost
         FROM product p
        WHERE p.name = $1 AND COALESCE(p.image_url, '') = $2 AND p.is_active = TRUE
        ORDER BY p.id
        FOR UPDATE`,
      [edit.group.name, edit.group.imageUrl],
    );

    if (!group.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Товар не знайдено — можливо, каталог уже оновили' });
    }

    const ids = group.map((r) => r.id);
    const journal = [];
    let salePrice = null;
    let imageUrl;

    if (edit.field === 'name') {
      journal.push(['name', edit.group.name, edit.value]);
      await client.query('UPDATE product SET name = $1, updated_at = NOW() WHERE id = ANY($2::int[])',
        [edit.value, ids]);

    } else if (edit.field === 'price') {
      // Собівартість беремо НАЙМЕНШУ по групі — рівно ту, з якої
      // recalc_sale_price рахує ціну картки.
      const costs = group.map((r) => Number(r.cost)).filter((c) => Number.isFinite(c) && c > 0);
      if (!costs.length) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          error: 'У цього товару немає доступного постачальника, тому ціну нема від чого рахувати',
        });
      }
      const minCost = Math.min(...costs);
      const ceiling = maxPriceFor(minCost);
      if (edit.value > ceiling) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          error: `Ціна не може бути більшою за ${ceiling.toLocaleString('uk-UA')} ₴ — це межа націнки в базі`,
        });
      }

      // ОДНАКОВА НАЦІНКА на всі рядки, а не однакова ціна. Собівартість
      // декорів різна, і рівна ціна знищила б розкид: приставка «від»
      // на картці стала б неправдою, а дорожчий декор продавався б за
      // ціною дешевого.
      const markup = markupFromPrice(edit.value, minCost);
      // Старою ціною записуємо ту, що показувала картка, — найдешевшу в
      // групі. Журнал, у якому old_value завжди null, не дав би зробити
      // відкат, заради якого колонку й заводили.
      const wasPrice = group
        .map((r) => r.sale_price)
        .filter((v) => v !== null)
        .map(Number)
        .sort((a, b) => a - b)[0];
      journal.push(['price', wasPrice === undefined ? null : String(wasPrice), String(edit.value)]);
      // markup_percent мусить бути в списку колонок: тригер
      // trg_product_markup оголошений як UPDATE OF markup_percent, і без
      // цієї колонки він просто не спрацює.
      await client.query('UPDATE product SET markup_percent = $1 WHERE id = ANY($2::int[])',
        [markup, ids]);

    } else if (edit.field === 'photo') {
      // Той самий saveImage, що в імпорті: два способи класти файл у
      // uploads/catalog розійшлися б за іменуванням.
      imageUrl = saveImage(req.file.buffer, req.file.originalname);
      journal.push(['photo', edit.group.imageUrl || null, imageUrl]);
      await client.query('UPDATE product SET image_url = $1, updated_at = NOW() WHERE id = ANY($2::int[])',
        [imageUrl, ids]);

    } else {
      // extra. Кожен рядок групи має свій набір характеристик, тому
      // читаємо й пишемо по одному, а не однією командою на всіх.
      const { rows: chars } = await client.query(
        'SELECT product_id, extra FROM product_characteristic WHERE product_id = ANY($1::int[])',
        [ids],
      );
      const byProduct = new Map(chars.map((r) => [r.product_id, r.extra]));

      for (const id of ids) {
        const current = byProduct.get(id) ?? null;
        const next = applyExtra(current, edit.key, edit.value);
        journal.push(['extra', JSON.stringify(current ?? {}), JSON.stringify(next), id]);

        // UPDATE, а потім INSERT — так само, як в імпорті. ON CONFLICT
        // (product_id) тут не працює: унікального індексу на цю колонку
        // в базі немає, і запит просто впав би.
        const { rowCount } = await client.query(
          'UPDATE product_characteristic SET extra = $1 WHERE product_id = $2',
          [JSON.stringify(next), id],
        );
        if (rowCount === 0) {
          await client.query(
            'INSERT INTO product_characteristic (product_id, extra) VALUES ($1, $2)',
            [id, JSON.stringify(next)],
          );
        }
      }
    }

    // Журнал: по рядку на кожен зачеплений товар. Записи з попередніх
    // правок ТИХ САМИХ полів лишаються живими — їх гасить лише імпорт.
    for (const [field, oldValue, newValue, onlyId] of journal) {
      const targets = onlyId ? [onlyId] : ids;
      await client.query(
        `INSERT INTO product_edit (product_id, field, old_value, new_value, employee_id)
         SELECT id, $2, $3, $4, $5 FROM unnest($1::int[]) AS id`,
        [targets, field, oldValue, newValue, req.user.id],
      );
    }

    // Ціну перечитуємо ПІСЛЯ тригера: через округлення націнки до сотих
    // вона може розійтися із заданою на копійку, і показати намір
    // замість факту означало б збрехати картці.
    const { rows: after } = await client.query(
      'SELECT MIN(sale_price) AS price FROM product WHERE id = ANY($1::int[])', [ids],
    );
    salePrice = after[0].price === null ? null : Number(after[0].price);

    await client.query('COMMIT');
    res.json({ updated: ids.length, salePrice, ...(imageUrl ? { imageUrl } : {}) });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  } finally {
    client.release();
  }
});

module.exports = {
  router,
  MAX_MARKUP,
  maxPriceFor,
  markupFromPrice,
  normalizeEdit,
  applyExtra,
};
```

- [ ] **Step 3: Поправити імпорт у тесті**

`catalogEdit.js` тепер віддає ще й `router`, але імена помічників ті
самі — `catalogEdit.test.js` міняти не треба. Перевірити:

```bash
cd profmax-server && npm test
```

Очікується: `fail 0`.

- [ ] **Step 4: Змонтувати роутер**

У `profmax-server/server.js` після рядка 30 додати:

```js
const catalogEditRoutes = require('./routes/catalogEdit');
```

І серед `app.use(...)` — **перед** `app.use('/api/manager', managerRoutes)`,
поруч із рядком 75:

```js
// Перед '/api/manager': Express бере ПЕРШИЙ збіг префікса, і загальний
// managerRoutes перехопив би цей шлях, віддавши 404 свого роутера.
app.use('/api/manager/catalog', catalogEditRoutes.router); // ручна правка товару
```

- [ ] **Step 5: Скрипт звірки зі справжньою базою**

Створити `profmax-server/scripts/check-catalog-edit.js`:

```js
// ============================================================
//  scripts/check-catalog-edit.js — звірка правки зі справжньою базою
//
//  Тести перевіряють арифметику. Цей скрипт перевіряє інше: що тригер
//  recalc_sale_price справді спрацьовує на наш UPDATE і дає ту ціну, яку
//  пообіцяв markupFromPrice. Помилку такого роду тест не побачить —
//  вона живе не в коді, а на межі коду й бази.
//
//  Транзакція завжди відкочується: скрипт запускають на робочій базі.
//
//  Запуск:
//    node scripts/check-catalog-edit.js
// ============================================================

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const pool = require('../db');
const { markupFromPrice, maxPriceFor } = require('../routes/catalogEdit');

(async () => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Беремо справжню групу з кількох рядків — саме на них видно, що
    // однакова НАЦІНКА зберігає розкид, а однакова ціна знищила б його.
    const { rows: groups } = await client.query(`
      SELECT p.name, COALESCE(p.image_url, '') AS img, COUNT(*)::int AS n
        FROM product p
        JOIN supplier_product sp ON sp.product_id = p.id AND sp.is_available
       WHERE p.is_active AND p.sale_price IS NOT NULL
       GROUP BY 1, 2 HAVING COUNT(*) > 1
       ORDER BY COUNT(*) DESC LIMIT 1`);

    if (!groups.length) throw new Error('У базі немає жодної групи з кількох рядків');
    const { name, img, n } = groups[0];
    console.log(`Група: «${name}» — ${n} рядків\n`);

    const { rows: before } = await client.query(
      `SELECT p.id, p.sale_price,
              (SELECT MIN(cost_price) FROM supplier_product WHERE product_id = p.id AND is_available) cost
         FROM product p WHERE p.name = $1 AND COALESCE(p.image_url,'') = $2 AND p.is_active
        ORDER BY p.sale_price`, [name, img]);

    const minCost = Math.min(...before.map((r) => Number(r.cost)));
    const target = Math.round(minCost * 1.8 * 100) / 100;
    const markup = markupFromPrice(target, minCost);

    console.log(`Собівартість найдешевшого: ${minCost}`);
    console.log(`Ціль: ${target}   Націнка: ${markup}%   Стеля ціни: ${maxPriceFor(minCost)}\n`);

    await client.query('UPDATE product SET markup_percent = $1 WHERE id = ANY($2::int[])',
      [markup, before.map((r) => r.id)]);

    const { rows: after } = await client.query(
      'SELECT id, sale_price FROM product WHERE id = ANY($1::int[]) ORDER BY sale_price',
      [before.map((r) => r.id)]);

    const cheapest = Number(after[0].sale_price);
    console.log(`Ціна найдешевшого після правки: ${cheapest}  (хотіли ${target})`);
    console.log(cheapest === target ? '✔ тригер дав рівно задану ціну' : '✘ РОЗБІЖНІСТЬ');

    const spreadBefore = new Set(before.map((r) => String(r.sale_price))).size;
    const spreadAfter = new Set(after.map((r) => String(r.sale_price))).size;
    console.log(`\nРізних цін у групі: було ${spreadBefore}, стало ${spreadAfter}`);
    console.log(spreadAfter > 1 ? '✔ розкид варіантів збережено' : '✘ розкид знищено');

    // ── Назва йде на ВСІ рядки групи, і згортання не розпадається ──
    const renamed = `${name} (перевірка)`;
    await client.query('UPDATE product SET name = $1 WHERE id = ANY($2::int[])',
      [renamed, before.map((r) => r.id)]);
    const { rows: groupsAfter } = await client.query(
      `SELECT COUNT(*)::int n FROM product
        WHERE name = $1 AND COALESCE(image_url,'') = $2 AND is_active`, [renamed, img]);
    console.log(`\nПісля перейменування в групі: ${groupsAfter[0].n} рядків (було ${n})`);
    console.log(groupsAfter[0].n === n ? '✔ група не розпалась' : '✘ ГРУПА РОЗПАЛАСЬ');

    // ── Товар без доступного постачальника ціни не має ──
    const { rows: orphan } = await client.query(`
      SELECT p.id FROM product p
       WHERE p.is_active AND NOT EXISTS (
         SELECT 1 FROM supplier_product sp
          WHERE sp.product_id = p.id AND sp.is_available)
       LIMIT 1`);
    if (orphan.length) {
      const { rows: op } = await client.query('SELECT sale_price FROM product WHERE id = $1', [orphan[0].id]);
      console.log(`\nТовар без постачальника (id ${orphan[0].id}): sale_price = ${op[0].sale_price}`);
      console.log(op[0].sale_price === null ? '✔ ціни немає — ендпоїнт мусить відмовити' : '✘ ціна є, хоч постачальника немає');
    } else {
      console.log('\nТоварів без доступного постачальника в базі немає — випадок не перевірено');
    }

    await client.query('ROLLBACK');
    console.log('\nROLLBACK — база не змінилась.');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('ПОМИЛКА:', err.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
})();
```

- [ ] **Step 6: Запустити скрипт звірки**

```bash
cd profmax-server && node scripts/check-catalog-edit.js
```

Очікується: усі галочки `✔` і рядок `ROLLBACK — база не змінилась.`

Скрипт покриває чотири з семи перевірок, названих у спеці: ціна від
тригера, збережений розкид, назва на всю групу, товар без постачальника.
Якщо перша галочка не сходиться — проблема в `markupFromPrice` або в
тому, що `trg_product_markup` не спрацював (перевірити, що в UPDATE
справді є колонка `markup_percent`). Якщо не сходиться третя — запит
групи бере не той ключ.

- [ ] **Step 7: Коміт**

```bash
git add profmax-server/routes/catalogEdit.js profmax-server/middleware/uploadPhoto.js profmax-server/server.js profmax-server/scripts/check-catalog-edit.js
git commit -m "feat(catalog): PATCH /api/manager/catalog/product

Правка йде на всю групу згортання під FOR UPDATE. Ціна пишеться
однаковою НАЦІНКОЮ від найдешевшого рядка, а не однаковою ціною: рівна
ціна знищила б розкид декорів і зробила приставку «від» неправдою.
sale_price віддається перечитаним після тригера."
```

---

### Task 4: Імпорт питає підтвердження

**Files:**
- Modify: `profmax-server/routes/priceImport.js`

**Interfaces:**
- Consumes: таблиця `product_edit` із Task 1
- Produces: `POST /api/manager/import/:supplierId` віддає
  `409 { needsConfirm: true }`, якщо є живі правки й у тілі немає
  `confirmEdits`. Після успішного імпорту живі правки цього
  постачальника дістають `overwritten_at`.

- [ ] **Step 1: Перевірка перед розбором файлу**

У `profmax-server/routes/priceImport.js`, у обробнику
`router.post('/:supplierId', ...)`, одразу **після** перевірки адаптера
(після блоку `if (!adapter) { ... }`) вставити:

```js
    // Живі ручні правки цього постачальника. Перевіряємо ДО розбору
    // файлу: питати підтвердження після півхвилини парсингу означало б
    // змусити чекати двічі.
    //
    // Перевірка стоїть у самому POST, а не окремим передзапитом,
    // навмисно: клієнт, який забув спитати, інакше тихо затер би
    // роботу менеджера.
    if (req.body?.confirmEdits !== 'true' && req.body?.confirmEdits !== true) {
      const { rows: edited } = await client.query(
        `SELECT 1
           FROM product_edit pe
           JOIN supplier_product sp ON sp.product_id = pe.product_id
          WHERE sp.supplier_id = $1 AND pe.overwritten_at IS NULL
          LIMIT 1`,
        [supplierId],
      );
      if (edited.length) {
        // Скільки саме й яких — навмисно не кажемо. Задача цієї
        // відповіді зупинити руку, а не відзвітувати: перелік із
        // дванадцяти назв читають рівно нуль разів, а вирішувати все
        // одно доведеться так само.
        return res.status(409).json({ needsConfirm: true });
      }
    }
```

- [ ] **Step 2: Гасити правки після успішного імпорту**

У тому ж обробнику, **перед** `await client.query('COMMIT');` (одразу
після `UPDATE price_import_log ...`) вставити:

```js
    // Правки, які цей файл щойно перезаписав, більше не живі. Не
    // видаляємо: історія лишається, і з неї рахується «N з власною
    // ціною» в списку постачальників.
    await client.query(
      `UPDATE product_edit pe
          SET overwritten_at = NOW()
         FROM supplier_product sp
        WHERE sp.product_id = pe.product_id
          AND sp.supplier_id = $1
          AND pe.overwritten_at IS NULL`,
      [supplierId],
    );
```

- [ ] **Step 3: Перевірити гасіння правок на живій базі**

Скрипт створює фальшиву правку, гасить її тим самим запитом, що й
імпорт, і відкочується. Дописати в кінець
`profmax-server/scripts/check-catalog-edit.js`, **перед**
`await client.query('ROLLBACK');`:

```js
    // ── Імпорт гасить живі правки саме цього постачальника ──
    const { rows: sup } = await client.query(`
      SELECT sp.supplier_id, sp.product_id
        FROM supplier_product sp WHERE sp.is_available LIMIT 1`);
    if (sup.length) {
      const { supplier_id, product_id } = sup[0];
      await client.query(
        `INSERT INTO product_edit (product_id, field, old_value, new_value)
         VALUES ($1, 'price', '100', '200')`, [product_id]);

      // Той самий запит, що в priceImport.js після успішного імпорту
      await client.query(
        `UPDATE product_edit pe SET overwritten_at = NOW()
           FROM supplier_product sp
          WHERE sp.product_id = pe.product_id AND sp.supplier_id = $1
            AND pe.overwritten_at IS NULL`, [supplier_id]);

      const { rows: live } = await client.query(
        `SELECT COUNT(*)::int n FROM product_edit
          WHERE product_id = $1 AND overwritten_at IS NULL`, [product_id]);
      console.log(`\nЖивих правок після імпорту: ${live[0].n}`);
      console.log(live[0].n === 0 ? '✔ імпорт погасив правку' : '✘ правка лишилась живою');
    }
```

```bash
cd profmax-server && node scripts/check-catalog-edit.js
```

Очікується галочка `✔ імпорт погасив правку`.

- [ ] **Step 3b: Перевірити 409 вручну**

Це єдина перевірка, яку скриптом не зробиш: потрібен справжній запит із
кукою менеджера. Увійти менеджером у застосунку, зробити одну правку
ціни (буде доступно після Task 8), потім у вікні імпорту вибрати того
самого постачальника й натиснути «Завантажити». Очікується не помилка, а
смуга підтвердження (її малює Task 5; до неї — просто 409 у мережевій
вкладці).

- [ ] **Step 4: Переконатися, що тести не зламались**

```bash
cd profmax-server && npm test
```

Очікується: `fail 0`.

- [ ] **Step 5: Коміт**

```bash
git add profmax-server/routes/priceImport.js
git commit -m "feat(import): підтвердження, якщо новий прайс затре ручні правки

409 { needsConfirm: true } до розбору файлу, а не після: питати після
півхвилини парсингу означало б змусити чекати двічі. Перевірка стоїть у
самому POST, бо клієнт, який забув спитати, тихо затер би роботу
менеджера."
```

---

### Task 5: Смуга попередження в ImportModal

**Files:**
- Modify: `profmax-client/src/components/pages/manager/Manager.copy.ts`
- Modify: `profmax-client/src/components/pages/manager/ImportModal.module.css`
- Modify: `profmax-client/src/components/pages/manager/ImportModal.tsx`

**Interfaces:**
- Consumes: `409 { needsConfirm: true }` із Task 4
- Produces: стан `needsConfirm` в `ImportModal`; повторний запит із
  `confirmEdits: 'true'` у `FormData`.

- [ ] **Step 1: Додати надписи**

У `profmax-client/src/components/pages/manager/Manager.copy.ts` дописати
в інтерфейс `ManagerCopy` (поруч із наявними `import*`):

```ts
  /** Смуга над кнопкою завантаження, коли новий прайс затре ручні правки. */
  importEditsWarning: string;
  importEditsConfirm: string;
```

І в обидва словники — `uk`:

```ts
    importEditsWarning: "Нові дані постачальника скасують ручні правки в каталозі",
    importEditsConfirm: "Завантажити все одно",
```

`en`:

```ts
    importEditsWarning: "The supplier's new data will discard manual catalogue edits",
    importEditsConfirm: "Upload anyway",
```

- [ ] **Step 2: Додати стилі смуги**

У `profmax-client/src/components/pages/manager/ImportModal.module.css`
дописати після блоку `.confirmRow`/`.confirmText` (близько рядка 531):

```css
/* ── Попередження про втрату ручних правок ──
   Форма та сама, що в .confirmRow вище, а відтінок інший навмисно:
   червоне в цьому вікні означає видалення товарів постачальника, і
   другий червоний блок поруч читався б як та сама дія.

   Бурштин, а не чистий помаранч (#f97316): палітра проєкту вся земляна
   — латунь #c8a96e, цегла #8a2020, зелень #3b4a3f, — і насичений
   помаранч стояв би в ній як чужий. */
.warnRow {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 12px;
  border: 1px solid #a8641c;
  border-radius: 12px;
  background: rgba(168, 100, 28, 0.12);
}

.warnIcon {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  color: #a8641c;
}

.warnText {
  flex: 1;
  min-width: 160px;
  font-family: "DM Sans", sans-serif;
  font-size: 13px;
  color: #a8641c;
}

.warnBtn {
  padding: 8px 16px;
  border: none;
  border-radius: 999px;
  background: #a8641c;
  color: #f9f7f4;
  font-family: "DM Sans", sans-serif;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}

:global(:root[data-theme='dark']) .warnRow {
  border-color: #e0a35f;
  background: rgba(224, 163, 95, 0.16);
}

:global(:root[data-theme='dark']) .warnText,
:global(:root[data-theme='dark']) .warnIcon {
  color: #e0a35f;
}

:global(:root[data-theme='dark']) .warnBtn {
  background: #b8752c;
}
```

- [ ] **Step 3: Провести стан через компонент**

У `profmax-client/src/components/pages/manager/ImportModal.tsx`:

Додати стан поруч із `confirmDelete` (рядок 88):

```tsx
  /** Сервер попросив підтвердити перезапис ручних правок. */
  const [needsConfirm, setNeedsConfirm] = useState(false);
```

Замінити наявну `handleImport` (рядок 133) цілком. Імена станів у цьому
файлі — `isBusy`/`setIsBusy`, `setError`, `setResult`, `setFile`:

```tsx
  const handleImport = async (confirmEdits = false) => {
    if (!file || !selectedId) return;
    setIsBusy(true);
    setError(null);
    setResult(null);

    const form = new FormData();
    form.append('file', file);
    form.append('mode', mode);
    // FormData шле все рядками — сервер порівнює саме з 'true'
    if (confirmEdits) form.append('confirmEdits', 'true');

    try {
      const res = await apiFetch<ImportResult>(`/api/manager/import/${selectedId}`, {
        method: 'POST',
        body: form,
      });
      setNeedsConfirm(false);
      setResult(res);
      setFile(null);
    } catch (err) {
      // 409 — не помилка, а питання. Показувати його червоним текстом
      // помилки означало б сказати «не вийшло» там, де насправді
      // «підтвердь».
      if (err instanceof ApiError && err.status === 409) {
        setNeedsConfirm(true);
      } else {
        setError(err instanceof ApiError ? err.message : "Не вдалося з'єднатися з сервером.");
      }
    } finally {
      setIsBusy(false);
    }
  };
```

Кнопка «Завантажити» викликає `handleImport` без аргументів. Якщо в JSX
вона стоїть як `onClick={handleImport}`, замінити на
`onClick={() => handleImport()}` — інакше React передасть у перший
параметр подію, і `confirmEdits` виявиться істинним об'єктом, тобто
підтвердження проскочить саме собою.

У `accept()` (рядок 116, там де вже є `setError(null)`) і в обробнику
вибору постачальника додати `setNeedsConfirm(false)`: питання стосується
конкретної пари «файл + постачальник», і після її зміни воно застаріле.

- [ ] **Step 4: Намалювати смугу**

У розмітці, **безпосередньо перед** кнопкою «Завантажити», вставити:

```tsx
        {needsConfirm && (
          <div className={styles.warnRow}>
            <InfoIcon className={styles.warnIcon} aria-hidden="true" />
            <span className={styles.warnText}>{copy.importEditsWarning}</span>
            <button
              type="button"
              className={styles.warnBtn}
              onClick={() => handleImport(true)}
              disabled={isBusy}
            >
              {copy.importEditsConfirm}
            </button>
          </div>
        )}
```

`InfoIcon` уже імпортований у цьому файлі (рядок 15) — другий імпорт не
потрібен.

- [ ] **Step 5: Перевірити збірку типів**

```bash
cd profmax-client && npx tsc --noEmit
```

Очікується: жодної помилки.

- [ ] **Step 6: Коміт**

```bash
git add profmax-client/src/components/pages/manager/ImportModal.tsx profmax-client/src/components/pages/manager/ImportModal.module.css profmax-client/src/components/pages/manager/Manager.copy.ts
git commit -m "feat(import): бурштинова смуга попередження про втрату правок

409 обробляється не як помилка, а як питання: червоний текст помилки
сказав би «не вийшло» там, де насправді «підтвердь». Бурштин, а не
чистий помаранч — палітра проєкту вся земляна."
```

---

### Task 6: Сирий шлях фото в типі товару

**Files:**
- Modify: `profmax-client/src/type/product.ts`
- Modify: `profmax-client/src/lib/catalog.api.ts`

**Interfaces:**
- Consumes: `ServerProductRow.image_url`
- Produces: `Product.imagePath: string` — значення `product.image_url`
  з бази **без** префікса `API_BASE`, порожній рядок якщо фото немає.
  Саме воно є другою половиною ключа групи.

- [ ] **Step 1: Додати поле в тип**

У `profmax-client/src/type/product.ts`, у інтерфейс `Product`, після
`imageUrl`:

```ts
  /** Шлях фото ТАК, ЯК він лежить у базі — без префікса API_BASE.
   *
   *  Потрібен як друга половина ключа групи: каталог згортає товари за
   *  `(name, COALESCE(image_url, ''))`, і сервер порівнює саме сире
   *  значення. Відрізати префікс від imageUrl рядковими операціями
   *  означало б тримати два шляхи одного факту, які розійдуться в день,
   *  коли API_BASE зміниться. */
  imagePath: string;
```

- [ ] **Step 2: Заповнити його в адаптері**

У `profmax-client/src/lib/catalog.api.ts`, у `toProduct`, одразу після
рядка `imageUrl: ...`:

```ts
    imagePath: row.image_url ?? '',
```

- [ ] **Step 3: Перевірити типи**

```bash
cd profmax-client && npx tsc --noEmit
```

Очікується: жодної помилки (поле обов'язкове, але заповнене в єдиному
місці, де створюється `Product`).

- [ ] **Step 4: Коміт**

```bash
git add profmax-client/src/type/product.ts profmax-client/src/lib/catalog.api.ts
git commit -m "feat(catalog): сирий шлях фото в Product як половина ключа групи

Відрізати API_BASE від imageUrl рядковими операціями означало б тримати
два шляхи одного факту, які розійдуться в день зміни API_BASE."
```

---

### Task 7: Обгортка «ховер + утримання» і обводка

**Files:**
- Create: `profmax-client/src/components/product/EditablePart.tsx`
- Modify: `profmax-client/src/components/product/ProductCard.module.css`

**Interfaces:**
- Consumes: `useLongPress` із `hooks/useLongPress.ts` (сигнатура:
  `useLongPress({ onLongPress: (rect: DOMRect) => void, delay?, moveTolerance? })`
  → `{ onPointerDown, onContextMenu, onClick }`)
- Produces: компонент `EditablePart` із пропами
  `{ as: 'li'|'h3'|'p'|'div'|'span'; active: boolean; onEdit: () => void;
  children: ReactNode; className?: string; label: string }`.
  Колір обводки пропом НЕ передається — його задає CSS через
  `--edit-outline` на самому елементі.

- [ ] **Step 1: Додати стилі обводки й олівця**

У `profmax-client/src/components/product/ProductCard.module.css`
дописати в кінець файлу:

```css
/* ── Ручна правка (тільки в руках менеджера) ──

   Один клас на всі місця, а колір обводки бере сам елемент. Єдиний
   зелений акцент тут не годиться: пігулка характеристики вся
   піщано-бурштинова (border #e5c992, підпис #8a7a60), і зелена рамка
   навколо неї читалася б як службова підсвітка, а не як «оце поле ти
   зараз правиш».

   currentColor у запасному значенні — не хитрість, а точний опис
   вимоги: це буквально колір самого елемента. Тому назві й ціні не
   треба оголошувати нічого, і в темній темі вони поїдуть за собою. */
.editable {
  position: relative;
}

.editing {
  outline: 2px solid var(--edit-outline, currentColor);
  outline-offset: 3px;
}

/* Олівець проявляється, а не з'являється: різкий стрибок на картці, по
   якій ведуть мишею, читається як смикання. */
.editIcon {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  margin-left: 8px;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
  opacity: 0;
  /* inherit, а не свій колір: олівець має належати тому, що править —
     темний на назві, бурштиновий на пігулці характеристики. */
  color: inherit;
  transition: opacity 0.15s ease;
  vertical-align: middle;
}

.editIcon svg {
  width: 100%;
  height: 100%;
  display: block;
}

/* Ховер ТІЛЬКИ там, де є справжня миша. Без цього медіазапиту на
   тачскріні :hover залипає після дотику, і олівець лишається видимим
   назавжди — на всіх картках, яких торкались. */
@media (hover: hover) and (pointer: fine) {
  .editable:hover .editIcon {
    opacity: 0.55;
  }

  .editable:hover .editIcon:hover {
    opacity: 1;
  }
}

/* На телефоні олівець показує саме утримання, а не ховер. */
.editing .editIcon {
  opacity: 1;
}

/* Пігулка характеристики має власний колір — бурштин її ж рамки, але
   насиченіший: сама #e5c992 на 2px обводки заслабка. */
.specItem.editable {
  --edit-outline: #c8a96e;
}

/* Фото власного кольору не має, тому бере акцент самої картки — той
   самий латунний, що в кнопки «Купити». */
.cardImage.editable {
  --edit-outline: #c8a96e;
}
```

- [ ] **Step 2: Написати обгортку**

Створити `profmax-client/src/components/product/EditablePart.tsx`:

```tsx
import { useCallback } from "react";
import type { ReactNode } from "react";
import styles from "./ProductCard.module.css";
import { useLongPress } from "../../hooks/useLongPress";
import EditIcon from "../../assets/icons/edit.svg?react";

// ============================================================
//  EditablePart — один редагований шматок картки
//
//  Компонент, а не хук у самій картці, з однієї причини: useLongPress
//  віддає в колбек лише DOMRect елемента, а не «яку саме
//  характеристику тримали». Хук не можна викликати в циклі по
//  характеристиках, зате можна дати кожному рядку власний екземпляр
//  цього компонента — і тоді кожен знає про себе сам.
//
//  Вгадувати рядок за координатами було б крихко: попап характеристик
//  живе у порталі й переїжджає щокадру за кнопкою (див. ProductCard).
// ============================================================

interface Props {
  /**
   * Який тег малювати.
   *
   * Обов'язковий і без замовчування навмисно. Обгортка заміняє СОБОЮ
   * той елемент, який обгортає: рядок характеристики має лишитись <li>
   * усередині <ul>, а назва — <h3>. Універсальний <span> тихо зламав би
   * і структуру списку, і заголовок картки — без жодної помилки в
   * консолі.
   */
  as: "li" | "h3" | "p" | "div" | "span";
  /** Чи цю частину зараз правлять — тоді вона обведена. */
  active: boolean;
  /** Клік по олівцю, утримання на телефоні або правий клік на комп'ютері. */
  onEdit: () => void;
  children: ReactNode;
  /** Клас самого елемента — щоб обгортка не додавала зайвої коробки. */
  className?: string;
  /** Підпис олівця для читалки екрана: «Змінити назву», «Змінити ціну». */
  label: string;
}

export default function EditablePart({
  as: Tag,
  active,
  onEdit,
  children,
  className = "",
  label,
}: Props) {
  // Хук дає rect, але тут він не потрібен: компонент і так знає, про яку
  // частину йдеться. Обгортка існує саме заради цього знання.
  const fire = useCallback(() => onEdit(), [onEdit]);
  const longPress = useLongPress({ onLongPress: fire });

  return (
    <Tag
      className={`${styles.editable} ${active ? styles.editing : ""} ${className}`}
      onPointerDown={longPress.onPointerDown}
      // Правий клік на комп'ютері означає те саме, що утримання на
      // телефоні. Лишаємо: свого контекстного меню в картки немає, а
      // другий безкоштовний спосіб нікому не заважає.
      onContextMenu={longPress.onContextMenu}
      onClick={longPress.onClick}
    >
      {children}
      <button
        type="button"
        className={styles.editIcon}
        onClick={(event) => {
          // Клік по олівцю не має заодно розгортати характеристики й не
          // має рахуватись кліком по самій картці.
          event.stopPropagation();
          event.preventDefault();
          onEdit();
        }}
        aria-label={label}
      >
        <EditIcon aria-hidden="true" />
      </button>
    </Tag>
  );
}
```

- [ ] **Step 3: Перевірити типи**

```bash
cd profmax-client && npx tsc --noEmit
```

Очікується: жодної помилки.

- [ ] **Step 4: Коміт**

```bash
git add profmax-client/src/components/product/EditablePart.tsx profmax-client/src/components/product/ProductCard.module.css
git commit -m "feat(catalog): обгортка редагованої частини картки

Компонент, а не хук у самій картці: useLongPress віддає лише DOMRect і
не знає, яку характеристику тримали, а викликати його в циклі не можна.
Власний екземпляр на рядок знімає потребу вгадувати за координатами.

Обводка бере колір самого елемента через currentColor; власне значення
оголошують рівно двоє — пігулка характеристики й фото."
```

---

### Task 8: Інлайнові поля правки й оновлення сітки

**Files:**
- Create: `profmax-client/src/components/product/InlineField.tsx`
- Create: `profmax-client/src/components/product/PhotoField.tsx`
- Create: `profmax-client/src/components/product/InlineEdit.module.css`
- Modify: `profmax-client/src/hooks/useCatalogSearch.ts`
- Modify: `profmax-client/src/components/pages/customer/catalog/Catalog.copy.ts`

**Interfaces:**
- Consumes: `EditField` (`type/product.ts`), `editProduct` / `editProductPhoto`
  (`lib/catalog.api.ts`), `useCatalogSearch`.
- Produces:
  - `InlineField` — props
    `{ value: string; kind: 'text' | 'price'; busy: boolean; error: string | null;
    onSave: (next: string) => void; onCancel: () => void; label: string }`
  - `PhotoField` — props
    `{ busy: boolean; error: string | null; onSave: (file: File) => void;
    onCancel: () => void }`
  - `useCatalogSearch` gains `refresh: () => void` alongside its existing
    `retry`.

Це задача про самі поля. Ніхто їх ще не використовує — вмикає їх Task 9.

- [ ] **Step 1: Надписи**

У `profmax-client/src/components/pages/customer/catalog/Catalog.copy.ts`
**замінити** дев'ять ключів правки, доданих раніше для вікна, на цей
набір (вікна більше немає, тож `editTitle`, `editCancel`, `editSave`,
`editSpec` і `editPricePerGroup` зникають):

```ts
  /** Ручна правка товару — тільки в менеджера. */
  editName: string;
  editPrice: string;
  editPhoto: string;
  editSpecValue: string;
  /** Підписи кнопок біля поля. */
  editConfirm: string;
  editCancelAction: string;
  /** Зона завантаження фото. */
  editPhotoDrop: string;
  editPhotoHint: string;
  /** «Оновлено позицій: 19» — множину обходимо тим самим способом, що
   *  й у totalLabel: підпис попереду, число після. */
  editDone: string;
```

`uk`:

```ts
    editName: 'Змінити назву',
    editPrice: 'Змінити ціну',
    editPhoto: 'Змінити фото',
    editSpecValue: 'Змінити характеристику',
    editConfirm: 'Зберегти',
    editCancelAction: 'Скасувати',
    editPhotoDrop: 'Перетягніть зображення або оберіть файл',
    editPhotoHint: 'JPG, PNG або WebP, до 5 МБ',
    editDone: 'Оновлено позицій:',
```

`en`:

```ts
    editName: 'Edit name',
    editPrice: 'Edit price',
    editPhoto: 'Edit photo',
    editSpecValue: 'Edit specification',
    editConfirm: 'Save',
    editCancelAction: 'Cancel',
    editPhotoDrop: 'Drag an image here or choose a file',
    editPhotoHint: 'JPG, PNG or WebP, up to 5 MB',
    editDone: 'Positions updated:',
```

- [ ] **Step 2: Стилі інлайнових полів**

Створити `profmax-client/src/components/product/InlineEdit.module.css`:

```css
/* ============================================================
   InlineEdit.module.css — поля правки просто в картці товару

   Свій модуль, а не додаток до ProductCard.module.css: той файл уже
   під 700 рядків і описує вигляд самої картки, а це вигляд її
   РЕЖИМУ ПРАВКИ, яким користуються два різні компоненти.
   ============================================================ */

.row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

/* Поле бере ширину того місця, де стояв текст, а не свою власну:
   інакше коротка назва розтягувала б картку, а довга — обрізалась. */
.input {
  flex: 1 1 auto;
  min-width: 0;
  padding: 6px 10px;
  border: 1px solid #d8cfc0;
  border-radius: 10px;
  background: #ffffff;
  color: #1a1208;
  /* Успадковуємо шрифт і кегль того елемента, який замінюємо: інакше
     назва в 32px перетворювалася б на 16px і картка стрибала б на
     висоту рядка щоразу, коли її правлять. */
  font-family: inherit;
  font-size: inherit;
  font-weight: inherit;
  line-height: inherit;
}

.input:focus-visible {
  outline: 2px solid #c8a96e;
  outline-offset: 2px;
  border-color: transparent;
}

.input:disabled {
  opacity: 0.6;
}

:global(:root[data-theme='dark']) .input {
  border-color: #3a3b3c;
  background: #1c1d1e;
  color: #e8e6e1;
}

/* Кнопки поруч із полем. Значки ті самі, що підтверджують і скасовують
   правку повідомлення в чаті, тож жест не треба вчити вдруге. */
.action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 30px;
  height: 30px;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.action svg {
  width: 16px;
  height: 16px;
}

.action:disabled {
  opacity: 0.4;
  cursor: default;
}

.action:focus-visible {
  outline: 2px solid #c8a96e;
  outline-offset: 2px;
}

@media (hover: hover) and (pointer: fine) {
  .action:not(:disabled):hover {
    background: rgba(200, 169, 110, 0.18);
  }
}

/* Галочка — зелена гама «крок закрито добре», хрестик лишається
   нейтральним: скасування не помилка й не руйнівна дія. */
.confirm {
  color: #3b4a3f;
}

:global(:root[data-theme='dark']) .confirm {
  color: #7ca684;
}

/* Помилка стоїть ПІД полем, а не тостом у кутку: людина щойно набирала
   тут, і відповідь має прийти туди ж, куди вона дивиться. */
.error {
  margin: 6px 0 0;
  font-family: "DM Sans", sans-serif;
  font-size: 12px;
  line-height: 1.35;
  color: #8a2020;
}

:global(:root[data-theme='dark']) .error {
  color: #e08b7a;
}

/* ── Зона завантаження фото ──
   Той самий вигляд, що .drop у ImportModal.module.css: менеджер уже
   знає цю зону з вікна імпорту, і другий різновид «кинь сюди файл»
   довелося б вчити окремо. Розміри свої — тут вона займає місце фото
   картки, а не половину вікна. */
.drop {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  height: 100%;
  min-height: 160px;
  padding: 16px;
  border: 2px dashed #d8cfc0;
  border-radius: 16px;
  background: #ffffff;
  cursor: pointer;
  text-align: center;
  transition: border-color 0.2s ease, background-color 0.2s ease;
}

.drop:focus-visible {
  outline: 2px solid #c8a96e;
  outline-offset: 3px;
}

.dropActive {
  border-color: #c8a96e;
  background: #f5efe2;
}

/* Файл обрано — той самий зелений, що й у вікні імпорту. */
.dropFilled {
  border-style: solid;
  border-color: #3b4a3f;
  background: #e8f0ea;
}

:global(:root[data-theme='dark']) .drop {
  border-color: #3a3b3c;
  background: #1c1d1e;
}

:global(:root[data-theme='dark']) .dropActive {
  border-color: #d4b07a;
  background: rgba(212, 176, 122, 0.12);
}

:global(:root[data-theme='dark']) .dropFilled {
  border-color: #7ca684;
  background: rgba(124, 166, 132, 0.14);
}

.dropIcon {
  width: 26px;
  height: 26px;
  opacity: 0.65;
}

.dropTitle {
  margin: 0;
  font-family: "DM Sans", sans-serif;
  font-size: 13px;
  color: #5a4a30;
}

.dropHint {
  margin: 0;
  font-family: "DM Sans", sans-serif;
  font-size: 11px;
  color: #8a7a60;
}

:global(:root[data-theme='dark']) .dropTitle,
:global(:root[data-theme='dark']) .dropHint {
  color: #9a9790;
}

/* Схований вхід для файлу — клік по зоні натискає його програмно. */
.fileInput {
  display: none;
}

/* Кнопки під зоною: та сама пара «зберегти / скасувати». */
.dropActions {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-top: 8px;
}

/* Фото правиться стовпчиком — зона, під нею кнопки. Текстові поля
   стоять рядком, бо там поле вузьке й кнопки вміщаються поруч. */
.photoColumn {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
}
```

- [ ] **Step 3: Текстове поле**

Створити `profmax-client/src/components/product/InlineField.tsx`:

```tsx
import { useEffect, useRef, useState } from "react";
import styles from "./InlineEdit.module.css";
import { CATALOG_COPY } from "../pages/customer/catalog/Catalog.copy";
import { useLanguage } from "../../context/LanguageContext";
import CheckIcon from "../../assets/icons/check.svg?react";
import CancelIcon from "../../assets/icons/cancel.svg?react";

// ============================================================
//  InlineField — правка одного текстового значення просто в картці
//
//  Без вікна. Вікно ховало б ту саму картку, заради якої відкрилось, і
//  змушувало б звіряти нове значення зі старим по пам'яті.
//
//  Запис — ТІЛЬКИ навмисний жест: Enter або галочка. Escape і втрата
//  фокусу скасовують. Причина не в смаку: правка йде на всю групу
//  згортання, у «ПК-01» це 19 позицій, і збереження по випадковому
//  кліку кудись убік коштувало б надто дорого й сталося б непомітно.
// ============================================================

interface Props {
  /** Поточне значення — поле відкривається заповненим, а не порожнім. */
  value: string;
  /** 'price' відкриває числову клавіатуру на телефоні. */
  kind: "text" | "price";
  /** Запит у дорозі: поле лишається на екрані, але вимкненим. */
  busy: boolean;
  /** Текст помилки від сервера; null — помилки немає. */
  error: string | null;
  onSave: (next: string) => void;
  onCancel: () => void;
  /** Підпис для читалки екрана. */
  label: string;
}

export default function InlineField({ value, kind, busy, error, onSave, onCancel, label }: Props) {
  const { language } = useLanguage();
  const copy = CATALOG_COPY[language];

  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  // Виділяємо вміст, а не просто ставимо курсор: людина відкрила поле,
  // щоб замінити значення, а не дописати до нього. Дописати теж можна —
  // достатньо натиснути стрілку.
  useEffect(() => {
    inputRef.current?.select();
  }, []);

  const save = () => {
    const next = draft.trim();
    // Порожнє або незмінене значення зберігати нема сенсу: запит на 19
    // рядків заради того самого тексту — це журнальний запис про
    // правку, якої не було.
    if (!next || next === value.trim()) return onCancel();
    onSave(next);
  };

  return (
    <span className={styles.row}>
      <input
        ref={inputRef}
        className={styles.input}
        type={kind === "price" ? "number" : "text"}
        inputMode={kind === "price" ? "decimal" : undefined}
        value={draft}
        disabled={busy}
        aria-label={label}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            // Поле може стояти всередині форми — без цього Enter
            // відправив би її замість збереження правки.
            event.preventDefault();
            save();
          }
          if (event.key === "Escape") onCancel();
        }}
        // Втрата фокусу СКАСОВУЄ. Збереження тут було б записом, якого
        // людина не просила: клік повз поле — це не «так».
        onBlur={(event) => {
          // Але не тоді, коли фокус іде на власні кнопки поля: інакше
          // галочка гасила б поле раніше, ніж встигав спрацювати клік
          // по ній.
          if (event.currentTarget.parentElement?.contains(event.relatedTarget as Node)) return;
          if (!busy) onCancel();
        }}
      />
      <button
        type="button"
        className={`${styles.action} ${styles.confirm}`}
        disabled={busy}
        onClick={save}
        aria-label={copy.editConfirm}
      >
        <CheckIcon aria-hidden="true" />
      </button>
      <button
        type="button"
        className={styles.action}
        disabled={busy}
        onClick={onCancel}
        aria-label={copy.editCancelAction}
      >
        <CancelIcon aria-hidden="true" />
      </button>
      {/* role="alert" — інакше читалка промовчить про помилку, заради
          збереження людського тексту якої все й робилося. */}
      {error && <p className={styles.error} role="alert">{error}</p>}
    </span>
  );
}
```

- [ ] **Step 4: Поле фото**

Створити `profmax-client/src/components/product/PhotoField.tsx`:

```tsx
import { useRef, useState } from "react";
import type { DragEvent } from "react";
import styles from "./InlineEdit.module.css";
import { CATALOG_COPY } from "../pages/customer/catalog/Catalog.copy";
import { useLanguage } from "../../context/LanguageContext";
import CheckIcon from "../../assets/icons/check.svg?react";
import CancelIcon from "../../assets/icons/cancel.svg?react";
import FilesIcon from "../../assets/icons/lookfiles.svg?react";

// ============================================================
//  PhotoField — заміна зображення просто на місці фото картки
//
//  Вигляд повторює .drop із ImportModal навмисно: менеджер уже знає цю
//  зону з вікна імпорту, і другий різновид «кинь сюди файл» довелося б
//  вчити окремо.
//
//  Зона з'являється однаково і коли фото є, і коли його немає:
//  заглушка «фото ще не додано» — не окремий випадок, а порожній стан
//  того самого поля.
// ============================================================

/** Те саме, що приймає middleware/uploadPhoto.js на сервері. */
const ACCEPT = "image/jpeg,image/png,image/webp";
const MAX_BYTES = 5 * 1024 * 1024;

interface Props {
  busy: boolean;
  error: string | null;
  onSave: (file: File) => void;
  onCancel: () => void;
}

export default function PhotoField({ busy, error, onSave, onCancel }: Props) {
  const { language } = useLanguage();
  const copy = CATALOG_COPY[language];

  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Лічильник, а не прапорець: dragleave стріляє і коли курсор
  // переходить на дочірній елемент усередині зони, через що рамка
  // блимала б. Той самий прийом, що в ImportModal.
  const dragDepth = useRef(0);

  const accept = (next: File) => {
    // Тип із браузера ненадійний, але для зображення він єдине, що є до
    // читання файлу; сервер однаково перевіряє ще й розширення.
    if (!ACCEPT.split(",").includes(next.type)) return setLocalError(copy.editPhotoHint);
    if (next.size > MAX_BYTES) return setLocalError(copy.editPhotoHint);
    setLocalError(null);
    setFile(next);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) accept(dropped);
  };

  return (
    <span className={styles.photoColumn}>
      <div
        className={`${styles.drop} ${dragging ? styles.dropActive : ""} ${file ? styles.dropFilled : ""}`}
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragEnter={(event) => {
          event.preventDefault();
          dragDepth.current += 1;
          setDragging(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={() => {
          dragDepth.current -= 1;
          if (dragDepth.current <= 0) setDragging(false);
        }}
        onDrop={onDrop}
      >
        <input
          ref={inputRef}
          className={styles.fileInput}
          type="file"
          accept={ACCEPT}
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            if (chosen) accept(chosen);
          }}
        />
        <FilesIcon className={styles.dropIcon} aria-hidden="true" />
        <p className={styles.dropTitle}>{file ? file.name : copy.editPhotoDrop}</p>
        <p className={styles.dropHint}>{copy.editPhotoHint}</p>
      </div>

      <span className={styles.dropActions}>
        <button
          type="button"
          className={`${styles.action} ${styles.confirm}`}
          // Без файлу зберігати нічого: кнопка вимкнена, а не мовчазно
          // надсилає порожній запит.
          disabled={busy || !file}
          onClick={() => file && onSave(file)}
          aria-label={copy.editConfirm}
        >
          <CheckIcon aria-hidden="true" />
        </button>
        <button
          type="button"
          className={styles.action}
          disabled={busy}
          onClick={onCancel}
          aria-label={copy.editCancelAction}
        >
          <CancelIcon aria-hidden="true" />
        </button>
      </span>

      {(error ?? localError) && (
        <p className={styles.error} role="alert">{error ?? localError}</p>
      )}
    </span>
  );
}
```

- [ ] **Step 5: `refresh()` у хуку каталогу**

Прочитати `profmax-client/src/hooks/useCatalogSearch.ts` цілком, перш ніж
правити.

`retry()` для оновлення після правки не годиться: він лише збільшує
`attempt`, ефект перезапитує ПОТОЧНИЙ `offset` і зливає результат із
наявним списком, відкидаючи вже відомі id. Після «Показати ще» це
означає, що перейменована картка не оновиться зовсім, менеджер вирішить,
що не спрацювало, натисне олівець удруге — і другий запит піде за
назвою, якої в базі вже немає, тобто отримає 404 з повідомленням, що
читатиметься як нісенітниця.

Додати до хука `refresh()` і повернути його поруч із `retry`. Вимоги:

- перечитує від нуля до поточної глибини (`offset + PAGE_SIZE`) і
  **замінює** список цілком, а не доповнює;
- зберігає глибину погортаного — менеджер не має втрачати місце, до
  якого догортав;
- не піднімає загальний `loading`, інакше сітка блимала б скелетонами
  після кожної правки одного слова. Якщо окремого прапорця тихого
  оновлення в хуку немає — додати його.

Реалізація на розсуд виконавця. Дописати короткий український коментар
із ПРИЧИНОЮ — чому `retry` тут не підходить.

- [ ] **Step 6: Перевірка типів**

```bash
cd profmax-client && npx tsc --noEmit
```

Очікується: жодної помилки. Нові компоненти ще ніхто не використовує —
це очікувано, їх вмикає Task 9.

- [ ] **Step 7: Коміт**

```bash
git add profmax-client/src/components/product/InlineField.tsx profmax-client/src/components/product/PhotoField.tsx profmax-client/src/components/product/InlineEdit.module.css profmax-client/src/hooks/useCatalogSearch.ts profmax-client/src/components/pages/customer/catalog/Catalog.copy.ts
git commit -m "feat(catalog): поля правки просто в картці, без вікна"
```

---

### Task 9: Підключення правки до картки

**Files:**
- Delete: `profmax-client/src/components/product/ProductEditModal.tsx`
- Delete: `profmax-client/src/components/product/ProductEditModal.module.css`
- Modify: `profmax-client/src/components/product/EditablePart.tsx`
- Modify: `profmax-client/src/components/product/ProductCard.module.css`
- Modify: `profmax-client/src/components/product/ProductCard.tsx`
- Modify: `profmax-client/src/components/pages/customer/catalog/ProductGrid.tsx`
- Modify: `profmax-client/src/components/pages/customer/catalog/CatalogPage.tsx`

**Interfaces:**
- Consumes: `InlineField`, `PhotoField`, `useCatalogSearch().refresh` (Task 8);
  `EditablePart` (Task 7); `editProduct` / `editProductPhoto`
  (`lib/catalog.api.ts`); `Product.imagePath`, `EditField` (`type/product.ts`).
- Produces: `ProductCard` and `ProductGrid` gain an `editor?: ReactNode` prop
  alongside the existing `onEdit?` / `editingField?` / `editing?`.

Комміт `4c176fb` збудував вікно правки. Вікно скасоване рішенням
партнера — ця задача прибирає його й ставить на його місце інлайнові
поля з Task 8.

- [ ] **Step 1: Прибрати вікно**

```bash
git rm profmax-client/src/components/product/ProductEditModal.tsx profmax-client/src/components/product/ProductEditModal.module.css
```

- [ ] **Step 2: Олівець переїжджає ПЕРЕД вміст**

У `profmax-client/src/components/product/EditablePart.tsx` перенести
`<button className={styles.editIcon}>` так, щоб він стояв ПЕРЕД
`{children}`, а не після, і замінити коментар над ним на:

```tsx
      {/* Перед вмістом, а не після. Довжина цих полів різна й наперед
          невідома — назва моделі буває на пів рядка й на три слова, —
          і олівець після тексту стрибав би по горизонталі від картки
          до картки. Перед текстом він стоїть на одній вертикалі в усій
          сітці, і його можна знайти оком, не читаючи. */}
```

Додати необов'язковий проп:

```tsx
  /**
   * Поле правки. Коли передане — стоїть замість вмісту.
   *
   * Малює його БАТЬКО, а не ця обгортка: різні місця картки правляться
   * різними полями (текст, число, зона фото), і обгортка, яка знала б
   * їх усі, перестала б бути обгорткою.
   */
  editor?: ReactNode;
```

У розмітці — `{editor ?? children}`. Коли `editor` переданий, олівець
НЕ малюємо: поле вже відкрите, і олівець поруч пропонував би відкрити
те, що й так відкрито.

- [ ] **Step 3: Місце під олівець зайняте завжди**

У `profmax-client/src/components/product/ProductCard.module.css`, у блоці
правки, змінити `.editIcon`: `margin-left: 8px` замінити на
`margin-right: 8px` (олівець тепер попереду). Дописати коментар:

```css
/* Місце під олівець зайняте завжди, навіть коли він прозорий: opacity
   не виводить елемент із потоку, тож поява по ховеру нічого не зсуває.
   Саме тому тут opacity, а не display чи visibility. */
```

- [ ] **Step 4: Картка ставить поле на місце**

У `profmax-client/src/components/product/ProductCard.tsx` додати до
`Props`:

```tsx
  /**
   * Готове поле правки для тієї частини, яку зараз правлять.
   *
   * Будує його сторінка каталогу: саме вона тримає стан запиту, текст
   * помилки й доступ до API. Картка лише знає, куди його поставити.
   */
  editor?: ReactNode;
```

Кожен із чотирьох `EditablePart` отримує `editor` тоді ж, коли він
`active` — тобто з тим самим описом поля:

```tsx
            editor={isEditing({ kind: "name" }) ? editor : undefined}
```

і так само для `price`, `photo` та `{ kind: "extra", key: s.label }`.

- [ ] **Step 5: Сітка прокидає проп далі**

У `profmax-client/src/components/pages/customer/catalog/ProductGrid.tsx`
додати до `Props` `editor?: ReactNode;` і передати в `<ProductCard>`:

```tsx
              editor={editing?.product.id === product.id ? editor : undefined}
```

Порівняння за `product.id` обов'язкове з тієї ж причини, що й для
`editingField`: без нього поле правки відкрилося б на кожній картці
сітки одразу.

- [ ] **Step 6: Сторінка тримає стан правки**

У `profmax-client/src/components/pages/customer/catalog/CatalogPage.tsx`:
прибрати імпорт і розмітку `ProductEditModal`, додати
`InlineField`/`PhotoField`, узяти з хука `refresh` замість `retry` для
оновлення після правки.

Два нові стани поруч із наявним `editing`:

```tsx
  /** Запит правки в дорозі. */
  const [saving, setSaving] = useState(false);
  /** Текст помилки від сервера; показує його саме поле. */
  const [editError, setEditError] = useState<string | null>(null);
```

Єдиний обробник збереження:

```tsx
  /** Зберегти правку. Текст помилки лишаємо той, що прислав сервер:
   *  він уже людський («Ціна не може бути більшою за …»), і підміняти
   *  його загальним «щось пішло не так» означало б викинути єдину
   *  підказку, яка тут щось пояснює. */
  const saveEdit = async (run: () => Promise<{ updated: number }>) => {
    setSaving(true);
    setEditError(null);
    try {
      const res = await run();
      setEditing(null);
      notify(`${copy.editDone} ${res.updated}`);
      // Перечитуємо ЗАМІНОЮ, а не дозавантаженням: правка назви або
      // фото могла змінити згортання, а retry() після «Показати ще»
      // не оновив би картку зовсім.
      refresh();
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : copy.errorTitle);
    } finally {
      setSaving(false);
    }
  };
```

Підпис поля — окремою функцією поруч із наявною `currentValue`, з тієї
ж причини: усередині JSX звуження `editing.field` губиться.

```tsx
  /** Підпис поля для читалки екрана. */
  const fieldLabel = (field: EditField): string =>
    field.kind === 'name' ? copy.editName
    : field.kind === 'price' ? copy.editPrice
    : field.kind === 'photo' ? copy.editPhoto
    : copy.editSpecValue;
```

І сам `editor` — змінною перед `return`, не виразом у JSX:

```tsx
  const closeEdit = () => { setEditing(null); setEditError(null); };
  const group = editing ? { name: editing.product.name, imageUrl: editing.product.imagePath } : null;

  const editor = !editing || !group ? undefined
    : editing.field.kind === 'photo' ? (
        <PhotoField
          busy={saving}
          error={editError}
          onCancel={closeEdit}
          onSave={(file) => saveEdit(() => editProductPhoto(group, file))}
        />
      ) : (
        <InlineField
          value={currentValue(editing.product, editing.field)}
          kind={editing.field.kind === 'price' ? 'price' : 'text'}
          busy={saving}
          error={editError}
          label={fieldLabel(editing.field)}
          onCancel={closeEdit}
          onSave={(next) => {
            const field = editing.field;
            saveEdit(() =>
              field.kind === 'extra'
                ? editProduct(group, 'extra', next, field.key)
                : editProduct(group, field.kind, field.kind === 'price' ? Number(next) : next),
            );
          }}
        />
      );
```

Передати `editor={editor}` у `<ProductGrid>`.

- [ ] **Step 7: Підписи олівця — у словник**

Рішення партнера з рев'ю: чотири `aria-label` олівця, вписані в
`ProductCard.tsx` українською, більше не живуть у коді. `ProductCard`
словника каталогу не читає, тож підпис приходить із того ж місця, що
й `editor` — з `CATALOG_COPY[language]` у самій картці через
`useLanguage`. Це один новий імпорт у файл, який уже імпортує
`useTranslated` із того ж контексту.

Використати `copy.editName`, `copy.editPrice`, `copy.editPhoto`, а для
характеристики — `` `${copy.editSpecValue}: ${s.label}` ``, щоб підпис
називав, яку саме характеристику правлять.

- [ ] **Step 8: Перевірка типів**

```bash
cd profmax-client && npx tsc --noEmit
```

Очікується: жодної помилки й жодної згадки `ProductEditModal` у
кодовій базі (`grep -rn ProductEditModal profmax-client/src` має бути
порожнім).

- [ ] **Step 9: Коміт**

```bash
git add -A profmax-client/src
git commit -m "feat(catalog): правка на місці замість вікна"
```

---

### Task 10: Лічильник власних цін у списку постачальників

**Files:**
- Modify: `profmax-server/routes/manager.js:439-459`
- Modify: `profmax-client/src/components/pages/manager/ImportModal.tsx`
- Modify: `profmax-client/src/components/pages/manager/Manager.copy.ts`

**Interfaces:**
- Consumes: таблиця `product_edit` (Task 1)
- Produces: поле `edited_count: number` у відповіді
  `GET /api/manager/suppliers` і в інтерфейсі `Supplier`.

- [ ] **Step 1: Дописати підрахунок у запит**

У `profmax-server/routes/manager.js`, у обробнику `/suppliers`, додати
до `SELECT` після `s.markup_percent`:

```sql
              -- Скільки товарів цього постачальника мають ЖИВУ ручну
              -- правку. Це не попередження, а стан: товар із власною
              -- ціною перестає слухати відсоток категорії, і не бачити
              -- їх узагалі — це та сама пастка, яку лікувала міграція
              -- 013 («поставив 70%, а піднялося тільки трішки»).
              (SELECT COUNT(DISTINCT pe.product_id)::int
                 FROM product_edit pe
                 JOIN supplier_product sp2 ON sp2.product_id = pe.product_id
                WHERE sp2.supplier_id = s.id
                  AND pe.field = 'price'
                  AND pe.overwritten_at IS NULL) AS edited_count,
```

- [ ] **Step 2: Перевірити відповідь**

```bash
cd profmax-server && node -e "require('dotenv').config();const p=require('./db');(async()=>{const {rows}=await p.query(\"SELECT s.id,s.name,(SELECT COUNT(DISTINCT pe.product_id)::int FROM product_edit pe JOIN supplier_product sp2 ON sp2.product_id=pe.product_id WHERE sp2.supplier_id=s.id AND pe.field='price' AND pe.overwritten_at IS NULL) AS edited_count FROM supplier s ORDER BY s.name\");console.table(rows);await p.end();})()"
```

Очікується таблиця постачальників зі стовпцем `edited_count`.

- [ ] **Step 3: Додати поле в тип і надпис**

У `ImportModal.tsx`, в `interface Supplier` після `markup_percent`:

```ts
  /** Скільки товарів мають ручну ціну й не слухають націнку категорії. */
  edited_count: number;
```

У `Manager.copy.ts` в інтерфейс і обидва словники:

```ts
  importEditedCount: string;   // uk: "з власною ціною"  en: "with a manual price"
```

- [ ] **Step 4: Показати число**

У рядку постачальника в `ImportModal.tsx`, поруч із наявними даними про
останній імпорт, додати:

```tsx
              {supplier.edited_count > 0 && (
                <span className={styles.dropHint}>
                  {supplier.edited_count} {copy.importEditedCount}
                </span>
              )}
```

`.dropHint` — наявний приглушений підпис (`ImportModal.module.css:339`).
Свого класу тут не заводимо: це тихе число, а не окремий стан.

- [ ] **Step 5: Перевірити типи й вигляд**

```bash
cd profmax-client && npx tsc --noEmit
```

Потім у браузері: відкрити вікно імпорту менеджером. Поки правок немає,
числа не видно — це очікувано. Зробити одну правку ціни в каталозі,
перевідкрити вікно імпорту й переконатися, що з'явилось «1 з власною
ціною».

- [ ] **Step 6: Коміт**

```bash
git add profmax-server/routes/manager.js profmax-client/src/components/pages/manager/ImportModal.tsx profmax-client/src/components/pages/manager/Manager.copy.ts
git commit -m "feat(import): скільки товарів постачальника мають ручну ціну

Тихе число в рядку постачальника, а не попередження: це стан, а не
помилка. Панелі категорій у клієнті немає, а не бачити такі товари
взагалі — та сама пастка, яку лікувала міграція 013."
```

---

## Порядок і залежності

```
Task 1 (журнал у базі)
  ├── Task 2 (чисті помічники) ── Task 3 (ендпоїнт) ──┐
  ├── Task 4 (імпорт питає) ── Task 5 (смуга попередження)
  └── Task 10 (лічильник)                             │
                                                      │
Task 6 (imagePath) ─┐                                 │
Task 7 (обгортка) ──┼── Task 9 (підключення до картки)─┘
Task 8 (поля правки)┘
```

Task 4, 6, 7 і 8 незалежні між собою й можуть іти після Task 1.
Task 9 потребує 3, 6, 7 і 8. Task 10 потребує 1.

**Історична примітка.** Спершу планом було вікно правки
(`ProductEditModal`), і воно навіть було збудоване коммітом `4c176fb`.
Після рев'ю партнер вирішив інакше: правка має відбуватися на місці, без
вікна. Task 8 і Task 9 у цьому файлі — уже переписані під це рішення;
Task 9 починається з видалення вікна.

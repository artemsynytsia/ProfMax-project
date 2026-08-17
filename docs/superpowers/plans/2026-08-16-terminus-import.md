# Terminus Import Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Прочитати прайс Terminus (17 аркушів, 357 фото, ціни в гривнях) у каталог — близько 2200 товарів із картинками.

**Architecture:** Адаптер живе в папці `importers/terminus/`, по файлу на розкладку аркуша. Кожен читач отримує `grid` — масив масивів із SheetJS — і дописує нормалізовані рядки в збирач. Ядро імпорту (`routes/priceImport.js`) про Terminus не знає нічого: адаптер обирається за `supplier.code`.

**Tech Stack:** Node.js (CommonJS), SheetJS (`xlsx`), PostgreSQL через `pg`, вбудований тест-раннер `node:test`. Клієнт — React + TypeScript + Vite.

## Global Constraints

- Спек: `docs/superpowers/specs/2026-08-16-terminus-import-design.md`. Він головний; план лише розкладає його по кроках.
- Гілка вже створена: `feat/terminus-import`.
- Постачальник у базі вже є: `supplier.id = 3`, `code = 'terminus'`. Створювати не треба.
- Усі ціни Terminus у гривнях: `currency: 'UAH'`, `priceUnit: 'item'`. Курс євро не використовується.
- Собівартість — колонка `Дилер`. Якщо її немає, береться `РОЗДРІБ` і рядок несе `markupPercent: 0`.
- Націнку рахує тригер `recalc_sale_price`. Адаптер не рахує ціну продажу ніколи.
- Ключ товару: `terminus/<аркуш>/…` у нижньому регістрі, далі `shortenSku`. Номер рядка в ключ не входить.
- Схема бази не змінюється.
- Коментарі й повідомлення про помилки — українською, як у наявному коді.
- Тестовий файл для ручної звірки: `C:/Users/synar/Downloads/Telegram Desktop/Terminus_Price_Дилер._(10.06.2026).xlsx`. У репозиторій **не** додається (18.7 МБ).
- Сервер запускати тільки через `npm run dev` (nodemon).

### Форма рядка, яку віддає будь-який читач

Кожен читач дописує в `out.rows` об'єкти рівно такої форми. Пізніші задачі на неї покладаються:

```js
{
  sheet: 'LITE',                     // назва аркуша, потрібна для прив'язки фото
  sku: 'terminus/lite/пк-01/…',      // після shortenSku
  name: 'Двері LITE ПК-01',
  category: 'doors',                 // слаг категорії
  subcategory: 'interior',           // слаг підкатегорії
  costOriginal: 2640,                // число > 0
  currency: 'UAH',
  priceUnit: 'item',
  markupPercent: null,               // null = націнка категорії; 0 = ціна вже з націнкою
  specs: { 'Серія': 'Двері LITE', 'Модель': 'ПК-01', 'Декор': 'Дуб Перлинний' },
  maxWidthMm: null,
  maxHeightMm: null,
  maxAreaM2: null,
  photo: { modelRow: 2, panelCol: 0 },   // рядок заголовка моделі й початкова колонка панелі
  sourceRow: 3,                          // рядок, з якого взято ціну
}
```

---

### Task 1: Спільні дрібниці адаптерів

`shortenSku` зараз замкнений усередині `valko.js`, а ключі Terminus теж переростуть `varchar(100)`. Виносимо без зміни поведінки.

**Files:**
- Create: `profmax-server/importers/shared.js`
- Create: `profmax-server/importers/shared.test.js`
- Modify: `profmax-server/importers/valko.js:27-37, 87-88`
- Modify: `profmax-server/package.json` (скрипт `test`)

**Interfaces:**
- Consumes: нічого
- Produces: `clean(v) → string`, `isNum(v) → boolean`, `shortenSku(sku) → string`, `SKU_MAX = 100`

- [ ] **Step 1: Додати скрипт тестів**

У `profmax-server/package.json`, у блок `scripts`, поруч із `dev`:

```json
"test": "node --test"
```

- [ ] **Step 2: Написати тест, який падає**

Створити `profmax-server/importers/shared.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert');
const { clean, isNum, shortenSku } = require('./shared');

test('clean згортає пробіли й переноси рядків', () => {
  assert.equal(clean('  Дуб   Перлинний\n '), 'Дуб Перлинний');
  assert.equal(clean(null), '');
  assert.equal(clean(undefined), '');
});

test('isNum відкидає числові рядки — у прайсі «5990» текстом це не ціна', () => {
  assert.equal(isNum(10), true);
  assert.equal(isNum('10'), false);
  assert.equal(isNum(NaN), false);
  assert.equal(isNum(null), false);
});

test('shortenSku не чіпає ключ, що вміщається в колонку', () => {
  assert.equal(shortenSku('terminus/lite/пк-01'), 'terminus/lite/пк-01');
});

test('shortenSku тримається межі колонки й не зливає різні довгі ключі', () => {
  const a = shortenSku('x'.repeat(150) + 'а');
  const b = shortenSku('x'.repeat(150) + 'б');
  assert.ok(a.length <= 100);
  assert.ok(b.length <= 100);
  assert.notEqual(a, b);
});
```

- [ ] **Step 3: Запустити тест і переконатися, що він падає**

```bash
cd C:/profmax-project/profmax-server && npm test
```

Очікується: `Cannot find module './shared'`.

- [ ] **Step 4: Створити модуль**

Створити `profmax-server/importers/shared.js`:

```js
// ============================================================
//  importers/shared.js — дрібниці, спільні для всіх адаптерів
//
//  Тут лежить тільки те, що однаково потрібне кожному постачальнику:
//  чистка клітинки, перевірка на справжнє число й обрізання ключа під
//  ширину колонки. Усе, що залежить від будови конкретного прайсу,
//  живе в адаптері цього постачальника.
// ============================================================

const crypto = require('crypto');

const SKU_MAX = 100;

/** Клітинка як текст: без подвійних пробілів і переносів рядків. */
const clean = (v) => (v === null || v === undefined ? '' : String(v).replace(/\s+/g, ' ').trim());

/**
 * Саме ЧИСЛО, а не рядок, що схожий на число.
 * Ціни в прайсах приходять числами; текст на місці ціни — це «─»,
 * «неможливо» або примітка, тобто відсутність ціни.
 */
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** Ключ у межах varchar(100), детермінований і без злиття різних назв. */
function shortenSku(sku) {
  if (sku.length <= SKU_MAX) return sku;
  const hash = crypto.createHash('sha1').update(sku).digest('hex').slice(0, 8);
  return sku.slice(0, SKU_MAX - hash.length - 1) + '~' + hash;
}

module.exports = { clean, isNum, shortenSku, SKU_MAX };
```

- [ ] **Step 5: Запустити тест і переконатися, що він проходить**

```bash
cd C:/profmax-project/profmax-server && npm test
```

Очікується: 4 тести пройдено.

- [ ] **Step 6: Перевести valko.js на спільний модуль**

У `profmax-server/importers/valko.js` видалити рядок `const crypto = require('crypto');`, константу `SKU_MAX`, функцію `shortenSku` (рядки 30–37) і визначення `clean` та `isNum` (рядки 87–88). Замість них, одразу після `const XLSX = require('xlsx');`:

```js
const { clean, isNum, shortenSku } = require('./shared');
```

- [ ] **Step 7: Переконатися, що VALKO не зламався**

```bash
cd C:/profmax-project/profmax-server && node -e "const v=require('./importers/valko'); console.log(Object.keys(v.SHEETS).length + ' аркушів VALKO зареєстровано')"
```

Очікується: `11 аркушів VALKO зареєстровано`, без помилок завантаження модуля.

- [ ] **Step 8: Коміт**

```bash
cd C:/profmax-project && git add profmax-server/package.json profmax-server/importers/shared.js profmax-server/importers/shared.test.js profmax-server/importers/valko.js && git commit -m "refactor(import): share the cell helpers between adapters"
```

---

### Task 2: Правила читання клітинок Terminus

Дві речі, які потрібні кожному читачу: яку з двох цінових колонок брати і як розбити комірку з кількома декорами.

**Files:**
- Create: `profmax-server/importers/terminus/cell.js`
- Create: `profmax-server/importers/terminus/cell.test.js`

**Interfaces:**
- Consumes: `clean`, `isNum` із `importers/shared.js`
- Produces:
  - `pickPrice(dealer, retail) → { cost: number, markupPercent: null | 0 } | null`
  - `splitDecors(value) → string[]`
  - `findPanelStarts(grid, pattern) → number[]`

- [ ] **Step 1: Написати тест, який падає**

Створити `profmax-server/importers/terminus/cell.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert');
const { pickPrice, splitDecors, findPanelStarts } = require('./cell');

test('pickPrice бере дилерську ціну, а націнку лишає категорії', () => {
  assert.deepEqual(pickPrice(5990, 7989), { cost: 5990, markupPercent: null });
});

test('без дилерської ціни береться роздрібна, і націнка обнуляється', () => {
  assert.deepEqual(pickPrice('-----', 8079), { cost: 8079, markupPercent: 0 });
  assert.deepEqual(pickPrice(null, 8079), { cost: 8079, markupPercent: 0 });
});

test('нуль і мінус — це не ціна: саме так позначені ЕСКІМО та ФУНДУК у NF', () => {
  assert.equal(pickPrice(0, -1), null);
  assert.equal(pickPrice('неможливо', 'неможливо'), null);
  assert.equal(pickPrice(null, null), null);
});

test('текстове «5990» ціною не вважається', () => {
  assert.equal(pickPrice('5990', null), null);
});

test('splitDecors розбиває комірку з кількома декорами', () => {
  assert.deepEqual(
    splitDecors('Дуб Браун; Дуб Даймонд, Дуб Пряний'),
    ['Дуб Браун', 'Дуб Даймонд', 'Дуб Пряний'],
  );
  assert.deepEqual(splitDecors('Ясен Білий емаль,\nЯсен Крема'), ['Ясен Білий емаль', 'Ясен Крема']);
});

test('splitDecors лишає одиничну назву цілою', () => {
  assert.deepEqual(splitDecors('БІЛИЙ МАТ'), ['БІЛИЙ МАТ']);
  assert.deepEqual(splitDecors(null), []);
});

test('splitDecors відкидає уламки пунктуації', () => {
  assert.deepEqual(splitDecors('Бук, , ;'), ['Бук']);
});

test('findPanelStarts знаходить обидві дзеркальні таблиці', () => {
  const grid = [
    [null, null, 'ПРАЙС-ЛИСТ'],
    ['ФОТО', 'Декор', null, 'Тип скла', 'Дилер', 'Роздріб', null, 'ФОТО', 'Декор'],
  ];
  assert.deepEqual(findPanelStarts(grid, /^фото$/i), [0, 7]);
});

test('findPanelStarts повертає порожньо, якщо шапки немає', () => {
  assert.deepEqual(findPanelStarts([[null, 'щось']], /^фото$/i), []);
});
```

- [ ] **Step 2: Запустити тест і переконатися, що він падає**

```bash
cd C:/profmax-project/profmax-server && npm test
```

Очікується: `Cannot find module './cell'`.

- [ ] **Step 3: Створити модуль**

Створити `profmax-server/importers/terminus/cell.js`:

```js
// ============================================================
//  importers/terminus/cell.js — правила читання окремих клітинок
//
//  Те, що однакове в усіх аркушах Terminus і не залежить від їхньої
//  будови: яку з двох цінових колонок брати, як розкласти комірку з
//  кількома декорами й де в шапці починаються дзеркальні таблиці.
// ============================================================

const { clean, isNum } = require('../shared');

/**
 * Яку ціну брати.
 *
 * Собівартість — колонка «Дилер». Якщо її немає, береться «Роздріб», але
 * тоді товар мусить нести НУЛЬОВУ націнку: роздрібна ціна вже містить
 * націнку постачальника, і накрутити на неї ще 30% означало б продавати
 * дорожче за РРЦ.
 *
 * Повертає null, якщо непридатні обидві колонки. Саме це стається з
 * позиціями NANOFLEX, де стоїть «Дилер = 0» і «Роздріб = −1»: нуль тут
 * означає «ціни ще немає», а не безкоштовно.
 */
function pickPrice(dealer, retail) {
  if (isNum(dealer) && dealer > 0) return { cost: dealer, markupPercent: null };
  if (isNum(retail) && retail > 0) return { cost: retail, markupPercent: 0 };
  return null;
}

/**
 * Одна комірка нерідко містить кілька декорів з однією ціною:
 * «Дуб Браун; Дуб Даймонд, Дуб Пряний, Дуб Меланж». Кожен із них —
 * окремий товар, як кожен колір системи у VALKO.
 *
 * Уламки коротші за два символи відкидаються: це залишки пунктуації.
 *
 * Застосовувати ЛИШЕ до колонки декору. Колонку категорії покриття
 * розбивати не можна — «Кат.1 (еко-шпон)» одне значення, і кома
 * всередині дужок там теж трапляється.
 */
function splitDecors(value) {
  return String(value ?? '')
    .split(/[;,\n]/)
    .map((part) => clean(part))
    .filter((part) => part.length >= 2);
}

/**
 * Колонки, з яких починається кожна дзеркальна таблиця аркуша.
 * Береться перший рядок, де знайшлася шапка, — усе вище нього це
 * заголовок прайсу й дата.
 */
function findPanelStarts(grid, pattern) {
  for (const row of grid) {
    const starts = [];
    row.map(clean).forEach((cellText, index) => {
      if (pattern.test(cellText)) starts.push(index);
    });
    if (starts.length) return starts;
  }
  return [];
}

module.exports = { pickPrice, splitDecors, findPanelStarts };
```

- [ ] **Step 4: Запустити тест і переконатися, що він проходить**

```bash
cd C:/profmax-project/profmax-server && npm test
```

Очікується: усі тести пройдено (4 з Task 1 + 9 нових).

- [ ] **Step 5: Коміт**

```bash
cd C:/profmax-project && git add profmax-server/importers/terminus/cell.js profmax-server/importers/terminus/cell.test.js && git commit -m "feat(import): decide which Terminus price column to trust"
```

---

### Task 3: Збирач рядків і пропусків

Читачі мають кудись складати як товари, так і причини, з яких рядок не став товаром. Без другого 46 зниклих позицій `NF` побачить лише лог.

**Files:**
- Create: `profmax-server/importers/terminus/collector.js`
- Create: `profmax-server/importers/terminus/collector.test.js`

**Interfaces:**
- Consumes: нічого
- Produces: `createCollector() → { rows: Array, skip(sheet, reason), skipped() → Array<{sheet, reason, count}> }`

- [ ] **Step 1: Написати тест, який падає**

Створити `profmax-server/importers/terminus/collector.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert');
const { createCollector } = require('./collector');

test('збирає рядки у звичайний масив', () => {
  const out = createCollector();
  out.rows.push({ sku: 'a' });
  assert.equal(out.rows.length, 1);
});

test('однакові пропуски рахуються разом, різні — окремо', () => {
  const out = createCollector();
  out.skip('NF', 'ціна ≤ 0');
  out.skip('NF', 'ціна ≤ 0');
  out.skip('NF', 'рядок без назви варіанта');
  out.skip('UD', 'ціна ≤ 0');

  assert.deepEqual(out.skipped().sort((a, b) => a.sheet.localeCompare(b.sheet) || a.reason.localeCompare(b.reason)), [
    { sheet: 'NF', reason: 'рядок без назви варіанта', count: 1 },
    { sheet: 'NF', reason: 'ціна ≤ 0', count: 2 },
    { sheet: 'UD', reason: 'ціна ≤ 0', count: 1 },
  ]);
});

test('без пропусків список порожній', () => {
  assert.deepEqual(createCollector().skipped(), []);
});
```

- [ ] **Step 2: Запустити тест і переконатися, що він падає**

```bash
cd C:/profmax-project/profmax-server && npm test
```

Очікується: `Cannot find module './collector'`.

- [ ] **Step 3: Створити модуль**

Створити `profmax-server/importers/terminus/collector.js`:

```js
// ============================================================
//  importers/terminus/collector.js — куди читачі складають результат
//
//  Окрім товарів збираються ПРИЧИНИ, з яких рядок товаром не став.
//  Без цього менеджер бачить «завантажено 2154» і не має підстав
//  запідозрити, що 46 позицій NANOFLEX тихо зникли.
// ============================================================

function createCollector() {
  const rows = [];
  const counts = new Map();

  return {
    rows,

    /** Рядок не став товаром. Причина має бути читною людині. */
    skip(sheet, reason) {
      const key = `${sheet}\u0000${reason}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    },

    /** Пропуски, згруповані за аркушем і причиною. */
    skipped() {
      return [...counts].map(([key, count]) => {
        const [sheet, reason] = key.split('\u0000');
        return { sheet, reason, count };
      });
    },
  };
}

module.exports = { createCollector };
```

- [ ] **Step 4: Запустити тест і переконатися, що він проходить**

```bash
cd C:/profmax-project/profmax-server && npm test
```

Очікується: усі тести пройдено.

- [ ] **Step 5: Коміт**

```bash
cd C:/profmax-project && git add profmax-server/importers/terminus/collector.js profmax-server/importers/terminus/collector.test.js && git commit -m "feat(import): count why a row never became a product"
```

---

### Task 4: Читач дзеркальних панелей — LITE, UD, NF, ELIT, NEO

Найбільший читач: п'ять аркушів, 144 моделі, близько 1758 товарів — 80% файлу.

> **Знайдено під час виконання.** Усі п'ять аркушів містять ще й
> **погонаж** — під заголовком «ПОГОНАЖНІ ВИРОБИ», у тій самій розкладці.
> Без цього «Добір телескопічний 50х10х2070» за 140 ₴ опинявся серед
> міжкімнатних дверей. Заголовок шукається по всій сітці, а не в колонці
> своєї панелі: в `NF`, `ELIT` і `NEO` він стоїть лише в лівій.
> Вийшло 954 двері та 804 позиції погонажу.
>
> Заразом: `«-----»` протікав у характеристики як «Тип скла: -----».
> Тепер такі позначки відсіює `isMissing` у `cell.js`.

**Files:**
- Create: `profmax-server/importers/terminus/twinPanels.js`
- Create: `profmax-server/importers/terminus/twinPanels.test.js`

**Interfaces:**
- Consumes: `pickPrice`, `splitDecors`, `findPanelStarts` із `./cell`; `clean`, `isNum`, `shortenSku` із `../shared`; `createCollector` із `./collector`
- Produces: `readTwinPanels(grid, meta, sheetName, out)` — нічого не повертає, дописує в `out`. `meta` має вигляд `{ category, subcategory, title }`.

- [ ] **Step 1: Написати тест, який падає**

Створити `profmax-server/importers/terminus/twinPanels.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert');
const { readTwinPanels } = require('./twinPanels');
const { createCollector } = require('./collector');

const META = { category: 'doors', subcategory: 'interior', title: 'Двері LITE' };

/** Дві дзеркальні таблиці: панелі починаються з колонок 0 і 7. */
function gridFixture() {
  return [
    [null, null, null, 'ПРАЙС-ЛИСТ "LIGHT" 10.06.2026', null, null, null, null, null, null, null, null, null],
    ['ФОТО', 'Декор', null, 'Тип Скла', 'Ціна\nДИЛЕР, грн', 'Ціна\nРОЗДРІБ, грн', null,
     'ФОТО', 'Декор', null, 'Тип Скла', 'Ціна\nДИЛЕР, грн', 'Ціна\nРОЗДРІБ, грн'],
    ['ПК-01', null, null, null, null, null, null, 'ПК-02', null, null, null, null, null],
    [null, 'Кат.1 (еко-шпон)', 'Дуб Перлинний', 'Глуха модель', 2640, 3519, null,
     null, 'Кат.1 (еко-шпон)', 'Дуб Перлинний', 'Глуха модель', 3890, 5189],
    [null, null, 'Дуб Класичний', null, null, null, null,
     null, null, 'Дуб Класичний', null, null, null],
  ];
}

function run(grid) {
  const out = createCollector();
  readTwinPanels(grid, META, 'LITE', out);
  return out;
}

test('ціна протягується вниз по групі декорів', () => {
  const { rows } = run(gridFixture());
  const classic = rows.find((r) => r.specs['Модель'] === 'ПК-01' && r.specs['Декор'] === 'Дуб Класичний');
  assert.equal(classic.costOriginal, 2640);
});

test('права панель — окрема модель зі своєю ціною', () => {
  const { rows } = run(gridFixture());
  const right = rows.find((r) => r.specs['Модель'] === 'ПК-02' && r.specs['Декор'] === 'Дуб Класичний');
  assert.equal(right.costOriginal, 3890);
  assert.equal(right.photo.panelCol, 7);
});

test('усі чотири комбінації стають товарами', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.length, 4);
});

test('рядок несе поля, на які покладається імпорт', () => {
  const { rows } = run(gridFixture());
  const row = rows.find((r) => r.specs['Модель'] === 'ПК-01' && r.specs['Декор'] === 'Дуб Перлинний');
  assert.equal(row.sheet, 'LITE');
  assert.equal(row.category, 'doors');
  assert.equal(row.subcategory, 'interior');
  assert.equal(row.currency, 'UAH');
  assert.equal(row.priceUnit, 'item');
  assert.equal(row.markupPercent, null);
  assert.equal(row.name, 'Двері LITE ПК-01');
  assert.equal(row.specs['Категорія покриття'], 'Кат.1 (еко-шпон)');
  assert.equal(row.photo.modelRow, 2);
  assert.equal(row.photo.panelCol, 0);
  assert.ok(row.sku.startsWith('terminus/lite/пк-01/'));
});

test('нульова ціна не стає товаром і потрапляє у звіт', () => {
  const grid = gridFixture();
  grid[3][4] = 0;      // дилер
  grid[3][5] = -1;     // роздріб
  const out = run(grid);

  const left = out.rows.filter((r) => r.photo.panelCol === 0);
  assert.equal(left.length, 0);
  assert.deepEqual(out.skipped().find((s) => s.sheet === 'LITE'), {
    sheet: 'LITE', reason: 'ціна відсутня або ≤ 0', count: 2,
  });
});

test('нуль перебиває успадковану ціну, а не проходить повз', () => {
  const grid = gridFixture();
  grid[4][4] = 0;      // у другого декора з’явився явний нуль
  grid[4][5] = -1;
  const out = run(grid);
  const classic = out.rows.find((r) => r.specs['Модель'] === 'ПК-01' && r.specs['Декор'] === 'Дуб Класичний');
  assert.equal(classic, undefined);
});

test('комірка з кількома декорами дає кілька товарів з однією ціною', () => {
  const grid = gridFixture();
  grid[3][2] = 'Дуб Браун; Дуб Даймонд';
  const { rows } = run(grid);
  const brown = rows.find((r) => r.specs['Декор'] === 'Дуб Браун');
  const diamond = rows.find((r) => r.specs['Декор'] === 'Дуб Даймонд');
  assert.equal(brown.costOriginal, 2640);
  assert.equal(diamond.costOriginal, 2640);
  assert.notEqual(brown.sku, diamond.sku);
});

test('без дилерської ціни береться роздрібна, і націнка обнуляється', () => {
  const grid = gridFixture();
  grid[3][4] = null;
  const { rows } = run(grid);
  const row = rows.find((r) => r.specs['Модель'] === 'ПК-01' && r.specs['Декор'] === 'Дуб Перлинний');
  assert.equal(row.costOriginal, 3519);
  assert.equal(row.markupPercent, 0);
});
```

- [ ] **Step 2: Запустити тест і переконатися, що він падає**

```bash
cd C:/profmax-project/profmax-server && npm test
```

Очікується: `Cannot find module './twinPanels'`.

- [ ] **Step 3: Написати читач**

Створити `profmax-server/importers/terminus/twinPanels.js`:

```js
// ============================================================
//  importers/terminus/twinPanels.js — LITE, UD, NF, ELIT, NEO
//
//  Аркуш містить ДВІ дзеркальні таблиці поряд. У кожній:
//
//    ФОТО | Декор            | Декор           | Тип скла | Дилер | Роздріб
//    ПК-01|                  |                 |          |       |
//         | Кат.1 (еко-шпон) | Дуб Перлинний   | Глуха    | 2640  | 3519
//         |                  | Дуб Класичний   |          |       |
//
//  Дві речі, на яких тут легко помилитись:
//
//  1) ЦІНА СТОЇТЬ ЛИШЕ В ПЕРШОМУ РЯДКУ ГРУПИ й діє на всі декори під
//     нею. «Дуб Класичний» коштує стільки ж, скільки «Дуб Перлинний».
//     Без протягування з 283 рядків LITE вціліє півтора десятка.
//
//  2) ОБИДВІ ТАБЛИЦІ СТОЯТЬ НА ОДНИХ І ТИХ САМИХ РЯДКАХ. Читач, який
//     дивиться лише на рядок, змішає ПК-01 із ПК-02. Тому кожна панель
//     читається окремим проходом, і колонка її початку йде в рядок —
//     на ній тримається ще й прив'язка фото.
// ============================================================

const { clean, isNum, shortenSku } = require('../shared');
const { pickPrice, splitDecors, findPanelStarts } = require('./cell');

/** Зміщення колонок у межах однієї панелі. */
const COL = { group: 1, decor: 2, glass: 3, dealer: 4, retail: 5 };

/** Написи, що стоять у колонці ФОТО, але моделями не є. */
const NOT_A_MODEL = /^фото$|прайс|колекц|полотна/i;

/**
 * Заголовок моделі — це рядок, де в колонці ФОТО стоїть текст, а решта
 * панелі порожня. Саме порожнеча відрізняє його від рядка з даними.
 */
function isModelHeader(row, start) {
  const head = clean(row[start]);
  if (!head || NOT_A_MODEL.test(head)) return false;
  if (clean(row[start + COL.decor])) return false;
  if (isNum(row[start + COL.dealer])) return false;
  return true;
}

function readTwinPanels(grid, meta, sheetName, out) {
  const panels = findPanelStarts(grid, /^фото$/i);
  if (!panels.length) return;

  for (const start of panels) {
    let model = null;
    let modelRow = -1;
    let group = null;
    let glass = null;
    let price = null;

    for (let r = 0; r < grid.length; r++) {
      const row = grid[r];

      if (isModelHeader(row, start)) {
        model = clean(row[start]);
        modelRow = r;
        group = null;
        glass = null;
        price = null;
        continue;
      }
      if (!model) continue;

      const groupText = clean(row[start + COL.group]);
      if (groupText) group = groupText;

      const glassText = clean(row[start + COL.glass]);
      if (glassText) glass = glassText;

      const dealer = row[start + COL.dealer];
      const retail = row[start + COL.retail];
      const picked = pickPrice(dealer, retail);

      if (picked) {
        price = picked;
      } else if (isNum(dealer) || isNum(retail)) {
        // Явний нуль скасовує успадковану ціну. Без цього декори
        // ЕСКІМО та ФУНДУК підхопили б ціну ПЛОМБІРА, що стоїть вище.
        price = null;
      }

      const decors = splitDecors(row[start + COL.decor]);
      if (!decors.length) continue;

      if (!price) {
        out.skip(sheetName, 'ціна відсутня або ≤ 0');
        continue;
      }

      for (const decor of decors) {
        const specs = { 'Серія': meta.title, 'Модель': model, 'Декор': decor };
        if (group) specs['Категорія покриття'] = group;
        if (glass) specs['Тип скла'] = glass;

        out.rows.push({
          sheet: sheetName,
          sku: shortenSku(`terminus/${sheetName}/${model}/${group ?? ''}/${decor}`.toLowerCase()),
          name: `${meta.title} ${model}`,
          category: meta.category,
          subcategory: meta.subcategory,
          costOriginal: price.cost,
          currency: 'UAH',
          priceUnit: 'item',
          markupPercent: price.markupPercent,
          specs,
          maxWidthMm: null,
          maxHeightMm: null,
          maxAreaM2: null,
          photo: { modelRow, panelCol: start },
          sourceRow: r,
        });
      }
    }
  }
}

module.exports = { readTwinPanels };
```

- [ ] **Step 4: Запустити тест і переконатися, що він проходить**

```bash
cd C:/profmax-project/profmax-server && npm test
```

Очікується: усі тести пройдено.

- [ ] **Step 5: Коміт**

```bash
cd C:/profmax-project && git add profmax-server/importers/terminus/twinPanels.js profmax-server/importers/terminus/twinPanels.test.js && git commit -m "feat(import): read the mirrored panels that carry most of the Terminus file"
```

---

### Task 5: Адаптер стає вибираним

Після цієї задачі імпорт Terminus уже працює наскрізь — поки що на п'яти аркушах.

**Files:**
- Create: `profmax-server/importers/terminus/index.js`
- Create: `profmax-server/importers/terminus/index.test.js`
- Modify: `profmax-server/importers/index.js:12-16`

**Interfaces:**
- Consumes: `readTwinPanels`, `createCollector`
- Produces: `parse(buffer) → { rows, perSheet, skipped, skippedSheets }`, `SHEETS`

- [ ] **Step 1: Написати тест, який падає**

Створити `profmax-server/importers/terminus/index.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert');
const XLSX = require('xlsx');
const { parse } = require('./index');

/** Робочу книгу будуємо в пам'яті — фікстур на 19 МБ у репозиторії не місце. */
function workbookOf(sheets) {
  const wb = XLSX.utils.book_new();
  for (const [name, aoa] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), name);
  }
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

const LITE = [
  [null, null, null, 'ПРАЙС-ЛИСТ', null, null, null, null, null, null, null, null, null],
  ['ФОТО', 'Декор', null, 'Тип Скла', 'Ціна\nДИЛЕР, грн', 'Ціна\nРОЗДРІБ, грн', null,
   'ФОТО', 'Декор', null, 'Тип Скла', 'Ціна\nДИЛЕР, грн', 'Ціна\nРОЗДРІБ, грн'],
  ['ПК-01', null, null, null, null, null, null, 'ПК-02', null, null, null, null, null],
  [null, 'Кат.1', 'Дуб Перлинний', 'Глуха', 2640, 3519, null,
   null, 'Кат.1', 'Дуб Перлинний', 'Глуха', 3890, 5189],
];

test('читає знайомий аркуш і рахує його позиції', () => {
  const result = parse(workbookOf({ 'LITE': LITE }));
  assert.equal(result.rows.length, 2);
  assert.equal(result.perSheet['LITE'], 2);
});

test('незнайомі аркуші називаються, а не мовчки зникають', () => {
  const result = parse(workbookOf({ 'LITE': LITE, 'ЗМІСТ': [['ЗМІСТ']] }));
  assert.deepEqual(result.skippedSheets, ['ЗМІСТ']);
});

test('однакові ключі зливаються в один товар', () => {
  const doubled = [...LITE, [null, 'Кат.1', 'Дуб Перлинний', 'Глуха', 9999, 9999, null, null, null, null, null, null, null]];
  const result = parse(workbookOf({ 'LITE': doubled }));
  const perlyny = result.rows.filter((r) => r.specs['Декор'] === 'Дуб Перлинний' && r.photo.panelCol === 0);
  assert.equal(perlyny.length, 1);
  assert.equal(perlyny[0].costOriginal, 9999, 'лишається останнє значення — воно нижче в файлі, тобто свіжіше');
});

test('чужий файл зупиняє імпорт, а не завантажує нуль товарів', () => {
  assert.throws(
    () => parse(workbookOf({ 'Аркуш1': [['щось']] })),
    (err) => err.status === 422,
  );
});
```

- [ ] **Step 2: Запустити тест і переконатися, що він падає**

```bash
cd C:/profmax-project/profmax-server && npm test
```

Очікується: `Cannot find module './index'`.

- [ ] **Step 3: Створити адаптер**

Створити `profmax-server/importers/terminus/index.js`:

```js
// ============================================================
//  importers/terminus/index.js — адаптер прайсу Terminus
//
//  Terminus продає міжкімнатні двері. У файлі 17 аркушів і сім різних
//  розкладок, тому кожній відповідає свій читач у цій же папці, а тут
//  лежить лише карта «аркуш → читач» і збірка результату.
//
//  Ціни всюди в гривнях, тож курс євро цьому постачальнику не потрібен.
// ============================================================

const XLSX = require('xlsx');
const { createCollector } = require('./collector');
const { readTwinPanels } = require('./twinPanels');

const READERS = {
  twinPanels: readTwinPanels,
};

/** До якої категорії каталогу належить аркуш і як його читати. */
const SHEETS = {
  'LITE': { category: 'doors', subcategory: 'interior', kinds: ['twinPanels'], title: 'Двері LITE' },
  'UD':   { category: 'doors', subcategory: 'interior', kinds: ['twinPanels'], title: 'Двері UKRAINIAN DOORS' },
  'NF':   { category: 'doors', subcategory: 'interior', kinds: ['twinPanels'], title: 'Двері NANOFLEX' },
  'ELIT': { category: 'doors', subcategory: 'interior', kinds: ['twinPanels'], title: 'Двері ELIT' },
  'NEO':  { category: 'doors', subcategory: 'interior', kinds: ['twinPanels'], title: 'Двері NEO' },
};

/**
 * Читає буфер файлу й повертає нормалізовані рядки.
 * Кидає помилку, якщо жодного знайомого аркуша немає: краще зупинитись
 * і сказати про це, ніж мовчки завантажити нуль товарів.
 */
function parse(buffer) {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const known = wb.SheetNames.filter((name) => SHEETS[name]);

  if (known.length === 0) {
    throw Object.assign(
      new Error('Це не схоже на прайс Terminus: жодного знайомого аркуша не знайдено'),
      { status: 422 },
    );
  }

  const out = createCollector();
  const perSheet = {};

  for (const name of known) {
    const meta = SHEETS[name];
    const grid = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, blankrows: false, defval: null });
    const before = out.rows.length;

    for (const kind of meta.kinds) READERS[kind](grid, meta, name, out);

    perSheet[name] = out.rows.length - before;
  }

  // Той самий ключ може трапитись двічі, якщо постачальник продублював
  // блок. Лишаємо останнє значення — воно нижче у файлі, тобто свіжіше.
  const unique = new Map();
  for (const row of out.rows) unique.set(row.sku, row);

  return {
    rows: [...unique.values()],
    perSheet,
    skipped: out.skipped(),
    skippedSheets: wb.SheetNames.filter((name) => !SHEETS[name]),
  };
}

module.exports = { parse, SHEETS };
```

- [ ] **Step 4: Запустити тест і переконатися, що він проходить**

```bash
cd C:/profmax-project/profmax-server && npm test
```

Очікується: усі тести пройдено.

- [ ] **Step 5: Зареєструвати адаптер**

У `profmax-server/importers/index.js` замінити рядки 12–16 на:

```js
const valko = require('./valko');
const terminus = require('./terminus');

const ADAPTERS = {
  valko,
  terminus,
};
```

- [ ] **Step 6: Перевірити, що адаптер обирається за кодом постачальника**

```bash
cd C:/profmax-project/profmax-server && node -e "const {getAdapter,supportedCodes}=require('./importers'); console.log(supportedCodes()); console.log(typeof getAdapter('terminus').parse)"
```

Очікується: `[ 'valko', 'terminus' ]` і `function`.

- [ ] **Step 7: Коміт**

```bash
cd C:/profmax-project && git add profmax-server/importers/terminus/index.js profmax-server/importers/terminus/index.test.js profmax-server/importers/index.js && git commit -m "feat(import): pick the Terminus adapter by supplier code"
```

---

### Task 6: Прив'язка фото до моделі

357 зображень. Наявний спільний матчер тут не годиться: він шукає найближчий рядок, не дивиться на колонку й віддає картинку одному товару.

**Files:**
- Create: `profmax-server/importers/terminus/photos.js`
- Create: `profmax-server/importers/terminus/photos.test.js`
- Modify: `profmax-server/importers/terminus/index.js` (експорт `matchPhotos`)

**Interfaces:**
- Consumes: рядки з полем `photo: { modelRow, panelCol }` і `sheet`
- Produces: `matchPhotos(rows, imagesBySheet) → { photos: Map<sku, {buffer, file}>, coverage: { models, withPhoto, imagesTotal, imagesUnassigned } }`

`imagesBySheet` — те, що віддає наявний `importers/sheetImages.js`: `{ [аркуш]: [{ row, col, file, buffer }] }`.

- [ ] **Step 1: Написати тест, який падає**

Створити `profmax-server/importers/terminus/photos.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert');
const { matchPhotos } = require('./photos');

/** Дві моделі на одних рядках: ліва панель у колонці 0, права — у 7. */
function rowsFixture() {
  return [
    { sheet: 'LITE', sku: 'a1', photo: { modelRow: 2, panelCol: 0 } },
    { sheet: 'LITE', sku: 'a2', photo: { modelRow: 2, panelCol: 0 } },
    { sheet: 'LITE', sku: 'b1', photo: { modelRow: 2, panelCol: 7 } },
    { sheet: 'LITE', sku: 'c1', photo: { modelRow: 22, panelCol: 0 } },
  ];
}

const img = (row, col, name) => ({ row, col, file: name, buffer: Buffer.from(name) });

test('фото дістається всім товарам своєї моделі, а не одному', () => {
  const { photos } = matchPhotos(rowsFixture(), { 'LITE': [img(7, 0, 'left.png')] });
  assert.equal(photos.get('a1').file, 'left.png');
  assert.equal(photos.get('a2').file, 'left.png');
});

test('колонка вирішує панель — інакше фото ПК-01 осіло б на ПК-02', () => {
  const { photos } = matchPhotos(rowsFixture(), {
    'LITE': [img(7, 0, 'left.png'), img(7, 7, 'right.png')],
  });
  assert.equal(photos.get('a1').file, 'left.png');
  assert.equal(photos.get('b1').file, 'right.png');
});

test('фото належить найближчому заголовку ВИЩЕ, а не наступній моделі', () => {
  const { photos } = matchPhotos(rowsFixture(), { 'LITE': [img(27, 0, 'second.png')] });
  assert.equal(photos.get('c1').file, 'second.png');
  assert.equal(photos.has('a1'), false);
});

test('зображення над першою моделлю — це логотип, і воно нікому не дістається', () => {
  const { photos, coverage } = matchPhotos(rowsFixture(), { 'LITE': [img(0, 0, 'logo.png')] });
  assert.equal(photos.size, 0);
  assert.equal(coverage.imagesUnassigned, 1);
});

test('друге фото тієї самої моделі не перебиває перше', () => {
  const { photos } = matchPhotos(rowsFixture(), {
    'LITE': [img(7, 0, 'first.png'), img(9, 0, 'second.png')],
  });
  assert.equal(photos.get('a1').file, 'first.png');
});

test('охоплення рахується по моделях, а не по товарах', () => {
  const { coverage } = matchPhotos(rowsFixture(), { 'LITE': [img(7, 0, 'left.png')] });
  assert.equal(coverage.models, 3);
  assert.equal(coverage.withPhoto, 1);
  assert.equal(coverage.imagesTotal, 1);
});

test('без зображень нічого не падає', () => {
  const { photos, coverage } = matchPhotos(rowsFixture(), {});
  assert.equal(photos.size, 0);
  assert.equal(coverage.withPhoto, 0);
});
```

- [ ] **Step 2: Запустити тест і переконатися, що він падає**

```bash
cd C:/profmax-project/profmax-server && npm test
```

Очікується: `Cannot find module './photos'`.

- [ ] **Step 3: Написати модуль**

Створити `profmax-server/importers/terminus/photos.js`:

```js
// ============================================================
//  importers/terminus/photos.js — прив'язка зображень до моделей
//
//  Спільний photoMatch.js тут не годиться з двох причин:
//
//  1) ВІН НЕ ДИВИТЬСЯ НА КОЛОНКУ. В аркушах Terminus дві дзеркальні
//     таблиці стоять на одних рядках, тому фото ПК-01 (колонка 0) і
//     ПК-02 (колонка 7) висять навпроти того самого рядка. Матчер, що
//     шукає найближчий рядок, віддав би обидва одній моделі.
//
//  2) ВІН ПРИВ'ЯЗУЄ ФОТО ДО ОДНОГО ТОВАРУ. Модель Terminus — це 10–15
//     товарів (декори × кромки), і картинка в них спільна.
//
//  Заміряно на справжньому файлі: якір зображення стоїть на 2–11 рядків
//  НИЖЧЕ заголовка своєї моделі, всередині її блоку. Тому модель — це
//  найближчий заголовок на тому ж рядку або вище.
// ============================================================

/** Фото інколи чіпляється на рядок вище заголовка — дозволяємо один. */
const TOLERANCE_ABOVE = 1;

/** Групує рядки в моделі: аркуш + панель + рядок заголовка. */
function groupModels(rows) {
  const bySheet = new Map();

  for (const row of rows) {
    if (!row.photo) continue;
    const models = bySheet.get(row.sheet) ?? new Map();
    bySheet.set(row.sheet, models);

    const key = `${row.photo.panelCol}|${row.photo.modelRow}`;
    const model = models.get(key) ?? { panelCol: row.photo.panelCol, modelRow: row.photo.modelRow, rows: [] };
    model.rows.push(row);
    models.set(key, model);
  }

  return bySheet;
}

function matchPhotos(rows, imagesBySheet = {}) {
  const bySheet = groupModels(rows);

  const photos = new Map();
  const taken = new Set();
  let imagesTotal = 0;
  let imagesUnassigned = 0;

  for (const [sheetName, images] of Object.entries(imagesBySheet)) {
    imagesTotal += images.length;

    const models = [...(bySheet.get(sheetName)?.values() ?? [])].sort((a, b) => a.modelRow - b.modelRow);
    if (!models.length) {
      imagesUnassigned += images.length;
      continue;
    }

    const panels = [...new Set(models.map((m) => m.panelCol))].sort((a, b) => a - b);

    // Найраніше зображення виграє: спершу за рядком, потім за колонкою.
    // Другу картинку моделі (зразок скла, схема) лишаємо осторонь.
    const ordered = [...images].sort((a, b) => a.row - b.row || a.col - b.col);

    for (const image of ordered) {
      const panelCol = panels.filter((start) => start <= image.col).pop();
      if (panelCol === undefined) { imagesUnassigned++; continue; }

      const candidates = models.filter(
        (m) => m.panelCol === panelCol && m.modelRow <= image.row + TOLERANCE_ABOVE,
      );
      const model = candidates[candidates.length - 1];
      if (!model) { imagesUnassigned++; continue; }

      const key = `${sheetName}|${model.panelCol}|${model.modelRow}`;
      if (taken.has(key)) { imagesUnassigned++; continue; }
      taken.add(key);

      for (const row of model.rows) photos.set(row.sku, { buffer: image.buffer, file: image.file });
    }
  }

  const models = [...bySheet.values()].reduce((total, sheet) => total + sheet.size, 0);

  return {
    photos,
    coverage: { models, withPhoto: taken.size, imagesTotal, imagesUnassigned },
  };
}

module.exports = { matchPhotos };
```

- [ ] **Step 4: Запустити тест і переконатися, що він проходить**

```bash
cd C:/profmax-project/profmax-server && npm test
```

Очікується: усі тести пройдено.

- [ ] **Step 5: Виставити matchPhotos з адаптера**

У `profmax-server/importers/terminus/index.js` додати до імпортів:

```js
const { matchPhotos } = require('./photos');
```

і замінити останній рядок на:

```js
module.exports = { parse, matchPhotos, SHEETS };
```

- [ ] **Step 6: Коміт**

```bash
cd C:/profmax-project && git add profmax-server/importers/terminus/photos.js profmax-server/importers/terminus/photos.test.js profmax-server/importers/terminus/index.js && git commit -m "feat(import): give every product of a model the model's photo"
```

---

### Task 7: Імпорт враховує націнку рядка, фото адаптера й пропуски

**Files:**
- Modify: `profmax-server/routes/priceImport.js:68-74` (вибір матчера), `:133-153` (запис `markup_percent`), `:222-233` (відповідь)

**Interfaces:**
- Consumes: `adapter.matchPhotos`, `row.markupPercent`, `parsed.skipped`
- Produces: відповідь `POST /api/manager/import/:supplierId` додатково містить `skipped: Array<{sheet, reason, count}>` і `photoCoverage: { models, withPhoto, imagesTotal, imagesUnassigned } | null`

- [ ] **Step 1: Вибрати матчер фото**

У `profmax-server/routes/priceImport.js` замінити блок витягу зображень (рядки 68–74) на:

```js
    // Зображення дістаємо ДО транзакції: розбір zip бази не чіпає, а
    // впасти він може на будь-якому нестандартному файлі. Невдача тут не
    // має зривати завантаження цін — товар без фото кращий за жоден.
    let photos = new Map();
    let photoCoverage = null;
    try {
      const images = extractImages(req.file.buffer);
      if (adapter.matchPhotos) {
        // Адаптер знає будову свого аркуша — де межа між панелями і які
        // товари належать одній моделі. Спільний матчер цього не знає.
        const matched = adapter.matchPhotos(parsed.rows, images);
        photos = matched.photos;
        photoCoverage = matched.coverage;
      } else {
        photos = matchPhotos(parsed.rows, images, parsed.captions ?? {});
      }
    } catch (err) {
      console.warn('Зображення не вдалося прочитати:', err.message);
    }
```

- [ ] **Step 2: Записувати націнку товару**

У тому ж файлі, у гілці `if (existing.length)`, замінити запит `UPDATE product` на:

```js
          await client.query(
            `UPDATE product
             SET name = $1, category_id = $2, price_unit = $3,
                 max_width_mm = COALESCE($4, max_width_mm),
                 max_height_mm = COALESCE($5, max_height_mm),
                 max_area_m2 = COALESCE($6, max_area_m2),
                 image_url = COALESCE($8, image_url),
                 markup_percent = $9,
                 is_active = TRUE, updated_at = NOW()
             WHERE id = $7`,
            [row.name, catId, row.priceUnit, row.maxWidthMm, row.maxHeightMm, row.maxAreaM2, productId, photoUrl,
             row.markupPercent ?? null],
          );
```

а в гілці `else` — запит `INSERT INTO product` на:

```js
          const { rows: pr } = await client.query(
            `INSERT INTO product (category_id, name, price_unit, max_width_mm, max_height_mm, max_area_m2, image_url, markup_percent, is_active)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE) RETURNING id`,
            [catId, row.name, row.priceUnit, row.maxWidthMm, row.maxHeightMm, row.maxAreaM2, photoUrl,
             row.markupPercent ?? null],
          );
```

Над обома додати коментар:

```js
        // markup_percent пишемо ЯВНО, а не через COALESCE: імпорт —
        // джерело правди для цінників постачальника. Якщо в новому файлі
        // з'явилася дилерська ціна там, де раніше була лише роздрібна,
        // нульова націнка мусить зникнути, інакше товар назавжди
        // лишиться продаватись по собівартості.
```

- [ ] **Step 3: Показати пропуски й охоплення фото у відповіді**

Замінити виклик `res.json({...})` (рядки 222–233) на:

```js
    res.json({
      supplier: sup[0].name,
      mode,
      total: parsed.rows.length,
      created,
      updated,
      hidden,
      failed: failures.length,
      perSheet: parsed.perSheet,
      skippedSheets: parsed.skippedSheets,
      skipped: parsed.skipped ?? [],
      photoCoverage,
      errors: failures.slice(0, 10),
    });
```

- [ ] **Step 4: Перевірити наскрізно на справжньому файлі**

Запустити сервер в окремому вікні:

```bash
cd C:/profmax-project/profmax-server && npm run dev
```

У панелі менеджера завантажити прайс Terminus у режимі «Замінити».

Очікується у відповіді: `created` близько 1758, `photoCoverage.withPhoto` більше нуля, у `skipped` є запис про `NF` із `count: 46`.

- [ ] **Step 5: Звірити три ціни з файлом**

```bash
cd C:/profmax-project/profmax-server && node -e "
require('dotenv').config();
const pool=require('./db');
(async()=>{
  const {rows}=await pool.query(\"SELECT sp.supplier_sku, sp.cost_price, p.markup_percent, p.sale_price FROM supplier_product sp JOIN product p ON p.id=sp.product_id WHERE sp.supplier_id=3 AND sp.supplier_sku LIKE 'terminus/lite/пк-01%' ORDER BY sp.supplier_sku LIMIT 5\");
  console.table(rows); process.exit(0);
})();
"
```

Очікується: `cost_price = 2640` для декорів `Кат.1` моделі ПК-01, `markup_percent` порожній, `sale_price = 3432` (2640 + 30%).

- [ ] **Step 6: Коміт**

```bash
cd C:/profmax-project && git add profmax-server/routes/priceImport.js && git commit -m "feat(import): let an adapter place its own photos and set a row's markup"
```

---

### Task 8: Читач бічних таблиць — SOLID 1, SOLID 2, SOLID WOOD, Modern

Дві таблиці поряд, панелі з колонок 0 і 6. Аркуші схожі, але ключова колонка різна: у SOLID товар відрізняє **кромка**, у Modern — **декор**. Тому колонки задаються в `meta`, а не зашиті в читач.

**Files:**
- Create: `profmax-server/importers/terminus/sideBySide.js`
- Create: `profmax-server/importers/terminus/sideBySide.test.js`
- Modify: `profmax-server/importers/terminus/index.js` (`READERS`, `SHEETS`)

**Interfaces:**
- Consumes: `pickPrice`, `splitDecors`, `findPanelStarts`, `clean`, `isNum`, `shortenSku`
- Produces: `readSideBySide(grid, meta, sheetName, out)`. `meta` додатково має `carry: { col, label } | null`, `variant: { col, label }`, `extra: { col, label } | null`, `dealerCol`, `retailCol`

- [ ] **Step 1: Написати тест, який падає**

Створити `profmax-server/importers/terminus/sideBySide.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert');
const { readSideBySide } = require('./sideBySide');
const { createCollector } = require('./collector');

const SOLID_META = {
  category: 'doors', subcategory: 'interior', title: 'Двері SOLID',
  carry: { col: 1, label: 'Схема відкривання' },
  variant: { col: 2, label: 'Кромка' },
  extra: null, dealerCol: 3, retailCol: 4,
};

const MODERN_META = {
  category: 'doors', subcategory: 'interior', title: 'Двері MODERN',
  carry: null,
  variant: { col: 1, label: 'Декор' },
  extra: { col: 2, label: 'Тип скла' },
  dealerCol: 3, retailCol: 4,
};

function run(grid, meta, sheet) {
  const out = createCollector();
  readSideBySide(grid, meta, sheet, out);
  return out;
}

test('SOLID: схема відкривання протягується, кромка йде по рядку', () => {
  const grid = [
    [null, null, null, null, 46183, null, null, null, null, null, null],
    ['Модель / фото', 'Схема відкр.', 'Кромка', 'Дилер', 'РРЦ', null,
     'Модель / фото', 'Схема відкр.', 'Кромка', 'Дилер', 'РРЦ'],
    ['# 801', 'Зовнішнє\n(outside)', 'ABS', '-----', '-----', null,
     '# 802', 'Зовнішнє\n(outside)', 'ABS', '-----', '-----'],
    [null, null, 'ТАП сірий', 5990, 7989, null, null, null, 'ТАП сірий', 7200, 9599],
    [null, null, 'ТАП чорний', 6320, 8429, null, null, null, 'ТАП чорний', 7550, 10069],
  ];
  const { rows } = run(grid, SOLID_META, 'SOLID 1');

  assert.equal(rows.length, 4);
  const grey = rows.find((r) => r.specs['Модель'] === '# 801' && r.specs['Кромка'] === 'ТАП сірий');
  assert.equal(grey.costOriginal, 5990);
  assert.equal(grey.specs['Схема відкривання'], 'Зовнішнє (outside)');
  assert.equal(grey.photo.panelCol, 0);

  const right = rows.find((r) => r.specs['Модель'] === '# 802' && r.specs['Кромка'] === 'ТАП чорний');
  assert.equal(right.costOriginal, 7550);
  assert.equal(right.photo.panelCol, 6);
});

test('SOLID: рядок «-----» на місці ціни товаром не стає', () => {
  const grid = [
    ['Модель / фото', 'Схема відкр.', 'Кромка', 'Дилер', 'РРЦ'],
    ['# 801', 'Зовнішнє', 'ABS', '-----', '-----'],
    [null, null, 'ТАП сірий', 5990, 7989],
  ];
  const out = run(grid, SOLID_META, 'SOLID 1');
  assert.equal(out.rows.length, 1);
  assert.equal(out.rows[0].specs['Кромка'], 'ТАП сірий');
});

test('Modern: товар відрізняє декор, і кома в ньому дає кілька товарів', () => {
  const grid = [
    ['Фото', 'Декор', 'Тип скла', 'ДИЛЕР, грн', 'РОЗДРІБ, грн', null,
     'Фото', 'Декор', 'Тип скла', 'ДИЛЕР, грн', 'РОЗДРІБ, грн'],
    ['МОДЕРН # CL-01', null, null, null, null, null, 'МОДЕРН #CL-02', null, null, null, null],
    [null, 'Дуб світлий', null, 5170, 6889, null, null, 'Дуб світлий', null, 5780, 7709],
    [null, 'Дуб Пряний, Дуб Меланж', null, 5690, 7589, null, null, null, null, null, null],
  ];
  const { rows } = run(grid, MODERN_META, 'Modern');

  assert.equal(rows.length, 4);
  const spicy = rows.find((r) => r.specs['Декор'] === 'Дуб Пряний');
  assert.equal(spicy.costOriginal, 5690);
  assert.equal(spicy.specs['Модель'], 'МОДЕРН # CL-01');
});

test('дата в шапці ціною не стає', () => {
  const grid = [
    [null, null, null, 46183, null],
    ['Модель / фото', 'Схема відкр.', 'Кромка', 'Дилер', 'РРЦ'],
    ['# 801', 'Зовнішнє', 'ТАП сірий', 5990, 7989],
  ];
  const { rows } = run(grid, SOLID_META, 'SOLID 1');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].costOriginal, 5990);
});
```

- [ ] **Step 2: Запустити тест і переконатися, що він падає**

```bash
cd C:/profmax-project/profmax-server && npm test
```

Очікується: `Cannot find module './sideBySide'`.

- [ ] **Step 3: Написати читач**

Створити `profmax-server/importers/terminus/sideBySide.js`:

```js
// ============================================================
//  importers/terminus/sideBySide.js — SOLID 1/2/WOOD і Modern
//
//  Дві таблиці поряд, панелі починаються з колонок 0 і 6:
//
//    Модель / фото | Схема відкр. | Кромка     | Дилер | РРЦ
//    # 801         | Зовнішнє     | ABS        | ----- | -----
//                  |              | ТАП сірий  | 5990  | 7989
//
//  Аркуші схожі, але ключова колонка різна: у SOLID товар відрізняє
//  КРОМКА, у Modern — ДЕКОР, і колонка кромки там порожня. Тому які
//  колонки що означають, вирішує meta, а не читач. Інакше Modern
//  віддавав би нуль рядків, і це виглядало б як порожній аркуш.
//
//  Рядок заголовка моделі несе ще й дані: у SOLID саме там стоїть перша
//  схема відкривання. Тому він обробляється далі, а не пропускається.
// ============================================================

const { clean, isNum, shortenSku } = require('../shared');
const { pickPrice, splitDecors, findPanelStarts } = require('./cell');

const PANEL_HEADER = /^(модель\s*\/\s*фото|фото)$/i;
const NOT_A_MODEL = /^(модель\s*\/\s*фото|фото)$|прайс|погонаж|особливост|типи скла/i;

/** Заголовок моделі: текст у першій колонці панелі, який не є шапкою. */
function modelAt(row, start) {
  const head = clean(row[start]);
  if (!head || NOT_A_MODEL.test(head)) return null;
  return head;
}

function readSideBySide(grid, meta, sheetName, out) {
  const panels = findPanelStarts(grid, PANEL_HEADER);
  if (!panels.length) return;

  // Усе, що вище шапки, — заголовок прайсу й дата (46183). Читаємо нижче.
  const headerRow = grid.findIndex((row) => row.map(clean).some((c) => PANEL_HEADER.test(c)));

  for (const start of panels) {
    let model = null;
    let modelRow = -1;
    let carried = null;

    for (let r = headerRow; r < grid.length; r++) {
      const row = grid[r];

      const found = modelAt(row, start);
      if (found) {
        model = found;
        modelRow = r;
        carried = null;
        // навмисно без continue: у SOLID цей же рядок несе схему й кромку
      }
      if (!model) continue;

      if (meta.carry) {
        const carryText = clean(row[start + meta.carry.col]);
        if (carryText) carried = carryText;
      }

      const picked = pickPrice(row[start + meta.dealerCol], row[start + meta.retailCol]);
      const variants = splitDecors(row[start + meta.variant.col]);
      if (!variants.length) continue;

      if (!picked) {
        out.skip(sheetName, 'ціна відсутня або варіанта не існує');
        continue;
      }

      const extraText = meta.extra ? clean(row[start + meta.extra.col]) : '';

      for (const variant of variants) {
        const specs = { 'Серія': meta.title, 'Модель': model, [meta.variant.label]: variant };
        if (carried && meta.carry) specs[meta.carry.label] = carried;
        if (extraText && meta.extra) specs[meta.extra.label] = extraText;

        out.rows.push({
          sheet: sheetName,
          sku: shortenSku(`terminus/${sheetName}/${model}/${carried ?? ''}/${variant}`.toLowerCase()),
          name: `${meta.title} ${model}`,
          category: meta.category,
          subcategory: meta.subcategory,
          costOriginal: picked.cost,
          currency: 'UAH',
          priceUnit: 'item',
          markupPercent: picked.markupPercent,
          specs,
          maxWidthMm: null,
          maxHeightMm: null,
          maxAreaM2: null,
          photo: { modelRow, panelCol: start },
          sourceRow: r,
        });
      }
    }
  }
}

module.exports = { readSideBySide };
```

- [ ] **Step 4: Запустити тест і переконатися, що він проходить**

```bash
cd C:/profmax-project/profmax-server && npm test
```

Очікується: усі тести пройдено.

- [ ] **Step 5: Підключити аркуші**

У `profmax-server/importers/terminus/index.js` додати імпорт `const { readSideBySide } = require('./sideBySide');`, дописати `sideBySide: readSideBySide` у `READERS` і додати в `SHEETS`:

```js
  'SOLID 1': {
    category: 'doors', subcategory: 'interior', kinds: ['sideBySide'], title: 'Двері SOLID',
    carry: { col: 1, label: 'Схема відкривання' }, variant: { col: 2, label: 'Кромка' },
    extra: null, dealerCol: 3, retailCol: 4,
  },
  'SOLID 2': {
    category: 'doors', subcategory: 'interior', kinds: ['sideBySide'], title: 'Двері SOLID',
    carry: { col: 1, label: 'Схема відкривання' }, variant: { col: 2, label: 'Кромка' },
    extra: null, dealerCol: 3, retailCol: 4,
  },
  'SOLID WOOD': {
    category: 'doors', subcategory: 'interior', kinds: ['sideBySide'], title: 'Двері SOLID WOOD',
    carry: { col: 1, label: 'Схема відкривання' }, variant: { col: 2, label: 'Кромка' },
    extra: null, dealerCol: 3, retailCol: 4,
  },
  'Modern': {
    category: 'doors', subcategory: 'interior', kinds: ['sideBySide'], title: 'Двері MODERN',
    carry: null, variant: { col: 1, label: 'Декор' }, extra: { col: 2, label: 'Тип скла' },
    dealerCol: 3, retailCol: 4,
  },
```

- [ ] **Step 6: Звірити з файлом**

```bash
cd C:/profmax-project/profmax-server && node -e "
const fs=require('fs');
const {parse}=require('./importers/terminus');
const r=parse(fs.readFileSync('C:/Users/synar/Downloads/Telegram Desktop/Terminus_Price_Дилер._(10.06.2026).xlsx'));
console.log('перСheet:', r.perSheet);
for(const s of r.rows.filter(x=>x.sheet==='SOLID 1'&&x.specs['Модель']==='# 801')) console.log(s.specs, s.costOriginal);
"
```

Очікується: для `# 801` кромка «ТАП сірий» коштує **5990**, «ТАП чорний» — **6320** зовнішнього відкривання і **6500** / **6940** внутрішнього. Звірити очима з аркушем `SOLID 1`, рядки 5–10.

- [ ] **Step 7: Коміт**

```bash
cd C:/profmax-project && git add profmax-server/importers/terminus/sideBySide.js profmax-server/importers/terminus/sideBySide.test.js profmax-server/importers/terminus/index.js && git commit -m "feat(import): read the paired SOLID and Modern tables"
```

---

### Task 9: Читач переліку декорів — Classic, Caro, і погонаж під ними

Один читач на обидва аркуші. Нижче заголовка «ПОГОНАЖНІ ВИРОБИ» будова та сама, змінюється лише підкатегорія — на `frames`.

**Files:**
- Create: `profmax-server/importers/terminus/decorList.js`
- Create: `profmax-server/importers/terminus/decorList.test.js`
- Modify: `profmax-server/importers/terminus/index.js`

**Interfaces:**
- Produces: `readDecorList(grid, meta, sheetName, out)`. `meta` має `modelCol`, `decorCol`, `unitCol`, `dealerCol`, `retailCol`

- [ ] **Step 1: Написати тест, який падає**

Створити `profmax-server/importers/terminus/decorList.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert');
const { readDecorList } = require('./decorList');
const { createCollector } = require('./collector');

const META = {
  category: 'doors', subcategory: 'interior', title: 'Двері CLASSIC',
  modelCol: 0, decorCol: 3, unitCol: 6, dealerCol: 7, retailCol: 8,
};

function gridFixture() {
  return [
    [null, null, null, null, 46183, null, null, null, null],
    ['Серія CLASSIC (натуральний шпон)', null, null, null, null, null, 'Од. вим.', 'ОПТ\nДилер', 'РОЗДРІБ'],
    ['03 ПГ (глухе)', null, null, 'Дуб Світлий', null, null, 'од.', 5230, 6969],
    [null, null, null, 'Дуб Темний', null, null, null, 5320, 7089],
    ['ПОГОНАЖНІ ВИРОБИ', null, null, null, null, null, null, null, null],
    ['Дверний короб Плаский телескоп. (80*36*2100)', null, null, 'Дуб Світлий', null, null, 'од.', 770, 1029],
    [null, null, null, 'Дуб Браун', null, null, null, 840, 1119],
  ];
}

function run(grid) {
  const out = createCollector();
  readDecorList(grid, META, 'Classic', out);
  return out;
}

test('назва моделі протягується вниз, ціна йде по рядку', () => {
  const { rows } = run(gridFixture());
  const dark = rows.find((r) => r.specs['Декор'] === 'Дуб Темний' && r.subcategory === 'interior');
  assert.equal(dark.specs['Модель'], '03 ПГ (глухе)');
  assert.equal(dark.costOriginal, 5320);
});

test('нижче «ПОГОНАЖНІ ВИРОБИ» товари йдуть у розділ коробів', () => {
  const { rows } = run(gridFixture());
  const frame = rows.find((r) => r.specs['Модель'].startsWith('Дверний короб'));
  assert.equal(frame.subcategory, 'frames');
  assert.equal(frame.costOriginal, 770);

  const brown = rows.find((r) => r.specs['Декор'] === 'Дуб Браун');
  assert.equal(brown.subcategory, 'frames');
  assert.equal(brown.costOriginal, 840);
});

test('двері не потрапляють у розділ коробів', () => {
  const { rows } = run(gridFixture());
  const doors = rows.filter((r) => r.subcategory === 'interior');
  assert.equal(doors.length, 2);
});

test('комірка з переліком декорів дає товар на кожен', () => {
  const grid = gridFixture();
  grid[2][3] = 'Дуб Браун; Дуб Даймонд, Ясень Білий';
  const { rows } = run(grid);
  // Фільтруємо за ціною, а не за моделлю: «Дуб Темний» нижче має ту саму
  // модель, але свою ціну, і потрапив би в підрахунок
  const made = rows.filter((r) => r.costOriginal === 5230);
  assert.equal(made.length, 3);
  assert.deepEqual(
    made.map((r) => r.specs['Декор']).sort(),
    ['Дуб Браун', 'Дуб Даймонд', 'Ясень Білий'],
  );
});
```

- [ ] **Step 2: Запустити тест і переконатися, що він падає**

```bash
cd C:/profmax-project/profmax-server && npm test
```

- [ ] **Step 3: Написати читач**

Створити `profmax-server/importers/terminus/decorList.js`:

```js
// ============================================================
//  importers/terminus/decorList.js — Classic і Caro
//
//    03 ПГ (глухе) |  | | Дуб Світлий |  |  | од. | 5230 | 6969
//                  |  | | Дуб Темний  |  |  |     | 5320 | 7089
//
//  Назва моделі стоїть лише в першому рядку й діє на всі декори під
//  нею; ціна, навпаки, своя в кожного декора.
//
//  Нижче заголовка «ПОГОНАЖНІ ВИРОБИ» будова та сама, тому окремий
//  читач був би дослівним повтором. Змінюється лише те, куди товар
//  лягає в каталозі: короб — не двері.
// ============================================================

const { clean, shortenSku } = require('../shared');
const { pickPrice, splitDecors } = require('./cell');

const TRIM_MARKER = /погонаж/i;
const NOT_A_MODEL = /^серія|^зміст|прайс|^дверні полотна$|^варіанти декорів$|^модельний ряд$/i;

function readDecorList(grid, meta, sheetName, out) {
  let model = null;
  let subcategory = meta.subcategory;

  for (let r = 0; r < grid.length; r++) {
    const row = grid[r];
    const label = clean(row[meta.modelCol]);

    if (label && TRIM_MARKER.test(label)) {
      // Далі йде погонаж: короби, лиштва, добори
      subcategory = 'frames';
      model = null;
      continue;
    }

    if (label && !NOT_A_MODEL.test(label)) {
      model = label;
    }
    if (!model) continue;

    const picked = pickPrice(row[meta.dealerCol], row[meta.retailCol]);
    const decors = splitDecors(row[meta.decorCol]);
    if (!decors.length) continue;

    if (!picked) {
      out.skip(sheetName, 'ціна відсутня або ≤ 0');
      continue;
    }

    const unit = clean(row[meta.unitCol]);

    for (const decor of decors) {
      const specs = { 'Серія': meta.title, 'Модель': model, 'Декор': decor };
      if (unit) specs['Одиниця'] = unit;

      out.rows.push({
        sheet: sheetName,
        sku: shortenSku(`terminus/${sheetName}/${model}/${decor}`.toLowerCase()),
        name: `${meta.title} ${model}`,
        category: meta.category,
        subcategory,
        costOriginal: picked.cost,
        currency: 'UAH',
        priceUnit: 'item',
        markupPercent: picked.markupPercent,
        specs,
        maxWidthMm: null,
        maxHeightMm: null,
        maxAreaM2: null,
        photo: { modelRow: r, panelCol: 0 },
        sourceRow: r,
      });
    }
  }
}

module.exports = { readDecorList };
```

- [ ] **Step 4: Запустити тест і переконатися, що він проходить**

```bash
cd C:/profmax-project/profmax-server && npm test
```

- [ ] **Step 5: Підключити аркуші**

У `index.js` додати `const { readDecorList } = require('./decorList');`, `decorList: readDecorList` у `READERS` і в `SHEETS`:

```js
  'Classic': {
    category: 'doors', subcategory: 'interior', kinds: ['decorList'], title: 'Двері CLASSIC',
    modelCol: 0, decorCol: 3, unitCol: 6, dealerCol: 7, retailCol: 8,
  },
  'Caro': {
    category: 'doors', subcategory: 'interior', kinds: ['decorList'], title: 'Двері CARO',
    modelCol: 0, decorCol: 3, unitCol: 6, dealerCol: 7, retailCol: 8,
  },
```

- [ ] **Step 6: Звірити з файлом**

```bash
cd C:/profmax-project/profmax-server && node -e "
const fs=require('fs');
const {parse}=require('./importers/terminus');
const r=parse(fs.readFileSync('C:/Users/synar/Downloads/Telegram Desktop/Terminus_Price_Дилер._(10.06.2026).xlsx'));
for(const x of r.rows.filter(x=>x.sheet==='Caro').slice(0,6)) console.log(x.subcategory, x.specs['Модель'], '|', x.specs['Декор'], '=', x.costOriginal);
console.log('коробів у Caro:', r.rows.filter(x=>x.sheet==='Caro'&&x.subcategory==='frames').length);
"
```

Очікується: `41 ПГ (глухе)` / `Горіх. Америк.` = **13610**, а `Дуб Браун` того ж рядка = **9980**. Звірити з аркушем `Caro`, рядки 7–9.

- [ ] **Step 7: Коміт**

```bash
cd C:/profmax-project && git add profmax-server/importers/terminus/decorList.js profmax-server/importers/terminus/decorList.test.js profmax-server/importers/terminus/index.js && git commit -m "feat(import): read the veneered ranges and the trim below them"
```

---

### Task 10: Читач блоків — INV Silver і INV Black

Товаром стає готовий підсумок блоку, а не окрема частина: полотно без короба не продається.

**Files:**
- Create: `profmax-server/importers/terminus/partsBlock.js`
- Create: `profmax-server/importers/terminus/partsBlock.test.js`
- Modify: `profmax-server/importers/terminus/index.js`

**Interfaces:**
- Produces: `readPartsBlock(grid, meta, sheetName, out)`. `meta` має `labelCol`, `dealerCol`, `retailCol`

- [ ] **Step 1: Написати тест, який падає**

Створити `profmax-server/importers/terminus/partsBlock.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert');
const { readPartsBlock } = require('./partsBlock');
const { createCollector } = require('./collector');

const META = {
  category: 'doors', subcategory: 'hidden', title: 'Двері прихованого монтажу INVISIBLE SILVER',
  labelCol: 2, dealerCol: 7, retailCol: 8,
};

function gridFixture() {
  return [
    [null, null, null, 'ПРАЙС-ЛИСТ', null, null, null, null, null],
    ['ЗОВНІШНЄ ВІДКРИВАННЯ - OUTSIDE (короб та кромка сірого кольору)', null, null, null, null, null, null, null, null],
    [null, null, '2000 мм\n2050 мм\n2100 мм', 'INV (xx) Короб Зовнішній Сірий', null, null, null, 3980, 5309],
    [null, null, null, 'INV (xx) Полотно ЗОВН. ГРУНТ + ТАП сірий', null, null, null, 6340, 8449],
    [null, null, 'ЗАГАЛЬНА ВАРТІСТЬ БЛОКУ (H = 2000 - 2150 мм)', null, null, null, null, 13960, 18607],
    ['ВНУТРІШНЄ ВІДКРИВАННЯ - INSIDE (короб та кромка сірого кольору)', null, null, null, null, null, null, null, null],
    [null, null, 'ЗАГАЛЬНА ВАРТІСТЬ БЛОКУ (H = 2000 - 2150 мм)', null, null, null, null, 13370, 17817],
  ];
}

function run(grid) {
  const out = createCollector();
  readPartsBlock(grid, META, 'INV - Silver', out);
  return out;
}

test('товаром стає підсумок блоку, а не окрема частина', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => r.costOriginal === 13960 || r.costOriginal === 13370));
});

test('схема відкривання розрізняє два однакові підсумки', () => {
  const { rows } = run(gridFixture());
  const outside = rows.find((r) => r.specs['Схема відкривання'].startsWith('ЗОВНІШНЄ'));
  const inside = rows.find((r) => r.specs['Схема відкривання'].startsWith('ВНУТРІШНЄ'));
  assert.equal(outside.costOriginal, 13960);
  assert.equal(inside.costOriginal, 13370);
  assert.notEqual(outside.sku, inside.sku);
});

test('висота блоку зберігається в характеристиках', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows[0].specs['Висота полотна'], 'H = 2000 - 2150 мм');
  assert.equal(rows[0].subcategory, 'hidden');
});
```

- [ ] **Step 2: Запустити тест і переконатися, що він падає**

```bash
cd C:/profmax-project/profmax-server && npm test
```

- [ ] **Step 3: Написати читач**

Створити `profmax-server/importers/terminus/partsBlock.js`:

```js
// ============================================================
//  importers/terminus/partsBlock.js — INV Silver і INV Black
//
//  Аркуш розкладає блок на частини:
//
//    2000 мм | INV (xx) Короб Зовнішній Сірий            | 3980
//            | INV (xx) Полотно ЗОВН. ГРУНТ + ТАП сірий  | 6340
//            | Фурнітура_INV_Зовн._2000-2150             | 3640
//            | ЗАГАЛЬНА ВАРТІСТЬ БЛОКУ (H = 2000-2150)   | 13960
//
//  Товаром стає ПІДСУМОК. Полотно за 6340 без короба не продається, а
//  сума вже порахована в самому файлі — вигадувати нічого не треба.
//
//  Схема відкривання обов'язково входить у ключ: зовнішній і внутрішній
//  блоки мають однакові підписи висот, і без неї другий затирав би
//  перший.
// ============================================================

const { clean, shortenSku } = require('../shared');
const { pickPrice } = require('./cell');

const TOTAL = /^загальна вартість блоку/i;
const SCHEME = /відкривання/i;

function readPartsBlock(grid, meta, sheetName, out) {
  let scheme = null;
  let schemeRow = -1;

  for (let r = 0; r < grid.length; r++) {
    const row = grid[r];

    const first = clean(row.find((cell) => clean(cell)));
    if (first && SCHEME.test(first)) {
      scheme = first;
      schemeRow = r;
      continue;
    }

    const label = clean(row[meta.labelCol]);
    if (!label || !TOTAL.test(label)) continue;

    const picked = pickPrice(row[meta.dealerCol], row[meta.retailCol]);
    if (!picked) {
      out.skip(sheetName, 'підсумок блоку без ціни');
      continue;
    }

    // «ЗАГАЛЬНА ВАРТІСТЬ БЛОКУ (H = 2000 - 2150 мм)» → «H = 2000 - 2150 мм»
    // Спершу clean, і лише потім дужки: після вирізання підпису лишається
    // провідний пробіл, через який «^\(» не спрацьовує.
    const height = clean(label.replace(TOTAL, '')).replace(/^\(|\)$/g, '').trim();

    const specs = { 'Серія': meta.title };
    if (scheme) specs['Схема відкривання'] = scheme;
    if (height) specs['Висота полотна'] = height;

    out.rows.push({
      sheet: sheetName,
      sku: shortenSku(`terminus/${sheetName}/${scheme ?? ''}/${height}`.toLowerCase()),
      name: meta.title,
      category: meta.category,
      subcategory: meta.subcategory,
      costOriginal: picked.cost,
      currency: 'UAH',
      priceUnit: 'item',
      markupPercent: picked.markupPercent,
      specs,
      maxWidthMm: null,
      maxHeightMm: null,
      maxAreaM2: null,
      photo: { modelRow: schemeRow, panelCol: 0 },
      sourceRow: r,
    });
  }
}

module.exports = { readPartsBlock };
```

- [ ] **Step 4: Запустити тест і переконатися, що він проходить**

```bash
cd C:/profmax-project/profmax-server && npm test
```

- [ ] **Step 5: Підключити аркуші**

У `index.js` додати `const { readPartsBlock } = require('./partsBlock');`, `partsBlock: readPartsBlock` у `READERS` і в `SHEETS`:

```js
  'INV - Silver': {
    category: 'doors', subcategory: 'hidden', kinds: ['partsBlock'],
    title: 'Двері прихованого монтажу INVISIBLE SILVER',
    labelCol: 2, dealerCol: 7, retailCol: 8,
  },
  'INV - Black': {
    category: 'doors', subcategory: 'hidden', kinds: ['partsBlock'],
    title: 'Двері прихованого монтажу INVISIBLE BLACK',
    labelCol: 2, dealerCol: 7, retailCol: 8,
  },
```

- [ ] **Step 6: Звірити з файлом**

```bash
cd C:/profmax-project/profmax-server && node -e "
const fs=require('fs');
const {parse}=require('./importers/terminus');
const r=parse(fs.readFileSync('C:/Users/synar/Downloads/Telegram Desktop/Terminus_Price_Дилер._(10.06.2026).xlsx'));
for(const x of r.rows.filter(x=>x.sheet.startsWith('INV'))) console.log(x.sheet, '|', x.specs['Схема відкривання'].slice(0,30), '|', x.specs['Висота полотна'], '=', x.costOriginal);
"
```

Очікується вісім рядків. Для `INV - Silver`, зовнішнє відкривання: **13960**, **15410**, **17019**, **17480**. Звірити з аркушем, рядки 8, 12, 16, 20.

- [ ] **Step 7: Коміт**

```bash
cd C:/profmax-project && git add profmax-server/importers/terminus/partsBlock.js profmax-server/importers/terminus/partsBlock.test.js profmax-server/importers/terminus/index.js && git commit -m "feat(import): sell the hidden-mount door as the block it is priced as"
```

---

### Task 11: Читач транспонованого аркуша — FREZZATO

Єдиний аркуш, де моделі стоять у КОЛОНКАХ, а ціни — в рядках.

**Files:**
- Create: `profmax-server/importers/terminus/transposed.js`
- Create: `profmax-server/importers/terminus/transposed.test.js`
- Modify: `profmax-server/importers/terminus/index.js`

**Interfaces:**
- Produces: `readTransposed(grid, meta, sheetName, out)`. `meta` має `labelCol`, `firstModelCol`, `noteCol`

- [ ] **Step 1: Написати тест, який падає**

Створити `profmax-server/importers/terminus/transposed.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert');
const { readTransposed } = require('./transposed');
const { createCollector } = require('./collector');

const META = {
  category: 'doors', subcategory: 'interior', title: 'Двері FREZZATO',
  labelCol: 1, firstModelCol: 2, noteCol: 7,
};

function gridFixture() {
  return [
    [null, null, null, 'ПРАЙС-ЛИСТ (10.06.2026)', null, null, null, null],
    ['Назва моделі', null, '704.1.', '704.2.', '704.3.', null, null, null],
    ['Зображення', null, null, null, null, null, null, null],
    ['ЦІНА, грн', null, null, null, null, null, null, 'Щитове полотно з пласкою поверхнею'],
    [null, 'Дилер', 5360, 5460, 5560, null, null, null],
    [null, 'Роздріб', 7149, 7280, 7415, null, null, null],
    ['Назва моделі', null, '24.1.', '24.2.', null, null, null, null],
    ['ЦІНА, грн', null, null, null, null, null, null, 'Щитове полотно з фрезеруванням'],
    [null, 'Дилер', 6060, 6060, null, null, null, null],
    [null, 'Роздріб', 8079, 8079, null, null, null, null],
  ];
}

function run(grid) {
  const out = createCollector();
  readTransposed(grid, META, 'FREZZATO - BRANDU', out);
  return out;
}

test('кожна колонка моделі стає товаром зі своєю ціною', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.length, 5);
  assert.equal(rows.find((r) => r.specs['Модель'] === '704.2.').costOriginal, 5460);
  assert.equal(rows.find((r) => r.specs['Модель'] === '24.1.').costOriginal, 6060);
});

test('опис блоку потрапляє в характеристики', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.find((r) => r.specs['Модель'] === '704.1.').specs['Опис'], 'Щитове полотно з пласкою поверхнею');
});

test('повторена назва моделі — це кольори того самого полотна, а не три товари', () => {
  const grid = gridFixture();
  grid[1] = ['Назва моделі', null, '704.', '704.', '704.', null, null, null];
  const out = createCollector();
  readTransposed(grid, { ...META, colours: 'Біла емаль, Crema емаль, Сіра емаль' }, 'FREZZATO - BRANDU', out);

  const seven = out.rows.filter((r) => r.specs['Модель'] === '704.');
  assert.equal(seven.length, 3, 'читач віддає три рядки — злиття робить index.js за однаковим ключем');
  assert.equal(new Set(seven.map((r) => r.sku)).size, 1, 'ключ у них однаковий');
  assert.equal(seven[0].specs['Доступні кольори'], 'Біла емаль, Crema емаль, Сіра емаль');
});

test('фото шукається в колонці своєї моделі', () => {
  const { rows } = run(gridFixture());
  const model = rows.find((r) => r.specs['Модель'] === '704.3.');
  assert.equal(model.photo.panelCol, 4);
  assert.equal(model.photo.modelRow, 1);
});

test('без рядка «Дилер» береться «Роздріб» із нульовою націнкою', () => {
  const grid = gridFixture();
  grid[4][2] = null;
  const { rows } = run(grid);
  const first = rows.find((r) => r.specs['Модель'] === '704.1.');
  assert.equal(first.costOriginal, 7149);
  assert.equal(first.markupPercent, 0);
});
```

- [ ] **Step 2: Запустити тест і переконатися, що він падає**

```bash
cd C:/profmax-project/profmax-server && npm test
```

- [ ] **Step 3: Написати читач**

Створити `profmax-server/importers/terminus/transposed.js`:

```js
// ============================================================
//  importers/terminus/transposed.js — FREZZATO та CARDIUM PORTA
//
//  Єдиний аркуш, де таблиця повернута набік: моделі стоять у КОЛОНКАХ,
//  а ціни — в рядках під ними.
//
//    Назва моделі |        | 704.1. | 704.2. | 704.3.
//    ЦІНА, грн    |        |        |        |         | Щитове полотно…
//                 | Дилер  |  5360  |  5460  |  5560
//                 | Роздріб|  7149  |  7280  |  7415
//
//  Тому колонка моделі — це водночас і колонка її фото: якорі зображень
//  у цьому аркуші стоять саме там.
//
//  КОЛЬОРИ. Усі моделі йдуть у трьох стандартних емалях за однією ціною.
//  Блок «704.» єдиний, де показані всі три — тому назва моделі там
//  повторюється в трьох колонках. Це не три товари: полотно те саме.
//  Самих назв кольорів у клітинках НЕМАЄ — вони намальовані фігурами
//  поверх аркуша, і смуга з ними навіть не вирівняна по колонках
//  моделей. Тому кольори йдуть у характеристики переліком, як «Доступні
//  кольори» в підвіконнях VALKO, а однакові назви моделей зливаються в
//  один товар природно, через однаковий ключ.
// ============================================================

const { clean, shortenSku } = require('../shared');
const { pickPrice } = require('./cell');

const MODEL_HEADER = /^назва моделі$/i;
const DEALER = /^дилер$/i;
const RETAIL = /^роздріб$/i;
const NOTE = /^ціна/i;

function readTransposed(grid, meta, sheetName, out) {
  for (let r = 0; r < grid.length; r++) {
    if (!MODEL_HEADER.test(clean(grid[r][0]))) continue;

    const headerRow = r;
    const models = [];
    for (let c = meta.firstModelCol; c < grid[headerRow].length; c++) {
      const name = clean(grid[headerRow][c]);
      if (name) models.push({ col: c, name });
    }
    if (!models.length) continue;

    // Нижче заголовка шукаємо рядки «Дилер» і «Роздріб» та опис блоку —
    // до наступного заголовка моделей
    let dealerRow = -1;
    let retailRow = -1;
    let note = '';

    for (let k = headerRow + 1; k < grid.length; k++) {
      if (MODEL_HEADER.test(clean(grid[k][0]))) break;
      const label = clean(grid[k][meta.labelCol]);
      if (DEALER.test(label)) dealerRow = k;
      if (RETAIL.test(label)) retailRow = k;
      if (NOTE.test(clean(grid[k][0])) && clean(grid[k][meta.noteCol])) note = clean(grid[k][meta.noteCol]);
    }
    if (dealerRow === -1 && retailRow === -1) continue;

    for (const model of models) {
      const picked = pickPrice(
        dealerRow === -1 ? null : grid[dealerRow][model.col],
        retailRow === -1 ? null : grid[retailRow][model.col],
      );
      if (!picked) {
        out.skip(sheetName, 'ціна відсутня або ≤ 0');
        continue;
      }

      const specs = { 'Серія': meta.title, 'Модель': model.name };
      if (note) specs['Опис'] = note;
      if (meta.colours) specs['Доступні кольори'] = meta.colours;

      out.rows.push({
        sheet: sheetName,
        sku: shortenSku(`terminus/${sheetName}/${model.name}`.toLowerCase()),
        name: `${meta.title} ${model.name}`,
        category: meta.category,
        subcategory: meta.subcategory,
        costOriginal: picked.cost,
        currency: 'UAH',
        priceUnit: 'item',
        markupPercent: picked.markupPercent,
        specs,
        maxWidthMm: null,
        maxHeightMm: null,
        maxAreaM2: null,
        photo: { modelRow: headerRow, panelCol: model.col },
        sourceRow: dealerRow === -1 ? retailRow : dealerRow,
      });
    }
  }
}

module.exports = { readTransposed };
```

- [ ] **Step 4: Запустити тест і переконатися, що він проходить**

```bash
cd C:/profmax-project/profmax-server && npm test
```

- [ ] **Step 5: Підключити аркуш**

У `index.js` додати `const { readTransposed } = require('./transposed');`, `transposed: readTransposed` у `READERS` і в `SHEETS`:

```js
  'FREZZATO - BRANDU': {
    category: 'doors', subcategory: 'interior', kinds: ['transposed'],
    title: 'Двері FREZZATO', labelCol: 1, firstModelCol: 2, noteCol: 7,
    // Назв кольорів у клітинках немає — вони намальовані поверх аркуша
    colours: 'Біла емаль, Crema емаль, Сіра емаль',
  },
```

- [ ] **Step 6: Звірити з файлом**

```bash
cd C:/profmax-project/profmax-server && node -e "
const fs=require('fs');
const {parse}=require('./importers/terminus');
const r=parse(fs.readFileSync('C:/Users/synar/Downloads/Telegram Desktop/Terminus_Price_Дилер._(10.06.2026).xlsx'));
for(const x of r.rows.filter(x=>x.sheet==='FREZZATO - BRANDU').slice(0,8)) console.log(x.specs['Модель'], '=', x.costOriginal);
"
```

Очікується: одна модель `704.` за **5360** (а не три) і `24.1.`–`24.5.` за **6060**. Звірити з аркушем, рядки 7 і 12. У `704.` перевірити, що в характеристиках стоять «Доступні кольори».

- [ ] **Step 7: Коміт**

```bash
cd C:/profmax-project && git add profmax-server/importers/terminus/transposed.js profmax-server/importers/terminus/transposed.test.js profmax-server/importers/terminus/index.js && git commit -m "feat(import): read the painted range laid out sideways"
```

---

### Task 12: Читач нумерованого переліку — ФУРНІТУРА

Тут лежить головна пастка аркуша: після товарів іде таблиця рекомендацій, де в ціновій колонці стоять кількості завіс.

**Files:**
- Create: `profmax-server/importers/terminus/numberedList.js`
- Create: `profmax-server/importers/terminus/numberedList.test.js`
- Modify: `profmax-server/importers/terminus/index.js`

**Interfaces:**
- Produces: `readNumberedList(grid, meta, sheetName, out)`. `meta` має `numCol`, `nameCol`, `modelCol`, `colourCol`, `unitCol`, `dealerCol`, `retailCol`

- [ ] **Step 1: Написати тест, який падає**

Створити `profmax-server/importers/terminus/numberedList.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert');
const { readNumberedList } = require('./numberedList');
const { createCollector } = require('./collector');

const META = {
  category: 'handles', subcategory: 'hinges', title: 'Фурнітура Terminus',
  numCol: 0, nameCol: 1, modelCol: 4, colourCol: 6, unitCol: 7, dealerCol: 9, retailCol: 10,
};

function gridFixture() {
  return [
    [null, null, null, null, 'ПРАЙС-ЛИСТ', null, null, null, null, null, null],
    ['№', 'Найменування', null, null, 'Модель', null, 'Колір', 'Од. вим.', null, 'Опт Дилер, грн', 'РОЗДРІБ, грн'],
    [1, 'Завіса прихована 30 х 110', null, null, 'OTLAV Invisacta IN300', null, 'мат.хром.', 'шт.', null, 1029, 1287],
    [2, 'Алюм. колпачок для завіси IN300', null, null, 'OTLAV Invisacta IN300', null, 'мат.хром.', 'шт.', null, 34, 43],
    [3, 'Механізм замка AGB Mediana Polaris', null, null, 'AGB', null, 'хром', 'шт.', null, 900, 1125],
    [4, 'Ручка COMIT TREND', null, null, 'COMIT', null, 'хром', 'шт.', null, 700, 875],
    [2, 'Врізка механізма замка (полотно)', null, null, null, null, null, 'шт.', null, 250, 250],
    ['РЕКОМЕНДАЦІЇ по кількості завіс', null, null, null, null, null, null, null, null, null, null],
    [null, null, null, 600, null, 700, null, 800, null, 900, null],
    [2300, null, null, 4, null, 4, null, 4, null, 4, null],
  ];
}

function run(grid) {
  const out = createCollector();
  readNumberedList(grid, META, 'ФУРНІТУРА', out);
  return out;
}

test('таблиця рекомендацій не стає товарами по дві гривні', () => {
  const { rows } = run(gridFixture());
  assert.ok(rows.every((r) => r.costOriginal > 100), JSON.stringify(rows.map((r) => r.costOriginal)));
});

test('підрозділ визначається за найменуванням', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.find((r) => r.specs['Найменування'].startsWith('Завіса')).subcategory, 'hinges');
  assert.equal(rows.find((r) => r.specs['Найменування'].startsWith('Механізм замка')).subcategory, 'locks');
  assert.equal(rows.find((r) => r.specs['Найменування'].startsWith('Ручка')).subcategory, 'door');
  assert.equal(rows.find((r) => r.specs['Найменування'].startsWith('Алюм. колпачок')).subcategory, 'hinges');
});

test('послуга врізки товаром не стає', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.some((r) => r.specs['Найменування'].startsWith('Врізка')), false);
});

test('колір входить у ключ — одна завіса буває двох кольорів', () => {
  const grid = gridFixture();
  grid.splice(3, 0, [3, 'Завіса прихована 30 х 110', null, null, 'OTLAV Invisacta IN300', null, 'ЧОРНИЙ', 'шт.', null, 1100, 1375]);
  const { rows } = run(grid);
  const hinges = rows.filter((r) => r.specs['Найменування'] === 'Завіса прихована 30 х 110');
  assert.equal(hinges.length, 2);
  assert.notEqual(hinges[0].sku, hinges[1].sku);
});

test('товари лягають у категорію ручок і фурнітури', () => {
  const { rows } = run(gridFixture());
  assert.ok(rows.every((r) => r.category === 'handles'));
});
```

- [ ] **Step 2: Запустити тест і переконатися, що він падає**

```bash
cd C:/profmax-project/profmax-server && npm test
```

- [ ] **Step 3: Написати читач**

Створити `profmax-server/importers/terminus/numberedList.js`:

```js
// ============================================================
//  importers/terminus/numberedList.js — аркуш ФУРНІТУРА
//
//    № | Найменування              | Модель      | Колір | Од. | Дилер
//    1 | Завіса прихована 30 х 110 | OTLAV IN300 | хром  | шт. | 1029
//
//  Пастка аркуша стоїть НИЖЧЕ товарів: там надрукована таблиця
//  «РЕКОМЕНДАЦІЇ по кількості завіс», де в ціновій колонці стоять 2, 3
//  і 4 — це кількість завіс, а ліворуч 1800…2300 — висота полотна.
//  Читач, який бере будь-яке число з цінової колонки, зробить товари
//  вартістю дві гривні. Тому потрібні заповнені № та найменування, і
//  читання зупиняється на заголовку рекомендацій.
// ============================================================

const { clean, isNum, shortenSku } = require('../shared');
const { pickPrice } = require('./cell');

const STOP = /рекомендац/i;

/** Перше правило, що збіглося, виграє. */
const SUBCATEGORY_RULES = [
  { when: /врізк|послуг/i, subcategory: null },   // робота, а не товар
  { when: /завіс|колпачок|ковпачок/i, subcategory: 'hinges' },
  { when: /замк|замок|планка/i, subcategory: 'locks' },
  { when: /ручк/i, subcategory: 'door' },
];

function pickSubcategory(name, fallback) {
  const rule = SUBCATEGORY_RULES.find((r) => r.when.test(name));
  if (!rule) return fallback;
  return rule.subcategory;
}

function readNumberedList(grid, meta, sheetName, out) {
  for (let r = 0; r < grid.length; r++) {
    const row = grid[r];

    const first = clean(row.find((cell) => clean(cell)));
    if (first && STOP.test(first)) return;

    // № і найменування мають бути на місці: саме це відрізняє товар від
    // рядка таблиці рекомендацій
    if (!isNum(row[meta.numCol])) continue;
    const name = clean(row[meta.nameCol]);
    if (!name) continue;

    const subcategory = pickSubcategory(name, meta.subcategory);
    if (!subcategory) {
      out.skip(sheetName, 'послуга, а не товар');
      continue;
    }

    const picked = pickPrice(row[meta.dealerCol], row[meta.retailCol]);
    if (!picked) {
      out.skip(sheetName, 'ціна відсутня або ≤ 0');
      continue;
    }

    const model = clean(row[meta.modelCol]);
    const colour = clean(row[meta.colourCol]);
    const unit = clean(row[meta.unitCol]);

    const specs = { 'Найменування': name };
    if (model) specs['Модель'] = model;
    if (colour) specs['Колір'] = colour;
    if (unit) specs['Одиниця'] = unit;

    out.rows.push({
      sheet: sheetName,
      sku: shortenSku(`terminus/${sheetName}/${name}/${model}/${colour}`.toLowerCase()),
      name,
      category: meta.category,
      subcategory,
      costOriginal: picked.cost,
      currency: 'UAH',
      priceUnit: 'item',
      markupPercent: picked.markupPercent,
      specs,
      maxWidthMm: null,
      maxHeightMm: null,
      maxAreaM2: null,
      photo: { modelRow: r, panelCol: 0 },
      sourceRow: r,
    });
  }
}

module.exports = { readNumberedList };
```

- [ ] **Step 4: Запустити тест і переконатися, що він проходить**

```bash
cd C:/profmax-project/profmax-server && npm test
```

- [ ] **Step 5: Підключити аркуш**

У `index.js` додати `const { readNumberedList } = require('./numberedList');`, `numberedList: readNumberedList` у `READERS` і в `SHEETS`:

```js
  'ФУРНІТУРА': {
    category: 'handles', subcategory: 'hinges', kinds: ['numberedList'], title: 'Фурнітура Terminus',
    numCol: 0, nameCol: 1, modelCol: 4, colourCol: 6, unitCol: 7, dealerCol: 9, retailCol: 10,
  },
```

- [ ] **Step 6: Звірити з файлом**

```bash
cd C:/profmax-project/profmax-server && node -e "
const fs=require('fs');
const {parse}=require('./importers/terminus');
const r=parse(fs.readFileSync('C:/Users/synar/Downloads/Telegram Desktop/Terminus_Price_Дилер._(10.06.2026).xlsx'));
const f=r.rows.filter(x=>x.sheet==='ФУРНІТУРА');
console.log('позицій:', f.length, '| найдешевша:', Math.min(...f.map(x=>x.costOriginal)));
console.table(f.slice(0,6).map(x=>({назва:x.specs['Найменування'].slice(0,34), колір:x.specs['Колір'], ціна:x.costOriginal, розділ:x.subcategory})));
"
```

Очікується: перша завіса **1029**, ковпачок **34**, і **найдешевша позиція не дорівнює 2, 3 або 4** — інакше в перелік потрапила таблиця рекомендацій.

- [ ] **Step 7: Коміт**

```bash
cd C:/profmax-project && git add profmax-server/importers/terminus/numberedList.js profmax-server/importers/terminus/numberedList.test.js profmax-server/importers/terminus/index.js && git commit -m "feat(import): read the fittings list without mistaking hinge counts for prices"
```

---

### Task 13: Читач погонажу під аркушами SOLID

У `Classic` і `Caro` погонаж уже читається (Task 9). Лишились блоки під `SOLID 1/2/WOOD`, де будова інша: назва й ціна в одному рядку, дві колонки поряд.

**Files:**
- Create: `profmax-server/importers/terminus/trim.js`
- Create: `profmax-server/importers/terminus/trim.test.js`
- Modify: `profmax-server/importers/terminus/index.js` (додати `'trim'` у `kinds` аркушів SOLID)

**Interfaces:**
- Produces: `readTrim(grid, meta, sheetName, out)`. `meta` має `trimPanels`, `trimNameCol`, `trimDealerCol`, `trimRetailCol`

- [ ] **Step 1: Написати тест, який падає**

Створити `profmax-server/importers/terminus/trim.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert');
const { readTrim } = require('./trim');
const { createCollector } = require('./collector');

const META = {
  category: 'doors', title: 'Погонаж SOLID',
  trimPanels: [0, 6], trimNameCol: 0, trimDealerCol: 3, trimRetailCol: 4,
};

function gridFixture() {
  return [
    ['Модель / фото', 'Схема відкр.', 'Кромка', 'Дилер', 'РРЦ', null, 'Модель / фото', 'Схема відкр.', 'Кромка', 'Дилер', 'РРЦ'],
    ['# 801', 'Зовнішнє', 'ТАП сірий', 5990, 7989, null, '# 802', 'Зовнішнє', 'ТАП сірий', 7200, 9599],
    ['ПОГОНАЖНІ ВИРОБИ СЕРІЇ "SOLID" - покриття категорії №1', null, null, null, null, null, null, null, null, null, null],
    ['Найменування погонажних виробів', null, null, 'Дилер', 'РРЦ', null, 'Найменування погонажних виробів', null, null, 'Дилер', 'РРЦ'],
    ['КОМПЛАНАРНИЙ ПОГОНАЖ', null, null, null, null, null, 'INSIDE ПОГОНАЖ', null, null, null, null],
    ['Коробка пласка (URBAN 44мм) (1 стойова)', null, null, 860, 1149, null, 'Дверний короб INSIDE 44 (80*30*2100)', null, null, 950, 1269],
    ['Лиштва Urban зовнішня', null, null, 320, 429, null, 'Лиштва пласка INSIDE (91*10*2150)', null, null, 350, 469],
    [null, null, null, null, null, null, 'ОСОБЛИВОСТІ серії "SOLID"', null, null, null, null],
    [null, null, null, null, null, null, 1, 'Товщина всіх полотен складає 45 мм', null, null, null],
  ];
}

function run(grid) {
  const out = createCollector();
  readTrim(grid, META, 'SOLID 1', out);
  return out;
}

test('читається тільки те, що нижче заголовка погонажу', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.some((r) => r.costOriginal === 5990), false, 'двері не мають потрапити в погонаж');
  assert.equal(rows.length, 4);
});

test('обидві колонки погонажу прочитані', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.find((r) => r.name.startsWith('Коробка пласка')).costOriginal, 860);
  assert.equal(rows.find((r) => r.name.startsWith('Дверний короб INSIDE')).costOriginal, 950);
});

test('усе лягає в розділ коробів і лиштви', () => {
  const { rows } = run(gridFixture());
  assert.ok(rows.every((r) => r.subcategory === 'frames' && r.category === 'doors'));
});

test('підзаголовок групи стає характеристикою, а не товаром', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.some((r) => r.name === 'КОМПЛАНАРНИЙ ПОГОНАЖ'), false);
  assert.equal(rows.find((r) => r.name.startsWith('Коробка пласка')).specs['Група'], 'КОМПЛАНАРНИЙ ПОГОНАЖ');
});

test('нумерований перелік особливостей товарами не стає', () => {
  const { rows } = run(gridFixture());
  assert.equal(rows.some((r) => r.name.includes('Товщина всіх полотен')), false);
});
```

- [ ] **Step 2: Запустити тест і переконатися, що він падає**

```bash
cd C:/profmax-project/profmax-server && npm test
```

- [ ] **Step 3: Написати читач**

Створити `profmax-server/importers/terminus/trim.js`:

```js
// ============================================================
//  importers/terminus/trim.js — погонаж під аркушами SOLID
//
//    ПОГОНАЖНІ ВИРОБИ СЕРІЇ "SOLID"
//    Найменування погонажних виробів |  |  | Дилер | РРЦ
//    КОМПЛАНАРНИЙ ПОГОНАЖ
//    Коробка пласка (URBAN 44мм)     |  |  |  860  | 1149
//
//  На відміну від дверей вище, тут назва й ціна стоять в ОДНОМУ рядку.
//  Читається лише те, що нижче заголовка погонажу: вище — полотна, які
//  вже прочитав sideBySide, і повторне читання зробило б із них короби.
//
//  У правій колонці нижче йде ще й нумерований перелік особливостей
//  серії. Ціни в нього не заходять, тому рядки без ціни відсіюються
//  самі, а текстові підзаголовки стають назвою групи.
// ============================================================

const { clean, shortenSku } = require('../shared');
const { pickPrice } = require('./cell');

const TRIM_START = /погонажні вироби/i;
const HEADER = /^найменування|^дилер$|^ррц$/i;
const GROUP = /погонаж$|^типи скла|^особливост/i;

function readTrim(grid, meta, sheetName, out) {
  const start = grid.findIndex((row) => row.some((cell) => TRIM_START.test(clean(cell))));
  if (start === -1) return;

  for (const panel of meta.trimPanels) {
    let group = null;

    for (let r = start + 1; r < grid.length; r++) {
      const row = grid[r];
      const name = clean(row[panel + meta.trimNameCol]);
      if (!name || HEADER.test(name)) continue;

      const picked = pickPrice(row[panel + meta.trimDealerCol], row[panel + meta.trimRetailCol]);

      // Текст без ціни — це підзаголовок групи або примітка
      if (!picked) {
        if (GROUP.test(name)) group = name;
        continue;
      }

      const specs = { 'Серія': meta.title, 'Найменування': name };
      if (group) specs['Група'] = group;

      out.rows.push({
        sheet: sheetName,
        sku: shortenSku(`terminus/${sheetName}/погонаж/${name}`.toLowerCase()),
        name,
        category: meta.category,
        subcategory: 'frames',
        costOriginal: picked.cost,
        currency: 'UAH',
        priceUnit: 'item',
        markupPercent: picked.markupPercent,
        specs,
        maxWidthMm: null,
        maxHeightMm: null,
        maxAreaM2: null,
        photo: null,
        sourceRow: r,
      });
    }
  }
}

module.exports = { readTrim };
```

- [ ] **Step 4: Запустити тест і переконатися, що він проходить**

```bash
cd C:/profmax-project/profmax-server && npm test
```

- [ ] **Step 5: Підключити до аркушів SOLID**

У `index.js` додати `const { readTrim } = require('./trim');`, `trim: readTrim` у `READERS`, а в трьох аркушах SOLID замінити `kinds: ['sideBySide']` на `kinds: ['sideBySide', 'trim']` і дописати їм поля:

```js
    trimPanels: [0, 6], trimNameCol: 0, trimDealerCol: 3, trimRetailCol: 4,
```

- [ ] **Step 6: Перевірити, що двері не стали коробами**

```bash
cd C:/profmax-project/profmax-server && node -e "
const fs=require('fs');
const {parse}=require('./importers/terminus');
const r=parse(fs.readFileSync('C:/Users/synar/Downloads/Telegram Desktop/Terminus_Price_Дилер._(10.06.2026).xlsx'));
const frames=r.rows.filter(x=>x.subcategory==='frames');
console.log('погонажу всього:', frames.length);
console.table(frames.slice(0,8).map(x=>({аркуш:x.sheet, назва:x.name.slice(0,42), ціна:x.costOriginal})));
console.log('чи є серед погонажу двері (# у назві):', frames.some(x=>/^#\s*\d/.test(x.name)));
"
```

Очікується: `Коробка пласка (URBAN 44мм) (1 стойова)` = **860**, `Лиштва Urban зовнішня` = **320**, і **жодного рядка з назвою на кшталт `# 801`**.

- [ ] **Step 7: Коміт**

```bash
cd C:/profmax-project && git add profmax-server/importers/terminus/trim.js profmax-server/importers/terminus/trim.test.js profmax-server/importers/terminus/index.js && git commit -m "feat(import): read the SOLID trim without turning door leaves into frames"
```

---

### Task 14: Розділ «Короби та лиштва» в каталозі

Без цього товари з `subcategory = 'frames'` є в базі, але в каталозі їх не видно: `SubcategoryTabs` показує лише слаги з таксономії.

**Files:**
- Modify: `profmax-client/src/components/pages/customer/catalog/catalog.taxonomy.ts:32`
- Modify: `profmax-client/src/components/pages/customer/catalog/Catalog.copy.ts`

**Interfaces:**
- Consumes: `subcategory: 'frames'` з рядків Terminus
- Produces: підрозділ `frames` у категорії `doors`

- [ ] **Step 1: Додати слаг у таксономію**

У `profmax-client/src/components/pages/customer/catalog/catalog.taxonomy.ts` замінити рядок 32 на:

```ts
    subcategories: ['interior', 'entrance', 'balcony', 'sliding', 'hidden', 'frames'],
```

- [ ] **Step 2: Додати український підпис**

У `Catalog.copy.ts` замінити блок на рядках 51–57:

```ts
      doors: {
        interior: 'Міжкімнатні',
        entrance: 'Вхідні',
        balcony: 'Балконні',
        sliding: 'Розсувні',
        hidden: 'Прихованого монтажу',
        frames: 'Короби та лиштва',
      },
```

- [ ] **Step 3: Додати англійський підпис**

У тому ж файлі замінити блок на рядках 124–130:

```ts
      doors: {
        interior: 'Interior',
        entrance: 'Entrance',
        balcony: 'Balcony',
        sliding: 'Sliding',
        hidden: 'Hidden frame',
        frames: 'Frames & casings',
      },
```

- [ ] **Step 4: Перевірити збірку типів**

```bash
cd C:/profmax-project/profmax-client && npx tsc -b --noEmit
```

Очікується: без помилок. Якщо тип підписів — це `Record<CategorySlug, Record<string, string>>` з переліком слагів, TypeScript вкаже, де ще треба дописати `frames`.

- [ ] **Step 5: Подивитися розділ у браузері**

Запустити клієнт і сервер, відкрити каталог, категорію «Двері», перемкнутися на вкладку «Короби та лиштва».

Очікується: вкладка з'явилась і показує короби й лиштву, а не двері.

- [ ] **Step 6: Коміт**

```bash
cd C:/profmax-project && git add profmax-client/src/components/pages/customer/catalog/catalog.taxonomy.ts profmax-client/src/components/pages/customer/catalog/Catalog.copy.ts && git commit -m "feat(catalog): give frames and casings their own section"
```

---

### Task 15: Звіт імпорту показує пропуски й охоплення фото

Зараз менеджер бачить «завантажено 2154» і не має підстав запідозрити, що 46 позицій зникли, а половина фото не пристала.

**Files:**
- Modify: `profmax-client/src/components/pages/manager/ImportModal.tsx:38-46` (тип), `:319-333` (показ)
- Modify: `profmax-client/src/components/pages/manager/Manager.copy.ts` (підписи)

**Interfaces:**
- Consumes: `skipped` і `photoCoverage` з відповіді `POST /api/manager/import/:supplierId` (Task 7)

- [ ] **Step 1: Розширити тип відповіді**

У `ImportModal.tsx` до інтерфейсу `ImportResult` дописати:

```ts
  skipped: Array<{ sheet: string; reason: string; count: number }>;
  photoCoverage: {
    models: number;
    withPhoto: number;
    imagesTotal: number;
    imagesUnassigned: number;
  } | null;
```

- [ ] **Step 2: Додати підписи**

`Manager.copy.ts` описує ключі інтерфейсом, тому правити треба у трьох місцях.

В інтерфейс, після рядка 60 (`importFailed: string;`):

```ts
  importSkipped: string;
  importPhotos: string;
```

В український словник, після рядка 119 (`importFailed: "з помилкою",`):

```ts
    importSkipped: "пропущено",
    importPhotos: "фото",
```

В англійський словник, після рядка 176 (`importFailed: "failed",`):

```ts
    importSkipped: "skipped",
    importPhotos: "photos",
```

- [ ] **Step 3: Показати пропуски й фото у звіті**

У блоці `{result && (…)}` після рядка з `importCreated` додати:

```tsx
                  {result.photoCoverage && (
                    <p className={styles.resultLine}>
                      {copy.importPhotos}: {result.photoCoverage.withPhoto} / {result.photoCoverage.models}
                    </p>
                  )}
                  {result.skipped.length > 0 && (
                    <ul className={styles.resultLine}>
                      {result.skipped.map((item) => (
                        <li key={`${item.sheet}-${item.reason}`}>
                          {copy.importSkipped}: {item.sheet} — {item.reason} ({item.count})
                        </li>
                      ))}
                    </ul>
                  )}
```

- [ ] **Step 4: Перевірити збірку типів**

```bash
cd C:/profmax-project/profmax-client && npx tsc -b --noEmit
```

Очікується: без помилок.

- [ ] **Step 5: Перевірити у браузері**

Завантажити прайс Terminus через панель менеджера.

Очікується у звіті: рядок «Фото: N / M» з ненульовим N і рядок про пропуски з `NF` та числом 46.

- [ ] **Step 6: Коміт**

```bash
cd C:/profmax-project && git add profmax-client/src/components/pages/manager/ImportModal.tsx profmax-client/src/components/pages/manager/Manager.copy.ts && git commit -m "feat(manager): show what the import left out and how many photos stuck"
```

---

### Task 16: Наскрізна звірка на справжньому файлі

Остання й найважливіша задача. Усі попередні перевіряли, що код робить те, що написано; ця перевіряє, що написане відповідає файлу. Усі чотири пастки VALKO давали чистий розбір із неправильними числами.

**Files:**
- Create: `profmax-server/scripts/check-terminus.js`

**Interfaces:**
- Consumes: `parse` і `matchPhotos` з `importers/terminus`, `extractImages` з `importers/sheetImages`
- Produces: звіт у консоль; коду не змінює

- [ ] **Step 1: Написати скрипт звірки**

Створити `profmax-server/scripts/check-terminus.js`:

```js
// ============================================================
//  scripts/check-terminus.js — звірка розбору зі справжнім файлом
//
//  Тести перевіряють, що код робить те, що в ньому написано. Цей скрипт
//  перевіряє інше: що написане відповідає прайсу. Саме тут знаходяться
//  помилки, від яких розбір проходить чисто, а числа виходять не ті.
//
//  Запуск:
//    node scripts/check-terminus.js "шлях до .xlsx"
// ============================================================

const fs = require('fs');
const { parse, matchPhotos, SHEETS } = require('../importers/terminus');
const { extractImages } = require('../importers/sheetImages');

const file = process.argv[2]
  ?? 'C:/Users/synar/Downloads/Telegram Desktop/Terminus_Price_Дилер._(10.06.2026).xlsx';

const buffer = fs.readFileSync(file);
const parsed = parse(buffer);
const { photos, coverage } = matchPhotos(parsed.rows, extractImages(buffer));

console.log(`\nФайл: ${file}  (${(buffer.length / 1048576).toFixed(1)} МБ)`);
console.log(`Товарів: ${parsed.rows.length}\n`);

console.log('── Позицій з аркуша ─────────────────────');
for (const name of Object.keys(SHEETS)) {
  console.log(String(parsed.perSheet[name] ?? 0).padStart(6), name);
}

console.log('\n── Не прочитано ─────────────────────────');
console.log('аркуші:', parsed.skippedSheets.join(', ') || '—');
for (const item of parsed.skipped) {
  console.log(String(item.count).padStart(6), `${item.sheet}: ${item.reason}`);
}

console.log('\n── Розділи каталогу ─────────────────────');
const bySection = new Map();
for (const row of parsed.rows) {
  const key = `${row.category}/${row.subcategory}`;
  bySection.set(key, (bySection.get(key) ?? 0) + 1);
}
for (const [key, count] of [...bySection].sort()) console.log(String(count).padStart(6), key);

console.log('\n── Фото ─────────────────────────────────');
console.log(`моделей: ${coverage.models}, з фото: ${coverage.withPhoto}`);
console.log(`зображень у файлі: ${coverage.imagesTotal}, не пристало: ${coverage.imagesUnassigned}`);
console.log(`товарів із фото: ${photos.size} з ${parsed.rows.length}`);

console.log('\n── Ціни для звірки очима ────────────────');
const samples = [
  ['LITE', 'ПК-01'], ['UD', 'UD 1'], ['NF', 'модель # 104 ГЛУХА'],
  ['ELIT', 'модель # 109'], ['NEO', 'модель # 401 ГЛУХА (пласка філенка)'],
  ['SOLID 1', '# 801'], ['Caro', '41 ПГ (глухе)'], ['Classic', '03 ПГ (глухе)'],
];
for (const [sheet, model] of samples) {
  const found = parsed.rows.filter((r) => r.sheet === sheet && r.specs['Модель'] === model).slice(0, 3);
  if (!found.length) { console.log(`  ${sheet} / ${model}: НЕ ЗНАЙДЕНО`); continue; }
  for (const row of found) {
    const variant = row.specs['Декор'] ?? row.specs['Кромка'] ?? '';
    console.log(`  ${sheet.padEnd(9)} ${model.slice(0, 28).padEnd(28)} ${String(variant).slice(0, 20).padEnd(20)} = ${row.costOriginal}`);
  }
}

console.log('\n── Нульові й підозрілі ціни ─────────────');
const cheap = parsed.rows.filter((r) => r.costOriginal < 20);
console.log(cheap.length ? cheap.slice(0, 10).map((r) => `${r.sheet}: ${r.name} = ${r.costOriginal}`).join('\n') : 'немає — добре');

console.log('');
```

- [ ] **Step 2: Запустити звірку**

```bash
cd C:/profmax-project/profmax-server && node scripts/check-terminus.js
```

- [ ] **Step 3: Звірити числа з файлом руками**

Відкрити прайс у Excel і перевірити кожен рядок із розділу «Ціни для звірки очима»:

| Аркуш | Модель | Варіант | Має бути |
|---|---|---|---|
| LITE | ПК-01 | Дуб Перлинний | 2640 |
| UD | UD 1 | Дуб Перлинний | 2770 |
| NF | модель # 104 ГЛУХА | БІЛИЙ МАТ | 3850 |
| ELIT | модель # 109 | БІЛИЙ МАТ | 4620 |
| NEO | модель # 401 ГЛУХА | БІЛИЙ МАТ | 4210 |
| SOLID 1 | # 801 | ТАП сірий | 5990 |
| Caro | 41 ПГ (глухе) | Горіх. Америк. | 13610 |
| Classic | 03 ПГ (глухе) | Дуб Світлий | 5230 |

Окремо перевірити **останній блок кожного великого аркуша**: саме там у VALKO друга таблиця затирала першу.

Якщо число не збігається — це помилка читача, а не файлу. Виправляти в читачі, додавши тест на цей випадок.

- [ ] **Step 4: Перевірити очікувані підсумки**

Очікується:
- товарів близько **2200**
- `doors/interior`, `doors/hidden`, `doors/frames` і `handles/*` — усі непорожні
- `NF: ціна відсутня або ≤ 0` — **46**
- «Нульові й підозрілі ціни» — **немає**; якщо там з'явились 2, 3 або 4, у перелік потрапила таблиця рекомендацій із `ФУРНІТУРА`
- фото: `withPhoto` — щонайменше дві третини від `models`

- [ ] **Step 5: Завантажити прайс і подивитися каталог очима**

Запустити сервер (`npm run dev`) і клієнт, завантажити файл у режимі «Замінити», відкрити каталог.

Перевірити:
- у категорії «Двері» вкладки «Міжкімнатні», «Приховані», «Короби та лиштва» не порожні
- у категорії «Ручки» є завіси й замки
- **відкрити п'ять карток різних серій і подивитися на картинки.** Перевірка «поле не порожнє» тут не варта нічого: помилка з колонкою панелі заповнює всі `image_url`, у яких кожне друге фото від сусідньої моделі
- обов'язково взяти модель із **правої** панелі (парні: ПК-02, UD 11, модель # 405) — саме вона постраждає, якщо колонку якоря не врахувати

- [ ] **Step 6: Перевірити, що повторний імпорт нічого не дублює**

Завантажити той самий файл ще раз у режимі «Замінити».

```bash
cd C:/profmax-project/profmax-server && node -e "
require('dotenv').config();
const pool=require('./db');
(async()=>{
  const {rows}=await pool.query('SELECT count(*)::int n FROM supplier_product WHERE supplier_id=3');
  console.log('позицій Terminus у базі:', rows[0].n);
  process.exit(0);
})();
"
```

Очікується: у відповіді імпорту `created = 0`, `updated` дорівнює загальній кількості, а число в базі не змінилося. Це доводить, що ключі стабільні.

- [ ] **Step 7: Коміт**

```bash
cd C:/profmax-project && git add profmax-server/scripts/check-terminus.js && git commit -m "test(import): check the parsed Terminus prices against the file itself"
```

---

## Після плану

Коли всі задачі закриті, оновити `docs/superpowers/specs/2026-08-15-catalog-import-state.md`: розділ «Що робити далі» називає адаптер ProfMax і фото головними дірками, і після Terminus це вже неправда.

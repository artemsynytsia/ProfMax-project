// ============================================================
//  importers/kupizamok.js — читання прайсу kupizamok.ua
//
//  П'ять аркушів, три різні будови, ціни в ДОЛАРАХ і роздрібні.
//
//  Спільне в усіх: товар — це не модель, а КОЛІР моделі. Назва моделі
//  стоїть окремим рядком-заголовком, а під нею йдуть рядки «код, колір,
//  ціна». Тому назва запам'ятовується й тягнеться вниз, доки не
//  зустрінеться наступний заголовок.
//
//  ── Чому фіксатор і накладка не окремі товари ──
//
//  У рядку ручки праворуч стоять ще дві ціни: ФІКСАТОР WC і НАКЛАДКА
//  PZ, у кожного свій код. Спокуса завести з рядка три товари велика,
//  але власник продукту вирішив інакше: продають ручку, а фіксатор і
//  накладку до неї добирають. Тому вони лишаються В ХАРАКТЕРИСТИКАХ
//  ручки — з кодами й цінами, щоб менеджер бачив, що почому.
//
//  ── Валюта ──
//
//  Ціни доларові, курс лежить у shop_setting.usd_rate й підставляється
//  в routes/priceImport.js. Доти той файл знав лише євро й перевів би
//  долари не тим множником — це виправлено там же.
// ============================================================

const XLSX = require('xlsx');
const { clean, isNum, shortenSku } = require('./shared');

/**
 * Будова кожного аркуша.
 *
 * kind описує, як читати рядки, а не що на них написано:
 *
 *   handles — ручка з фіксатором і накладкою в тому ж рядку;
 *   pairs   — два незалежні стовпці моделей поруч на одному аркуші;
 *   sizes   — циліндри: розмір, тип, кольори, ціна.
 */
const SHEETS = {
  'RICH-ART Ручки': { kind: 'handles', subcategory: 'handles' },
  'PRIUS Ручки ': { kind: 'handles', subcategory: 'handles' },
  'Ручки РОЗПРОЖАЖ': { kind: 'handles', subcategory: 'handles', clearance: true },
  'Завіси,замки,стопори': { kind: 'pairs', subcategory: 'locks' },
  'Hard-Lock': { kind: 'sizes', subcategory: 'cylinders' },
};

/** Default USD; an explicit price-column header can select UAH. */
const CURRENCY = 'USD';

/**
 * Чи схоже це на код товару.
 *
 * Коди тут бувають і числами (2702), і рядками з нулем попереду
 * («0119»), і — зрідка — з літерою. Але заголовок моделі в тій самій
 * колонці теж рядок, тож розрізняємо за довжиною й вмістом: код це
 * купка цифр, а не речення на кшталт «410 C (під ключ PZ)».
 */
const looksLikeCode = (value) => {
  const text = clean(value);
  return text.length > 0 && text.length <= 8 && /^[0-9]+[A-Za-zА-Яа-я]?$/.test(text);
};

/**
 * Підписи колонок, які легко сплутати з назвою моделі.
 *
 * На аркуші замків шапка («КОД», «КОЛІР», «ЦІНА») стоїть у тих самих
 * колонках, що й назви підмоделей, і без цього переліку саме вона
 * ставала назвою товару: у каталог ішли позиції «КОД — SN сатен».
 */
const COLUMN_LABELS = new Set([
  'код',
  'колір',
  'ціна',
  'ціна, $',
  'модель',
  'фіксатор',
  'накладка',
  'розмір',
  'долар',
  'роздріб, дол',
]);

const isColumnLabel = (text) => COLUMN_LABELS.has(clean(text).toLowerCase());

/** Рядок-заголовок моделі: є текст, але немає ані коду, ані ціни. */
const isModelHeading = (text, code, price) =>
  Boolean(text) && !isColumnLabel(text) && !looksLikeCode(code) && !isNum(price);

/**
 * Назва моделі без службового слова на початку.
 *
 * На аркуші замків заголовки записані як «МОДЕЛЬ  410 B пластикова
 * защ. WC» — слово «МОДЕЛЬ» тут не підпис колонки, а частина самого
 * тексту, тож відсіяти його переліком підписів не вийде. Без цього в
 * каталог ішли назви «МОДЕЛЬ 410 B … — SN сатен».
 */
const stripModelWord = (text) => clean(text).replace(/^МОДЕЛЬ\s+/i, '');

function addSpec(specs, key, value) {
  const text = clean(value);
  if (text) specs[key] = text;
}

/**
 * Аркуші ручок: RICH-ART, PRIUS, розпродаж.
 *
 *   колонка 0  — назва моделі (тільки в рядку-заголовку)
 *   колонка 2  — код кольору
 *   колонка 3  — назва кольору
 *   колонка 4  — ціна ручки, $
 *   колонки 6,7  — код і ціна фіксатора WC
 *   колонки 9,10 — код і ціна накладки PZ
 */
function readHandles(grid, meta, sheetName, rows) {
  let model = '';

  grid.forEach((raw, index) => {
    if (!raw) return;

    const first = clean(raw[0]);
    const code = raw[2];
    const price = raw[4];

    if (isModelHeading(first, code, price)) {
      model = stripModelWord(first);
      return;
    }

    // Без ціни це не товар: у прайсі трапляються рядки, де колір є, а
    // ціни ще немає — позиція оголошена, але не заведена.
    if (!isNum(price) || price <= 0) return;
    if (!model) return;

    const colour = clean(raw[3]);
    const extraSpecs = {};
    addSpec(extraSpecs, 'Код', code);
    // Фіксатор і накладка — супутні позиції тієї самої моделі.
    if (looksLikeCode(raw[6])) addSpec(extraSpecs, 'Фіксатор WC, код', raw[6]);
    if (isNum(raw[7])) addSpec(extraSpecs, 'Фіксатор WC, ціна', `${raw[7]} $`);
    if (looksLikeCode(raw[9])) addSpec(extraSpecs, 'Накладка PZ, код', raw[9]);
    if (isNum(raw[10])) addSpec(extraSpecs, 'Накладка PZ, ціна', `${raw[10]} $`);
    if (meta.clearance) extraSpecs['Стан'] = 'Виводиться з асортименту';

    rows.push(makeRow({ sheetName, meta, index, code, model, colour, price, extraSpecs }));
  });
}

/**
 * Аркуш із двома стовпцями моделей поруч.
 *
 * Ліва половина: назва в колонці 0, код 2, колір 3, ціна 4.
 * Права: назва в колонці 5 або 7, код 7, колір 8, ціна 10.
 *
 * Назва підмоделі («410 C (під ключ PZ)») трапляється в тій самій
 * колонці, що й код, — тому isModelHeading дивиться не на колонку, а
 * на те, чи схоже значення на код і чи є поруч ціна.
 */
function readPairs(grid, meta, sheetName, rows) {
  const sides = [
    { title: 0, code: 2, colour: 3, price: 4, tag: 'L' },
    { title: 5, code: 7, colour: 8, price: 10, tag: 'R' },
  ];
  const model = { L: '', R: '' };
  const currency = { L: CURRENCY, R: CURRENCY };

  grid.forEach((raw, index) => {
    if (!raw) return;

    for (const side of sides) {
      const price = raw[side.price];
      // Each price band can explicitly switch currency independently.
      if (typeof price === 'string') {
        if (/грн|UAH/i.test(price)) currency[side.tag] = 'UAH';
        else if (/дол|USD|\$/i.test(price)) currency[side.tag] = 'USD';
      }
      const code = raw[side.code];
      // Заголовок може стояти або у своїй колонці, або в колонці коду.
      const heading = clean(raw[side.title]) || (looksLikeCode(code) ? '' : clean(code));

      if (isModelHeading(heading, code, price)) {
        model[side.tag] = stripModelWord(heading);
        continue;
      }

      if (!isNum(price) || price <= 0) continue;
      if (!model[side.tag]) continue;

      const colour = clean(raw[side.colour]);
      rows.push(
        makeRow({
          sheetName,
          meta,
          index,
          // Ключ розводить половини: код у лівій і правій може збігтися.
          code: `${side.tag}${clean(code)}`,
          model: model[side.tag],
          colour,
          price,
          currency: currency[side.tag],
          extraSpecs: { Код: clean(code) },
        }),
      );
    }
  });
}

/**
 * Циліндри Hard-Lock.
 *
 *   колонка 0 — серія (тільки в рядку-заголовку)
 *   колонка 1 — довжина, трапляється лише в першому рядку групи
 *   колонка 2 — розмір, він же назва позиції
 *   колонка 3 — тип (ключ\тумблер, ключ\ключ)
 *   колонка 4 — кольори
 *   колонка 5 — ціна, $
 */
function readSizes(grid, meta, sheetName, rows) {
  let series = '';
  let length = '';

  grid.forEach((raw, index) => {
    if (!raw) return;

    const heading = clean(raw[0]);
    const size = clean(raw[2]);
    const price = raw[5];

    // Заголовок серії: текст у першій колонці й нічого числового поруч.
    if (heading && !isNum(price)) {
      series = heading;
      return;
    }

    if (isNum(raw[1])) length = String(raw[1]);
    if (!isNum(price) || price <= 0 || !size) return;

    const type = clean(raw[3]);
    const colour = clean(raw[4]);

    rows.push(
      makeRow({
        sheetName,
        meta,
        index,
        // Розмір і тип разом: у межах серії саме вони й розрізняють
        // позиції, а окремого коду в цього аркуша немає.
        code: `${size}-${type}-${colour}`,
        model: series ? `Hard-Lock ${series.trim()}` : 'Hard-Lock',
        colour,
        price,
        extraSpecs: {
          Розмір: size,
          ...(type ? { Тип: type } : {}),
          ...(length ? { Довжина: `${length} мм` } : {}),
        },
        nameOverride: `Циліндр Hard-Lock ${size}${type ? ` (${type})` : ''}`,
      }),
    );
  });
}

/** Спільна збірка рядка: усі три читачі відрізняються лише тим, звідки беруть поля. */
function makeRow({ sheetName, meta, index, code, model, colour, price, extraSpecs, nameOverride, currency = CURRENCY }) {
  const specs = { Модель: model, ...(colour ? { Колір: colour } : {}), ...extraSpecs };
  // Owner-approved retail exception for four ANTEY stops only.
  const approvedAnteyRetail = currency === 'UAH'
    && sheetName === 'Завіси,замки,стопори'
    && clean(model).toLocaleLowerCase('uk-UA') === 'магнітні стопори антей'
    && ['L2537', 'L2536', 'L2544', 'L2891'].includes(String(code));

  return {
    // Аркуш другим сегментом через «/» — цього вимагає photoMatch,
    // який групує рядки за аркушем саме так (sku.split('/')[1]).
    sku: shortenSku(`kupizamok/${sheetName}/${model}:${code}`.toLowerCase()),
    sourceRow: index,
    name: nameOverride ?? `${model}${colour ? ` — ${colour}` : ''}`,
    category: 'handles',
    subcategory: meta.subcategory,
    costOriginal: price,
    currency,
    priceUnit: 'item',
    maxWidthMm: null,
    maxHeightMm: null,
    maxAreaM2: null,
    // Націнка за категорією. Ціни тут роздрібні, але постачальник від
    // них сам дає знижку — тобто це прайс, а не кінцева ціна покупця.
    markupPercent: approvedAnteyRetail ? 0 : null,
    specs,
  };
}

function parse(fileBuffer) {
  const wb = XLSX.read(fileBuffer, { type: 'buffer' });

  const rows = [];
  const perSheet = {};
  const captions = {};

  for (const [sheetName, meta] of Object.entries(SHEETS)) {
    const sheet = wb.Sheets[sheetName];
    if (!sheet) continue;

    const grid = XLSX.utils.sheet_to_json(sheet, { header: 1, blankrows: false, defval: null });
    const before = rows.length;

    if (meta.kind === 'handles') readHandles(grid, meta, sheetName, rows);
    else if (meta.kind === 'pairs') readPairs(grid, meta, sheetName, rows);
    else readSizes(grid, meta, sheetName, rows);

    perSheet[sheetName] = rows.length - before;

    // Підписи для прив'язки фото — усе, що є текстом, зі своїм рядком.
    captions[sheetName] = [];
    grid.forEach((raw, i) =>
      (raw ?? []).forEach((cell) => {
        const text = clean(cell);
        if (text && !isNum(cell) && text.length <= 60) captions[sheetName].push({ row: i, text });
      }),
    );
  }

  // Той самий ключ двічі означав би дубль у прайсі. Лишаємо останній —
  // він нижче у файлі, тобто свіжіший.
  const unique = new Map();
  for (const row of rows) unique.set(row.sku, row);

  return {
    rows: [...unique.values()],
    perSheet,
    captions,
    skippedSheets: wb.SheetNames.filter((n) => !SHEETS[n]),
  };
}

/**
 * Прив'язка фотографій — власна, бо спільна тут не працює.
 *
 * Спільний matchPhotos спершу пробує знайти товар за ПІДПИСОМ поруч із
 * фото й лише потім за номером рядка. Для прайсів із окремим аркушем
 * «код + фото» це правильний порядок, а тут шкідливий: підписів на
 * аркуші повно (кожна клітинка з текстом), вони збігаються нечітко, і
 * зображення діставалося випадковому рядку. Заміряно на живому файлі:
 * 549 фотографій, прив'язано 34 із 303 товарів.
 *
 * Тут порядок зворотний і простіший.
 *
 * 1. НАЙБЛИЖЧИЙ РЯДОК. Фото плаває поверх аркуша й має лише
 *    координати, тож рядок — єдине, що чесно пов'язує його з товаром.
 *
 * 2. ПОШИРЕННЯ ПО МОДЕЛІ. Знімок роблять на модель, а не на кожен її
 *    колір: у прайсі один кадр стоїть навпроти рядка-заголовка, а під
 *    ним ідуть п'ять кольорів тієї самої ручки. Тому фото моделі
 *    дістається всім її кольорам, у яких свого немає.
 */
function matchPhotos(rows, imagesBySheet) {
  const photos = new Map();
  if (!imagesBySheet || !Object.keys(imagesBySheet).length) return { photos, coverage: 0 };

  /** Наскільки далеко від рядка товару фото ще вважається його. */
  const ROW_TOLERANCE = 4;

  const sheetKey = (name) => clean(name).toLowerCase();
  const rowsBySheet = new Map();
  for (const row of rows) {
    // Ключ проганяємо через sheetKey — рівно тим самим правилом, яким
    // нижче нормалізують назву аркуша.
    //
    // Доти тут стояв сирий сегмент ключа товару, і збігу не було там,
    // де назва аркуша має зайві пробіли. У прайсі kupizamok аркуш
    // зветься «PRIUS Ручки » — із пробілом у кінці. У ключі товару той
    // пробіл лишався, при пошуку аркуша його обрізали, і 67 ручок
    // PRIUS не зустрічалися зі своїми 181 знімком ЖОДНОГО разу: не
    // частина фото губилася, а весь аркуш цілком.
    const key = sheetKey(String(row.sku).split('/')[1] ?? '');
    if (!rowsBySheet.has(key)) rowsBySheet.set(key, []);
    rowsBySheet.get(key).push(row);
  }

  for (const [sheetName, images] of Object.entries(imagesBySheet)) {
    const sheetRows = rowsBySheet.get(sheetKey(sheetName)) ?? [];
    if (!sheetRows.length) continue;

    // ── 1. Найближчий рядок ──
    //
    // Спершу знімки з ЛІВИХ колонок. На аркушах ручок праворуч висять
    // фотографії фіксатора й накладки — окремих товарів вони не мають,
    // але лежать у тих самих рядках. Хто перший, той і займає рядок,
    // тож без сортування накладка з колонки 8 забирала місце в самої
    // ручки з колонки 0, і та лишалася без фото.
    const ordered = [...images].sort((a, b) => a.col - b.col);

    // Які знімки вже комусь дісталися. Потрібне для другого проходу:
    // без цього він роздав би тим, хто лишився, ті самі картинки.
    const takenImages = new Set();

    for (const image of ordered) {
      let best = null;
      let bestDistance = Infinity;

      for (const row of sheetRows) {
        if (row.sourceRow === undefined) continue;
        const distance = Math.abs(row.sourceRow - image.row);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = row;
        }
      }

      if (best && bestDistance <= ROW_TOLERANCE && !photos.has(best.sku)) {
        photos.set(best.sku, image);
        takenImages.add(image);
      }
    }

    // ── 1б. Зворотний прохід: тепер шукає рядок, а не знімок ──
    //
    // Прохід вище йде від зображень: кожне обирає найближчий рядок і,
    // якщо той уже зайнятий, ПРОПАДАЄ — наступного за близькістю рядка
    // воно не пробує. Через це на аркуші з 255 знімками задіяними
    // виявлялися 93, а поруч стояли товари без жодного фото.
    //
    // Заміряно на реальному прайсі kupizamok: у ВСІХ 56 рядків, що
    // лишалися ні з чим, зображення стояло в межах того самого допуску.
    // Тобто бракувало не терпимості до відстані, а погляду з другого
    // боку.
    for (const row of sheetRows) {
      if (row.sourceRow === undefined || photos.has(row.sku)) continue;

      let best = null;
      let bestDistance = Infinity;
      for (const image of ordered) {
        if (takenImages.has(image)) continue;
        const distance = Math.abs(row.sourceRow - image.row);
        // При однаковій відстані виграє лівіша колонка — з тієї ж
        // причини, що й сортування вище: праворуч висять накладки й
        // фіксатори, а не сам товар.
        if (distance < bestDistance) {
          bestDistance = distance;
          best = image;
        }
      }

      if (best && bestDistance <= ROW_TOLERANCE) {
        photos.set(row.sku, best);
        takenImages.add(best);
      }
    }

    // ── 2. Поширення по моделі ──
    const byModel = new Map();
    for (const row of sheetRows) {
      const model = row.specs?.['Модель'];
      if (!model) continue;
      if (!byModel.has(model)) byModel.set(model, []);
      byModel.get(model).push(row);
    }

    for (const modelRows of byModel.values()) {
      const withPhoto = modelRows.find((row) => photos.has(row.sku));
      if (!withPhoto) continue;

      const photo = photos.get(withPhoto.sku);
      for (const row of modelRows) {
        if (!photos.has(row.sku)) photos.set(row.sku, photo);
      }
    }
  }

  return { photos, coverage: rows.length ? photos.size / rows.length : 0 };
}

module.exports = { parse, matchPhotos, SHEETS };

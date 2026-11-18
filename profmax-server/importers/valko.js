// ============================================================
//  importers/valko.js — читання прайсів VALKO
//
//  У файлі дев'ять аркушів, і товару як окремого рядка в ньому немає.
//  Ціни розкладені двома способами:
//
//  1) МАТРИЦЯ — рядки це тканини, групи колонок це системи, всередині
//     групи колонки це кольори системи, а в комірці ціна €/м²:
//
//              | ПРЕСТИЖ 36              | ПРЕСТИЖ 36 з планкою
//      Тканина | білий  корич.  чорний   | білий  корич.  чорний
//      Ln 0-23 |  24.9   25.9    26.9    |  29.9   30.9    31.9
//
//     Товар — це перетин трьох вимірів, тому один рядок таблиці дає
//     стільки товарів, скільки в ньому цін.
//
//  2) БЛОКИ — назва системи, під нею шапка з характеристиками, далі
//     по рядку на кожен варіант:
//
//      Система СТАНДАРТ
//      Ціна €/м² | Отвори | Колір ламелі | Матеріал | Шир. ламелі
//         14.9   | звич.  | білий        | алюміній | 25 мм
//
//  Прочерк «─» означає, що комбінації не існує, а не нульову ціну.
// ============================================================

const XLSX = require('xlsx');
const { clean, isNum, shortenSku } = require('./shared');
const { componentFor, componentSpecs } = require('./valkoVerticalComponents');

/** До якої категорії й підрозділу каталогу належить аркуш. */
const SHEETS = {
  'ролети':             { category: 'shutters', subcategory: 'roller', kind: 'matrix', title: 'Ролета' },
  'SCREEN':             { category: 'shutters', subcategory: 'roller', kind: 'matrix', title: 'Ролета SCREEN' },
  'плісе преміум':      { category: 'shutters', subcategory: 'blinds', kind: 'matrix', title: 'Плісе' },
  'плісе стандарт':     { category: 'shutters', subcategory: 'blinds', kind: 'matrix', title: 'Плісе' },
  'вертикальні жалюзі': { category: 'shutters', subcategory: 'blinds', kind: 'list',   title: 'Вертикальні жалюзі' },
  "дерев'яні жалюзі":   { category: 'shutters', subcategory: 'blinds', kind: 'matrix', title: "Дерев'яні жалюзі" },
  'жалюзі алюм':        { category: 'shutters', subcategory: 'blinds', kind: 'blocks', title: 'Алюмінієві жалюзі' },

  // ── Друга лінійка VALKO (окремий файл, ціни вже в гривнях) ──
  // Аркуші тут інші, тому обидва прайси треба вантажити в режимі
  // «Додати»: у режимі «Замінити» кожен ховав би позиції іншого.
  'підвіконня':        { category: 'windowsills', subcategory: 'pvc',   kind: 'widthGroups', title: 'Підвіконня', currency: 'UAH', unit: 'lm' },
  'водозливи':         { category: 'windowsills', subcategory: 'outer', kind: 'widthGroups', title: 'Водозлив',   currency: 'UAH', unit: 'lm' },
  'москітки ВІКОННІ':  { category: 'nets',        subcategory: 'frame', kind: 'priceColour', title: 'Москітна сітка віконна', currency: 'UAH', unit: 'lm' },
  'москітки ДВЕРНІ':   { category: 'nets',        subcategory: 'frame', kind: 'priceColour', title: 'Москітна сітка дверна',  currency: 'UAH', unit: 'm2' },
};

/**
 * Підкатегорія визначається за САМИМ ТОВАРОМ, а не за аркушем.
 *
 * Аркуш «ролети» містить і звичайні ролети, і тканини «День-Ніч» (коди
 * DN…) — це різні речі для покупця, і в таксономії каталогу для них різні
 * розділи. Раніше підкатегорія бралася з аркуша, тож 137 позицій
 * «День-Ніч» лежали серед звичайних ролет.
 *
 * Порядок правил має значення: перше, що збіглося, виграє.
 */
const SUBCATEGORY_RULES = [
  // Тканина з кодом DN — «день-ніч», незалежно від системи
  { when: (r) => /^dn\s/i.test(r.fabric), subcategory: 'day-night' },
  // Скрін-системи: сонцезахисна сітка, окремий тип виробу
  { when: (r) => /скрін|screen/i.test(r.system) || /^scr\s/i.test(r.fabric), subcategory: 'roller' },
  // Плісе позначені як «Тип N», жалюзі мають це слово в назві
  { when: (r) => /^тип\s|^типи\s/i.test(r.system), subcategory: 'blinds' },
  { when: (r) => /жалюзі/i.test(r.title), subcategory: 'blinds' },
];

function screenProductName(system, fabric, title) {
  if (!/скрін|screen/i.test(`${system} ${title}`) && !/^scr\s/i.test(fabric)) return null;
  const label = system.replace(/^(?:screen|скрін)\s*/ig, '').trim()
    .replace(/престиж/ig, 'Престиж').replace(/еліт/ig, 'Еліт').replace(/преміум/ig, 'Преміум');
  const suffix = /\s+з планкою$/i.test(label) ? ' з планкою' : '';
  return `Рулонна штора SCREEN «${label.replace(/\s+з планкою$/i, '')}»${suffix}`;
}

function pickSubcategory({ system = '', fabric = '', title = '' }, fallback) {
  const probe = { system: String(system), fabric: String(fabric), title: String(title) };
  const rule = SUBCATEGORY_RULES.find((r) => r.when(probe));
  return rule ? rule.subcategory : fallback;
}

/** Колонки допустимих розмірів — це не кольори, хоч і стоять у тому ж рядку. */
const SIZE_HEADERS = { 'max ширина': 'maxWidth', 'max висота': 'maxHeight', 'max площа': 'maxArea' };

/** «2,4 м» → 2400 мм; «8 м²» → 8 */
function parseSize(text) {
  const m = clean(text).replace(',', '.').match(/([\d.]+)/);
  return m ? Number(m[1]) : null;
}

/**
 * Рядок шапки з тканинами. Він же несе назви систем: вони записані в
 * першій колонці своєї групи, бо комірки об'єднані.
 */
function isFabricHeader(row) {
  return row.some((c) => {
    const t = clean(c);
    // «Ціна €/м²» теж відкриває матрицю — так побудовані дерев'яні
    // жалюзі, де замість тканин у першій колонці стоять самі вироби.
    // Шаблон навмисно вимагає значка валюти: інакше під нього підпадав
    // би підпис «ціни вказано в €/м²», який стоїть між шапкою та
    // кольорами і зсував би все на рядок.
    return /^тканина$/i.test(t) || /^ціна\s*€/i.test(t);
  });
}

/**
 * Рядок кольорів — ОСТАННІЙ суцільно текстовий рядок перед першим
 * рядком з цінами.
 *
 * Брати перший текстовий не можна: між шапкою і кольорами стоїть ще
 * рядок «ціни вказано в €/м² | Колір системи», і з ним кольором ставав
 * підпис «Колір системи», а ціни зчитувалися зі зсувом на рядок.
 *
 * Одного значення достатньо: у «плісе стандарт» колір системи лише
 * один — «білий».
 */
function findColourRow(grid, headerRow) {
  let candidate = -1;
  for (let k = headerRow + 1; k < Math.min(headerRow + 5, grid.length); k++) {
    if (grid[k].some(isNum)) break;              // почалися ціни
    if (grid[k].some((c) => clean(c))) candidate = k;
  }
  return candidate;
}

/** Протягує назви систем праворуч: у файлі вони лише в першій комірці групи. */
function spreadRight(row, width) {
  const out = new Array(width).fill(null);
  let current = null;
  for (let c = 0; c < width; c++) {
    const v = clean(row[c]);
    if (v && !/^тканина$/i.test(v) && !/ціни вказано/i.test(v)) current = v;
    out[c] = current;
  }
  return out;
}

function readMatrixSheet(grid, meta, sheetName, rows) {
  const width = grid.reduce((m, r) => Math.max(m, r.length), 0);

  // Назва системи часто стоїть окремим рядком НАД шапкою («Система
  // СТАНДАРТ», нижче «Система СТАНДАРТ-П»). Без неї обидва блоки давали
  // б однакові ключі, і другий тихо затирав би перший — саме так
  // «плісе стандарт» втрачав третину рядків.
  let blockSystem = null;

  for (let r = 0; r < grid.length; r++) {
    const firstText = clean(grid[r].find((c) => clean(c)));
    if (/^система/i.test(firstText)) blockSystem = firstText.replace(/^система\s*/i, '');

    if (!isFabricHeader(grid[r])) continue;

    const spread = spreadRight(grid[r], width);
    // «Колір системи» — це підпис групи колонок, а не назва системи
    const systems = spread.map((s) =>
      !s || /^колір системи$/i.test(s) ? blockSystem : s,
    );

    const colourRow = findColourRow(grid, r);
    if (colourRow === -1) continue;

    const colours = grid[colourRow];

    // Дані йдуть до наступної шапки або до кінця аркуша
    for (let d = colourRow + 1; d < grid.length; d++) {
      if (isFabricHeader(grid[d])) break;

      const row = grid[d];
      // Мітка тканини — перша непорожня текстова комірка зліва
      let labelCol = -1;
      for (let c = 0; c < Math.min(3, width); c++) {
        if (clean(row[c]) && !isNum(row[c])) { labelCol = c; break; }
      }
      if (labelCol === -1) continue;

      const fabric = clean(row[labelCol]);
      // Службові рядки: доплати, примітки
      if (/^(доплати|для виготовлення|для виробів|система)/i.test(fabric)) continue;

      // Допустимі розміри стоять у власних колонках того ж рядка
      const limits = {};
      for (let c = 0; c < width; c++) {
        const key = SIZE_HEADERS[clean(colours[c]).toLowerCase()];
        if (key) limits[key] = parseSize(row[c]);
      }

      for (let c = labelCol + 1; c < width; c++) {
        const price = row[c];
        if (!isNum(price)) continue;                       // «─» відсіється тут
        const colour = clean(colours[c]);
        if (!colour || SIZE_HEADERS[colour.toLowerCase()]) continue;

        const system = systems[c] || meta.title;
        rows.push({
          sku: `valko/${sheetName}/${system}/${fabric}/${colour}`.toLowerCase(),
          name: screenProductName(system, fabric, meta.title) || `${meta.title} ${system}`,
          category: meta.category,
          subcategory: pickSubcategory({ system, fabric, title: meta.title }, meta.subcategory),
          costOriginal: price,
          currency: 'EUR',
          priceUnit: 'm2',
          specs: { 'Система': system, 'Тканина': fabric, 'Колір системи': colour },
          maxWidthMm: limits.maxWidth ? Math.round(limits.maxWidth * 1000) : null,
          maxHeightMm: limits.maxHeight ? Math.round(limits.maxHeight * 1000) : null,
          maxAreaM2: limits.maxArea ?? null,
          sourceRow: d,
        });
      }
    }
  }
}

function readBlockSheet(grid, meta, sheetName, rows) {
  let system = null;
  let header = null;
  let priceCol = -1;

  for (const [rowIndex, row] of grid.entries()) {
    const label = row.find((c) => clean(c));
    const text = clean(label);

    if (/^система/i.test(text)) { system = text; header = null; continue; }

    const priceIdx = row.findIndex((c) => /^ціна/i.test(clean(c)));
    if (priceIdx !== -1) { header = row; priceCol = priceIdx; continue; }

    if (!header || !isNum(row[priceCol])) continue;

    const specs = system ? { 'Система': system } : {};
    for (let c = 0; c < header.length; c++) {
      const key = clean(header[c]);
      const value = clean(row[c]);
      if (c !== priceCol && key && value) specs[key] = value;
    }

    // Ключ будуємо з характеристик: артикулів у файлі немає, а набір
    // «система + усі поля рядка» унікальний і повторюється між
    // завантаженнями, тому повторний імпорт оновить той самий товар.
    const signature = Object.values(specs).join('/');
    rows.push({
      sku: `valko/${sheetName}/${signature}`.toLowerCase(),
      name: `${meta.title}${system ? ' ' + system.replace(/^система\s*/i, '') : ''}`,
      category: meta.category,
      subcategory: pickSubcategory({ system: system || '', title: meta.title }, meta.subcategory),
      costOriginal: row[priceCol],
      currency: 'EUR',
      priceUnit: 'm2',
      specs,
      maxWidthMm: null,
      maxHeightMm: null,
      maxAreaM2: null,
      sourceRow: rowIndex,
    });
  }
}

/** «€/м²» → 'm2', «€/м пог» → 'lm', «€/шт» → 'item' */
function unitFromText(text) {
  const t = clean(text).toLowerCase();
  if (/пог/.test(t)) return 'lm';
  if (/шт/.test(t)) return 'item';
  return 'm2';
}

/**
 * Аркуш-перелік: назва | ціна | одиниця, по рядку на позицію.
 * Так побудовані «вертикальні жалюзі», де ціни стоять поруч із назвою,
 * а не на перетині рядка й колонки.
 */
function readListSheet(grid, meta, sheetName, rows) {
  let group = null;

  for (const row of grid) {
    // Мітка — перша непорожня текстова комірка
    let labelCol = -1;
    for (let c = 0; c < Math.min(4, row.length); c++) {
      if (clean(row[c]) && !isNum(row[c])) { labelCol = c; break; }
    }
    if (labelCol === -1) continue;

    const label = clean(row[labelCol]);
    const price = row[labelCol + 1];

    // Рядок без ціни — це підзаголовок групи («Ламелі 127 мм»)
    if (!isNum(price)) {
      if (!/^\(/.test(label)) group = label;      // «(S ≥ 1 м²)» — примітка, не група
      continue;
    }

    const priceUnit = unitFromText(row[labelCol + 2]);
    const component = componentFor(sheetName, group, label);
    const specs = { 'Тип': label };
    if (group) specs['Розмір ламелі'] = group;

    rows.push({
      sku: `valko/${sheetName}/${group ?? ''}/${label}`.toLowerCase(),
      name: component ? component.name : `${meta.title}${group ? ' ' + group : ''}`,
      category: meta.category,
      subcategory: component ? 'components' : pickSubcategory({ system: group || '', title: meta.title }, meta.subcategory),
      costOriginal: price,
      currency: 'EUR',
      priceUnit,
      specs: component ? componentSpecs(component) : specs,
      maxWidthMm: null,
      maxHeightMm: null,
      maxAreaM2: null,
    });
  }
}

/**
 * Аркуші з паралельними групами колонок: кілька брендів або серій поряд,
 * у кожної своя трійка «Ширина | Ціна | Колір». Так побудовані
 * «підвіконня» й «водозливи».
 *
 * Колір тут НЕ належить рядку: це перелік доступних кольорів серії, який
 * просто надрукований збоку. Тому він іде в характеристики серії, а не в
 * ключ товару — інакше 150-та ширина «білий камінь» і та сама ширина
 * «сланець» стали б різними товарами з однаковою ціною.
 */
function readWidthGroupsSheet(grid, meta, sheetName, rows) {
  const width = grid.reduce((m, r) => Math.max(m, r.length), 0);

  // Аркуш містить КІЛЬКА таблиць одна під одною, кожну зі своєю шапкою.
  // Тому збираємо всі шапки й читаємо кожен блок до наступної — раніше
  // цикл ішов до кінця аркуша, підхоплював чужі рядки, і при однаковому
  // ключі остання таблиця перезаписувала ціну першої: підвіконня 150 мм
  // отримувало 224.85 замість 1451.9.
  const headerRows = [];
  for (let r = 0; r < grid.length; r++) {
    const cells = grid[r].map(clean);
    if (cells.some((c) => /^ширина/i.test(c)) && cells.some((c) => /^ціна/i.test(c))) {
      headerRows.push(r);
    }
  }
  if (!headerRows.length) return;

  headerRows.forEach((headerRow, blockIndex) => {
    const blockEnd = headerRows[blockIndex + 1] ?? grid.length;
    readWidthGroupBlock(grid, meta, sheetName, rows, headerRow, blockEnd, width);
  });
}

/** Одна таблиця в межах аркуша: від своєї шапки до наступної. */
function readWidthGroupBlock(grid, meta, sheetName, rows, headerRow, blockEnd, width) {
  // Назва серії стоїть вище шапки; беремо найближчий непорожній рядок,
  // протягнутий праворуч так само, як назви систем у матриці
  const seriesRow = headerRow >= 2 ? spreadRight(grid[headerRow - 2], width) : [];
  const brandRow = headerRow >= 1 ? spreadRight(grid[headerRow - 1], width) : [];

  // Знаходимо, у яких колонках лежать ширина, ціна й колір
  const groups = [];
  const head = grid[headerRow].map(clean);
  for (let c = 0; c < width; c++) {
    if (!/^ширина/i.test(head[c])) continue;
    const priceCol = head.findIndex((h, i) => i > c && /^ціна/i.test(h));
    if (priceCol === -1) continue;
    const colourCol = head.findIndex((h, i) => i > priceCol && /^колір/i.test(h));
    groups.push({ widthCol: c, priceCol, colourCol, series: seriesRow[c] || meta.title });
  }

  // Кольори серії — все, що надруковано в її колонці кольорів
  const colours = {};
  groups.forEach((g, gi) => {
    if (g.colourCol === -1) return;
    const list = [];
    for (let r = headerRow + 1; r < blockEnd; r++) {
      const v = clean(grid[r][g.colourCol]);
      if (v && !isNum(grid[r][g.colourCol])) list.push(v);
    }
    colours[gi] = list;
  });

  for (const [gi, g] of groups.entries()) {
    for (let r = headerRow + 1; r < blockEnd; r++) {
      const w = grid[r][g.widthCol];
      const price = grid[r][g.priceCol];
      // «−» на місці ціни означає, що такої ширини в серії немає
      if (!isNum(price) || !isNum(w)) continue;

      const series = clean(g.series);
      const brand = clean(brandRow[g.widthCol]);
      const specs = { 'Серія': series, 'Ширина': `${w} мм` };
      if (brand && brand !== series && !/^водозлив|^підвіконн/i.test(brand)) specs['Виробник'] = brand;
      if (colours[gi]?.length) specs['Доступні кольори'] = colours[gi].join(', ');

      rows.push({
        // Колонка входить у ключ навмисно: у «водозливах» дві групи
        // звуться однаково STANDART і різняться лише кольором, тож без
        // неї друга затирала першу — 80 мм показувало 52 замість 49.4
        sku: `valko/${sheetName}/${series}/${headerRow}/${g.widthCol}/${w}`.toLowerCase(),
        name: `${meta.title} ${series}`,
        category: meta.category,
        subcategory: meta.subcategory,
        costOriginal: price,
        currency: meta.currency ?? 'EUR',
        priceUnit: meta.unit ?? 'm2',
        specs,
        maxWidthMm: null,
        maxHeightMm: null,
        maxAreaM2: null,
        sourceRow: r,
      });
    }
  }
}

/**
 * Аркуші москітних сіток: блок «назва типу» → шапка «ціна … | колір» →
 * рядки «число | колір». Тут колір НАЛЕЖИТЬ рядку — у кожного своя ціна.
 */
function readPriceColourSheet(grid, meta, sheetName, rows) {
  let type = null;
  let priceCol = -1;
  let colourCol = -1;

  for (const [rowIndex, row] of grid.entries()) {
    const cells = row.map(clean);
    const first = cells.find(Boolean) ?? '';

    const pIdx = cells.findIndex((c) => /^ціна/i.test(c));
    if (pIdx !== -1) {
      priceCol = pIdx;
      colourCol = cells.findIndex((c, i) => i > pIdx && /^колір/i.test(c));
      continue;
    }

    // Рядок без чисел — це назва типу сітки або примітка про площу
    if (!row.some(isNum)) {
      if (first && !/^s\s*[≥>]/i.test(first)) type = first;
      continue;
    }

    if (priceCol === -1 || !isNum(row[priceCol])) continue;

    const colour = colourCol !== -1 ? clean(row[colourCol]) : '';
    const specs = {};
    if (type) specs['Тип'] = type;
    if (colour) specs['Колір'] = colour;

    rows.push({
      sku: `valko/${sheetName}/${type ?? ''}/${colour}`.toLowerCase(),
      name: `${meta.title}${type ? ' ' + type : ''}`,
      category: meta.category,
      subcategory: meta.subcategory,
      costOriginal: row[priceCol],
      currency: meta.currency ?? 'EUR',
      priceUnit: meta.unit ?? 'm2',
      specs,
      maxWidthMm: null,
      maxHeightMm: null,
      maxAreaM2: null,
      sourceRow: rowIndex,
    });
  }
}

/**
 * Читає буфер файлу й повертає нормалізовані рядки.
 * Кидає помилку, якщо жодного знайомого аркуша немає: краще зупинитись
 * і сказати про це, ніж мовчки завантажити нуль товарів.
 */
function parse(buffer) {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const known = wb.SheetNames.filter((n) => SHEETS[n]);

  if (known.length === 0) {
    throw Object.assign(
      new Error('Це не схоже на прайс VALKO: жодного знайомого аркуша не знайдено'),
      { status: 422 },
    );
  }

  const rows = [];
  const perSheet = {};
  // Текстові клітинки з номерами рядків. Потрібні, щоб прив'язати фото
  // за підписом поруч із ним, а не лише за координатою — саме так
  // працюватиме окремий файл «код тканини + фото».
  const captions = {};

  for (const name of known) {
    const meta = SHEETS[name];
    const grid = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, blankrows: false, defval: null });
    const before = rows.length;

    if (meta.kind === 'matrix') readMatrixSheet(grid, meta, name, rows);
    else if (meta.kind === 'list') readListSheet(grid, meta, name, rows);
    else if (meta.kind === 'widthGroups') readWidthGroupsSheet(grid, meta, name, rows);
    else if (meta.kind === 'priceColour') readPriceColourSheet(grid, meta, name, rows);
    else readBlockSheet(grid, meta, name, rows);

    perSheet[name] = rows.length - before;

    // Підписи: усе, що є текстом, із номером свого рядка
    captions[name] = [];
    grid.forEach((r, i) => r.forEach((c) => {
      const t = clean(c);
      if (t && !isNum(c) && t.length <= 60) captions[name].push({ row: i, text: t });
    }));
  }

  // supplier_sku у базі — varchar(100), а назви типів у VALKO бувають
  // довгими («розрахунок вартість слайдеру…»). Обрізаємо, дописуючи
  // короткий хеш повного ключа: так він лишається в межах колонки й
  // водночас стабільним між завантаженнями, а різні довгі назви не
  // зливаються в один товар.
  for (const row of rows) row.sku = shortenSku(row.sku);

  // Той самий ключ може трапитись двічі, якщо постачальник продублював
  // блок. Лишаємо останнє значення — воно нижче в файлі, тобто свіжіше.
  const unique = new Map();
  for (const row of rows) unique.set(row.sku, row);

  return { rows: [...unique.values()], perSheet, captions, skippedSheets: wb.SheetNames.filter((n) => !SHEETS[n]) };
}

module.exports = { parse, SHEETS };

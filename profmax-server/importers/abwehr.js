// ============================================================
//  importers/abwehr.js — читання прайсу ABWEHR
//
//  Найпростіший адаптер із наявних, і причина проста: цей файл уже
//  нормалізований. На аркуші «Каталог» лежить рівно те, що потрібно, —
//  один рядок = один товар, з окремими колонками під модель, серію,
//  розмір і ціну. Ані матриць, ані блоків, ані наскрізних заголовків,
//  через які доводиться продиратись у VALKO чи TERMINUS.
//
//  Так вийшло тому, що XLSX тут не від постачальника: аркуш «Зміст»
//  сам пише, що зроблений із «Прайс роз 06,04.pdf» на 27 сторінок.
//  Тобто PDF уже перетворили на таблицю до нас — і це, до речі, той
//  самий шлях, яким варто заводити решту PDF-прайсів.
//
//  Решта аркушів («Базовий прайс», «Фурнітура», «Додаткові опції»…) —
//  це сирі рядки таблиць із PDF, розсипані посимвольно:
//
//      "Р о з д р і б 1 6 8 0 0 Г н у т и й п р о ф і л ь"
//
//  Розбирати таке надійно неможливо, тому вони свідомо пропускаються.
//  Товари беремо тільки з «Каталогу».
//
//  ЦІНИ ТУТ РОЗДРІБНІ — файл так і називається. Тому націнка 0: у ціні
//  вже сидить маржа постачальника, і накрутити зверху ще й свою означало
//  б продавати дорожче за самого ABWEHR. Те саме правило, що в gorgania
//  для роздрібних рядків (див. importers/gorgania/cell.js).
// ============================================================

const XLSX = require('xlsx');
const { clean, isNum, shortenSku } = require('./shared');

/** Єдиний аркуш, з якого беремо товари. */
const CATALOG_SHEET = 'Каталог';

/** Колонки аркуша «Каталог» за їхнім порядком у файлі. */
const COL = {
  page: 1,
  model: 2,
  series: 3,
  segment: 4,
  purpose: 5,
  size: 6,
  price: 7,
  outer: 8,
  inner: 9,
  colours: 10,
  specs: 11,
};

/**
 * Найменша висота, з якої число вважається ВИСОТОЮ дверей.
 *
 * Розміри в цьому файлі записані непослідовно: здебільшого
 * «ширина*висота» (960*2050), але трапляється й навпаки —
 * «2050*від 1200 до 1400». Покладатися на порядок не можна.
 *
 * Зате можна покладатися на те, що двері вищі за свою ширину: у всьому
 * файлі висота це 2050, а ширини — від 760 до 1400. Тому висоту шукаємо
 * за порогом, а ширину беремо найбільшу з того, що лишилось.
 */
const HEIGHT_FROM_MM = 1800;

/**
 * Розміри з тексту клітинки.
 *
 * Приклади, які реально трапляються у файлі:
 *   «960*2050»                       → 960 × 2050
 *   «1200»                           → 1200 × (невідомо)
 *   «860*2050 960*2050»              → 960 × 2050 (беремо більший)
 *   «760/860/960*2050»               → 960 × 2050
 *   «2050*від 1200 до 1400»          → 1400 × 2050
 *   «2050*від 1200 до 1400*фрамуга до 600» → те саме, фрамуга не розмір
 *
 * Беремо МАКСИМУМ, бо в базі це max_width_mm / max_height_mm — межа, до
 * якої товар можна замовити, а не єдиний доступний розмір. Повний текст
 * лишається в характеристиках, щоб менеджер бачив перелік як є.
 */
function parseSize(text) {
  const numbers = (clean(text).match(/\d+/g) || []).map(Number).filter((n) => n >= 100);
  if (!numbers.length) return { maxWidthMm: null, maxHeightMm: null };

  const heights = numbers.filter((n) => n >= HEIGHT_FROM_MM);
  const widths = numbers.filter((n) => n < HEIGHT_FROM_MM);

  // Жодного числа «висотного» розміру — значить у клітинці сама ширина.
  if (!heights.length) return { maxWidthMm: Math.max(...numbers), maxHeightMm: null };

  return {
    maxWidthMm: widths.length ? Math.max(...widths) : null,
    maxHeightMm: Math.max(...heights),
  };
}

/**
 * Назва товару в каталозі.
 *
 * Серія додається навмисно: у прайсі є і «LP-5 Queen», і «(LP-5) Queen
 * NEW» у різних лінійках, і без неї в каталозі стояли б два майже
 * однакові рядки без способу їх розрізнити. Але не двічі — у рядків без
 * моделі назвою став сегмент, а він серію вже містить («1 FRAME
 * НЕСТАНДАРТ…» при серії «FRAME»).
 *
 * Фрамуга в назві — єдиний випадок, коли розмір впливає на назву. Два
 * рядки «2 FRAME» відрізняються ТІЛЬКИ нею, а ціна в них однакова: без
 * цієї позначки в каталозі стояли б дві однакові картки за однакову
 * ціну, і покупець не зрозумів би, чим вони різні.
 */
function buildName(title, series, size) {
  const base = series && !title.includes(series) ? `${title} (${series})` : title;
  const transom = /фрамуг/i.test(size) ? ' з фрамугою' : '';
  return `Двері ABWEHR ${base}${transom}`;
}

/**
 * Характеристики товару.
 *
 * Колонки «Технічні характеристики» і «Кольори» в цьому файлі величезні —
 * по кілька тисяч символів суцільним текстом, бо їх зібрано з PDF. Кладемо
 * як є: обрізати на середині речення гірше, ніж лишити довгим, а показує
 * їх картка товару, яка вміє згортати.
 */
function buildSpecs(row) {
  const specs = {};
  const put = (key, value) => {
    const text = clean(value);
    if (text) specs[key] = text;
  };

  put('Серія', row[COL.series]);
  put('Тип', row[COL.segment]);
  put('Призначення', row[COL.purpose]);
  put('Розмір', row[COL.size]);
  put('Зовнішнє покриття', row[COL.outer]);
  put('Внутрішнє покриття', row[COL.inner]);
  put('Кольори', row[COL.colours]);
  put('Характеристики', row[COL.specs]);

  return specs;
}

function parse(fileBuffer) {
  const wb = XLSX.read(fileBuffer, { type: 'buffer' });

  if (!wb.Sheets[CATALOG_SHEET]) {
    throw new Error(
      `У файлі немає аркуша «${CATALOG_SHEET}». Прайс ABWEHR очікується з таблицею позицій саме на ньому.`,
    );
  }

  const grid = XLSX.utils.sheet_to_json(wb.Sheets[CATALOG_SHEET], {
    header: 1,
    blankrows: false,
    defval: null,
  });

  const rows = [];
  const skipped = [];

  // Перший рядок — шапка колонок.
  for (let i = 1; i < grid.length; i += 1) {
    const raw = grid[i];
    if (!raw) continue;

    const price = raw[COL.price];
    const series = clean(raw[COL.series]);

    // Назва товару — модель, а якщо її немає, то тип із сегмента.
    //
    // Чотири останні рядки прайсу («1/2/3 FRAME НЕСТАНДАРТ», комерційні
    // двері) моделі не мають узагалі: постачальник називає їх самим
    // типом, бо це двері під замовлення без готової лінійки. Ціна в них
    // при цьому є, і випадати з каталогу вони не мають — саме на них
    // перша версія цього адаптера й спіткнулась.
    const title = clean(raw[COL.model]) || clean(raw[COL.segment]);

    // Ні назви, ні типу — це не товар, а залишок форматування.
    if (!title) continue;
    if (!isNum(price) || price <= 0) {
      skipped.push({ row: i + 1, title, reason: 'немає ціни' });
      continue;
    }

    const size = clean(raw[COL.size]);
    const { maxWidthMm, maxHeightMm } = parseSize(size);

    // Ключ із моделі, серії та розміру: сама модель не унікальна —
    // одна й та сама лінійка йде в кількох серіях і розмірах, і за
    // самою назвою вони злилися б в один товар.
    const sku = shortenSku(`abwehr:${series}:${title}:${size}`.toLowerCase());

    rows.push({
      sku,
      // Серія в назві навмисно: у прайсі є і «LP-5 Queen», і
      // «(LP-5) Queen NEW» у різних лінійках, і без неї в каталозі
      // стояли б два майже однакові рядки без способу їх розрізнити.
      //
      // Але не двічі: у рядків без моделі назвою став сегмент, а він
      // серію вже містить («1 FRAME НЕСТАНДАРТ…» при серії «FRAME»).
      name: buildName(title, series, size),
      category: 'doors',
      // У прайсі лише вхідні двері — і вуличні, і квартирні. Міжкімнатних
      // у ньому немає взагалі, тож розділ один на всі рядки.
      subcategory: 'entrance',
      costOriginal: price,
      currency: 'UAH',
      priceUnit: 'item',
      maxWidthMm,
      maxHeightMm,
      maxAreaM2: null,
      // Див. заголовок файлу: ціна вже роздрібна.
      markupPercent: 0,
      specs: buildSpecs(raw),
    });
  }

  // Той самий ключ двічі означав би дубль у прайсі. Лишаємо останній —
  // він нижче у файлі, тобто свіжіший.
  const unique = new Map();
  for (const row of rows) unique.set(row.sku, row);

  return {
    rows: [...unique.values()],
    perSheet: { [CATALOG_SHEET]: unique.size },
    captions: {},
    skippedSheets: wb.SheetNames.filter((n) => n !== CATALOG_SHEET),
    skippedRows: skipped,
  };
}

module.exports = { parse, CATALOG_SHEET };

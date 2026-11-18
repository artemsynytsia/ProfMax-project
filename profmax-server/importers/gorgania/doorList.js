// ============================================================
//  importers/gorgania/doorList.js — таблиця дверей за моделями
//
//  Читає обидва аркуші з дверима: «прайс Горганія» й «ЩИТОВІ». Вони
//  однакові за будовою й різняться лише підписом однієї колонки —
//  «Скло» проти «молдинг», тому це один читач із двома описами.
//
//    Модель | Фото | Декор              | Скло         | Полотно | Комплект
//           |      | ПВХ сосна лофт     | біле / чорне |    4990 |     7765
//    БЕСКИД |      | ПВХ чарльстон світ.| біле / чорне |         |
//           |      | ПВХ біле дерево    | біле / чорне |         |
//  збірне полотно  | ПП білий мат       | біле / чорне |    5565 |     8803
//
//  Три речі, на яких тут легко помилитись:
//
//  1) ПІДПИС МОДЕЛІ СТОЇТЬ НЕ НА ПОЧАТКУ СВОГО БЛОКУ. Автор прайсу
//     ставить його візуально по центру — рівно на ОДИН рядок нижче
//     першого рядка блоку. Це не здогад: зсув перевірено на всіх 18
//     блоках справжнього файлу, він скрізь однаковий. Читач, який
//     віддає модель «згори вниз», втратив би перший декор кожної
//     моделі, а це найдорожча позиція блоку.
//
//  2) ЦІНА СТОЇТЬ ЛИШЕ В ПЕРШОМУ РЯДКУ ГРУПИ ДЕКОРІВ і діє на всі
//     рядки під нею до наступного числа. Без протягування з блоку
//     вціліли б два рядки з десяти.
//
//  3) КОЛОНКА МОДЕЛІ — НЕ ЛИШЕ МОДЕЛІ. У ній же лежать «збірне
//     полотно», перелік ширин, висота й примітка «всі декори під
//     замовлення». Кожен такий напис, узятий за модель, породив би
//     товар-привид із чужою ціною.
// ============================================================

const { clean, shortenSku } = require('../shared');
const { pickPrice, findPriceColumns } = require('./cell');

/** Написи в колонці моделі, які моделлю не є. */
const NOT_A_MODEL = /^модель$|^збірне полотно$|^ширина полотна|^висота|^[\d\s,.]+$|під замовлення|плівка:|^погонажні/i;

const WIDTHS_LABEL = /^ширина полотна/i;
// Висота стоїть і окремим рядком («Висота 2000 мм»), і всередині
// довгого підпису ЩИТОВИХ («… / висота полотна 2000 / товщина 37 мм»).
const HEIGHT = /висота\D*(\d{3,4})/i;
const SIZES = /^\d+(\s*,\s*\d+)*$/;
const NOTE = /під замовлення/i;

/**
 * Нижче цього рядка йдуть уже не двері, а короби, лиштва й добори.
 *
 * Заголовок «ПОГОНАЖНІ ВИРОБИ» є лише в основному прайсі; в аркуші
 * ЩИТОВІ погонаж починається просто з рядка плівки. Тому межею
 * вважається перше з двох — інакше блок останньої моделі дотягнувся б
 * до кінця аркуша й забрав собі чужі фотографії.
 */
const SECTION_END = /^погонажні вироби|плівка\s*:/i;

/** Що входить у комплект — беремо зі самої шапки, а не з пам’яті. */
function describeSet(headerText) {
  const inside = /^ко[мп][мп]лект\s*\((.+)\)\s*$/i.exec(clean(headerText));
  return inside ? `Комплект: ${inside[1]}` : 'Комплект';
}

/**
 * Блоки моделей: підпис і межі рядків.
 * Блок починається на рядок ВИЩЕ свого підпису й триває до рядка перед
 * початком наступного.
 */
function findBlocks(grid, meta, from, to) {
  const labels = [];
  for (let r = from; r < to; r++) {
    const text = clean(grid[r]?.[meta.modelCol]);
    if (text && !NOT_A_MODEL.test(text)) labels.push({ row: r, model: text });
  }

  return labels.map((label, i) => ({
    model: label.model,
    labelRow: label.row,
    start: Math.max(label.row - 1, from),
    end: (labels[i + 1] ? labels[i + 1].row - 2 : to - 1),
  }));
}

/**
 * Розміри й примітка з колонки моделі.
 *
 * В основному прайсі вони стоять усередині блоку кожної моделі, а в
 * аркуші ЩИТОВІ — одним рядком над усією таблицею: «ширина полотна
 * 600, 700, 800, 900 / висота полотна 2000 / товщина 37 мм». Тому та
 * сама вибірка робиться двічі: над таблицею — на весь аркуш, і в межах
 * блоку — з правом перекрити спільне значення.
 */
function readSizeSpecs(grid, meta, from, to) {
  const specs = {};

  for (let r = from; r <= to; r++) {
    const text = clean(grid[r]?.[meta.modelCol]);
    if (!text) continue;

    // Ширини й висота трапляються і в одному рядку, і в різних, тому
    // шукаються незалежно одна від одної.
    const widths = WIDTHS_LABEL.test(text) || SIZES.test(text)
      ? text.match(/\d+(\s*,\s*\d+)+/)
      : null;
    if (widths) specs['Ширина полотна (мм)'] = widths[0].replace(/\s*,\s*/g, ', ');

    const height = HEIGHT.exec(text);
    if (height) specs['Висота (мм)'] = height[1];

    if (NOTE.test(text)) specs['Примітка'] = text;
  }

  return specs;
}

/**
 * Ціна групи декорів із протягуванням униз.
 * Непорожнє значення без валідної роздрібної ціни скасовує успадкування:
 * нуль, текст «уточнюйте» або лише гуртова ціна не означають «як вище».
 */
function carryPrice(row, cols, previous) {
  const dealer = cols.dealer === null ? null : row[cols.dealer];
  const retail = cols.retail === null ? null : row[cols.retail];
  const picked = pickPrice(dealer, retail);
  if (picked) return picked;
  return clean(dealer) || clean(retail) ? null : previous;
}

function readDoorList(grid, meta, sheetName, out) {
  const cols = findPriceColumns(grid);
  if (!cols) return;

  const from = cols.headerRow + 2;
  const marker = grid.findIndex((row) => row.some((cell) => SECTION_END.test(clean(cell))));
  const to = marker === -1 ? grid.length : marker;

  const setLabel = describeSet(grid[cols.headerRow + 1]?.[cols.set.dealer ?? cols.set.retail]);

  const kinds = [
    { key: 'blade', cols: cols.blade, label: 'Полотно', suffix: '' },
    { key: 'set', cols: cols.set, label: setLabel, suffix: ' (комплект)' },
  ];

  const blocks = findBlocks(grid, meta, from, to);
  // Те, що стоїть над першим блоком, стосується всього аркуша.
  const sheetSpecs = blocks.length ? readSizeSpecs(grid, meta, from, blocks[0].start - 1) : {};

  for (const block of blocks) {
    const shared = { ...sheetSpecs, ...readSizeSpecs(grid, meta, block.start, block.end) };
    let variant = null;
    let decor = null;
    const price = { blade: null, set: null };

    for (let r = block.start; r <= block.end; r++) {
      const row = grid[r];
      if (!row) continue;

      const variantText = clean(row[meta.variantCol]);
      const decorText = clean(row[meta.decorCol]);
      if (variantText) variant = variantText;
      if (decorText) decor = decorText;

      for (const kind of kinds) {
        price[kind.key] = kind.cols.dealer === null && kind.cols.retail === null
          ? null
          : carryPrice(row, kind.cols, price[kind.key]);
      }

      // Рядок є товаром, якщо в ньому змінилося бодай щось із двох.
      // В аркуші ЩИТОВІ декор займає два рядки, а міняється молдинг:
      // вимога декору в кожному рядку з'їла б половину поєднань.
      // Рядок, порожній в обох колонках, — це підпис моделі або розміри.
      if (!decorText && !variantText) continue;
      if (!decor) continue;

      if (!price.blade && !price.set) {
        out.skip(sheetName, 'ціна відсутня або ≤ 0');
        continue;
      }

      for (const kind of kinds) {
        const picked = price[kind.key];
        if (!picked) continue;

        const specs = {
          ...shared,
          'Модель': block.model,
          'Декор': decor,
          'Комплектація': kind.label,
        };
        if (variant) specs[meta.variantLabel] = variant;

        out.rows.push({
          sheet: sheetName,
          // Скло входить у ключ: «ПЛАЙ З ДЗЕРКАЛОМ» іде в прайсі двома
          // блоками з тими самими декорами — «дзеркало 1 сторона» і
          // «2 сторони». Без скла другий блок затер би перший.
          sku: shortenSku(
            `gorgania/${sheetName}/${block.model}/${decor}/${variant ?? ''}/${kind.key}`.toLowerCase(),
          ),
          name: `${meta.title} ${block.model}${kind.suffix}`,
          category: meta.category,
          subcategory: meta.subcategory,
          costOriginal: picked.cost,
          currency: 'UAH',
          priceUnit: 'item',
          markupPercent: picked.markupPercent,
          specs,
          // Ширини — це перелік доступних розмірів, а не межа розкрою,
          // тому в поля максимумів вони не йдуть.
          maxWidthMm: null,
          maxHeightMm: null,
          maxAreaM2: null,
          photo: { modelRow: block.labelRow, start: block.start, end: block.end },
          sourceRow: r,
        });
      }
    }
  }
}

module.exports = { readDoorList };

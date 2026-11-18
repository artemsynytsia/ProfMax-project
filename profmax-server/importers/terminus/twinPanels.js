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
const { pickPrice, splitDecors, findPanelStarts, isMissing } = require('./cell');

/** Зміщення колонок у межах однієї панелі. */
const COL = { group: 1, decor: 2, glass: 3, dealer: 4, retail: 5 };

/** Написи, що стоять у колонці ФОТО, але моделями не є. */
const NOT_A_MODEL = /^фото$|прайс|колекц|полотна|^погонажні вироби$/i;

/**
 * Нижче цього заголовка йдуть уже не двері, а короби, лиштва й добори —
 * у тій самій розкладці, але це інший розділ каталогу. Заголовок є в
 * усіх п'яти аркушах, проте не завжди в обох панелях, тому рядок його
 * появи шукається по всій сітці, а не в колонці своєї панелі.
 */
const TRIM_MARKER = /^погонажні вироби/i;

function findTrimStart(grid) {
  return grid.findIndex((row) => row.some((cell) => TRIM_MARKER.test(clean(cell))));
}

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

  const trimStart = findTrimStart(grid);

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
      if (groupText && !isMissing(groupText)) group = groupText;

      const glassText = clean(row[start + COL.glass]);
      if (glassText && !isMissing(glassText)) glass = glassText;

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

      const isTrim = trimStart !== -1 && r >= trimStart;

      for (const decor of decors) {
        const specs = { 'Серія': meta.title, 'Модель': model, 'Декор': decor };
        if (group) specs['Категорія покриття'] = group;
        if (glass) specs['Тип скла'] = glass;

        out.rows.push({
          sheet: sheetName,
          sku: shortenSku(`terminus/${sheetName}/${model}/${group ?? ''}/${decor}`.toLowerCase()),
          // Погонаж зветься власним іменем: «Двері LITE Стійка дверного
          // короба» — це не двері, і в каталозі виглядає як помилка.
          // Серія лишається в характеристиках.
          name: isTrim ? model : `${meta.title} ${model}`,
          category: meta.category,
          subcategory: isTrim ? 'frames' : meta.subcategory,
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

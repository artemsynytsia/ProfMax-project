// ============================================================
//  importers/gorgania/trim.js — короби, лиштва, добори, плінтус
//
//  Хвіст обох аркушів із дверима. Товари згруповані за типом плівки, і
//  кожна група має власну шапку цін:
//
//    ПВХ плівка: сосна лофт, біле дерево, дуб шато, …
//                                     | Роздріб стійка | Роздріб комплект
//    Коробочний брус 80*2060          |            780 |             1950
//    Лиштва 30 (80*30*2150)           |            330 |              825
//                                     | Роздріб стійка
//    Добірна дошка 100*2060 / стійка  |            340
//
//  Шапка змінюється ПОСЕРЕД групи: короби й лиштва продаються і
//  стійками, і комплектами на отвір, а добори з плінтусом — лише
//  стійками. Читач, який візьме колонки один раз згори, припише
//  доборам комплектні ціни коробів.
//
//  Окремий випадок — «з'єднання для доборів БЕЗ ПОКРИТТЯ». Воно стоїть
//  усередині кожної групи плівки, але плівки на ньому немає, і ціна в
//  усіх трьох групах однакова: 66. Приписати йому «Покриття: ПВХ
//  плівка» означало б продавати те, чого не існує.
// ============================================================

const { clean, shortenSku } = require('../shared');
const { pickPrice, readTrimHeader } = require('./cell');

/** «ПВХ плівка: сосна лофт, біле дерево, …» — заголовок групи. */
const COVERAGE = /^(.+?плівка)\s*:\s*(.*)$/i;

/** Товар, на який плівка не наноситься взагалі. */
const UNCOATED = /без покриття/i;

/** Заголовок розділу — не товар. */
const SECTION = /^погонажні вироби/i;

function readTrim(grid, meta, sheetName, out) {
  let cols = null;
  let coverage = null;

  for (let r = 0; r < grid.length; r++) {
    const row = grid[r];
    if (!row) continue;

    const header = readTrimHeader(row);
    if (header) { cols = header; continue; }

    const name = clean(row[meta.nameCol]);
    if (!name || SECTION.test(name)) continue;

    const group = COVERAGE.exec(name);
    if (group) {
      // Нова група перебиває попередню цілком: колонки в неї свої й
      // ідуть окремою шапкою нижче.
      coverage = { type: clean(group[1]), decors: clean(group[2]) };
      cols = null;
      continue;
    }

    // Доки шапки погонажу не було, ми ще в дверях — там свої читачі.
    if (!cols) continue;

    const kinds = [
      { key: 'post', cols: cols.post, label: 'Стійка', suffix: '' },
      { key: 'set', cols: cols.set, label: 'Комплект', suffix: ' (комплект)' },
    ];

    const picked = kinds.map((kind) => ({
      ...kind,
      price: kind.cols.dealer === null && kind.cols.retail === null
        ? null
        : pickPrice(row[kind.cols.dealer], row[kind.cols.retail]),
    }));

    if (!picked.some((kind) => kind.price)) {
      out.skip(sheetName, 'ціна відсутня або ≤ 0');
      continue;
    }

    const uncoated = UNCOATED.test(name);

    for (const kind of picked) {
      if (!kind.price) continue;

      const specs = { 'Назва': name, 'Комплектація': kind.label };
      if (coverage && !uncoated) {
        specs['Покриття'] = coverage.type;
        if (coverage.decors) specs['Декори'] = coverage.decors;
      }

      out.rows.push({
        sheet: sheetName,
        // Непокритий товар свідомо НЕ несе групи в ключі: він той самий
        // у всіх трьох блоках, з тією самою ціною, і три ключі зробили
        // б із нього три однакові позиції в каталозі.
        sku: shortenSku(
          `gorgania/${sheetName}/погонаж/${uncoated ? '' : coverage?.type ?? ''}/${name}/${kind.key}`.toLowerCase(),
        ),
        name: `${name}${kind.suffix}`,
        category: meta.category,
        subcategory: meta.subcategory,
        costOriginal: kind.price.cost,
        currency: 'UAH',
        priceUnit: 'item',
        markupPercent: kind.price.markupPercent,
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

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
  // Рядок, де стоїть НАЗВА моделі, а не поточний: усі декори під нею
  // дивляться на одне фото. Інакше кожен декор став би окремою моделлю,
  // і охоплення фото рахувалося б від вигаданої кількості.
  let modelRow = -1;
  let subcategory = meta.subcategory;

  for (let r = 0; r < grid.length; r++) {
    const row = grid[r];
    const label = clean(row[meta.modelCol]);

    if (label && TRIM_MARKER.test(label)) {
      // Далі йде погонаж: короби, лиштва, добори
      subcategory = 'frames';
      model = null;
      modelRow = -1;
      continue;
    }

    if (label && !NOT_A_MODEL.test(label)) {
      model = label;
      modelRow = r;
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
        // Погонаж зветься власним іменем, без «Двері CLASSIC» попереду
        name: subcategory === 'frames' ? model : `${meta.title} ${model}`,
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
        photo: { modelRow, panelCol: 0 },
        sourceRow: r,
      });
    }
  }
}

module.exports = { readDecorList };

// ============================================================
//  importers/gorgania/cell.js — правила читання окремих клітинок
//
//  Те, що однакове в усіх аркушах Gorgania: яку з цінових колонок
//  брати й де вони взагалі стоять.
//
//  Колонки шукаються ЗА ТЕКСТОМ ШАПКИ, а не за номером, і це не
//  надмірність. Постачальник розсилає той самий прайс двома нарізками:
//  повною, де є і «Гурт», і «Роздріб», та роздрібною, де гуртових
//  колонок просто немає й «Роздріб» з’їжджає з колонки 10 на 6. Номери
//  колонок зробили б із цих двох файлів два різні адаптери.
// ============================================================

const { clean, isNum } = require('../shared');

/**
 * Яку ціну брати.
 *
 * Собівартість — колонка «Гурт». Якщо її немає, береться «Роздріб».
 *
 * Обидві гілки віддають markupPercent: null, тобто товар іде за
 * націнкою СВОЄЇ КАТЕГОРІЇ.
 *
 * Для роздрібної гілки тут стояв 0 — з міркування «націнка
 * постачальника вже сидить у роздробі, накручувати вдруге не можна».
 * Міркування хибне: постачальник від цих самих цін дає знижку, тобто
 * його «роздріб» це прайс, а не кінцева ціна покупця. З нулем магазин
 * продавав би рівно за ціною постачальника, без жодної маржі.
 *
 * Друге, гірше: власна націнка товару сильніша за категорію, тож нуль
 * робив такі позиції глухими до змін у панелі — менеджер ставив 70% і
 * не розумів, чому ціни не рухаються.
 *
 * Те саме правило, що в Terminus, і з тієї самої причини.
 */
function pickPrice(dealer, retail) {
  if (isNum(dealer) && dealer > 0) return { cost: dealer, markupPercent: null };
  if (isNum(retail) && retail > 0) return { cost: retail, markupPercent: null };
  return null;
}

/** «Ціна, грн/шт Гурт» — початок цінової смуги; далі в ній свої колонки. */
const BAND = /^ціна.*(гурт|роздріб)/i;

/**
 * Полотно й комплект. «Копмлект» — не помилка розпізнавання, а описка
 * в самому прайсі, і вона стоїть в усіх аркушах обох файлів. Виправляти
 * її нікому, тому читаємо обидва написання.
 */
const BLADE = /^полотно$/i;
const SET = /^ко[мп][мп]лект/i;

/**
 * Де в аркуші стоять ціни.
 *
 * Шапка дворядкова: у верхньому рядку смуги («Гурт», «Роздріб»), у
 * нижньому — колонки всередині кожної смуги. Смуга триває до початку
 * наступної, тому «Полотно» шукається лише в її межах: інакше перша ж
 * смуга забрала б собі колонки другої.
 *
 * Повертає null, якщо цінової шапки немає — це не аркуш із товарами.
 */
function findPriceColumns(grid) {
  for (let r = 0; r < grid.length; r++) {
    const bands = [];
    grid[r].forEach((cellValue, col) => {
      const text = clean(cellValue);
      if (!BAND.test(text)) return;
      bands.push({ kind: /гурт/i.test(text) ? 'dealer' : 'retail', col });
    });
    if (!bands.length) continue;

    const sub = grid[r + 1] ?? [];
    const blade = { dealer: null, retail: null };
    const set = { dealer: null, retail: null };

    bands.forEach((band, i) => {
      const until = bands[i + 1]?.col ?? sub.length;
      for (let col = band.col; col < until; col++) {
        const text = clean(sub[col]);
        if (BLADE.test(text)) blade[band.kind] = col;
        else if (SET.test(text)) set[band.kind] = col;
      }
    });

    return { headerRow: r, blade, set };
  }
  return null;
}

/**
 * Шапка блоку погонажу: «Гурт стійка | Гурт комплект | Роздріб стійка».
 *
 * Стійка — це одна деталь, комплект — уп’ятеро дорожчий набір на отвір.
 * Блоки доборів і плінтуса продаються лише стійками, і комплектної
 * колонки в їхній шапці немає зовсім.
 */
const TRIM = /^(гурт|роздріб)\s+(стійка|комплект)$/i;

function readTrimHeader(row) {
  const post = { dealer: null, retail: null };
  const set = { dealer: null, retail: null };
  let found = false;

  (row ?? []).forEach((cellValue, col) => {
    const match = TRIM.exec(clean(cellValue));
    if (!match) return;
    found = true;
    const kind = /гурт/i.test(match[1]) ? 'dealer' : 'retail';
    (/стійка/i.test(match[2]) ? post : set)[kind] = col;
  });

  return found ? { post, set } : null;
}

module.exports = { pickPrice, findPriceColumns, readTrimHeader };

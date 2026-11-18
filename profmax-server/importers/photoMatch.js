// ============================================================
//  importers/photoMatch.js — прив'язка зображень до товарів
//
//  Зображення в .xlsx не належать клітинці: вони плавають ПОВЕРХ аркуша
//  й мають лише координати «рядок / колонка». Тому єдине, що можна
//  зробити чесно, — зіставити фото з рядком, над яким воно висить.
//
//  Працює для двох випадків одразу, і саме тому окремий файл із фото
//  не потребує іншого коду:
//
//  1) ФОТО В ПРАЙСІ — картинка стоїть навпроти рядка товару. Беремо той
//     товар, чий рядок найближчий до якоря зображення.
//
//  2) ОКРЕМИЙ ФАЙЛ ІЗ ПІДПИСАМИ — аркуш, де в клітинці стоїть код або
//     назва («Ln 0-23», «ПРЕСТИЖ 36»), а поруч фото. Тоді прив'язка йде
//     не за рядком, а за самим підписом: він зустрічається в
//     характеристиках товару.
//
//  Другий шлях надійніший, бо не залежить від того, чи не з'їхала
//  картинка на рядок вище. Тому він має пріоритет.
// ============================================================

const ROW_TOLERANCE = 3;

const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[«»"'`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Витягує з рядка всі значення, за якими його можна впізнати:
 * назва, система, тканина, тип, серія — усе, що менеджер міг написати
 * підписом до фото.
 */
function identifiers(row) {
  const out = new Set();
  if (row.name) out.add(norm(row.name));
  for (const [key, value] of Object.entries(row.specs ?? {})) {
    if (/^(система|тканина|тип|серія|модель|колір)$/i.test(key)) out.add(norm(value));
  }
  out.delete('');
  return out;
}

/**
 * Головна функція. Отримує розібрані рядки прайсу й зображення з файлу,
 * повертає Map<sku, imageBuffer>.
 *
 * captionsBySheet — необов'язкове: { [аркуш]: [{ row, text }] }, тобто
 * текстові клітинки з їхніми рядками. Потрібне для випадку 2.
 */
function matchPhotos(rows, imagesBySheet, captionsBySheet = {}) {
  const result = new Map();
  if (!imagesBySheet || !Object.keys(imagesBySheet).length) return result;

  // Товари групуємо за аркушем, з якого прийшли: sku починається з
  // valko/<аркуш>/…, і це єдине, що пов'язує рядок з його аркушем
  const rowsBySheet = {};
  for (const row of rows) {
    const sheet = String(row.sku).split('/')[1] ?? '';
    (rowsBySheet[sheet] ??= []).push(row);
  }

  const findSheetRows = (sheetName) => {
    const key = norm(sheetName);
    const hit = Object.keys(rowsBySheet).find((s) => norm(s) === key);
    return hit ? rowsBySheet[hit] : [];
  };

  for (const [sheetName, images] of Object.entries(imagesBySheet)) {
    const sheetRows = findSheetRows(sheetName);
    if (!sheetRows.length) continue;

    const captions = captionsBySheet[sheetName] ?? [];

    for (const image of images) {
      // ── Шлях 2: підпис поруч із фото ──
      const nearby = captions
        .filter((c) => Math.abs(c.row - image.row) <= ROW_TOLERANCE)
        .map((c) => norm(c.text))
        .filter(Boolean);

      let target = null;
      if (nearby.length) {
        target = sheetRows.find((r) => {
          const ids = identifiers(r);
          return nearby.some((n) => ids.has(n) || [...ids].some((id) => id && n.includes(id)));
        });
      }

      // ── Шлях 1: найближчий за рядком ──
      // Свідомо не беремо найближчий «за будь-яку ціну»: зображення на
      // початку аркуша — це логотипи й схеми, а не товар. Якщо жоден
      // товар не стоїть поруч, краще лишити його без фото.
      if (!target) {
        let best = null;
        let bestDist = Infinity;
        for (const r of sheetRows) {
          if (r.sourceRow === undefined) continue;
          const dist = Math.abs(r.sourceRow - image.row);
          if (dist < bestDist) { bestDist = dist; best = r; }
        }
        if (best && bestDist <= ROW_TOLERANCE) target = best;
      }

      if (target && !result.has(target.sku)) {
        result.set(target.sku, image);
      }
    }
  }

  return result;
}

module.exports = { matchPhotos, identifiers, norm };

// ============================================================
//  routes/openingSize.js — розміри, які клієнт увів сам
//
//  Виділено окремо з тієї ж причини, що й orderItems.js: саме тут
//  вирішується, чи заявка поїде в заміри, чи одразу в монтаж. Помилка
//  тут не видна оком — заявка створюється, просто не в тому списку.
//
//  Головне правило: РОЗМІР ЦЕ ПАРА. Одна сторона без другої — не
//  половина розміру, а недописане поле, і мовчки прийняти його не
//  можна: монтажник приїхав би з вікном, вигаданим наполовину.
//  Тому тут три різні відповіді, а не дві:
//
//    null          — розмірів немає зовсім, клієнт натиснув «Пропустити»
//    { width, height } — обидві сторони на місці
//    INVALID_SIZE  — щось введено, але парою це не є; заявку слід
//                    відхилити з поясненням, а не тихо знеструмити крок
// ============================================================

/** Відповідь «введене розміром не є». Окремий обʼєкт, щоб його не
    можна було сплутати з null через ==. */
const INVALID_SIZE = Object.freeze({ invalid: true });

/**
 * Межі в міліметрах.
 *
 * Нижня — 300, а не 100: вікон і дверей вужчих за 30 см не буває, зате
 * «120 на 140» люди пишуть постійно, маючи на увазі сантиметри. Зі
 * стелею 100 таке проходило б як розмір поштової скриньки, і монтажник
 * дізнався б про це вже на місці.
 *
 * Певності це не дає — «300» теж можна ввести в сантиметрах, — але
 * відсікає найчастіший випадок. Решту ловить менеджер під час дзвінка.
 *
 * Верхня — 10000: далі йде зайвий нуль, а не отвір.
 */
const MIN_MM = 300;
const MAX_MM = 10000;

/** Порожнє поле й відсутнє поле — це те саме: клієнт його не заповнив. */
const isBlank = (value) => value === undefined || value === null || String(value).trim() === '';

function parseSide(value) {
  // Кома як десятковий роздільник тут не потрібна — міліметри цілі, —
  // але «1 200» з пробілом людина пише часто, і відкидати таке було б
  // причепливістю.
  const digits = String(value).replace(/\s/g, '');
  if (!/^\d+$/.test(digits)) return null;

  const mm = Number(digits);
  if (!Number.isInteger(mm) || mm < MIN_MM || mm > MAX_MM) return null;
  return mm;
}

/**
 * Зводить тіло запиту до пари сторін у міліметрах.
 *
 * @param {{width_mm?: unknown, height_mm?: unknown}} body
 * @returns {null | {width: number, height: number} | typeof INVALID_SIZE}
 */
function normalizeSize(body) {
  const rawWidth  = body?.width_mm;
  const rawHeight = body?.height_mm;

  if (isBlank(rawWidth) && isBlank(rawHeight)) return null;

  const width  = isBlank(rawWidth)  ? null : parseSide(rawWidth);
  const height = isBlank(rawHeight) ? null : parseSide(rawHeight);

  if (width === null || height === null) return INVALID_SIZE;
  return { width, height };
}

module.exports = { normalizeSize, INVALID_SIZE, MIN_MM, MAX_MM };

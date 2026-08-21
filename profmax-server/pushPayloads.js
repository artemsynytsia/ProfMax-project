// ============================================================
//  pushPayloads.js — тексти push-сповіщень
//
//  Виділено окремо від push.js з двох причин. По-перше, це єдине місце
//  в надсиланні, яке можна перевірити тестом, не піднімаючи ні бази, ні
//  браузера. По-друге, сповіщення — це текст, який людина читає на
//  замкненому екрані, і правлять його частіше, ніж механіку доставки.
//
//  Тримаємо коротко: Chrome на телефоні показує близько двох рядків, а
//  решту ховає. Усе, що не вміщається, людина однаково побачить у
//  панелі, куди веде клік.
// ============================================================

/** Стеля тексту сповіщення: далі його все одно обріже сам браузер. */
const MAX_BODY = 120;

/** Скільки лишаємо адресі, щоб ім'я та решта речення точно вміщались. */
const MAX_ADDRESS = 64;

const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();

/** Обрізає по межі слова — обірване посеред слова читається як збій. */
function shorten(text, limit) {
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > limit * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/**
 * Нова заявка на замір — сповіщення для менеджерів.
 *
 * Ім'я й адреса тут не прикраса: менеджер вирішує, брати телефон зараз
 * чи потім, саме за ними. Тому обидва в тілі, а не в заголовку.
 */
function measurementCreated({ customerName, address, itemsCount = 0 } = {}) {
  const name = clean(customerName) || 'Гість';
  const place = shorten(clean(address), MAX_ADDRESS);

  // Кожна частина додається лише за наявності: порожня адреса інакше
  // лишала б у тексті висячу кому, а нульова кількість — «0 товарів».
  const parts = [name];
  if (place) parts.push(place);
  if (itemsCount > 0) parts.push(`товарів: ${itemsCount}`);

  return {
    title: 'Нова заявка на замір',
    body: shorten(parts.join(' · '), MAX_BODY),
    url: '/manager',
    // Мітка своя. У service worker сповіщення показуються з renotify, і
    // однакова мітка означає ЗАМІНУ попереднього: нова заявка тихо
    // стирала б непрочитане сповіщення з чату, і навпаки.
    tag: 'profmax-measurement',
  };
}

/**
 * Клієнт указав розміри сам — це вже не замір, а монтаж.
 *
 * Мітка окрема від заміру навмисно: два різні списки в панелі, і
 * спільна мітка означала б, що заявка на монтаж стирає з екрана
 * непрочитане сповіщення про замір.
 *
 * Розміри в тілі, бо саме вони відрізняють це сповіщення від заміру:
 * без них менеджер не зрозуміє, чому їхати міряти не треба.
 */
function installationCreated({ customerName, address, width, height } = {}) {
  const name = clean(customerName) || 'Гість';
  const place = shorten(clean(address), MAX_ADDRESS);

  const parts = [name];
  if (place) parts.push(place);
  if (width > 0 && height > 0) parts.push(`${width}×${height} мм`);

  return {
    title: 'Нова заявка на монтаж',
    body: shorten(parts.join(' · '), MAX_BODY),
    url: '/manager',
    tag: 'profmax-installation',
  };
}

module.exports = { measurementCreated, installationCreated, MAX_BODY };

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

/**
 * Гроші людською мовою.
 *
 * NUMERIC приїжджає з `pg` рядком («8700.00»), тому спершу Number:
 * інакше toLocaleString відпрацював би на рядку й лишив копійки, яких
 * у сповіщенні ніхто не читає.
 */
const money = (value) => `${Math.round(Number(value)).toLocaleString('uk-UA')} ₴`;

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

/**
 * Час візиту людською мовою.
 *
 * У push немає інтерфейсу, який знав би мову, тож форматує сервер —
 * українською, як і решта текстів тут. Зона Europe/Kyiv задана явно:
 * сервер може стояти будь-де, а година візиту стосується Чернівців, і
 * зсув на дві години зробив би сповіщення прямою дезінформацією.
 */
function formatVisit(iso) {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  try {
    return at.toLocaleString('uk-UA', {
      timeZone: 'Europe/Kyiv',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    // Збірка Node без повної ICU — краще ISO, ніж порожнє місце.
    return at.toISOString().slice(0, 16).replace('T', ' ');
  }
}

/**
 * Зміна в заявці — сповіщення КЛІЄНТОВІ.
 *
 * Тост у застосунку бачить лише той, хто дивиться в екран. Push
 * потрібен рівно для протилежного випадку, і саме про ці чотири події
 * клієнт питає найчастіше: «підтвердили?», «хто приїде?», «коли?»,
 * «як платити?».
 *
 * Текст складає СЕРВЕР, на відміну від тоста: у push немає інтерфейсу,
 * який знав би мову, тож беремо мову застосунку за замовчуванням.
 *
 * Мітка одна на всі зміни заявки: нове сповіщення про ту саму заявку
 * заміщує попереднє. Чотири картки поспіль про одне замовлення — це
 * шум, а важлива з них завжди остання.
 */
function requestUpdated({ action, workerName, scheduledAt, paymentSystem, goods, service } = {}) {
  let body;

  if (action === 'confirm') {
    body = 'Заявку прийнято в роботу';
  } else if (action === 'worker') {
    body = clean(workerName) ? `Майстер: ${clean(workerName)}` : 'Призначено майстра';
  } else if (action === 'schedule') {
    body = scheduledAt ? `Час візиту: ${formatVisit(scheduledAt)}` : 'Призначено час візиту';
  } else if (action === 'quote') {
    // Сума — головне, чого клієнт чекає після заміру, тож вона в тілі
    // повідомлення, а не ховається за «щось змінилося».
    //
    // Монтаж окремим доданком, а не однією сумою: питання завжди
    // «скільки вироби і скільки робота», і злите число цю відповідь
    // ховає.
    const parts = [];
    if (goods !== null && goods !== undefined) parts.push(`вироби ${money(goods)}`);
    if (service !== null && service !== undefined) parts.push(`монтаж ${money(service)}`);
    body = parts.length ? `Прорахунок: ${parts.join(', ')}` : 'Прорахунок готовий';
  } else if (action === 'sizes') {
    // Самих чисел у тілі немає навмисно: у кожного виробу свій набір
    // характеристик, і рядок «1180×1420, вал 45, короб 165» на
    // замкненому екрані обрізається на півслові. Важливо, що вони
    // з'явилися, — читають їх у картці.
    body = 'Розміри зняті на місці';
  } else if (action === 'in_production') {
    // Строк у самому тексті: «у виробництві» без нього породжує
    // питання «і скільки чекати?», з яким клієнт іде в чат.
    body = 'Замовлення у виробництві. Виготовлення триває до двох тижнів';
  } else if (action === 'ready') {
    body = 'Замовлення готове';
  } else if (action === 'delivered') {
    body = 'Замовлення закрито. Дякуємо!';
  } else if (action === 'cancelled') {
    body = 'Замовлення скасовано';
  } else {
    body = paymentSystem === 'cash' ? 'Оплата: готівка' : 'Оплата: онлайн';
  }

  return {
    title: 'ProfMax — ваше замовлення',
    body: shorten(body, MAX_BODY),
    url: '/cart',
    tag: 'profmax-request',
  };
}

/**
 * Майстер зрушив замовлення.
 *
 * Один текст на двох адресатів — клієнта й менеджера. Це не
 * недогляд: подія та сама, і формулювати її двічі означало б завести
 * два тексти, які розійдуться з першої ж правки. «Майстер виїхав»
 * однаково правдиве для обох.
 *
 * Мітка спільна з рештою змін заявки: важлива завжди остання, а
 * чотири картки поспіль про одне замовлення — це шум.
 */
function workerMoved(kind) {
  const BODY = {
    measure_on_way: 'Майстер виїхав на замір',
    measure_done: 'Заміри зняті',
    install_on_way: 'Майстер виїхав на монтаж',
    install_done: 'Монтаж завершено',
  };

  return {
    title: 'ProfMax — ваше замовлення',
    body: shorten(BODY[kind] || 'Замовлення оновлено', MAX_BODY),
    url: '/cart',
    tag: 'profmax-request',
  };
}

/**
 * Нагадування майстрові за дві години до виїзду.
 *
 * Адреса в тілі важливіша за час: час людина щойно прочитала в
 * заголовку, а поїхати їй треба саме туди.
 */
function visitReminder({ scheduled_at, address, is_installation } = {}) {
  const what = is_installation ? 'монтаж' : 'замір';
  return {
    title: `Через дві години ${what}`,
    body: [formatVisit(scheduled_at), shorten(address || '', 80)].filter(Boolean).join(' · '),
    url: '/worker',
    tag: 'profmax-visit-reminder',
  };
}

module.exports = {
  measurementCreated,
  installationCreated,
  requestUpdated,
  workerMoved,
  visitReminder,
  MAX_BODY,
};

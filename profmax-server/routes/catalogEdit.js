// ============================================================
//  routes/catalogEdit.js — ручна правка товару в каталозі
//
//  Правка застосовується до ГРУПИ, а не до одного рядка. У каталозі
//  одна картка — це `DISTINCT ON (name, image_url)` над кількома
//  десятками рядків product (див. catalogQuery.js). Перейменування
//  представника розвалило б групу навпіл: одна картка з новою назвою і
//  вісімнадцять зі старою.
//
//  Ціни тут теж немає в тому вигляді, у якому її ввели. sale_price
//  рахує тригер recalc_sale_price із собівартості й націнки, і будь-яке
//  число, записане в цю колонку напряму, живе рівно до наступної зміни
//  курсу або прайсу. Тому правка ціни рахує НАЦІНКУ назад.
// ============================================================

/**
 * Стеля націнки.
 *
 * Не наша вигадка: колонка product.markup_percent має тип NUMERIC(5,2),
 * тобто більше за 999.99 в неї фізично не влізе. Без цієї перевірки
 * менеджер, який вписав завелику ціну, отримував би «numeric field
 * overflow» — тобто 500-ту замість пояснення.
 */
const MAX_MARKUP = 999.99;

const FIELDS = new Set(['name', 'price', 'photo', 'extra']);

/**
 * Ключі extra, які правити не можна.
 *
 * subcategory — не характеристика товару, а навігація каталогу: саме за
 * ним фільтрує `pc.extra->>'subcategory' ILIKE $n`. Прибрати його
 * означає прибрати товар із підкатегорії, тобто зробити його
 * недосяжним, не чіпаючи жодного видимого поля.
 */
const PROTECTED_EXTRA_KEYS = new Set(['subcategory']);

/** Найдорожча ціна, яку ще можна виразити націнкою від цієї собівартості. */
function maxPriceFor(cost) {
  // Товар без діючого постачальника не має собівартості, від якої рахувати:
  // ділення на 0 чи від'ємну/нечислову собівартість дало б безглузду межу
  // замість зрозумілої відмови.
  if (!Number.isFinite(cost) || cost <= 0) return null;
  // Вниз, а не за правилами: округлення вгору дало б ціну, яку функція
  // назвала допустимою, а база наступним рядком відхилила б.
  return Math.floor(cost * (1 + MAX_MARKUP / 100) * 100) / 100;
}

/** Націнка у відсотках, за якої recalc_sale_price дасть саме цю ціну. */
function markupFromPrice(price, cost) {
  // Без собівартості (0, від'ємна чи нечислова — товар без постачальника)
  // ділення дало б Infinity/NaN, яке дійшло б до NUMERIC(5,2) сирою
  // помилкою бази замість пояснення менеджеру.
  if (!Number.isFinite(cost) || cost <= 0) return null;
  // До сотих — рівно стільки тримає NUMERIC(5,2). Через це округлення
  // ціна може розійтися із заданою на копійку, тому ендпоїнт віддає
  // sale_price, перечитаний із бази, а не те число, яке ввели.
  return Math.round((price / cost - 1) * 10000) / 100;
}

/** Розбір тіла PATCH. Повертає або { error }, або готову правку. */
function normalizeEdit(body) {
  const field = String(body?.field ?? '');
  if (!FIELDS.has(field)) return { error: 'Невідоме поле для правки' };

  const rawName = body?.group?.name;
  if (typeof rawName !== 'string' || !rawName.trim()) {
    return { error: 'Не вказано, який товар правимо' };
  }

  // null і '' — той самий «без фото», яким групує каталог
  // (COALESCE(image_url, '')). Якби ми лишили null, запит не знайшов би
  // жодного рядка й правка тихо не сталася б.
  const rawImage = body?.group?.imageUrl;
  const group = {
    name: rawName,
    imageUrl: rawImage === null || rawImage === undefined ? '' : String(rawImage),
  };

  if (field === 'name') {
    // Пробіли схлопуються так само, як у clean() імпортера: інакше
    // «ПК-01» і «ПК-01 » стануть різними групами.
    const value = String(body?.value ?? '').replace(/\s+/g, ' ').trim();
    if (!value) return { error: 'Назва не може бути порожньою' };
    if (value.length > 255) return { error: 'Назва задовга — максимум 255 символів' };
    return { group, field, value };
  }

  if (field === 'price') {
    const value = Number(body?.value);
    if (!Number.isFinite(value) || value <= 0) {
      return { error: 'Ціна має бути додатним числом' };
    }
    return { group, field, value };
  }

  if (field === 'extra') {
    const key = String(body?.key ?? '').trim();
    if (!key) return { error: 'Не вказано, яку характеристику правимо' };
    if (PROTECTED_EXTRA_KEYS.has(key)) {
      return { error: 'Підкатегорію змінити не можна: за нею працює навігація каталогу' };
    }
    const value = body?.value === null || body?.value === undefined ? null : String(body.value).trim();
    return { group, field, key, value };
  }

  // photo — саме зображення приходить окремим полем форми, у тілі його немає.
  // remove: 'true' поруч із true — тому, що це поле може прийти й у
  // multipart-запиті (видалення без нового файла), а там усі текстові поля
  // форми доходять рядками, так само як confirmEdits у priceImport.js.
  const remove = body?.remove === true || body?.remove === 'true';
  return { group, field, remove };
}

/** Новий вміст extra після правки одного ключа. */
function applyExtra(current, key, value) {
  const next = { ...(current ?? {}) };

  // Порожнє значення означає «прибрати характеристику»: окрема кнопка
  // видалення поруч із полем вводу дублювала б той самий намір.
  if (value === null || value === '') delete next[key];
  else next[key] = value;

  // Пояс поверх шлейок: normalizeEdit уже не пускає subcategory в key,
  // але відновлюємо його й тут — втратити його означає прибрати товар
  // із навігації, і ціна помилки надто висока для одного захисту.
  if (current?.subcategory !== undefined) next.subcategory = current.subcategory;

  return next;
}

module.exports = {
  MAX_MARKUP,
  maxPriceFor,
  markupFromPrice,
  normalizeEdit,
  applyExtra,
};

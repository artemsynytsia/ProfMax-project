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

/** Стеля ціни товару, заведеного руками. */
const MAX_MANUAL_PRICE = 9999999.99;

/** Довжина поля name у базі — довше просто не влізе. */
const MAX_NAME = 200;

/**
 * Перевірка даних нового товару, заведеного менеджером руками.
 *
 * Повертає або { error }, або готові до запису поля.
 *
 * ЧОМУ ЦІНА ТУТ ЗВИЧАЙНЕ ЧИСЛО, а в правці — націнка. Ціна товару з
 * прайсу рахується від собівартості постачальника, тож правити її можна
 * лише через націнку. У товару, заведеного руками, постачальника немає
 * за визначенням: рахувати нема від чого, і ціна стає тим, що сказала
 * людина. Саме заради цього в базі й з'явився прапорець is_manual —
 * інакше найближчий перерахунок стер би її в NULL (див. міграцію 018).
 *
 * Порожні поля відкидаємо тут, а не покладаємось на NOT NULL у базі:
 * помилка бази прийшла б у вигляді «null value in column "name"
 * violates not-null constraint», і показувати таке людині означає
 * визнати, що ми не подумали про порожню форму.
 */
function normalizeNewProduct(body = {}) {
  const name = String(body.name ?? '').trim();
  if (!name) return { error: 'Вкажіть назву товару' };
  if (name.length > MAX_NAME) {
    return { error: `Назва задовга: до ${MAX_NAME} символів` };
  }

  const categoryType = String(body.categoryType ?? '').trim();
  if (!categoryType) return { error: 'Оберіть розділ каталогу' };

  // Кома як роздільник дробової частини: людина вводить «1 250,50», і
  // Number() на такому рядку дає NaN. Пробіли всередині — теж звичний
  // спосіб відділяти тисячі.
  const rawPrice = String(body.price ?? '').replace(/\s/g, '').replace(',', '.');
  const price = Number(rawPrice);
  if (!Number.isFinite(price) || price <= 0) {
    return { error: 'Вкажіть ціну числом, більшим за нуль' };
  }
  if (price > MAX_MANUAL_PRICE) {
    return { error: `Ціна не може бути більшою за ${MAX_MANUAL_PRICE.toLocaleString('uk-UA')} ₴` };
  }

  const description = String(body.description ?? '').trim() || null;

  // Одиниця виміру впливає на те, як рахується позиція в замовленні,
  // тож чуже значення сюди пускати не можна.
  const unit = String(body.priceUnit ?? 'item').trim();
  const priceUnit = ['item', 'm2', 'm'].includes(unit) ? unit : 'item';

  let extra = {};
  if (body.extra !== undefined && body.extra !== null && body.extra !== '') {
    const raw = typeof body.extra === 'string' ? safeParse(body.extra) : body.extra;
    if (raw === undefined) return { error: 'Пошкоджені характеристики' };
    if (typeof raw !== 'object' || Array.isArray(raw)) {
      return { error: 'Характеристики мають бути парами «назва — значення»' };
    }
    for (const [key, value] of Object.entries(raw)) {
      const k = String(key).trim();
      const v = String(value ?? '').trim();
      // Порожні пари просто пропускаємо: у формі лишився незаповнений
      // рядок, і це не помилка людини, а звичайний спосіб передумати.
      if (!k || !v) continue;
      if (PROTECTED_EXTRA_KEYS.has(k)) {
        return { error: `Характеристику «${k}» задає каталог, її не можна вписати руками` };
      }
      extra[k] = v;
    }
  }

  return { name, categoryType, price: Math.round(price * 100) / 100, description, priceUnit, extra };
}

/** JSON.parse, що не кидає: пошкоджений рядок дає undefined. */
function safeParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

module.exports = {
  MAX_MARKUP,
  MAX_MANUAL_PRICE,
  maxPriceFor,
  markupFromPrice,
  normalizeEdit,
  normalizeNewProduct,
  applyExtra,
};

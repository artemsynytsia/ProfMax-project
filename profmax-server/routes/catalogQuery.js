// ============================================================
//  routes/catalogQuery.js — побудова запиту каталогу
//
//  Винесено з products.js окремо, бо тут легко зробити помилку, яку не
//  видно оком: у цьому запиті вже жив баг, коли підрахунок для пагінації
//  отримував інший набір параметрів, ніж сам запит, і каталог падав від
//  будь-якого фільтра. Тепер обидва набори будуються поруч і перевіряються
//  тестом.
//
//  ГРУПУВАННЯ. Один товар у каталозі — це одна модель, а не кожен її
//  декор. Після імпорту Terminus у базі 2351 позиція за 228 назвами: 19
//  карток «ПК-01» поспіль з тим самим фото не показують асортименту, вони
//  його ховають.
//
//  Згортання робиться ТУТ, а не при імпорті: «ПК-01» у категорії покриття
//  «Кат.1» коштує 2640, у «Кат.3» — 3190. Якби згортав адаптер, ця
//  різниця зникла б із бази, і замовлення з дорогим декором рахувалося б
//  за найдешевшим.
//
//  Фільтри застосовуються ДО групування. Тому фільтр за декором звужує
//  групу, і показана ціна — найдешевша серед відібраних варіантів, а не
//  серед усіх.
// ============================================================

/** Поля, які віддає каталог. Однакові в обох гілках запиту. */
const COLUMNS = `
        p.id,
        p.name,
        p.description,
        p.sale_price,
        p.catalog_price_amount, p.catalog_price_currency,
        p.image_url,
        p.price_unit,
        p.created_at,
        EXISTS (SELECT 1 FROM product_configuration cfg WHERE cfg.model_product_id=p.id AND cfg.is_active) AS has_configurations,
        c.display_name AS category_name,
        c.type         AS category_type,
        pc.height_mm,
        pc.width_mm,
        pc.material,
        pc.color,
        pc.fittings,
        pc.extra`;

const FROM = `
      FROM product p
      JOIN category c ON c.id = p.category_id
      LEFT JOIN product_characteristic pc ON pc.product_id = p.id`;

// Сортування посилається на колонки ЗГОРНУТОГО набору: після CTE
// псевдоніма «p» більше не існує, і «p.sale_price» тут впало б.
const ORDER = {
  popular:    'id ASC',
  price_asc:  'catalog_price_currency ASC, COALESCE(catalog_price_amount,sale_price) ASC',
  price_desc: 'catalog_price_currency ASC, COALESCE(catalog_price_amount,sale_price) DESC, id ASC',
  new:        'created_at DESC',
};

function visibleProductConditions() {
  const conditions = ['p.is_active = TRUE', 'COALESCE(p.catalog_price_amount,p.sale_price) >= $1', 'COALESCE(p.catalog_price_amount,p.sale_price) <= $2'];
  conditions.push('NOT EXISTS (SELECT 1 FROM product_configuration cfg WHERE cfg.product_id=p.id AND cfg.model_product_id<>p.id)');
  return conditions;
}

function buildAvailabilityQuery() {
  // One pass over visible models for the menu. Use the same public-card identity
  // as search, so decor variants are counted once and inactive SKUs never leak.
  return {
    sql: `
      WITH visible AS (
        SELECT c.type AS category,
          CASE WHEN c.type='handles' AND pc.extra->>'subcategory' IN ('door','handles')
            THEN 'door' ELSE LOWER(pc.extra->>'subcategory') END AS subcategory,
          p.name, COALESCE(p.image_url, '') AS image, p.catalog_price_currency AS currency
        ${FROM}
        WHERE ${visibleProductConditions().join(' AND ')}
      ), counts AS (
        SELECT category, subcategory, GROUPING(subcategory) AS category_total,
          COUNT(DISTINCT (name,image,currency))::int AS count
        FROM visible GROUP BY GROUPING SETS ((category), (category,subcategory))
      )
      SELECT c.type AS category, COALESCE(MAX(count) FILTER (WHERE category_total=1),0)::int AS total,
        COALESCE(jsonb_object_agg(subcategory,count) FILTER (WHERE category_total=0 AND subcategory IS NOT NULL),'{}'::jsonb) AS subcategories
      FROM category c LEFT JOIN counts ON counts.category=c.type GROUP BY c.type ORDER BY c.type
    `,
    params: [0,9999999],
  };
}

function buildSearchQuery(body = {}) {
  const {
    q,
    category_id,
    category_type,
    subcategory,
    min_price = 0,
    max_price = 9999999,
    height_mm,
    width_mm,
    material,
    sort = 'popular',
    limit = 12,
    offset = 0,
  } = body;

  const conditions = visibleProductConditions();
  const params = [min_price, max_price];

  const addFilter = (value, sql) => {
    if (value !== undefined && value !== null && value !== '') {
      params.push(value);
      conditions.push(sql.replace('?', `$${params.length}`));
    }
  };

  addFilter(body.price_currency, 'p.catalog_price_currency = ?');
  addFilter(category_id, 'p.category_id = ?');
  // Клієнт оперує слагами ('shutters'), а не числовими id: слаг видно в
  // URL каталогу, і тримати на фронтенді ще й таблицю відповідності
  // означало б мати два джерела правди, які рано чи пізно розійдуться.
  addFilter(category_type, 'c.type = ?');
  addFilter(height_mm, 'pc.height_mm = ?');
  addFilter(width_mm, 'pc.width_mm = ?');
  addFilter(material, 'pc.material ILIKE ?');

  if (category_type === 'handles' && subcategory === 'door') {
    conditions.push("(pc.extra->>'subcategory' IN ('door', 'handles'))");
  } else if (subcategory) {
    params.push(`%${subcategory}%`);
    conditions.push(`(pc.extra->>'subcategory' ILIKE $${params.length})`);
  }

  // Текстовий запит із поля пошуку: підрядок у назві, без огляду на
  // регістр. Порожній рядок і самі пробіли фільтра НЕ додають — інакше
  // «ILIKE '%%'» тихо перетворило б відкритий каталог на порожній.
  //
  // % і _ екрануються: у LIKE це шаблонні символи, і запит «100%» без
  // екранування знайшов би геть усі товари, а «_» — будь-який символ на
  // своєму місці. Зворотна коса теж екранується, бо саме вона в
  // Postgres є символом екранування за замовчуванням.
  const text = typeof q === 'string' ? q.trim() : '';
  if (text) {
    /*
     * Кожне слово окремо, і кожне має знайтися.
     *
     * Доти запит шукався одним шматком — підрядком у назві. Тобто
     * знайти можна було лише той товар, у назві якого фраза стоїть
     * точно так, як її набрали: «двері білі» не знаходило «Двері
     * LITE білі», бо між словами є ще одне. Тепер слова
     * перевіряються поодинці, у будь-якому порядку, і не лише в
     * назві — ще в описі, матеріалі, кольорі й фурнітурі.
     *
     * Шість слів — стеля: випадково вставлений абзац інакше
     * перетворився б на десятки ILIKE в одному запиті.
     */
    // Пробіл, а не регулярка: рядок уже пройшов trim(), а порожні
    // шматки від подвійних пробілів прибирає filter.
    const words = text.split(' ').filter(Boolean).slice(0, 6);
    for (const word of words) {
      params.push(`%${word.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`);
      const n = params.length;
      conditions.push(
        `(p.name ILIKE $${n} OR p.description ILIKE $${n} OR pc.material ILIKE $${n}`
          + ` OR pc.color ILIKE $${n} OR pc.fittings ILIKE $${n})`,
      );
    }
  }

  const where = conditions.join(' AND ');

  // Знімок ДО limit/offset: підрахунок не має їх бачити, інакше кількість
  // параметрів розійдеться з плейсхолдерами
  const countParams = [...params];

  params.push(Number(limit), Number(offset));
  const limitIdx = params.length - 1;
  const offsetIdx = params.length;

  const sql = `
    WITH matched AS (
      SELECT${COLUMNS},
        (COUNT(*) OVER w)::int   AS variants,
        MAX(COALESCE(p.catalog_price_amount,p.sale_price)) OVER w AS price_max${FROM}
      WHERE ${where}
      WINDOW w AS (PARTITION BY p.name, COALESCE(p.image_url, ''), p.catalog_price_currency)
    ),
    grouped AS (
      SELECT DISTINCT ON (name, COALESCE(image_url, ''), catalog_price_currency) *
      FROM matched
      ORDER BY name, COALESCE(image_url, ''), catalog_price_currency, COALESCE(catalog_price_amount,sale_price) ASC, id ASC
    )
    SELECT * FROM grouped
    ORDER BY ${ORDER[sort] || ORDER.popular}
    LIMIT $${limitIdx} OFFSET $${offsetIdx}
  `;

  // Рахуємо ГРУПИ, а не рядки: інакше пагінація обіцяла б 2351 товар і
  // сотні порожніх сторінок.
  const countSql = `
    SELECT COUNT(*) AS total FROM (
      SELECT DISTINCT p.name, COALESCE(p.image_url, ''), p.catalog_price_currency${FROM}
      WHERE ${where}
    ) t
  `;

  return { sql, countSql, params, countParams };
}

module.exports = { buildSearchQuery, buildAvailabilityQuery };

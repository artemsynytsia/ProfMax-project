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

  // photo — саме зображення приходить окремим полем форми, у тілі його немає
  return { group, field };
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

// ── Роутер ──────────────────────────────────────────────────

const router = require('express').Router();
const pool = require('../db');
const auth = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const uploadPhoto = require('../middleware/uploadPhoto');
const { saveImage } = require('../importers/sheetImages');

router.use(auth, requireRole('manager'));

/**
 * PATCH /api/manager/catalog/product
 *
 * Тіло — або JSON, або multipart (коли міняють фото):
 *   group: { name, imageUrl }   ← АДРЕСА групи, тобто значення ДО правки
 *   field: 'name' | 'price' | 'photo' | 'extra'
 *   key                          ← лише для extra
 *   value                        ← нове значення (для photo — файл)
 *
 * group.name і value розведені навмисно. Одне поле `name` для обох
 * ролей — адреси й нового значення — найкоротший шлях до запиту, який
 * перейменовує не ту групу.
 */
router.patch('/product', uploadPhoto.single('photo'), async (req, res, next) => {
  const client = await pool.connect();
  try {
    // multipart приносить усе рядками, тому group приходить як JSON-текст
    const body = req.is('multipart/form-data')
      ? { ...req.body, group: JSON.parse(req.body.group ?? '{}') }
      : req.body;

    const edit = normalizeEdit(body);
    if (edit.error) return res.status(400).json({ error: edit.error });
    if (edit.field === 'photo' && !req.file) {
      return res.status(400).json({ error: 'Файл зображення не надіслано' });
    }

    await client.query('BEGIN');

    // FOR UPDATE: між читанням групи й записом сюди може прийти імпорт,
    // і половина рядків поїхала б за прайсом, а половина за правкою.
    const { rows: group } = await client.query(
      `SELECT p.id, p.sale_price,
              (SELECT MIN(sp.cost_price) FROM supplier_product sp
                WHERE sp.product_id = p.id AND sp.is_available) AS cost
         FROM product p
        WHERE p.name = $1 AND COALESCE(p.image_url, '') = $2 AND p.is_active = TRUE
        ORDER BY p.id
        FOR UPDATE`,
      [edit.group.name, edit.group.imageUrl],
    );

    if (!group.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Товар не знайдено — можливо, каталог уже оновили' });
    }

    const ids = group.map((r) => r.id);
    const journal = [];
    let salePrice = null;
    let imageUrl;

    if (edit.field === 'name') {
      journal.push(['name', edit.group.name, edit.value]);
      await client.query('UPDATE product SET name = $1, updated_at = NOW() WHERE id = ANY($2::int[])',
        [edit.value, ids]);

    } else if (edit.field === 'price') {
      // Собівартість беремо НАЙМЕНШУ по групі — рівно ту, з якої
      // recalc_sale_price рахує ціну картки.
      const costs = group.map((r) => Number(r.cost)).filter((c) => Number.isFinite(c) && c > 0);
      if (!costs.length) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          error: 'У цього товару немає доступного постачальника, тому ціну нема від чого рахувати',
        });
      }
      const minCost = Math.min(...costs);
      const ceiling = maxPriceFor(minCost);
      if (edit.value > ceiling) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          error: `Ціна не може бути більшою за ${ceiling.toLocaleString('uk-UA')} ₴ — це межа націнки в базі`,
        });
      }

      // ОДНАКОВА НАЦІНКА на всі рядки, а не однакова ціна. Собівартість
      // декорів різна, і рівна ціна знищила б розкид: приставка «від»
      // на картці стала б неправдою, а дорожчий декор продавався б за
      // ціною дешевого.
      const markup = markupFromPrice(edit.value, minCost);
      // Старою ціною записуємо ту, що показувала картка, — найдешевшу в
      // групі. Журнал, у якому old_value завжди null, не дав би зробити
      // відкат, заради якого колонку й заводили.
      const wasPrice = group
        .map((r) => r.sale_price)
        .filter((v) => v !== null)
        .map(Number)
        .sort((a, b) => a - b)[0];
      journal.push(['price', wasPrice === undefined ? null : String(wasPrice), String(edit.value)]);
      // markup_percent мусить бути в списку колонок: тригер
      // trg_product_markup оголошений як UPDATE OF markup_percent, і без
      // цієї колонки він просто не спрацює.
      await client.query('UPDATE product SET markup_percent = $1 WHERE id = ANY($2::int[])',
        [markup, ids]);

    } else if (edit.field === 'photo') {
      // Той самий saveImage, що в імпорті: два способи класти файл у
      // uploads/catalog розійшлися б за іменуванням.
      imageUrl = saveImage(req.file.buffer, req.file.originalname);
      journal.push(['photo', edit.group.imageUrl || null, imageUrl]);
      await client.query('UPDATE product SET image_url = $1, updated_at = NOW() WHERE id = ANY($2::int[])',
        [imageUrl, ids]);

    } else {
      // extra. Кожен рядок групи має свій набір характеристик, тому
      // читаємо й пишемо по одному, а не однією командою на всіх.
      const { rows: chars } = await client.query(
        'SELECT product_id, extra FROM product_characteristic WHERE product_id = ANY($1::int[])',
        [ids],
      );
      const byProduct = new Map(chars.map((r) => [r.product_id, r.extra]));

      for (const id of ids) {
        const current = byProduct.get(id) ?? null;
        const next = applyExtra(current, edit.key, edit.value);
        journal.push(['extra', JSON.stringify(current ?? {}), JSON.stringify(next), id]);

        // UPDATE, а потім INSERT — так само, як в імпорті. ON CONFLICT
        // (product_id) тут не працює: унікального індексу на цю колонку
        // в базі немає, і запит просто впав би.
        const { rowCount } = await client.query(
          'UPDATE product_characteristic SET extra = $1 WHERE product_id = $2',
          [JSON.stringify(next), id],
        );
        if (rowCount === 0) {
          await client.query(
            'INSERT INTO product_characteristic (product_id, extra) VALUES ($1, $2)',
            [id, JSON.stringify(next)],
          );
        }
      }
    }

    // Журнал: по рядку на кожен зачеплений товар. Записи з попередніх
    // правок ТИХ САМИХ полів лишаються живими — їх гасить лише імпорт.
    for (const [field, oldValue, newValue, onlyId] of journal) {
      const targets = onlyId ? [onlyId] : ids;
      await client.query(
        `INSERT INTO product_edit (product_id, field, old_value, new_value, employee_id)
         SELECT id, $2, $3, $4, $5 FROM unnest($1::int[]) AS id`,
        [targets, field, oldValue, newValue, req.user.id],
      );
    }

    // Ціну перечитуємо ПІСЛЯ тригера: через округлення націнки до сотих
    // вона може розійтися із заданою на копійку, і показати намір
    // замість факту означало б збрехати картці.
    const { rows: after } = await client.query(
      'SELECT MIN(sale_price) AS price FROM product WHERE id = ANY($1::int[])', [ids],
    );
    salePrice = after[0].price === null ? null : Number(after[0].price);

    await client.query('COMMIT');
    res.json({ updated: ids.length, salePrice, ...(imageUrl ? { imageUrl } : {}) });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  } finally {
    client.release();
  }
});

module.exports = {
  router,
  MAX_MARKUP,
  maxPriceFor,
  markupFromPrice,
  normalizeEdit,
  applyExtra,
};

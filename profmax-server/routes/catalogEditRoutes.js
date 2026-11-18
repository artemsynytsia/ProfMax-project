// ============================================================
//  routes/catalogEditRoutes.js — роутер ручної правки товару
//
//  Окремо від catalogEdit.js: там — чисті функції без жодного require,
//  тут — усе, що торкається бази й Express. Той самий поділ, що вже є
//  в проєкті між catalogQuery.js (чистий запит) і products.js (роутер,
//  що його використовує): чистий модуль лишається юніт-тестованим без
//  бази. Якби роутер жив у catalogEdit.js, catalogEdit.test.js через
//  цей require транзитивно тягнув би за собою ../db, а той відкриває
//  з'єднання з Postgres просто при імпорті модуля — і суто арифметичний
//  тест друкував би в консоль помилку підключення до бази.
// ============================================================

const router = require('express').Router();
const pool = require('../db');
const auth = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const uploadPhoto = require('../middleware/uploadPhoto');
const { saveImage } = require('../importers/sheetImages');
const {
  maxPriceFor,
  MAX_MANUAL_PRICE,
  markupFromPrice,
  normalizeEdit,
  normalizeNewProduct,
  normalizeColors,
  colorFileIndexesOf,
  normalizeGroup,
  applyExtra,
} = require('./catalogEdit');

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
router.patch('/product', uploadPhoto.any(), async (req, res, next) => {
  const client = await pool.connect();
  try {
    // multipart приносить усе рядками, тому group приходить як JSON-текст.
    // Це поле прийшло з форми так само, як і будь-яке інше текстове поле
    // користувача, тому воно може бути пошкодженим так само; невловлений
    // SyntaxError дійшов би до загального обробника помилок і віддав би
    // 500 із сирим повідомленням V8-парсера замість зрозумілої відмови.
    let body;
    if (req.is('multipart/form-data')) {
      let group;
      try {
        group = JSON.parse(req.body.group ?? '{}');
      } catch {
        return res.status(400).json({ error: 'Пошкоджені дані запиту' });
      }
      body = { ...req.body, group };
    } else {
      body = req.body;
    }

    // .any() замість .single(): правка кольорів несе по файлу на колір
    // (color-0, color-1…), і одним полем вони не вміщаються. Тому
    // головне фото шукаємо в списку за іменем поля, а не в req.file.
    const files = new Map((req.files ?? []).map((f) => [f.fieldname, f]));
    const photoFile = files.get('photo');
    // Індекси кольорів, для яких надіслано файл (color-N або swatch-N).
    const colorFileIndexes = colorFileIndexesOf(files);

    const edit = normalizeEdit(body);
    if (edit.error) return res.status(400).json({ error: edit.error });
    // Файл обов'язковий лише для ЗАМІНИ: видалення (edit.remove) навмисно
    // приходить без файла, і та сама перевірка відхиляла б і його.
    if (edit.field === 'photo' && !edit.remove && !photoFile) {
      return res.status(400).json({ error: 'Файл зображення не надіслано' });
    }

    await client.query('BEGIN');

    // FOR UPDATE: між читанням групи й записом сюди може прийти імпорт,
    // і половина рядків поїхала б за прайсом, а половина за правкою.
    const { rows: group } = await client.query(
      `SELECT p.id, p.sale_price, p.description, p.is_manual,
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

    } else if (edit.field === 'description') {
      // Опис лежить у самій product, тож пишеться однією командою на
      // всю групу — на відміну від характеристик, у кожного рядка яких
      // свій набір.
      journal.push(['description', group[0].description ?? null, edit.value]);
      await client.query('UPDATE product SET description = $1, updated_at = NOW() WHERE id = ANY($2::int[])',
        [edit.value, ids]);

    } else if (edit.field === 'price') {
      const foreign = await client.query("SELECT 1 FROM product WHERE id=ANY($1::int[]) AND catalog_price_currency<>'UAH' LIMIT 1", [ids]);
      if (foreign.rows.length) { await client.query('ROLLBACK'); return res.status(409).json({error:'Ціна цього товару задана у USD. Гривнева правка тут недоступна.'}); }

      // Собівартість беремо НАЙМЕНШУ по групі — рівно ту, з якої
      // recalc_sale_price рахує ціну картки.
      const costs = group.map((r) => Number(r.cost)).filter((c) => Number.isFinite(c) && c > 0);

      // Товар, заведений руками: постачальника в нього немає, і ціну
      // веде сам менеджер — будь-яку додатну до стелі поля в базі.
      // recalc_sale_price такі товари не чіпає (міграція 018), тож
      // вписана ціна не злетить при наступному перерахунку. Доти тут
      // була та сама відмова, що й для товару з прайсу без постачальника,
      // і ціну ручного товару після створення змінити було неможливо.
      if (!costs.length && group.every((r) => r.is_manual)) {
        if (edit.value > MAX_MANUAL_PRICE) {
          await client.query('ROLLBACK');
          return res.status(400).json({
            error: `Ціна не може бути більшою за ${MAX_MANUAL_PRICE.toLocaleString('uk-UA')} ₴`,
          });
        }
        const wasManual = group
          .map((r) => r.sale_price)
          .filter((v) => v !== null)
          .map(Number)
          .sort((a, b) => a - b)[0];
        journal.push(['price', wasManual === undefined ? null : String(wasManual), String(edit.value)]);
        await client.query(
          'UPDATE product SET sale_price = $1, updated_at = NOW() WHERE id = ANY($2::int[])',
          [edit.value, ids],
        );
      } else if (!costs.length) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          error: 'У цього товару немає доступного постачальника, тому ціну нема від чого рахувати',
        });
      } else {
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
      }

    } else if (edit.field === 'photo' && edit.remove) {
      // Файл на диску НЕ чіпаємо: saveImage іменує файли хешем вмісту, тож
      // те саме зображення може лишатися прив'язаним до інших товарів —
      // видалити його з диска означало б зняти фото і в них.
      journal.push(['photo', edit.group.imageUrl || null, null]);
      await client.query('UPDATE product SET image_url = NULL, updated_at = NOW() WHERE id = ANY($1::int[])',
        [ids]);

    } else if (edit.field === 'photo') {
      // Той самий saveImage, що в імпорті: два способи класти файл у
      // uploads/catalog розійшлися б за іменуванням.
      imageUrl = saveImage(photoFile.buffer, photoFile.originalname);
      journal.push(['photo', edit.group.imageUrl || null, imageUrl]);
      await client.query('UPDATE product SET image_url = $1, updated_at = NOW() WHERE id = ANY($2::int[])',
        [imageUrl, ids]);

    } else if (edit.field === 'colors') {
      /*
       * Кольори наявного товару.
       *
       * Досі кольори можна було задати лише в момент створення, тобто
       * товар із прайсу лишався без них назавжди — а саме такі товари
       * в каталозі майже всі.
       *
       * Прийом такий самий, як у формі нового товару: текстовий опис
       * одним полем, фото — окремими файлами color-0, color-1… за
       * ІНДЕКСОМ у надісланому списку. Колір, у якого фото вже є,
       * повертається шляхом і не перезавантажується.
       */
      const palette = normalizeColors(req.body.colors, undefined, colorFileIndexes);
      if (palette.error) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: palette.error });
      }

      const colors = palette.colors.map((c) => {
        const file = files.get(`color-${c.index}`);
        const swatch = files.get(`swatch-${c.index}`);
        return {
          name: c.name,
          hex: c.hex,
          image_url: file ? saveImage(file.buffer, file.originalname) : c.image_url,
          swatch_url: swatch ? saveImage(swatch.buffer, swatch.originalname) : c.swatch_url,
        };
      });

      // По рядку, а не однією командою: у кожного рядка групи свій
      // набір характеристик, і затерти його спільним JSON означало б
      // знищити розміри й матеріал сусідніх декорів.
      const { rows: chars } = await client.query(
        'SELECT product_id, extra FROM product_characteristic WHERE product_id = ANY($1::int[])',
        [ids],
      );
      const byProduct = new Map(chars.map((r) => [r.product_id, r.extra]));

      for (const id of ids) {
        const current = byProduct.get(id) ?? null;
        const next = { ...(current ?? {}) };
        // Порожній список означає «кольорів немає» — саме так їх і
        // прибирають, окремої кнопки видалення для цього не треба.
        if (colors.length) next['Кольори'] = colors;
        else delete next['Кольори'];
        // Підкатегорія недоторканна: без неї товар зникає з навігації.
        if (current?.subcategory !== undefined) next.subcategory = current.subcategory;

        journal.push(['extra', JSON.stringify(current ?? {}), JSON.stringify(next), id]);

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

/**
 * POST /api/manager/catalog/product — завести товар руками
 *
 * Тіло — multipart (коли є фото) або JSON:
 *   name, categoryType, price, description?, priceUnit?, extra?, photo?
 *
 * ЧИМ ЦЕЙ ТОВАР ВІДРІЗНЯЄТЬСЯ ВІД ЗАВАНТАЖЕНОГО З ПРАЙСУ.
 *
 * У нього немає постачальника — і це не недогляд, а сама суть: його
 * заводять саме тому, що в жодному прайсі його немає. Наслідок для
 * бази: рядка в supplier_product не з'являється, а отже
 * recalc_sale_price не має від чого рахувати ціну. Тому товар
 * позначається is_manual, і функція перерахунку його ціну не чіпає
 * (див. міграцію 018).
 *
 * Без цього прапорця товар зникав би з каталогу за першої-ліпшої зміни
 * націнки — мовчки, бо в базі він лишався б на місці.
 *
 * Ідентифікатор у нього звичайний SERIAL із самої таблиці product:
 * вигадувати окремий ключ не треба. Прив'язка до постачальника живе в
 * supplier_product, і саме її ВІДСУТНІСТЬ робить товар власним.
 */
router.post('/product', uploadPhoto.any(), async (req, res, next) => {
  const client = await pool.connect();
  try {
    // multipart приносить усе рядками; extra доїжджає JSON-текстом і
    // розбирається всередині normalizeNewProduct — там же ловиться й
    // пошкоджений рядок, щоб SyntaxError не дійшов до 500.
    const data = normalizeNewProduct(req.body);
    if (data.error) return res.status(400).json({ error: data.error });

    const files = new Map((req.files ?? []).map((f) => [f.fieldname, f]));
    // Індекси кольорів, для яких надіслано файл (color-N або swatch-N).
    const colorFileIndexes = colorFileIndexesOf(files);
    const palette = normalizeColors(req.body.colors, undefined, colorFileIndexes);
    if (palette.error) return res.status(400).json({ error: palette.error });

    // .any() віддає ПЛОСКИЙ список файлів, тож розкладаємо їх за іменем
    // поля: головне фото товару приходить під 'photo', фото кольорів —
    // під 'color-0', 'color-1' і так далі. Іменований словник, а не
    // масив за порядком: колір без фото не надсилає файла зовсім, і
    // будь-яке зіставлення «за позицією» тут з'їхало б на один.
    const mainFile = files.get('photo');

    await client.query('BEGIN');

    const { rows: cat } = await client.query(
      'SELECT id FROM category WHERE type = $1', [data.categoryType],
    );
    if (!cat.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Такого розділу каталогу немає' });
    }

    // Кольори зі своїми фотографіями. Той самий saveImage, що в
    // імпорті прайсів: два способи класти файл у uploads/catalog
    // розійшлися б за іменуванням, а воно тут не випадкове — ім'я є
    // хешем вмісту, тож однакове фото не дублюється на диску.
    const colors = palette.colors.map((c) => {
      const file = files.get(`color-${c.index}`);
      const swatch = files.get(`swatch-${c.index}`);
      return {
        name: c.name,
        hex: c.hex,
        image_url: file ? saveImage(file.buffer, file.originalname) : null,
        swatch_url: swatch ? saveImage(swatch.buffer, swatch.originalname) : null,
      };
    });

    // Головне фото картки. Якщо його не дали, але кольори з фото є —
    // беремо перше з них: картка без зображення виглядає як помилка
    // завантаження, хоча фотографії насправді додали.
    const imageUrl = mainFile
      ? saveImage(mainFile.buffer, mainFile.originalname)
      : colors.find((c) => c.image_url)?.image_url ?? null;

    // sale_price пишемо НАПРЯМУ — єдине місце в проєкті, де так можна.
    // Для товару з прайсу це було б помилкою: там ціну рахує тригер, і
    // вписане руками число він затер би при найближчому перерахунку.
    const { rows: created } = await client.query(
      `INSERT INTO product (category_id, name, description, sale_price, image_url,
                            price_unit, is_manual, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE, TRUE)
       RETURNING id, name, sale_price, image_url, price_unit`,
      [cat[0].id, data.name, data.description, data.price, imageUrl, data.priceUnit],
    );
    const product = created[0];

    // Рядок характеристик заводимо ЗАВЖДИ, навіть із порожнім extra:
    // каталог приєднує product_characteristic зліва, тож товар без
    // нього працює, але будь-яка подальша правка характеристик мусила б
    // спершу з'ясовувати, чи той рядок узагалі існує.
    //
    // Кольори лягають у той самий extra окремим ключем «Кольори» —
    // списком, а не парою «назва: значення». Так уже зроблено для
    // тканин Valko (ключ «Тканини»), і другий спосіб зберігати те саме
    // означав би дві гілки читання в кожному місці, де це показують.
    const extra = colors.length ? { ...data.extra, 'Кольори': colors } : data.extra;

    await client.query(
      'INSERT INTO product_characteristic (product_id, extra) VALUES ($1, $2)',
      [product.id, JSON.stringify(extra)],
    );

    await client.query('COMMIT');
    res.status(201).json({
      id: product.id,
      name: product.name,
      salePrice: product.sale_price === null ? null : Number(product.sale_price),
      imageUrl: product.image_url,
      priceUnit: product.price_unit,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  } finally {
    client.release();
  }
});

/**
 * DELETE /api/manager/catalog/product
 *
 * Тіло: { group: { name, imageUrl } } — та сама адреса групи, що й у PATCH.
 *
 * ЧОМУ НЕ ПРОСТО DELETE. На товар посилаються order_item і
 * measurement_result з ON DELETE RESTRICT: товар, який уже є в замовленні
 * чи замірі, база видалити не дасть, і людина отримала б 500. До того ж
 * видалити його означало б зіпсувати історію покупок.
 *
 * Тому група ділиться надвоє:
 *   - рядки, на які посилаються, ХОВАЄМО (is_active = false) — у каталозі
 *     їх немає, а замовлення лишаються цілими;
 *   - решту ВИДАЛЯЄМО; характеристики, зв'язки з постачальниками й журнал
 *     правок ідуть за ними каскадом.
 *
 * ЩО ПОВЕРНЕТЬСЯ. Імпорт прайсу при оновленні ставить is_active = TRUE, а
 * рядок, якого немає, створює заново. Отже товар із прайсу після видалення
 * повернеться з наступним імпортом того самого прайсу. Назавжди зникає лише
 * товар, заведений руками. fromPriceList у відповіді каже клієнтові, про
 * що попередити.
 */
router.delete('/product', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const target = normalizeGroup(req.body);
    if (target.error) return res.status(400).json({ error: target.error });

    await client.query('BEGIN');

    // FOR UPDATE: між читанням групи й видаленням сюди може прийти імпорт
    // або правка, і частина рядків поїхала б за ними.
    const { rows: group } = await client.query(
      `SELECT p.id,
              (EXISTS (SELECT 1 FROM order_item oi WHERE oi.product_id = p.id)
                OR EXISTS (SELECT 1 FROM measurement_result mr WHERE mr.product_id = p.id)) AS referenced,
              EXISTS (SELECT 1 FROM supplier_product sp WHERE sp.product_id = p.id) AS from_price
         FROM product p
        WHERE p.name = $1 AND COALESCE(p.image_url, '') = $2 AND p.is_active = TRUE
        ORDER BY p.id
        FOR UPDATE`,
      [target.group.name, target.group.imageUrl],
    );

    if (!group.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Товар не знайдено — можливо, його вже видалили' });
    }

    const hideIds = group.filter((row) => row.referenced).map((row) => row.id);
    const dropIds = group.filter((row) => !row.referenced).map((row) => row.id);

    if (hideIds.length) {
      await client.query(
        'UPDATE product SET is_active = FALSE, updated_at = NOW() WHERE id = ANY($1::int[])',
        [hideIds],
      );
    }
    if (dropIds.length) {
      await client.query('DELETE FROM product WHERE id = ANY($1::int[])', [dropIds]);
    }

    await client.query('COMMIT');

    res.json({
      deleted: dropIds.length,
      hidden: hideIds.length,
      fromPriceList: group.filter((row) => row.from_price).length,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

module.exports = router;

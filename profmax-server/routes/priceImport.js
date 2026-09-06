// ============================================================
//  routes/priceImport.js — завантаження прайсів постачальників
//
//  POST   /api/manager/import/:supplierId          — завантажити файл
//  DELETE /api/manager/import/:supplierId/products — прибрати все від постачальника
//  GET    /api/manager/import/:supplierId/log      — журнал завантажень
//
//  Режими завантаження:
//    replace (за замовчуванням) — позиції з файлу оновлюються, а ті, яких
//                у новому файлі немає, позначаються недоступними. Історія
//                цін лишається, але товар зникає з продажу.
//    add     — лише додає й оновлює, нічого не приховує. Для випадку,
//              коли постачальник шле прайс частинами.
//
//  Усе робиться однією транзакцією: наполовину завантажений прайс гірший
//  за жоден, бо ціни в каталозі стануть сумішшю старих і нових.
// ============================================================

const router = require('express').Router();
const pool = require('../db');
const auth = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const uploadPrice = require('../middleware/uploadPrice');
const { getAdapter } = require('../importers');
const { extractImages, createPhotoSaver } = require('../importers/sheetImages');
const { matchPhotos } = require('../importers/photoMatch');

router.use(auth, requireRole('manager'));

/** Яке налаштування тримає курс для кожної валюти прайсу. */
const RATE_SETTING = { EUR: 'eur_rate', USD: 'usd_rate' };

/** Людські назви валют для повідомлення про помилку. */
const CURRENCY_NAME = { EUR: 'євро', USD: 'долара' };

/**
 * Курси валют із налаштувань магазину — усі одразу.
 *
 * Доти тут була getEurRate, і множник брався один на весь файл. Поки
 * постачальники давали ціни в євро чи гривні, це працювало; щойно
 * з'явився доларовий прайс, той самий множник перевів би долари за
 * курсом євро — тобто мовчки завищив би кожну ціну.
 */
async function getRates(client) {
  const { rows } = await client.query(`SELECT key, value FROM shop_setting WHERE key = ANY($1)`, [
    Object.values(RATE_SETTING),
  ]);

  const byKey = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const rates = {};

  for (const [currency, key] of Object.entries(RATE_SETTING)) {
    const raw = byKey[key];
    const rate = raw === null || raw === undefined || raw === '' ? null : Number(raw);
    rates[currency] = Number.isFinite(rate) && rate > 0 ? rate : null;
  }

  return rates;
}

// ─── ЗАВАНТАЖИТИ ПРАЙС ──────────────────────────────────────
router.post('/:supplierId', uploadPrice.single('file'), async (req, res, next) => {
  const client = await pool.connect();
  let logId = null;

  try {
    const supplierId = Number(req.params.supplierId);
    const mode = req.body?.mode === 'add' ? 'add' : 'replace';

    if (!req.file) return res.status(400).json({ error: 'Файл не надіслано' });

    const { rows: sup } = await client.query('SELECT id, name, code FROM supplier WHERE id = $1', [supplierId]);
    if (!sup.length) return res.status(404).json({ error: 'Постачальника не знайдено' });

    const adapter = getAdapter(sup[0].code);
    if (!adapter) {
      return res.status(422).json({
        error: `Для постачальника «${sup[0].name}» ще немає адаптера: невідомо, як читати його таблицю`,
      });
    }

    // Живі ручні правки цього постачальника. Перевіряємо ДО розбору
    // файлу: питати підтвердження після півхвилини парсингу означало б
    // змусити чекати двічі.
    //
    // Перевірка стоїть у самому POST, а не окремим передзапитом,
    // навмисно: клієнт, який забув спитати, інакше тихо затер би
    // роботу менеджера.
    if (req.body?.confirmEdits !== 'true' && req.body?.confirmEdits !== true) {
      const { rows: edited } = await client.query(
        `SELECT 1
           FROM product_edit pe
           JOIN supplier_product sp ON sp.product_id = pe.product_id
          WHERE sp.supplier_id = $1 AND pe.overwritten_at IS NULL
          LIMIT 1`,
        [supplierId],
      );
      if (edited.length) {
        // Скільки саме й яких — навмисно не кажемо. Задача цієї
        // відповіді зупинити руку, а не відзвітувати: перелік із
        // дванадцяти назв читають рівно нуль разів, а вирішувати все
        // одно доведеться так само.
        return res.status(409).json({ needsConfirm: true });
      }
    }

    // Скільки коштує кожен етап. Без цих чисел питання «чому імпорт
    // довгий» вирішується здогадами, а здогади тут уже двічі виявилися
    // хибними: і база, і розпакування картинок на перевірці показали
    // секунди там, де очікувалися хвилини.
    const t = { received: Date.now(), bytes: req.file.buffer.length };

    // Розбираємо ДО транзакції: якщо файл не той, немає сенсу відкривати її
    const tParse = Date.now();
    const parsed = adapter.parse(req.file.buffer);
    t.parse = Date.now() - tParse;
    if (!parsed.rows.length) {
      return res.status(422).json({ error: 'У файлі не знайдено жодної позиції з ціною' });
    }

    // Зображення дістаємо ДО транзакції: розбір zip бази не чіпає, а
    // впасти він може на будь-якому нестандартному файлі. Невдача тут не
    // має зривати завантаження цін — товар без фото кращий за жоден.
    let photos = new Map();
    // Пам'ятає, що вже зберегла в межах цього файлу: одне зображення в
    // книзі часто належить кільком товарам, і без цього кожен з них
    // розтискав би ті самі байти наново.
    const savePhoto = createPhotoSaver();
    let photoCoverage = null;
    const tImages = Date.now();
    try {
      const images = extractImages(req.file.buffer);
      if (adapter.matchPhotos) {
        // Адаптер знає будову свого аркуша — де межа між панелями і які
        // товари належать одній моделі. Спільний матчер цього не знає.
        const matched = adapter.matchPhotos(parsed.rows, images);
        photos = matched.photos;
        photoCoverage = matched.coverage;
      } else {
        photos = matchPhotos(parsed.rows, images, parsed.captions ?? {});
      }
    } catch (err) {
      console.warn('Зображення не вдалося прочитати:', err.message);
    }
    t.images = Date.now() - tImages;
    t.photosFound = photos.size;

    await client.query('BEGIN');

    const rates = await getRates(client);

    // Перевіряємо КОЖНУ валюту, яка справді трапилась у файлі, а не
    // «чи є хоч якийсь курс»: прайс у доларах із заданим лише євро
    // раніше проходив перевірку й перераховувався не тим множником.
    const used = [...new Set(parsed.rows.map((r) => r.currency).filter((c) => c && c !== 'UAH'))];
    const missing = used.filter((currency) => !rates[currency]);

    if (missing.length) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error:
          `Не задано курс ${missing.map((c) => CURRENCY_NAME[c] ?? c).join(' і ')}. ` +
          `Впишіть його в налаштуваннях (${missing.map((c) => RATE_SETTING[c] ?? c).join(', ')}) — ` +
          'без нього ціни неможливо перевести в гривні',
      });
    }

    const { rows: logRow } = await client.query(
      `INSERT INTO price_import_log (supplier_id, employee_id, file_name, status, rows_total, started_at)
       VALUES ($1, $2, $3, 'processing', $4, NOW()) RETURNING id`,
      [supplierId, req.user.id, req.file.originalname, parsed.rows.length],
    );
    logId = logRow[0].id;

    // Категорії каталогу за слагом
    const { rows: cats } = await client.query('SELECT id, type FROM category');
    const categoryId = Object.fromEntries(cats.map((c) => [c.type, c.id]));

    let created = 0;
    let updated = 0;
    const failures = [];
    const seenSkus = [];

    const tRows = Date.now();
    for (const row of parsed.rows) {
      // Точка збереження на кожен рядок. Без неї перша ж невдача робила
      // всю транзакцію непридатною: Postgres відхиляє геть усі наступні
      // команди до кінця блоку, і замість «один рядок не пройшов» ми
      // отримували «перервана транзакція» на всьому імпорті.
      await client.query('SAVEPOINT row_sp');
      try {
        const catId = categoryId[row.category];
        if (!catId) throw new Error(`Немає категорії «${row.category}»`);

        // Курс саме тієї валюти, у якій стоїть ціна ЦЬОГО рядка.
        // Один прайс може змішувати валюти, і множник у файлі не один.
        const rowRate = row.currency === 'UAH' ? null : rates[row.currency];
        const costUah = rowRate
          ? Math.round(row.costOriginal * rowRate * 100) / 100
          : row.costOriginal;

        // Фото з файлу, якщо для цього товару воно знайшлося.
        //
        // Розпакування й запис відбуваються саме тут, поштучно, і саме
        // тому await: доти всі зображення книги розтискалися гуртом
        // перед початком обходу, синхронно. Сервер на цей час завмирав
        // цілком, а пам'ять тримала сотні мегабайтів водночас.
        const photoUrl = await savePhoto(photos.get(row.sku));

        // Чи є вже товар від цього постачальника з таким ключем
        const { rows: existing } = await client.query(
          `SELECT product_id FROM supplier_product WHERE supplier_id = $1 AND supplier_sku = $2`,
          [supplierId, row.sku],
        );

        // markup_percent пишемо ЯВНО, а не через COALESCE: імпорт —
        // джерело правди для цінників постачальника. Якщо в новому файлі
        // з'явилася дилерська ціна там, де раніше була лише роздрібна,
        // нульова націнка мусить зникнути, інакше товар назавжди
        // лишиться продаватись по собівартості.
        const markupPercent = row.markupPercent ?? null;

        let productId;
        if (existing.length) {
          productId = existing[0].product_id;
          // COALESCE на image_url: нове фото дописується, а наявне не
          // стирається порожнім — саме це дозволяє кинути спершу прайс,
          // а потім окремий файл із фотографіями
          await client.query(
            `UPDATE product
             SET name = $1, category_id = $2, price_unit = $3,
                 max_width_mm = COALESCE($4, max_width_mm),
                 max_height_mm = COALESCE($5, max_height_mm),
                 max_area_m2 = COALESCE($6, max_area_m2),
                 image_url = COALESCE($8, image_url),
                 markup_percent = $9,
                 is_active = TRUE, updated_at = NOW()
             WHERE id = $7`,
            [row.name, catId, row.priceUnit, row.maxWidthMm, row.maxHeightMm, row.maxAreaM2, productId, photoUrl,
             markupPercent],
          );
          updated++;
        } else {
          const { rows: pr } = await client.query(
            `INSERT INTO product (category_id, name, price_unit, max_width_mm, max_height_mm, max_area_m2, image_url, markup_percent, is_active)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE) RETURNING id`,
            [catId, row.name, row.priceUnit, row.maxWidthMm, row.maxHeightMm, row.maxAreaM2, photoUrl, markupPercent],
          );
          productId = pr[0].id;
          created++;
        }

        // Характеристики: службову підкатегорію кладемо в extra поруч із
        // рештою — саме звідти її читає пошук у каталозі
        // Спершу UPDATE, і лише якщо рядка не було — INSERT.
        // ON CONFLICT (product_id) тут не працює: унікального індексу на
        // product_id у таблиці немає, і запит просто впав би.
        const extra = JSON.stringify({ ...row.specs, subcategory: row.subcategory });
        const { rowCount } = await client.query(
          'UPDATE product_characteristic SET extra = $1 WHERE product_id = $2',
          [extra, productId],
        );
        if (rowCount === 0) {
          await client.query(
            'INSERT INTO product_characteristic (product_id, extra) VALUES ($1, $2)',
            [productId, extra],
          );
        }

        // Ціна. sale_price рахує тригер — тут лише собівартість.
        await client.query(
          `INSERT INTO supplier_product
             (supplier_id, product_id, supplier_sku, cost_price, cost_currency,
              cost_original, exchange_rate, price_unit, is_available, last_updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE, NOW())
           ON CONFLICT (supplier_id, supplier_sku) DO UPDATE SET
             cost_price = EXCLUDED.cost_price,
             cost_currency = EXCLUDED.cost_currency,
             cost_original = EXCLUDED.cost_original,
             exchange_rate = EXCLUDED.exchange_rate,
             price_unit = EXCLUDED.price_unit,
             is_available = TRUE,
             last_updated_at = NOW()`,
          [supplierId, productId, row.sku, costUah, 'UAH', row.costOriginal,
           rowRate, row.priceUnit],
        );

        await client.query('RELEASE SAVEPOINT row_sp');
        seenSkus.push(row.sku);
      } catch (err) {
        await client.query('ROLLBACK TO SAVEPOINT row_sp');
        failures.push({ sku: row.sku, error: err.message });
      }
    }

    // Режим заміни: позиції, яких у новому файлі немає, більше не
    // продаються. Не видаляємо — історія цін лишається, а тригер сам
    // прибере sale_price, бо доступних постачальників не лишиться.
    let hidden = 0;
    if (mode === 'replace') {
      const { rowCount } = await client.query(
        `UPDATE supplier_product SET is_available = FALSE
         WHERE supplier_id = $1 AND NOT (supplier_sku = ANY($2::text[])) AND is_available = TRUE`,
        [supplierId, seenSkus],
      );
      hidden = rowCount;
    }

    await client.query(
      `UPDATE price_import_log
       SET status = $1, rows_created = $2, rows_updated = $3, rows_failed = $4,
           -- clock_timestamp(), а не NOW(). NOW() у Postgres — це час
           -- ПОЧАТКУ транзакції, а не поточний. Увесь імпорт іде однією
           -- транзакцією, тож обидва стовпці діставали однакове
           -- значення, і тривалість у журналі виходила рівно 0.0 с,
           -- скільки б насправді не тривала. Тобто журнал, заведений
           -- саме щоб міряти, не міряв нічого.
           error_log = $5, finished_at = clock_timestamp()
       WHERE id = $6`,
      [failures.length && created + updated === 0 ? 'failed' : 'completed', created, updated, failures.length,
       failures.length ? JSON.stringify(failures.slice(0, 50)) : null, logId],
    );

    // Правки, які цей файл щойно перезаписав, більше не живі. Не
    // видаляємо: історія лишається, і з неї рахується «N з власною
    // ціною» в списку постачальників.
    await client.query(
      `UPDATE product_edit pe
          SET overwritten_at = NOW()
         FROM supplier_product sp
        WHERE sp.product_id = pe.product_id
          AND sp.supplier_id = $1
          AND pe.overwritten_at IS NULL`,
      [supplierId],
    );

    t.rows = Date.now() - tRows;

    await client.query('COMMIT');
    t.total = Date.now() - t.received;

    // У журнал сервера — там його видно через docker compose logs, і
    // саме туди варто дивитися, коли наступного разу «вантажиться
    // довго». Числа в мілісекундах.
    console.log(
      `[імпорт] ${req.file.originalname} — ${(t.bytes / 1024 / 1024).toFixed(1)} МБ, ` +
      `${parsed.rows.length} рядків, фото ${t.photosFound}: ` +
      `розбір ${t.parse}, зображення ${t.images}, рядки ${t.rows}, разом ${t.total}`,
    );

    res.json({
      timings: t,
      supplier: sup[0].name,
      mode,
      total: parsed.rows.length,
      created,
      updated,
      hidden,
      failed: failures.length,
      perSheet: parsed.perSheet,
      skippedSheets: parsed.skippedSheets,
      skipped: parsed.skipped ?? [],
      photoCoverage,
      errors: failures.slice(0, 10),
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (logId) {
      // Журнал пишемо поза відкоченою транзакцією, інакше запис про
      // невдачу зник би разом із нею
      await pool.query(
        `UPDATE price_import_log SET status = 'failed', error_log = $1, finished_at = NOW() WHERE id = $2`,
        [String(err.message).slice(0, 2000), logId],
      ).catch(() => {});
    }
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  } finally {
    client.release();
  }
});

// ─── ВИДАЛИТИ ВСЕ ВІД ПОСТАЧАЛЬНИКА ─────────────────────────
// Потрібне, коли завантажили не той файл: інакше помилкові позиції
// лишилися б у каталозі назавжди.
router.delete('/:supplierId/products', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const supplierId = Number(req.params.supplierId);
    await client.query('BEGIN');

    const { rowCount: removedLinks } = await client.query(
      'DELETE FROM supplier_product WHERE supplier_id = $1', [supplierId],
    );

    // Товари, що лишилися без жодного постачальника, у каталозі не
    // потрібні. Але ті, що вже фігурують у замовленнях, не чіпаємо —
    // видалити їх означало б зіпсувати історію покупок.
    const { rows: orphans } = await client.query(
      `DELETE FROM product p
       WHERE NOT EXISTS (SELECT 1 FROM supplier_product sp WHERE sp.product_id = p.id)
         AND NOT EXISTS (SELECT 1 FROM order_item oi WHERE oi.product_id = p.id)
       RETURNING p.id`,
    );

    const { rows: kept } = await client.query(
      `SELECT count(*)::int n FROM product p
       WHERE NOT EXISTS (SELECT 1 FROM supplier_product sp WHERE sp.product_id = p.id)`,
    );

    await client.query('COMMIT');
    res.json({
      removedSupplierLinks: removedLinks,
      deletedProducts: orphans.length,
      keptBecauseOrdered: kept[0].n,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

// ─── ЖУРНАЛ ЗАВАНТАЖЕНЬ ─────────────────────────────────────
router.get('/:supplierId/log', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT l.id, l.file_name, l.status, l.rows_total, l.rows_created,
              l.rows_updated, l.rows_failed, l.started_at, l.finished_at,
              e.full_name AS employee
       FROM price_import_log l
       LEFT JOIN employee e ON e.id = l.employee_id
       WHERE l.supplier_id = $1
       ORDER BY l.started_at DESC LIMIT 20`,
      [req.params.supplierId],
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

module.exports = router;

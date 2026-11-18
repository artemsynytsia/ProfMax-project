// ============================================================
//  routes/priceImport.js — завантаження прайсів постачальників
//
//  POST   /api/manager/import/:supplierId/preview  — перевірити без запису
//  POST   /api/manager/import/:supplierId          — виконати підтверджений план
//  DELETE /api/manager/import/:supplierId/products — прибрати все від постачальника
//  GET    /api/manager/import/:supplierId/log      — журнал завантажень
//
//  Режими завантаження:
//    replace — позиції з файлу оновлюються, а ті, яких
//                у новому файлі немає, позначаються недоступними. Історія
//                цін лишається, але товар зникає з продажу.
//    add (за замовчуванням) — лише додає й оновлює, нічого не приховує. Для випадку,
//              коли постачальник шле прайс частинами.
//
//  Усе робиться однією транзакцією: наполовину завантажений прайс гірший
//  за жоден, бо ціни в каталозі стануть сумішшю старих і нових.
// ============================================================

const router = require('express').Router();
const crypto = require('node:crypto');
const pool = require('../db');
const auth = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const uploadPrice = require('../middleware/uploadPrice');
const { getAdapter } = require('../importers');
const { extractImages, createPhotoSaver } = require('../importers/sheetImages');
const { matchPhotos } = require('../importers/photoMatch');
const { readSnapshot, buildPlan, planIdentity, issueToken, verifyToken } = require('./priceImportPlan');

router.use(auth, requireRole('manager'));

// ─── ЗАВАНТАЖИТИ ПРАЙС ──────────────────────────────────────
router.post(['/:supplierId', '/:supplierId/preview'], uploadPrice.single('file'), async (req, res, next) => {
  const client = await pool.connect();
  let logId = null;
  let transactionOpen = false;

  try {
    const supplierId = Number(req.params.supplierId);
    const mode = req.body?.mode === 'replace' ? 'replace' : 'add';
    const preview = req.path.endsWith('/preview');

    if (!req.file) return res.status(400).json({ error: 'Файл не надіслано' });

    const { rows: sup } = await client.query('SELECT id, name, code FROM supplier WHERE id = $1', [supplierId]);
    if (!sup.length) return res.status(404).json({ error: 'Постачальника не знайдено' });

    const adapter = getAdapter(sup[0].code);
    if (!adapter) {
      return res.status(422).json({
        error: `Для постачальника «${sup[0].name}» ще немає адаптера: невідомо, як читати його таблицю`,
      });
    }

    // Скільки коштує кожен етап. Без цих чисел питання «чому імпорт
    // довгий» вирішується здогадами, а здогади тут уже двічі виявилися
    // хибними: і база, і розпакування картинок на перевірці показали
    // секунди там, де очікувалися хвилини.
    const t = { received: Date.now(), bytes: req.file.buffer.length };

    // Розбираємо ДО транзакції: якщо файл не той, немає сенсу відкривати її
    const tParse = Date.now();
    let parsed;
    try { parsed = adapter.parse(req.file.buffer); }
    catch (error) { error.status = 422; throw error; }
    t.parse = Date.now() - tParse;
    // Preview reads a consistent snapshot and never creates logs or image files.
    await client.query(preview ? 'BEGIN ISOLATION LEVEL REPEATABLE READ' : 'BEGIN');
    transactionOpen = true;
    if (!preview) await client.query('SELECT id FROM supplier WHERE id = $1 FOR UPDATE', [supplierId]);
    const snapshot = await readSnapshot(client, supplierId);
    const plan = buildPlan(parsed, snapshot, mode);
    const identity = planIdentity({ supplierId, employeeId: req.user.id, mode, buffer: req.file.buffer, snapshot, parsed });
    if (preview) {
      await client.query('ROLLBACK');
      transactionOpen = false;
      const { rates: ignoredRates, ...publicPlan } = plan;
      return res.json({ ...publicPlan, preview: true, supplier: sup[0].name, mode,
        ...issueToken(identity), perSheet: parsed.perSheet, skippedSheets: parsed.skippedSheets, skipped: parsed.skipped ?? [] });
    }
    if (!verifyToken(req.body?.previewToken, identity)) {
      await client.query('ROLLBACK'); transactionOpen = false;
      return res.status(409).json({ needsPreview: true, error: 'План імпорту відсутній, застарів або дані змінилися. Перевірте файл ще раз.' });
    }
    if (!plan.canCommit) {
      await client.query('ROLLBACK'); transactionOpen = false;
      return res.status(422).json({ error: 'Імпорт заблоковано через помилки у плані', errors: plan.errors });
    }
    if (plan.counts.manualEdits && req.body?.confirmEdits !== 'true' && req.body?.confirmEdits !== true) {
      await client.query('ROLLBACK'); transactionOpen = false;
      return res.status(409).json({ needsConfirm: true, error: 'Підтвердьте перезапис ручних правок товарів із цього файлу.' });
    }
    // This journal entry must survive rollback of the actual import.
    await client.query('COMMIT'); transactionOpen = false;
    const { rows: durableLog } = await client.query(
      `INSERT INTO price_import_log (supplier_id, employee_id, file_name, status, rows_total, started_at)
       VALUES ($1, $2, $3, 'processing', $4, clock_timestamp()) RETURNING id`,
      [supplierId, req.user.id, req.file.originalname, parsed.rows.length]);
    logId = durableLog[0].id;
    await client.query('BEGIN'); transactionOpen = true;
    await client.query('SELECT id FROM supplier WHERE id = $1 FOR UPDATE', [supplierId]);
    await client.query(`SELECT p.id FROM product p JOIN supplier_product sp ON sp.product_id = p.id
      WHERE sp.supplier_id = $1 ORDER BY p.id FOR UPDATE OF p, sp`, [supplierId]);
    const lockedSnapshot = await readSnapshot(client, supplierId);
    if (planIdentity({ supplierId, employeeId: req.user.id, mode, buffer: req.file.buffer, snapshot: lockedSnapshot, parsed }) !== identity) {
      const error = new Error('Дані змінилися після перевірки. Побудуйте новий план імпорту.'); error.status = 409; error.needsPreview = true; throw error;
    }

    // Зображення читаємо лише після перевірки підтвердженого плану;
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

    const rates = plan.rates;
    const categoryId = Object.fromEntries(lockedSnapshot.categories.map((c) => [c.type, c.id]));

    let created = 0;
    let updated = 0;
    const failures = [];
    const seenSkus = [];
    const updatedProductIds = [];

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
                 image_url = CASE WHEN image_url LIKE '/uploads/terminus-photos%' THEN image_url ELSE COALESCE($8, image_url) END,
                 markup_percent = $9,
                 is_active = TRUE, updated_at = NOW()
             WHERE id = $7`,
            [row.name, catId, row.priceUnit, row.maxWidthMm, row.maxHeightMm, row.maxAreaM2, productId, photoUrl,
             markupPercent],
          );
        } else {
          const { rows: pr } = await client.query(
            `INSERT INTO product (category_id, name, price_unit, max_width_mm, max_height_mm, max_area_m2, image_url, markup_percent, is_active)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE) RETURNING id`,
            [catId, row.name, row.priceUnit, row.maxWidthMm, row.maxHeightMm, row.maxAreaM2, photoUrl, markupPercent],
          );
          productId = pr[0].id;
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
        if (existing.length) { updated++; updatedProductIds.push(productId); } else created++;
        seenSkus.push(row.sku);
      } catch (err) {
        await client.query('ROLLBACK TO SAVEPOINT row_sp');
        await client.query('RELEASE SAVEPOINT row_sp');
        failures.push({ sku: row.sku, error: err.message });
      }
    }

    // Режим заміни: позиції, яких у новому файлі немає, більше не
    // продаються. Не видаляємо — історія цін лишається, а тригер сам
    // прибере sale_price, бо доступних постачальників не лишиться.
    let hidden = 0;
    if (mode === 'replace' && (failures.length || !seenSkus.length)) {
      const error = new Error('Заміна скасована: не всі позиції вдалося зберегти. Каталог залишився без змін.');
      error.status = 422; error.failures = failures; throw error;
    }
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
        WHERE pe.product_id = ANY($1::int[])
          AND pe.overwritten_at IS NULL`,
      [updatedProductIds],
    );

    if (adapter.reconcile) await adapter.reconcile(client, { supplierId, successfulSkus: seenSkus, rows: parsed.rows,
      source: { filename: req.file.originalname, sha256: crypto.createHash('sha256').update(req.file.buffer).digest('hex') }, mode });

    t.rows = Date.now() - tRows;

    await client.query('COMMIT');
    transactionOpen = false;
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
    if (transactionOpen) await client.query('ROLLBACK').catch(() => {});
    if (logId) {
      // Журнал пишемо поза відкоченою транзакцією, інакше запис про
      // невдачу зник би разом із нею
      await client.query(
        `UPDATE price_import_log SET status = 'failed', rows_created = 0, rows_updated = 0,
           rows_failed = $3, error_log = $1, finished_at = clock_timestamp() WHERE id = $2`,
        [JSON.stringify(err.failures ?? [{ error: String(err.message).slice(0, 2000) }]), logId, err.failures?.length ?? 1],
      ).catch(() => {});
    }
    if (err.status) return res.status(err.status).json({ error: err.message, ...(err.needsPreview ? { needsPreview: true } : {}), ...(err.failures ? { errors: err.failures.slice(0, 10) } : {}) });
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

    const { rowCount: removedLinks, rows: removed } = await client.query(
      'DELETE FROM supplier_product WHERE supplier_id = $1 RETURNING product_id', [supplierId],
    );
    const affectedIds = [...new Set(removed.map((row) => row.product_id))];

    // Товари, що лишилися без жодного постачальника, у каталозі не
    // потрібні. Але ті, що вже фігурують у замовленнях, не чіпаємо —
    // видалити їх означало б зіпсувати історію покупок.
    const { rows: orphans } = await client.query(
      `DELETE FROM product p
       WHERE p.id = ANY($1::int[])
         AND NOT EXISTS (SELECT 1 FROM supplier_product sp WHERE sp.product_id = p.id)
         AND NOT EXISTS (SELECT 1 FROM order_item oi WHERE oi.product_id = p.id)
         AND NOT EXISTS (SELECT 1 FROM measurement_result mr WHERE mr.product_id = p.id)
         AND NOT EXISTS (SELECT 1 FROM product_configuration pc WHERE pc.product_id = p.id OR pc.model_product_id = p.id)
       RETURNING p.id`, [affectedIds],
    );

    const { rows: kept } = await client.query(
      `SELECT count(*)::int n FROM product p
       WHERE p.id = ANY($1::int[]) AND NOT EXISTS (SELECT 1 FROM supplier_product sp WHERE sp.product_id = p.id)`, [affectedIds],
    );

    await client.query('COMMIT');
    res.json({
      removedSupplierLinks: removedLinks,
      deletedProducts: orphans.length,
      keptBecauseOrdered: kept[0].n,
      keptBecauseReferenced: kept[0].n,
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

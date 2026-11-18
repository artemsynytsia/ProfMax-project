// ============================================================
//  scripts/check-catalog-edit.js — звірка правки зі справжньою базою
//
//  Тести перевіряють арифметику. Цей скрипт перевіряє інше: що тригер
//  recalc_sale_price справді спрацьовує на наш UPDATE і дає ту ціну, яку
//  пообіцяв markupFromPrice. Помилку такого роду тест не побачить —
//  вона живе не в коді, а на межі коду й бази.
//
//  Транзакція завжди відкочується: скрипт запускають на робочій базі.
//
//  Запуск:
//    node scripts/check-catalog-edit.js
// ============================================================

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const pool = require('../db');
const { markupFromPrice, maxPriceFor } = require('../routes/catalogEdit');

(async () => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Беремо справжню групу з кількох рядків — саме на них видно, що
    // однакова НАЦІНКА зберігає розкид, а однакова ціна знищила б його.
    const { rows: groups } = await client.query(`
      SELECT p.name, COALESCE(p.image_url, '') AS img, COUNT(*)::int AS n
        FROM product p
        JOIN supplier_product sp ON sp.product_id = p.id AND sp.is_available
       WHERE p.is_active AND p.sale_price IS NOT NULL
       GROUP BY 1, 2 HAVING COUNT(*) > 1
       ORDER BY COUNT(*) DESC LIMIT 1`);

    if (!groups.length) throw new Error('У базі немає жодної групи з кількох рядків');
    const { name, img, n } = groups[0];
    console.log(`Група: «${name}» — ${n} рядків\n`);

    const { rows: before } = await client.query(
      `SELECT p.id, p.sale_price,
              (SELECT MIN(cost_price) FROM supplier_product WHERE product_id = p.id AND is_available) cost
         FROM product p WHERE p.name = $1 AND COALESCE(p.image_url,'') = $2 AND p.is_active
        ORDER BY p.sale_price`, [name, img]);

    const minCost = Math.min(...before.map((r) => Number(r.cost)));
    const target = Math.round(minCost * 1.8 * 100) / 100;
    const markup = markupFromPrice(target, minCost);

    console.log(`Собівартість найдешевшого: ${minCost}`);
    console.log(`Ціль: ${target}   Націнка: ${markup}%   Стеля ціни: ${maxPriceFor(minCost)}\n`);

    await client.query('UPDATE product SET markup_percent = $1 WHERE id = ANY($2::int[])',
      [markup, before.map((r) => r.id)]);

    const { rows: after } = await client.query(
      'SELECT id, sale_price FROM product WHERE id = ANY($1::int[]) ORDER BY sale_price',
      [before.map((r) => r.id)]);

    const cheapest = Number(after[0].sale_price);
    console.log(`Ціна найдешевшого після правки: ${cheapest}  (хотіли ${target})`);
    console.log(cheapest === target ? '✔ тригер дав рівно задану ціну' : '✘ РОЗБІЖНІСТЬ');

    const spreadBefore = new Set(before.map((r) => String(r.sale_price))).size;
    const spreadAfter = new Set(after.map((r) => String(r.sale_price))).size;
    console.log(`\nРізних цін у групі: було ${spreadBefore}, стало ${spreadAfter}`);
    console.log(spreadAfter > 1 ? '✔ розкид варіантів збережено' : '✘ розкид знищено');

    // ── Назва йде на ВСІ рядки групи, і згортання не розпадається ──
    const renamed = `${name} (перевірка)`;
    await client.query('UPDATE product SET name = $1 WHERE id = ANY($2::int[])',
      [renamed, before.map((r) => r.id)]);
    const { rows: groupsAfter } = await client.query(
      `SELECT COUNT(*)::int n FROM product
        WHERE name = $1 AND COALESCE(image_url,'') = $2 AND is_active`, [renamed, img]);
    console.log(`\nПісля перейменування в групі: ${groupsAfter[0].n} рядків (було ${n})`);
    console.log(groupsAfter[0].n === n ? '✔ група не розпалась' : '✘ ГРУПА РОЗПАЛАСЬ');

    // ── Товар без доступного постачальника ціни не має ──
    const { rows: orphan } = await client.query(`
      SELECT p.id FROM product p
       WHERE p.is_active AND NOT EXISTS (
         SELECT 1 FROM supplier_product sp
          WHERE sp.product_id = p.id AND sp.is_available)
       LIMIT 1`);
    if (orphan.length) {
      const { rows: op } = await client.query('SELECT sale_price FROM product WHERE id = $1', [orphan[0].id]);
      console.log(`\nТовар без постачальника (id ${orphan[0].id}): sale_price = ${op[0].sale_price}`);
      console.log(op[0].sale_price === null ? '✔ ціни немає — ендпоїнт мусить відмовити' : '✘ ціна є, хоч постачальника немає');
    } else {
      console.log('\nТоварів без доступного постачальника в базі немає — випадок не перевірено');
    }

    // ── Імпорт гасить живі правки саме цього постачальника ──
    const { rows: sup } = await client.query(`
      SELECT sp.supplier_id, sp.product_id
        FROM supplier_product sp WHERE sp.is_available LIMIT 1`);
    if (sup.length) {
      const { supplier_id, product_id } = sup[0];
      await client.query(
        `INSERT INTO product_edit (product_id, field, old_value, new_value)
         VALUES ($1, 'price', '100', '200')`, [product_id]);

      // Копія запиту з routes/priceImport.js — це навмисне. Скрипт перевіряє,
      // чи справді той запит на реальній базі гасить правки, як і заявлено.
      // Якби тест імпортував той самий запит, перевірка звірялася б сама із
      // собою і завжди проходила, байдуже, що насправді робить код.
      // Якщо запит у routes/priceImport.js зміниться, копію треба оновити
      // в тому ж коміті — інакше скрипт і далі друкуватиме ✔ для поведінки,
      // якої в продакшні вже немає.
      await client.query(
        `UPDATE product_edit pe SET overwritten_at = NOW()
           FROM supplier_product sp
          WHERE sp.product_id = pe.product_id AND sp.supplier_id = $1
            AND pe.overwritten_at IS NULL`, [supplier_id]);

      const { rows: live } = await client.query(
        `SELECT COUNT(*)::int n FROM product_edit
          WHERE product_id = $1 AND overwritten_at IS NULL`, [product_id]);
      console.log(`\nЖивих правок після імпорту: ${live[0].n}`);
      console.log(live[0].n === 0 ? '✔ імпорт погасив правку' : '✘ правка лишилась живою');
    }

    // ── Зняття фото гасить image_url в УСІХ рядках групи, а не в одному ──
    // Спершу ставимо фіктивне фото всім рядкам групи — незалежно від того,
    // було воно в них до перевірки чи ні, — щоб зняття справді щось міняло,
    // а не збігалося з уже порожнім станом. Потім той самий UPDATE, що в
    // роутері (гілка edit.remove): помилка на межі коду й бази тут — це
    // коли WHERE id = ANY($1::int[]) чіпляє лише перший рядок замість
    // усього масиву.
    const groupIds = before.map((r) => r.id);
    await client.query("UPDATE product SET image_url = 'check-catalog-edit.jpg' WHERE id = ANY($1::int[])",
      [groupIds]);
    const { rows: withPhoto } = await client.query(
      `SELECT COUNT(*)::int total, COUNT(image_url)::int "withImg"
         FROM product WHERE id = ANY($1::int[])`, [groupIds]);
    console.log(`\nПеред зняттям фото: ${withPhoto[0].total} рядків групи, з фото ${withPhoto[0].withImg}`);

    await client.query('UPDATE product SET image_url = NULL, updated_at = NOW() WHERE id = ANY($1::int[])',
      [groupIds]);
    const { rows: afterRemove } = await client.query(
      `SELECT COUNT(*)::int total, COUNT(image_url)::int "withImg"
         FROM product WHERE id = ANY($1::int[])`, [groupIds]);
    console.log(`Після зняття фото: ${afterRemove[0].total} рядків групи, з фото лишилось ${afterRemove[0].withImg}`);
    console.log(afterRemove[0].withImg === 0 ? '✔ фото знято в усіх рядках групи' : '✘ ФОТО ЛИШИЛОСЬ У ЧАСТИНІ РЯДКІВ');

    await client.query('ROLLBACK');
    console.log('\nROLLBACK — база не змінилась.');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('ПОМИЛКА:', err.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
})();

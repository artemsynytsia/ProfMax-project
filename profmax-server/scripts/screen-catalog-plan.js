// Read-only plan by default. Applying this plan is a separate publication step.
const SCREEN = [
  ['СКРІН ПРЕСТИЖ 36', 'Престиж 36', false, 24],
  ['СКРІН ПРЕСТИЖ 36 з планкою', 'Престиж 36', true, 24],
  ['СКРІН ЕЛІТ 32', 'Еліт 32', false, 24],
  ['СКРІН ЕЛІТ 32 з планкою', 'Еліт 32', true, 24],
  ['СКРІН Преміум 19', 'Преміум 19', false, 12],
].map(([system, label, rail, count]) => ({ system, count,
  before: `Ролета SCREEN ${system}`,
  after: `Рулонна штора SCREEN «${label}»${rail ? ' з планкою' : ''}`,
}));

async function prepare(client, apply = false, validate = async () => {}) {
  await client.query('BEGIN');
  try {
    const summary = [];
    for (const item of SCREEN) {
      const { rows } = await client.query(`SELECT p.id, p.name, pc.extra
        FROM product p JOIN category c ON c.id=p.category_id
        JOIN product_characteristic pc ON pc.product_id=p.id
        WHERE c.type='shutters' AND p.name IN ($1,$2)
          AND pc.extra->>'Система'=$3 FOR UPDATE OF p, pc`,
      [item.before, item.after, item.system]);
      if (rows.length !== item.count || rows.some(r =>
        !/^SCR\s/i.test(r.extra['Тканина'] || '') ||
        !['protective', 'roller'].includes(r.extra.subcategory))) {
        throw new Error(`SCREEN scope mismatch: ${item.system} (${rows.length}/${item.count})`);
      }
      summary.push({ ...item, variants: rows.length, ids: rows.map(r => r.id) });
      if (apply) {
        const ids = rows.map(r => r.id);
        await client.query('UPDATE product SET name=$1 WHERE id=ANY($2::int[])', [item.after, ids]);
        await client.query(`UPDATE product_characteristic
          SET extra=jsonb_set(extra,'{subcategory}','"roller"'::jsonb)
          WHERE product_id=ANY($1::int[])`, [ids]);
      }
    }
    if (apply) await validate(summary);
    await client.query(apply ? 'COMMIT' : 'ROLLBACK');
    return summary;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

if (require.main === module) {
  require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
  const pool = require('../db');
  (async () => {
    const client = await pool.connect();
    try { console.log(JSON.stringify(await prepare(client, process.argv.includes('--apply')), null, 2)); }
    finally { client.release(); await pool.end(); }
  })().catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { SCREEN, prepare };

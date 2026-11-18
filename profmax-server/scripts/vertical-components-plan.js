const assert = require('node:assert/strict');
const { COMPONENTS, OLD_NAME, OLD_GROUP, componentSpecs } = require('../importers/valkoVerticalComponents');
async function prepare(client, apply = false, validate = async () => {}) {
  await client.query('BEGIN');
  try {
    const summary = [];
    for (const item of COMPONENTS) {
      const { rows } = await client.query(`SELECT p.id,p.name,p.price_unit,p.sale_price,p.is_active,c.type,pc.extra
        FROM product p JOIN category c ON c.id=p.category_id
        JOIN product_characteristic pc ON pc.product_id=p.id
        WHERE p.id=$1 FOR UPDATE OF p,pc`, [item.id]);
      const row = rows[0];
      assert.ok(row && row.type === 'shutters' && row.is_active && row.price_unit === item.unit, `Scope mismatch for ${item.id}`);
      const old = row.name === OLD_NAME && row.extra.subcategory === 'blinds'
        && row.extra['Тип'] === item.label && row.extra['Розмір ламелі'] === OLD_GROUP;
      const done = row.name === item.name && row.extra.subcategory === 'components'
        && row.extra['Тип комплектуючого'] === item.type && row.extra['Розмір'] === item.size
        && !('Розмір ламелі' in row.extra) && !('Тип' in row.extra);
      assert.ok(old || done, `Unexpected state for ${item.id}`);
      const extra = { ...row.extra };
      delete extra['Тип']; delete extra['Розмір ламелі'];
      Object.assign(extra, componentSpecs(item), { subcategory: 'components' });
      summary.push({ id:item.id, before:row.name, after:item.name, price:row.sale_price, unit:item.unit, extra });
      if (apply && old) {
        await client.query('UPDATE product SET name=$1 WHERE id=$2', [item.name,item.id]);
        await client.query('UPDATE product_characteristic SET extra=$1::jsonb WHERE product_id=$2', [JSON.stringify(extra),item.id]);
      }
    }
    if (apply) await validate(summary);
    await client.query(apply ? 'COMMIT' : 'ROLLBACK');
    return summary;
  } catch (error) { await client.query('ROLLBACK'); throw error; }
}
if (require.main === module) {
  require('dotenv').config({path:require('path').join(__dirname,'..','.env')});
  const pool = require('../db');
  (async()=>{ const client=await pool.connect();
    try { console.log(JSON.stringify(await prepare(client,process.argv.includes('--apply')),null,2)); }
    finally { client.release();await pool.end(); }
  })().catch(error=>{console.error(error.message);process.exitCode=1;});
}
module.exports = { prepare };

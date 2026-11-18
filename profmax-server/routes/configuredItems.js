const { normalizeItems } = require('./orderItems');
const {resolveFabricShutter}=require('./fabricShutterItem');
const fabricIds=new Set(require('./fabricShuttersProducts.json').map(p=>900000+Number(p.id)));
const { resolveWindowsillItem } = require('./windowsillOrderItem');
const { catalogMoney } = require('./currency');
const { terminusFilmSnapshot } = require('./terminusFilmSnapshot');

const configurationColumns = `
  pc.id AS configuration_id, pc.model_product_id, pc.product_id, pc.kind,
  pc.decor, pc.glass, pc.width_mm, pc.height_mm, pc.composition, pc.source,
  p.name AS product_name, p.sale_price, p.catalog_price_amount, p.catalog_price_currency, p.image_url`;

function configurationSnapshot(row) {
  const configuration = row.kind === 'leaf' ? 'Полотно' : 'Комплект';
  const modelName = row.source?.model ? `${row.source.brand || 'Gorgania'} ${row.source.model}` : row.product_name;
  return {
    name: `${modelName} · ${configuration.toLowerCase()} · ${row.decor}${row.glass ? ` · ${(row.source?.variantLabel || 'Скло').toLocaleLowerCase('uk-UA')} ${row.glass}` : ''} · ${row.width_mm} × ${row.height_mm} мм`,
    kind: row.kind, decor: row.decor, glass: row.glass,
    width_mm: row.width_mm, height_mm: row.height_mm,
    composition: row.composition,
    source: row.source,
  };
}

async function listConfigurations(client, modelId) {
  const { rows } = await client.query(
    `SELECT ${configurationColumns}
       FROM product_configuration pc
       JOIN product p ON p.id=pc.product_id
       JOIN product model ON model.id=pc.model_product_id
      WHERE pc.model_product_id=$1 AND pc.is_active AND p.is_active AND model.is_active
        AND p.catalog_price_currency='UAH' AND model.catalog_price_currency='UAH'
        AND COALESCE(p.catalog_price_amount,p.sale_price) > 0
      ORDER BY pc.id`, [modelId]);
  return rows;
}

async function resolveOrderItems(client, raw, { skipUnavailable = false } = {}) {
  const items = normalizeItems(raw);
  const resolved = [];
  for (const item of items) {
    if(item.fabric_shutter){resolved.push(await resolveFabricShutter(client,item));continue;}
    if(fabricIds.has(item.product_id))throw Object.assign(new Error('Оберіть тканину, розміри й механізм ролети.'),{status:400});
    if (item.windowsill_decor) {
      resolved.push(await resolveWindowsillItem(client,item));
      continue;
    }
    if (item.configuration_id) {
      const { rows } = await client.query(
        `SELECT ${configurationColumns}
           FROM product_configuration pc
           JOIN product p ON p.id=pc.product_id
           JOIN product model ON model.id=pc.model_product_id
          WHERE pc.id=$1 AND pc.product_id=$2 AND pc.is_active AND p.is_active AND model.is_active
            AND p.catalog_price_currency='UAH' AND model.catalog_price_currency='UAH'
          FOR SHARE OF pc, p, model`, [item.configuration_id, item.product_id]);
      if (!rows.length || !(Number(rows[0].catalog_price_amount ?? rows[0].sale_price) > 0)) {
        throw Object.assign(new Error('Вибрана комплектація недоступна. Оновіть вибір дверей.'), { status: 409 });
      }
      const row = rows[0];
      resolved.push({ ...item, ...catalogMoney(row), snapshot: configurationSnapshot(row) });
    } else {
      const { rows } = await client.query(`SELECT name,image_url,sale_price,catalog_price_amount,catalog_price_currency,
        (SELECT extra FROM product_characteristic WHERE product_id=product.id) AS variant_extra,
        EXISTS(SELECT 1 FROM product_configuration cfg WHERE cfg.model_product_id=product.id OR cfg.product_id=product.id) AS requires_configuration
        FROM product WHERE id=$1 AND is_active FOR SHARE`, [item.product_id]);
      if (rows[0]?.requires_configuration) throw Object.assign(new Error('Оберіть комплектацію дверей.'), { status: 400 });
      if (!rows.length || !(Number(rows[0].catalog_price_amount ?? rows[0].sale_price) > 0)) {
        if (skipUnavailable) continue;
        throw Object.assign(new Error('Деякі товари недоступні або не мають ціни.'), { status: 409 });
      }
      resolved.push({ ...item, ...catalogMoney(rows[0]), snapshot: terminusFilmSnapshot(item.product_id,rows[0]) });
    }
  }
  return resolved;
}

async function insertOrderItems(client, orderId, items) {
  for (const item of items) await client.query(
    `INSERT INTO order_item (order_id,product_id,quantity,price,configuration_id,configuration_snapshot,price_currency)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [orderId, item.product_id, item.quantity, item.price, item.configuration_id ?? null, item.snapshot,item.price_currency || 'UAH']);
}

module.exports = { listConfigurations, resolveOrderItems, insertOrderItems, configurationSnapshot };

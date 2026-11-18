const { normalizeConfigurations } = require('./configurations');

// Caller owns the import transaction. Only successfully upserted supplier SKUs participate.
async function reconcile(client, { supplierId, successfulSkus, rows, source = {}, mode = 'add' }) {
  const allowed = new Set(successfulSkus);
  const models = normalizeConfigurations(rows.filter(row => allowed.has(row.sku)), source);
  const { rows: mapped } = await client.query('SELECT sp.supplier_sku,sp.product_id,p.category_id,p.sale_price,p.image_url FROM supplier_product sp JOIN product p ON p.id=sp.product_id WHERE sp.supplier_id=$1 AND sp.supplier_sku=ANY($2::text[])', [supplierId, successfulSkus]);
  const products = new Map(mapped.map(row => [row.supplier_sku, row]));
  const touchedModels = new Set();
  let configurations = 0;
  for (const model of models) {
    if (model.prices.some(price => !products.has(price.key))) throw new Error(`Missing imported SKU for ${model.model}`);
    const ids = model.prices.map(price => products.get(price.key).product_id);
    const { rows: existing } = await client.query('SELECT DISTINCT model_product_id FROM product_configuration WHERE product_id=ANY($1::int[])', [ids]);
    if (existing.length > 1) throw new Error(`Ambiguous catalog models for ${model.model}`);
    let modelId = existing[0]?.model_product_id;
    if (!modelId) {
      const first = products.get(model.prices[0].key);
      const setPrices = model.prices.filter(p => p.row.sku.endsWith('/set')).map(p => Number(products.get(p.key).sale_price));
      const { rows:[inserted] } = await client.query('INSERT INTO product(category_id,name,description,sale_price,image_url,is_manual) VALUES($1,$2,$3,$4,$5,TRUE) RETURNING id', [first.category_id, `Міжкімнатні двері Gorgania ${model.model}`, 'Оберіть комплектацію, декор і розмір. Фото показує модель; декор уточнюйте за зразком.', Math.min(...(setPrices.length ? setPrices : model.prices.map(p => Number(products.get(p.key).sale_price)))), first.image_url]);
      modelId = inserted.id;
      await client.query('INSERT INTO product_characteristic(product_id,extra) VALUES($1,$2)', [modelId, { subcategory:'interior', 'Модель':model.model, variantLabel:model.variantLabel }]);
    }
    touchedModels.add(modelId);
    // Old configurations remain addressable by historical orders, but leave active selection.
    await client.query('UPDATE product_configuration SET is_active=FALSE WHERE model_product_id=$1 AND product_id=ANY($2::int[])', [modelId,ids]);
    for (const c of model.configurations) {
      await client.query(`INSERT INTO product_configuration(model_product_id,product_id,kind,decor,glass,width_mm,height_mm,composition,source,is_active) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE) ON CONFLICT(model_product_id,kind,decor,glass,width_mm,height_mm) DO UPDATE SET product_id=EXCLUDED.product_id,composition=EXCLUDED.composition,source=EXCLUDED.source,is_active=TRUE`, [modelId, products.get(c.priceKey).product_id, c.kind,c.decor,c.glass,c.width_mm,c.height_mm,c.composition,{...c.source,supplierId,priceKey:c.priceKey}]);
      configurations++;
    }
  }
  if (mode === 'replace') await client.query(`UPDATE product_configuration pc SET is_active=FALSE FROM supplier_product sp WHERE sp.product_id=pc.product_id AND sp.supplier_id=$1 AND sp.is_available=FALSE`,[supplierId]);
  // Refresh all this supplier's model cards, including models wholly absent in replace.
  const { rows: related } = await client.query('SELECT DISTINCT pc.model_product_id FROM product_configuration pc JOIN supplier_product sp ON sp.product_id=pc.product_id WHERE sp.supplier_id=$1',[supplierId]);
  for (const row of related) touchedModels.add(row.model_product_id);
  for (const modelId of touchedModels) {
    const { rows:[totals] } = await client.query(`SELECT count(*)::int AS active_count,COALESCE(MIN(p.sale_price) FILTER(WHERE pc.kind='set'),MIN(p.sale_price)) AS price FROM product_configuration pc JOIN product p ON p.id=pc.product_id WHERE pc.model_product_id=$1 AND pc.is_active=TRUE`,[modelId]);
    const { rows:[parent] } = await client.query('SELECT p.is_active,p.is_manual,pc.extra FROM product p LEFT JOIN product_characteristic pc ON pc.product_id=p.id WHERE p.id=$1',[modelId]);
    if (totals.active_count) {
      // Aggregate cards have no supplier row: their price is managed here,
      // so generic category/markup recalculation must preserve it.
      await client.query('UPDATE product SET sale_price=$2,is_manual=TRUE WHERE id=$1',[modelId,totals.price]);
      // Only undo our own automatic hiding; preserve an operator's disabled card.
      if (parent.extra?.gorganiaAutoHidden) {
        await client.query('UPDATE product SET is_active=TRUE WHERE id=$1',[modelId]);
        await client.query("UPDATE product_characteristic SET extra=extra-'gorganiaAutoHidden' WHERE product_id=$1",[modelId]);
      }
    } else if (parent.is_active) {
      await client.query('UPDATE product SET is_active=FALSE WHERE id=$1',[modelId]);
      await client.query("UPDATE product_characteristic SET extra=COALESCE(extra,'{}'::jsonb)||'{\"gorganiaAutoHidden\":true}'::jsonb WHERE product_id=$1",[modelId]);
    }
  }
  return { models:models.length, configurations };
}
module.exports = { reconcile };

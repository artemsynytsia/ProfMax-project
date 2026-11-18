async function resolveWindowsillItem(client, item) {
  const {rows} = await client.query(`SELECT p.*,pc.extra FROM product p
    JOIN category c ON c.id=p.category_id JOIN product_characteristic pc ON pc.product_id=p.id
    WHERE p.id=$1 AND p.is_active AND c.type='windowsills' AND pc.extra->>'subcategory'='pvc'
    FOR SHARE OF p,pc`,[item.product_id]);
  const p=rows[0];
  const color=p?.extra?.['Кольори']?.find(c=>c.name===item.windowsill_decor && c.image_url?.startsWith('/uploads/'));
  const price=Number(p?.catalog_price_amount ?? p?.sale_price);
  if (!color || !(price>0) || p.price_unit!=='lm' || (p.catalog_price_currency && p.catalog_price_currency!=='UAH')) {
    throw Object.assign(new Error('Декор або ціна підвіконня змінилися. Оновіть вибір.'),{status:409});
  }
  return {...item,price,price_currency:'UAH',snapshot:{kind:'windowsill',name:`${p.name} · ${color.name}`,
    decor:color.name,image_url:color.image_url,price_unit:'lm',
    composition:`Декор: ${color.name}${p.extra['Ширина'] ? ' · Ширина: '+p.extra['Ширина'] : ''}`}};
}
module.exports={resolveWindowsillItem};

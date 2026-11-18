const test = require('node:test');
const assert = require('node:assert/strict');
const { catalogMoney, summarizeMoney } = require('./currency');
const { resolveOrderItems, insertOrderItems } = require('./configuredItems');

test('legacy UAH keeps its amount; explicit USD requires a source amount', () => {
  assert.deepEqual(catalogMoney({sale_price:'8153.00'}),{price:8153,price_currency:'UAH'});
  assert.deepEqual(catalogMoney({sale_price:2000,catalog_price_amount:'48.00',catalog_price_currency:'USD'}),{price:48,price_currency:'USD'});
  assert.throws(()=>catalogMoney({sale_price:2000,catalog_price_currency:'USD'}),/підтвердженої/);
});
test('mixed totals never add dollars to hryvnias and preserve cents', () => {
  assert.deepEqual(summarizeMoney([{price:8153,quantity:1},{price:48,quantity:2,price_currency:'USD'}]),{totals_by_currency:{UAH:8153,USD:96},pricing_requires_conversion:true,total_amount:null});
  assert.deepEqual(summarizeMoney([{price:0.1,quantity:3},{price:0.2,quantity:1}]),{totals_by_currency:{UAH:0.5},pricing_requires_conversion:false,total_amount:0.5});
});
test('forged client prices and currencies do not affect authoritative snapshots', async () => {
  const client={query:async()=>({rows:[{sale_price:2000,catalog_price_amount:48,catalog_price_currency:'USD',requires_configuration:false}]})};
  const result=await resolveOrderItems(client,[{product_id:7,quantity:2,price:1,price_currency:'UAH',currency:'EUR'}]);
  assert.equal(result[0].price,48); assert.equal(result[0].price_currency,'USD');
  const writes=[];await insertOrderItems({query:async(sql,args)=>writes.push({sql,args})},11,result);
  assert.equal(writes[0].args[3],48);assert.equal(writes[0].args[6],'USD');
});
test('missing and invalid currency amounts cannot silently become a UAH price', async () => {
  assert.throws(()=>catalogMoney({sale_price:42,catalog_price_amount:48,catalog_price_currency:'EUR'}));
  const client={query:async()=>({rows:[{sale_price:2000,catalog_price_amount:null,catalog_price_currency:'USD'}]})};
  await assert.rejects(resolveOrderItems(client,[{product_id:7,quantity:1}]),{status:409});
});

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { Pool } = require('pg');
const jwt = require('jsonwebtoken');

// Explicit opt-in and fixed local ports prevent this suite touching production.
const enabled = process.env.PROFMAX_INTEGRATION === 'local-configurations';
const suite = enabled ? test : test.skip;
let pool, customerCookie, managerCookie, choices;
const createdOrders = [];
let customerId;

before(async () => {
  if (!enabled) return;
  assert.equal(process.env.DB_HOST, '127.0.0.1');
  assert.equal(process.env.DB_PORT, '55432');
  pool = new Pool({ host:'127.0.0.1', port:55432, database:process.env.DB_DATABASE, user:process.env.DB_USER, password:process.env.DB_PASSWORD });
  const { rows:[customer] } = await pool.query("INSERT INTO customer(first_name,phone) VALUES('Інтеграційний тест','+380000009999') ON CONFLICT(phone) DO UPDATE SET first_name=EXCLUDED.first_name RETURNING id");
  customerId = customer.id;
  const { rows:[manager] } = await pool.query("SELECT id FROM employee WHERE login='test-manager'");
  customerCookie = `token=${jwt.sign({ id:customerId, role:'customer', first_name:'Інтеграційний тест' },process.env.JWT_SECRET)}`;
  managerCookie = `token=${jwt.sign({ id:manager.id, role:'manager', first_name:'Тестовий менеджер' },process.env.JWT_SECRET)}`;
  choices = await (await fetch('http://127.0.0.1:5001/api/products/6814/configurations')).json();
  assert.equal(choices.length,200);
});

async function request(items, path='/api/orders', cookie=customerCookie, extra={}) {
  const response = await fetch(`http://127.0.0.1:5001${path}`, { method:'POST', signal:AbortSignal.timeout(10000), headers:{'Content-Type':'application/json',Cookie:cookie}, body:JSON.stringify({items,...extra}) });
  const body = await response.json();
  if (body.order_id) createdOrders.push(body.order_id);
  return { status:response.status, body };
}
const item = (choice, extra={}) => ({product_id:choice.product_id,configuration_id:choice.configuration_id,quantity:1,...extra});

suite('server price and composition override forged client data; manager receives the saved selection', async () => {
  const choice = choices.find((row) => row.kind==='leaf' && row.decor==='ПП білий мат' && row.glass==='чорне' && row.width_mm===800);
  const response = await request([item(choice,{price:1,configuration_snapshot:{name:'Підміна',composition:'Усе включено'}})]);
  assert.equal(response.status,201,JSON.stringify(response.body));
  assert.equal(response.body.total,5845);
  const {rows:[saved]} = await pool.query('SELECT price,configuration_snapshot FROM order_item WHERE order_id=$1',[response.body.order_id]);
  assert.equal(Number(saved.price),5845);
  assert.equal(saved.configuration_snapshot.width_mm,800);
  assert.equal(saved.configuration_snapshot.glass,'чорне');
  assert.equal(saved.configuration_snapshot.composition,'Лише полотно');
  const orders = await (await fetch('http://127.0.0.1:5001/api/manager/orders',{headers:{Cookie:managerCookie}})).json();
  const order = orders.find((row) => row.id===response.body.order_id);
  assert.match(order.items[0].name,/800 × 2000/);
  assert.equal(order.items[0].configuration.decor,'ПП білий мат');
});

suite('different widths of one priced product remain separate; exact duplicates merge', async () => {
  const a=choices[0], b=choices.find((row) => row.product_id===a.product_id && row.glass===a.glass && row.width_mm!==a.width_mm);
  const response=await request([item(a),item(a),item(b)]);
  assert.equal(response.status,201,JSON.stringify(response.body));
  const {rows}=await pool.query('SELECT configuration_id,quantity FROM order_item WHERE order_id=$1 ORDER BY id',[response.body.order_id]);
  assert.equal(rows.length,2);
  assert.deepEqual(rows.map((row)=>row.quantity),[2,1]);
});

suite('missing or mismatched configurations are rejected and create no order', async () => {
  const {rows:[beforeCount]}=await pool.query('SELECT count(*)::int count FROM "order"');
  assert.equal((await request([item(choices[0],{product_id:6814})])).status,409);
  assert.equal((await request([{product_id:6814,quantity:1}])).status,400);
  assert.equal((await request([item(choices[0],{configuration_id:999999})])).status,409);
  assert.equal((await request([item(choices[0],{quantity:0})])).status,400);
  const {rows:[afterCount]}=await pool.query('SELECT count(*)::int count FROM "order"');
  assert.equal(afterCount.count,beforeCount.count);
});

suite('disabled configuration is rejected; saved snapshots survive later catalogue changes', async () => {
  const choice=choices[0];
  const response=await request([item(choice)]);
  assert.equal(response.status,201);
  await pool.query('UPDATE product_configuration SET is_active=FALSE WHERE id=$1',[choice.configuration_id]);
  try { assert.equal((await request([item(choice)])).status,409); }
  finally { await pool.query('UPDATE product_configuration SET is_active=TRUE WHERE id=$1',[choice.configuration_id]); }
  const {rows:[original]}=await pool.query('SELECT name,sale_price FROM product WHERE id=$1',[choice.product_id]);
  await pool.query("UPDATE product SET name='Нова назва',sale_price=12345 WHERE id=$1",[choice.product_id]);
  try {
    const latest=await request([item(choice,{price:1})]);
    assert.equal(latest.status,201); assert.equal(latest.body.total,12345);
    const {rows:[saved]}=await pool.query('SELECT price,configuration_snapshot FROM order_item WHERE order_id=$1',[response.body.order_id]);
    assert.equal(Number(saved.price),Number(original.sale_price));
    assert.ok(!saved.configuration_snapshot.name.includes('Нова назва'));
  } finally { await pool.query('UPDATE product SET name=$2,sale_price=$3 WHERE id=$1',[choice.product_id,original.name,original.sale_price]); }
});

suite('manager adds exact configurations, merges matching rows and rejects missing choices', async () => {
  const a=choices[0], b=choices.find(row=>row.product_id===a.product_id && row.width_mm!==a.width_mm);
  const created=await request([item(a)]);
  const path=`/api/manager/orders/${created.body.order_id}/items`;
  assert.equal((await request([],path,managerCookie,item(a))).status,201);
  assert.equal((await request([],path,managerCookie,item(b))).status,201);
  assert.equal((await request([],path,managerCookie,{product_id:6814,quantity:1})).status,400);
  const {rows}=await pool.query('SELECT configuration_id,quantity,configuration_snapshot FROM order_item WHERE order_id=$1 ORDER BY id',[created.body.order_id]);
  assert.equal(rows.length,2);
  assert.deepEqual(rows.map(row=>row.quantity),[2,1]);
  assert.equal(rows[1].configuration_snapshot.width_mm,b.width_mm);
});

suite('measurement request stores configuration and exposes it to manager and customer', async () => {
  const response=await request([item(choices[0])],'/api/orders/measurement',customerCookie,{first_name:'Інтеграційний тест',phone:'+380000009999',address:'Тестова адреса, без виїзду'});
  assert.equal(response.status,201,JSON.stringify(response.body));
  assert.equal(response.body.items_added,1);
  const orders=await (await fetch('http://127.0.0.1:5001/api/orders',{headers:{Cookie:customerCookie}})).json();
  assert.equal(orders.find((row)=>row.id===response.body.order_id).items[0].configuration.width_mm,choices[0].width_mm);
  const manager=await (await fetch('http://127.0.0.1:5001/api/manager/orders',{headers:{Cookie:managerCookie}})).json();
  assert.equal(manager.find((row)=>row.id===response.body.order_id).items[0].configuration.kind,choices[0].kind);
});

after(async () => {
  if (!pool) return;
  if (customerId) {
    // Only data owned by this synthetic account in the fixed local test DB.
    const {rows}=await pool.query('SELECT id FROM "order" WHERE customer_id=$1',[customerId]);
    const ids=rows.map((row)=>row.id);
    if (ids.length) {
      for (const table of ['measurement_request','installation_request','notification','payment','chat_threads'])
        await pool.query(`DELETE FROM ${table} WHERE order_id=ANY($1::int[])`,[ids]);
      await pool.query('DELETE FROM "order" WHERE id=ANY($1::int[])',[ids]);
    }
  }
  await pool.end();
});

const test = require('node:test');
const assert = require('node:assert');
const { normalizeItems, MAX_QUANTITY } = require('./orderItems');

test('порожній список і не-масив дають порожній результат', () => {
  for (const empty of [undefined, null, [], 'двері', 42, {}]) {
    assert.deepEqual(normalizeItems(empty), [], `не впорався зі значенням ${JSON.stringify(empty)}`);
  }
});

test('позиція зводиться до id та кількості', () => {
  assert.deepEqual(normalizeItems([{ product_id: 7, quantity: 2 }]), [{ product_id: 7, quantity: 2 }]);
});

test('без кількості вважаємо одну штуку', () => {
  assert.deepEqual(normalizeItems([{ product_id: 7 }]), [{ product_id: 7, quantity: 1 }]);
});

test('ціна з тіла запиту не потрапляє в результат', () => {
  // Ціну бере сервер із бази. Якби вона йшла з клієнта, будь-хто міг би
  // замовити двері за гривню.
  const [item] = normalizeItems([{ product_id: 7, quantity: 1, price: 1 }]);
  assert.deepEqual(Object.keys(item).sort(), ['product_id', 'quantity']);
});

test('той самий товар двічі стає однією позицією з сумарною кількістю', () => {
  assert.deepEqual(
    normalizeItems([{ product_id: 7, quantity: 2 }, { product_id: 7, quantity: 3 }]),
    [{ product_id: 7, quantity: 5 }],
  );
});

test('порядок позицій зберігається за першою появою', () => {
  const items = normalizeItems([{ product_id: 9 }, { product_id: 4 }, { product_id: 9 }]);
  assert.deepEqual(items.map((i) => i.product_id), [9, 4]);
});

test('непридатний id відкидається, а не ламає всю заявку', () => {
  const items = normalizeItems([
    { product_id: 'двері' },
    { product_id: 0 },
    { product_id: -3 },
    { product_id: 1.5 },
    { product_id: null },
    {},
    null,
    { product_id: 7 },
  ]);
  assert.deepEqual(items, [{ product_id: 7, quantity: 1 }]);
});

test('id у вигляді рядка з числа приймається — так його шле клієнт', () => {
  assert.deepEqual(normalizeItems([{ product_id: '7' }]), [{ product_id: 7, quantity: 1 }]);
});

test('нульова й відʼємна кількість відкидають позицію', () => {
  assert.deepEqual(normalizeItems([{ product_id: 7, quantity: 0 }, { product_id: 8, quantity: -2 }]), []);
});

test('дробова кількість округлюється вниз', () => {
  assert.deepEqual(normalizeItems([{ product_id: 7, quantity: 2.9 }]), [{ product_id: 7, quantity: 2 }]);
});

test('кількість обмежена стелею — і поштучно, і після злиття дублікатів', () => {
  assert.deepEqual(
    normalizeItems([{ product_id: 7, quantity: 10_000 }]),
    [{ product_id: 7, quantity: MAX_QUANTITY }],
  );
  assert.deepEqual(
    normalizeItems([{ product_id: 7, quantity: MAX_QUANTITY }, { product_id: 7, quantity: MAX_QUANTITY }]),
    [{ product_id: 7, quantity: MAX_QUANTITY }],
  );
});

test('кількість позицій обмежена — заявка не має ставати списком на тисячу рядків', () => {
  const many = Array.from({ length: 200 }, (_, i) => ({ product_id: i + 1 }));
  assert.ok(normalizeItems(many).length <= 50, `дозволило ${normalizeItems(many).length} позицій`);
});

test('різні комплектації того самого товару не зливаються', () => {
  assert.deepEqual(normalizeItems([
    { product_id:7, configuration_id:1 },
    { product_id:7, configuration_id:2 },
    { product_id:7, configuration_id:1 },
  ]), [
    { product_id:7, configuration_id:1, quantity:2 },
    { product_id:7, configuration_id:2, quantity:1 },
  ]);
});

test('некоректну комплектацію не можна мовчки відкинути', () => {
  for (const bad of [{product_id:7,configuration_id:'bad'}, {product_id:0,configuration_id:1}, {product_id:7,configuration_id:1,quantity:0}])
    assert.throws(()=>normalizeItems([bad]), {status:400});
});

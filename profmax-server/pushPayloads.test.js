const test = require('node:test');
const assert = require('node:assert');
const { measurementCreated } = require('./pushPayloads');

test('у сповіщенні видно, хто залишив заявку і куди їхати', () => {
  const p = measurementCreated({ customerName: 'Вася Петров', address: 'вул. Головна, 100', itemsCount: 0 });
  assert.match(p.title, /замір/i);
  assert.ok(p.body.includes('Вася Петров'), `у тексті немає імені: ${p.body}`);
  assert.ok(p.body.includes('вул. Головна, 100'), `у тексті немає адреси: ${p.body}`);
});

test('клік веде в панель менеджера, а не на головну', () => {
  assert.equal(measurementCreated({ customerName: 'Вася', address: 'вул. Головна' }).url, '/manager');
});

test('кількість товарів згадується лише коли вони є', () => {
  const без = measurementCreated({ customerName: 'Вася', address: 'вул. Головна', itemsCount: 0 });
  const з = measurementCreated({ customerName: 'Вася', address: 'вул. Головна', itemsCount: 2 });
  assert.equal(/товар/i.test(без.body), false, `порожня заявка згадала товари: ${без.body}`);
  assert.ok(/2/.test(з.body), `не згадано кількість: ${з.body}`);
});

test('гість без імені не лишає порожнє місце в тексті', () => {
  for (const empty of [undefined, null, '', '   ']) {
    const p = measurementCreated({ customerName: empty, address: 'вул. Головна' });
    assert.ok(p.body.trim().length > 10, `порожнє ім'я зіпсувало текст: «${p.body}»`);
    assert.equal(/^\s|\s\s/.test(p.body), false, `подвійні пробіли в тексті: «${p.body}»`);
  }
});

test('заявка без адреси не створює обірваного речення', () => {
  const p = measurementCreated({ customerName: 'Вася', address: '' });
  assert.equal(/,\s*$|:\s*$/.test(p.body), false, `текст обривається: «${p.body}»`);
});

test('довга адреса обрізається — у сповіщенні браузера місця мало', () => {
  const p = measurementCreated({
    customerName: 'Вася',
    address: 'вул. Дуже Довга Назва Якої Не Буває, буд. 1234, під’їзд 7, квартира 117, орієнтир — зелена брама',
  });
  assert.ok(p.body.length <= 120, `текст задовгий (${p.body.length}): ${p.body}`);
  assert.match(p.body, /…$|\d/, 'обрізали, але не показали, що текст продовжується');
});

test('заявка й чат мають різні мітки — інакше одне сповіщення затирає інше', () => {
  // У service worker стоїть renotify з tag: однакова мітка означає, що
  // нове сповіщення ЗАМІНЮЄ попереднє, а не додається до нього.
  const p = measurementCreated({ customerName: 'Вася', address: 'вул. Головна' });
  assert.ok(p.tag, 'у заявки немає мітки');
  assert.notEqual(p.tag, 'profmax-chat');
});

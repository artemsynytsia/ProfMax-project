const test = require('node:test');
const assert = require('node:assert');
const { measurementCreated, installationCreated, visitReminder, requestUpdated } = require('./pushPayloads');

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

test('монтаж і замір мають різні заголовки — інакше менеджер поїде міряти дарма', () => {
  const монтаж = installationCreated({ customerName: 'Вася', address: 'вул. Головна', width: 1200, height: 1400 });
  const замір = measurementCreated({ customerName: 'Вася', address: 'вул. Головна' });
  assert.match(монтаж.title, /монтаж/i);
  assert.notEqual(монтаж.title, замір.title);
});

test('монтаж і замір мають різні мітки — інакше одне сповіщення затирає інше', () => {
  const монтаж = installationCreated({ customerName: 'Вася', address: 'вул. Головна', width: 1200, height: 1400 });
  const замір = measurementCreated({ customerName: 'Вася', address: 'вул. Головна' });
  assert.notEqual(монтаж.tag, замір.tag);
  assert.notEqual(монтаж.tag, 'profmax-chat');
});

test('у сповіщенні про монтаж видно розміри — саме вони пояснюють, чому їхати міряти не треба', () => {
  const p = installationCreated({ customerName: 'Вася', address: 'вул. Головна', width: 1200, height: 1400 });
  assert.ok(p.body.includes('1200'), `немає ширини: ${p.body}`);
  assert.ok(p.body.includes('1400'), `немає висоти: ${p.body}`);
});

test('монтаж без розмірів не лишає обірваного речення', () => {
  const p = installationCreated({ customerName: 'Вася', address: 'вул. Головна' });
  assert.equal(/[·,]\s*$/.test(p.body), false, `текст обривається: «${p.body}»`);
  assert.ok(p.body.length <= 120);
});

test('нагадування називає тип виїзду й адресу', () => {
  const push = visitReminder({
    scheduled_at: '2026-08-25T12:00:00.000Z',
    address: 'вул. Головна 1',
    is_installation: true,
  });
  assert.match(push.title, /монтаж/);
  assert.match(push.body, /Головна 1/);
  assert.equal(push.url, '/worker');
});

test('прорахунок називає обидві суми окремо', () => {
  const push = requestUpdated({ action: 'quote', goods: '8700.00', service: '1500.00' });
  assert.match(push.body, /вироби/);
  assert.match(push.body, /монтаж/);
  assert.match(push.body, /8\s?700/);
});

test('прорахунок без монтажу не вигадує другу суму', () => {
  const push = requestUpdated({ action: 'quote', goods: '8700.00', service: null });
  assert.match(push.body, /вироби/);
  assert.ok(!/монтаж/.test(push.body));
});

test('етапи виробництва мають власні тексти, а не оплату за замовчуванням', () => {
  assert.match(requestUpdated({ action: 'in_production' }).body, /виробництв/i);
  assert.match(requestUpdated({ action: 'ready' }).body, /готове/i);
  assert.match(requestUpdated({ action: 'delivered' }).body, /закрито/i);
});

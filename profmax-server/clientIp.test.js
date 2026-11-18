const test = require('node:test');
const assert = require('node:assert/strict');
const { clientIp, isCloudflare } = require('./clientIp');

const req = (headers = {}, remoteAddress = '172.18.0.4') => ({
  headers,
  socket: { remoteAddress },
});

test('через Cloudflare адреса людини береться з CF-Connecting-IP', () => {
  const ip = clientIp(
    req({ 'x-forwarded-for': '162.158.1.2, 172.18.0.5', 'cf-connecting-ip': '31.43.10.20' }),
  );
  assert.equal(ip, '31.43.10.20');
});

test('напряму на сервер: CF-Connecting-IP ігнорується, береться те, що бачив Caddy', () => {
  const ip = clientIp(
    req({ 'x-forwarded-for': '1.1.1.1, 5.6.7.8, 172.18.0.5', 'cf-connecting-ip': '9.9.9.9' }),
  );
  assert.equal(ip, '5.6.7.8');
});

test('адреса Cloudflare, дописана нападником РАНІШЕ в ланцюжку, нічого не дає', () => {
  const ip = clientIp(
    req({ 'x-forwarded-for': '162.158.0.1, 5.6.7.8, 172.18.0.5', 'cf-connecting-ip': '9.9.9.9' }),
  );
  assert.equal(ip, '5.6.7.8');
});

test('IPv6 від Cloudflare теж розпізнається', () => {
  const ip = clientIp(
    req({ 'x-forwarded-for': '2400:cb00::1, 172.18.0.5', 'cf-connecting-ip': '2a01:4f8::5' }),
  );
  assert.equal(ip, '2a01:4f8::5');
});

test('без проксі береться адреса з\'єднання, без префікса ::ffff:', () => {
  assert.equal(clientIp(req({}, '::ffff:127.0.0.1')), '127.0.0.1');
});

test('сміття в заголовках не ламає розбір', () => {
  assert.equal(clientIp(req({ 'x-forwarded-for': 'abc, , 10.0.0.7' }, '')), '10.0.0.7');
  assert.equal(clientIp({ headers: {} }), 'unknown');
});

test('перевірка діапазонів Cloudflare', () => {
  assert.equal(isCloudflare('104.16.0.1'), true);
  assert.equal(isCloudflare('2606:4700::6810:1'), true);
  assert.equal(isCloudflare('8.8.8.8'), false);
  assert.equal(isCloudflare('not-an-ip'), false);
});

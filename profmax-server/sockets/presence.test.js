const test = require('node:test');
const assert = require('node:assert');
const presence = require('./presence');

// Реєстр живе в модулі, тобто один на весь процес. Тому кожен тест
// прибирає за собою у finally: залишок від попереднього рахувався б
// далі як жива людина.

test('порожній реєстр — нуль онлайн', () => {
  assert.equal(presence.snapshot().online, 0);
});

test('одна людина з двох вкладок — це один онлайн', () => {
  presence.join('a1', 'customer', 7);
  presence.join('a2', 'customer', 7);
  try {
    assert.equal(presence.snapshot().online, 1);
  } finally {
    presence.leave('a1');
    presence.leave('a2');
  }
});

test('роль входить у ключ: клієнт 7 і майстер 7 — різні люди', () => {
  // employee й customer нумеруються незалежно, тож сам по собі id
  // нічого не означає. На цьому вже одного разу спіймалися в журналі
  // подій — там подія з-під менеджера лягала стороннньому клієнту.
  presence.join('b1', 'customer', 7);
  presence.join('b2', 'worker', 7);
  try {
    assert.equal(presence.snapshot().online, 2);
  } finally {
    presence.leave('b1');
    presence.leave('b2');
  }
});

test('частки в сумі дають онлайн', () => {
  presence.join('c1', 'customer', 1);
  presence.join('c2', 'customer', 2);
  presence.join('c3', 'customer', 3);
  presence.move('c1', presence.WHERE.CHAT);
  presence.move('c2', presence.WHERE.REQUEST);
  try {
    const now = presence.snapshot();
    assert.equal(now.chat + now.request + now.browsing, now.online);
    assert.deepEqual(
      { chat: now.chat, request: now.request, browsing: now.browsing },
      { chat: 1, request: 1, browsing: 1 },
    );
  } finally {
    ['c1', 'c2', 'c3'].forEach(presence.leave);
  }
});

test('людину рахуємо за найважливішим з її вікон', () => {
  // Відкритий чат важить більше за каталог у сусідній вкладці: саме він
  // означає, що на тому кінці когось чекають.
  presence.join('d1', 'customer', 9);
  presence.join('d2', 'customer', 9);
  presence.move('d1', presence.WHERE.CHAT);
  try {
    const now = presence.snapshot();
    assert.equal(now.online, 1);
    assert.equal(now.chat, 1);
    assert.equal(now.browsing, 0);
  } finally {
    presence.leave('d1');
    presence.leave('d2');
  }
});

test('невідоме місце ігнорується, а не заводить свою категорію', () => {
  // Значення приходить із браузера. Якби воно потрапляло в зріз як є,
  // сторонній код малював би менеджеру що заманеться.
  presence.join('e1', 'customer', 4);
  presence.move('e1', 'shop://anything');
  try {
    const now = presence.snapshot();
    assert.equal(now.browsing, 1);
    assert.equal(now.chat + now.request, 0);
  } finally {
    presence.leave('e1');
  }
});

test('розрив зʼєднання прибирає людину', () => {
  presence.join('f1', 'manager', 2);
  assert.equal(presence.snapshot().online, 1);
  presence.leave('f1');
  assert.equal(presence.snapshot().online, 0);
});

test('підписник отримує зріз на кожній зміні', () => {
  const seen = [];
  const off = presence.onChange((snapshot) => seen.push(snapshot.online));
  try {
    presence.join('g1', 'customer', 5);
    presence.move('g1', presence.WHERE.CHAT);
    presence.leave('g1');
    assert.deepEqual(seen, [1, 1, 0]);
  } finally {
    off();
  }
});

test('повторне те саме місце події не породжує', () => {
  presence.join('h1', 'customer', 6);
  const seen = [];
  const off = presence.onChange(() => seen.push(1));
  try {
    presence.move('h1', presence.WHERE.CHAT);
    presence.move('h1', presence.WHERE.CHAT);
    assert.equal(seen.length, 1, 'зайва подія смикала б панель менеджера');
  } finally {
    off();
    presence.leave('h1');
  }
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { securityAlert, shouldSend, _resetForTests } = require('./securityAlerts');

const withEnv = async (values, fn) => {
  const saved = {};
  for (const key of Object.keys(values)) {
    saved[key] = process.env[key];
    if (values[key] === undefined) delete process.env[key];
    else process.env[key] = values[key];
  }
  try {
    await fn();
  } finally {
    for (const key of Object.keys(saved)) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
};

test('без токена бота нічого не надсилається', async () => {
  _resetForTests();
  await withEnv({ TELEGRAM_BOT_TOKEN: undefined, TELEGRAM_CHAT_ID: undefined }, async () => {
    const sent = [];
    const ok = await securityAlert('k', 'текст', { send: async (t) => sent.push(t) });
    assert.equal(ok, false);
    assert.equal(sent.length, 0);
  });
});

test('та сама подія повідомляється раз, повторна в межах 10 хвилин — ні', async () => {
  _resetForTests();
  await withEnv({ TELEGRAM_BOT_TOKEN: 'x', TELEGRAM_CHAT_ID: '1' }, async () => {
    const sent = [];
    const send = async (t) => sent.push(t);
    assert.equal(await securityAlert('login:boss', 'перше', { send }), true);
    assert.equal(await securityAlert('login:boss', 'друге', { send }), false);
    assert.equal(await securityAlert('login:other', 'інша подія', { send }), true);
    assert.deepEqual(sent, ['перше', 'інша подія']);
  });
});

test('після 10 хвилин ту саму подію знову можна повідомити', () => {
  _resetForTests();
  assert.equal(shouldSend('k', 0), true);
  assert.equal(shouldSend('k', 9 * 60 * 1000), false);
  assert.equal(shouldSend('k', 10 * 60 * 1000), true);
});

test('помилка відправки не валить виклик', async () => {
  _resetForTests();
  await withEnv({ TELEGRAM_BOT_TOKEN: 'x', TELEGRAM_CHAT_ID: '1' }, async () => {
    const originalWarn = console.warn;
    console.warn = () => {};
    try {
      const ok = await securityAlert('k', 't', {
        send: async () => {
          throw new Error('мережа лежить');
        },
      });
      assert.equal(ok, false);
    } finally {
      console.warn = originalWarn;
    }
  });
});

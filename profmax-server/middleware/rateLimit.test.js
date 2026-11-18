const test = require('node:test');
const assert = require('node:assert/strict');
const { createLimiter, rateLimit } = require('./rateLimit');

test('у межах вікна пропускає рівно max запитів', () => {
  const limiter = createLimiter({ windowMs: 1000, max: 3 });
  const t0 = 1_000_000;
  assert.equal(limiter.hit('a', t0).allowed, true);
  assert.equal(limiter.hit('a', t0 + 1).allowed, true);
  assert.equal(limiter.hit('a', t0 + 2).allowed, true);
  const fourth = limiter.hit('a', t0 + 3);
  assert.equal(fourth.allowed, false);
  assert.equal(fourth.count, 4);
  assert.ok(fourth.retryAfterMs > 0 && fourth.retryAfterMs <= 1000);
});

test('нове вікно починає рахунок заново', () => {
  const limiter = createLimiter({ windowMs: 1000, max: 1 });
  assert.equal(limiter.hit('a', 0).allowed, true);
  assert.equal(limiter.hit('a', 500).allowed, false);
  assert.equal(limiter.hit('a', 1000).allowed, true);
});

test('різні ключі рахуються окремо', () => {
  const limiter = createLimiter({ windowMs: 1000, max: 1 });
  assert.equal(limiter.hit('a', 0).allowed, true);
  assert.equal(limiter.hit('b', 0).allowed, true);
  assert.equal(limiter.hit('a', 1).allowed, false);
});

test('peek не зараховує спробу, reset обнуляє лічильник', () => {
  const limiter = createLimiter({ windowMs: 1000, max: 2 });
  limiter.hit('a', 0);
  assert.deepEqual(limiter.peek('a', 1), { count: 1, blocked: false });
  assert.deepEqual(limiter.peek('a', 1), { count: 1, blocked: false });
  limiter.hit('a', 2);
  assert.equal(limiter.peek('a', 3).blocked, true);
  limiter.reset('a');
  assert.deepEqual(limiter.peek('a', 4), { count: 0, blocked: false });
});

test('sweep прибирає вікна, що закінчились', () => {
  const limiter = createLimiter({ windowMs: 1000, max: 5 });
  limiter.hit('old', 0);
  limiter.hit('fresh', 900);
  limiter.sweep(1500);
  assert.equal(limiter.size(), 1);
});

const fakeRes = () => ({
  statusCode: 200,
  headers: {},
  body: null,
  set(name, value) {
    this.headers[name] = value;
    return this;
  },
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test('middleware віддає 429 з Retry-After і кличе onLimit лише раз за вікно', () => {
  let alerts = 0;
  const middleware = rateLimit({
    windowMs: 60_000,
    max: 2,
    message: 'стоп',
    keyFn: () => 'same',
    onLimit: () => {
      alerts += 1;
    },
  });

  const run = () => {
    const res = fakeRes();
    let passed = false;
    middleware({ headers: {} }, res, () => {
      passed = true;
    });
    return { res, passed };
  };

  assert.equal(run().passed, true);
  assert.equal(run().passed, true);

  const third = run();
  assert.equal(third.passed, false);
  assert.equal(third.res.statusCode, 429);
  assert.deepEqual(third.res.body, { error: 'стоп' });
  assert.ok(Number(third.res.headers['Retry-After']) > 0);

  run();
  run();
  assert.equal(alerts, 1);
});

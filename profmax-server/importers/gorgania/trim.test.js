const test = require('node:test');
const assert = require('node:assert');
const { readTrim } = require('./trim');
const { createCollector } = require('./collector');

const META = { category: 'doors', subcategory: 'frames', nameCol: 0 };

/** Хвіст аркуша за будовою справжнього: групи плівки, під ними свої шапки. */
function grid() {
  const row = (name, post, set) => {
    const r = [name];
    r[6] = post ?? null;
    r[8] = set ?? null;
    return r;
  };

  return [
    ['Модель', null, 'Фото', null, 'Декор', 'Скло', 'Ціна, грн/шт Роздріб'],
    [null, null, null, null, null, null, 'Полотно', null, 'Копмлект (полотно, коробка 80, лиштва)'],
    [null, null, null, null, 'ПВХ сосна лофт', 'біле / чорне', 4990, null, 7765],
    ['БЕСКИД', null, null, null, 'ПВХ чарльстон світлий', 'біле / чорне'],
    ['ПОГОНАЖНІ ВИРОБИ телескоп'],
    ['ПВХ плівка: сосна лофт, біле дерево, дуб шато'],
    [null, null, null, null, null, null, 'Роздріб стійка', null, 'Роздріб комплект'],
    row('Коробочний брус 80*2060 (уп. 8 шт)', 780, 1950),
    row('Лиштва 30 (80*30*2150) (уп. 10 шт)', 330, 825),
    [null, null, null, null, null, null, 'Роздріб стійка'],
    row('Добірна дошка 100*2060 / стійка (уп. 10 шт)', 340),
    row("з'єднання для доборів без покриття / стійка", 66),
    ['ПП плівка: білий матовий, сірий матовий'],
    [null, null, null, null, null, null, 'Роздріб стійка', null, 'Роздріб комплект'],
    row('Коробочний брус 80*2060 (уп. 8 шт)', 910, 2275),
    [null, null, null, null, null, null, 'Роздріб стійка'],
    row("з'єднання для доборів без покриття / стійка", 66),
  ];
}

function parse(g = grid()) {
  const out = createCollector();
  readTrim(g, META, 'прайс Горганія', out);
  return out;
}

const byName = (rows, name, kind) =>
  rows.find((r) => r.specs['Назва'] === name
    && (kind === 'set') === (r.specs['Комплектація'] === 'Комплект'));

test('двері з верхньої частини аркуша в погонаж не потрапляють', () => {
  const { rows } = parse();
  assert.ok(!rows.some((r) => /БЕСКИД/.test(r.name)), 'двері прочиталися як погонаж');
});

test('стійка й комплект — два товари з різними цінами', () => {
  const { rows } = parse();
  assert.equal(byName(rows, 'Коробочний брус 80*2060 (уп. 8 шт)', 'post').costOriginal, 780);
  assert.equal(byName(rows, 'Коробочний брус 80*2060 (уп. 8 шт)', 'set').costOriginal, 1950);
});

test('блок доборів продається лише стійками — комплекту там немає', () => {
  const { rows } = parse();
  const post = byName(rows, 'Добірна дошка 100*2060 / стійка (уп. 10 шт)', 'post');
  assert.equal(post.costOriginal, 340);
  assert.equal(byName(rows, 'Добірна дошка 100*2060 / стійка (уп. 10 шт)', 'set'), undefined);
});

test('погонаж іде в короби, а не в полотна', () => {
  const { rows } = parse();
  assert.ok(rows.every((r) => r.subcategory === 'frames'));
});

test('покриття береться з рядка плівки над блоком', () => {
  const { rows } = parse();
  const brus = byName(rows, 'Коробочний брус 80*2060 (уп. 8 шт)', 'post');
  assert.equal(brus.specs['Покриття'], 'ПВХ плівка');
  assert.equal(brus.specs['Декори'], 'сосна лофт, біле дерево, дуб шато');
});

test('нова група плівки перебиває попередню, а не додається до неї', () => {
  const { rows } = parse();
  const pp = rows.filter((r) => r.specs['Покриття'] === 'ПП плівка');
  assert.equal(pp.length, 2);
  assert.deepEqual(pp.map((r) => r.costOriginal).sort((a, b) => a - b), [910, 2275]);
});

test('товару без покриття плівка не приписується', () => {
  const { rows } = parse();
  const joint = rows.filter((r) => /з'єднання/.test(r.specs['Назва']));
  assert.equal(joint.length, 2);
  assert.ok(joint.every((r) => r.specs['Покриття'] === undefined), 'непокритому товару приписали плівку');
  assert.ok(joint.every((r) => r.specs['Декори'] === undefined));
});

test('той самий непокритий товар із двох груп має один ключ, бо це один товар', () => {
  const { rows } = parse();
  const joint = rows.filter((r) => /з'єднання/.test(r.specs['Назва']));
  assert.equal(new Set(joint.map((r) => r.sku)).size, 1);
  assert.deepEqual([...new Set(joint.map((r) => r.costOriginal))], [66]);
});

test('однакова назва під різними плівками — різні товари з різною ціною', () => {
  const { rows } = parse();
  const brus = rows.filter((r) => r.specs['Назва'] === 'Коробочний брус 80*2060 (уп. 8 шт)'
    && r.specs['Комплектація'] === 'Стійка');
  assert.equal(brus.length, 2);
  assert.equal(new Set(brus.map((r) => r.sku)).size, 2);
  assert.deepEqual(brus.map((r) => r.costOriginal).sort((a, b) => a - b), [780, 910]);
});

test('назва комплекту відрізняється від назви стійки', () => {
  const { rows } = parse();
  const post = byName(rows, 'Коробочний брус 80*2060 (уп. 8 шт)', 'post');
  const set = byName(rows, 'Коробочний брус 80*2060 (уп. 8 шт)', 'set');
  assert.notEqual(post.name, set.name);
  assert.match(set.name, /комплект/i);
});

test('рядок під шапкою без ціни рахується пропуском, а не товаром', () => {
  const g = grid();
  g.push(['Притворна планка 35*2050*10 / стійка']);
  const out = parse(g);
  assert.ok(!out.rows.some((r) => /Притворна/.test(r.specs['Назва'])));
  assert.deepEqual(out.skipped(), [
    { sheet: 'прайс Горганія', reason: 'ціна відсутня або ≤ 0', count: 1 },
  ]);
});

test('аркуш без шапок погонажу не дає товарів', () => {
  const out = parse([['Модель'], ['БЕСКИД', null, null, null, 'ПВХ лате', null, 4990]]);
  assert.deepEqual(out.rows, []);
});

const test = require('node:test');
const assert = require('node:assert');
const { readHidden } = require('./hidden');
const { createCollector } = require('./collector');

const META = {
  category: 'doors',
  subcategory: 'hidden',
  title: 'Двері прихованого монтажу, внутрішнє відкривання',
  labelCol: 2,
  valueCol: 5,
};

/** Аркуш ДППМ: два кольори фурнітури, у кожного пара ОПТ / РРЦ. */
function grid() {
  const g = [];
  g[0] = [null, null, null, 46188];
  g[1] = ['Прайс-лист двері щитові, грунтовані під фарбування'];
  g[2] = [null, 'Стандартна комплектація'];
  g[3] = [null, 'Дверний блок прихованого монтажу, торець алюміній'];
  g[4] = [null, null, null, 'Матовий хром', null, 'Чорний'];
  g[5] = [null, null, null, 'ОПТ', 'РРЦ', 'ОПТ', null, 'РРЦ'];
  g[6] = [null, null, 'Загальна сума за блок', 13140, 17800, 14265, null, 19315];
  g[7] = [null, null, 'Складові частини'];
  g[8] = [null, null, 'Конструкція полотна:', null, null, 'Зрощений брус'];
  g[9] = [null, null, 'Торець полотна:', null, null, 'Алюміній (сірий, чорний)'];
  g[10] = [null, null, 'Наповнення:', null, null, 'Сота'];
  g[11] = [null, null, 'Матеріал:', null, null, 'МДФ 6/6'];
  g[12] = [null, null, 'Тип покриття:', null, null, 'Пластифікат'];
  g[13] = [null, null, 'Полотно врізане та укомплектоване петлями'];
  g[14] = [null, null, 'Ціна вказана за дверний блок (полотно, короб)'];
  return g;
}

function parse(g = grid()) {
  const out = createCollector();
  readHidden(g, META, 'ДППМ Внутрішнього відкриван (2', out);
  return out;
}

const byColour = (rows, colour) => rows.find((r) => r.specs['Колір фурнітури'] === colour);

test('кожен колір фурнітури стає окремим товаром', () => {
  const { rows } = parse();
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => r.specs['Колір фурнітури']).sort(), ['Матовий хром', 'Чорний']);
});

test('база продажної ціни береться з РРЦ, а не з ОПТ', () => {
  const { rows } = parse();
  assert.equal(byColour(rows, 'Матовий хром').costOriginal, 17800);
  assert.equal(byColour(rows, 'Чорний').costOriginal, 19315);
});

test('за наявності ОПТ до РРЦ не додається націнка', () => {
  const { rows } = parse();
  assert.ok(rows.every((r) => r.markupPercent === 0));
});

test('колонки другого кольору не змішуються з першим', () => {
  const g = grid();
  // РРЦ чорного стоїть через порожню колонку — саме так у файлі
  assert.equal(g[5][7], 'РРЦ');
  const { rows } = parse(g);
  assert.notEqual(byColour(rows, 'Матовий хром').costOriginal, byColour(rows, 'Чорний').costOriginal);
});

test('дата в шапці аркуша не стає ціною', () => {
  const { rows } = parse();
  assert.ok(rows.every((r) => r.costOriginal !== 46188), 'серійна дата 46188 прочиталася як ціна');
});

test('складові частини блоку йдуть у характеристики', () => {
  const { rows } = parse();
  const specs = byColour(rows, 'Чорний').specs;
  assert.equal(specs['Конструкція полотна'], 'Зрощений брус');
  assert.equal(specs['Наповнення'], 'Сота');
  assert.equal(specs['Матеріал'], 'МДФ 6/6');
});

test('рядки-примітки без значення характеристиками не стають', () => {
  const { rows } = parse();
  const keys = Object.keys(byColour(rows, 'Чорний').specs);
  assert.ok(!keys.some((k) => /врізане|Ціна вказана|Складові/i.test(k)), `зайва характеристика: ${keys}`);
});

test('товар іде в розділ прихованого монтажу', () => {
  const { rows } = parse();
  assert.ok(rows.every((r) => r.subcategory === 'hidden'));
});

test('колір фурнітури входить у ключ, інакше два блоки зіллються', () => {
  const { rows } = parse();
  assert.equal(new Set(rows.map((r) => r.sku)).size, 2);
});

test('аркуш без рядка суми не дає товарів', () => {
  const g = grid();
  g[6] = [null, null, 'Складові частини'];
  assert.deepEqual(parse(g).rows, []);
});

test('товар претендує на зображення всього аркуша', () => {
  // Блоків моделей тут немає — на аркуші один товар у двох кольорах,
  // і фото дверей висить окремо від цінового рядка.
  const { rows } = parse();
  assert.ok(rows.every((r) => r.photo), 'без діапазону фото зображення аркуша втрачаються');
  assert.ok(rows.every((r) => r.photo.start === 0 && r.photo.end >= 14));
  assert.equal(new Set(rows.map((r) => r.photo.modelRow)).size, 1, 'обидва кольори — одна модель');
});

test('без ціни колір рахується пропуском', () => {
  const g = grid();
  g[6] = [null, null, 'Загальна сума за блок', 13140, 17800, null, null, null];
  const out = parse(g);
  assert.equal(out.rows.length, 1);
  assert.deepEqual(out.skipped(), [
    { sheet: 'ДППМ Внутрішнього відкриван (2', reason: 'ціна відсутня або ≤ 0', count: 1 },
  ]);
});

test('лише ОПТ без РРЦ пропускається з повідомленням, а не продається за гуртом', () => {
  const g = grid();
  g[6][4] = null;
  const out = parse(g);
  assert.equal(byColour(out.rows, 'Матовий хром'), undefined);
  assert.equal(byColour(out.rows, 'Чорний').costOriginal, 19315);
  assert.deepEqual(out.skipped(), [
    { sheet: 'ДППМ Внутрішнього відкриван (2', reason: 'ціна відсутня або ≤ 0', count: 1 },
  ]);
});

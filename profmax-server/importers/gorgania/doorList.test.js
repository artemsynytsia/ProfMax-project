const test = require('node:test');
const assert = require('node:assert');
const { readDoorList } = require('./doorList');
const { createCollector } = require('./collector');

const META = {
  category: 'doors',
  subcategory: 'interior',
  title: 'Двері Gorgania',
  modelCol: 0,
  decorCol: 4,
  variantCol: 5,
  variantLabel: 'Скло',
};

/** Сітка за будовою справжнього аркуша: підпис моделі — на рядок НИЖЧЕ початку блоку. */
function grid({ dealer = false } = {}) {
  const head = dealer
    ? ['Модель', null, 'Фото', null, 'Декор', 'Скло', 'Ціна, грн/шт Гурт', null, null, null, 'Ціна, грн/шт Роздріб']
    : ['Модель', null, 'Фото', null, 'Декор', 'Скло', 'Ціна, грн/шт Роздріб'];
  const sub = dealer
    ? [null, null, null, null, null, null, 'Полотно', null, 'Копмлект (полотно, коробка 80, лиштва)', null, 'Полотно', null, 'Копмлект (полотно, коробка 80, лиштва)']
    : [null, null, null, null, null, null, 'Полотно', null, 'Копмлект (полотно, коробка 80, лиштва)'];

  // У повному прайсі гурт стоїть у 6/8, роздріб — у 10/12. Числа різні,
  // щоб тест бачив, яку саме пару взяв читач.
  const row = (model, decor, glass, blade, set) => {
    const r = [model, null, null, null, decor, glass];
    r[6] = blade;
    r[8] = set;
    if (dealer) {
      r[10] = blade === null ? null : blade + 1300;
      r[12] = set === null ? null : set + 2000;
    }
    return r;
  };

  return [
    [' 15.06.2026 '],
    ['Мар’яна - viber, telegram - 097 74'],
    head,
    sub,
    // ── блок БЕСКИД ──
    row(null, 'ПВХ сосна лофт', 'біле / чорне', 4990, 7765),
    row('БЕСКИД', 'ПВХ чарльстон світлий', 'біле / чорне', null, null),
    row(null, 'ПВХ біле дерево', 'біле / чорне', null, null),
    row('збірне полотно', 'ПП білий мат', 'біле / чорне', 5565, 8803),
    row('Ширина полотна (мм)', 'ПП сірий мат', 'біле / чорне', null, null),
    row('400, 600, 700, 800, 900', null, null, null, null),
    row('Висота 2000 мм', null, null, null, null),
    // ── блок ЯВОРИНА ──
    row(null, 'ПВХ сосна лофт', 'біле', 6680, 9455),
    row('ЯВОРИНА', 'ПВХ лате', null, null, null),
    row(null, 'ПВХ сосна лофт', 'чорне', 7255, 10030),
    row('всі декори під замовлення', 'ПВХ лате', null, null, null),
  ];
}

function parse(g, meta = META) {
  const out = createCollector();
  readDoorList(g, meta, 'прайс Горганія', out);
  return out;
}

const find = (rows, model, decor, kind) =>
  rows.find((r) => r.specs['Модель'] === model && r.specs['Декор'] === decor
    && (kind === 'set') === /комплект/i.test(r.specs['Комплектація']));

test('ціна першого рядка групи діє на всі декори під нею', () => {
  const { rows } = parse(grid());
  assert.equal(find(rows, 'БЕСКИД', 'ПВХ біле дерево', 'blade').costOriginal, 4990);
});

test('нова група декорів переходить на власну ціну', () => {
  const { rows } = parse(grid());
  assert.equal(find(rows, 'БЕСКИД', 'ПП сірий мат', 'blade').costOriginal, 5565);
});

test('модель береться з підпису, що стоїть на рядок нижче початку блоку', () => {
  const { rows } = parse(grid());
  assert.ok(find(rows, 'БЕСКИД', 'ПВХ сосна лофт', 'blade'), 'перший рядок блоку лишився без моделі');
});

test('полотно й комплект — два товари з різними ціною та ключем', () => {
  const { rows } = parse(grid());
  const blade = find(rows, 'БЕСКИД', 'ПВХ сосна лофт', 'blade');
  const set = find(rows, 'БЕСКИД', 'ПВХ сосна лофт', 'set');
  assert.equal(blade.costOriginal, 4990);
  assert.equal(set.costOriginal, 7765);
  assert.notEqual(blade.sku, set.sku);
  assert.equal(blade.specs['Комплектація'], 'Полотно');
  assert.equal(set.specs['Комплектація'], 'Комплект: полотно, коробка 80, лиштва');
});

test('обидва формати прайсу продають за роздрібною ціною без націнки', () => {
  assert.equal(parse(grid()).rows[0].markupPercent, 0);
  const dealer = parse(grid({ dealer: true }));
  assert.equal(dealer.rows[0].markupPercent, 0);
  assert.equal(find(dealer.rows, 'БЕСКИД', 'ПВХ сосна лофт', 'blade').costOriginal, 6290);
});

test('скло тягнеться вниз, поки не зміниться', () => {
  const { rows } = parse(grid());
  assert.equal(find(rows, 'ЯВОРИНА', 'ПВХ лате', 'blade').specs['Скло'], 'біле');
});

test('той самий декор з іншим склом не зливається в один товар', () => {
  const { rows } = parse(grid());
  const same = rows.filter((r) => r.specs['Модель'] === 'ЯВОРИНА'
    && r.specs['Декор'] === 'ПВХ сосна лофт' && r.specs['Комплектація'] === 'Полотно');
  assert.equal(same.length, 2);
  assert.equal(new Set(same.map((r) => r.sku)).size, 2);
  assert.deepEqual(same.map((r) => r.costOriginal).sort((a, b) => a - b), [6680, 7255]);
});

test('службові написи з колонки моделі не стають моделями', () => {
  const { rows } = parse(grid());
  const models = new Set(rows.map((r) => r.specs['Модель']));
  assert.deepEqual([...models].sort(), ['БЕСКИД', 'ЯВОРИНА']);
});

test('розміри й примітка блоку йдуть у характеристики', () => {
  const { rows } = parse(grid());
  const bes = find(rows, 'БЕСКИД', 'ПВХ сосна лофт', 'blade');
  assert.equal(bes.specs['Ширина полотна (мм)'], '400, 600, 700, 800, 900');
  assert.equal(bes.specs['Висота (мм)'], '2000');
  assert.equal(bes.specs['Примітка'], undefined);
  assert.equal(find(rows, 'ЯВОРИНА', 'ПВХ лате', 'blade').specs['Примітка'], 'всі декори під замовлення');
});

test('колонка варіанта підписується так, як названа в аркуші', () => {
  const g = grid();
  g[2][5] = 'молдинг';
  const { rows } = parse(g, { ...META, variantLabel: 'Молдинг' });
  assert.equal(rows[0].specs['Молдинг'], 'біле / чорне');
  assert.equal(rows[0].specs['Скло'], undefined);
});

test('ціна не переповзає з попередньої моделі на декор без ціни', () => {
  const g = grid();
  g.push([null, null, null, null, 'ПВХ дуб шато', 'біле', null, null, null]);
  g.push(['СТРИМБА', null, null, null, 'ПВХ лате', 'біле', null, null, null]);
  const out = parse(g);
  assert.equal(out.rows.filter((r) => r.specs['Модель'] === 'СТРИМБА').length, 0);
  assert.deepEqual(out.skipped(), [
    { sheet: 'прайс Горганія', reason: 'ціна відсутня або ≤ 0', count: 2 },
  ]);
});

test('погонаж під власним заголовком читачем дверей не береться', () => {
  const g = grid();
  g.push(['ПОГОНАЖНІ ВИРОБИ телескоп']);
  g.push(['ПВХ плівка: сосна лофт, біле дерево']);
  g.push([null, null, null, null, null, null, 'Роздріб стійка', null, 'Роздріб комплект']);
  g.push(['Коробочний брус 80*2060 (уп. 8 шт)', null, null, null, null, null, 780, null, 1950]);
  const { rows } = parse(g);
  assert.ok(!rows.some((r) => /брус|погонаж/i.test(r.name)), 'погонаж потрапив у двері');
});

test('текст замість роздрібної ціни скасовує успадковану ціну групи', () => {
  const g = grid();
  g[5][6] = 'уточнюйте';
  g[5][8] = 'уточнюйте';
  const out = parse(g);
  assert.ok(!out.rows.some((r) => r.specs['Модель'] === 'БЕСКИД'
    && ['ПВХ чарльстон світлий', 'ПВХ біле дерево'].includes(r.specs['Декор'])));
  assert.ok(out.rows.some((r) => r.specs['Модель'] === 'БЕСКИД' && r.costOriginal === 5565));
  assert.ok(out.skipped().some((s) => s.reason === 'ціна відсутня або ≤ 0'));
});

test('аркуш без цінової шапки не дає товарів і не падає', () => {
  const out = parse([['Модель', 'Декор'], [null, 'ПВХ лате']]);
  assert.deepEqual(out.rows, []);
});

// ── розкладка аркуша ЩИТОВІ ─────────────────────────────────
//  Там декор займає ДВА рядки, а змінюється молдинг:
//    білий матовий | сірий
//    ШЕЛЕСТ        | чорний
//    сірий матовий | сірий
//                  | чорний
const MOLDING = { ...META, title: 'Двері щитові Gorgania', variantLabel: 'Молдинг' };

function moldingGrid() {
  return [
    ['Модель', null, 'Фото', null, 'Декор', 'молдинг', 'Ціна, грн / шт Роздріб'],
    [null, null, null, null, null, null, 'Полотно', null, 'Копмлект (полотно, коробка 80, лиштва)'],
    ['ширина полотна 600, 700, 800, 900 / висота полотна 2000 / товщина 37 мм'],
    [null, null, null, null, 'білий матовий', 'сірий', 4644, null, 7882],
    ['ШЕЛЕСТ', null, null, null, null, 'чорний'],
    [null, null, null, null, 'сірий матовий', 'сірий'],
    [null, null, null, null, null, 'чорний'],
  ];
}

test('декор тягнеться вниз, коли змінюється лише молдинг', () => {
  const { rows } = parse(moldingGrid(), MOLDING);
  const blades = rows.filter((r) => r.specs['Комплектація'] === 'Полотно');
  assert.deepEqual(
    blades.map((r) => `${r.specs['Декор']} / ${r.specs['Молдинг']}`),
    ['білий матовий / сірий', 'білий матовий / чорний', 'сірий матовий / сірий', 'сірий матовий / чорний'],
  );
});

test('усі чотири поєднання декору з молдингом — різні товари', () => {
  const { rows } = parse(moldingGrid(), MOLDING);
  assert.equal(new Set(rows.map((r) => r.sku)).size, 8, 'чотири поєднання × полотно і комплект');
  assert.ok(rows.every((r) => r.costOriginal === 4644 || r.costOriginal === 7882));
});

test('рядок, у якому немає ні декору, ні варіанта, товаром не стає', () => {
  const g = moldingGrid();
  g.splice(5, 0, ['збірне полотно']);
  const out = parse(g, MOLDING);
  assert.equal(out.rows.length, 8);
  assert.deepEqual(out.skipped(), []);
});

test('ширини з одного рядка з підписом теж потрапляють у характеристики', () => {
  const { rows } = parse(moldingGrid(), MOLDING);
  assert.equal(rows[0].specs['Ширина полотна (мм)'], '600, 700, 800, 900');
});

test('погонаж без заголовка розділу межу блоку не розсуває', () => {
  // В аркуші ЩИТОВІ «ПОГОНАЖНІ ВИРОБИ» немає — погонаж починається
  // просто з рядка плівки, і саме він є межею.
  const g = moldingGrid();
  g.push(['ПП плівка: білий матовий, сірий матовий']);
  g.push([null, null, null, null, null, null, 'Роздріб стійка', null, 'Роздріб комплект']);
  g.push(['Коробочний брус 80*2060 (уп. 8 шт)', null, null, null, null, null, 910, null, 2275]);
  const { rows } = parse(g, MOLDING);
  assert.equal(rows.length, 8, 'погонаж потрапив у двері');
  assert.ok(rows.every((r) => r.photo.end < 7), 'блок моделі дотягнувся до рядків погонажу');
});

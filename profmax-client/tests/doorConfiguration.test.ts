import { test } from 'node:test';
import assert from 'node:assert/strict';
import { availableDoorSelection, configureDoor } from '../src/lib/doorConfiguration.ts';
import { gorganiaBeskydPreview } from '../src/data/gorganiaBeskyd.preview.ts';
import type { Product } from '../src/type/product';

const product: Product = { id: '6814', name: 'Бескид', imageUrl: '', imagePath: '', specs: [], price: 8153.10, inStock: true, categoryId: 'doors', subcategoryId: 'interior', doorOptions: gorganiaBeskydPreview };
const choice = { kind: 'set' as const, decor: 'ПВХ сосна лофт', glass: 'біле', width: 600 };

test('uses the selected source price; does not reuse the old catalogue set price', () => {
  assert.equal(configureDoor(product, choice).price, 8153);
  assert.equal(configureDoor(product, { ...choice, kind: 'leaf' }).price, 5240);
  assert.equal(configureDoor(product, { ...choice, decor: 'ПП білий мат' }).price, 9245);
  assert.equal(configureDoor(product, { ...choice, kind: 'leaf', decor: 'ПП білий мат' }).price, 5845);
});
test('different dimensions, glass and configuration remain separate cart positions', () => {
  const selections = [choice, { ...choice, kind: 'leaf' as const }, { ...choice, width: 900 }, { ...choice, glass: 'чорне' }];
  assert.equal(new Set(selections.map((selection) => configureDoor(product, selection).id)).size, 4);
  const configured = configureDoor(product, choice);
  assert.ok(configured.id.startsWith('preview:'));
  assert.equal(configured.previewOnly, true);
  assert.deepEqual(JSON.parse(JSON.stringify(configured)).doorSelection, choice);
  assert.match(configured.specs[0].value, /на одну сторону/);
});
test('rejects unsupported sizes, decors and glass instead of calculating a plausible price', () => {
  assert.throws(() => configureDoor(product, { ...choice, width: 500 }));
  assert.throws(() => configureDoor(product, { ...choice, decor: 'Невідомий' }));
  assert.throws(() => configureDoor(product, { ...choice, glass: 'сатин' }));
});
test('every offered combination resolves and remains isolated from production IDs', () => {
  let count = 0;
  const ids = new Set<string>();
  for (const decor of gorganiaBeskydPreview.decors) for (const kind of ['leaf', 'set'] as const)
    for (const glass of gorganiaBeskydPreview.glass) for (const width of gorganiaBeskydPreview.widths) {
      const configured = configureDoor(product, { kind, decor: decor.name, glass, width });
      assert.equal(configured.price, decor[kind]);
      ids.add(configured.id);
      count++;
    }
  assert.equal(count, 200);
  assert.equal(ids.size, 200);
});

test('database configuration carries real product and configuration IDs and its own price', () => {
  const live = { ...product, doorOptions: { ...gorganiaBeskydPreview, configurations: [{id:42,productId:101,...choice,height:2000,price:9000,composition:'Перевірений склад'}] } };
  const configured = configureDoor(live, choice);
  assert.equal(configured.id,'configuration:42');
  assert.equal(configured.orderProductId,101);
  assert.equal(configured.configurationId,42);
  assert.equal(configured.price,9000);
  assert.equal(configured.previewOnly,false);
  assert.throws(()=>configureDoor(live,{...choice,width:900}));
});

test('changing decor selects an existing row for sparse models and uses molding labels', () => {
  const rows = [
    {id:1,productId:101,...choice,height:2000,price:9000,composition:'Комплект'},
    {id:2,productId:102,kind:'leaf' as const,decor:'Білий',glass:'золото',width:800,height:2000,price:5000,composition:'Полотно'},
  ];
  const sparse = { ...product, doorOptions: { ...gorganiaBeskydPreview, variantLabel:'Молдинг', glass:['біле','золото'], decors:[...gorganiaBeskydPreview.decors,{name:'Білий',leaf:5000,set:Infinity,sourceRow:0}], configurations:rows } };
  const selected = availableDoorSelection(sparse,{...choice,decor:'Білий'},'decor');
  assert.deepEqual(selected,{kind:'leaf',decor:'Білий',glass:'золото',width:800});
  const configured = configureDoor(sparse,selected);
  assert.equal(configured.configurationId,2);
  assert.match(configured.name,/молдинг золото/);
  assert.equal(configured.specs[2].label,'Молдинг');
});

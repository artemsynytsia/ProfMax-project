const test = require('node:test');
const assert = require('node:assert');
const { matchPhotos } = require('./photos');

const img = (row, size, file = `image${row}.png`) => ({ row, col: 2, file, buffer: Buffer.alloc(size) });

/** Два блоки моделей так, як їх лишає doorList. */
const rows = [
  { sku: 'бескид/полотно', sheet: 'прайс Горганія', photo: { modelRow: 7, start: 6, end: 15 } },
  { sku: 'бескид/комплект', sheet: 'прайс Горганія', photo: { modelRow: 7, start: 6, end: 15 } },
  { sku: 'говерла/полотно', sheet: 'прайс Горганія', photo: { modelRow: 17, start: 16, end: 25 } },
  { sku: 'брус', sheet: 'прайс Горганія', photo: null },
];

test('EMF ніколи не витісняє браузерне фото, а без альтернативи пропускається', () => {
  const emf=img(9,90000,'model.emf'),png=img(10,10000,'model.png');
  assert.equal(matchPhotos(rows,{'прайс Горганія':[emf]}).photos.size,0);
  assert.equal(matchPhotos(rows,{'прайс Горганія':[emf,png]}).photos.get('бескид/полотно').file,'model.png');
  assert.equal(matchPhotos(rows,{'прайс Горганія':[emf,png]},{includeUnsupported:true}).photos.get('бескид/полотно').file,'model.png');
  assert.equal(matchPhotos(rows,{'прайс Горганія':[emf]},{includeUnsupported:true}).photos.get('бескид/полотно').file,'model.emf');
});

test('фото всередині блоку дістається всім товарам моделі', () => {
  const { photos } = matchPhotos(rows, { 'прайс Горганія': [img(9, 40000)] });
  assert.equal(photos.get('бескид/полотно').file, 'image9.png');
  assert.equal(photos.get('бескид/комплект').file, 'image9.png');
});

test('фото сусідньої моделі не перетікає через межу блоку', () => {
  const { photos } = matchPhotos(rows, { 'прайс Горганія': [img(9, 40000), img(19, 40000)] });
  assert.equal(photos.get('бескид/полотно').file, 'image9.png');
  assert.equal(photos.get('говерла/полотно').file, 'image19.png');
});

test('серед кількох картинок блоку виграє найбільша, а не перша', () => {
  // Над полотном часто висить порожня біла заглушка вагою в пару кілобайт
  const { photos } = matchPhotos(rows, { 'прайс Горганія': [img(6, 1800, 'заглушка.png'), img(11, 52000, 'фото.png')] });
  assert.equal(photos.get('бескид/полотно').file, 'фото.png');
});

test('логотип над таблицею не чіпляється до першої моделі', () => {
  const { photos, coverage } = matchPhotos(rows, { 'прайс Горганія': [img(1, 90000, 'логотип.png')] });
  assert.equal(photos.size, 0);
  assert.equal(coverage.imagesUnassigned, 1);
});

test('фото, зачеплене на рядок вище початку блоку, лишається своїй моделі', () => {
  const { photos } = matchPhotos(rows, { 'прайс Горганія': [img(5, 40000)] });
  assert.equal(photos.get('бескид/полотно').file, 'image5.png');
});

test('товари без блоку моделі фото не отримують', () => {
  const { photos } = matchPhotos(rows, { 'прайс Горганія': [img(9, 40000)] });
  assert.equal(photos.get('брус'), undefined);
});

test('покриття рахує моделі, а не товари', () => {
  const { coverage } = matchPhotos(rows, { 'прайс Горганія': [img(9, 40000)] });
  assert.equal(coverage.models, 2);
  assert.equal(coverage.withPhoto, 1);
  assert.equal(coverage.imagesTotal, 1);
});

test('зображення з чужого аркуша до цих моделей не пристають', () => {
  const { photos } = matchPhotos(rows, { 'ЩИТОВІ': [img(9, 40000)] });
  assert.equal(photos.size, 0);
});

test('товар на весь аркуш бере найбільше зображення, а не логотип у шапці', () => {
  // Так виглядають аркуші ДППМ: блоків моделей немає, фото дверей
  // висить нижче таблиці, а в шапці лежить логотип.
  const sheetWide = [
    { sku: 'дппм/хром', sheet: 'ДППМ', photo: { modelRow: 6, start: 0, end: 30 } },
    { sku: 'дппм/чорний', sheet: 'ДППМ', photo: { modelRow: 6, start: 0, end: 30 } },
  ];
  const { photos } = matchPhotos(sheetWide, {
    'ДППМ': [img(0, 9000, 'логотип.png'), img(21, 41000, 'двері.jpg')],
  });
  assert.equal(photos.get('дппм/хром').file, 'двері.jpg');
  assert.equal(photos.get('дппм/чорний').file, 'двері.jpg');
});

test('без зображень нічого не падає', () => {
  const { photos, coverage } = matchPhotos(rows, {});
  assert.equal(photos.size, 0);
  assert.equal(coverage.withPhoto, 0);
});

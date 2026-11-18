const test = require('node:test');
const assert = require('node:assert');
const { matchPhotos } = require('./photos');

/** Дві моделі на одних рядках: ліва панель у колонці 0, права — у 7. */
function rowsFixture() {
  return [
    { sheet: 'LITE', sku: 'a1', photo: { modelRow: 2, panelCol: 0 } },
    { sheet: 'LITE', sku: 'a2', photo: { modelRow: 2, panelCol: 0 } },
    { sheet: 'LITE', sku: 'b1', photo: { modelRow: 2, panelCol: 7 } },
    { sheet: 'LITE', sku: 'c1', photo: { modelRow: 22, panelCol: 0 } },
  ];
}

const img = (row, col, name) => ({ row, col, file: name, buffer: Buffer.from(name) });

test('фото дістається всім товарам своєї моделі, а не одному', () => {
  const { photos } = matchPhotos(rowsFixture(), { 'LITE': [img(7, 0, 'left.png')] });
  assert.equal(photos.get('a1').file, 'left.png');
  assert.equal(photos.get('a2').file, 'left.png');
});

test('колонка вирішує панель — інакше фото ПК-01 осіло б на ПК-02', () => {
  const { photos } = matchPhotos(rowsFixture(), {
    'LITE': [img(7, 0, 'left.png'), img(7, 7, 'right.png')],
  });
  assert.equal(photos.get('a1').file, 'left.png');
  assert.equal(photos.get('b1').file, 'right.png');
});

test('фото належить найближчому заголовку ВИЩЕ, а не наступній моделі', () => {
  const { photos } = matchPhotos(rowsFixture(), { 'LITE': [img(27, 0, 'second.png')] });
  assert.equal(photos.get('c1').file, 'second.png');
  assert.equal(photos.has('a1'), false);
});

test('зображення над першою моделлю — це логотип, і воно нікому не дістається', () => {
  const { photos, coverage } = matchPhotos(rowsFixture(), { 'LITE': [img(0, 0, 'logo.png')] });
  assert.equal(photos.size, 0);
  assert.equal(coverage.imagesUnassigned, 1);
});

test('серед кандидатів моделі виграє найбільше зображення', () => {
  // Порожня біла заглушка важить під кілограм пікселів, справжнє фото
  // дверей — десятки. У NEO саме заглушка стоїть вище за фото.
  const filler = { row: 5, col: 0, file: 'filler.png', buffer: Buffer.alloc(800) };
  const real = { row: 8, col: 0, file: 'door.png', buffer: Buffer.alloc(32000) };

  const { photos } = matchPhotos(rowsFixture(), { 'LITE': [filler, real] });
  assert.equal(photos.get('a1').file, 'door.png');
  assert.equal(photos.get('a2').file, 'door.png');
});

test('зайві зображення моделі рахуються як неприв\'язані', () => {
  const filler = { row: 5, col: 0, file: 'filler.png', buffer: Buffer.alloc(800) };
  const real = { row: 8, col: 0, file: 'door.png', buffer: Buffer.alloc(32000) };

  const { coverage } = matchPhotos(rowsFixture(), { 'LITE': [filler, real] });
  assert.equal(coverage.imagesTotal, 2);
  assert.equal(coverage.withPhoto, 1);
  assert.equal(coverage.imagesUnassigned, 1);
});

test('охоплення рахується по моделях, а не по товарах', () => {
  const { coverage } = matchPhotos(rowsFixture(), { 'LITE': [img(7, 0, 'left.png')] });
  assert.equal(coverage.models, 3);
  assert.equal(coverage.withPhoto, 1);
  assert.equal(coverage.imagesTotal, 1);
});

test('без зображень нічого не падає', () => {
  const { photos, coverage } = matchPhotos(rowsFixture(), {});
  assert.equal(photos.size, 0);
  assert.equal(coverage.withPhoto, 0);
});

test('рядки без якоря фото не заважають — так читається погонаж', () => {
  const rows = [...rowsFixture(), { sheet: 'SOLID 1', sku: 'trim1', photo: null }];
  const { photos, coverage } = matchPhotos(rows, { 'LITE': [img(7, 0, 'left.png')] });
  assert.equal(photos.has('trim1'), false);
  assert.equal(coverage.models, 3);
});

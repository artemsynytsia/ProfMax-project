const test = require('node:test');
const assert = require('node:assert');
const { matchPhotos } = require('./kupizamok');

// Ключ товару в цьому прайсі складається як
//   kupizamok/<аркуш>/<модель>:<код>
// причому назва аркуша потрапляє туди в тому вигляді, у якому стоїть у
// книзі — разом із зайвими пробілами, якщо вони там є.
const row = (sheet, model, code, sourceRow, specs = {}) => ({
  sku: `kupizamok/${sheet}/${model}:${code}`,
  name: `${model} ${code}`,
  sourceRow,
  specs,
});

const img = (row_, col, name) => ({ row: row_, col, file: name, size: 1000, buffer: Buffer.from(name) });

test('аркуш із пробілом у назві не втрачає ЖОДНОГО товару', () => {
  // Саме так зветься аркуш у справжньому прайсі kupizamok: «PRIUS Ручки »
  // із пробілом у кінці. Доти ключ товару беріг той пробіл, а назву
  // аркуша обрізали — і два записи не збігалися ніколи. Наслідком була
  // не втрата частини фото, а мовчазна втрата всього аркуша: 67 ручок
  // не зустрічалися зі 181 знімком.
  const rows = [
    row('prius ручки ', 'prius стронг а 249', '3327', 4),
    row('prius ручки ', 'prius лайт 110', '3328', 9),
  ];
  const images = { 'PRIUS Ручки ': [img(4, 0, 'a.png'), img(9, 0, 'b.png')] };

  const { photos } = matchPhotos(rows, images);

  assert.equal(photos.size, 2, 'обидва товари мають отримати фото');
  assert.equal(photos.get(rows[0].sku).file, 'a.png');
  assert.equal(photos.get(rows[1].sku).file, 'b.png');
});

test('зайнятий сусід не лишає товар без фото, якщо поруч є вільне', () => {
  // Прохід від зображень роздає кожному знімку найближчий рядок. Якщо
  // той уже зайнятий, знімок доти просто пропадав — наступного за
  // близькістю рядка він не пробував. На реальному прайсі так
  // втрачалися 56 товарів, у кожного з яких фото стояло поруч.
  const rows = [
    row('лист', 'модель а', '1', 10),
    row('лист', 'модель б', '2', 11),
  ];
  // Обидва знімки найближчі до першого рядка (відстані 0 і 1).
  const images = { 'Лист': [img(10, 0, 'first.png'), img(10, 1, 'second.png')] };

  const { photos } = matchPhotos(rows, images);

  assert.equal(photos.size, 2, 'другий товар теж має отримати фото');
  assert.notEqual(
    photos.get(rows[0].sku).file,
    photos.get(rows[1].sku).file,
    'і це має бути РІЗНЕ фото, а не та сама картинка двічі',
  );
});

test('далекий знімок не приписується товару', () => {
  // Зворотний прохід не має перетворюватися на «роздати хоч щось»:
  // фото з іншого кінця аркуша належить іншому товару.
  const rows = [row('лист', 'модель а', '1', 10)];
  const images = { 'Лист': [img(80, 0, 'far.png')] };

  const { photos } = matchPhotos(rows, images);

  assert.equal(photos.size, 0);
});

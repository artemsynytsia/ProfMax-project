const test = require('node:test');
const assert = require('node:assert');
const {
  MAX_MARKUP,
  maxPriceFor,
  markupFromPrice,
  normalizeEdit,
  normalizeNewProduct,
  normalizeColors,
  colorFileIndexesOf,
  normalizeGroup,
  applyExtra,
} = require('./catalogEdit');

// ── Зворотна націнка ──

test('націнка, порахована назад, дає рівно задану ціну', () => {
  const cost = 2640;
  const markup = markupFromPrice(3300, cost);
  // Так само рахує recalc_sale_price у базі
  assert.equal(Math.round(cost * (1 + markup / 100) * 100) / 100, 3300);
});

test('ціна нижча за собівартість дає відʼємну націнку, а не помилку', () => {
  // Продаж у мінус — рішення менеджера, а не помилка вводу: розпродаж
  // залишків існує. Забороняти це на рівні арифметики не наша справа.
  assert.ok(markupFromPrice(2000, 2640) < 0);
});

test('націнка округлена до сотих — стільки тримає NUMERIC(5,2)', () => {
  const markup = markupFromPrice(3333.33, 2640);
  assert.equal(markup, Math.round(markup * 100) / 100);
});

test('стеля ціни не перевищує того, що вміщає NUMERIC(5,2)', () => {
  const cost = 2640;
  assert.ok(markupFromPrice(maxPriceFor(cost), cost) <= MAX_MARKUP);
});

test('markupFromPrice повертає null без додатної собівартості', () => {
  // Товар без діючого постачальника не має собівартості: Infinity/NaN
  // дійшли б до NUMERIC(5,2) сирою помилкою бази замість пояснення.
  for (const cost of [0, -2640, NaN, undefined]) {
    assert.equal(markupFromPrice(3300, cost), null, `${cost} прийнято`);
  }
});

test('maxPriceFor повертає null без додатної собівартості', () => {
  for (const cost of [0, -2640, NaN, undefined]) {
    assert.equal(maxPriceFor(cost), null, `${cost} прийнято`);
  }
});

// ── Розбір тіла запиту ──

test('невідоме поле відхиляється', () => {
  const out = normalizeEdit({ field: 'sale_price', group: { name: 'ПК-01' } });
  assert.ok(out.error);
});

test('без назви групи правити нічого', () => {
  assert.ok(normalizeEdit({ field: 'name', value: 'Нова' }).error);
});

test('порожнє фото і null — той самий ключ групи, що й у каталозі', () => {
  const a = normalizeEdit({ field: 'name', value: 'Нова', group: { name: 'ПК-01', imageUrl: null } });
  const b = normalizeEdit({ field: 'name', value: 'Нова', group: { name: 'ПК-01', imageUrl: '' } });
  assert.equal(a.group.imageUrl, '');
  assert.deepEqual(a.group, b.group);
});

test('порожня назва відхиляється, пробіли всередині схлопуються', () => {
  assert.ok(normalizeEdit({ field: 'name', value: '   ', group: { name: 'ПК-01' } }).error);
  const ok = normalizeEdit({ field: 'name', value: '  Двері   Форте  ', group: { name: 'ПК-01' } });
  assert.equal(ok.value, 'Двері Форте');
});

test('ціна має бути додатним числом', () => {
  for (const value of ['', null, 0, -5, 'дорого']) {
    assert.ok(normalizeEdit({ field: 'price', value, group: { name: 'ПК-01' } }).error, `${value} прийнято`);
  }
  assert.equal(normalizeEdit({ field: 'price', value: '3300', group: { name: 'ПК-01' } }).value, 3300);
});

test('підкатегорію правити не можна — за нею працює навігація', () => {
  const out = normalizeEdit({ field: 'extra', key: 'subcategory', value: 'інше', group: { name: 'ПК-01' } });
  assert.ok(out.error);
});

test('кольори через загальний шлях extra не проходять — у них своє поле', () => {
  const out = normalizeEdit({ field: 'extra', key: 'Кольори', value: 'білий', group: { name: 'ПК-01' } });
  assert.ok(out.error);
});

test('опис обрізається по краях і приймається', () => {
  const out = normalizeEdit({ field: 'description', value: '  Двері з масиву  ', group: { name: 'ПК-01' } });
  assert.equal(out.field, 'description');
  assert.equal(out.value, 'Двері з масиву');
});

test('порожній опис означає «опису немає», а не помилку', () => {
  for (const value of ['', '   ', null, undefined]) {
    const out = normalizeEdit({ field: 'description', value, group: { name: 'ПК-01' } });
    assert.equal(out.error, undefined, `${JSON.stringify(value)} відхилено`);
    assert.equal(out.value, null);
  }
});

test('опис довший за 2000 символів відхиляється', () => {
  const out = normalizeEdit({ field: 'description', value: 'я'.repeat(2001), group: { name: 'ПК-01' } });
  assert.ok(out.error);
});

test('видалення фото — це поле photo з ознакою remove', () => {
  const out = normalizeEdit({ field: 'photo', remove: true, group: { name: 'ПК-01' } });
  assert.equal(out.error, undefined);
  assert.equal(out.field, 'photo');
  assert.equal(out.remove, true);
});

test('multipart шле все рядками, тож remove може прийти як "true"', () => {
  assert.equal(normalizeEdit({ field: 'photo', remove: 'true', group: { name: 'ПК-01' } }).remove, true);
});

test('без remove поле photo лишається заміною, а не видаленням', () => {
  assert.equal(normalizeEdit({ field: 'photo', group: { name: 'ПК-01' } }).remove, false);
});

// ── Складання extra ──

test('новий ключ дописується, наявний переписується', () => {
  assert.deepEqual(applyExtra({ Профіль: 'WDS' }, 'Колір', 'дуб'), { Профіль: 'WDS', Колір: 'дуб' });
  assert.deepEqual(applyExtra({ Колір: 'сірий' }, 'Колір', 'дуб'), { Колір: 'дуб' });
});

test('порожнє значення прибирає характеристику', () => {
  assert.deepEqual(applyExtra({ Профіль: 'WDS', Колір: 'дуб' }, 'Колір', ''), { Профіль: 'WDS' });
});

test('subcategory переживає будь-яку правку extra', () => {
  const out = applyExtra({ subcategory: 'handles', Колір: 'дуб' }, 'Колір', 'сірий');
  assert.equal(out.subcategory, 'handles');
});

test('applyExtra не псує вхідний обʼєкт', () => {
  const current = { Колір: 'дуб' };
  applyExtra(current, 'Колір', 'сірий');
  assert.deepEqual(current, { Колір: 'дуб' });
});

// ── Новий товар, заведений руками ──

test('порожня форма не проходить: кожне поле каже про себе окремо', () => {
  // Три різні повідомлення, а не одне «заповніть форму»: людина має
  // бачити, ЩО саме лишилось незаповненим, а не шукати самотужки.
  assert.match(normalizeNewProduct({}).error, /назву/);
  assert.match(normalizeNewProduct({ name: 'Ручка' }).error, /розділ/);
  assert.match(normalizeNewProduct({ name: 'Ручка', categoryType: 'handles' }).error, /підрозділ/);
  assert.match(
    normalizeNewProduct({ name: 'Ручка', categoryType: 'handles', subcategory: 'door' }).error,
    /ціну/,
  );
});

test('ціна приймається так, як її пишуть люди', () => {
  // «1 250,50» — звичний український запис. Number() на такому рядку
  // дає NaN, і без підготовки форма відхиляла б правильно введену ціну.
  const ok = normalizeNewProduct({ name: 'Ручка', categoryType: 'handles', subcategory: 'door', price: '1 250,50' });
  assert.equal(ok.price, 1250.5);
});

test('нуль і мінус — не ціна', () => {
  const zero = normalizeNewProduct({ name: 'A', categoryType: 'handles', subcategory: 'door', price: '0' });
  const neg = normalizeNewProduct({ name: 'A', categoryType: 'handles', subcategory: 'door', price: '-5' });
  assert.ok(zero.error);
  assert.ok(neg.error);
});

test('чужа одиниця виміру мовчки замінюється на штуку', () => {
  // Одиниця впливає на те, як рахується позиція в замовленні, тож
  // стороннє значення сюди пускати не можна. Але й відмовляти нема за
  // що: це не помилка людини, а недогляд форми.
  const r = normalizeNewProduct({ name: 'A', categoryType: 'handles', subcategory: 'door', price: '5', priceUnit: 'кг' });
  assert.equal(r.priceUnit, 'item');
});

test('порожні рядки характеристик просто пропускаються', () => {
  // Незаповнений рядок у формі — це спосіб передумати, а не помилка.
  const r = normalizeNewProduct({
    name: 'A', categoryType: 'handles', subcategory: 'door', price: '5',
    extra: { 'Колір': 'чорний', '': 'нічого', 'Вага': '' },
  });
  // subcategory тепер теж лежить в extra — саме звідти його читає
  // фільтр каталогу, — тож звіряємо його окремо від вільних пар.
  assert.deepEqual(r.extra, { 'Колір': 'чорний', subcategory: 'door' });
});

test('subcategory руками не вписати', () => {
  // Це навігація каталогу, а не характеристика: за нею фільтрує запит.
  const r = normalizeNewProduct({
    name: 'A', categoryType: 'handles', subcategory: 'door', price: '5', extra: { subcategory: 'roller' },
  });
  assert.match(r.error, /subcategory/);
});

test('пошкоджені характеристики дають зрозумілу відмову, а не падіння', () => {
  // JSON.parse кинув би SyntaxError, той дійшов би до загального
  // обробника й повернувся людині як 500 із текстом парсера V8.
  const r = normalizeNewProduct({
    name: 'A', categoryType: 'handles', subcategory: 'door', price: '5', extra: '{зламано',
  });
  assert.match(r.error, /Пошкоджені/);
});

test('назва й опис обрізаються з боків', () => {
  const r = normalizeNewProduct({
    name: '  Ручка Rich  ', categoryType: 'handles', subcategory: 'door', price: '5', description: '  міцна  ',
  });
  assert.equal(r.name, 'Ручка Rich');
  assert.equal(r.description, 'міцна');
});

// ── Кольори товару ──

test('колір без зразка дозволений, з кривим зразком — ні', () => {
  // Зразок не обов'язковий: менеджер може вписати «Мокко» й не морочитися
  // з відтінком. А от «коричневий» замість #7a4b2a — це вже спроба
  // покласти в поле кольору текст, і мовчки прийняти її не можна.
  assert.equal(normalizeColors([{ name: 'Мокко' }]).colors[0].hex, null);
  assert.match(normalizeColors([{ name: 'Дуб', hex: 'коричневий' }]).error, /зразок/);
});

test('той самий колір двічі — відмова, і в назві сказано який', () => {
  // Два однакові кольори означають два різні фото на одну назву, і
  // жодного способу вибрати. Регістр тут не рахується: «Дуб» і «дуб» —
  // та сама фарба.
  const r = normalizeColors([{ name: 'Дуб' }, { name: 'дуб' }]);
  assert.match(r.error, /дуб/i);
});

test('порожній рядок пропускається, а не ламає збереження', () => {
  // Людина додала рядок і передумала — це не помилка.
  const r = normalizeColors([{ name: '  ' }, { name: 'Дуб', hex: '#C9A227' }]);
  assert.equal(r.colors.length, 1);
  assert.equal(r.colors[0].hex, '#c9a227');
});

test('індекс зберігається — за ним роутер шукає фото кольору', () => {
  // Файли приходять під іменами color-0, color-1… Якщо колір без назви
  // просто викинути й перенумерувати решту, фото з'їдуть на одне.
  const r = normalizeColors([{ name: '' }, { name: 'Дуб' }, { name: 'Горіх' }]);
  assert.deepEqual(r.colors.map((c) => c.index), [1, 2]);
});

test('забагато кольорів — відмова з числом', () => {
  const багато = Array.from({ length: 25 }, (_, i) => ({ name: `Колір ${i}` }));
  assert.match(normalizeColors(багато).error, /20/);
});

test('пошкоджений список дає зрозумілу відмову, а не падіння', () => {
  assert.match(normalizeColors('{зламано').error, /Пошкоджений/);
  assert.match(normalizeColors(JSON.stringify({ a: 1 })).error, /списком/);
});

test('без підрозділу товар не зберігається', () => {
  // Каталог фільтрує саме за subcategory, і товар без нього не
  // потрапляє в жоден список — його видно лише пошуком. Саме так і
  // сталося з першим товаром, заведеним руками: помилки не було, а
  // товару в каталозі не було теж.
  const r = normalizeNewProduct({ name: 'Ручка', categoryType: 'handles', price: '5' });
  assert.match(r.error, /підрозділ/);
});

test('підрозділ перевіряється як слаг, а не як довільний текст', () => {
  // Форма шле значення зі списку. Кирилиця чи пробіли тут означають
  // підроблений запит, а не описку людини.
  const base = { name: 'Ручка', categoryType: 'handles', price: '5' };
  assert.ok(normalizeNewProduct({ ...base, subcategory: 'Міжкімнатні' }).error);
  assert.equal(normalizeNewProduct({ ...base, subcategory: 'door' }).extra.subcategory, 'door');
});

// ── Видалення товару ──

test('без назви групи видаляти нічого', () => {
  assert.match(normalizeGroup({}).error, /видаляємо/);
  assert.match(normalizeGroup({ group: { name: '   ' } }).error, /видаляємо/);
});

test('порожнє фото і null — той самий ключ групи, що й у каталозі', () => {
  // Каталог групує за COALESCE(image_url, ''). Лишити null означало б не
  // знайти жодного рядка, і видалення тихо не сталося б.
  assert.equal(normalizeGroup({ group: { name: 'A', imageUrl: null } }).group.imageUrl, '');
  assert.equal(normalizeGroup({ group: { name: 'A' } }).group.imageUrl, '');
  assert.equal(normalizeGroup({ group: { name: 'A', imageUrl: '/u/x.jpg' } }).group.imageUrl, '/u/x.jpg');
});

// ── Кольори наявного товару ──

test('правка кольорів — окреме поле, значення в тілі немає', () => {
  // Список і фото приходять полями форми, тож normalizeEdit лише
  // впізнає поле й адресу групи.
  const r = normalizeEdit({ field: 'colors', group: { name: 'Двері', imageUrl: null } });
  assert.equal(r.error, undefined);
  assert.equal(r.field, 'colors');
  assert.equal(r.group.imageUrl, '');
});

test('фото кольору можна повернути шляхом, а не файлом', () => {
  // Інакше кожне збереження змушувало б перезавантажувати всі знімки.
  const { colors } = normalizeColors(JSON.stringify([
    { name: 'Білий', hex: '#ffffff', image_url: '/uploads/catalog/abc.jpg' },
    { name: 'Горіх' },
  ]));
  assert.equal(colors[0].image_url, '/uploads/catalog/abc.jpg');
  assert.equal(colors[1].image_url, null);
});

test('чужа адреса замість нашого фото не приймається', () => {
  // Інакше це був би спосіб підставити в каталог сторонню картинку.
  assert.match(
    normalizeColors(JSON.stringify([{ name: 'X', image_url: 'http://evil.example/x.jpg' }])).error,
    /фото/,
  );
  assert.match(
    normalizeColors(JSON.stringify([{ name: 'X', image_url: '/etc/passwd' }])).error,
    /фото/,
  );
});

test('колір без назви, але з фото — зберігається; зовсім порожній — ні', () => {
  // Назва тепер необов'язкова: колір задають два фото.
  const r = normalizeColors(
    JSON.stringify([
      { name: '', swatch_url: '/uploads/catalog/s.jpg' },
      { name: '' },
      { name: '' },
    ]),
    undefined,
    new Set([2]), // для третього щойно обрано файл
  );
  assert.equal(r.error, undefined);
  assert.deepEqual(r.colors.map((c) => c.index), [0, 2]);
  assert.equal(r.colors[0].swatch_url, '/uploads/catalog/s.jpg');
  assert.equal(r.colors[1].swatch_url, null);
});

test('фото фактури — лише наш шлях', () => {
  assert.match(
    normalizeColors(JSON.stringify([{ swatch_url: 'http://evil.example/x.jpg' }])).error,
    /фото/,
  );
});

test('файли кольорів розпізнаються за іменем поля', () => {
  const files = new Map([
    ['photo', {}],
    ['color-1', {}],
    ['swatch-1', {}],
    ['swatch-12', {}],
    ['colour-3', {}],
  ]);
  assert.deepEqual([...colorFileIndexesOf(files)].sort((a, b) => a - b), [1, 12]);
});

test('новий колір лише з файлами (без шляхів і назви) зберігається', () => {
  // Точно той запит, що йшов із редактора на проді: перший колір —
  // шляхами, другий — порожній текст і файли color-1 / swatch-1.
  const files = new Map([['color-1', {}], ['swatch-1', {}]]);
  const r = normalizeColors(
    JSON.stringify([
      { name: '', hex: null, image_url: '/uploads/catalog/a.png', swatch_url: '/uploads/catalog/b.webp' },
      { name: '', hex: null, image_url: null, swatch_url: null },
    ]),
    undefined,
    colorFileIndexesOf(files),
  );
  assert.deepEqual(r.colors.map((c) => c.index), [0, 1]);
});

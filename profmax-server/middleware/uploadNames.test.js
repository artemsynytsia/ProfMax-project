const test = require('node:test');
const assert = require('node:assert/strict');
const uploadAvatar = require('./upload');
const uploadChat = require('./uploadChat');
const { EXTENSION, attachmentKind } = require('./uploadChat');

// Ім'я файлу на диску складає storage.getFilename. Саме від розширення
// в цьому імені залежить, ЯК сервер потім віддасть файл: .html піде як
// сторінка й виконається на домені сайту.
const nameFor = (storage, file, user = { role: 'customer', id: 7 }) =>
  new Promise((resolve, reject) => {
    storage.getFilename({ user }, file, (err, name) => (err ? reject(err) : resolve(name)));
  });

test('чат: розширення береться з перевіреного типу, а не з імені файлу', async () => {
  const name = await nameFor(uploadChat.storage, { originalname: 'evil.html', mimetype: 'image/png' });
  assert.match(name, /^customer-7-\d+\.png$/);
});

test('аватар: .svg під виглядом JPEG зберігається як .jpg', async () => {
  const name = await nameFor(uploadAvatar.storage, { originalname: 'x.svg', mimetype: 'image/jpeg' });
  assert.match(name, /^customer-7-\d+\.jpg$/);
});

test('кожен тип, який чат приймає, має власне безпечне розширення', () => {
  for (const type of Object.keys(EXTENSION)) {
    assert.ok(attachmentKind(type), `тип ${type} є в переліку розширень, але не приймається`);
  }
  for (const ext of Object.values(EXTENSION)) {
    assert.doesNotMatch(ext, /html?|svg|xml|js|php/i);
  }
});

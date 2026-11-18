// ============================================================
//  importers/sheetImages.js — витяг зображень з .xlsx
//
//  SheetJS картинок не віддає: для нього аркуш це тільки клітинки.
//  Але .xlsx — це zip, і зображення лежать у ньому відкрито:
//
//    xl/media/image7.png                 самі файли
//    xl/drawings/drawing3.xml            де кожне стоїть (рядок, колонка)
//    xl/drawings/_rels/drawing3.xml.rels зв'язок якоря з файлом
//    xl/worksheets/_rels/sheet3.xml.rels який аркуш має який drawing
//
//  Тобто картинка не належить клітинці — вона просто ЛЕЖИТЬ ПОВЕРХ неї.
//  Тому прив'язати фото до товару можна лише за рядком, у якому воно
//  плаває, і це найкраще, що дає формат.
// ============================================================

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { promisify } = require('util');
const { execFileSync } = require('child_process');

// Асинхронне розтискання. Воно виконується в робочому потоці libuv, а
// не в головному — тобто поки картинка розпаковується, сервер далі
// відповідає всім іншим. Синхронний варіант лишається тільки для
// дрібних XML усередині книги, де це не має значення.
const inflateRawAsync = promisify(zlib.inflateRaw);

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'catalog');

/** Мінімальний читач zip: нам треба лише кілька записів, не весь архів. */
function readZipEntries(buffer) {
  const entries = new Map();
  // Центральний каталог шукаємо з кінця — там лежить перелік усіх файлів
  let eocd = buffer.length - 22;
  while (eocd >= 0 && buffer.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error('Файл не схожий на .xlsx (немає zip-каталогу)');

  const count = buffer.readUInt16LE(eocd + 10);
  let ptr = buffer.readUInt32LE(eocd + 16);

  for (let i = 0; i < count; i++) {
    if (buffer.readUInt32LE(ptr) !== 0x02014b50) break;
    const nameLen = buffer.readUInt16LE(ptr + 28);
    const extraLen = buffer.readUInt16LE(ptr + 30);
    const commentLen = buffer.readUInt16LE(ptr + 32);
    const localOffset = buffer.readUInt32LE(ptr + 42);
    // Розпакований розмір лежить просто в каталозі архіву. Це дрібниця
    // з великим наслідком: адаптери вибирають найбільше фото моделі,
    // і доти для цього доводилося РОЗТИСКАТИ кожну картинку, щоб
    // дізнатися її довжину. Тепер розмір відомий наперед, і розтискати
    // треба лише ту, що справді перемогла.
    const size = buffer.readUInt32LE(ptr + 24);
    const name = buffer.toString('utf8', ptr + 46, ptr + 46 + nameLen);
    entries.set(name, { localOffset, size });
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

/** Стиснуті байти одного запису плюс спосіб, яким його стиснуто. */
function sliceEntry(buffer, entry) {
  const { localOffset } = entry;
  const nameLen = buffer.readUInt16LE(localOffset + 26);
  const extraLen = buffer.readUInt16LE(localOffset + 28);
  const method = buffer.readUInt16LE(localOffset + 8);
  const compSize = buffer.readUInt32LE(localOffset + 18);
  const start = localOffset + 30 + nameLen + extraLen;
  return { method, raw: buffer.subarray(start, start + compSize) };
}

/** Вміст одного запису; підтримуємо і stored, і deflate. */
function readEntry(buffer, entry) {
  const { method, raw } = sliceEntry(buffer, entry);
  if (method === 0) return raw;
  return zlib.inflateRawSync(raw);
}

/**
 * Те саме, але не займаючи головний потік.
 *
 * Для XML книги різниці немає — вони дрібні. Різниця з'являється на
 * зображеннях: їх у прайсі бувають тисячі, і синхронне розтискання
 * такої купи зупиняло сервер цілком. Поки йшов імпорт, сайт не
 * відповідав НІКОМУ — відвідувач бачив застосунок, що завис.
 */
async function readEntryAsync(buffer, entry) {
  const { method, raw } = sliceEntry(buffer, entry);
  if (method === 0) return raw;
  return inflateRawAsync(raw);
}

const textOf = (buffer, entries, name) => {
  const e = entries.get(name);
  return e ? readEntry(buffer, e).toString('utf8') : null;
};

/**
 * Шлях до файлу всередині пакета в тому вигляді, у якому він лежить у
 * zip: без початкового слеша й без «../».
 *
 * Target записують двома способами, і обидва законні:
 *   "../media/image7.png" — відносно теки, де лежить сам rels;
 *   "/xl/media/image.jpg" — абсолютно від кореня пакета.
 *
 * Другого код не знав, і навіть із виправленим порядком атрибутів шлях
 * «/xl/media/image.jpg» не збігся б із ключем запису
 * «xl/media/image.jpg».
 */
const normalizeTarget = (target) =>
  target.startsWith('/') ? target.slice(1) : target.replace(/^\.\.\//, 'xl/');

/**
 * rId → шлях до файлу зображення.
 *
 * Атрибути читаються КОЖЕН ОКРЕМО, а не одним виразом «Id … Target».
 * Порядок атрибутів у XML не визначений, і різні генератори пишуть їх
 * по-різному:
 *
 *   <Relationship Id="rId1" Type="…" Target="../media/image1.png"/>
 *   <Relationship Type="…" Target="/xl/media/image.jpg" Id="R54e7…"/>
 *
 * Попередній вираз вимагав саме першого порядку. На другому він не
 * знаходив НІЧОГО — і мовчки: карта лишалася порожньою, якорі
 * відкидалися як «немає такого rId», extractImages повертав {}, а
 * імпорт заводив товари без фотографій, ніби їх у файлі й не було.
 * Саме так сталося з прайсом ABWEHR: 41 зображення в книзі й жодного
 * в каталозі.
 */
function parseRels(xml) {
  const map = {};
  if (!xml) return map;

  for (const tag of xml.match(/<Relationship\b[^>]*>/g) ?? []) {
    const id = tag.match(/\bId="([^"]+)"/)?.[1];
    const target = tag.match(/\bTarget="([^"]+)"/)?.[1];
    if (!id || !target) continue;
    map[id] = normalizeTarget(target);
  }

  return map;
}

/** Якорі малюнків: у якому рядку й колонці плаває кожне зображення. */
function parseDrawing(xml, rels) {
  const anchors = [];
  if (!xml) return anchors;
  // Кожен анкор — самостійний блок; беремо його <from> і посилання на
  // файл. Префікс простору імен усюди необов'язковий з тієї ж причини,
  // що і в переліку аркушів вище: він залежить від того, чим книгу
  // зібрано, а не від формату.
  for (const block of xml.split(/<(?:\w+:)?(?=twoCellAnchor|oneCellAnchor|absoluteAnchor)/)) {
    const row = block.match(/<(?:\w+:)?from>[\s\S]*?<(?:\w+:)?row>(\d+)<\/(?:\w+:)?row>/);
    const col = block.match(/<(?:\w+:)?from>[\s\S]*?<(?:\w+:)?col>(\d+)<\/(?:\w+:)?col>/);
    const rid = block.match(/r:embed="([^"]+)"/);
    if (!row || !rid || !rels[rid[1]]) continue;
    anchors.push({
      row: Number(row[1]),
      col: col ? Number(col[1]) : 0,
      file: rels[rid[1]],
    });
  }
  return anchors;
}

/**
 * Повертає { [назва аркуша]: [{ row, col, file, buffer }] }.
 * Порядок аркушів у workbook.xml збігається з нумерацією sheetN.xml —
 * саме на цьому тримається зв'язок «назва аркуша → його drawing».
 */
function extractImages(fileBuffer) {
  const entries = readZipEntries(fileBuffer);
  const workbook = textOf(fileBuffer, entries, 'xl/workbook.xml') ?? '';
  // Префікс простору імен необов'язковий, і це не дрібниця: Excel пише
  // «<sheet name=…>», а генератори, які збирають книгу з нуля, — часто
  // «<x:sheet name=…>». Вираз без (?:\w+:)? другого не бачив узагалі,
  // перелік аркушів виходив порожнім, цикл нижче не виконувався жодного
  // разу — і функція чесно повертала «зображень немає».
  const names = [...workbook.matchAll(/<(?:\w+:)?sheet\b[^>]*\bname="([^"]+)"/g)].map((m) => m[1]);

  const bySheet = {};
  names.forEach((sheetName, i) => {
    const n = i + 1;
    const sheetRels = parseRels(textOf(fileBuffer, entries, `xl/worksheets/_rels/sheet${n}.xml.rels`));
    const drawingPath = Object.values(sheetRels).find((p) => /drawings\/drawing\d+\.xml$/.test(p));
    if (!drawingPath) return;

    const drawingName = path.posix.basename(drawingPath);
    const drawingRels = parseRels(
      textOf(fileBuffer, entries, `xl/drawings/_rels/${drawingName}.rels`),
    );
    const anchors = parseDrawing(textOf(fileBuffer, entries, drawingPath), drawingRels);

    // Байти картинки тут НЕ читаються. Раніше цей рядок розтискав усі
    // зображення книги одразу, ще до того як почнеться обхід товарів:
    // на прайсі з тисячами фото це означало сотні мегабайтів у пам'яті
    // водночас. На сервері з 2 ГБ таке йде в підкачку, а підкачка
    // повільна — звідси хвилини замість секунд.
    //
    // Тепер лишається лише опис: де фото стоїть, як зветься і скільки
    // важитиме. Розтискається воно згодом і поштучно — і тільки те,
    // яке справді дісталося товару.
    const withData = anchors
      .map((a) => {
        const e = entries.get(a.file);
        if (!e) return null;
        return {
          ...a,
          size: e.size,
          read: () => readEntryAsync(fileBuffer, e),
        };
      })
      .filter(Boolean);

    if (withData.length) bySheet[sheetName] = withData;
  });

  return bySheet;
}

/**
 * Зберігає зображення на диск і повертає публічний шлях.
 * Ім'я — хеш вмісту: та сама картинка з двох прайсів не дублюється, а
 * повторний імпорт не плодить копій.
 */
// Розширення зображення — лише з білого переліку. Ім'я приходить із
// файлу прайсу, і «.html» у ньому перетворив би картинку на сторінку,
// що відкривається з домену сайту.
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);

function safeImageExt(originalName) {
  const ext = path.extname(String(originalName || '')).toLowerCase();
  return IMAGE_EXT.has(ext) ? ext : '.png';
}

function saveImage(buffer, originalName) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const ext = safeImageExt(originalName);
  const hash = crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 16);
  const fileName = `${hash}${ext}`;
  const full = path.join(UPLOAD_DIR, fileName);
  if (!fs.existsSync(full)) fs.writeFileSync(full, buffer);
  return `/uploads/catalog/${fileName}`;
}

/** Те саме без зупинки головного потоку. */
async function saveImageAsync(buffer, originalName) {
  await fsp.mkdir(UPLOAD_DIR, { recursive: true });
  const ext = safeImageExt(originalName);
  const hash = crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 16);
  const fileName = `${hash}${ext}`;
  const full = path.join(UPLOAD_DIR, fileName);
  // Ім'я — хеш вмісту, тож наявний файл гарантовано той самий:
  // переписувати його нема сенсу.
  try {
    await fsp.access(full);
  } catch {
    await fsp.writeFile(full, buffer);
  }
  return `/uploads/catalog/${fileName}`;
}

/**
 * Зберігач фотографій на один імпорт.
 *
 * Пам'ятає, що вже зберіг у цьому файлі. Одне зображення в книзі часто
 * прив'язане до кількох товарів — без цієї пам'яті кожен з них
 * розтискав би ті самі байти наново.
 *
 * Приймає і опис із read() (нове), і об'єкт із готовим buffer (так
 * роблять тести й старий код) — щоб перехід не вимагав переписати все
 * одночасно.
 */
function createPhotoSaver() {
  const done = new Map();

  return async function savePhoto(image) {
    if (!image) return null;

    const key = image.file;
    if (key && done.has(key)) return done.get(key);

    const buffer = image.read ? await image.read() : image.buffer;
    if (!buffer) return null;

    const url = await saveImageAsync(buffer, image.file);
    if (key) done.set(key, url);
    return url;
  };
}

/**
 * Скільки важитиме картинка після розпакування.
 *
 * Адаптери порівнюють фото за розміром, щоб узяти найбільше. З описом
 * розмір відомий з заголовка архіву, без розпакування; зі старим
 * об'єктом лишається довжина буфера.
 */
const imageSize = (image) => image?.size ?? image?.buffer?.length ?? 0;

module.exports = { extractImages, saveImage, saveImageAsync, createPhotoSaver, imageSize };

module.exports.safeImageExt = safeImageExt;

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
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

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
    const name = buffer.toString('utf8', ptr + 46, ptr + 46 + nameLen);
    entries.set(name, { localOffset });
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

/** Вміст одного запису; підтримуємо і stored, і deflate. */
function readEntry(buffer, entry) {
  const { localOffset } = entry;
  const nameLen = buffer.readUInt16LE(localOffset + 26);
  const extraLen = buffer.readUInt16LE(localOffset + 28);
  const method = buffer.readUInt16LE(localOffset + 8);
  const compSize = buffer.readUInt32LE(localOffset + 18);
  const start = localOffset + 30 + nameLen + extraLen;
  const raw = buffer.subarray(start, start + compSize);
  if (method === 0) return raw;
  return require('zlib').inflateRawSync(raw);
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

    const withData = anchors
      .map((a) => {
        const e = entries.get(a.file);
        return e ? { ...a, buffer: readEntry(fileBuffer, e) } : null;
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
function saveImage(buffer, originalName) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const ext = (path.extname(originalName) || '.png').toLowerCase();
  const hash = crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 16);
  const fileName = `${hash}${ext}`;
  const full = path.join(UPLOAD_DIR, fileName);
  if (!fs.existsSync(full)) fs.writeFileSync(full, buffer);
  return `/uploads/catalog/${fileName}`;
}

module.exports = { extractImages, saveImage };

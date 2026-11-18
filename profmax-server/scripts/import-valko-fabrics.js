#!/usr/bin/env node
// ============================================================
//  import-valko-fabrics.js — фотографії тканин Valko в каталог
//
//  ЩО ТУТ НЕОЧЕВИДНОГО. У базі тканина в товарі записана ДІАПАЗОНОМ:
//  «BL 101-108», «DN 901-909 (blackout 100%)», «E 1-5». Один рядок
//  товару — це система × діапазон тканин × колір, і ціна в нього одна
//  на весь діапазон. А в каталозі виробника тканини йдуть поштучно:
//  BL 101, BL 102, … BL 108.
//
//  Тому «одне фото до одного товару» тут не існує за побудовою: рядок
//  «BL 101-108» накриває вісім різних тканин. Скрипт робить дві речі:
//
//    1. кладе в extra['Тканини'] ПОВНИЙ перелік тканин діапазону —
//       код, назву й шлях до фото. Звідси картка зможе показати вибір
//       декорів, коли для нього зроблять вигляд;
//    2. ставить image_url першої тканини діапазону, щоб картка
//       перестала бути порожньою вже зараз.
//
//  Друге — свідомий компроміс, а не істина: у діапазону немає «того
//  самого» фото. Перша тканина обрана тому, що вибір за алфавітом
//  однаковий при кожному запуску, а отже картка не стрибає.
//
//  Використання:
//    node scripts/import-valko-fabrics.js --csv <catalog.csv> --photos <тека>
//        подивитися, що зіставиться; нічого не змінює
//    node scripts/import-valko-fabrics.js --csv … --photos … --apply
//        записати
// ============================================================

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const pool = require('../db');

const args = process.argv.slice(2);
const argOf = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};
const APPLY = args.includes('--apply');
const CSV = argOf('--csv');
const PHOTOS = argOf('--photos');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'catalog');

if (!CSV || !PHOTOS) {
  console.error('Використання: node scripts/import-valko-fabrics.js --csv <catalog.csv> --photos <тека> [--apply]');
  process.exit(1);
}

// ── Читання CSV ─────────────────────────────────────────────
// Свій розбір, а не бібліотека: файл рівний, комами всередині полів не
// балується, і тягнути залежність заради семи стовпців нема сенсу.
function readCsv(file) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
  const head = lines[0].split(',');
  const idx = Object.fromEntries(head.map((h, i) => [h.trim(), i]));
  return lines.slice(1).map((l) => {
    const c = l.split(',');
    return {
      name: c[idx.name],
      category: c[idx.category],
      kind: c[idx.kind],
      file: c[idx.file],
      status: c[idx.status],
    };
  });
}

// ── Кирилиця, що вдає латиницю ──────────────────────────────
//
// У базі частина діапазонів записана КИРИЛИЧНИМИ літерами: «А 1-14»,
// «В 1-21», «С 1-13». На вигляд це та сама латинка, що в каталозі
// виробника, але коди символів різні — і 63 товари не знаходили своїх
// фото при повному збігу на око. Такі помилки не видно ні в базі, ні в
// таблиці: вони помітні лише машині.
const HOMOGLYPHS = {
  А: 'A', В: 'B', С: 'C', Е: 'E', Н: 'H', І: 'I', Ї: 'I', К: 'K', М: 'M',
  О: 'O', Р: 'P', Т: 'T', Х: 'X', У: 'Y', а: 'a', в: 'b', с: 'c', е: 'e',
  о: 'o', р: 'p', х: 'x', і: 'i', у: 'y', к: 'k', м: 'm', т: 't', н: 'h',
};
const latinize = (s) => String(s ?? '').replace(/[А-Яа-яІіЇї]/g, (ch) => HOMOGLYPHS[ch] ?? ch);

// ── Код тканини з назви ─────────────────────────────────────
// «Блекаут темно-сіра BL 10» → BL 10
// «dn 1001 blackout 100%»    → DN 1001   (код усередині, не в кінці)
// «Льон»                     → LN        (єдина тканина без числа)
function fabricCode(rawName) {
  if (/^\s*Льон/i.test(rawName)) return 'LN';
  // Латинізуємо й тут: у назвах виробника кирилична підміна теж
  // трапляється, і однобічне виправлення лишило б половину пастки.
  const name = latinize(rawName);
  const matches = [...String(name).matchAll(/\b([A-Za-z]{1,3})\s*[-–]?\s*(\d{1,4})\b/g)];
  if (!matches.length) return null;
  // Останній збіг: у «Блекаут BL 101» він єдиний, а в
  // «dn 1001 blackout 100%» перший же і правильний — «100%» під шаблон
  // не підпадає, бо перед числом немає літер.
  const m = matches[0];
  return `${m[1].toUpperCase()} ${Number(m[2])}`;
}

// ── Діапазон тканин товару в перелік кодів ──────────────────
// «BL 101-108»                    → BL 101 … BL 108
// «DN 901-909 (blackout 100%)»    → DN 901 … DN 909
// «PLS 121, 124, 125 стара колекція» → PLS 121, PLS 124, PLS 125
// «Ln 0-23»                       → LN (одна тканина з багатьма фактурами)
function expandRange(raw) {
  if (!raw) return [];
  const text = latinize(raw);
  const prefixMatch = text.match(/^\s*([A-Za-z]{1,4}(?:\s+in)?)\s*/);
  if (!prefixMatch) return [];
  const prefix = prefixMatch[1].toUpperCase().replace(/\s+/g, ' ');
  if (prefix === 'LN') return ['LN'];

  const rest = text.slice(prefixMatch[0].length);
  const codes = new Set();

  // Спершу діапазони «101-108», потім поодинокі числа, що лишились.
  const consumed = [];
  for (const m of rest.matchAll(/(\d{1,4})\s*[-–]\s*(\d{1,4})/g)) {
    const from = Number(m[1]);
    const to = Number(m[2]);
    consumed.push(m[0]);
    // Захист від сміття на кшталт «blackout 100%»: діапазон у сотні
    // позицій означає, що ми прочитали не те.
    if (to >= from && to - from <= 60) {
      for (let n = from; n <= to; n++) codes.add(`${prefix} ${n}`);
    }
  }
  let tail = rest;
  for (const c of consumed) tail = tail.replace(c, ' ');
  // Поодинокі числа беремо лише з початку рядка, до першого слова:
  // «(blackout 100%)» і «Іспанія» чисел товару не містять.
  const headOnly = tail.split(/[(]|стара|NEW|Іспанія/i)[0];
  for (const m of headOnly.matchAll(/\b(\d{1,4})\b/g)) codes.add(`${prefix} ${Number(m[1])}`);

  return [...codes];
}

// ── Збереження фото ─────────────────────────────────────────
// Ім'я — хеш вмісту, як і в імпорті прайсів: та сама картинка з двох
// джерел не дублюється.
function saveImage(buffer, originalName) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const ext = (path.extname(originalName) || '.jpg').toLowerCase();
  const hash = crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 16);
  const fileName = `${hash}${ext}`;
  const full = path.join(UPLOAD_DIR, fileName);
  if (!fs.existsSync(full)) fs.writeFileSync(full, buffer);
  return `/uploads/catalog/${fileName}`;
}

(async () => {
  const rows = readCsv(CSV);
  const renders = rows.filter((r) => r.kind === 'render' && r.status === 'downloaded');
  console.log(`CSV: ${rows.length} рядків, з них рендерів ${renders.length}`);

  // Фото на диску — за іменем файлу без теки.
  const onDisk = new Map();
  for (const f of fs.readdirSync(PHOTOS)) onDisk.set(f, path.join(PHOTOS, f));
  console.log(`тека: ${onDisk.size} файлів`);

  // Код тканини → { назва, файл }
  const byCode = new Map();
  let noCode = 0;
  let noFile = 0;
  for (const r of renders) {
    const code = fabricCode(r.name);
    if (!code) { noCode += 1; continue; }
    const base = path.basename(String(r.file).replace(/\\/g, '/'));
    const full = onDisk.get(base);
    if (!full) { noFile += 1; continue; }
    if (!byCode.has(code)) byCode.set(code, { name: r.name, category: r.category, file: full });
  }
  console.log(`розпізнано кодів тканин: ${byCode.size} (без коду ${noCode}, без файлу ${noFile})\n`);

  // Товари Valko, у яких є поле «Тканина»
  const { rows: products } = await pool.query(`
    SELECT p.id, p.name, p.image_url, pc.extra
      FROM product p
      JOIN supplier_product sp ON sp.product_id = p.id
      JOIN supplier s ON s.id = sp.supplier_id
      JOIN product_characteristic pc ON pc.product_id = p.id
     WHERE s.code = 'valko' AND pc.extra ? 'Тканина'
     ORDER BY p.id`);
  console.log(`товарів Valko з полем «Тканина»: ${products.length}`);

  const savedByCode = new Map();
  let touched = 0;
  let withPhoto = 0;
  const unmatchedRanges = new Map();

  for (const p of products) {
    const codes = expandRange(p.extra['Тканина']);
    const found = codes.filter((c) => byCode.has(c));

    if (!found.length) {
      const key = p.extra['Тканина'];
      unmatchedRanges.set(key, (unmatchedRanges.get(key) ?? 0) + 1);
      continue;
    }

    const fabrics = [];
    for (const code of found) {
      const info = byCode.get(code);
      let url = savedByCode.get(code);
      if (!url) {
        url = APPLY
          ? saveImage(fs.readFileSync(info.file), info.file)
          : `/uploads/catalog/(буде збережено) ${path.basename(info.file)}`;
        savedByCode.set(code, url);
      }
      fabrics.push({ code, name: info.name, image_url: url });
    }

    touched += 1;
    if (fabrics.length) withPhoto += 1;

    if (APPLY) {
      const extra = { ...p.extra, 'Тканини': fabrics };
      await pool.query('UPDATE product_characteristic SET extra = $1 WHERE product_id = $2',
        [JSON.stringify(extra), p.id]);
      // image_url лише якщо його ще немає: ручні правки менеджера
      // важать більше за здогад скрипта.
      if (!p.image_url) {
        await pool.query('UPDATE product SET image_url = $1 WHERE id = $2', [fabrics[0].image_url, p.id]);
      }
    }
  }

  console.log(`\nтоварів, яким знайшлися тканини: ${touched}`);
  console.log(`різних фото задіяно: ${savedByCode.size}`);

  if (unmatchedRanges.size) {
    console.log(`\nдіапазони без жодного фото (${unmatchedRanges.size}):`);
    [...unmatchedRanges.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15)
      .forEach(([k, n]) => console.log(`  «${k}» — ${n} товарів`));
  }

  console.log(APPLY ? '\nЗаписано в базу.' : '\nНічого не записано — запустіть із --apply.');
  await pool.end();
})().catch((err) => {
  console.error('Помилка:', err.message);
  pool.end();
  process.exit(1);
});

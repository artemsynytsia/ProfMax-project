// ============================================================
//  importers/index.js — реєстр адаптерів постачальників
//
//  Кожен постачальник розкладає таблицю по-своєму, тому єдиного парсера
//  не буває. Адаптер обирається за supplier.code — саме тому вибір
//  постачальника в інтерфейсі не формальність, а частина розбору.
//
//  Ядро імпорту про постачальників не знає нічого: воно отримує від
//  адаптера готові рядки одного вигляду й пише їх у базу.
// ============================================================

const valko = require('./valko');
const terminus = require('./terminus');
const gorgania = require('./gorgania');
const abwehr = require('./abwehr');
const kupizamok = require('./kupizamok');

const ADAPTERS = {
  valko,
  terminus,
  gorgania,
  abwehr,
  kupizamok,
};

/** Адаптер за кодом постачальника; null — такого ще немає. */
function getAdapter(code) {
  if (!code) return null;
  return ADAPTERS[String(code).toLowerCase()] ?? null;
}

/** Коди, для яких адаптер уже написаний. */
function supportedCodes() {
  return Object.keys(ADAPTERS);
}

module.exports = { getAdapter, supportedCodes };

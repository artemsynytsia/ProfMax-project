// ============================================================
//  secretStore.ts — запакувати рядок для входу на цьому пристрої
//
//  НАВІЩО. Перемикач профілів мав працювати «за варіантом A»: клієнта
//  перемикаємо одним запитом, співробітникові підставляємо логін і
//  просимо решту руками. Власник продукту цей варіант відхилив:
//  перемикатися має і співробітник, одним дотиком. Отже те, чим він
//  входить, треба тримати на пристрої — рішення свідоме, і ось що воно
//  означає насправді.
//
//  ЧОГО ЦЕЙ МОДУЛЬ НЕ РОБИТЬ. Це не «безпечне сховище». Те, що
//  доступне сторінці, доступне й будь-якому коду, який на ній
//  виконується. Хто отримав розблокований пристрій — отримав і робочий
//  акаунт. Єдиний вимикач для людини — «Забути профіль» у перемикачі.
//
//  ЩО ВІН УСЕ Ж ДАЄ. Рядок не лежить відкритим текстом у localStorage,
//  звідки його видно оком у DevTools, копіюванням профілю браузера чи
//  будь-чим, що вміє читати сховище як текст. Він зашифрований AES-GCM,
//  а ключ — НЕВИЙМАЛЬНИЙ CryptoKey в IndexedDB того ж походження: його
//  не можна ані прочитати, ані експортувати (`exportKey` кидає
//  помилку), ним можна лише попросити браузер розшифрувати. Скопіювати
//  localStorage на інший пристрій і дістати звідти вміст не вийде.
//
//  ЗАПАСНИЙ ШЛЯХ, і це важливо. `crypto.subtle` існує ЛИШЕ в
//  захищеному контексті — HTTPS або localhost. Саме тому на телефоні
//  по http://192.168.x.x його немає, там же, де немає push (див.
//  docs/pwa-and-push-diagnosis.md). Щоб перемикач там не перетворювався
//  на непрацюючу кнопку, у цьому випадку рядок зберігається як є, лише
//  в base64, і запис чесно позначений префіксом `raw:`. Base64 — це не
//  захист, це кодування. Ще одна причина перевести застосунок на HTTPS.
// ============================================================

const DB_NAME = 'profmax-secrets';
const STORE_NAME = 'keys';
const KEY_ID = 'aes-gcm-v1';

/** Довжина вектора ініціалізації AES-GCM у байтах — стандартні 12. */
const IV_LENGTH = 12;

const encodeText = (value: string) => new TextEncoder().encode(value);

const toBase64 = (bytes: Uint8Array) => {
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return window.btoa(binary);
};

const fromBase64 = (value: string) => {
  const binary = window.atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

const hasSubtle = () =>
  typeof window !== 'undefined' &&
  typeof indexedDB !== 'undefined' &&
  typeof window.crypto?.subtle?.encrypt === 'function';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function idbGet(db: IDBDatabase, key: string): Promise<CryptoKey | undefined> {
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(key);
    request.onsuccess = () => resolve(request.result as CryptoKey | undefined);
    request.onerror = () => reject(request.error);
  });
}

function idbPut(db: IDBDatabase, key: string, value: CryptoKey): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).put(value, key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}

/**
 * Ключ шифрування цього пристрою. Створюється один раз і живе в
 * IndexedDB саме об'єктом CryptoKey, а не байтами.
 *
 * `extractable: false` — головне тут: самих байтів ключа не дістане
 * ніхто, включно з нами.
 */
async function getDeviceKey(): Promise<CryptoKey | null> {
  if (!hasSubtle()) return null;

  try {
    const db = await openDatabase();
    const existing = await idbGet(db, KEY_ID);
    if (existing) return existing;

    const key = await window.crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
      'encrypt',
      'decrypt',
    ]);
    await idbPut(db, KEY_ID, key);
    return key;
  } catch {
    // Приватний режим, заборонене сховище, застарілий рушій — не
    // привід валити вхід. Повернемося до запасного шляху.
    return null;
  }
}

/** Запакувати для зберігання. Ніколи не кидає. */
export async function sealSecret(plain: string): Promise<string> {
  const fallback = () => `raw:${toBase64(encodeText(plain))}`;

  const key = await getDeviceKey();
  if (!key) return fallback();

  try {
    const iv = window.crypto.getRandomValues(new Uint8Array(IV_LENGTH));
    const cipher = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      encodeText(plain),
    );

    // iv попереду шифротексту: він не таємний, але потрібен для
    // розшифрування, і зберігати його окремим ключем немає сенсу.
    const packed = new Uint8Array(iv.length + cipher.byteLength);
    packed.set(iv, 0);
    packed.set(new Uint8Array(cipher), iv.length);

    return `enc:${toBase64(packed)}`;
  } catch {
    return fallback();
  }
}

/** Дістати назад. null — якщо запис зіпсований або ключ зник. */
export async function openSecret(blob: string | null | undefined): Promise<string | null> {
  if (!blob) return null;

  if (blob.startsWith('raw:')) {
    try {
      return new TextDecoder().decode(fromBase64(blob.slice(4)));
    } catch {
      return null;
    }
  }

  if (!blob.startsWith('enc:')) return null;

  const key = await getDeviceKey();
  if (!key) return null;

  try {
    const packed = fromBase64(blob.slice(4));
    const plain = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: packed.slice(0, IV_LENGTH) },
      key,
      packed.slice(IV_LENGTH),
    );
    return new TextDecoder().decode(plain);
  } catch {
    // Ключ пересоздали (сховище чистили) або запис з іншого пристрою —
    // однаково означає «нічого немає», і перемикач попросить ввести
    // руками. Мовчазна відмова тут правильна.
    return null;
  }
}

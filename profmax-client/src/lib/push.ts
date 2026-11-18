import { apiFetch } from "./api";

// ============================================================
//  push.ts — підписка браузера на push-сповіщення
//
//  Важливо: дозвіл питаємо лише у відповідь на дію користувача
//  (натискання перемикача). Браузери блокують запити дозволу "на
//  завантаженні сторінки", та й самому користувачу це виглядає нахабно.
// ============================================================

// VAPID-ключ приходить у base64url, а pushManager чекає BufferSource.
// Масив створюємо над явним ArrayBuffer: Uint8Array.from() дає
// Uint8Array<ArrayBufferLike>, який не підходить під тип applicationServerKey.
function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(normalized);
  const view = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) {
    view[i] = raw.charCodeAt(i);
  }
  return view;
}

/**
 * Захищений контекст: HTTPS, або localhost / 127.0.0.1.
 *
 * ЦЕ — головна причина, чому push «на комп'ютері приходить миттєво, а
 * на телефонах не приходить узагалі», і виглядає вона не як помилка, а
 * як тиша.
 *
 * На комп'ютері застосунок відкривають через http://localhost —
 * браузери вважають localhost захищеним завжди, тож там є і service
 * worker, і PushManager, і все справді працює.
 *
 * З телефона той самий застосунок відкривають за адресою в локальній
 * мережі (http://192.168.x.x) або за доменом без сертифіката. Це вже НЕ
 * захищений контекст, і браузер прибирає `navigator.serviceWorker`
 * разом із `PushManager` цілком. Не блокує, не питає дозволу, не
 * повертає помилку — їх просто немає в об'єкті. Звідси відразу три
 * наслідки, і всі три вже помічені:
 *
 *   1. push не приходить ніколи — нема кому його прийняти. Сокет при
 *      цьому працює, бо WebSocket захищеного контексту не вимагає;
 *   2. Chrome на Android не ставить справжній застосунок (WebAPK): для
 *      цього потрібен зареєстрований service worker. «Додати на
 *      головний екран» дає ЯРЛИК, а ярлик відкривається у браузері — з
 *      тим самим рядком адреси вгорі;
 *   3. Safari на iOS не показує Web Push узагалі: там він і на HTTPS
 *      доступний лише застосунку з екрана «Додому».
 *
 * У коді фронтенду це не лікується: сайт має віддаватися по HTTPS.
 * Наше завдання тут — не мовчати, а назвати причину вголос.
 */
export const isSecureOrigin = () =>
  typeof window !== "undefined" &&
  (window.isSecureContext ||
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1");

export const isPushSupported = () =>
  "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/**
 * Чому сповіщення недоступні — або null, якщо доступні.
 * Текст призначений людині на екрані, а не рядку в консолі.
 */
export function pushUnavailableReason(): string | null {
  if (isPushSupported()) return null;

  if (!isSecureOrigin()) {
    return `Сповіщення вимкнено браузером: сторінку відкрито за адресою ${window.location.protocol}//${window.location.host}. Push працює лише на HTTPS (або на localhost) — і з тієї ж причини застосунок ставиться ярликом на браузер замість окремої програми.`;
  }

  return "Ваш браузер не підтримує push-сповіщення.";
}

export const getPermission = (): NotificationPermission =>
  isPushSupported() ? Notification.permission : "denied";

/** Чи підписаний цей браузер зараз. */
export async function getSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  const registration = await navigator.serviceWorker.ready;
  return registration.pushManager.getSubscription();
}

/**
 * Тихо звіряє підписку цього браузера з тим, що знає сервер.
 *
 * Дірка, через яку push мовчав навіть з усіма ключами й дозволами:
 * PushPrompt оформлював підписку лише тоді, коли її в браузері НЕМАЄ
 * зовсім. Якщо вона вже була — виходив одразу, нічого нікуди не
 * надсилаючи. А endpoint у FCM з часом міняється: браузер оновився,
 * профіль перестворив реєстрацію service worker. У базі лишався старий
 * рядок, браузер жив із новим — і сервер слав у нікуди.
 *
 * Підступність у тому, що на помилку це не схоже: FCM відповідає 201 і
 * на мертвий endpoint. 201 означає «прийняв до доставки», а не
 * «доставив», тож і в логах, і в ручній перевірці все виглядало
 * справним.
 *
 * /subscribe робить UPSERT за endpoint, тому повторний виклик нічого не
 * ламає: у гіршому разі перезаписує той самий рядок.
 *
 * Дозволу НЕ питає — лише користується наявним.
 */
export async function syncSubscription(): Promise<void> {
  if (!isPushSupported() || Notification.permission !== "granted") return;

  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();

  if (!subscription) {
    const { publicKey } = await apiFetch<{ publicKey: string }>("/api/push/public-key");
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  await apiFetch("/api/push/subscribe", {
    method: "POST",
    body: JSON.stringify({ subscription: subscription.toJSON() }),
  });
}

/**
 * Питає дозвіл, підписує браузер і зберігає підписку на сервері.
 * Повертає текст помилки, якщо не вдалося, або null при успіху.
 */
export async function subscribeToPush(): Promise<string | null> {
  const unavailable = pushUnavailableReason();
  if (unavailable) return unavailable;

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return permission === "denied"
      ? "Сповіщення заблоковані. Дозвольте їх у налаштуваннях браузера."
      : "Дозвіл на сповіщення не надано.";
  }

  try {
    const { publicKey } = await apiFetch<{ publicKey: string }>("/api/push/public-key");
    const registration = await navigator.serviceWorker.ready;

    // Якщо підписка вже є — використовуємо її, повторна підписка з тим
    // самим ключем поверне ту саму, а з іншим — кине помилку.
    const existing = await registration.pushManager.getSubscription();
    const subscription =
      existing ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      }));

    await apiFetch("/api/push/subscribe", {
      method: "POST",
      body: JSON.stringify({ subscription: subscription.toJSON() }),
    });

    return null;
  } catch (err) {
    return err instanceof Error ? err.message : "Не вдалося оформити підписку.";
  }
}

/** Скасовує підписку і в браузері, і на сервері. */
export async function unsubscribeFromPush(): Promise<void> {
  const subscription = await getSubscription();
  if (!subscription) return;

  await apiFetch("/api/push/unsubscribe", {
    method: "POST",
    body: JSON.stringify({ endpoint: subscription.endpoint }),
  }).catch(() => {
    // Навіть якщо сервер не відповів — локально відписуємось,
    // інакше перемикач залишиться увімкненим попри намір користувача.
  });

  await subscription.unsubscribe();
}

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

export const isPushSupported = () =>
  "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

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
  if (!isPushSupported()) {
    return "Ваш браузер не підтримує push-сповіщення.";
  }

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

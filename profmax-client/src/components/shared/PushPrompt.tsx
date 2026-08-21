import { useCallback, useEffect, useState } from "react";
import styles from "./PushPrompt.module.css";
import { getPermission, isPushSupported, subscribeToPush, syncSubscription } from "../../lib/push";
import { useUser } from "../../hooks/useUser";

// ============================================================
//  PushPrompt — банер із пропозицією увімкнути сповіщення
//
//  Коли показуємо (за домовленістю):
//    • клієнт  — лише ПІСЛЯ оформлення замовлення. До цього моменту
//      сповіщення йому ні про що, і просити дозвіл зарано;
//    • менеджер / майстер — одразу після входу, бо їм повідомлення
//      клієнтів потрібні постійно, це робочий інструмент.
//
//  Дозвіл запитуємо лише по натисканню кнопки — браузери блокують
//  автоматичні запити, та й користувачу так менш нав'язливо.
// ============================================================

const DISMISSED_KEY = "profmax-push-dismissed";
const ORDER_PLACED_KEY = "profmax-order-placed";

/** Викликати після успішного оформлення замовлення клієнтом. */
export function markOrderPlaced() {
  try {
    window.localStorage.setItem(ORDER_PLACED_KEY, "1");
    window.dispatchEvent(new CustomEvent("profmax-order-placed"));
  } catch {
    /* приватний режим — просто не запам'ятовуємо */
  }
}

const hasOrderPlaced = () => {
  try {
    return window.localStorage.getItem(ORDER_PLACED_KEY) === "1";
  } catch {
    return false;
  }
};

const wasDismissed = () => {
  try {
    return window.localStorage.getItem(DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
};

export function PushPrompt() {
  const { user } = useUser();
  const [orderPlaced, setOrderPlaced] = useState(hasOrderPlaced);
  const [dismissed, setDismissed] = useState(wasDismissed);
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  // Оформлення замовлення може статися вже після монтування банера
  useEffect(() => {
    const handler = () => setOrderPlaced(true);
    window.addEventListener("profmax-order-placed", handler);
    return () => window.removeEventListener("profmax-order-placed", handler);
  }, []);

  const isStaff = user?.role === "MANAGER" || user?.role === "WORKER";
  const isCustomer = user?.role === "CUSTOMER";

  /** Кому сповіщення взагалі призначені. */
  const isEligible = Boolean(user) && (isStaff || (isCustomer && orderPlaced));

  const shouldShow =
    isPushSupported() &&
    getPermission() === "default" &&
    !dismissed &&
    isEligible;

  // ── Дозвіл уже є: звіряємо підписку з сервером ──
  //
  // Перша дірка, через яку push мовчав: банер показується ЛИШЕ при
  // дозволі "default". Щойно людина колись натиснула «Дозволити» —
  // банер зникає назавжди, але саму підписку оформлює тільки він. Тому
  // дозвіл був, а в push_subscription порожньо.
  //
  // Друга — тонша, і жила прямо тут: попередня версія цього ефекту
  // виходила, якщо підписка в браузері ВЖЕ Є, нічого не надсилаючи на
  // сервер. А endpoint у FCM з часом міняється, тож у базі лишався
  // старий рядок, браузер жив із новим, і сервер слав у нікуди. На
  // помилку це не схоже: FCM відповідає 201 і на мертвий endpoint.
  //
  // syncSubscription закриває обидві: підписує, якщо підписки немає, і
  // в будь-якому разі віддає серверу ПОТОЧНИЙ endpoint. Запит іде на
  // кожен вхід, але це один UPSERT — дешевше, ніж мовчазні сповіщення.
  useEffect(() => {
    if (!isEligible || !isPushSupported() || getPermission() !== "granted") return;

    syncSubscription().catch(() => {
      // Мовчки: людина нічого не натискала й нічого не чекає, а
      // помилка тут означає лише те, що сповіщень не буде.
    });
  }, [isEligible]);

  const handleEnable = useCallback(async () => {
    setIsPending(true);
    const message = await subscribeToPush();
    setIsPending(false);

    if (message) {
      setError(message);
      return;
    }
    // Успіх: банер більше не потрібен, дозвіл уже не "default"
    setDismissed(true);
  }, []);

  const handleDismiss = useCallback(() => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      /* нічого страшного — просто спитаємо наступного разу */
    }
  }, []);

  if (!shouldShow) return null;

  return (
    <div className={styles.prompt} role="dialog" aria-labelledby="push-prompt-title">
      <div className={styles.body}>
        <p id="push-prompt-title" className={styles.title}>
          Увімкнути сповіщення?
        </p>
        <p className={styles.text}>
          {error ??
            (isStaff
              ? "Будете одразу бачити нові повідомлення від клієнтів, навіть коли застосунок закритий."
              : "Повідомимо, коли менеджер відповість щодо вашого замовлення.")}
        </p>
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.dismiss} onClick={handleDismiss}>
          Не зараз
        </button>
        <button type="button" className={styles.enable} onClick={handleEnable} disabled={isPending}>
          {isPending ? "..." : "Увімкнути"}
        </button>
      </div>
    </div>
  );
}

export default PushPrompt;

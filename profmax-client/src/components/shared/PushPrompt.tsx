import { useCallback, useEffect, useState } from "react";
import styles from "./PushPrompt.module.css";
import { getPermission, isPushSupported, subscribeToPush } from "../../lib/push";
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

  const shouldShow =
    isPushSupported() &&
    getPermission() === "default" &&
    !dismissed &&
    Boolean(user) &&
    (isStaff || (isCustomer && orderPlaced));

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

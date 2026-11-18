import { useCallback, useEffect, useState } from "react";
import styles from "./PushPrompt.module.css";
import NotificationIcon from "../../assets/icons/notification.svg?react";
import {
  getPermission,
  isPushSupported,
  isSecureOrigin,
  pushUnavailableReason,
  subscribeToPush,
  syncSubscription,
} from "../../lib/push";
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

  /**
   * Кому сповіщення взагалі призначені.
   *
   * Клієнтові — щойно він став клієнтом. Раніше тут стояла ще й умова
   * orderPlaced із localStorage, і вона мовчки вимикала банер там, де
   * сховище інше: у встановленому на екран «Додому» застосунку прапорця
   * з вкладки Safari немає, тож клієнт дозволу так і не бачив.
   *
   * Умова й не потрібна: роль CUSTOMER з'являється РАЗОМ із першою
   * заявкою — саме тоді сервер видає куку. Тобто «є клієнт» уже й
   * означає «замовлення оформлено». orderPlaced лишається як миттєвий
   * сигнал: він піднімає банер одразу після заявки, не чекаючи, поки
   * оновиться сесія.
   */
  const isEligible = Boolean(user) && (isStaff || isCustomer || orderPlaced);

  // ── iPhone і iPad ──
  //
  // Safari дає Web Push лише з iOS 16.4 і ЛИШЕ застосунку, доданому
  // на екран «Додому». У звичайній вкладці Notification і PushManager
  // просто відсутні, тож isPushSupported() повертає false і банер не
  // показувався взагалі — з екрана це виглядало як «сповіщення
  // зламані», хоча система їх там не підтримує в принципі.
  //
  // Тому окремий стан: не кнопка «Увімкнути», якої натиснути не можна,
  // а підказка, що саме треба зробити.
  const isIOS =
    typeof navigator !== "undefined" &&
    (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      // iPadOS від 13 прикидається макбуком, і впізнати його можна
      // лише за наявністю тач-екрана.
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

  const isInstalled =
    typeof window !== "undefined" &&
    (window.matchMedia("(display-mode: standalone)").matches ||
      // Власний прапорець Safari — стандартного display-mode на
      // старших iOS ще немає.
      (navigator as Navigator & { standalone?: boolean }).standalone === true);

  const needsInstall = isIOS && !isInstalled && !isPushSupported();

  // ── Сторінку відкрито не по HTTPS ──
  //
  // Найтихіший випадок і найчастіший у роботі: на комп'ютері все
  // працює (localhost захищений завжди), з телефона — жодного
  // сповіщення. Доти банер тут не показувався взагалі:
  // isPushSupported() повертає false, гілка iOS не підходить, умова не
  // виконується — і на екрані нічого. Тобто застосунок мовчав саме
  // там, де пояснення потрібне найбільше.
  //
  // Кнопки «Увімкнути» в цьому стані немає: вмикати нічого, PushManager
  // у браузері відсутній як об'єкт. Див. isSecureOrigin у lib/push.ts.
  const insecure = !isPushSupported() && !isSecureOrigin() && !needsInstall;

  const shouldShow =
    !dismissed &&
    isEligible &&
    (needsInstall || insecure || (isPushSupported() && getPermission() === "default"));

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

    // Підказку про встановлення НЕ запам'ятовуємо. Це не рішення про
    // сповіщення, а «зрозуміло, прочитав»: людина закриває її в Safari,
    // ставить застосунок на екран «Додому» — і там банер дозволу вже не
    // з'являється, бо localStorage у нього спільний із вкладкою. Саме
    // так сповіщення й лишалися вимкненими після встановлення.
    if (needsInstall) return;

    try {
      window.localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      /* нічого страшного — просто спитаємо наступного разу */
    }
  }, [needsInstall]);

  if (!shouldShow) return null;

  return (
    <div className={styles.prompt} role="dialog" aria-labelledby="push-prompt-title">
      {/* Значок перед текстом: банер приїжджає поверх сторінки, і без
          нього перший рядок читається як звичайне повідомлення про
          помилку. Дзвіночок називає тему швидше за заголовок. */}
      <span className={styles.icon} aria-hidden="true">
        <NotificationIcon className={styles.iconGlyph} />
      </span>

      <div className={styles.body}>
        <p id="push-prompt-title" className={styles.title}>
          {needsInstall
            ? "Сповіщення на iPhone"
            : insecure
              ? "Сповіщення тут не працюють"
              : "Увімкнути сповіщення?"}
        </p>
        <p className={styles.text}>
          {error ??
            (needsInstall
              ? "Cповіщення працюють лише  у встановленому застосунку. Натисніть на ... ->  «Поділитися» -> «На початковий екран»."
              : insecure
                ? pushUnavailableReason()
                : isStaff
                  ? "Будете одразу бачити нові повідомлення від клієнтів, навіть коли застосунок закритий."
                  : "Повідомимо, коли менеджер відповість щодо вашого замовлення.")}
        </p>
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.dismiss} onClick={handleDismiss}>
          {needsInstall || insecure ? "Зрозуміло" : "Не зараз"}
        </button>
        {/* Кнопки «Увімкнути» в режимі підказки немає навмисно: у
            вкладці Safari натискати нема чого, і кнопка, яка нічого
            не робить, гірша за її відсутність. Те саме на http://:
            PushManager там відсутній як об'єкт. */}
        {!needsInstall && !insecure && (
          <button type="button" className={styles.enable} onClick={handleEnable} disabled={isPending}>
            {isPending ? "..." : "Увімкнути"}
          </button>
        )}
      </div>
    </div>
  );
}

export default PushPrompt;

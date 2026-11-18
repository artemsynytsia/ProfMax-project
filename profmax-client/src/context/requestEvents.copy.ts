import type { Language } from "./LanguageContext";

// ============================================================
//  requestEvents.copy.ts — тексти живих сповіщень про заявки
//
//  Складає їх КЛІЄНТ, а не сервер. Сервер шле подію фактами
//  (хто, куди, що змінилося) і не знає, якою мовою відкритий
//  інтерфейс — а мова тут різна навіть у двох вкладок одного
//  користувача.
//
//  Коротко: це рядок у спливному сповіщенні, а не лист. Усе
//  докладне менеджер побачить у картці, куди й так дивиться.
// ============================================================

/** Нова заявка — прилітає менеджерам. */
export interface RequestCreatedPayload {
  kind: "measurement" | "installation";
  orderId: number;
  customerName: string | null;
  address: string | null;
}

/** Зміна в заявці — прилітає її клієнтові. */
export interface RequestUpdatedPayload {
  orderId: number;
  /**
   * Що саме сталося. Перелік мусить збігатися з тим, що шле сервер:
   * тут довго стояли лише чотири значення з шести, і саме через це
   * невідомі дії тихо падали в чужу гілку тексту.
   *
   * Джерело правди — рядки action у routes/*.js.
   */
  action:
    | "confirm"
    | "worker"
    | "payment"
    | "schedule"
    | "quote"
    | "worker-event"
    | "in_production"
    | "ready"
    | "delivered";
  /** Лише для action: "worker-event" — який саме крок зробив майстер. */
  kind?: string | null;
  paymentSystem?: string | null;
  /** Лише для action: "schedule" — ISO-рядок часу візиту. */
  scheduledAt?: string | null;
}

interface RequestEventCopy {
  /** Гість не назвався — підпис не має лишати порожнє місце. */
  someone: string;
  created: (kind: "measurement" | "installation", who: string, address: string | null) => string;
  confirmed: string;
  workerAssigned: string;
  paymentChosen: string;
  /** Сума після заміру вже названа. */
  quoteReady: string;
  /** Кроки майстра, які клієнт бачить у себе в таймлайні. */
  workerOnWay: string;
  workerDone: string;
  /** Кроки замовлення після прорахунку. */
  inProduction: string;
  orderReady: string;
  orderDelivered: string;
  /** Час візиту нарешті названо — головна новина для клієнта, тож він
      іде прямо в текст, а не ховається за «щось змінилося». */
  scheduled: (when: string) => string;
}

export const REQUEST_EVENT_COPY: Record<Language, RequestEventCopy> = {
  uk: {
    someone: "Гість",
    created: (kind, who, address) => {
      const what = kind === "installation" ? "заявка на монтаж" : "заявка на замір";
      // Адреса додається лише за наявності: без неї лишалася б висяча
      // кома, а прочитати сповіщення встигають за секунду.
      return address ? `Нова ${what}: ${who}, ${address}` : `Нова ${what}: ${who}`;
    },
    confirmed: "Вашу заявку підтверджено",
    workerAssigned: "На вашу заявку призначено майстра",
    paymentChosen: "Для вашого замовлення обрано спосіб оплати",
    quoteReady: "Прорахунок готовий — сума вже у ваших замовленнях",
    workerOnWay: "Майстер уже в дорозі до вас",
    workerDone: "Майстер завершив роботу",
    inProduction: "Замовлення передано у виробництво. Виготовлення триває до двох тижнів",
    orderReady: "Замовлення готове",
    orderDelivered: "Замовлення закрито. Дякуємо!",
    scheduled: (when) => `Час візиту призначено: ${when}`,
  },

  en: {
    someone: "Guest",
    created: (kind, who, address) => {
      const what = kind === "installation" ? "installation request" : "measurement request";
      return address ? `New ${what}: ${who}, ${address}` : `New ${what}: ${who}`;
    },
    confirmed: "Your request has been confirmed",
    workerAssigned: "A specialist has been assigned to your request",
    paymentChosen: "A payment method has been chosen for your order",
    quoteReady: "The quote is ready — the amount is in your orders",
    workerOnWay: "The specialist is on the way to you",
    workerDone: "The specialist has finished the visit",
    inProduction: "Your order is in production. It takes up to two weeks",
    orderReady: "Your order is ready",
    orderDelivered: "Order closed. Thank you!",
    scheduled: (when) => `Visit time set: ${when}`,
  },
};

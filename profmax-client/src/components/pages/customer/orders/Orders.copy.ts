import type { Language } from '../../../../context/LanguageContext';

// ============================================================
//  Orders.copy.ts — надписи сторінки замовлень
//
//  Статуси перекладаються тут, а не приходять із сервера готовим
//  текстом: у базі це переліки (order_status, request_status), і саме
//  вони є джерелом правди. Мова інтерфейсу до них відношення не має.
// ============================================================

export interface OrdersCopy {
  title: string;
  /** Пояснення під заголовком — що це за список. */
  intro: string;

  loading: string;
  failed: string;
  retry: string;

  /** Відкладені товари — те, що набрано в каталозі й ще не пішло. */
  cartTitle: string;
  cartHint: string;
  addItem: string;
  removeItem: string;
  searchPlaceholder: string;
  searchEmpty: string;
  searchClose: string;

  /** Порожній список — стан, а не помилка. */
  emptyTitle: string;
  emptyText: string;
  emptyAction: string;

  /** Підписи всередині картки. */
  orderNo: (id: number) => string;
  measurement: string;
  /** Заявка на монтаж — та, де клієнт назвав розміри сам. */
  installation: string;
  size: string;
  worker: string;

  /** Етапи заявки — той самий шлях, що бачить менеджер. */
  stagesLabel: string;
  stageCreated: string;
  stageMeasure: string;
  stageOnWay: string;
  stageQuote: string;
  stageProduction: string;
  stageInstall: string;
  stageDone: string;
  /** Замовлення закрите — плашка замість таймлайну. */
  doneTitle: string;
  doneText: string;
  address: string;
  scheduled: string;
  scheduledUnknown: string;
  items: string;
  noItems: string;
  total: string;
  /** Сума до заміру — каталожна й без монтажу, і підпис це називає. */
  totalPreliminary: string;
  plusInstall: string;
  /** Підпис рядка з вартістю самих виробів. */
  goodsLabel: string;

  /** Статус самого замовлення. */
  orderStatus: Record<string, string>;
  /** Статус заявки на замір. */
  requestStatus: Record<string, string>;
}

export const ORDERS_COPY: Record<Language, OrdersCopy> = {
  uk: {
    title: 'Мої замовлення',
    intro: 'Тут видно заявки на замір і те, що ви до них додали.',

    loading: 'Завантажуємо…',
    failed: 'Не вдалося завантажити замовлення',
    retry: 'Спробувати ще раз',

    cartTitle: 'Відкладені товари',
    cartHint: 'Натисніть «Заявка на замір» — замірник приїде, порахує, і ці товари стануть вашим замовленням.',
    addItem: 'Додати товар',
    removeItem: 'Прибрати з замовлення',
    searchPlaceholder: 'Знайти товар',
    searchEmpty: 'Нічого не знайдено',
    searchClose: 'Згорнути пошук',

    emptyTitle: 'Замовлень поки немає',
    emptyText: 'Залиште заявку на замір — замірник приїде, порахує і підкаже, що підійде саме вам.',
    emptyAction: 'Заявка на замір',

    orderNo: (id) => `Замовлення № ${id}`,
    measurement: 'Замір',
    installation: 'Монтаж',
    size: 'Розміри',
    worker: 'Майстер',

    stagesLabel: 'Етапи замовлення',
    stageCreated: 'Заявка',
    stageMeasure: 'Замір',
    stageOnWay: 'Майстер у дорозі',
    stageQuote: 'Прорахунок',
    stageProduction: 'Виробництво',
    stageInstall: 'Монтаж',
    stageDone: 'Готово',
    doneTitle: 'Замовлення виконано',
    doneText: 'Дякуємо, що обрали ProfMax. Якщо щось піде не так — напишіть нам у чат.',
    address: 'Адреса',
    scheduled: 'Час візиту',
    scheduledUnknown: 'узгоджуємо',
    items: 'Товари',
    noItems: 'Товарів ще немає — менеджер додасть їх після розмови',
    total: 'Разом',
    totalPreliminary: 'Попередньо, без монтажу',
    plusInstall: 'Монтаж',
    goodsLabel: 'Вироби',

    orderStatus: {
      new: 'Нове',
      confirmed: 'Підтверджено',
      in_production: 'У виробництві',
      ready: 'Готове',
      delivered: 'Доставлено',
      cancelled: 'Скасовано',
    },
    requestStatus: {
      pending: 'Очікує',
      in_progress: 'У роботі',
      completed: 'Виконано',
      cancelled: 'Скасовано',
    },
  },

  en: {
    title: 'My orders',
    intro: 'Here you can see your measurement requests and what you added to them.',

    loading: 'Loading…',
    failed: 'Could not load your orders',
    retry: 'Try again',

    cartTitle: 'Items set aside',
    cartHint: 'Press “Request a measurement” — the surveyor will come, take the numbers, and these items become your order.',
    addItem: 'Add a product',
    removeItem: 'Remove from the order',
    searchPlaceholder: 'Find a product',
    searchEmpty: 'Nothing found',
    searchClose: 'Close search',

    emptyTitle: 'No orders yet',
    emptyText: 'Request a measurement — the surveyor will come, take the numbers and advise what fits.',
    emptyAction: 'Request a measurement',

    orderNo: (id) => `Order No. ${id}`,
    measurement: 'Measurement',
    installation: 'Installation',
    size: 'Size',
    worker: 'Specialist',

    stagesLabel: 'Order stages',
    stageCreated: 'Request',
    stageMeasure: 'Survey',
    stageOnWay: 'Specialist on the way',
    stageQuote: 'Quote',
    stageProduction: 'Production',
    stageInstall: 'Installation',
    stageDone: 'Ready',
    doneTitle: 'Order complete',
    doneText: 'Thank you for choosing ProfMax. If anything goes wrong, write to us in the chat.',
    address: 'Address',
    scheduled: 'Visit time',
    scheduledUnknown: 'to be agreed',
    items: 'Products',
    noItems: 'No products yet — the manager will add them after a call',
    total: 'Total',
    totalPreliminary: 'Preliminary, installation not included',
    plusInstall: 'Installation',
    goodsLabel: 'Products',

    orderStatus: {
      new: 'New',
      confirmed: 'Confirmed',
      in_production: 'In production',
      ready: 'Ready',
      delivered: 'Delivered',
      cancelled: 'Cancelled',
    },
    requestStatus: {
      pending: 'Pending',
      in_progress: 'In progress',
      completed: 'Completed',
      cancelled: 'Cancelled',
    },
  },
};

import type { Language } from '../../../context/LanguageContext';

// ============================================================
//  customerLayout.copy.ts — надписи навігації
//
//  Раніше «Кошик» і «Чати» стояли в розмітці прямо українською, тоді як
//  «Каталог» поруч уже брався зі словника. При перемиканні мови половина
//  навігації лишалася українською — тому підписи переїхали сюди.
//
//  ЗАМОВЛЕННЯ, А НЕ КОШИК. «Кошик» тягне за собою звичку супермаркету:
//  щось накидав і пішов. Тут людина замовляє вікна й двері з заміром і
//  монтажем, тому в навігації стоїть «Замовлення», а на самій сторінці —
//  «Мої замовлення»: коротке слово в переліку розділів, повне там, де
//  воно є заголовком.
// ============================================================

export interface NavCopy {
  /** Підпис у навігації — коротко. */
  orders: string;
  /** Заголовок відкритої сторінки. */
  ordersPage: string;
  chat: string;
  profile: string;
  search: string;
  home: string;
  /** Для aria-label на іконці з непрочитаними. */
  unread: string;
  /** ÐÐ¾Ð·Ð½Ð°ÑÐºÐ° Ð½Ð° Â«ÐÐ°Ð¼Ð¾Ð²Ð»ÐµÐ½Ð½ÑÑÂ»: Ñ Ð²ÑÐ´ÐºÐ»Ð°Ð´ÐµÐ½Ñ ÑÐ¾Ð²Ð°ÑÐ¸. */
  cartWaiting: string;

  /** Розділ сповіщень у шапці — той самий, що в менеджера. */
  notifications: string;
  notificationsEmpty: string;
  notificationsClear: string;
  notificationsClose: string;
  /** Доступна назва самого блоку нижньої навігації. */
  navigation: string;
  /** Підказка в порожньому полі пошуку. */
  searchPlaceholder: string;
  /**
   * Приклади запитів, якими підказка змінюється по колу.
   *
   * Кожен перевірено на справжній базі — жоден не дає порожньої видачі.
   * Це не дрібниця: підказка обіцяє, що так шукати можна, і запит, який
   * нічого не знаходить, навчав би людину неправильного.
   */
  searchExamples: string[];
  /** Підпис кнопки, що стирає введене. */
  searchClear: string;
  /** Порожня видача — це стан, а не помилка. */
  searchEmpty: string;
  /** Останній рядок випадайки: перехід до повної сторінки результатів. */
  searchShowAll: string;
  /** Пошук не вдався — мережа або сервер. */
  searchFailed: string;
  /** Заголовок вікна пошуку на телефоні. */
  searchTitle: string;
  /** Закрити вікно пошуку на телефоні. */
  searchClose: string;
  /** Що написано на порожньому екрані пошуку, поки нічого не введено. */
  searchIdle: string;
  /** Заголовок списку попередніх запитів. */
  searchRecent: string;
  searchRecentClear: string;
  searchRepeat: string;
  searchRecentRemove: string;
}

export const NAV_COPY: Record<Language, NavCopy> = {
  uk: {
    orders: 'Замовлення',
    ordersPage: 'Мої замовлення',
    chat: 'Чат',
    profile: 'Профіль',
    search: 'Пошук',
    home: 'На головну',
    unread: 'Є нові повідомлення',
    cartWaiting: 'Є відкладені товари',

    notifications: 'Сповіщення',
    notificationsEmpty: 'Поки тихо. Тут з’являться новини про ваше замовлення',
    notificationsClear: 'Очистити',
    notificationsClose: 'Закрити сповіщення',
    navigation: 'Навігація',
    searchPlaceholder: 'Пошук товарів',
    // Знайдено на 19.08.2026: 34, 22, 19, 17 і 6 позицій відповідно
    searchExamples: [
      'Двері Gorgania',
      'Москітна сітка',
      'Лиштва',
      'Підвіконня',
      'ПЛАЙ',
    ],
    searchClear: 'Очистити',
    searchEmpty: 'Нічого не знайдено',
    searchShowAll: 'Показати всі результати',
    searchFailed: 'Пошук не вдався. Спробуйте ще раз',
    searchTitle: 'Пошук',
    searchClose: 'Скасувати',
    searchIdle: 'Почніть вводити назву — покажемо, що знайдеться',
    searchRecent: 'Ви шукали',
    searchRecentClear: 'Очистити',
    searchRepeat: 'Повторити пошук',
    searchRecentRemove: 'Прибрати із історії',
  },
  en: {
    orders: 'Orders',
    ordersPage: 'My orders',
    chat: 'Chat',
    profile: 'Profile',
    search: 'Search',
    home: 'Home',
    unread: 'New messages',
    cartWaiting: 'Items waiting in your order',

    notifications: 'Notifications',
    notificationsEmpty: 'All quiet. News about your order will show up here',
    notificationsClear: 'Clear',
    notificationsClose: 'Close notifications',
    navigation: 'Navigation',
    searchPlaceholder: 'Search products',
    // Назви товарів у базі українські, тому прикладами тут ідуть моделі
    // й марки латиницею — вони однакові в обох мовах і справді щось
    // знаходять: 34, 11, 3, 3 і 1 позиція відповідно.
    searchExamples: [
      'Gorgania',
      'Elit',
      'Premium',
      'Standart',
      'Forte',
    ],
    searchClear: 'Clear',
    searchEmpty: 'Nothing found',
    searchShowAll: 'Show all results',
    searchFailed: 'Search failed. Please try again',
    searchTitle: 'Search',
    searchClose: 'Cancel',
    searchIdle: 'Start typing — we will show what we find',
    searchRecent: 'You searched for',
    searchRecentClear: 'Clear',
    searchRepeat: 'Search again',
    searchRecentRemove: 'Remove from history',
  },
};

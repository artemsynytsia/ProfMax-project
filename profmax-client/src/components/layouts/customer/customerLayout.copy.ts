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
  /** Доступна назва самого блоку нижньої навігації. */
  navigation: string;
  /** Підказка в порожньому полі пошуку. */
  searchPlaceholder: string;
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
    navigation: 'Навігація',
    searchPlaceholder: 'Пошук товарів',
    searchClear: 'Очистити',
    searchEmpty: 'Нічого не знайдено',
    searchShowAll: 'Показати всі результати',
    searchFailed: 'Пошук не вдався. Спробуйте ще раз',
    searchTitle: 'Пошук',
    searchClose: 'Закрити пошук',
  },
  en: {
    orders: 'Orders',
    ordersPage: 'My orders',
    chat: 'Chat',
    profile: 'Profile',
    search: 'Search',
    home: 'Home',
    unread: 'New messages',
    navigation: 'Navigation',
    searchPlaceholder: 'Search products',
    searchClear: 'Clear',
    searchEmpty: 'Nothing found',
    searchShowAll: 'Show all results',
    searchFailed: 'Search failed. Please try again',
    searchTitle: 'Search',
    searchClose: 'Close search',
  },
};

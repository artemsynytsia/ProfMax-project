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
}

export const NAV_COPY: Record<Language, NavCopy> = {
  uk: {
    orders: 'Замовлення',
    ordersPage: 'Мої замовлення',
    chat: 'Чат',
    profile: 'Кабінет',
    search: 'Пошук',
    home: 'На головну',
    unread: 'Є нові повідомлення',
    navigation: 'Навігація',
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
  },
};

import type { Language } from '../../context/LanguageContext';

// ============================================================
//  SiteFooter.copy.ts — надписи футера
//
//  Лише підписи. Куди веде кожне посилання — у SiteFooter.tsx, а назви
//  розділів каталогу беруться з Catalog.copy.ts, щоб не розійтися з
//  меню каталогу.
// ============================================================

export interface SiteFooterCopy {
  company: string;
  about: string;
  contacts: string;
  catalog: string;

  customers: string;
  paymentDelivery: string;
  warrantyReturns: string;
  chat: string;

  catalogTitle: string;

  followUs: string;
  reachUs: string;
  openMap: string;

  language: string;
  legal: string;
  offer: string;
  privacy: string;
  rights: string;
}

export const SITE_FOOTER_COPY: Record<Language, SiteFooterCopy> = {
  uk: {
    company: 'Компанія',
    about: 'Про нас',
    contacts: 'Контакти',
    catalog: 'Каталог товарів',

    customers: 'Покупцям',
    paymentDelivery: 'Оплата і доставка',
    warrantyReturns: 'Гарантія та повернення',
    chat: 'Чат із менеджером',

    catalogTitle: 'Каталог',

    followUs: 'Ми в соцмережах',
    reachUs: 'Зв’язатися',
    openMap: 'Відкрити на карті',

    language: 'Мова',
    legal: 'Документи',
    offer: 'Публічна оферта',
    privacy: 'Політика конфіденційності',
    rights: 'Всі права захищені.',
  },

  en: {
    company: 'Company',
    about: 'About us',
    contacts: 'Contacts',
    catalog: 'Product catalogue',

    customers: 'For customers',
    paymentDelivery: 'Payment and delivery',
    warrantyReturns: 'Warranty and returns',
    chat: 'Chat with a manager',

    catalogTitle: 'Catalogue',

    followUs: 'Follow us',
    reachUs: 'Get in touch',
    openMap: 'Open on the map',

    language: 'Language',
    legal: 'Documents',
    offer: 'Public offer',
    privacy: 'Privacy policy',
    rights: 'All rights reserved.',
  },
};

import type { Language } from '../../../../context/LanguageContext';

// ============================================================
//  Measurement.copy.ts — надписи заявки на замір
//
//  Тексти тут, а не в розмітці: заявка — єдине місце, де людина щось
//  пише про себе, і формулювання в ній міняються частіше за код.
// ============================================================

export interface MeasurementCopy {
  /** Заголовок вікна — однаковий на всіх кроках. */
  title: string;
  /** «Крок 1 / 3» — число підставляється. */
  step: (current: number, total: number) => string;
  close: string;

  /** Крок 1 — хто замовляє. */
  contactTitle: string;
  contactHint: string;
  nameLabel: string;
  namePlaceholder: string;
  phoneLabel: string;
  phonePlaceholder: string;

  /** Крок 2 — куди їхати. */
  addressTitle: string;
  addressHint: string;
  addressLabel: string;
  addressPlaceholder: string;

  /** Крок 3 — що дивитися. */
  productsTitle: string;
  productsHint: string;
  productsSearch: string;
  productsEmpty: string;
  productsChosen: string;
  productsRemove: string;

  back: string;
  next: string;
  submit: string;
  sending: string;

  /** Помилки заповнення. */
  nameRequired: string;
  phoneRequired: string;
  phoneInvalid: string;
  addressRequired: string;
  failed: string;

  /** Підтвердження. */
  doneTitle: string;
  doneText: string;
  doneClose: string;
}

export const MEASUREMENT_COPY: Record<Language, MeasurementCopy> = {
  uk: {
    title: 'Заявка на замір',
    step: (current, total) => `Крок ${current} / ${total}`,
    close: 'Закрити',

    contactTitle: 'Як до вас звертатися?',
    contactHint: 'Менеджер зателефонує, щоб узгодити зручний час.',
    nameLabel: 'Ім’я',
    namePlaceholder: 'Артем Шевченко',
    phoneLabel: 'Телефон',
    phonePlaceholder: '+380 __ ___ __ __',

    addressTitle: 'Куди приїхати на замір?',
    addressHint: 'Вулиця, будинок і квартира — щоб замірник знайшов вас з першого разу.',
    addressLabel: 'Адреса',
    addressPlaceholder: 'вул. Головна, 100, кв. 5',

    productsTitle: 'Що вас цікавить?',
    // Прямо кажемо, що крок необовʼязковий: інакше людина шукає товар,
    // якого ще не обрала, і кидає заявку на останньому кроці.
    productsHint: 'Цей крок можна пропустити — менеджер додасть товари разом із вами.',
    productsSearch: 'Знайти товар',
    productsEmpty: 'Нічого не знайдено',
    productsChosen: 'Обрано',
    productsRemove: 'Прибрати',

    back: 'Назад',
    next: 'Продовжити',
    submit: 'Пропустити',
    sending: 'Надсилаємо…',

    nameRequired: 'Вкажіть, як до вас звертатися',
    phoneRequired: 'Без номера ми не зможемо зателефонувати',
    phoneInvalid: 'Схоже, у номері бракує цифр',
    addressRequired: 'Вкажіть адресу, куди приїхати',
    failed: 'Не вдалося надіслати заявку. Спробуйте ще раз',

    doneTitle: 'Заявку прийнято',
    doneText: 'Ми зателефонуємо найближчим часом, щоб узгодити час замірів.',
    doneClose: 'Готово',
  },

  en: {
    title: 'Measurement request',
    step: (current, total) => `Step ${current} / ${total}`,
    close: 'Close',

    contactTitle: 'What should we call you?',
    contactHint: 'The surveyor will call to agree on a convenient time.',
    nameLabel: 'Name',
    namePlaceholder: 'Artem Schevchenko',
    phoneLabel: 'Phone',
    phonePlaceholder: '+380 __ ___ __ __',

    addressTitle: 'Where should we come?',
    addressHint: 'Street, building and flat — so the surveyor finds you first time.',
    addressLabel: 'Address',
    addressPlaceholder: '100 Holovna St, apt. 5',

    productsTitle: 'What are you interested in?',
    productsHint: 'You can skip this step — the manager will add products with you.',
    productsSearch: 'Find a product',
    productsEmpty: 'Nothing found',
    productsChosen: 'Chosen',
    productsRemove: 'Remove',

    back: 'Back',
    next: 'Continue',
    submit: 'Send request',
    sending: 'Sending…',

    nameRequired: 'Tell us what to call you',
    phoneRequired: 'Without a number we cannot call you back',
    phoneInvalid: 'That number looks too short',
    addressRequired: 'Tell us where to come',
    failed: 'Could not send the request. Please try again',

    doneTitle: 'Request received',
    doneText: 'We will call you shortly to agree on a time for the measurement.',
    doneClose: 'Done',
  },
};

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
  /** «Крок 1 / 4» — число підставляється. */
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

  /** Крок 4 — чи людина вже знає розміри. */
  sizesTitle: string;
  sizesHint: string;
  widthLabel: string;
  widthPlaceholder: string;
  heightLabel: string;
  heightPlaceholder: string;
  /** Вільний опис отвору. Валідації немає навмисно: це людський
      текст, а не поле форми. */
  extraLabel: string;
  extraPlaceholder: string;

  back: string;
  next: string;
  /** Підпис останньої кнопки, поки поля розмірів порожні. */
  skip: string;
  /** Той самий підпис, щойно в розмірах щось написали. */
  submit: string;
  sending: string;

  /** Помилки заповнення. */
  nameRequired: string;
  phoneRequired: string;
  phoneInvalid: string;
  addressRequired: string;
  sizeIncomplete: string;
  sizeRange: string;
  failed: string;

  /** Підтвердження. */
  doneTitle: string;
  doneText: string;
  /** Те саме, але коли заявка пішла в монтаж, а не в замір. */
  doneTextInstallation: string;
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
    namePlaceholder: 'Тарас Шевченко',
    phoneLabel: 'Телефон',
    phonePlaceholder: '+380 __ ___ __ __',

    addressTitle: 'Куди приїхати на замір?',
    addressHint: 'Місто/село, вулиця, будинок - квартиру уточнюйте менеджеру/майстру.',
    addressLabel: 'Адреса',
    addressPlaceholder: 'місто Чернівці, вулиця Головна, 100',

    productsTitle: 'Що вас цікавить?',
    // Прямо кажемо, що крок необовʼязковий: інакше людина шукає товар,
    // якого ще не обрала, і кидає заявку на останньому кроці.
    productsHint: 'Цей крок можна пропустити — менеджер додасть товари разом із вами.',
    productsSearch: 'Знайти товар',
    productsEmpty: 'Нічого не знайдено',
    productsChosen: 'Обрано',
    productsRemove: 'Прибрати',

    sizesTitle: 'Знаєте розміри?',
    sizesHint: 'Вкажіть розміри, менеджер зв’яжеться з вами і вам створиться заявка на монтаж!',
    widthLabel: 'Ширина, мм',
    widthPlaceholder: '1200',
    heightLabel: 'Висота, мм',
    heightPlaceholder: '1400',
    extraLabel: 'Інші характеристики',
    extraPlaceholder: 'Друге вікно менше, потрібен демонтаж старого…',

    back: 'Назад',
    next: 'Продовжити',
    skip: 'Пропустити',
    submit: 'Надіслати заявку',
    sending: 'Надсилаємо…',

    nameRequired: 'Вкажіть, як до вас звертатися',
    phoneRequired: 'Без номера ми не зможемо зателефонувати',
    phoneInvalid: 'Схоже, у номері бракує цифр',
    addressRequired: 'Вкажіть адресу, куди приїхати',
    sizeIncomplete: 'Вкажіть і ширину, і висоту — або пропустіть крок',
    sizeRange: 'Розміри вказують у міліметрах: від 300 до 10000',
    failed: 'Не вдалося надіслати заявку. Спробуйте ще раз',

    doneTitle: 'Заявку прийнято',
    doneText: 'Ми зателефонуємо найближчим часом, щоб узгодити час замірів.',
    doneTextInstallation: 'Ми зателефонуємо найближчим часом, щоб узгодити час монтажу.',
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

    sizesTitle: 'Do you know the sizes?',
    sizesHint: 'Give us the sizes and the manager will call you — we will book an installation instead of a survey!',
    widthLabel: 'Width, mm',
    widthPlaceholder: '1200',
    heightLabel: 'Height, mm',
    heightPlaceholder: '1400',
    extraLabel: 'Other details',
    extraPlaceholder: 'The second window is smaller, the old one needs removing…',

    back: 'Back',
    next: 'Continue',
    skip: 'Skip',
    submit: 'Send request',
    sending: 'Sending…',

    nameRequired: 'Tell us what to call you',
    phoneRequired: 'Without a number we cannot call you back',
    phoneInvalid: 'That number looks too short',
    addressRequired: 'Tell us where to come',
    sizeIncomplete: 'Give both width and height — or skip this step',
    sizeRange: 'Sizes are in millimetres: from 300 to 10000',
    failed: 'Could not send the request. Please try again',

    doneTitle: 'Request received',
    doneText: 'We will call you shortly to agree on a time for the measurement.',
    doneTextInstallation: 'We will call you shortly to agree on a time for the installation.',
    doneClose: 'Done',
  },
};

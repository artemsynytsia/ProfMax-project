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
  /** Підпис хрестика, що стирає вміст поля. */
  clearField: string;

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
  /** Вибір адреси на карті — за запитом, не завжди на екрані. */
  addressMapPick: string;
  addressMapHide: string;
  addressMapFailed: string;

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
  failed: string;

  /** Підтвердження. */
  doneTitle: string;
  doneText: string;
  /** Те саме, але коли заявка пішла в монтаж, а не в замір. */

  doneClose: string;
}

export const MEASUREMENT_COPY: Record<Language, MeasurementCopy> = {
  uk: {
    title: 'Заявка на замір',
    step: (current, total) => `Крок ${current} / ${total}`,
    close: 'Закрити',
    clearField: 'Очистити поле',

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
    addressMapPick: 'Вибрати на карті',
    addressMapHide: 'Сховати карту',
    addressMapFailed: 'Карта недоступна — впишіть адресу вручну',

    productsTitle: 'Що вас цікавить?',
    // Прямо кажемо, що крок необовʼязковий: інакше людина шукає товар,
    // якого ще не обрала, і кидає заявку на останньому кроці.
    productsHint: 'Цей крок можна пропустити — менеджер додасть товари разом із вами.',
    productsSearch: 'Знайти товар',
    productsEmpty: 'Нічого не знайдено',
    productsChosen: 'Обрано',
    productsRemove: 'Прибрати',

    sizesTitle: 'Вкажіть розміри',
    sizesHint: 'Ви можете пропустити цей крок.',
    extraLabel: 'Розміри та характеристики',
    extraPlaceholder: '1200 × 1400 мм, друге вікно менше, потрібен демонтаж старого…',

    back: 'Назад',
    next: 'Продовжити',
    skip: 'Пропустити',
    submit: 'Надіслати заявку',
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
    clearField: 'Clear field',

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
    addressMapPick: 'Pick on the map',
    addressMapHide: 'Hide the map',
    addressMapFailed: 'The map is unavailable — type the address instead',

    productsTitle: 'What are you interested in?',
    productsHint: 'You can skip this step — the manager will add products with you.',
    productsSearch: 'Find a product',
    productsEmpty: 'Nothing found',
    productsChosen: 'Chosen',
    productsRemove: 'Remove',

    sizesTitle: 'Enter the sizes',
    sizesHint: 'You can skip this step.',
    extraLabel: 'Sizes and details',
    extraPlaceholder: '1200 × 1400 mm, the second window is smaller, the old one needs removing…',

    back: 'Back',
    next: 'Continue',
    skip: 'Skip',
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

import type { Language } from "../../../context/LanguageContext";
import type { GreetingSet } from "../../../lib/greeting";

// ============================================================
//  Worker.copy.ts — надписи сторінки майстра
//
//  Свій словник, а не спільний із менеджером. Слова тут інші не з
//  примхи: менеджер «призначає» й «підтверджує», майстер «виїжджає» й
//  «знімає заміри». Один файл на дві ролі змусив би вигадувати
//  нейтральні формулювання, які не пасують жодній.
// ============================================================

export interface WorkerCopy {
  greetings: GreetingSet;
  greetingQuestion: string;

  /** Заявки, призначені майстрові. */
  requestsShowAll: string;
  requestsAllTitle: string;
  requestsClose: string;
  requestsLoading: string;
  requestsFailed: string;
  requestsPickOne: string;
  requestsNoDate: string;
  requestsNoName: string;

  /** Три секції головної замість плаского списку — заміри, монтажі,
      виконане. */
  sectionMeasure: string;
  sectionInstall: string;
  sectionHistory: string;
  showAllMeasure: string;
  showAllInstall: string;
  showAllHistory: string;
  emptyMeasure: string;
  emptyInstall: string;
  emptyHistory: string;
  badgeNew: string;

  /** Тип виїзду. Сплутати замір із монтажем дорого: на перший їдуть
      із рулеткою, на другий — із готовим виробом. */
  kindMeasure: string;
  kindInstall: string;

  /** Дії майстра — те, чим він рухає замовлення далі. */
  onWayMeasure: string;
  doneMeasure: string;
  onWayInstall: string;
  doneInstall: string;
  actionFailed: string;

  /** Сума після заміру. */
  quoteOpen: string;
  quoteTitle: string;
  quoteHint: string;
  quoteGoods: string;
  quoteService: string;
  quoteSave: string;

  /** Розміри, зняті на місці. Поле одне й вільне — те саме, що бачить
      менеджер: у кожного виробу свої характеристики, і розписувати їх
      окремими полями означало б нову форму на кожен товар у прайсі. */
  sizesTitle: string;
  sizesEmpty: string;
  sizesOpen: string;
  sizesChange: string;
  sizesLabel: string;
  sizesPlaceholder: string;
  sizesHint: string;
  sizesSave: string;

  /** Етапи заявки — той самий шлях, що бачать менеджер і клієнт. */
  /** Карта у картці виїзду. */
  mapUnavailable: string;
  mapNoPoint: string;

  stagesLabel: string;
  stageScheduled: string;
  stageAssigned: string;
  stageOnWay: string;
  stageVisitDone: string;
  stageQuote: string;
  stageDone: string;

  /** Шапка. */
  toPanel: string;
  notifications: string;
  notificationsEmpty: string;
  notificationsClear: string;
  notificationsClose: string;
  chat: string;
  chats: string;
  account: string;
  profile: string;
  navigation: string;
  hasUnread: string;
}

export const WORKER_COPY: Record<Language, WorkerCopy> = {
  uk: {
    greetings: {
      morning: "Доброго ранку,",
      day: "Доброго дня,",
      evening: "Доброго вечора,",
      night: "Доброї ночі,",
    },
    greetingQuestion: "куди їдемо сьогодні?",

    requestsShowAll: "Показати всі виїзди",
    requestsAllTitle: "Усі виїзди",
    requestsClose: "Закрити",
    requestsLoading: "Завантажуємо заявки…",
    requestsFailed: "Не вдалося завантажити заявки",
    requestsPickOne: "Оберіть виїзд, щоб відкрити його",
    requestsNoDate: "час узгоджується",
    requestsNoName: "Гість",

    sectionMeasure: "Заміри",
    sectionInstall: "Монтажі",
    sectionHistory: "Історія",
    showAllMeasure: "Показати всі заміри",
    showAllInstall: "Показати всі монтажі",
    showAllHistory: "Показати всю історію",
    emptyMeasure: "Замірів поки немає",
    emptyInstall: "Монтажів поки немає",
    emptyHistory: "Виконані виїзди зберігаються тут",
    badgeNew: "Нова",

    kindMeasure: "Замір",
    kindInstall: "Монтаж",

    onWayMeasure: "Я в дорозі",
    doneMeasure: "Заміри зняті",
    onWayInstall: "Я в дорозі",
    doneInstall: "Монтаж завершено",
    actionFailed: "Не вдалося зберегти. Спробуйте ще раз",

    quoteOpen: "Вказати суму",
    quoteTitle: "Сума після заміру",
    quoteHint: "Товар клієнт оплачує наперед, монтаж — після роботи. Менеджер бачить ці суми одразу.",
    quoteGoods: "За товар, ₴",
    quoteService: "За монтаж, ₴",
    quoteSave: "Зберегти",

    sizesTitle: "Розміри з місця",
    sizesEmpty: "Розмірів ще немає",
    sizesOpen: "Вказати розміри",
    sizesChange: "Змінити розміри",
    sizesLabel: "Розміри та характеристики",
    sizesPlaceholder: "Напр.: 1180 × 1420, вал 45, короб 165, відкривання праве",
    sizesHint: "Пишіть так, як зручно: у кожного виробу свої характеристики. Менеджер бачить це поле одразу.",
    sizesSave: "Зберегти",

    mapUnavailable: "Карта недоступна",
    mapNoPoint: "Адресу ще не розпізнано на карті",

    stagesLabel: "Етапи виїзду",
    stageScheduled: "Час",
    stageAssigned: "Призначено",
    stageOnWay: "В дорозі",
    stageVisitDone: "На місці",
    stageQuote: "Сума",
    stageDone: "Виконано",

    toPanel: "До виїздів",
    notifications: "Сповіщення",
    notificationsEmpty: "Поки тихо. Тут з'являться нові виїзди",
    notificationsClear: "Очистити",
    notificationsClose: "Закрити сповіщення",
    chat: "Чат",
    chats: "Чати",
    account: "Кабінет",
    profile: "Профіль",
    navigation: "Навігація",
    hasUnread: "Є нові повідомлення",
  },

  en: {
    greetings: {
      morning: "Good morning,",
      day: "Good afternoon,",
      evening: "Good evening,",
      night: "Good night,",
    },
    greetingQuestion: "where are we heading today?",

    requestsShowAll: "Show all visits",
    requestsAllTitle: "All visits",
    requestsClose: "Close",
    requestsLoading: "Loading requests…",
    requestsFailed: "Could not load the requests",
    requestsPickOne: "Pick a visit to open it",
    requestsNoDate: "to be agreed",
    requestsNoName: "Guest",

    sectionMeasure: "Surveys",
    sectionInstall: "Installations",
    sectionHistory: "History",
    showAllMeasure: "Show all surveys",
    showAllInstall: "Show all installations",
    showAllHistory: "Show full history",
    emptyMeasure: "No surveys yet",
    emptyInstall: "No installations yet",
    emptyHistory: "Completed visits are kept here",
    badgeNew: "New",

    kindMeasure: "Survey",
    kindInstall: "Installation",

    onWayMeasure: "On my way",
    doneMeasure: "Measurements taken",
    onWayInstall: "On my way",
    doneInstall: "Installation finished",
    actionFailed: "Could not save. Please try again",

    quoteOpen: "Set the price",
    quoteTitle: "Price after the survey",
    quoteHint: "Goods are paid upfront, installation after the work. The manager sees these numbers right away.",
    quoteGoods: "Goods, ₴",
    quoteService: "Installation, ₴",
    quoteSave: "Save",

    sizesTitle: "Sizes from the site",
    sizesEmpty: "No sizes yet",
    sizesOpen: "Add sizes",
    sizesChange: "Change sizes",
    sizesLabel: "Sizes and specifics",
    sizesPlaceholder: "e.g. 1180 × 1420, shaft 45, box 165, right-hand opening",
    sizesHint: "Write it the way it suits you — every product has its own specifics. The manager sees this field right away.",
    sizesSave: "Save",

    mapUnavailable: "Map unavailable",
    mapNoPoint: "Address not located on the map yet",

    stagesLabel: "Visit stages",
    stageScheduled: "Time",
    stageAssigned: "Assigned",
    stageOnWay: "On the way",
    stageVisitDone: "On site",
    stageQuote: "Quote",
    stageDone: "Done",

    toPanel: "Back to visits",
    notifications: "Notifications",
    notificationsEmpty: "All quiet. New visits will show up here",
    notificationsClear: "Clear",
    notificationsClose: "Close notifications",
    chat: "Chat",
    chats: "Chats",
    account: "Account",
    profile: "Profile",
    navigation: "Navigation",
    hasUnread: "New messages",
  },
};

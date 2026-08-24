import type { Language } from "../../../context/LanguageContext";
import type { GreetingSet } from "../../../lib/greeting";

// ============================================================
//  Manager.copy.ts — надписи панелі менеджера
//
//  Той самий підхід, що й у Home.copy.ts і Catalog.copy.ts: статичний
//  текст тримаємо словниками, а через переклад ганяємо лише те, що
//  приходить з бази.
// ============================================================

export interface ManagerCopy {
  greetings: GreetingSet;
  /** Іде після імені: «Доброго вечора, Авеліно, приймемо замовлення?» */
  greetingQuestion: string;

  ordersEmpty: string;
  /** Заголовок картки з останніми заявками на замір. */
  requestsTitle: string;
  /** Кнопка, що відкриває повний перелік заявок. */
  requestsShowAll: string;
  /** Заголовок вікна з усіма заявками. */
  requestsAllTitle: string;

  /** Другий список — заявки на монтаж. Решта надписів спільна із
      замірами: обидва списки малює той самий RequestSection. */
  installationsShowAll: string;
  installationsAllTitle: string;
  installationsEmpty: string;

  requestsClose: string;
  requestsLoading: string;
  requestsFailed: string;
  /** Час візиту ще не узгоджено. */
  requestsNoDate: string;
  /** Клієнт не назвався. */
  requestsNoName: string;
  /** Дії над заявкою. */
  actionConfirm: string;
  /** Доти «Пізніше» — кнопка без обробника. Тепер веде в чат клієнта. */
  actionWrite: string;
  /** Менеджер докладає товар у замовлення клієнта. */
  addProduct: string;
  addProductSearch: string;
  addProductEmpty: string;

  /** Етапи заявки. Це саме ЕТАПИ, а не журнал подій: кожен —
      питання до полів самої заявки, тож часу «коли» в них немає. */
  stagesLabel: string;
  stageCreated: string;
  stageConfirmed: string;
  stageWorker: string;
  stageScheduled: string;
  stageDone: string;

  /** Призначення часу візиту. */
  timeSet: string;
  timeChange: string;
  timeTitle: string;
  timeHint: string;
  timeSave: string;
  actionConfirmed: string;
  actionAssign: string;
  actionAssigned: string;
  actionChangeWorker: string;
  workerBusy: string;
  workerFree: string;
  workersEmpty: string;
  paymentTitle: string;
  paymentCash: string;
  paymentOnline: string;
  /** Онлайн-оплата ще не під’єднана. */
  paymentSoon: string;
  actionFailed: string;
  workersHint: string;
  mapUnavailable: string;
  mapNoPoint: string;
  requestsPickOne: string;
  paymentChoose: string;
  statsTitle: string;

  /** Підписи трьох показників — і в списку, і під діаграмою. */
  metrics: [string, string, string];
  /** Читається з екрана замість «крапка 2»: «Показник 2 з 3». */
  metricPagerLabel: string;
  noData: string;

  /** Частки діаграми. Ярлики категорій товару приходять із бази — ці
      називає інтерфейс, бо мову знає тільки він. */
  statsRegistered: string;
  statsGuests: string;
  statsMeasurements: string;
  statsInstallations: string;

  uploadPrices: string;
  notifications: string;
  /** Поповер сповіщень у шапці. */
  notificationsEmpty: string;
  notificationsClear: string;
  notificationsClose: string;
  search: string;
  chat: string;
  account: string;
  hasUnread: string;
  comingSoon: string;
  /** Короткі підписи для нижньої навігації на телефоні */
  navigation: string;
  chats: string;
  profile: string;

  /** Модалка імпорту прайсів */
  importSupplier: string;
  importLoading: string;
  importLoadFailed: string;
  importNever: string;
  importNoAdapter: string;
  importDropHere: string;
  importFormats: string;
  importWrongType: string;
  importTooBig: string;
  importStart: string;
  importClose: string;
  importNotWired: string;
  importModeReplace: string;
  importModeAdd: string;
  importModeReplaceHint: string;
  importModeAddHint: string;
  importRunning: string;
  importDone: string;
  importCreated: string;
  importUpdated: string;
  importHidden: string;
  importFailed: string;
  importSkipped: string;
  importPhotos: string;
  importDelete: string;
  importDeleteConfirm: string;
  importDeleteYes: string;
  importDeleted: string;
  importDeletedProducts: string;
  importKept: string;
  toPanel: string;
}

export const MANAGER_COPY = {
  uk: {
    greetings: {
      morning: "Доброго ранку,",
      day: "Доброго дня,",
      evening: "Доброго вечора,",
      night: "Доброї ночі,",
    },
    greetingQuestion: "приймемо замовлення?",

    ordersEmpty: "Тут будуть з'являтися замовлення ваших клієнтів",
    requestsTitle: "Останні заявки на замір",
    requestsShowAll: "Показати всі заміри",
    requestsAllTitle: "Усі заміри",

    installationsShowAll: "Показати всі монтажі",
    installationsAllTitle: "Усі монтажі",
    installationsEmpty: "Тут будуть заявки клієнтів, які вже знають розміри",

    requestsClose: "Закрити",
    requestsLoading: "Завантажуємо заявки…",
    requestsFailed: "Не вдалося завантажити заявки",
    requestsNoDate: "час узгоджується",
    requestsNoName: "Гість",
    actionConfirm: "Підтвердити",
    actionWrite: "Написати",
    addProduct: "Додати товар",
    addProductSearch: "Знайти товар",
    addProductEmpty: "Нічого не знайдено",

    stagesLabel: "Етапи заявки",
    stageCreated: "Заявка",
    stageConfirmed: "Підтверджено",
    stageWorker: "Майстер",
    stageScheduled: "Час",
    stageDone: "Виконано",

    timeSet: "призначити",
    timeChange: "змінити",
    timeTitle: "Час візиту",
    timeHint: "Час узгоджують у дзвінку або чаті — тут його лише записують. Клієнт одразу побачить його в себе.",
    timeSave: "Зберегти",
    actionConfirmed: "Замовлення підтверджено",
    actionAssign: "Призначити робітника",
    actionAssigned: "Ви призначили цього робітника",
    actionChangeWorker: "Поміняти робітника",
    workerBusy: "зайнятий",
    workerFree: "незайнятий",
    workersEmpty: "Робітників ще немає — додайте їх у розділі «Робітники»",
    paymentTitle: "Спосіб оплати",
    paymentCash: "Готівка",
    paymentOnline: "Оплата онлайн",
    paymentSoon: "Ще недоступно",
    actionFailed: "Не вдалося зберегти. Спробуйте ще раз",
    workersHint: "Робітників можна додати в розділі «Робітники»",
    mapUnavailable: "Карта недоступна",
    mapNoPoint: "Адресу ще не розпізнано на карті",
    paymentChoose: "Обрати",
    requestsPickOne: "Оберіть заявку, щоб відкрити її на головній",
    statsTitle: "Тут статистика вашої компанії",

    metrics: ["Продані товари", "Клієнти", "Монтажі та заміри"],
    metricPagerLabel: "Показник",
    noData: "Даних поки немає",

    statsRegistered: "Зареєстровані",
    statsGuests: "Гості",
    statsMeasurements: "Заміри",
    statsInstallations: "Монтажі",

    uploadPrices: "Завантажити прайси",
    notifications: "Сповіщення",
    notificationsEmpty: "Поки тихо. Тут з'являться нові заявки й зміни в них",
    notificationsClear: "Очистити",
    notificationsClose: "Закрити сповіщення",
    search: "Пошук",
    chat: "Чат / Підтримка",
    account: "Кабінет",
    hasUnread: "Є нові повідомлення",
    comingSoon: "скоро",
    navigation: "Навігація",
    chats: "Чати",
    profile: "Профіль",

    importSupplier: "Постачальник",
    importLoading: "Завантажуємо…",
    importLoadFailed: "Не вдалося отримати список постачальників",
    importNever: "ще не завантажували",
    importNoAdapter: "формат ще не підтримується",
    importDropHere: "Перетягніть файл або натисніть, щоб обрати",
    importFormats: "Excel: .xls або .xlsx, до 25 МБ",
    importWrongType: "Потрібен файл Excel — .xls або .xlsx",
    importTooBig: "Файл завеликий: максимум 25 МБ",
    importStart: "Імпортувати",
    importClose: "Закрити",
    importNotWired: "",
    importModeReplace: "Замінити",
    importModeAdd: "Додати",
    importModeReplaceHint: "Позиції, яких немає в новому файлі, приберуться з продажу",
    importModeAddHint: "Нічого не приховується — лише додаються й оновлюються позиції",
    importRunning: "Завантажуємо…",
    importDone: "Завантажено",
    importCreated: "нових",
    importUpdated: "оновлено",
    importHidden: "прибрано з продажу",
    importFailed: "з помилкою",
    importSkipped: "пропущено",
    importPhotos: "фото",
    importDelete: "Видалити все від цього постачальника",
    importDeleteConfirm: "Видалити всі позиції?",
    importDeleteYes: "Так, видалити",
    importDeleted: "Видалено",
    importDeletedProducts: "товарів прибрано",
    importKept: "залишено (є в замовленнях)",
    toPanel: "До панелі",
  },
  en: {
    greetings: {
      morning: "Good morning,",
      day: "Good afternoon,",
      evening: "Good evening,",
      night: "Good night,",
    },
    greetingQuestion: "shall we take some orders?",

    ordersEmpty: "Your customers' orders will appear here",
    requestsTitle: "Latest measurement requests",
    requestsShowAll: "Show all measurements",
    requestsAllTitle: "All measurements",

    installationsShowAll: "Show all installations",
    installationsAllTitle: "All installations",
    installationsEmpty: "Requests from customers who already know their sizes will appear here",

    requestsClose: "Close",
    requestsLoading: "Loading requests…",
    requestsFailed: "Could not load the requests",
    requestsNoDate: "time to be agreed",
    requestsNoName: "Guest",
    actionConfirm: "Confirm",
    actionWrite: "Write",
    addProduct: "Add a product",
    addProductSearch: "Find a product",
    addProductEmpty: "Nothing found",

    stagesLabel: "Request stages",
    stageCreated: "Request",
    stageConfirmed: "Confirmed",
    stageWorker: "Specialist",
    stageScheduled: "Time",
    stageDone: "Done",

    timeSet: "set",
    timeChange: "change",
    timeTitle: "Visit time",
    timeHint: "The time is agreed on a call or in chat — here you only record it. The customer sees it right away.",
    timeSave: "Save",
    actionConfirmed: "Order confirmed",
    actionAssign: "Assign a worker",
    actionAssigned: "You assigned this worker",
    actionChangeWorker: "Change worker",
    workerBusy: "busy",
    workerFree: "available",
    workersEmpty: "No workers yet — add them in the Workers section",
    paymentTitle: "Payment method",
    paymentCash: "Cash",
    paymentOnline: "Online payment",
    paymentSoon: "Not available yet",
    actionFailed: "Could not save. Please try again",
    workersHint: "You can add workers in the Workers section",
    mapUnavailable: "Map unavailable",
    mapNoPoint: "Address not located on the map yet",
    paymentChoose: "Choose",
    requestsPickOne: "Pick a request to open it on the main page",
    statsTitle: "Your company's statistics will be here",

    metrics: ["Products sold", "Customers", "Installations and surveys"],
    metricPagerLabel: "Metric",
    noData: "No data yet",

    statsRegistered: "Registered",
    statsGuests: "Guests",
    statsMeasurements: "Surveys",
    statsInstallations: "Installations",

    uploadPrices: "Upload price lists",
    notifications: "Notifications",
    notificationsEmpty: "All quiet. New requests and their changes will show up here",
    notificationsClear: "Clear",
    notificationsClose: "Close notifications",
    search: "Search",
    chat: "Chat / Support",
    account: "Account",
    hasUnread: "New messages",
    comingSoon: "coming soon",
    navigation: "Navigation",
    chats: "Chats",
    profile: "Profile",

    importSupplier: "Supplier",
    importLoading: "Loading…",
    importLoadFailed: "Could not load the supplier list",
    importNever: "never imported",
    importNoAdapter: "format not supported yet",
    importDropHere: "Drop a file here, or click to choose one",
    importFormats: "Excel: .xls or .xlsx, up to 25 MB",
    importWrongType: "An Excel file is required — .xls or .xlsx",
    importTooBig: "File too large: 25 MB maximum",
    importStart: "Import",
    importClose: "Close",
    importNotWired: "",
    importModeReplace: "Replace",
    importModeAdd: "Add",
    importModeReplaceHint: "Positions missing from the new file are withdrawn from sale",
    importModeAddHint: "Nothing is hidden — positions are only added and updated",
    importRunning: "Uploading…",
    importDone: "Imported",
    importCreated: "new",
    importUpdated: "updated",
    importHidden: "withdrawn",
    importFailed: "failed",
    importSkipped: "skipped",
    importPhotos: "photos",
    importDelete: "Delete everything from this supplier",
    importDeleteConfirm: "Delete all positions?",
    importDeleteYes: "Yes, delete",
    importDeleted: "Deleted",
    importDeletedProducts: "products removed",
    importKept: "kept (used in orders)",
    toPanel: "Back to panel",
  },
} as const satisfies Record<Language, ManagerCopy>;

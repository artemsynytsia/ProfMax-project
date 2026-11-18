import type { Language } from "../../../context/LanguageContext";
import type { GreetingSet } from "../../../lib/greeting";
import type { CustomersCopy } from "./CustomersModal";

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

  /** Вікно вибору заявки: відкривається з каталогу по кліку на товар.
      Менеджер нічого не купує собі — він кладе позицію в чуже
      замовлення, тож спершу має відповісти, у чиє саме. */
  pickOrderTitle: string;
  pickOrderHint: string;
  pickOrderSearch: string;
  pickOrderEmpty: string;
  pickOrderLoading: string;
  pickOrderFailed: string;
  pickOrderAdded: string;
  pickOrderNoAddress: string;
  pickOrderMeasurement: string;
  pickOrderInstallation: string;

  /** Товари, які вже лежать у замовленні — прямо в картці заявки. */
  itemsTitle: string;
  itemsEmpty: string;
  itemsTotal: string;

  /** Прорахунок після заміру — те, що назвала жива людина. */
  quoteTitle: string;
  quoteGoods: string;
  quoteService: string;
  quoteEmpty: string;
  quoteOpen: string;
  quoteHint: string;
  quoteSave: string;

  /** Розміри, зняті на місці. Поле ОДНЕ й вільне: набір характеристик
      у ролети, сітки й дверей різний, і розписувати його полями
      означало б новий рядок форми на кожен товар у прайсі. */
  sizesTitle: string;
  sizesEmpty: string;
  sizesOpen: string;
  sizesChange: string;
  sizesLabel: string;
  sizesPlaceholder: string;
  sizesHint: string;
  sizesSave: string;

  /** Підпис закритого замовлення в шапці картки. */
  closedDelivered: string;
  closedCancelled: string;

  /**
   * Позначка щойно поданої заявки — тієї, якої менеджер ще не торкався.
   * Та сама, що в майстра: у списку з десяти рядків без неї не видно,
   * котрий рядок чекає на першу дію.
   */
  badgeNew: string;

  /** Виробництво: кроки, якими менеджер доводить замовлення до кінця. */
  toProduction: string;
  productionDone: string;
  markDelivered: string;

  /** Етапи заявки. Це саме ЕТАПИ, а не журнал подій: кожен —
      питання до полів самої заявки, тож часу «коли» в них немає. */
  stagesLabel: string;
  stageCreated: string;
  stageConfirmed: string;
  stageWorker: string;
  stageScheduled: string;
  stageDone: string;
  stageQuote: string;

  /** Призначення часу візиту. */
  timeSet: string;
  timeChange: string;
  /** Підпис над самим полем: порожній datetime-local на телефоні —
      просто сіра смуга, і без підпису попап нічого про неї не каже. */
  timeLabel: string;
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

  /** Підписи показників — і в списку, і під діаграмою. */
  metrics: [string, string, string, string];
  /** Читається з екрана замість «крапка 2»: «Показник 2 з 3». */
  metricPagerLabel: string;
  noData: string;

  /** Частки діаграми. Ярлики категорій товару приходять із бази — ці
      називає інтерфейс, бо мову знає тільки він. */
  statsRegistered: string;
  statsGuests: string;
  statsMeasurements: string;
  statsInstallations: string;

  /** Присутність: три частки, що в сумі дають онлайн. Рахується не в
      базі, а в пам'яті сервера — див. sockets/presence.js. */
  statsInChat: string;
  statsInRequest: string;
  statsBrowsing: string;
  /** Підпис під діаграмою присутності: скільки людей вона описує. */
  statsOnlineNow: (count: number) => string;

  /** Перелік клієнтів із діями — відкривається з картки «Клієнти».
      Цифра й люди за нею мають бути в одному місці. */
  customersOpen: string;
  customers: CustomersCopy;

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
  importPdfHint: string;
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
  /** Смуга над кнопкою завантаження, коли новий прайс затре ручні правки. */
  importEditsWarning: string;
  importEditsConfirm: string;
  /** Хвіст до числа: «19 з власною ціною». */
  importEditedCount: string;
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

    pickOrderTitle: "У чиє замовлення додати?",
    pickOrderHint: "Оберіть заявку — товар ляже саме в неї.",
    pickOrderSearch: "Клієнт, телефон або адреса",
    pickOrderEmpty: "Заявок не знайдено",
    pickOrderLoading: "Завантажуємо заявки…",
    pickOrderFailed: "Не вдалося додати товар",
    pickOrderAdded: "Товар додано в замовлення",
    pickOrderNoAddress: "адреса не вказана",
    pickOrderMeasurement: "Замір",
    pickOrderInstallation: "Монтаж",

    itemsTitle: "Товари в замовленні",
    itemsEmpty: "Товарів ще немає",
    itemsTotal: "Разом",

    quoteTitle: "Прорахунок після заміру",
    quoteGoods: "Вироби",
    quoteService: "Монтаж",
    quoteEmpty: "Суму ще не названо",
    quoteOpen: "Вказати суму",
    quoteHint: "Порожнє поле не міняє того, що вже збережено. Клієнт побачить суму одразу.",
    quoteSave: "Зберегти",

    sizesTitle: "Розміри з місця",
    sizesEmpty: "Розмірів ще немає",
    sizesOpen: "Вказати розміри",
    sizesChange: "Змінити розміри",
    sizesLabel: "Розміри та характеристики",
    sizesPlaceholder: "Напр.: 1180 × 1420, вал 45, короб 165, відкривання праве",
    sizesHint: "Пишіть так, як зручно: у кожного виробу свої характеристики. Це поле бачать і майстер, і менеджер.",
    sizesSave: "Зберегти",
    closedDelivered: "Виконано",
    badgeNew: "Нова",
    closedCancelled: "Скасовано",

    toProduction: "У виробництво",
    productionDone: "Виробництво завершено",
    markDelivered: "Замовлення видано",

    stagesLabel: "Етапи заявки",
    stageCreated: "Заявка",
    stageConfirmed: "Підтверджено",
    stageWorker: "Майстер",
    stageScheduled: "Час",
    stageDone: "Виконано",
    stageQuote: "Прорахунок",

    timeSet: "Призначити час",
    timeChange: "Змінити час",
    timeLabel: "Дата й час візиту",
    timeTitle: "Час візиту",
    timeHint: "Час узгоджують у дзвінку або чаті — тут його лише записують. Клієнт одразу побачить його в себе.",
    timeSave: "Зберегти",
    actionConfirmed: "Замовлення підтверджено",
    actionAssign: "Призначити майстра",
    actionAssigned: "Ви призначили цього майстра",
    actionChangeWorker: "Поміняти майстра",
    workerBusy: "зайнятий",
    workerFree: "незайнятий",
    workersEmpty: "Майстрів ще немає — додайте їх у розділі «Майстри»",
    paymentTitle: "Спосіб оплати",
    paymentCash: "Готівка",
    paymentOnline: "Оплата онлайн",
    paymentSoon: "Ще недоступно",
    actionFailed: "Не вдалося зберегти. Спробуйте ще раз",
    workersHint: "Майстрів можна додати в розділі «Майстри»",
    mapUnavailable: "Карта недоступна",
    mapNoPoint: "Адресу ще не розпізнано на карті",
    paymentChoose: "Обрати",
    requestsPickOne: "Оберіть заявку, щоб відкрити її на головній",
    statsTitle: "Статистика компанії",

    metrics: ["Продані товари", "Клієнти", "Монтажі та заміри", "Хто зараз онлайн"],
    metricPagerLabel: "Показник",
    noData: "Даних поки немає",

    statsRegistered: "Зареєстровані",
    statsGuests: "Гості",
    statsMeasurements: "Заміри",
    statsInstallations: "Монтажі",
    customersOpen: "Керувати клієнтами",
    customers: {
      title: "Клієнти",
      search: "Пошук за іменем або номером",
      close: "Закрити",
      empty: "Нікого не знайдено.",
      loading: "Завантажуємо…",
      guest: "Гість",
      registered: "Зареєстрований",
      orders: (count: number) => (count === 1 ? "1 замовлення" : `замовлень: ${count}`),
      block: "Заблокувати",
      unblock: "Розблокувати",
      remove: "Видалити",
      blockedBadge: "Заблоковано",
      removedBadge: "Видалено",
      blockTitle: "Заблокувати клієнта?",
      blockText: (name: string) =>
        `${name} не зможе увійти, лишити заявку чи написати в чат. Розблокувати можна тією ж кнопкою.`,
      blockReason: "Причина",
      blockReasonHint: "Напр.: спам у чаті",
      blockConfirm: "Так, заблокувати",
      removeTitle: "Видалити дані клієнта?",
      removeText: (name: string) =>
        `Ім’я, телефон, пошта й листування «${name}» зникнуть назовсім. Замовлення лишаться без імені. Скасувати неможливо.`,
      removeConfirm: "Так, видалити дані",
      cancel: "Скасувати",
      failed: "Не вдалося. Спробуйте ще раз.",
      noName: "Без імені",
    },
    statsInChat: "У чаті",
    statsInRequest: "Оформлюють заявку",
    statsBrowsing: "Дивляться каталог",
    statsOnlineNow: (count) =>
      count === 1 ? "1 людина в застосунку" : `${count} людей у застосунку`,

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
    importPdfHint:
      "Прайс у PDF теж можна завантажити — але спершу перетворіть його на таблицю: збережіть як .xlsx, де кожен товар це окремий рядок з назвою й ціною. Саме так зроблено прайс ABWEHR.",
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
    importEditsWarning: "Нові дані постачальника скасують ручні правки в каталозі",
    importEditsConfirm: "Завантажити все одно",
    importEditedCount: "з власною ціною",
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

    pickOrderTitle: "Which order should it go to?",
    pickOrderHint: "Pick a request — the product goes into it.",
    pickOrderSearch: "Customer, phone or address",
    pickOrderEmpty: "No requests found",
    pickOrderLoading: "Loading requests…",
    pickOrderFailed: "Could not add the product",
    pickOrderAdded: "Product added to the order",
    pickOrderNoAddress: "no address given",
    pickOrderMeasurement: "Measurement",
    pickOrderInstallation: "Installation",

    itemsTitle: "Products in the order",
    itemsEmpty: "No products yet",
    itemsTotal: "Total",

    quoteTitle: "Quote after the survey",
    quoteGoods: "Products",
    quoteService: "Installation",
    quoteEmpty: "No amount named yet",
    quoteOpen: "Set the amount",
    quoteHint: "An empty field keeps what is already saved. The customer sees the amount right away.",
    quoteSave: "Save",

    sizesTitle: "Sizes from the site",
    sizesEmpty: "No sizes yet",
    sizesOpen: "Add sizes",
    sizesChange: "Change sizes",
    sizesLabel: "Sizes and specifics",
    sizesPlaceholder: "e.g. 1180 × 1420, shaft 45, box 165, right-hand opening",
    sizesHint: "Write it the way it suits you — every product has its own specifics. Both the installer and the manager see this field.",
    sizesSave: "Save",
    closedDelivered: "Completed",
    badgeNew: "New",
    closedCancelled: "Cancelled",

    toProduction: "Send to production",
    productionDone: "Production finished",
    markDelivered: "Order handed over",

    stagesLabel: "Request stages",
    stageCreated: "Request",
    stageConfirmed: "Confirmed",
    stageWorker: "Specialist",
    stageScheduled: "Time",
    stageDone: "Done",
    stageQuote: "Quote",

    timeSet: "Set the time",
    timeChange: "Change the time",
    timeLabel: "Visit date and time",
    timeTitle: "Visit time",
    timeHint: "The time is agreed on a call or in chat — here you only record it. The customer sees it right away.",
    timeSave: "Save",
    actionConfirmed: "Order confirmed",
    actionAssign: "Assign a specialist",
    actionAssigned: "You assigned this specialist",
    actionChangeWorker: "Change specialist",
    workerBusy: "busy",
    workerFree: "available",
    workersEmpty: "No specialists yet — add them in the Specialists section",
    paymentTitle: "Payment method",
    paymentCash: "Cash",
    paymentOnline: "Online payment",
    paymentSoon: "Not available yet",
    actionFailed: "Could not save. Please try again",
    workersHint: "You can add specialists in the Specialists section",
    mapUnavailable: "Map unavailable",
    mapNoPoint: "Address not located on the map yet",
    paymentChoose: "Choose",
    requestsPickOne: "Pick a request to open it on the main page",
    statsTitle: "Company statistics",

    metrics: ["Products sold", "Customers", "Installations and surveys", "Who is online now"],
    metricPagerLabel: "Metric",
    noData: "No data yet",

    statsRegistered: "Registered",
    statsGuests: "Guests",
    statsMeasurements: "Surveys",
    statsInstallations: "Installations",
    customersOpen: "Manage customers",
    customers: {
      title: "Customers",
      search: "Search by name or phone",
      close: "Close",
      empty: "Nobody found.",
      loading: "Loading…",
      guest: "Guest",
      registered: "Registered",
      orders: (count: number) => (count === 1 ? "1 order" : `orders: ${count}`),
      block: "Block",
      unblock: "Unblock",
      remove: "Delete",
      blockedBadge: "Blocked",
      removedBadge: "Deleted",
      blockTitle: "Block this customer?",
      blockText: (name: string) =>
        `${name} will not be able to sign in, place a request or write in chat. The same button unblocks them.`,
      blockReason: "Reason",
      blockReasonHint: "e.g. spam in chat",
      blockConfirm: "Yes, block",
      removeTitle: "Delete this customer's data?",
      removeText: (name: string) =>
        `The name, phone, email and chat history of "${name}" will be erased for good. Orders stay without a name. This cannot be undone.`,
      removeConfirm: "Yes, delete the data",
      cancel: "Cancel",
      failed: "That did not work. Please try again.",
      noName: "No name",
    },
    statsInChat: "In chat",
    statsInRequest: "Filling a request",
    statsBrowsing: "Browsing the catalogue",
    statsOnlineNow: (count) => (count === 1 ? "1 person in the app" : `${count} people in the app`),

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
    importPdfHint:
      "A PDF price list can be loaded too, but convert it to a table first: save it as .xlsx with one product per row, name and price in their own columns. That is how the ABWEHR price list was made.",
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
    importEditsWarning: "The supplier's new data will discard manual catalogue edits",
    importEditsConfirm: "Upload anyway",
    importEditedCount: "with a manual price",
    toPanel: "Back to panel",
  },
} as const satisfies Record<Language, ManagerCopy>;

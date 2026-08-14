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
  statsTitle: string;

  /** Підписи трьох показників — і в списку, і під діаграмою. */
  metrics: [string, string, string];
  /** Читається з екрана замість «крапка 2»: «Показник 2 з 3». */
  metricPagerLabel: string;
  noData: string;

  uploadPrices: string;
  notifications: string;
  search: string;
  chat: string;
  account: string;
  hasUnread: string;
  comingSoon: string;
  /** Короткі підписи для нижньої навігації на телефоні */
  navigation: string;
  chats: string;
  profile: string;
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
    statsTitle: "Тут буде статистика вашої компанії",

    metrics: ["Продані товари", "Клієнти", "Монтажі та заміри"],
    metricPagerLabel: "Показник",
    noData: "Даних поки немає",

    uploadPrices: "Завантажити прайси",
    notifications: "Сповіщення",
    search: "Пошук",
    chat: "Чат / Підтримка",
    account: "Кабінет",
    hasUnread: "Є нові повідомлення",
    comingSoon: "скоро",
    navigation: "Навігація",
    chats: "Чати",
    profile: "Профіль",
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
    statsTitle: "Your company's statistics will be here",

    metrics: ["Products sold", "Customers", "Installations and surveys"],
    metricPagerLabel: "Metric",
    noData: "No data yet",

    uploadPrices: "Upload price lists",
    notifications: "Notifications",
    search: "Search",
    chat: "Chat / Support",
    account: "Account",
    hasUnread: "New messages",
    comingSoon: "coming soon",
    navigation: "Navigation",
    chats: "Chats",
    profile: "Profile",
  },
} as const satisfies Record<Language, ManagerCopy>;

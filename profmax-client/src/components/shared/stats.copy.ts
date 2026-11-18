import type { Language } from "../../context/LanguageContext";

// ============================================================
//  stats.copy.ts — підписи діаграми, спільні для двох ролей
//
//  Окремо від Manager.copy.ts і Worker.copy.ts навмисно. Числа під
//  діаграмою однакові в обох, і два набори тих самих слів розійшлися б
//  із першої ж правки: «Заміри» в одного, «Виїзди на замір» у другого,
//  і людина, що працює обома акаунтами, бачила б різні панелі.
// ============================================================

export interface StatsCopy {
  title: string;
  /** Підписи показників — і в переліку, і під діаграмою. */
  metrics: [string, string, string, string];
  noData: string;
  /** «Було в попередньому місяці: 87» — підпис перед числом, як у totalLabel. */
  wasBefore: (value: number) => string;

  /** Частки діаграми. Ярлики категорій товару приходять із бази —
      ці називає інтерфейс, бо мову знає тільки він. */
  registered: string;
  guests: string;
  measurements: string;
  installations: string;

  /** Присутність: три частки, що в сумі дають онлайн. Рахується не в
      базі, а в памʼяті сервера — див. sockets/presence.js. */
  inChat: string;
  inRequest: string;
  browsing: string;
  /** Підпис під діаграмою присутності: скільки людей вона описує. */
  onlineNow: (count: number) => string;


}

export const STATS_COPY: Record<Language, StatsCopy> = {
  uk: {
    title: "Статистика компанії",
    metrics: ["Продані товари", "Клієнти", "Монтажі та заміри", "Хто зараз онлайн"],
    noData: "Даних поки немає",
    wasBefore: (value: number) => `Попереднього місяця: ${value}`,

    registered: "Зареєстровані",
    guests: "Гості",
    measurements: "Заміри",
    installations: "Монтажі",

    inChat: "У чаті",
    inRequest: "Оформлюють заявку",
    browsing: "Дивляться каталог",
    onlineNow: (count) =>
      count === 1 ? "1 людина в застосунку" : `${count} людей у застосунку`,

  },
  en: {
    title: "Company statistics",
    metrics: ["Products sold", "Customers", "Installations and surveys", "Who is online now"],
    noData: "No data yet",
    wasBefore: (value: number) => `Previous month: ${value}`,

    registered: "Registered",
    guests: "Guests",
    measurements: "Surveys",
    installations: "Installations",

    inChat: "In chat",
    inRequest: "Filling a request",
    browsing: "Browsing the catalogue",
    onlineNow: (count) => (count === 1 ? "1 person in the app" : `${count} people in the app`),

  },
};

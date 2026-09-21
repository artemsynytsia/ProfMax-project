import type { Language } from "../../../../context/LanguageContext";
import { pickGreeting } from "../../../../lib/greeting";

// ============================================================
//  Home.copy.ts — надписи головної сторінки
//
//  Статичний текст тримаємо тут, а не гоняємо через Google Translate:
//  він ніколи не змінюється, тому платити за нього щоразу немає сенсу,
//  та й формулювання, написані руками, звучать краще за машинні.
//  Через API перекладається лише змінний контент — назви товарів з БД.
// ============================================================

export const HOME_COPY = {
  uk: {
    greetingMorning: "Доброго ранку,",
    greetingDay: "Доброго дня,",
    greetingEvening: "Доброго вечора,",
    greetingNight: "Доброї ночі,",
    greetingQuestion: "бажаєте щось замовити?",

    // Два рядки, а не один текст із переносом: вони різні за роллю —
    // перший називає товар, другий обіцяє послугу. Покластися на
    // природний перенос не можна, бо місце розриву гуляло б із шириною
    // екрана й мовою.
    subtitleLead: "Двері, вікна.",
    photoDoors: "Двері",
    photoWindows: "Вікна",
    subtitleRest: "Від заміру до встановлення.",
    ctaPrimary: "Заявка на замір",
    ctaSecondary: "Написати нам",

    stepsTitle: "Як проходить замовлення ?",
    step1Front: "Ви додаєте товар до замовлення",
    step1Back:
      "Оберіть вікна, двері чи ролети в каталозі та натисніть «До замовлення» — саме ту кнопку, яку ви бачите й на товарах вище.",
    step2Front: "Натискаєте кнопку «Замовлення на замір»",
    step2Back:
      "Перевірте свої замовлення й натисніть кнопку замовлення (та сама стрілка, що й на кнопці «Заявка на замір» вище) — заявка одразу піде нам.",
    step3Front: "З вами зв’язується наш менеджер",
    step3Back:
      "Менеджер зв'яжеться протягом дня — через дзвінок або чат (іконка чату в шапці сайту), узгодить зручний час виїзду замірника.",
    step4Front: "Після замірів наш майстер приїде до вас та вмонтує ваш товар!",
    step4Back:
      "Наш майстер приїде у погоджений час, встановить товар і покаже, як за ним доглядати. Статус замовлення завжди видно в кабінеті.",

    photosTitle: "Наші роботи",

    mapTitle: "Де ми знаходимося ?",
    mapAddress: "м. Чернівці, ТЦ Проспект, магазин 140",
    mapUnavailable: "Мапа тимчасово недоступна. Спробуйте оновити сторінку пізніше.",
  },
  en: {
    greetingMorning: "Good morning,",
    greetingDay: "Good afternoon,",
    greetingEvening: "Good evening,",
    greetingNight: "Good night,",
    greetingQuestion: "would you like to place an order?",

    subtitleLead: "Doors, windows.",
    photoDoors: "Doors",
    photoWindows: "Windows",
    subtitleRest: "From measuring to installation.",
    ctaPrimary: "Request a measurement",
    ctaSecondary: "Message us",

    stepsTitle: "How does an order work?",
    step1Front: "You add a product to your order",
    step1Back:
      "Pick windows, doors or blinds in the catalogue and press «Add to order» — the same button you can see on the products above.",
    step2Front: "You press the «Request a measurement» button",
    step2Back:
      "Review your order and press the order button (the same arrow as on the «Request a measurement» button above) — the request reaches us right away.",
    step3Front: "Our manager gets in touch with you",
    step3Back:
      "The manager will contact you during the day — by phone or chat (the chat icon in the site header) — and agree on a convenient time for the surveyor.",
    step4Front: "After measuring, our specialist comes over and installs your product!",
    step4Back:
      "Our specialist arrives at the agreed time, installs the product and shows you how to look after it. The order status is always visible in your profile.",

    photosTitle: "Our work",

    mapTitle: "Where to find us",
    mapAddress: "Chernivtsi, Prospekt Mall, store 140",
    mapUnavailable: "The map is temporarily unavailable. Please try reloading the page later.",
  },
} as const satisfies Record<Language, Record<string, string>>;

export type HomeCopy = (typeof HOME_COPY)[Language];

/** Привітання за часом доби. Саме правило вибору живе в lib/greeting.ts —
 *  його ділять головна сторінка й панель менеджера. */
export function getGreeting(copy: HomeCopy): string {
  return pickGreeting({
    morning: copy.greetingMorning,
    day: copy.greetingDay,
    evening: copy.greetingEvening,
    night: copy.greetingNight,
  });
}

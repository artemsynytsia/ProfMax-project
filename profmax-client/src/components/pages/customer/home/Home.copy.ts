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

    stepsTitle: "Як замовити товар і монтаж",
    step1Front: "Оберіть товар або почніть із заміру",
    step1Back:
      "Додайте товар із каталогу до заявки. Якщо ще обираєте, натисніть «Заявка на замір» на головній.",
    step2Front: "Надішліть заявку на замір",
    step2Back:
      "У «Замовленнях» натисніть «Заявка на замір». Вкажіть ім’я, телефон і адресу, а в кінці форми — «Надіслати заявку».",
    step3Front: "Узгодьте час заміру",
    step3Back:
      "Менеджер зв’яжеться з вами, уточнить деталі заявки й домовиться про зручний час заміру.",
    step4Front: "Погодьте замовлення та монтаж",
    step4Back:
      "Після заміру узгодимо комплектацію та вартість. Якщо замовите монтаж, окремо домовимося про дату встановлення.",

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

    stepsTitle: "How to order a product and installation",
    step1Front: "Choose a product or start with a measurement",
    step1Back:
      "Add a product from the catalogue to your request. If you’re still choosing, select “Request a measurement” on the home page.",
    step2Front: "Send your measurement request",
    step2Back:
      "In “Orders”, select “Request a measurement”. Enter your name, phone number and address, then select “Send request” at the end of the form.",
    step3Front: "Arrange a measurement visit",
    step3Back:
      "Our team will contact you to discuss your request and agree on a time to take measurements.",
    step4Front: "Confirm your order and installation",
    step4Back:
      "After the visit, we’ll agree on the product details and price with you. If you choose installation, we’ll arrange a date with you.",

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

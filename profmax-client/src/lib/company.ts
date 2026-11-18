// ============================================================
//  company.ts — те, що стосується самої компанії, а не даних
//
//  Координата магазину доти жила прямо в розмітці головної сторінки.
//  Щойно вона знадобилася вдруге — на карті майстра, — стало ясно, що
//  друге число в іншому файлі рано чи пізно розійдеться з першим.
// ============================================================

/** Чернівці, вулиця Науки, 14 — точка будинку (Google Geocoding, ROOFTOP). */
export const SHOP_POINT = { lat: 48.2690304, lng: 25.9145858 };

/** Підпис і адреса магазину — те, що показує інфо-вікно на карті. */
export const SHOP_TITLE = "Головний магазин ProfMax";
export const SHOP_ADDRESS = "м. Чернівці, вулиця Науки, 14";

/** Телефон для дзвінків — у футері кожної сторінки. */
export const CONTACT_PHONE = {
  display: "+380 96 042 16 06",
  href: "tel:+380960421606",
  name: "Дем'ян",
};

export interface SocialLink {
  id: "telegram" | "instagram" | "tiktok";
  label: string;
  /** null — адреси ще немає, і у футері цієї мережі не видно. */
  href: string | null;
}

/** Соцмережі у футері. Адресу вписали — значок з'явився сам. */
export const SOCIAL_LINKS: SocialLink[] = [
  { id: "telegram", label: "Telegram", href: "https://t.me/bell1997" },
  { id: "instagram", label: "Instagram", href: "https://www.instagram.com/prof.max.pr/" },
  { id: "tiktok", label: "TikTok", href: "https://www.tiktok.com/@profmax76" },
];

/** Посилання «відкрити в Google Картах» — на сторінці контактів і у футері. */
export const SHOP_MAPS_URL = `https://www.google.com/maps/search/?api=1&query=${SHOP_POINT.lat},${SHOP_POINT.lng}`;

/** Графік роботи магазину. null — ще не вписали, і рядка ніде не видно. */
export const WORKING_HOURS: string | null = null;

/**
 * Продавець — ФОП, від імені якого працює сайт.
 *
 * Ці дані вимагає Закон «Про електронну комерцію» (ст. 7) і monobank при
 * підключенні еквайрингу. Поки поле null, його просто не видно: блок
 * реквізитів на «Про нас» і в оферті з'являється, щойно вписали ПІБ.
 */
export interface SellerDetails {
  /** ПІБ так, як у виписці з ЄДР, без «ФОП» спереду. */
  fullName: string | null;
  /** РНОКПП (ІПН). */
  taxId: string | null;
  /** Місце реєстрації ФОП. */
  registrationAddress: string | null;
  /** Пошта для звернень покупців. */
  email: string | null;
  /** Платник ПДВ: true / false; null — ще не вказано. */
  vatPayer: boolean | null;
}

export const SELLER: SellerDetails = {
  fullName: null,
  taxId: null,
  registrationAddress: null,
  email: null,
  vatPayer: null,
};

/**
 * Онлайн-оплата карткою через monobank. false, поки еквайринг не
 * підключено: сторінки «Оплата і доставка» та оферта не обіцяють
 * способу, якого ще немає.
 */
export const ONLINE_PAYMENT_ENABLED = false;

// ============================================================
//  company.ts — те, що стосується самої компанії, а не даних
//
//  Координата магазину доти жила прямо в розмітці головної сторінки.
//  Щойно вона знадобилася вдруге — на карті майстра, — стало ясно, що
//  друге число в іншому файлі рано чи пізно розійдеться з першим.
// ============================================================

/** Чернівці, магазин ProfMax. */
export const SHOP_POINT = { lat: 48.2693, lng: 25.9244 };

/** Підпис і адреса магазину — те, що показує інфо-вікно на карті. */
export const SHOP_TITLE = "Головний магазин ProfMax";
export const SHOP_ADDRESS = "м. Чернівці, проспект Незалежності, 131 (ТЦ Проспект, магазин 140)";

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

import type { Product } from '../type/product';

// ============================================================
//  catalog.fixtures.ts — тимчасові дані каталогу
//
//  Реальної бази товарів поки немає: дилери працюють з Excel-прайсами,
//  і поки не готовий конвеєр імпорту, каталог працює на цих товарах.
//  Формат тут той самий, що поверне catalog.api.ts, тому перехід на
//  справжні дані не змінює жодного компонента інтерфейсу.
//
//  Товарів навмисно більше за PAGE_SIZE (12) — щоб було на чому
//  перевірити кнопку «Показати ще».
// ============================================================

const image = (seed: string) => `https://picsum.photos/seed/profmax-${seed}/800/1000`;

export const CATALOG_FIXTURES: Product[] = [
  // ── Двері ────────────────────────────────────────────────
  {
    id: 'door-interior-loft',
    name: 'Двері Loft',
    badge: 'new',
    imageUrl: image('door-loft'),
    specs: [
      { label: 'Матеріал', value: 'МДФ' },
      { label: 'Покриття', value: 'Екошпон' },
      { label: 'Колір', value: 'Дуб натуральний' },
      { label: 'Розмір полотна', value: '2000 × 800 мм' },
    ],
    price: 6850,
    priceNote: 'за комплект',
    inStock: true,
    categoryId: 'doors',
    subcategoryId: 'interior',
  },
  {
    id: 'door-interior-milano',
    name: 'Двері Milano',
    imageUrl: image('door-milano'),
    specs: [
      { label: 'Матеріал', value: 'МДФ' },
      { label: 'Покриття', value: 'ПВХ плівка' },
      { label: 'Колір', value: 'Білий матовий' },
      { label: 'Скло', value: 'Сатин' },
    ],
    price: 5400,
    priceNote: 'за комплект',
    inStock: true,
    categoryId: 'doors',
    subcategoryId: 'interior',
  },
  {
    id: 'door-entrance-bulat',
    name: 'Вхідні двері Булат Стандарт',
    badge: 'hit',
    imageUrl: image('door-bulat'),
    specs: [
      { label: 'Матеріал', value: 'Сталь 1.5 мм' },
      { label: 'Утеплювач', value: 'Мінеральна вата' },
      { label: 'Замки', value: '2 шт., Kale' },
      { label: 'Клас шумоізоляції', value: '32 дБ' },
    ],
    price: 12400,
    inStock: true,
    categoryId: 'doors',
    subcategoryId: 'entrance',
  },
  {
    id: 'door-entrance-termoplast',
    name: 'Вхідні двері Термопласт',
    imageUrl: image('door-termo'),
    specs: [
      { label: 'Матеріал', value: 'Сталь 2 мм' },
      { label: 'Терморозрив', value: 'Так' },
      { label: 'Замки', value: '2 шт., Mottura' },
      { label: 'Колір', value: 'Антрацит' },
    ],
    price: 21900,
    inStock: false,
    categoryId: 'doors',
    subcategoryId: 'entrance',
  },
  {
    id: 'door-balcony-classic',
    name: 'Балконні двері WDS 6S',
    imageUrl: image('door-balcony'),
    specs: [
      { label: 'Профіль', value: 'WDS 6S' },
      { label: 'Склопакет', value: 'Двокамерний, 32 мм' },
      { label: 'Фурнітура', value: 'Axor' },
      { label: 'Колір', value: 'Білий' },
    ],
    price: 9800,
    inStock: true,
    categoryId: 'doors',
    subcategoryId: 'balcony',
  },
  {
    id: 'door-sliding-glide',
    name: 'Розсувні двері Glide',
    imageUrl: image('door-glide'),
    specs: [
      { label: 'Тип', value: 'Одностулкові, по стіні' },
      { label: 'Механізм', value: 'Прихований, алюміній' },
      { label: 'Полотно', value: 'МДФ + скло' },
    ],
    price: 11250,
    priceNote: 'з механізмом',
    inStock: true,
    categoryId: 'doors',
    subcategoryId: 'sliding',
  },
  {
    id: 'door-hidden-invisible',
    name: 'Двері прихованого монтажу Invisible',
    badge: 'new',
    imageUrl: image('door-invisible'),
    specs: [
      { label: 'Короб', value: 'Алюмінієвий, під фарбування' },
      { label: 'Відкривання', value: 'Приховані петлі, 180°' },
      { label: 'Висота', value: 'До 2700 мм' },
    ],
    price: 18600,
    inStock: true,
    categoryId: 'doors',
    subcategoryId: 'hidden',
  },

  // ── Вікна ────────────────────────────────────────────────
  {
    id: 'window-wds-600',
    name: 'Вікно WDS 600',
    badge: 'hit',
    imageUrl: image('window-wds'),
    specs: [
      { label: 'Профіль', value: 'WDS 600, 5 камер' },
      { label: 'Склопакет', value: 'Двокамерний, 32 мм' },
      { label: 'Фурнітура', value: 'Siegenia' },
      { label: 'Колір', value: 'Білий' },
    ],
    price: 4200,
    priceNote: 'за м²',
    inStock: true,
    categoryId: 'windows',
    subcategoryId: 'pvc',
  },
  {
    id: 'window-steko-s500',
    name: 'Вікно Steko S500',
    imageUrl: image('window-steko'),
    specs: [
      { label: 'Профіль', value: 'Steko S500, 5 камер' },
      { label: 'Склопакет', value: 'Однокамерний, 24 мм' },
      { label: 'Фурнітура', value: 'Vorne' },
    ],
    price: 3350,
    priceNote: 'за м²',
    inStock: true,
    categoryId: 'windows',
    subcategoryId: 'pvc',
  },
  {
    id: 'window-alu-panorama',
    name: 'Алюмінієве вікно Alumil',
    imageUrl: image('window-alumil'),
    specs: [
      { label: 'Система', value: 'Alumil S67' },
      { label: 'Терморозрив', value: 'Так' },
      { label: 'Склопакет', value: 'Енергозберігальний' },
    ],
    price: 7600,
    priceNote: 'за м²',
    inStock: true,
    categoryId: 'windows',
    subcategoryId: 'aluminium',
  },
  {
    id: 'window-wood-oak',
    name: "Дерев'яне вікно Дуб",
    imageUrl: image('window-oak'),
    specs: [
      { label: 'Матеріал', value: 'Клеєний брус, дуб' },
      { label: 'Товщина', value: '78 мм' },
      { label: 'Покриття', value: 'Лазур + лак' },
    ],
    price: 12900,
    priceNote: 'за м²',
    inStock: false,
    categoryId: 'windows',
    subcategoryId: 'wood',
  },
  {
    id: 'window-panoramic-max',
    name: 'Панорамне вікно Max Light',
    badge: 'new',
    imageUrl: image('window-panoramic'),
    specs: [
      { label: 'Система', value: 'Розсувна, HS-portal' },
      { label: 'Максимальна висота', value: '2800 мм' },
      { label: 'Склопакет', value: 'Двокамерний, мультифункційний' },
    ],
    price: 26400,
    priceNote: 'за м²',
    inStock: true,
    categoryId: 'windows',
    subcategoryId: 'panoramic',
  },

  // ── Ролети ───────────────────────────────────────────────
  {
    id: 'shutter-protective-alu',
    name: 'Захисні ролети Alutech',
    imageUrl: image('shutter-alutech'),
    specs: [
      { label: 'Профіль', value: 'Алюміній, пінозаповнений' },
      { label: 'Керування', value: 'Електропривід' },
      { label: 'Колір', value: 'Сірий антрацит' },
    ],
    price: 5900,
    priceNote: 'за м²',
    inStock: true,
    categoryId: 'shutters',
    subcategoryId: 'protective',
  },
  {
    id: 'shutter-day-night',
    name: 'Ролети «День-ніч»',
    badge: 'sale',
    imageUrl: image('shutter-daynight'),
    specs: [
      { label: 'Тип тканини', value: 'Зебра' },
      { label: 'Керування', value: 'Ланцюжкове' },
      { label: 'Колір', value: 'Світло-сірий' },
    ],
    price: 1190,
    priceNote: 'за м²',
    inStock: true,
    categoryId: 'shutters',
    subcategoryId: 'day-night',
  },
  {
    id: 'shutter-roller-blackout',
    name: 'Рулонна штора Blackout',
    imageUrl: image('shutter-blackout'),
    specs: [
      { label: 'Тканина', value: 'Blackout, 100% затемнення' },
      { label: 'Система', value: 'Закрита, з коробом' },
      { label: 'Колір', value: 'Пісочний' },
    ],
    price: 1650,
    priceNote: 'за м²',
    inStock: true,
    categoryId: 'shutters',
    subcategoryId: 'roller',
  },

  // ── Сітки ────────────────────────────────────────────────
  {
    id: 'net-frame-standard',
    name: 'Москітна сітка рамкова',
    imageUrl: image('net-frame'),
    specs: [
      { label: 'Рама', value: 'Алюміній' },
      { label: 'Полотно', value: 'Фібергласс' },
      { label: 'Кріплення', value: 'Z-подібне' },
    ],
    price: 780,
    priceNote: 'за шт',
    inStock: true,
    categoryId: 'nets',
    subcategoryId: 'frame',
  },
  {
    id: 'net-pet-strong',
    name: 'Сітка «Антикіт»',
    badge: 'hit',
    imageUrl: image('net-pet'),
    specs: [
      { label: 'Полотно', value: 'Посилене, поліестер' },
      { label: 'Рама', value: 'Алюміній, посилена' },
      { label: 'Кріплення', value: 'Металеві кутики' },
    ],
    price: 1450,
    priceNote: 'за шт',
    inStock: true,
    categoryId: 'nets',
    subcategoryId: 'pet',
  },

  // ── Ручки ────────────────────────────────────────────────
  {
    id: 'handle-door-mvm',
    name: 'Дверна ручка MVM Z-1215',
    imageUrl: image('handle-mvm'),
    specs: [
      { label: 'Матеріал', value: 'Цинковий сплав' },
      { label: 'Покриття', value: 'Матовий нікель' },
      { label: 'Тип', value: 'На розетці' },
    ],
    price: 640,
    inStock: true,
    categoryId: 'handles',
    subcategoryId: 'door',
  },
  {
    id: 'handle-window-hoppe',
    name: 'Віконна ручка Hoppe Secustik',
    imageUrl: image('handle-hoppe'),
    specs: [
      { label: 'Матеріал', value: 'Алюміній' },
      { label: 'Захист', value: 'Secustik, від злому' },
      { label: 'Колір', value: 'Білий' },
    ],
    price: 820,
    inStock: true,
    categoryId: 'handles',
    subcategoryId: 'window',
  },
  {
    id: 'handle-lock-kale',
    name: 'Циліндр Kale 164 BNE',
    imageUrl: image('handle-kale'),
    specs: [
      { label: 'Довжина', value: '70 мм (35 × 35)' },
      { label: 'Клас захисту', value: 'Протизламний' },
      { label: 'Ключів у комплекті', value: '5 шт.' },
    ],
    price: 1180,
    inStock: false,
    categoryId: 'handles',
    subcategoryId: 'locks',
  },
];

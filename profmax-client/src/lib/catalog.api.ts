import { fetchQdoorsProduct } from './qdoors.catalog';
import { fetchBulatProduct } from './bulat.catalog';
import {withFrezatoDecor} from './frezatoDecor';
import {withModernDecor} from './modernDecor';
import {withClassicDecor} from './classicDecor';
import { withCaroDecor } from './caroDecor';
import terminusFilmPublished from '../data/terminusFilm.published.json';
import { withFilmDecor } from './terminusFilm';
import { currencyOf } from './money';
import { apiFetch, API_BASE } from './api';
import type { CatalogQuery, CatalogResult } from '../type/catalog';
import type { DoorOptions, Product, ProductSpec } from '../type/product';
import { gorganiaBeskydPreview } from '../data/gorganiaBeskyd.preview';

// ============================================================
//  catalog.api.ts — єдиний шлях, яким каталог дістає товари
//
//  Тут же вирішується головна проблема даних: характеристики в дилерів
//  дуже різні й наперед невідомі. Тому відомі колонки таблиці
//  product_characteristic отримують людські підписи, а все нестандартне
//  з поля extra (JSONB) виводиться як пари «ключ → значення».
//  ProductSpec — це просто два рядки, тож картка переживе будь-який
//  набір полів, і додавання нової характеристики не вимагає коду.
// ============================================================

/** Підписи до відомих колонок характеристик. */
const SPEC_LABELS = {
  height_mm: 'Висота',
  width_mm: 'Ширина',
  material: 'Матеріал',
  color: 'Колір',
  fittings: 'Фурнітура',
} as const;

interface ServerProductRow {
  configurations?: {
    configuration_id: number; product_id: number; kind: 'leaf' | 'set'; decor: string; glass: string;
    width_mm: number; height_mm: number; sale_price: number | string; catalog_price_amount?: number | string | null; catalog_price_currency?: string | null; composition: string;
    source: DoorOptions['source'] & { model?: string; variantLabel?: string };
  }[];
  id: number | string;
  name: string;
  description?: string | null;
  sale_price: number | string;
  catalog_price_amount?: number | string | null;
  catalog_price_currency?: string | null;
  image_url?: string | null;
  category_type?: string | null;
  price_unit?: string | null;
  height_mm?: number | null;
  width_mm?: number | null;
  material?: string | null;
  color?: string | null;
  fittings?: string | null;
  extra?: Record<string, unknown> | null;
  /** Скільки позицій згорнуто в цю картку — рахує запит каталогу. */
  variants?: number | null;
  /** Найдорожча ціна групи; сама sale_price — найдешевша з неї. */
  price_max?: number | string | null;
  /** Товар заведено руками — див. міграцію 018. */
  is_manual?: boolean | null;
}

interface ServerSearchResponse {
  products: ServerProductRow[];
  total: number;
}

/** `клас_шумоізоляції` → `Клас шумоізоляції`. Ключі extra пише дилер,
 *  тому робимо їх читабельними, але не переписуємо зміст. */
function humanizeKey(key: string): string {
  const spaced = key.replace(/[_-]+/g, ' ').trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** 'm2' → «за м²». Ціни з прайсів постачальників часто за площею, і без
 *  цього підпису число читалося б як ціна за цілий виріб. */
function priceNoteFor(unit: string | null | undefined): string | undefined {
  if (unit === 'm2') return 'за м²';
  // І 'lm', і 'm': у прайсах постачальників погонний метр записаний як
  // 'lm', а форма нового товару шле 'm'. Через це в товару, заведеного
  // руками «за метр», підпису не було зовсім — саме число без одиниці.
  if (unit === 'lm' || unit === 'm') return 'за пог. м';
  // Поштучна ціна теж має підпис. Без нього виходило, що «за м²» видно,
  // а «за штуку» доводилося вгадувати — хоч саме поштучних товарів у
  // каталозі більшість.
  if (unit === 'item') return 'за одиницю';
  return undefined;
}

function toSpecs(row: ServerProductRow): ProductSpec[] {
  const specs: ProductSpec[] = [];

  if (row.height_mm) specs.push({ label: SPEC_LABELS.height_mm, value: `${row.height_mm} мм` });
  if (row.width_mm) specs.push({ label: SPEC_LABELS.width_mm, value: `${row.width_mm} мм` });
  if (row.material) specs.push({ label: SPEC_LABELS.material, value: row.material });
  if (row.color) specs.push({ label: SPEC_LABELS.color, value: row.color });
  if (row.fittings) specs.push({ label: SPEC_LABELS.fittings, value: row.fittings });

  // Усе, що дилер поклав понад стандартні колонки. `subcategory` пропускаємо:
  // це службове поле навігації, а не характеристика товару.
  for (const [key, value] of Object.entries(row.extra ?? {})) {
    if (key === 'subcategory') continue;
    // «Кольори» — список об'єктів, і String() від нього дає
    // «[object Object]». Їх розбирає toColors нижче й показує кружечками.
    if (key === 'Кольори') continue;
    if (value === null || value === undefined || value === '') continue;
    specs.push({
      label: humanizeKey(key),
      // Ключ їде разом із підписом: саме за ним сервер знаходить, що
      // оновлювати. Див. ProductSpec.key.
      key,
      value: String(value),
    });
  }

  return specs;
}

/** Кольори з extra. Чужі дані, тож перевіряємо форму кожного поля. */
function toColors(extra: Record<string, unknown> | null | undefined) {
  const raw = extra?.['Кольори'];
  if (!Array.isArray(raw)) return undefined;

  const colors = raw
    .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object')
    .map((c) => ({
      photoGlass: typeof c.photo_glass === 'string' ? c.photo_glass : undefined,
      visualization: c.visualization === true,
      photoVariant: typeof c.photo_variant === 'string' ? c.photo_variant : undefined,
      name: String(c.name ?? '').trim(),
      hex: typeof c.hex === 'string' ? c.hex : null,
      // Той самий префікс, що й у головного фото: шлях у базі
      // відносний, а роздає його бекенд.
      imageUrl: typeof c.image_url === 'string' ? `${API_BASE}${c.image_url}` : null,
      path: typeof c.image_url === 'string' ? c.image_url : null,
      swatchUrl: typeof c.swatch_url === 'string' ? `${API_BASE}${c.swatch_url}` : null,
      swatchPath: typeof c.swatch_url === 'string' ? c.swatch_url : null,
    }))
    // Назва тепер необов'язкова: колір задають фото фактури й товару.
    .filter((c) => c.name || c.imageUrl || c.swatchUrl);

  return colors.length ? colors : undefined;
}

function toProduct(row: ServerProductRow): Product {
  const subcategory = row.extra?.subcategory;

  const product: Product = {
    id: String(row.id),
    name: row.name,
    // Порожній рядок, а не заглушка: чи малювати щось замість фото —
    // вирішує картка, і саме вона знає, як це має виглядати
    // Шлях із бази відносний («/uploads/catalog/…»), а роздає його
    // бекенд на іншому порту. Без цього префікса браузер шукав картинку
    // в самого себе й отримував HTML сторінки замість зображення.
    imageUrl: row.image_url ? `${API_BASE}${row.image_url}` : '',
    imagePath: row.image_url ?? '',
    specs: toSpecs(row),
    description: row.description ?? undefined,
    price: Number(row.catalog_price_amount ?? row.sale_price) || 0,
    currency: currencyOf(row.catalog_price_currency),
    priceNote: priceNoteFor(row.price_unit),
    // Наявність і бейджі бекенд поки не віддає — колонок під них немає.
    // До їх появи вважаємо товар доступним і бейдж не ставимо.
    inStock: true,
    categoryId: row.category_type ?? '',
    colors: toColors(row.extra),
    isManual: row.is_manual === true,
    subcategoryId: typeof subcategory === 'string' ? subcategory : undefined,
    variants: row.variants ?? undefined,
    // «від» ставимо лише коли в групі справді є дорожчі варіанти.
    // Одна модель у п'ятнадцяти декорах за однією ціною — це не «від».
    priceFrom: row.catalog_price_amount == null && Number(row.price_max ?? 0) > (Number(row.sale_price) || 0),
  };
  if (import.meta.env.VITE_GORGANIA_PILOT === 'true' && product.id === '6814') {
    product.doorOptions = gorganiaBeskydPreview;
    product.previewOnly = true;
    product.categoryId = 'doors';
    product.subcategoryId = 'interior';
    product.name = 'Міжкімнатні двері Gorgania Бескид';
    product.description = 'Модель зі скляними вставками. Оберіть декор, скло, ширину та комплектацію. Фото показує модель; вигляд обраного декору уточнюйте за зразком.';
    product.price = Math.min(...gorganiaBeskydPreview.decors.map((decor) => decor.set));
    product.priceFrom = true;
  }
  if (row.configurations?.length) {
    const configurations = row.configurations.map((item) => ({ id: item.configuration_id, productId: item.product_id, kind: item.kind, decor: item.decor, glass: item.glass, width: item.width_mm, height: item.height_mm, price: Number(item.catalog_price_amount ?? item.sale_price), composition: item.composition }));
    const names = [...new Set(configurations.map((item) => item.decor))];
    const decors = names.map((name) => ({ name,
      leaf: Math.min(...configurations.filter((item) => item.decor === name && item.kind === 'leaf').map((item) => item.price)),
      set: Math.min(...configurations.filter((item) => item.decor === name && item.kind === 'set').map((item) => item.price)),
      sourceRow: 0,
    })).filter((item) => Number.isFinite(item.leaf) || Number.isFinite(item.set));
    if (decors.length) product.doorOptions = {
      source: row.configurations[0].source,
      model: row.configurations[0].source.model ?? product.name,
      variantLabel: row.configurations[0].source.variantLabel ?? 'Скло',
      widths: [...new Set(configurations.map((item) => item.width))].sort((a,b) => a-b),
      height: configurations[0].height,
      glass: [...new Set(configurations.map((item) => item.glass))],
      decors, configurations,
    };
  }
  const frezatoProduct=withFrezatoDecor(product,API_BASE);
  if(frezatoProduct!==product)return frezatoProduct;
  const modernProduct=withModernDecor(product,API_BASE);
  if(modernProduct!==product)return modernProduct;
  const classicProduct=withClassicDecor(product,API_BASE);
  if(classicProduct!==product)return classicProduct;
  const caroProduct = withCaroDecor(product, API_BASE);
  if (caroProduct !== product) return caroProduct;
  const filmGroup = terminusFilmPublished.groups.find(group => group.options.some(option => option.id === product.id));
  if (filmGroup) return withFilmDecor(product, filmGroup.options, API_BASE);
  return product;
}

export async function searchProducts(
  query: CatalogQuery,
  signal?: AbortSignal,
): Promise<CatalogResult> {
  const response = await apiFetch<ServerSearchResponse>('/api/products/search', {
    method: 'POST',
    signal,
    body: JSON.stringify({
      // Слаг категорії, а не числовий id: слаг видно в URL каталогу, і
      // тримати на клієнті ще й таблицю відповідності означало б два
      // джерела правди, які рано чи пізно розійдуться
      category_type: query.category,
      subcategory: query.subcategory,
      q: query.q,
      sort: query.sort,
      limit: query.limit,
      offset: query.offset,
    }),
  });

  return {
    products: response.products.map(toProduct),
    total: response.total,
  };
}

/** Ключ групи: значення ДО правки. Саме за ними каталог згортає картки. */
/**
 * Один товар за id.
 *
 * Потрібен сторінці характеристик, коли її відкрили прямим посиланням
 * або перезавантажили: зазвичай товар приходить зі стану переходу, бо
 * картка його вже має.
 */
export async function fetchProduct(id: string, signal?: AbortSignal): Promise<Product> {
  if (id.startsWith('qdoors-')) return fetchQdoorsProduct(id);
  if (id.startsWith('bulat-')) return fetchBulatProduct(id);
  const row = await apiFetch<ServerProductRow>(`/api/products/${id}`, { signal });
  if (row.extra?.['Виробник']==='Bulat Doors') return fetchBulatProduct(String(row.id));
  if (row.extra?.['Виробник']==='Qdoors') return fetchQdoorsProduct(String(row.id));
  return toProduct(row);
}

export interface ProductGroupKey {
  name: string;
  imageUrl: string;
}

export interface EditResult {
  updated: number;
  salePrice: number | null;
}

/** Правка текстового поля або ціни. Фото йде окремою функцією — там multipart. */
export async function editProduct(
  group: ProductGroupKey,
  field: 'name' | 'price' | 'extra' | 'description',
  value: string | number,
  key?: string,
): Promise<EditResult> {
  return apiFetch<EditResult>('/api/manager/catalog/product', {
    method: 'PATCH',
    body: JSON.stringify({ group, field, value, ...(key ? { key } : {}) }),
  });
}

/** Зняти фото з групи. Окремо від editProductPhoto: там multipart із
 *  файлом, тут звичайний JSON без нього. */
export async function removeProductPhoto(group: ProductGroupKey): Promise<EditResult> {
  return apiFetch<EditResult>('/api/manager/catalog/product', {
    method: 'PATCH',
    body: JSON.stringify({ group, field: 'photo', remove: true }),
  });
}

/** Правка фото. FormData, бо файл; group їде текстом JSON усередині форми. */
export async function editProductPhoto(
  group: ProductGroupKey,
  file: File,
): Promise<{ updated: number; imageUrl: string }> {
  const form = new FormData();
  form.append('photo', file);
  form.append('field', 'photo');
  // multipart не має вкладених обʼєктів — сервер розбирає цей рядок сам
  form.append('group', JSON.stringify(group));
  return apiFetch<{ updated: number; imageUrl: string }>('/api/manager/catalog/product', {
    method: 'PATCH',
    body: form,
  });
}

/** Товар, який менеджер заводить руками, без прайсу. */
export interface NewProduct {
  name: string;
  categoryType: string;
  /** Підрозділ каталогу. Без нього товар не потрапляє в жоден список. */
  subcategory: string;
  price: string;
  description?: string;
  priceUnit?: 'item' | 'm2' | 'm';
  /** Вільні пари «назва → значення»: сталих наборів для розділів немає. */
  extra?: Record<string, string>;
  photo?: File | null;
  /** Кольори товару, у кожного своє фото. */
  colors?: NewColor[];
}

export interface NewColor {
  name: string;
  /** Зразок у вигляді #rrggbb — те, що віддає <input type="color">. */
  hex: string | null;
  /** Фото товару в цьому кольорі. */
  photo: File | null;
  /** Фото фактури для квадратика. */
  swatch: File | null;
}

export interface CreatedProduct {
  id: number;
  name: string;
  salePrice: number | null;
  imageUrl: string | null;
  priceUnit: string;
}

/**
 * Створити товар.
 *
 * Завжди multipart, навіть без фото: інакше довелося б тримати дві
 * гілки — JSON і форму, — які легко розходяться. Ціна тут іде РЯДКОМ
 * як є: сервер сам розбирає «1 250,50», і перетворювати її на число тут
 * означало б зробити це двічі, по-різному.
 */
export async function createProduct(data: NewProduct): Promise<CreatedProduct> {
  const form = new FormData();
  form.append('name', data.name);
  form.append('categoryType', data.categoryType);
  form.append('subcategory', data.subcategory);
  form.append('price', data.price);
  if (data.description) form.append('description', data.description);
  if (data.priceUnit) form.append('priceUnit', data.priceUnit);
  // multipart не має вкладених обʼєктів — сервер розбирає цей рядок сам
  if (data.extra && Object.keys(data.extra).length) {
    form.append('extra', JSON.stringify(data.extra));
  }
  if (data.photo) form.append('photo', data.photo);

  // Кольори йдуть двома частинами: текстовий опис одним полем, фото —
  // окремими файлами під іменами color-0, color-1…
  //
  // Саме за ІНДЕКСОМ у списку, а не за назвою кольору: назва може мати
  // пробіли, кирилицю й лапки, і збирати з неї ім'я поля означало б
  // залежати від того, як його поверне браузер.
  if (data.colors?.length) {
    form.append('colors', JSON.stringify(
      data.colors.map((c) => ({ name: c.name, hex: c.hex })),
    ));
    data.colors.forEach((c, i) => {
      if (c.photo) form.append(`color-${i}`, c.photo);
      if (c.swatch) form.append(`swatch-${i}`, c.swatch);
    });
  }

  return apiFetch<CreatedProduct>('/api/manager/catalog/product', {
    method: 'POST',
    body: form,
  });
}

export interface DeleteResult {
  /** Скільки рядків видалено з бази. */
  deleted: number;
  /** Скільки сховано: на них посилаються замовлення чи заміри. */
  hidden: number;
  /** Скільки з них прийшли з прайсу — такі повернуться з наступним імпортом. */
  fromPriceList: number;
}

/** Видалити картку каталогу — всю групу за тією ж адресою, що й правка. */
export async function deleteProduct(group: ProductGroupKey): Promise<DeleteResult> {
  return apiFetch<DeleteResult>('/api/manager/catalog/product', {
    method: 'DELETE',
    body: JSON.stringify({ group }),
  });
}

/** Колір у вікні правки: або вже збережений (path), або новий файл. */
export interface ColorEdit {
  name: string;
  hex: string | null;
  /** Шлях до вже збереженого фото — повертаємо його серверу як є. */
  path: string | null;
  /** Новий файл; якщо він є, то заміщає path. */
  photo: File | null;
  /** Фото фактури: збережений шлях або новий файл (файл заміщає шлях). */
  swatchPath: string | null;
  swatch: File | null;
}

/**
 * Переписати кольори наявного товару.
 *
 * Порожній список прибирає кольори зовсім — окремої дії видалення
 * для цього не треба.
 *
 * Завжди multipart, навіть без жодного нового фото: інакше довелося б
 * тримати дві гілки — JSON і форму, — які легко розходяться.
 */
export async function editProductColors(
  group: ProductGroupKey,
  colors: ColorEdit[],
): Promise<EditResult> {
  const form = new FormData();
  form.append('field', 'colors');
  // multipart не має вкладених обʼєктів — сервер розбирає цей рядок сам
  form.append('group', JSON.stringify(group));
  form.append(
    'colors',
    JSON.stringify(
      colors.map((c) => ({ name: c.name, hex: c.hex, image_url: c.path, swatch_url: c.swatchPath })),
    ),
  );
  // Файли — за ІНДЕКСОМ у надісланому списку, а не за назвою кольору:
  // назва може мати пробіли, кирилицю й лапки.
  colors.forEach((c, i) => {
    if (c.photo) form.append(`color-${i}`, c.photo);
    if (c.swatch) form.append(`swatch-${i}`, c.swatch);
  });

  return apiFetch<EditResult>('/api/manager/catalog/product', {
    method: 'PATCH',
    body: form,
  });
}

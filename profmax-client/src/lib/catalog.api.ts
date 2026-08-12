import { apiFetch } from './api';
import { CATALOG_FIXTURES } from './catalog.fixtures';
import type { CatalogQuery, CatalogResult, CategorySlug } from '../type/catalog';
import type { Product, ProductSpec } from '../type/product';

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

/**
 * Звідки беремо товари: `mock` — з catalog.fixtures.ts, `api` — з бекенду.
 *
 * Фолбеку з api на mock немає навмисно. Якби він був, впалий бекенд
 * виглядав би як робочий каталог, і ми б дізналися про поломку від
 * клієнта, а не з екрана помилки.
 */
const SOURCE: 'mock' | 'api' =
  import.meta.env.VITE_CATALOG_SOURCE === 'api' ? 'api' : 'mock';

/**
 * Слаг категорії → id у таблиці `category`.
 *
 * Поки база не наповнена, мапа порожня: запит тоді просто не передає
 * category_id. Заповнювати разом із сідером, стежачи, щоб `category.type`
 * у базі збігався зі слагами таксономії — на зворотному шляху
 * (`category_type` → categoryId) ми покладаємось саме на цю рівність.
 */
const CATEGORY_DB_ID: Partial<Record<CategorySlug, number>> = {};

/** Підписи до відомих колонок характеристик. */
const SPEC_LABELS = {
  height_mm: 'Висота',
  width_mm: 'Ширина',
  material: 'Матеріал',
  color: 'Колір',
  fittings: 'Фурнітура',
} as const;

interface ServerProductRow {
  id: number | string;
  name: string;
  description?: string | null;
  sale_price: number | string;
  image_url?: string | null;
  category_type?: string | null;
  height_mm?: number | null;
  width_mm?: number | null;
  material?: string | null;
  color?: string | null;
  fittings?: string | null;
  extra?: Record<string, unknown> | null;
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
    if (value === null || value === undefined || value === '') continue;
    specs.push({ label: humanizeKey(key), value: String(value) });
  }

  return specs;
}

function toProduct(row: ServerProductRow): Product {
  const subcategory = row.extra?.subcategory;

  return {
    id: String(row.id),
    name: row.name,
    imageUrl: row.image_url ?? '',
    specs: toSpecs(row),
    price: Number(row.sale_price) || 0,
    // Наявність і бейджі бекенд поки не віддає — колонок під них немає.
    // До їх появи вважаємо товар доступним і бейдж не ставимо.
    inStock: true,
    categoryId: row.category_type ?? '',
    subcategoryId: typeof subcategory === 'string' ? subcategory : undefined,
  };
}

async function searchViaApi(query: CatalogQuery, signal?: AbortSignal): Promise<CatalogResult> {
  const response = await apiFetch<ServerSearchResponse>('/api/products/search', {
    method: 'POST',
    signal,
    body: JSON.stringify({
      category_id: query.category ? CATEGORY_DB_ID[query.category] : undefined,
      subcategory: query.subcategory,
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

function searchViaFixtures(query: CatalogQuery): CatalogResult {
  let products = CATALOG_FIXTURES.filter((product) => {
    if (query.category && product.categoryId !== query.category) return false;
    if (query.subcategory && product.subcategoryId !== query.subcategory) return false;
    return true;
  });

  switch (query.sort) {
    case 'price_asc':
      products = [...products].sort((a, b) => a.price - b.price);
      break;
    case 'price_desc':
      products = [...products].sort((a, b) => b.price - a.price);
      break;
    case 'new':
      // Дати створення у фікстурах немає, тому «новинками» вважаємо ті,
      // що позначені відповідним бейджем.
      products = [...products].sort(
        (a, b) => Number(b.badge === 'new') - Number(a.badge === 'new'),
      );
      break;
    case 'popular':
    default:
      break;
  }

  return {
    products: products.slice(query.offset, query.offset + query.limit),
    total: products.length,
  };
}

export function searchProducts(query: CatalogQuery, signal?: AbortSignal): Promise<CatalogResult> {
  if (SOURCE === 'api') return searchViaApi(query, signal);
  return Promise.resolve(searchViaFixtures(query));
}

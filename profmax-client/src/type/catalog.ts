import type { Product } from './product';

// ============================================================
//  Типи каталогу
//
//  Слаги категорій і підкатегорій видно в URL, тому вони частина
//  публічного контракту: міняти їх — це ламати посилання, які клієнти
//  вже могли зберегти. Підписи до них живуть окремо, у Catalog.copy.ts.
// ============================================================

export type CategorySlug =
  | 'doors'
  | 'windows'
  | 'shutters'
  | 'nets'
  | 'handles'
  | 'windowsills';

export type SortOption = 'popular' | 'price_asc' | 'price_desc' | 'new';

/** Скільки товарів вантажимо за один раз (і за кожним «Показати ще»). */
export const PAGE_SIZE = 12;

export interface CatalogQuery {
  category?: CategorySlug;
  /** Слаг підкатегорії — унікальний лише в межах своєї категорії. */
  subcategory?: string;
  /** Текст із поля пошуку. Сервер шукає підрядок у назві товару. */
  q?: string;
  sort: SortOption;
  limit: number;
  offset: number;
}

export interface CatalogResult {
  products: Product[];
  total: number;
}

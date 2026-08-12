export type ProductBadge = 'hit' | 'new' | 'sale';

export interface ProductSpec {
  label: string;   // "Профіль"
  value: string;   // "WDS 600"
}

export interface Product {
  id: string;
  name: string;                  // "Вікно WDS 600"
  badge?: ProductBadge;          // "hit" | "new" | "sale"
  imageUrl: string;              // URL зображення
  specs: ProductSpec[];          // список характеристик
  price: number;                 // базова ціна, грн
  priceNote?: string;            // "від 4 200 грн / м²"
  inStock: boolean;
  categoryId: string;
  /** Слаг підкатегорії. У базі лежить в product_characteristic.extra.subcategory,
   *  тому поле опційне: старі товари можуть його не мати. */
  subcategoryId?: string;
}
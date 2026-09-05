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
  /** Шлях фото ТАК, ЯК він лежить у базі — без префікса API_BASE.
   *
   *  Потрібен як друга половина ключа групи: каталог згортає товари за
   *  `(name, COALESCE(image_url, ''))`, і сервер порівнює саме сире
   *  значення. Відрізати префікс від imageUrl рядковими операціями
   *  означало б тримати два шляхи одного факту, які розійдуться в день,
   *  коли API_BASE зміниться. */
  imagePath: string;
  specs: ProductSpec[];          // список характеристик
  price: number;                 // базова ціна, грн
  priceNote?: string;            // "від 4 200 грн / м²"
  inStock: boolean;
  categoryId: string;
  /** Слаг підкатегорії. У базі лежить в product_characteristic.extra.subcategory,
   *  тому поле опційне: старі товари можуть його не мати. */
  subcategoryId?: string;
  /** Скільки позицій згорнуто в цю картку. Одна модель — це десятки
   *  декорів і кромок, і показувати їх окремими картками означає
   *  ховати асортимент за дублікатами. */
  variants?: number;
  /** Чи є в групі дорожчі варіанти. Лише тоді ціна пишеться як «від»:
   *  якщо всі варіанти коштують однаково, «від» було б неправдою. */
  priceFrom?: boolean;
}

/**
 * Яку частину товару зараз правлять.
 *
 * Живе тут, а не в модалці: тип потрібен картці, сітці й сторінці
 * каталогу. Оголошений у ProductEditModal, він змусив би ProductCard
 * імпортувати з сусіднього компонента модалку, якої вона не малює.
 */
export type EditField =
  | { kind: 'name' | 'price' | 'photo' }
  | { kind: 'extra'; key: string };
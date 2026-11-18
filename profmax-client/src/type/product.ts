import type { Currency } from '../lib/money';
export type ProductBadge = 'hit' | 'new' | 'sale';

export interface DoorOptions {
  source: { brand?: string; filename: string; date: string; sheet: string; sha256: string; priceBasis: 'supplier-retail' };
  model: string;
  variantLabel?: string;
  widths: number[];
  height: number;
  glass: string[];
  decors: { name: string; leaf: number; set: number; sourceRow: number }[];
  configurations?: { id: number; productId: number; kind: 'leaf' | 'set'; decor: string; glass: string; width: number; height: number; price: number; composition: string }[];
}

export interface DoorSelection {
  kind: 'leaf' | 'set';
  decor: string;
  glass: string;
  width: number;
}

export interface ProductSpec {
  label: string;   // "Профіль"
  value: string;   // "WDS 600"
  /**
   * Справжній ключ у extra — те, під чим значення лежить у базі.
   *
   * Підпис і ключ збігаються лише в товарах, заведених руками: там ключі
   * пише менеджер людською мовою. У товарів із прайсу ключі технічні
   * («lock», «insulation»), а підпис робиться з них для читання. Правка
   * раніше слала саме ПІДПИС — і сервер створював нове поле «Lock»
   * замість того, щоб оновити «lock»: значення в картці не змінювалося,
   * а поряд з'являлася його копія.
   *
   * Немає ключа — значення прийшло з окремої колонки таблиці
   * (висота, матеріал, фурнітура), і правити його поки нема чим.
   */
  key?: string;
}

export interface ProductColor {
  photoGlass?: string;
  visualization?: boolean;
  photoVariant?: string;
  name: string;
  /** Зразок #rrggbb для кружечка; може не бути, якщо його не обрали. */
  hex: string | null;
  /** Готова адреса фото — уже з префіксом API_BASE. */
  imageUrl: string | null;
  /**
   * Той самий шлях, але як його зберігає база («/uploads/…»).
   *
   * Потрібен правці кольорів: щоб не перезавантажувати наявні
   * знімки, клієнт повертає їх серверу шляхом, а сервер приймає
   * рівно те, що сам і видав. Адреса з API_BASE туди не пройшла б.
   */
  path: string | null;
  /**
   * Фото фактури для квадратика в перемикачі (з префіксом API_BASE) і
   * той самий шлях, як його зберігає база. Кольори з прайсу й старі
   * кольори його не мають — тоді квадратик показує фото товару.
   */
  swatchUrl: string | null;
  swatchPath: string | null;
}

export interface FilmDecorOption { id:string; name:string; decor:string; coating:string; glass:string; price:number; image:string; swatch:string|null; sourceRow:number; }

export interface Product {
  nsdModelKey?: string;
  nsdPrices?: { leaf:number; block:number };
  fabricShutter?: import('../lib/fabricShutterSelection').FabricShutterSelection;
  windowsillDecor?: string;
  filmDecorOptions?: FilmDecorOption[];
  filmDecor?: string;
  filmSwatchUrl?: string | null;
  configurationId?: number;
  orderProductId?: number;
  /** Local pilot; not a production product ID or a confirmed shop quotation. */
  doorOptions?: DoorOptions;
  doorSelection?: DoorSelection;
  previewOnly?: boolean;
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
  /**
   * Вільний опис товару — те, що не влазить у пару «ключ: значення».
   *
   * Досі його заповнювала лише форма створення товару руками, а в
   * каталог він не доходив зовсім: запит його віддавав, а картка про
   * нього не знала. Тепер його видно у вікні характеристик і менеджер
   * може дописати його будь-якому товару, зокрема з прайсу.
   */
  description?: string;
  price: number;                 // сума у currency
  currency?: Currency;          // старі записи кошика — UAH
  priceUnavailable?: boolean;
  priceNote?: string;            // "від 4 200 грн / м²"
  inStock: boolean;
  categoryId: string;
  /** Слаг підкатегорії. У базі лежить в product_characteristic.extra.subcategory,
   *  тому поле опційне: старі товари можуть його не мати. */
  subcategoryId?: string;
  /**
   * Кольори товару, у кожного своє фото.
   *
   * Лежать в extra під ключем «Кольори» СПИСКОМ, а не парою
   * «назва: значення», — тому й окреме поле: решта extra перетворюється
   * на текст, і список об'єктів у ній ставав рядком «[object Object]».
   */
  colors?: ProductColor[];
  /**
   * Заведений менеджером руками, без прайсу.
   *
   * Потрібен вікну видалення: такий товар зникає назавжди, а товар із
   * прайсу повернеться з наступним імпортом того самого прайсу, і людину
   * про це треба попередити заздалегідь, а не після.
   */
  isManual?: boolean;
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
  | { kind: 'name' | 'price' | 'photo' | 'description' }
  | { kind: 'extra'; key: string };

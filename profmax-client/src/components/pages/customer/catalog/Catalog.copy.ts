import type { Language } from '../../../../context/LanguageContext';
import type { CategorySlug, SortOption } from '../../../../type/catalog';

// ============================================================
//  Catalog.copy.ts — надписи каталогу
//
//  Той самий підхід, що й у Home.copy.ts: статичний текст інтерфейсу
//  тримаємо словниками (безкоштовно й формулювання кращі за машинні),
//  а через Google Translate ганяємо лише назви товарів з бази.
// ============================================================

export interface CatalogCopy {
  pageTitle: string;
  allCategories: string;
  sortLabel: string;

  categories: Record<CategorySlug, string>;
  subcategories: Record<CategorySlug, Record<string, string>>;
  sort: Record<SortOption, string>;

  /** Показуємо як «Товарів: 24» — так ми обходимо правила множини,
   *  які в українській і англійській різні й нічого не додають тут. */
  totalLabel: string;

  loadMore: string;
  loadingMore: string;

  emptyTitle: string;
  emptyAction: string;

  /** Тост після «Купити»: сам по собі клік нічого видимого не робить,
      і без цього рядка про долю товару дізнатися ніяк. */
  addedToOrder: string;
  /** Підпис кнопки товару в руках менеджера. */
  addForClient: string;

  errorTitle: string;
  errorAction: string;

  /** Ручна правка товару — тільки в менеджера. */
  editTitle: string;
  editName: string;
  editPrice: string;
  editPhoto: string;
  editSpec: string;
  editSave: string;
  editCancel: string;
  /** «Оновлено 19 позицій» — множину обходимо тим самим способом, що й
   *  у totalLabel: підпис попереду, число після. */
  editDone: string;
  editPricePerGroup: string;
}

export const CATALOG_COPY = {
  uk: {
    pageTitle: 'Каталог',
    allCategories: 'Усі товари',
    sortLabel: 'Сортування',

    categories: {
      doors: 'Двері',
      windows: 'Вікна',
      shutters: 'Ролети',
      nets: 'Сітки',
      handles: 'Ручки',
      windowsills: 'Підвіконники',
    },

    subcategories: {
      doors: {
        interior: 'Міжкімнатні',
        entrance: 'Вхідні',
        balcony: 'Балконні',
        sliding: 'Розсувні',
        hidden: 'Прихованого монтажу',
      },
      windows: {
        pvc: 'Металопластикові',
        aluminium: 'Алюмінієві',
        wood: "Дерев'яні",
        panoramic: 'Панорамні',
        roof: 'Мансардні',
      },
      shutters: {
        protective: 'Захисні',
        'day-night': '«День-ніч»',
        roller: 'Рулонні штори',
        blinds: 'Жалюзі',
      },
      nets: {
        frame: 'Рамкові',
        sliding: 'Розсувні',
        roller: 'Ролетні',
        pet: '«Антикіт»',
      },
      handles: {
        door: 'Дверні',
        window: 'Віконні',
        locks: 'Замки та циліндри',
        hinges: 'Петлі',
      },
      windowsills: {
        pvc: 'ПВХ',
        stone: 'Штучний камінь',
        wood: "Дерев'яні",
        outer: 'Зовнішні відливи',
      },
    },

    sort: {
      popular: 'За популярністю',
      price_asc: 'Спочатку дешевші',
      price_desc: 'Спочатку дорожчі',
      new: 'Новинки',
    },

    totalLabel: 'Товарів',

    loadMore: 'Показати ще',
    loadingMore: 'Завантажуємо…',

    emptyTitle: 'У цьому розділі поки немає товарів',
    emptyAction: 'Показати всі',
    addedToOrder: 'Перейдіть до «Замовлень» та зробіть заявку на замір',
    addForClient: 'Додати',

    errorTitle: 'Не вдалося завантажити товари',
    errorAction: 'Спробувати ще раз',

    editTitle: "Правка товару",
    editName: "Назва",
    editPrice: "Ціна, ₴",
    editPhoto: "Фото",
    editSpec: "Характеристика",
    editSave: "Зберегти",
    editCancel: "Скасувати",
    editDone: "Оновлено позицій:",
    editPricePerGroup: "Ціна застосується до всіх варіантів моделі однаковою націнкою",
  },
  en: {
    pageTitle: 'Catalogue',
    allCategories: 'All products',
    sortLabel: 'Sorting',

    categories: {
      doors: 'Doors',
      windows: 'Windows',
      shutters: 'Shutters',
      nets: 'Insect screens',
      handles: 'Handles',
      windowsills: 'Windowsills',
    },

    subcategories: {
      doors: {
        interior: 'Interior',
        entrance: 'Entrance',
        balcony: 'Balcony',
        sliding: 'Sliding',
        hidden: 'Hidden frame',
      },
      windows: {
        pvc: 'PVC',
        aluminium: 'Aluminium',
        wood: 'Wooden',
        panoramic: 'Panoramic',
        roof: 'Roof',
      },
      shutters: {
        protective: 'Protective',
        'day-night': '«Day-night»',
        roller: 'Roller blinds',
        blinds: 'Venetian blinds',
      },
      nets: {
        frame: 'Framed',
        sliding: 'Sliding',
        roller: 'Roller',
        pet: 'Pet-proof',
      },
      handles: {
        door: 'Door handles',
        window: 'Window handles',
        locks: 'Locks and cylinders',
        hinges: 'Hinges',
      },
      windowsills: {
        pvc: 'PVC',
        stone: 'Engineered stone',
        wood: 'Wooden',
        outer: 'Outer sills',
      },
    },

    sort: {
      popular: 'By popularity',
      price_asc: 'Cheapest first',
      price_desc: 'Most expensive first',
      new: 'New arrivals',
    },

    totalLabel: 'Products',

    loadMore: 'Show more',
    loadingMore: 'Loading…',

    emptyTitle: 'There are no products in this section yet',
    emptyAction: 'Show all',
    addedToOrder: 'Open “Orders” and request a measurement',
    addForClient: 'Add',

    errorTitle: 'Could not load the products',
    errorAction: 'Try again',

    editTitle: "Edit product",
    editName: "Name",
    editPrice: "Price, ₴",
    editPhoto: "Photo",
    editSpec: "Specification",
    editSave: "Save",
    editCancel: "Cancel",
    editDone: "Positions updated:",
    editPricePerGroup: "The price applies to every variant of the model as one markup",
  },
} as const satisfies Record<Language, CatalogCopy>;

/** Підпис підкатегорії; якщо слаг новий і словник ще не оновили,
 *  повертаємо сам слаг, а не порожнечу. */
export function subcategoryLabel(
  copy: CatalogCopy,
  category: CategorySlug,
  slug: string,
): string {
  return copy.subcategories[category][slug] ?? slug;
}

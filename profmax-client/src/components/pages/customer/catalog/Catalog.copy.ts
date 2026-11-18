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
  /** Кнопка «вгору» внизу довгого списку. */
  scrollTop: string;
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
  /** Підпис кнопки, що розгортає фото товару. */
  photoOpen: string;
  editName: string;
  editPrice: string;
  editPhoto: string;
  editSpecValue: string;
  /** Підписи кнопок біля поля. */
  editConfirm: string;
  editCancelAction: string;
  /** Хрестик у полі: чистить draft, не скасовує правку й нічого не
   *  зберігає (див. «Коли правка записується» в спеці). */
  editClear: string;
  /** Зона завантаження фото. */
  editPhotoDrop: string;
  editPhotoHint: string;
  /** Дії під зоною, коли в групи вже є фото. */
  editPhotoReplace: string;
  editPhotoRemove: string;
  /** «Оновлено позицій: 19» — множину обходимо тим самим способом, що
   *  й у totalLabel: підпис попереду, число після. */
  editDone: string;

  // НЕ ВИДАЛЯТИ editTitle / editSave / editCancel / editSpec /
  // editPricePerGroup: вікно правки на комп'ютері — не тимчасовий код, що
  // чекає на видалення, а постійний спосіб правки поруч із редагуванням на
  // місці на телефоні (див. «Два способи правки» в спеці). Task 10 вкладає
  // в це вікно саме InlineField і PhotoField із цього файлу, тож ці п'ять
  // ключів лишаються назавжди, а не до найближчого прибирання.
  editTitle: string;
  editSave: string;
  editCancel: string;
  editSpec: string;
  editPricePerGroup: string;
}

export const CATALOG_COPY = {
  uk: {
    pageTitle: 'Каталог',
    scrollTop: 'Нагору',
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
        hybrid: 'Гібридні',
        wood: "Дерев'яні",
        panoramic: 'Панорамні',
        roof: 'Мансардні',
      },
      shutters: {
        all: 'Усі ролети',
        blackout: 'Блекаут',
        screen: 'Screen',
        protective: 'Захисні',
        'day-night': '«День-ніч»',
        roller: 'Рулонні штори',
        blinds: 'Жалюзі',
        components: 'Комплектуючі',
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

    photoOpen: 'Відкрити фото',
    editName: 'Змінити назву',
    editPrice: 'Змінити ціну',
    editPhoto: 'Змінити фото',
    editSpecValue: 'Змінити характеристику',
    editConfirm: 'Зберегти',
    editCancelAction: 'Скасувати',
    editClear: 'Очистити',
    editPhotoDrop: 'Перетягніть зображення або оберіть файл',
    editPhotoHint: 'JPG, PNG або WebP, до 5 МБ',
    editPhotoReplace: 'Замінити',
    editPhotoRemove: 'Зняти',
    editDone: 'Оновлено позицій:',

    // Вікно правки на комп'ютері — див. коментар при описі типу вище.
    editTitle: "Правка товару",
    editSave: "Зберегти",
    editCancel: "Скасувати",
    editSpec: "Характеристика",
    editPricePerGroup: "Ціна застосується до всіх варіантів моделі однаковою націнкою",
  },
  en: {
    pageTitle: 'Catalogue',
    scrollTop: 'Back to top',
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
        hybrid: 'Hybrid',
        wood: 'Wooden',
        panoramic: 'Panoramic',
        roof: 'Roof',
      },
      shutters: {
        all: 'All roller blinds',
        blackout: 'Blackout',
        screen: 'Screen',
        protective: 'Protective',
        'day-night': '«Day-night»',
        roller: 'Roller blinds',
        blinds: 'Venetian blinds',
        components: 'Components',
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

    photoOpen: 'Open photo',
    editName: 'Edit name',
    editPrice: 'Edit price',
    editPhoto: 'Edit photo',
    editSpecValue: 'Edit specification',
    editConfirm: 'Save',
    editCancelAction: 'Cancel',
    editClear: 'Clear',
    editPhotoDrop: 'Drag an image here or choose a file',
    editPhotoHint: 'JPG, PNG or WebP, up to 5 MB',
    editPhotoReplace: 'Replace',
    editPhotoRemove: 'Remove',
    editDone: 'Positions updated:',

    // Edit dialog on desktop — see the comment on the type above.
    editTitle: "Edit product",
    editSave: "Save",
    editCancel: "Cancel",
    editSpec: "Specification",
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

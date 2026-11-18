import { useVisibleCatalog } from './useVisibleCatalog';
import DoorCatalog from './DoorCatalog';
import { useState } from 'react';
import { Link, Navigate, useNavigate, useNavigationType, useParams, useSearchParams } from 'react-router-dom';
import styles from './CatalogPage.module.css';
import OrderPickerModal from '../../manager/OrderPickerModal';
import ProductCreateModal from '../../../product/ProductCreateModal';
import ConfirmDialog from '../../../shared/ConfirmDialog';
import {
  deleteProduct,
  editProduct,
  editProductColors,
  editProductPhoto,
  removeProductPhoto,
} from '../../../../lib/catalog.api';
import type { ColorEdit } from '../../../../lib/catalog.api';
import AddIcon from '../../../../assets/icons/add.svg?react';
import CategoryTabs from './CategoryTabs';
import SubcategoryTabs from './SubcategoryTabs';
import SortSelect from './SortSelect';
import ProductGrid from './ProductGrid';
import { CATALOG_COPY } from './Catalog.copy';
import ScrollTopButton from './ScrollTopButton';
import { findCategory, hasSubcategory, SORT_OPTIONS } from './catalog.taxonomy';
import { useLanguage } from '../../../../context/LanguageContext';
import { useCatalogSearch } from '../../../../hooks/useCatalogSearch';
import { useCart } from '../../../../context/CartContext';
import { useNotifications } from '../../../../context/NotificationContext';
import { useUser } from '../../../../hooks/useUser';
import { useIsMobile } from '../../../../hooks/useIsMobile';
import type { SortOption } from '../../../../type/catalog';
import type { Product } from '../../../../type/product';
import type { EditField } from '../../../../type/product';

// ============================================================
//  CatalogPage — сторінка каталогу
//
//  Стан зрізу живе в URL, а не в компоненті: категорія й підрозділ — це
//  сегменти шляху, сортування — параметр запиту. Так працює кнопка
//  «назад», а посилання на потрібний розділ можна кинути клієнту в чат.
// ============================================================

function parseSort(value: string | null): SortOption {
  return SORT_OPTIONS.includes(value as SortOption) ? (value as SortOption) : 'popular';
}

export default function CatalogPage() {
  const { category: categorySlug, subcategory: subcategorySlug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { language } = useLanguage();
  const copy = CATALOG_COPY[language];
  const { add } = useCart();
  const { notify } = useNotifications();
  const { user, isLoading: roleLoading } = useUser();
  const navigate = useNavigate();
  // POP — повернулися «назад» (наприклад, зі сторінки характеристик):
  // тоді список і прокрутка відновлюються зі знімка, а не з нуля.
  const navigationType = useNavigationType();
  // На телефоні форма нового товару лишається аркушем, на великому
  // екрані відкривається окремою сторінкою — як вхід і заявка.
  const isPhone = useIsMobile();

  // Менеджер нічого не купує: він докладає позицію в чуже замовлення.
  // «Купити» в його руках читалося б як покупка від власного імені.
  const isManager = user?.role === 'MANAGER';
  // Майстер приходить у каталог подивитися, ЩО везти на виїзд, а не
  // купувати. Кнопки замовлення в нього немає зовсім — не вимкненої:
  // вимкнена обіцяла б дію, яка колись стане доступною.
  const isWorker = user?.role === 'WORKER';
  const addLabel = isManager ? copy.addForClient : undefined;

  /** Товар, для якого менеджер зараз обирає заявку; null — вікно закрите. */
  const [pickFor, setPickFor] = useState<Product | null>(null);


  /** Чи відкрита форма нового товару. */
  const [creating, setCreating] = useState(false);

  /** Товар, для якого відкрите вікно видалення; null — вікно закрите. */
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  /**
   * Додати товар і одразу сказати, що з ним робити далі.
   *
   * Без підказки крок обривався: людина натискала «Купити», нічого
   * видимого не відбувалося, і про те, що товар чекає в
   * «Замовленнях», дізнатися було ніяк.
   *
   * У менеджера гілка інша, і це не косметика. Кошик прив'язаний до
   * того, хто його наповнює: заявка з нього створювала КЛІЄНТА з
   * номера самого менеджера, і замовлення діставалося співробітникові
   * замість людини, з якою він щойно говорив. Тому в нього клік
   * відкриває вибір чужої заявки, а власного кошика він не має зовсім.
   */
  const addToCart = (product: Product) => {
    if (isManager) {
      setPickFor(product);
      return;
    }
    add(product);
    notify(copy.addedToOrder);
  };

  const groups = useVisibleCatalog();
  // Inventory starts with local door/window groups. A direct handles URL must
  // remain valid while availability loads (or fails), rather than redirecting
  // to doors before the API has had a chance to return the handles category.
  const category = (groups.length ? groups.find(group => group.slug === categorySlug) : findCategory(categorySlug))
    ?? (categorySlug === 'handles' ? findCategory(categorySlug) : undefined);
  const defaultSort: SortOption = categorySlug === 'handles' && (subcategorySlug === 'window' || subcategorySlug === 'door' || subcategorySlug === 'locks') ? 'price_desc' : 'popular';
  const sort = parseSort(searchParams.get('sort') ?? defaultSort);
  // Запит пошуку живе в URL нарівні із сортуванням: сторінку результатів
  // можна зберегти, надіслати в чат і повернутися до неї кнопкою «назад».
  const query = searchParams.get('q') ?? '';

  const {
    products,
    total,
    loading,
    loadingMore,
    error,
    hasMore,
    loadMore,
    retry,
    refresh,
  } = useCatalogSearch({
    category: category?.slug,
    subcategory: subcategorySlug,
    q: query,
    sort,
    restore: navigationType === 'POP',
  });

  /**
   * Хвіст адреси — «?q=…&sort=…» — треба тягнути за собою в КОЖНОМУ
   * переході нижче. <Navigate to="/catalog/doors"> лишає по собі лише
   * шлях: параметри запиту він мовчки викидає.
   */
  const search = searchParams.toString();
  const keepSearch = (path: string) => (search ? `${path}?${search}` : path);

  // Відкрили каталог без категорії — ведемо на першу («Двері»), а вона
  // правилом нижче поведе на свій перший підрозділ. Доти /catalog
  // показував обидва ряди без жодного обраного пункту й порожнє місце
  // під ними: сторінка виглядала так, ніби товарів немає взагалі, хоч
  // насправді просто нічого не було вибрано.
  //
  // Стосується всіх ролей: сторінка каталогу в них одна.
  //
  // АЛЕ не тоді, коли є запит. Пошук — це зріз через УСІ категорії, і
  // власної категорії в нього немає: /catalog?q=… і є сторінкою
  // результатів. Саме тут ламався пошук за назвою — адреса одразу
  // відлітала на /catalog/doors, запит по дорозі губився, і замість
  // знайденого товару людина бачила перший підрозділ дверей.
  if (groups.length === 0 || roleLoading) return <p role="status">{language === 'en' ? 'Loading catalogue…' : 'Завантажуємо каталог…'}</p>;
  if (!categorySlug && !query && groups.length) {
    return <Navigate to={`/catalog/${groups[0].slug}`} replace />;
  }

  // Відкрили категорію без підрозділу — одразу переходимо на перший.
  // Інакше другий ряд виглядав як напис, а не як перемикач: жоден пункт
  // не підсвічений, і незрозуміло, що по них можна клікати.
  if (category && !subcategorySlug && category.subcategories.length) {
    return (
      <Navigate to={keepSearch(`/catalog/${category.slug}/${category.subcategories[0]}`)} replace />
    );
  }

  // Адресу могли набрати руками або зберегти до перейменування розділу.
  // Замість порожньої сторінки повертаємо на найближчий існуючий рівень.
  if (categorySlug && !category) return <Navigate to={keepSearch('/catalog')} replace />;
  if (category && subcategorySlug && !hasSubcategory(category, subcategorySlug)) {
    return <Navigate to={keepSearch(`/catalog/${category.slug}`)} replace />;
  }

  const handleSortChange = (next: SortOption) => {
    // Запит пошуку переживає зміну сортування: складати його заново
    // параметрами означало б стерти «q» і мовчки показати весь каталог
    // замість знайденого.
    const params: Record<string, string> = {};
    if (query) params.q = query;
    if (next !== defaultSort) params.sort = next;

    // replace, а не push: інакше кнопка «назад» ходила б по історії
    // сортувань замість того, щоб вивести з каталогу.
    setSearchParams(params, { replace: true });
  };


  /**
   * Зберегти правку поля товару.
   *
   * Помилку НЕ ковтаємо: картка показує її просто під полем, яке саме й
   * не збереглося. Тут лишається те, що знає лише сторінка, — тост і
   * оновлення списку.
   *
   * refresh(), а не retry(): перейменований товар чи нова ціна
   * приходять лише з новим запитом до сервера (див. useCatalogSearch).
   */
  const saveField = async (product: Product, field: EditField, value: string) => {
    const group = { name: product.name, imageUrl: product.imagePath };
    const result =
      field.kind === 'extra'
        ? await editProduct(group, 'extra', value, field.key)
        : field.kind === 'price'
          ? await editProduct(group, 'price', Number(value))
          : field.kind === 'description'
            ? await editProduct(group, 'description', value)
            : await editProduct(group, 'name', value);
    notify(`${copy.editDone} ${result.updated}`);
    refresh();
  };

  const savePhoto = async (product: Product, file: File | null) => {
    const group = { name: product.name, imageUrl: product.imagePath };
    // null означає «зняти фото» — це окремий запит, не завантаження.
    const result = file ? await editProductPhoto(group, file) : await removeProductPhoto(group);
    notify(`${copy.editDone} ${result.updated}`);
    refresh();
  };

  /**
   * Видалити після підтвердження.
   *
   * Вікно не закриваємо до відповіді сервера: закрите одразу, воно не
   * показало б ані відмови, ані того, що товар лише сховано, бо він є в
   * замовленнях.
   */
  /**
   * Зберегти кольори, які менеджер щойно набрав у вікні характеристик.
   *
   * Помилку НЕ ковтаємо: картка показує її поруч із рядками, які саме й
   * не збереглися. Тут лишається те, що знає тільки сторінка, — тост і
   * оновлення списку.
   */
  const saveColors = async (product: Product, colors: ColorEdit[]) => {
    const result = await editProductColors(
      { name: product.name, imageUrl: product.imagePath },
      colors,
    );
    notify(`Кольори збережено: ${result.updated}`);
    // refresh(), а не retry(): нові кольори приходять лише з новим
    // запитом до сервера.
    refresh();
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const result = await deleteProduct({ name: deleting.name, imageUrl: deleting.imagePath });
      setDeleting(null);
      if (result.hidden > 0 && result.deleted === 0) {
        notify('Товар сховано з каталогу: він є в замовленнях, тому з бази не видалявся');
      } else if (result.fromPriceList > 0) {
        notify('Товар видалено. Він повернеться з наступним імпортом прайсу постачальника');
      } else {
        notify('Товар видалено');
      }
      // refresh(), а не retry(): видалена картка зникне лише з новим
      // запитом до сервера.
      refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Не вдалося видалити товар');
    } finally {
      setDeleteBusy(false);
    }
  };

  // Everyone browses the same full model catalog and filters. Managers can
  // explicitly open the existing editing grid without changing the storefront.
  if (category?.slug === 'doors' && subcategorySlug && ['interior','entrance'].includes(subcategorySlug) && (!isManager || searchParams.get('view') !== 'manage')) {
    return <DoorCatalog category={category} subcategory={subcategorySlug} query={query} sort={sort} />;
  }

  return (
    <div className={styles.page}>
      <nav className={styles.categoryRow} aria-label={copy.pageTitle}>
        <CategoryTabs variant="page" activeCategory={category?.slug} />
      </nav>

      {category && (
        <nav className={styles.subcategoryRow} aria-label={copy.categories[category.slug]}>
          <SubcategoryTabs category={category} activeSubcategory={subcategorySlug} />
        </nav>
      )}

      <div className={styles.toolbar}>
        {isManager && category?.slug === 'doors' && subcategorySlug && ['interior','entrance'].includes(subcategorySlug) && <Link to="/catalog/doors/interior">← Каталог із фільтрами</Link>}
        {/* Завести товар руками — тільки менеджерові.

            Стоїть ЛІВОРУЧ від сортування, а не в кінці ряду: це дія над
            каталогом, а сортування й лічильник лише описують те, що вже
            є. Кнопка в кінці читалася б як продовження опису. */}
        {isManager && (
          <button
            type="button"
            className={styles.addProduct}
            onClick={() => {
              if (isPhone) {
                setCreating(true);
                return;
              }
              navigate(category?.slug ? `/catalog-new?section=${category.slug}` : '/catalog-new');
            }}
          >
            <AddIcon className={styles.addProductIcon} aria-hidden="true" />
            <span className={styles.addProductLabel}>Додати товар</span>
          </button>
        )}
        <SortSelect value={sort} onChange={handleSortChange} />
        {!loading && total > 0 && (
          <span className={styles.total}>
            {copy.totalLabel}: {total}
          </span>
        )}
      </div>

      <ProductGrid
        products={products}
        loading={loading}
        loadingMore={loadingMore}
        error={error}
        hasMore={hasMore}
        onLoadMore={loadMore}
        onRetry={retry}
        onAddToCart={addToCart}
        addLabel={addLabel}
        flashAdded={!isManager}
        canOrder={!isWorker}
        onSaveField={isManager ? saveField : undefined}
        onSavePhoto={isManager ? savePhoto : undefined}
        onSaveColors={isManager ? saveColors : undefined}
        onDelete={
          isManager
            ? (product) => {
                setDeleteError(null);
                setDeleting(product);
              }
            : undefined
        }
      />

      <ScrollTopButton label={copy.scrollTop} />

      {pickFor && (
        <OrderPickerModal product={pickFor} onClose={() => setPickFor(null)} />
      )}

      {/* Форма нового товару. Розділ підставляємо той, у якому менеджер
          зараз стоїть: він відкриває її саме тоді, коли побачив, що
          потрібної позиції в цьому розділі немає. */}
      {creating && (
        <ProductCreateModal
          defaultSection={category?.slug}
          onClose={() => setCreating(false)}
          onCreated={(product) => {
            notify(`Товар «${product.name}» додано`);
            // refresh(), а не retry(): щойно створений товар з'явиться
            // лише в новому запиті до сервера, і без цього менеджер
            // побачив би його аж після перезавантаження сторінки.
            refresh();
          }}
        />
      )}

      {/* Підтвердження видалення. Текст різний для товару, заведеного
          вручну, і товару з прайсу: другий повернеться з наступним
          імпортом, і сказати про це треба ДО натискання, а не після. */}
      {deleting && (
        <ConfirmDialog
          title="Видалити товар?"
          danger
          confirmLabel="Видалити"
          busy={deleteBusy}
          error={deleteError}
          onCancel={() => {
            if (deleteBusy) return;
            setDeleting(null);
            setDeleteError(null);
          }}
          onConfirm={confirmDelete}
          message={
            <>
              <p>«{deleting.name}» зникне з каталогу.</p>
              {deleting.isManual ? (
                <p>Товар заведено вручну — його буде видалено назавжди.</p>
              ) : (
                <p>Це товар із прайсу постачальника: наступний імпорт того самого прайсу поверне його в каталог.</p>
              )}
              <p>Якщо товар уже є в замовленнях, його сховають, а не видалять, щоб історія замовлень лишилась цілою.</p>
            </>
          }
        />
      )}
    </div>
  );
}

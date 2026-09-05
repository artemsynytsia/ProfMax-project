import { useState } from 'react';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import styles from './CatalogPage.module.css';
import OrderPickerModal from '../../manager/OrderPickerModal';
import ProductEditModal from '../../../product/ProductEditModal';
import InlineField from '../../../product/InlineField';
import PhotoField from '../../../product/PhotoField';
import CategoryTabs from './CategoryTabs';
import SubcategoryTabs from './SubcategoryTabs';
import SortSelect from './SortSelect';
import ProductGrid from './ProductGrid';
import { CATALOG_COPY } from './Catalog.copy';
import { CATEGORIES, findCategory, hasSubcategory, SORT_OPTIONS } from './catalog.taxonomy';
import { useLanguage } from '../../../../context/LanguageContext';
import { useCatalogSearch } from '../../../../hooks/useCatalogSearch';
import { useIsMobile } from '../../../../hooks/useIsMobile';
import { useCart } from '../../../../context/CartContext';
import { useNotifications } from '../../../../context/NotificationContext';
import { useUser } from '../../../../hooks/useUser';
import { editProduct, editProductPhoto, removeProductPhoto } from '../../../../lib/catalog.api';
import { ApiError } from '../../../../lib/api';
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
  const { user } = useUser();

  // Менеджер нічого не купує: він докладає позицію в чуже замовлення.
  // «Купити» в його руках читалося б як покупка від власного імені.
  const isManager = user?.role === 'MANAGER';
  const addLabel = isManager ? copy.addForClient : undefined;

  // Спосіб правки залежить від екрана, не від смаку: вікно на 375px
  // ховає ту саму картку, заради якої відкрилось, а екранна клавіатура
  // з'їдає половину того, що лишилось (див. «Два способи правки» в
  // спеці). Обидва способи ведуть до тих самих полів (InlineField /
  // PhotoField) і того самого запиту — різна лише оболонка навколо.
  const isMobile = useIsMobile();

  /** Товар, для якого менеджер зараз обирає заявку; null — вікно закрите. */
  const [pickFor, setPickFor] = useState<Product | null>(null);

  /** Що саме зараз править менеджер; null — вікно закрите. Спільне для
   *  обох способів правки: вікно на комп'ютері читає його так само, як
   *  картка на телефоні, — саме з нього обидві сторони знають, яку
   *  частину обвести рудим. */
  const [editing, setEditing] = useState<{ product: Product; field: EditField } | null>(null);
  // Запит у дорозі й текст помилки. Вікно на комп'ютері (Task 10) веде
  // ці два стани сам усередині — свій ProductEditModal ми тут не чіпаємо.
  // А от полю ПРЯМО НА КАРТЦІ на телефоні свого носія стану немає:
  // InlineField/PhotoField — самі лише вигляд і жести, а запит на
  // сервер завжди робить той, хто їх викликає. Тому для мобільної гілки
  // цей стан живе тут, на сторінці.
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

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

  const category = findCategory(categorySlug);
  const sort = parseSort(searchParams.get('sort'));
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
  if (!categorySlug && !query && CATEGORIES.length) {
    return <Navigate to={`/catalog/${CATEGORIES[0].slug}`} replace />;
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
    if (next !== 'popular') params.sort = next;

    // replace, а не push: інакше кнопка «назад» ходила б по історії
    // сортувань замість того, щоб вивести з каталогу.
    setSearchParams(params, { replace: true });
  };

  /** Чим заповнити поле вводу, щоб воно відкрилось не порожнім. */
  const currentValue = (product: Product, field: EditField): string => {
    if (field.kind === 'name') return product.name;
    if (field.kind === 'price') return String(product.price);
    if (field.kind === 'extra') {
      const key = field.key;
      return product.specs.find((s) => s.label === key)?.value ?? '';
    }
    return '';
  };

  /** Підпис поля — та сама логіка, що й у ProductEditModal (Task 10):
   *  характеристика підписується власним ключем, бо свого рядка в
   *  словнику для неї немає й бути не може — назву пише постачальник. */
  const editFieldLabel = (field: EditField): string =>
    field.kind === 'name'
      ? copy.editName
      : field.kind === 'price'
      ? copy.editPrice
      : field.kind === 'photo'
      ? copy.editPhoto
      : field.kind === 'extra'
      ? field.key
      : copy.editTitle;

  // Після успіху — спільне для обох способів правки: тост і ЗАМІНА
  // списку. Саме тут retry() не годиться (див. коментар при refresh() у
  // useCatalogSearch.ts): перейменована чи знята з фото картка інакше не
  // оновилась би, доки не нагорнути сторінку заново.
  const afterEditSaved = (updated: number) => {
    notify(`${copy.editDone} ${updated}`);
    refresh();
  };

  /** Закрити поле правки на телефоні без збереження — той самий стан,
   *  що й onClose вікна на комп'ютері нижче. */
  const cancelEdit = () => {
    setEditing(null);
    setEditError(null);
  };

  // Три обробники нижче правлять товар просто на картці (телефон) —
  // пара текст/ціна/характеристика й окремо фото, бо в нього інший
  // запит (multipart) і своя дія «зняти». Вікно на комп'ютері (Task 10)
  // робить рівно те саме, але веде свій busy/error усередині себе:
  // дублювати тут нема потреби, бо на комп'ютері ці три функції просто
  // не викликаються.
  const savePlainField = async (next: string) => {
    if (!editing || editing.field.kind === 'photo') return;
    const { product, field } = editing;
    const group = { name: product.name, imageUrl: product.imagePath };

    setSaving(true);
    setEditError(null);
    try {
      const res =
        field.kind === 'extra'
          ? await editProduct(group, 'extra', next, field.key)
          : await editProduct(group, field.kind, field.kind === 'price' ? Number(next) : next);
      afterEditSaved(res.updated);
      setEditing(null);
      setSaving(false);
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : 'Не вдалося зберегти');
      setSaving(false);
    }
  };

  const savePhoto = async (file: File) => {
    if (!editing) return;
    const { product } = editing;
    const group = { name: product.name, imageUrl: product.imagePath };

    setSaving(true);
    setEditError(null);
    try {
      const res = await editProductPhoto(group, file);
      afterEditSaved(res.updated);
      setEditing(null);
      setSaving(false);
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : 'Не вдалося зберегти');
      setSaving(false);
    }
  };

  const removePhoto = async () => {
    if (!editing) return;
    const { product } = editing;
    const group = { name: product.name, imageUrl: product.imagePath };

    setSaving(true);
    setEditError(null);
    try {
      const res = await removeProductPhoto(group);
      afterEditSaved(res.updated);
      setEditing(null);
      setSaving(false);
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : 'Не вдалося зберегти');
      setSaving(false);
    }
  };

  // Саме поле правки для телефону — картка отримує його готовим і лише
  // вставляє в той EditablePart, який зараз active (див. ProductCard).
  // На комп'ютері цей вузол не рендериться взагалі: там те саме поле
  // стоїть усередині ProductEditModal нижче.
  const mobileEditor =
    isMobile && editing ? (
      editing.field.kind === 'photo' ? (
        <PhotoField
          hasPhoto={Boolean(editing.product.imagePath)}
          busy={saving}
          error={editError}
          onSave={savePhoto}
          onRemove={removePhoto}
          onCancel={cancelEdit}
        />
      ) : (
        <InlineField
          value={currentValue(editing.product, editing.field)}
          kind={editing.field.kind === 'price' ? 'price' : 'text'}
          busy={saving}
          error={editError}
          onSave={savePlainField}
          onCancel={cancelEdit}
          label={editFieldLabel(editing.field)}
        />
      )
    ) : undefined;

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
        onEdit={
          isManager
            ? (product, field) => {
                setEditing({ product, field });
                setEditError(null);
              }
            : undefined
        }
        editing={editing}
        editor={mobileEditor}
      />

      {pickFor && (
        <OrderPickerModal product={pickFor} onClose={() => setPickFor(null)} />
      )}

      {/* Вікно — лише на комп'ютері. На телефоні те саме поле вже стоїть
          прямо в картці (mobileEditor вище), і друга копія поверх неї
          означала б два одночасних способи правити один товар. */}
      {!isMobile && editing && (
        <ProductEditModal
          group={{ name: editing.product.name, imageUrl: editing.product.imagePath }}
          field={editing.field}
          current={currentValue(editing.product, editing.field)}
          onClose={() => setEditing(null)}
          onSaved={afterEditSaved}
        />
      )}
    </div>
  );
}

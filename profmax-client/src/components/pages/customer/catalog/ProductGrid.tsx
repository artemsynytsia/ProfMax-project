import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import styles from './ProductGrid.module.css';
import ProductCard from '../../../product/ProductCard';
import ProductCardSkeleton from '../../../product/ProductCardSkeleton';
import { AppSkeletonTheme } from '../../../shared/Skeletons';
import { CATALOG_COPY } from './Catalog.copy';
import { useLanguage } from '../../../../context/LanguageContext';
import { PAGE_SIZE } from '../../../../type/catalog';
import type { Product } from '../../../../type/product';
import type { EditField } from '../../../../type/product';

// ============================================================
//  ProductGrid — сітка товарів разом зі своїми станами
//
//  Завантаження, порожньо й помилка живуть тут, а не на сторінці:
//  це три вигляди однієї й тієї ж області, і тримати їх поруч простіше,
//  ніж розкидати умови по батьківському компоненту.
// ============================================================

interface Props {
  products: Product[];
  loading: boolean;
  loadingMore: boolean;
  error: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
  onRetry: () => void;
  onAddToCart: (product: Product) => void;
  /** Підпис кнопки товару — у менеджера він інший. */
  addLabel?: string;
  /** Чи блимати «Додано!» одразу по кліку — див. ProductCard. */
  flashAdded?: boolean;
  /** Правка товару — передається лише в каталозі менеджера. */
  onEdit?: (product: Product, field: EditField) => void;
  /** Товар і його частина, які зараз правлять. */
  editing?: { product: Product; field: EditField } | null;
  /**
   * Поле правки на місці (телефон) — зібране сторінкою під поточний
   * `editing.field`. Порівнюємо product.id нижче, а не просто
   * прокидаємо editor у кожну картку: інакше поле відкрилося б одразу
   * на всіх картках сітки, а не тільки на тій, яку правлять.
   */
  editor?: ReactNode;
}

export default function ProductGrid({
  products,
  loading,
  loadingMore,
  error,
  hasMore,
  onLoadMore,
  onRetry,
  onAddToCart,
  addLabel,
  flashAdded,
  onEdit,
  editing = null,
  editor,
}: Props) {
  const { language } = useLanguage();
  const copy = CATALOG_COPY[language];

  // Заглушки живуть у ТІЙ САМІЙ сітці, що й товари, і мають форму самої
  // картки. Доти тут стояла окрема сітка з інлайновими стилями —
  // minmax(200px, 1fr) і проміжок 16px проти справжніх minmax(380px)
  // і 24px. Через це на ширшому телефоні вміщалося дві заглушки, а
  // потім одна картка: сторінка перебудовувалась просто на очах, ніби
  // екран міняв розмір.
  if (loading) {
    return (
      <AppSkeletonTheme>
        <div className={styles.grid}>
          {Array.from({ length: PAGE_SIZE }).map((_, index) => (
            <ProductCardSkeleton key={index} />
          ))}
        </div>
      </AppSkeletonTheme>
    );
  }

  // Помилку показуємо, лише коли показувати більше нічого. Якщо частина
  // товарів уже на екрані, забирати їх через невдале «Показати ще» —
  // покарання за клік.
  if (error && products.length === 0) {
    return (
      <div className={styles.state}>
        <p className={styles.stateTitle}>{copy.errorTitle}</p>
        <button className={styles.stateButton} type="button" onClick={onRetry}>
          {copy.errorAction}
        </button>
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <div className={styles.state}>
        <p className={styles.stateTitle}>{copy.emptyTitle}</p>
        <Link className={styles.stateButton} to="/catalog">
          {copy.emptyAction}
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className={styles.grid}>
        {products.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            onAddToCart={onAddToCart}
            addLabel={addLabel}
            flashAdded={flashAdded}
            onEdit={onEdit}
            editingField={editing?.product.id === product.id ? editing.field : null}
            editor={editing?.product.id === product.id ? editor : undefined}
          />
        ))}
      </div>

      {error && (
        <p className={styles.inlineError} role="status">
          {copy.errorTitle}
        </p>
      )}

      {hasMore && (
        <div className={styles.loadMoreRow}>
          <button
            className={styles.loadMoreButton}
            type="button"
            onClick={onLoadMore}
            disabled={loadingMore}
          >
            {loadingMore ? copy.loadingMore : copy.loadMore}
          </button>
        </div>
      )}
    </>
  );
}

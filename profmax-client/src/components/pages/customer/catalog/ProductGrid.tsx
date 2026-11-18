import NextCatalogPage from './NextCatalogPage';
import { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './ProductGrid.module.css';
import ProductCard from '../../../product/ProductCard';
import ProductCardSkeleton from '../../../product/ProductCardSkeleton';
import { AppSkeletonTheme } from '../../../shared/Skeletons';
// Кругова стрілка: та сама, що на кнопці повторного завантаження
// сторінки й на повторі пошуку. Тут вона означає «дістати ще».
import ReturnIcon from '../../../../assets/icons/return.svg?react';
import { CATALOG_COPY } from './Catalog.copy';
import { useLanguage } from '../../../../context/LanguageContext';
import { PAGE_SIZE } from '../../../../type/catalog';
import type { Product } from '../../../../type/product';
import type { ColorEdit } from '../../../../lib/catalog.api';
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
  /** false у майстра — кнопки замовлення в картці не буде зовсім. */
  canOrder?: boolean;
  /**
   * Зберегти правку поля — передається лише в каталозі менеджера.
   *
   * Стан «що саме правлять» тримає сама картка: правка відбувається на
   * місці, без окремого вікна, тож сітці про неї знати нічого не треба.
   */
  onSaveField?: (product: Product, field: EditField, value: string) => Promise<void>;
  /** Зберегти або зняти фото товару. */
  onSavePhoto?: (product: Product, file: File | null) => Promise<void>;
  /** Видалення товару — передається лише в каталозі менеджера. */
  onDelete?: (product: Product) => void;
  /** Збереження кольорів — теж лише в каталозі менеджера. */
  onSaveColors?: (product: Product, colors: ColorEdit[]) => Promise<void>;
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
  canOrder,
  onSaveField,
  onSavePhoto,
  onDelete,
  onSaveColors,
}: Props) {
  const { language } = useLanguage();
  const copy = CATALOG_COPY[language];
  const grid = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(1);
  const hasProducts = products.length > 0;
  useLayoutEffect(() => {
    const element = grid.current;
    if (!element) return;
    const measure = () => {
      const tracks = getComputedStyle(element).gridTemplateColumns.split(' ').filter(Boolean);
      setColumns(Math.max(1, tracks.length));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [loading, hasProducts]);

  // Keep the partial row for the next page. Display every remaining item on the final page.
  const visibleCount = hasMore && !error && products.length >= columns
    ? products.length - products.length % columns
    : products.length;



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
          <ReturnIcon className={styles.loadMoreIcon} aria-hidden="true" />
          {copy.emptyAction}
        </Link>
      </div>
    );
  }

  return (
    <>
      <div ref={grid} className={styles.grid}>
        {products.slice(0, visibleCount).map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            onAddToCart={onAddToCart}
            addLabel={addLabel}
            flashAdded={flashAdded}
            canOrder={canOrder}
            onSaveField={onSaveField}
            onSavePhoto={onSavePhoto}
            onDelete={onDelete}
            onSaveColors={onSaveColors}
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
          <NextCatalogPage key={products.length} automatic={!error}
            className={styles.loadMoreButton}
            type="button"
            onMore={error ? onRetry : onLoadMore}
            disabled={loadingMore}
          >
            <ReturnIcon className={styles.loadMoreIcon} aria-hidden="true" />
            {error ? copy.errorAction : loadingMore ? copy.loadingMore : copy.loadMore}
          </NextCatalogPage>
        </div>
      )}
    </>
  );
}

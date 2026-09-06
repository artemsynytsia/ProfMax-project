import { useCallback, useEffect, useRef, useState } from 'react';
import { searchProducts } from '../lib/catalog.api';
import { PAGE_SIZE } from '../type/catalog';
import type { CategorySlug, SortOption } from '../type/catalog';
import type { Product } from '../type/product';

// ============================================================
//  useCatalogSearch — завантаження товарів під поточний зріз каталогу
//
//  Приймає прості значення, а не об'єкт: об'єкт створювався б новим на
//  кожен рендер сторінки й ганяв би ефект по колу.
// ============================================================

interface Params {
  category?: CategorySlug;
  subcategory?: string;
  /** Текст із поля пошуку; порожній рядок означає «без пошуку». */
  q?: string;
  sort: SortOption;
}

interface Result {
  products: Product[];
  total: number;
  /** Перше завантаження зрізу — показуємо скелетони замість сітки. */
  loading: boolean;
  /** Довантаження наступної сторінки — сітка лишається на місці. */
  loadingMore: boolean;
  error: boolean;
  hasMore: boolean;
  loadMore: () => void;
  retry: () => void;
  /**
   * Перечитує список від нуля до поточної глибини погортаного й
   * ЗАМІНЮЄ його — на відміну від retry(), не піднімає loading.
   *
   * retry() тут не годиться: він лише змінює attempt, а основний ефект
   * нижче все одно запитує сторінку за ПОТОЧНИМ offset і зливає
   * результат із наявним списком, відкидаючи вже відомі id (рядок
   * «Дублікати можливі…» нижче). Після «Показати ще» це означає, що
   * перейменована картка не оновиться взагалі: сервер поверне ту саму
   * сторінку зі старим id і новою назвою, а filter відкине рядок як
   * «вже відомий», бо звіряє тільки id — стара назва так і лишиться на
   * екрані.
   */
  refresh: () => void;
}

export function useCatalogSearch({ category, subcategory, q, sort }: Params): Result {
  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  // Змінюється на кнопці «Спробувати ще раз» — інших причин перезапустити
  // ефект з тими самими параметрами немає.
  const [attempt, setAttempt] = useState(0);

  // Зміна зрізу починає список спочатку. Скидаємо offset прямо під час
  // рендеру, а не в ефекті: ефект спрацював би вже після того, як
  // завантаження встигло піти зі старим offset, і ми б дарма сходили на
  // сервер за сторінкою, якої в новому розділі ніхто не просив.
  // Запит входить у ключ нарівні з категорією: новий текст пошуку — це
  // інший зріз каталогу, і показувати його з offset попереднього
  // означало б відкрити результати з другої сторінки.
  const sliceKey = `${category ?? ''}/${subcategory ?? ''}/${q ?? ''}/${sort}`;
  const [renderedSlice, setRenderedSlice] = useState(sliceKey);
  if (renderedSlice !== sliceKey) {
    setRenderedSlice(sliceKey);
    setOffset(0);
  }

  useEffect(() => {
    const controller = new AbortController();
    const isFirstPage = offset === 0;

    if (isFirstPage) setLoading(true);
    else setLoadingMore(true);
    setError(false);

    searchProducts(
      { category, subcategory, q, sort, limit: PAGE_SIZE, offset },
      controller.signal,
    )
      .then((result) => {
        if (controller.signal.aborted) return;

        setTotal(result.total);
        setProducts((previous) => {
          if (isFirstPage) return result.products;

          // Дублікати можливі і від повторного ефекту в StrictMode, і від
          // товару, що зсунувся між сторінками, поки клієнт гортав.
          const seen = new Set(previous.map((product) => product.id));
          return [...previous, ...result.products.filter((product) => !seen.has(product.id))];
        });
      })
      .catch(() => {
        // Скасований запит — не помилка: користувач просто перемкнув розділ,
        // і його відповідь зараз уже нікому не потрібна.
        if (controller.signal.aborted) return;
        setError(true);
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        setLoading(false);
        setLoadingMore(false);
      });

    return () => controller.abort();
  }, [category, subcategory, q, sort, offset, attempt]);

  const loadMore = useCallback(() => {
    setOffset((previous) => previous + PAGE_SIZE);
  }, []);

  const retry = useCallback(() => {
    setAttempt((previous) => previous + 1);
  }, []);

  // Свій AbortController поза основним ефектом: refresh() викликають не
  // з рендеру, а з обробника «зберегти правку», тому його не можна
  // почепити на dependency-масив useEffect вище — там і без того досить
  // залежностей, які й так відповідають за ПЕРШЕ завантаження сторінки.
  const refreshController = useRef<AbortController | null>(null);
  useEffect(() => () => refreshController.current?.abort(), []);

  const refresh = useCallback(() => {
    refreshController.current?.abort();
    const controller = new AbortController();
    refreshController.current = controller;

    // Глибина — це скільки товарів людина вже нагортала «Показати ще»,
    // а не PAGE_SIZE: один запит із limit=depth, offset=0 повертає рівно
    // той самий шматок каталогу однією заміною, без злиття сторінок і
    // без ризику розсинхронізації офсетів.
    const depth = Math.max(products.length, PAGE_SIZE);

    searchProducts({ category, subcategory, q, sort, limit: depth, offset: 0 }, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setTotal(result.total);
        setProducts(result.products);
      })
      .catch(() => {
        // Мовчки лишаємо старий список: людина щойно побачила «Оновлено
        // N позицій» — друга помилка одразу по тому читалася б як провал
        // самої правки, хоч запис на сервері вже стався.
      });
  }, [category, subcategory, q, sort, products.length]);

  return {
    products,
    total,
    loading,
    loadingMore,
    error,
    hasMore: products.length < total,
    loadMore,
    retry,
    refresh,
  };
}

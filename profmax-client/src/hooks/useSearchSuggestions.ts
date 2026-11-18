import { useEffect, useState } from 'react';
import { searchProducts } from '../lib/catalog.api';
import type { Product } from '../type/product';

// ============================================================
//  useSearchSuggestions — товари під поле пошуку
//
//  Окремий хук, а не useCatalogSearch: там стан зрізу каталогу з
//  пагінацією й «Показати ще», а тут потрібні перші кілька збігів і
//  нічого більше.
//
//  Дві речі, без яких пошук по ходу набору поводиться погано:
//
//  1) ПАУЗА ПІСЛЯ ОСТАННЬОЇ КЛАВІШІ. Без неї «двері» — це п'ять запитів
//     до сервера, з яких чотири нікому не потрібні.
//
//  2) СКАСУВАННЯ ПОПЕРЕДНЬОГО ЗАПИТУ. Відповіді приходять не в тому
//     порядку, в якому пішли: повільна відповідь на «дв» може прийти
//     після швидкої на «двері» й перезаписати правильну видачу
//     застарілою.
// ============================================================

/** Скільки рядків показує випадайка. Решта — за посиланням «показати всі». */
export const SUGGESTION_LIMIT = 6;

/** Пауза після останньої натиснутої клавіші. */
const DEBOUNCE_MS = 250;

/** Коротший запит не звужує нічого: «а» є майже в кожній назві. */
const MIN_LENGTH = 2;

export interface SearchSuggestions {
  products: Product[];
  /** Скільки знайдено ВСЬОГО — саме це число веде на повну сторінку. */
  total: number;
  loading: boolean;
  error: boolean;
  /** Запит закороткий: показувати ще нічого, і це не «нічого не знайдено». */
  idle: boolean;
}

export function useSearchSuggestions(query: string): SearchSuggestions {
  const text = query.trim();
  const idle = text.length < MIN_LENGTH;

  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (idle) {
      setProducts([]);
      setTotal(0);
      setLoading(false);
      setError(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(false);

    const timer = setTimeout(() => {
      searchProducts({ q: text, sort: 'popular', limit: SUGGESTION_LIMIT, offset: 0 }, controller.signal)
        .then((result) => {
          if (controller.signal.aborted) return;
          setProducts(result.products);
          setTotal(result.total);
          setLoading(false);
        })
        .catch(() => {
          // Перерваний запит — не помилка: його скасували ми самі,
          // бо користувач набрав наступну літеру.
          if (controller.signal.aborted) return;
          setError(true);
          setLoading(false);
        });
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, idle]);

  return { products, total, loading, error, idle };
}

import { fetchProduct } from '../lib/catalog.api';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { totalsByCurrency, type CurrencyTotals, currencyOf } from '../lib/money';
import { refreshCartPrices } from '../lib/cartPricing';
import type { Product } from "../type/product";
import { MAX_CART_QUANTITY, updateCartQuantity } from '../lib/cartQuantity';

// ============================================================
//  CartContext — товари, які покупець відклав до заявки
//
//  Доти кошик жив у хуку useCart всередині CatalogPage: масив у стані
//  однієї сторінки. Натиснув «Купити», перейшов у «Замовлення» — і там
//  порожньо, бо стан помер разом зі сторінкою. Саме тому додати товар
//  до свого замовлення покупець і не міг.
//
//  Тепер сховище одне на застосунок і переживає перезавантаження. Це
//  НЕ кошик у сенсі магазину: вікно не продають без заміру, тож список
//  лише накопичується, а перетворює його на замовлення заявка на замір
//  (MeasurementModal шле items разом із нею й потім очищає кошик).
//
//  localStorage, а не сервер: до першої заявки клієнт для сервера ще не
//  існує — куку він отримує саме разом із нею.
// ============================================================

export interface CartItem {
  product: Product;
  quantity: number;
}

interface CartContextValue {
  /**
   * Чи є в «Замовленнях» щось, чого людина ще не бачила.
   *
   * Кошик спорожнів після заявки — і позначка з навігації зникала
   * саме тієї миті, коли з’явився привід туди зайти. Тому окремий
   * прапорець: його ставить оформлена заявка, а знімає візит на
   * сторінку замовлень.
   */
  hasNews: boolean;
  markOrderPlaced: () => void;
  markOrdersSeen: () => void;

  items: CartItem[];
  /** Скільки штук усього — для позначки на «Замовленнях». */
  count: number;
  totalsByCurrency: CurrencyTotals;
  add: (product: Product) => void;
  setQuantity: (productId: string, quantity: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
}

const STORAGE_KEY = "profmax-cart";

/** Прапорець «у замовленнях є новина». Переживає перезавантаження:
    людина оформлює заявку й закриває вкладку, а повернувшись, має
    побачити ту саму позначку. */
const NEWS_KEY = "profmax-orders-news";

/** Стеля на одну позицію — та сама, що на сервері в orderItems.js. */
const MAX_QUANTITY = MAX_CART_QUANTITY;

const CartContext = createContext<CartContextValue | null>(null);

const readStored = (): CartItem[] => {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item) => item?.product?.id && Number.isFinite(item.product.price) && item.product.price >= 0 && Number.isSafeInteger(item.quantity) && item.quantity > 0 && item.quantity <= MAX_QUANTITY && (!item.product.currency || ['UAH', 'USD', 'EUR'].includes(item.product.currency))).map(item => ({ ...item, product: { ...item.product, currency: currencyOf(item.product.currency) } })) : [];
  } catch {
    return [];
  }
};

const readNews = () => {
  try {
    return window.localStorage.getItem(NEWS_KEY) === "1";
  } catch {
    return false;
  }
};

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(readStored);
  const [hasNews, setHasNews] = useState(readNews);
  useEffect(() => {
    let active = true;
    const stored = readStored();
    if (stored.length) refreshCartPrices(stored, fetchProduct).then(refreshed => {
      if (active) setItems(current => current.map(item => {
        const fresh = refreshed.find(row => row.product.id === item.product.id);
        return fresh ? { ...item, product: fresh.product } : item;
      }));
    }).catch(() => { /* Submit refreshes again and preserves contacts on failure. */ });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      /* сховище недоступне — кошик просто не переживе перезавантаження */
    }
  }, [items]);

  const add = useCallback((product: Product) => {
    setItems((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (!existing) return [...prev, { product, quantity: 1 }];
      return prev.map((item) =>
        item.product.id === product.id
          ? { ...item, product, quantity: Math.min(item.quantity + 1, MAX_QUANTITY) }
          : item,
      );
    });
  }, []);

  const setQuantity = useCallback((productId: string, quantity: number) => {
    setItems((prev) => updateCartQuantity(prev, productId, quantity));
  }, []);

  const remove = useCallback((productId: string) => {
    // Прибираємо позицію ЦІЛКОМ, а не по штуці: у списку з двох рядків
    // кнопка «видалити», що зменшує кількість, читається як помилка.
    setItems((prev) => prev.filter((item) => item.product.id !== productId));
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const markOrderPlaced = useCallback(() => {
    setHasNews(true);
    try {
      window.localStorage.setItem(NEWS_KEY, "1");
    } catch {
      /* приватний режим — позначка проживе лише до перезавантаження */
    }
  }, []);

  const markOrdersSeen = useCallback(() => {
    setHasNews(false);
    try {
      window.localStorage.removeItem(NEWS_KEY);
    } catch {
      /* нічого страшного */
    }
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      count: items.reduce((sum, item) => sum + item.quantity, 0),
      hasNews,
      markOrderPlaced,
      markOrdersSeen,
      totalsByCurrency: totalsByCurrency(items.map(item => ({ price: item.product.price, currency: item.product.currency, quantity: item.quantity }))),
      add,
      setQuantity,
      remove,
      clear,
    }),
    [items, add, setQuantity, remove, clear, hasNews, markOrderPlaced, markOrdersSeen],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}

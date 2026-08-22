import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Product } from "../type/product";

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
  items: CartItem[];
  /** Скільки штук усього — для позначки на «Замовленнях». */
  count: number;
  totalPrice: number;
  add: (product: Product) => void;
  remove: (productId: string) => void;
  clear: () => void;
}

const STORAGE_KEY = "profmax-cart";

/** Стеля на одну позицію — та сама, що на сервері в orderItems.js. */
const MAX_QUANTITY = 99;

const CartContext = createContext<CartContextValue | null>(null);

const readStored = (): CartItem[] => {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item) => item?.product?.id) : [];
  } catch {
    return [];
  }
};

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(readStored);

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
          ? { ...item, quantity: Math.min(item.quantity + 1, MAX_QUANTITY) }
          : item,
      );
    });
  }, []);

  const remove = useCallback((productId: string) => {
    // Прибираємо позицію ЦІЛКОМ, а не по штуці: у списку з двох рядків
    // кнопка «видалити», що зменшує кількість, читається як помилка.
    setItems((prev) => prev.filter((item) => item.product.id !== productId));
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      count: items.reduce((sum, item) => sum + item.quantity, 0),
      totalPrice: items.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
      add,
      remove,
      clear,
    }),
    [items, add, remove, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}

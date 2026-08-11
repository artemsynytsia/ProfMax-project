// components/ProductCard/ProductCard.tsx
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslated } from "../../context/LanguageContext";
import styles from "./ProductCard.module.css";
import CartIcon from "../../assets/icons/cart.svg?react";
import ChevronIcon from "../../assets/icons/chevron.svg?react";
<style>
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,100..1000;1,9..40,100..1000&display=swap');
@import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400..900;1,400..900&display=swap');
</style>


export type ProductBadge = "hit" | "new" | "sale";

export interface ProductSpec {
  label: string;
  value: string;
}

export interface Product {
  id: string;
  name: string;
  badge?: ProductBadge;
  imageUrl: string;
  specs: ProductSpec[];
  price: number;
  priceNote?: string;
  inStock: boolean;
  categoryId: string;
}

interface Props {
  product: Product;
  onAddToCart: (product: Product) => void;
}

const BADGE_LABELS: Record<ProductBadge, string> = {
  hit: "Хіт",
  new: "Новинка",
  sale: "Акція",
};

export default function ProductCard({ product, onAddToCart }: Props) {
  const [specsOpen, setSpecsOpen] = useState(false);
  const [added, setAdded] = useState(false);

  // Дані товару приходять з БД українською, тому це саме той контент, для
  // якого потрібен Translate API — статичні надписи кнопок беруться зі
  // словників. Поки переклад їде, показуємо оригінал.
  const [name, priceNote] = useTranslated([product.name, product.priceNote ?? ""]);

  // Попап характеристик рендеримо в body через портал. Всередині картки
  // він обрізався: ряд карток скролиться по горизонталі (overflow-x: auto),
  // а в CSS друга вісь тоді не може бути visible — тож будь-який
  // absolute-блок, що виходить за картку, ріжеться.
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number; width: number } | null>(null);

  // Перший замір — синхронно до відмальовки, щоб попап з'явився одразу на
  // своєму місці, не чекаючи кадру rAF (а в фоновій вкладці кадрів немає).
  useLayoutEffect(() => {
    if (!specsOpen) return;
    const rect = toggleRef.current?.getBoundingClientRect();
    if (rect) setPopoverPos({ top: rect.bottom + 8, left: rect.left, width: rect.width });
  }, [specsOpen]);

  // Далі тримаємо попап рівно під кнопкою через rAF, а не через слухачі scroll:
  // ряд карток скролиться сам, сторінка — окремо, плюс інерційний скрол на
  // мобільних. Перевіряти позицію щокадру простіше й надійніше, ніж ловити
  // всі можливі джерела руху. Луп працює лише поки попап відкритий.
  useEffect(() => {
    if (!specsOpen) return;

    let frame = 0;
    const tick = () => {
      const rect = toggleRef.current?.getBoundingClientRect();
      if (rect) {
        const next = { top: rect.bottom + 8, left: rect.left, width: rect.width };
        // Повертаємо той самий об'єкт, якщо нічого не змінилось —
        // інакше setState щокадру ганяв би зайві перерендери.
        setPopoverPos((prev) =>
          prev && prev.top === next.top && prev.left === next.left && prev.width === next.width
            ? prev
            : next,
        );
      }
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [specsOpen]);

  const handleAddToCart = () => {
    onAddToCart(product);
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  return (
    <div className={styles.card}>
      {/* Ліва частина — контент */}
      <div className={styles.cardLeft}>
        {/* Бейдж */}
        {product.badge && (
          <span className={`${styles.badge} ${styles[product.badge]}`}>
            {BADGE_LABELS[product.badge]}
          </span>
        )}

        {/* Назва */}
        <h3 className={styles.name}>{name}</h3>

        {/* Характеристики та ціна — розгортка */}
        <div className={styles.specsWrapper}>
          <button
            ref={toggleRef}
            className={styles.specsToggle}
            onClick={() => setSpecsOpen((v) => !v)}
            type="button"
            aria-expanded={specsOpen}
          >
            <span>Характеристики та ціна</span>
            <ChevronIcon
              className={`${styles.chevron} ${specsOpen ? styles.chevronOpen : ""}`}
            />
          </button>

          {specsOpen &&
            popoverPos &&
            createPortal(
              <div
                className={styles.specsBody}
                style={{ top: popoverPos.top, left: popoverPos.left, width: popoverPos.width }}
              >
                <ul className={styles.specsList}>
                  {product.specs.map((s) => (
                    <li key={s.label} className={styles.specItem}>
                      <span className={styles.specLabel}>{s.label}</span>
                      <span className={styles.specValue}>{s.value}</span>
                    </li>
                  ))}
                </ul>
                <p className={styles.price}>
                  {product.price.toLocaleString("uk-UA")} грн
                  {priceNote && <span className={styles.priceNote}> {priceNote}</span>}
                </p>
              </div>,
              document.body,
            )}
        </div>

        {/* Кнопка В кошик */}
        <button
          className={`${styles.cartBtn} ${added ? styles.cartBtnAdded : ""}`}
          onClick={handleAddToCart}
          disabled={!product.inStock}
          type="button"
        >
          <CartIcon className={styles.cartIcon} />
          {added ? "Додано!" : product.inStock ? "В кошик" : "Немає в наявності"}
        </button>
      </div>

      {/* Права частина — фото */}
      <div className={styles.cardImage}>
        <img src={product.imageUrl} alt={name} loading="lazy" />
      </div>
    </div>
  );
}
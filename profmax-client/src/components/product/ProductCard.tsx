// components/ProductCard/ProductCard.tsx
import { useState } from "react";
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
        <h3 className={styles.name}>{product.name}</h3>

        {/* Характеристики та ціна — розгортка */}
        <div className={styles.specsWrapper}>
          <button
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

          {specsOpen && (
            <div className={styles.specsBody}>
              <div className={styles.specsHeader}>
                <span>Характеристики та ціна</span>
                <button
                  type="button"
                  className={styles.specsCloseBtn}
                  onClick={() => setSpecsOpen(false)}
                  aria-label="Згорнути"
                >
                  <ChevronIcon className={styles.chevronUp} />
                </button>
              </div>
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
                {product.priceNote && (
                  <span className={styles.priceNote}> {product.priceNote}</span>
                )}
              </p>
            </div>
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
        <img src={product.imageUrl} alt={product.name} loading="lazy" />
      </div>
    </div>
  );
}
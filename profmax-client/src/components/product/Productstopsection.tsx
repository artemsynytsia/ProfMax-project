// components/ProductsTopSection/ProductsTopSection.tsx
import styles from "./ProductsTopSection.module.css";
import ProductCard from "./ProductCard";
import type { Product } from "../../type/product";

interface Props {
  products: Product[];
  onAddToCart: (product: Product) => void;
}

export default function ProductsTopSection({ products, onAddToCart }: Props) {
  if (!products.length) return null;

  return (
    <section className={styles.section}>
      <div className={styles.scrollContainer}>
        {products.map((p) => (
          <ProductCard key={p.id} product={p} onAddToCart={onAddToCart} />
        ))}
      </div>
    </section>
  );
}
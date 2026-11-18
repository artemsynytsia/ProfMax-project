import styles from "./ColorSwatches.module.css";
import type { ProductColor } from "../../type/product";

// ============================================================
//  ColorSwatches — перемикач кольорів для покупця
//
//  Квадратики з фото фактури — без підпису й без обводки навколо
//  вибраного: вибраний просто яскравий і трохи піднятий, решта
//  приглушені. Один компонент на картку каталогу й сторінку товару,
//  щоб перемикач ніде не виглядав інакше.
//
//  Кольору без фото фактури (старі кольори, кольори з прайсу) квадратик
//  показує фото товару цього кольору, а якщо й його немає — зразок #hex.
// ============================================================

interface Props {
  colors: ProductColor[];
  active: number;
  onSelect: (index: number) => void;
  className?: string;
}

export default function ColorSwatches({ colors, active, onSelect, className }: Props) {
  return (
    <div className={`${styles.row} ${className ?? ""}`} role="group" aria-label="Кольори">
      {colors.map((c, i) => {
        const texture = c.swatchUrl;
        const thumb = texture ?? c.imageUrl;
        return (
          <button
            key={`${c.name}-${i}`}
            type="button"
            className={`${styles.swatch} ${i === active ? styles.active : ""} ${
              texture ? "" : styles.noTexture
            }`}
            style={!thumb && c.hex ? { background: c.hex } : undefined}
            onClick={() => onSelect(i)}
            aria-pressed={i === active}
            aria-label={c.name || `Колір ${i + 1}`}
          >
            {thumb && <img src={thumb} alt="" loading="lazy" decoding="async" />}
          </button>
        );
      })}
    </div>
  );
}

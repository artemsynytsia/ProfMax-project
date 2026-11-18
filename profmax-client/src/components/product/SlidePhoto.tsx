import { useEffect, useRef, useState } from "react";
import styles from "./SlidePhoto.module.css";

// ============================================================
//  SlidePhoto — перемикання фото кольорів гортанням
//
//  Нове фото заїжджає з того боку, куди перемкнули колір (правіший
//  квадратик — справа, лівіший — зліва), а старе в той самий час
//  виїжджає в протилежний. Доти знімок просто підмінявся або згасав і
//  проявлявся заново, і на ПК між ними блимала порожнеча.
//
//  Старе фото лишається на екрані, ДОКИ нове не завантажиться: гортання
//  починається тільки з готовою картинкою, тож порожнього кадру немає.
// ============================================================

interface Props {
  src: string;
  alt: string;
  /** Номер вибраного кольору — з нього береться напрям гортання. */
  index: number;
  /** Розміри самої картинки (max-height тощо) задає батько. */
  imgClassName?: string;
  /** Фото решти кольорів — довантажуються наперед, щоб перемикання
   *  не чекало мережі. */
  preload?: string[];
}

interface Layer {
  key: number;
  src: string;
  anim: "appear" | "inRight" | "inLeft" | "outLeft" | "outRight" | "none";
}

let seq = 0;

export default function SlidePhoto({ src, alt, index, imgClassName, preload }: Props) {
  const [layers, setLayers] = useState<Layer[]>(() => [{ key: seq++, src, anim: "appear" }]);
  const shown = useRef({ src, index });

  const preloadKey = (preload ?? []).join("|");
  useEffect(() => {
    if (!preloadKey) return;
    for (const url of preloadKey.split("|")) {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
    }
  }, [preloadKey]);

  useEffect(() => {
    if (src === shown.current.src) return;
    const forward = index >= shown.current.index;
    const from = shown.current.src;
    shown.current = { src, index };

    let cancelled = false;
    let started = false;
    const start = () => {
      if (cancelled || started) return;
      started = true;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduce) {
        setLayers([{ key: seq++, src, anim: "none" }]);
        return;
      }
      setLayers([
        { key: seq++, src: from, anim: forward ? "outLeft" : "outRight" },
        { key: seq++, src, anim: forward ? "inRight" : "inLeft" },
      ]);
    };

    // Спершу завантажити, потім гортати: інакше в'їжджала б порожнеча.
    const img = new Image();
    img.onload = start;
    img.onerror = start;
    img.src = src;
    if (img.complete) start();

    return () => {
      cancelled = true;
    };
  }, [src, index]);

  return (
    <span className={styles.stage}>
      {layers.map((layer, i) => {
        const incoming = i === layers.length - 1;
        return (
          <img
            key={layer.key}
            src={layer.src}
            alt={incoming ? alt : ""}
            aria-hidden={incoming ? undefined : true}
            className={`${imgClassName ?? ""} ${styles.img} ${styles[layer.anim] ?? ""} ${
              incoming ? "" : styles.leaving
            }`}
            onAnimationEnd={() => {
              // Старий шар, що доїхав, прибираємо — лишається один.
              if (!incoming) setLayers((prev) => prev.filter((l) => l.key !== layer.key));
            }}
          />
        );
      })}
    </span>
  );
}

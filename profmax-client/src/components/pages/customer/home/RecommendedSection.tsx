import { formatMoney } from '../../../../lib/money';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './RecommendedSection.module.css';
import { searchProducts } from '../../../../lib/catalog.api';
import { useRecentSearches } from '../../../../hooks/useRecentSearches';
import { useMarquee } from '../../../../hooks/useMarquee';
import { useLanguage } from '../../../../context/LanguageContext';
import NoImageIcon from '../../../../assets/icons/noimage.svg?react';
import SearchIcon from '../../../../assets/icons/search.svg?react';
import type { Product } from '../../../../type/product';

// ============================================================
//  RecommendedSection — те, що людина вже шукала
//
//  Ряд стоїть одразу під першим екраном, ДО «наших робіт»: на цьому
//  місці раніше була вітрина з трьох товарів, зашитих у код, і її
//  прибрали саме тому, що вона ні від чого не залежала. Цей ряд
//  навпаки — весь із того, що людина шукала сама.
//
//  Нічого не шукали — секції немає зовсім. Порожній заголовок «Ви
//  дивилися» над порожнечею гірший за відсутність секції.
//
//  Ряд їде сам, як «Наші роботи», але в інший бік — зліва направо. І
//  лише тоді, коли карток більше, ніж вміщає екран: три картки посеред
//  широкого монітора, які кудись повзуть, читаються як несправність, а
//  не як банер. Ширину порівнює useMarquee — на кожну зміну розміру,
//  тож правило однакове й на телефоні, і на ПК, і після повороту.
// ============================================================

/** Скільки останніх запитів беремо до уваги. */
const QUERIES = 2;

/** Скільки карток показуємо. */
const LIMIT = 8;

export default function RecommendedSection() {
  const { language } = useLanguage();
  const { items } = useRecentSearches();
  const [products, setProducts] = useState<Product[]>([]);
  // Швидкість трохи менша за «Наші роботи»: картки тут дрібніші, і при
  // однаковій швидкості ряд здавався б швидшим.
  const { attachContainer, attachCopy, animate, duration, paused, hold } = useMarquee({
    speed: 34,
  });

  // Беремо рівно ті запити, що й показує пошук, — але не всі: два
  // останні дають достатньо різноманіття, а вісім перетворили б ряд на
  // випадкову вибірку з усього каталогу.
  const queries = items.slice(0, QUERIES);
  const key = queries.join('|');

  useEffect(() => {
    // Історії ще немає — і шукати нема чого. Стан тут НЕ чіпаємо:
    // setState просто в тілі ефекту дає зайвий рендер, а показ ряду й
    // так вимкнений перевіркою queries.length нижче.
    if (!key) return;

    // Скасування обов'язкове: людина може піти зі сторінки, доки
    // відповідь у дорозі, і setState після цього нікому не потрібен.
    const controller = new AbortController();

    (async () => {
      try {
        const found: Product[] = [];
        const seen = new Set<string>();
        for (const q of key.split('|')) {
          const res = await searchProducts(
            { q, sort: 'popular', limit: LIMIT, offset: 0 },
            controller.signal,
          );
          for (const product of res.products) {
            // Той самий товар міг знайтися за обома запитами.
            if (seen.has(product.id)) continue;
            seen.add(product.id);
            found.push(product);
          }
        }
        setProducts(found.slice(0, LIMIT));
      } catch {
        // Не знайшлося чи не відповів сервер — секція просто не
        // з'явиться. Помилку тут показувати нема за що: людина цього
        // ряду не просила.
        setProducts([]);
      }
    })();

    return () => controller.abort();
  }, [key]);

  if (!queries.length || !products.length) return null;

  const title = language === 'en' ? 'Based on your searches' : 'За вашими пошуками';

  const cards = products.map((product) => (
    <Link
      key={product.id}
      className={styles.card}
      to={`/catalog?q=${encodeURIComponent(product.name)}`}
    >
      <span className={styles.photo}>
        {product.imageUrl ? (
          <img src={product.imageUrl} alt="" loading="lazy" className={styles.photoImg} />
        ) : (
          <NoImageIcon className={styles.photoEmpty} aria-hidden="true" />
        )}
      </span>
      <span className={styles.name}>{product.name}</span>
      <span className={styles.price}>
        {product.priceFrom && (language === 'en' ? 'from ' : 'від ')}
        {formatMoney(product.price, product.currency)}
      </span>
    </Link>
  ));

  return (
    <section className={styles.section} aria-label={title}>
      {/* Сам заголовок і є всім, що тут треба: кнопка «Відкрити в
          каталозі» вела туди ж, куди й будь-яка картка поруч. */}
      {/* Лупа перед заголовком — одразу видно, звідки ця добірка: з того,
          що людина сама шукала, а не з реклами. */}
      <h2 className={styles.title}>
        <SearchIcon className={styles.titleIcon} aria-hidden="true" />
        {title}
      </h2>

      {/* Ряд із горизонтальною прокруткою, а не сітка: секція під
          першим екраном не має відсувати решту сторінки вниз. */}
      <div
        ref={attachContainer}
        className={`${styles.row} ${animate ? styles.rowAnimated : ''}`}
        onPointerDown={hold}
        onWheel={hold}
        onTouchMove={hold}
      >
        {/* Їде доріжка, а смуга прокрутки навколо лишається звичайною —
            гортати пальцем можна як раніше. */}
        <div
          className={`${styles.track} ${animate ? styles.trackAnimated : ''} ${
            paused ? styles.trackPaused : ''
          }`}
          style={animate && duration ? { animationDuration: `${duration}s` } : undefined}
        >
          <div ref={attachCopy} className={styles.copy}>
            {cards}
          </div>

          {/* Друга копія — лише коли ряд справді їде: доріжка зсувається
              рівно на одну копію, і в мить повернення на екрані те саме,
              що й було. Для клавіатури й читача екрана її немає. */}
          {animate && (
            <div className={styles.copy} aria-hidden="true" inert>
              {cards}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

import Skeleton from 'react-loading-skeleton';
import styles from './ProductCard.module.css';

// ============================================================
//  ProductCardSkeleton — заглушка у формі самої картки
//
//  Використовує ті самі класи, що й ProductCard: тому заглушка має
//  точнісінько ті самі відступи й розміри блоків на кожному екрані —
//  окремий набір розмірів під мобільний довелося б синхронізувати з
//  ProductCard.module.css вручну щоразу, коли міняється сама картка.
// ============================================================

export default function ProductCardSkeleton() {
  return (
    <div className={styles.card} aria-hidden="true">
      <div className={styles.cardLeft}>
        <div className={styles.name}>
          <Skeleton height="1em" width="70%" />
        </div>

        <div className={styles.priceRegion}>
          <Skeleton height="1em" width="45%" />
        </div>

        <div className={styles.specsToggle}>
          <Skeleton height="1em" width="60%" />
        </div>

        {/* .cartBtnSkeleton дає лише розмір і відступ кнопки — колір тут
            малює сам Skeleton, тому клас .cartBtn (з золотим тлом) сюди
            не годиться: він перекрив би шиммер-анімацію заглушки. */}
        <Skeleton containerClassName={styles.cartBtnSkeleton} height="100%" borderRadius={50} />
      </div>

      <div className={styles.cardImage}>
        <Skeleton height="100%" />
      </div>
    </div>
  );
}

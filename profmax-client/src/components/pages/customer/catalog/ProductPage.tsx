import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import styles from './ProductPage.module.css';
import BackIcon from '../../../../assets/icons/back.svg?react';
import LogoLightIcon from '../../../../assets/icons/logo-light.svg?react';
import LogoDarkIcon from '../../../../assets/icons/logo-dark.svg?react';
import NoImageIcon from '../../../../assets/icons/noimage.svg?react';
import PhotoViewer from '../../../shared/PhotoViewer';
import { fetchProduct } from '../../../../lib/catalog.api';
import { useLanguage } from '../../../../context/LanguageContext';
import { useTheme } from '../../../../hooks/useTheme';
import type { Product } from '../../../../type/product';

// ============================================================
//  ProductPage — характеристики товару окремою сторінкою
//
//  Доти це було вікно поверх каталогу: на телефоні — нижній аркуш, на
//  комп'ютері — вузька колонка посеред екрана, де фото тулилося над
//  довгим списком. Тепер на великому екрані це сторінка: ліворуч те, що
//  читають (ціна, опис, характеристики), праворуч — сам виріб.
//
//  На телефоні вікно лишилося аркушем (див. ProductCard): там перехід на
//  іншу сторінку відбирає в людини місце в каталозі, куди вона потім має
//  повернутися.
//
//  Товар приходить зі стану переходу — картка його вже має, тож зайвого
//  запиту немає. Якщо ж посилання відкрили прямо (або сторінку
//  перезавантажили), товар дотягується з сервера за id.
// ============================================================

const COPY = {
  uk: {
    back: 'Назад',
    unit: 'за одиницю',
    specs: 'Характеристики',
    colors: 'Кольори',
    loading: 'Завантажуємо…',
    failed: 'Не вдалося відкрити товар.',
    toCatalog: 'До каталогу',
    openPhoto: 'Відкрити фото на весь екран',
    home: 'На головну',
  },
  en: {
    back: 'Back',
    unit: 'per item',
    specs: 'Specifications',
    colors: 'Colours',
    loading: 'Loading…',
    failed: 'Could not open this product.',
    toCatalog: 'To the catalogue',
    openPhoto: 'Open the photo full screen',
    home: 'Home',
  },
} as const;

/** «2 варіанти», але «5 варіантів» і «21 варіант». */
function variantsLabel(count: number, language: 'uk' | 'en'): string {
  if (language === 'en') return `${count} variant${count === 1 ? '' : 's'}`;
  const tens = count % 100;
  const ones = count % 10;
  if (tens >= 11 && tens <= 14) return `${count} варіантів`;
  if (ones === 1) return `${count} варіант`;
  if (ones >= 2 && ones <= 4) return `${count} варіанти`;
  return `${count} варіантів`;
}

export default function ProductPage() {
  const { language } = useLanguage();
  const text = COPY[language];
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();

  const passed = (location.state as { product?: Product } | null)?.product ?? null;
  const [product, setProduct] = useState<Product | null>(passed);
  const [failed, setFailed] = useState(false);
  const [activeColor, setActiveColor] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  // Знімок проявляється, а не з'являється разом із половиною сторінки.
  // Тримаємо саме адресу завантаженого файлу: при зміні кольору фото
  // інше, і поява має повторитися.
  const [loadedSrc, setLoadedSrc] = useState('');
  const theme = useTheme();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (product || !id) return;
    let cancelled = false;
    fetchProduct(id)
      .then((found) => {
        if (!cancelled) setProduct(found);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [id, product]);

  const goBack = () => {
    if (location.key !== 'default') navigate(-1);
    else navigate('/catalog');
  };

  const colors = product?.colors ?? [];
  const shownImage = colors[activeColor]?.imageUrl || product?.imageUrl || '';
  const photos = colors.filter((color) => color.imageUrl).map((color) => ({
    url: color.imageUrl as string,
    alt: `${product?.name ?? ''} — ${color.name}`,
  }));
  const viewerItems = photos.length ? photos : shownImage ? [{ url: shownImage, alt: product?.name ?? '' }] : [];

  return (
    <section className={styles.page}>
      {/* Верхній рядок: лого ліворуч веде на головну (сторінка стоїть
          поза оболонкою, і шапки з навігацією тут немає), «Назад» —
          повернення в каталог, звідки товар відкрили. */}
      <div className={styles.topBar}>
        <button
          type="button"
          className={styles.logoBtn}
          onClick={() => navigate('/')}
          aria-label={text.home}
          title={text.home}
        >
          {theme === 'dark' ? (
            <LogoDarkIcon className={styles.logo} />
          ) : (
            <LogoLightIcon className={styles.logo} />
          )}
        </button>

        <button type="button" className={styles.back} onClick={goBack}>
          <BackIcon className={styles.backIcon} aria-hidden="true" />
          {text.back}
        </button>
      </div>

      {!product ? (
        <p className={styles.state}>{failed ? text.failed : text.loading}</p>
      ) : (
        <div className={styles.grid}>
          {/* ── Ліворуч: те, що читають ── */}
          <div className={styles.info}>
            <h1 className={styles.title}>{product.name}</h1>

            <p className={styles.price}>
              <span className={styles.priceValue}>
                {product.priceFrom && (language === 'en' ? 'from ' : 'від ')}
                {product.price.toLocaleString('uk-UA')} ₴
              </span>
              <span className={styles.priceUnit}>{product.priceNote || text.unit}</span>
              {/* Одиниця й кількість варіантів лишилися саме тут: у картці
                  каталогу вони лише додавали сірих рядків. */}
              {(product.variants ?? 0) > 1 && (
                <span className={styles.priceUnit}>
                  {variantsLabel(product.variants as number, language)}
                </span>
              )}
            </p>

            {product.description && <p className={styles.description}>{product.description}</p>}

            {product.specs.length > 0 && (
              <dl className={styles.specs}>
                {product.specs.map((spec) => (
                  <div key={spec.key ?? spec.label} className={styles.specRow}>
                    <dt className={styles.specLabel}>{spec.label}</dt>
                    <dd className={styles.specValue}>{spec.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          {/* ── Праворуч: сам виріб ── Фото без рамки й підкладки: у
              картці коробка потрібна, бо поруч інші картки, а тут воно
              єдине на екрані. */}
          <div className={styles.media}>
            {shownImage ? (
              <button
                type="button"
                className={styles.photoButton}
                onClick={() => setViewerOpen(true)}
                aria-label={text.openPhoto}
              >
                <img
                  className={`${styles.photo} ${loadedSrc === shownImage ? styles.photoReady : ''}`}
                  src={shownImage}
                  alt={colors[activeColor]?.name ?? product.name}
                  onLoad={() => setLoadedSrc(shownImage)}
                  onError={() => setLoadedSrc(shownImage)}
                />
              </button>
            ) : (
              <div className={styles.photoEmpty}>
                <NoImageIcon aria-hidden="true" />
              </div>
            )}

            {colors.length > 1 && (
              <div className={styles.colors}>
                <span className={styles.colorsTitle}>{text.colors}</span>
                <div className={styles.colorList}>
                  {colors.map((color, index) => (
                    <button
                      key={color.name + index}
                      type="button"
                      className={`${styles.color} ${index === activeColor ? styles.colorActive : ''}`}
                      onClick={() => setActiveColor(index)}
                      aria-pressed={index === activeColor}
                    >
                      {color.hex && (
                        <span className={styles.colorDot} style={{ background: color.hex }} aria-hidden="true" />
                      )}
                      {color.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {viewerOpen && viewerItems.length > 0 && (
        <PhotoViewer
          items={viewerItems}
          index={Math.min(activeColor, viewerItems.length - 1)}
          onIndexChange={setActiveColor}
          onClose={() => setViewerOpen(false)}
          label={product?.name ?? ''}
        />
      )}
    </section>
  );
}

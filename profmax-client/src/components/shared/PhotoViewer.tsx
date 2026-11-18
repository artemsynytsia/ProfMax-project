import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './PhotoViewer.module.css';
import { useScrollLock } from '../../hooks/useScrollLock';
import { useDismissAnimation } from '../../hooks/useDismissAnimation';
import CancelIcon from '../../assets/icons/cancel.svg?react';
import ChevronIcon from '../../assets/icons/chevron.svg?react';

// ============================================================
//  PhotoViewer — один перегляд знімків на весь застосунок
//
//  Доти таких переглядів було чотири: роботи на головній, фото товару в
//  картці, вкладення чату й знімки в переліку файлів. Кожен умів рівно
//  одне — показати ОДИН знімок, — і кожен робив це трохи по-своєму.
//  Відкривши перше фото з ряду, далі доводилося закривати перегляд,
//  цілитися в наступну мініатюру й відкривати знову.
//
//  Тут набір, а не знімок. Гортають пальцем убік, стрілками на
//  клавіатурі або кнопками з боків — залежно від того, чим зараз
//  користуються.
//
//  ЧОМУ СТРІЧКА, А НЕ ЗАМІНА КАРТИНКИ. Знімок міг би просто мінятися
//  місцем, але тоді палець нічого не тягне: рух пальця й рух зображення
//  не пов'язані, і жест перетворюється на «махнув — щось сталося».
//  Стрічка їде за пальцем, тож видно і те, що буде далі, і те, що
//  жест ще можна скасувати, повернувши палець назад.
// ============================================================

export interface ViewerItem {
  url: string;
  /** Відео теж буває вкладенням чату — там, де його немає, це просто фото. */
  type?: 'image' | 'video';
  alt?: string;
  /** Finish label shown independently of the image description. */
  caption?: string;
  /** Match a selected finish preview on the product page. */
  filter?: string;
  renderImage?: (className: string) => import('react').ReactNode;
}

interface Props {
  items: ViewerItem[];
  /** Котрий знімок відкрито. */
  index: number;
  onIndexChange: (next: number) => void;
  onClose: () => void;
  /** Підпис шару для читача екрана. */
  label?: string;
}

/** Скільки треба протягнути, щоб жест зарахувався за перехід. */
const COMMIT_PX = 60;

export default function PhotoViewer({ items, index, onIndexChange, onClose, label }: Props) {
  // Зникання плавне, як і поява: миттєво зникає лише те, що зламалося.
  const { closing, requestClose: animateClose } = useDismissAnimation(onClose, 200);
  const animateCloseRef = useRef(animateClose);
  animateCloseRef.current = animateClose;
  const historyEntry = useRef<string | null>(null);
  const backPending = useRef(false);

  useEffect(() => {
    const marker = `photo-${Date.now()}-${Math.random()}`;
    const previousState = window.history.state;
    const previousRestoration = window.history.scrollRestoration;
    const { scrollX, scrollY } = window;
    const openedUrl = window.location.href;
    // Delay registration so React StrictMode's setup/cleanup probe cannot
    // leave an extra history entry. Preserve the router's key and index.
    const timer = window.setTimeout(() => {
      window.history.pushState({ ...previousState, photoViewer: marker }, '');
      window.history.scrollRestoration = 'manual';
      historyEntry.current = marker;
    }, 0);
    const onBack = (event: PopStateEvent) => {
      if (historyEntry.current !== marker) return;
      // Consume the viewer entry before the router handles this Back.
      // The route, filters and mounted catalog therefore stay in place.
      event.stopImmediatePropagation();
      historyEntry.current = null;
      animateCloseRef.current();
    };
    window.addEventListener('popstate', onBack, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('popstate', onBack, true);
      if (window.history.state?.photoViewer === marker) {
        window.history.replaceState(previousState, '');
      }
      historyEntry.current = null;
      window.history.scrollRestoration = previousRestoration;
      // Scroll locking is released during the same unmount.
      window.requestAnimationFrame(() => {
        if (window.location.href === openedUrl) {
          window.scrollTo({ left: scrollX, top: scrollY, behavior: 'instant' });
        }
      });
    };
  }, []);

  const requestClose = useCallback(() => {
    if (backPending.current) return;
    backPending.current = true;
    if (historyEntry.current && window.history.state?.photoViewer === historyEntry.current) {
      window.history.back();
    } else {
      animateCloseRef.current();
    }
  }, []);

  // Зсув стрічки під пальцем, у пікселях. Нуль — палець не тягне.
  const [drag, setDrag] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  // Напрямок жесту вирішується один раз на початку: інакше на похилому
  // русі стрічка смикалася б між «гортаю» і «просто веду пальцем».
  const horizontal = useRef<boolean | null>(null);

  const many = items.length > 1;

  const go = useCallback(
    (delta: number) => {
      const next = index + delta;
      // Без кільця: за останнім знімком нічого немає, і стрибок на
      // перший читався б як помилка, а не як «далі».
      if (next < 0 || next >= items.length) return;
      onIndexChange(next);
    },
    [index, items.length, onIndexChange],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose();
      if (event.key === 'ArrowRight') go(1);
      if (event.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [go, requestClose]);

  // Сторінка під шаром не їде: спільний хук тримає і html, і body та
  // рахує вкладені вікна.
  useScrollLock(true);

  const onTouchStart = (event: React.TouchEvent) => {
    if (event.touches.length !== 1) return;
    start.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    horizontal.current = null;
  };

  const onTouchMove = (event: React.TouchEvent) => {
    if (!start.current) return;
    const dx = event.touches[0].clientX - start.current.x;
    const dy = event.touches[0].clientY - start.current.y;

    if (horizontal.current === null) {
      // Поки рух надто малий, щоб про нього щось сказати, не вирішуємо
      // нічого: 8px — це вже намір, а не тремтіння пальця.
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      horizontal.current = Math.abs(dx) > Math.abs(dy);
    }
    if (!horizontal.current) return;

    // Опір на краях: тягнути можна, але вдвічі важче — так одразу
    // видно, що далі нічого немає.
    const atEdge = (dx > 0 && index === 0) || (dx < 0 && index === items.length - 1);
    setDrag(atEdge ? dx / 3 : dx);
  };

  const onTouchEnd = () => {
    if (horizontal.current && Math.abs(drag) > COMMIT_PX) go(drag < 0 ? 1 : -1);
    start.current = null;
    horizontal.current = null;
    setDrag(0);
  };

  return createPortal(
    <div
      className={`${styles.backdrop} ${closing ? styles.closing : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={label ?? 'Перегляд фото'}
      onClick={requestClose}
    >
      <button
        type="button"
        className={styles.close}
        onClick={requestClose}
        aria-label="Закрити"
      >
        <CancelIcon className={styles.closeIcon} aria-hidden="true" />
      </button>

      <div
        className={styles.track}
        style={{
          transform: `translate3d(calc(${-index * 100}% + ${drag}px), 0, 0)`,
          // Поки палець веде — жодного переходу: стрічка має стояти рівно
          // там, де палець, а не наздоганяти його.
          transition: drag === 0 ? undefined : 'none',
        }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
      >
        {items.map((item, i) => (
          <div className={styles.slide} key={`${item.url}-${i}`}>
            {item.type === 'video' ? (
              <video
                className={styles.media}
                src={item.url}
                controls
                /* Грає лише той, що на екрані: сусідні в стрічці теж
                   змонтовані, і без цього вони звучали б з-за краю. */
                autoPlay={i === index}
                onClick={(event) => event.stopPropagation()}
              />
            ) : item.renderImage ? (
              Math.abs(i - index) <= 1 && (
                <div style={{ display: 'contents' }} onClick={event => event.stopPropagation()}>
                  {item.renderImage(styles.media)}
                </div>
              )
            ) : (
              <img
                className={styles.media}
                src={item.url}
                alt={item.alt ?? ''}
                style={item.filter ? { filter: item.filter } : undefined}
                /* Сусідів вантажимо теж — інакше наступний знімок
                   з'являвся б порожнім саме в русі. */
                loading={Math.abs(i - index) <= 1 ? 'eager' : 'lazy'}
                /* Клік по самому знімку не закриває: закривають підложкою
                   або хрестиком. Інакше спроба роздивитися фото пальцем
                   щоразу вимикала б перегляд. */
                onClick={(event) => event.stopPropagation()}
              />
            )}
          </div>
        ))}
      </div>

      {items[index]?.caption && <p className={styles.caption} aria-live="polite" onClick={event=>event.stopPropagation()}>{items[index].caption}</p>}

      {/* Стрілки видимі на всіх пристроях; свайп і клавіші також доступні. */}
      {many && (
        <>
          <button
            type="button"
            className={`${styles.arrow} ${styles.arrowPrev}`}
            onClick={(event) => {
              event.stopPropagation();
              go(-1);
            }}
            disabled={index === 0}
            aria-label="Попереднє фото"
          >
            <ChevronIcon className={styles.arrowIcon} aria-hidden="true" />
          </button>

          <button
            type="button"
            className={`${styles.arrow} ${styles.arrowNext}`}
            onClick={(event) => {
              event.stopPropagation();
              go(1);
            }}
            disabled={index === items.length - 1}
            aria-label="Наступне фото"
          >
            <ChevronIcon className={styles.arrowIcon} aria-hidden="true" />
          </button>

          <span className={styles.counter}>
            {index + 1} / {items.length}
          </span>
        </>
      )}
    </div>,
    document.body,
  );
}

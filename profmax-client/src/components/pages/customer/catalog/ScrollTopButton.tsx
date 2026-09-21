import { useEffect, useRef, useState } from 'react';
import styles from './ScrollTopButton.module.css';

// ============================================================
//  ScrollTopButton — «вгору» для довгого каталогу
//
//  З'являється лише тоді, коли людина пішла далеко вниз (понад два
//  екрани) і почала гортати НАЗАД угору: саме в цю мить видно, що вона
//  хоче повернутися. Поки гортають униз, кнопка не заважає карткам.
// ============================================================

/** Скільки висот вікна треба прогорнути, щоб кнопка мала сенс. */
const FAR = 2;
/** Дрібне тремтіння прокрутки (інерція, тачпад) напрям не міняє. */
const JITTER = 6;

export default function ScrollTopButton({ label }: { label: string }) {
  const [visible, setVisible] = useState(false);
  const lastY = useRef(0);

  useEffect(() => {
    lastY.current = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const delta = y - lastY.current;
      if (Math.abs(delta) < JITTER) return;
      lastY.current = y;
      const far = y > window.innerHeight * FAR;
      setVisible(far && delta < 0);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <button
      type="button"
      className={`${styles.button} ${visible ? styles.visible : ''}`}
      onClick={() => {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
        setVisible(false);
      }}
      aria-label={label}
      title={label}
      tabIndex={visible ? 0 : -1}
      aria-hidden={!visible}
    >
      <svg viewBox="0 0 24 24" className={styles.icon} aria-hidden="true">
        <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
      </svg>
    </button>
  );
}

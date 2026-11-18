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

/**
 * Плавний підйом нагору власною анімацією, а не behavior: 'smooth'.
 * Вбудована прокрутка на довгому каталозі (10 000px і більше) то летить
 * ривком, то тягнеться секунди — тут тривалість росте з відстанню, але
 * не більше ~1.1с, а крива м'яко розганяється й м'яко гальмує.
 * Будь-який дотик, колесо чи клавіша зупиняють анімацію — людина
 * перехопила прокрутку, і сперечатися з нею не можна.
 */
/** Поки йде наш підйом, кнопка не повертається — рух угору ж її. */
let animating = false;

function smoothScrollTop() {
  const start = window.scrollY;
  if (start <= 0) return;
  const duration = Math.min(1100, 420 + Math.sqrt(start) * 6);
  const t0 = performance.now();
  let frame = 0;
  const stop = () => {
    animating = false;
    cancelAnimationFrame(frame);
    window.removeEventListener('wheel', stop);
    window.removeEventListener('touchstart', stop);
    window.removeEventListener('keydown', stop);
  };
  // easeInOutQuint: повільний старт, швидка середина, дуже м'яка зупинка.
  const ease = (t: number) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2);
  const step = (now: number) => {
    const t = Math.min(1, (now - t0) / duration);
    window.scrollTo(0, Math.round(start * (1 - ease(t))));
    if (t < 1) frame = requestAnimationFrame(step);
    else stop();
  };
  window.addEventListener('wheel', stop, { passive: true });
  window.addEventListener('touchstart', stop, { passive: true });
  window.addEventListener('keydown', stop);
  animating = true;
  frame = requestAnimationFrame(step);
}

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
      if (animating) return;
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
        if (reduce) window.scrollTo(0, 0);
        else smoothScrollTop();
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

import { useCallback, useEffect, useRef, useState } from 'react';

// ============================================================
//  useMarquee — ряд, що їде сам, як банер
//
//  Рух робить CSS-анімація доріжки (transform), а хук лише каже, ЧИ
//  його вмикати і як довго має тривати прохід. Кадрового циклу тут
//  немає навмисно: попередня версія додавала пікселі до scrollLeft
//  щокадру, і ряд стояв — браузер округлює scrollLeft, тож частки
//  пікселя губилися.
//
//  Головне правило: крутити є сенс лише тоді, коли ряд НЕ вміщається
//  на екрані. Три картки посеред широкого монітора, які повзуть кудись
//  убік, читаються як несправність, а не як банер. Тому ширину
//  порівнюємо на кожну зміну розміру — і на телефоні, і при повороті,
//  і коли приїхали нові картки.
//
//  Вузли беремо ФУНКЦІЯМИ-рефами, а не об'єктами. Причина не в стилі:
//  ряд «за вашими пошуками» спершу рендериться порожнім (товари ще
//  їдуть із сервера) і повертає null. Об'єктний реф у цей момент
//  порожній, ефект виходить ні з чим і більше не запускається — ряд
//  так і лишався без анімації. Функція-реф спрацьовує тоді, коли вузол
//  справді з'явився, і вимір іде саме тоді.
// ============================================================

interface Options {
  /** Пікселів за секунду. */
  speed?: number;
  /** Скільки стояти після того, як ряд гортали руками. */
  resumeMs?: number;
  /**
   * На скільки пікселів ряд має вилазити за екран, щоб його крутити.
   * Картка, з-за краю якої видно лише смужку, ще не «заповнений екран»:
   * на iPhone 13 Pro Max три картки (444px) при екрані 428px крутилися,
   * хоча третя лише трохи ховалася за край.
   */
  overflow?: number;
}

export interface Marquee {
  /** Смуга прокрутки — по ній міряємо видиму ширину. */
  attachContainer: (node: HTMLDivElement | null) => void;
  /** Перша копія списку — її ширину й порівнюємо з екраном. */
  attachCopy: (node: HTMLDivElement | null) => void;
  /** Ряд ширший за екран — тільки тоді рухаємось і дублюємо список. */
  animate: boolean;
  /** Тривалість одного проходу, секунд. 0 — ще не виміряли. */
  duration: number;
  /** Щойно гортали руками: анімація стоїть. */
  paused: boolean;
  /** Вішається на onPointerDown / onWheel / onTouchMove. */
  hold: () => void;
}

export function useMarquee({ speed = 45, resumeMs = 1800, overflow = 48 }: Options = {}): Marquee {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [copy, setCopy] = useState<HTMLDivElement | null>(null);
  const resumeTimerRef = useRef<number | null>(null);

  const [animate, setAnimate] = useState(false);
  const [duration, setDuration] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!container || !copy) return;

    const measure = () => {
      const copyWidth = copy.getBoundingClientRect().width;
      const visible = container.clientWidth;
      if (copyWidth <= 0 || visible <= 0) return;

      setDuration(copyWidth / speed);
      // Кожен вимір вирішує З НУЛЯ, без оглядки на попередній стан.
      // Доти поріг був «липкий»: увімкнений ряд вимикався, лише коли ставав
      // помітно вужчим за екран. Один хибний ранній вимір (на iPhone
      // сторінка ще не розкладена) вмикав стрічку, і для рядів, трохи
      // ширших за екран, вона вже не вимикалася ніколи. Миготіння ж тут
      // немає звідки взятися: увімкнена анімація не змінює ні ширини
      // копії, ні ширини смуги.
      setAnimate(copyWidth > visible + overflow);
    };

    measure();

    // Перший вимір може застати сторінку ще не розкладеною: тоді ряд
    // здається ширшим за екран, і стрічка їде там, де їхати не мала.
    // Ширина після цього вже не змінюється, тож ResizeObserver мовчить —
    // тому перевіряємо ще кілька разів, поки все стане на місце.
    const again = [
      requestAnimationFrame(measure),
      window.setTimeout(measure, 300),
      window.setTimeout(measure, 1200),
    ];
    window.addEventListener('load', measure);

    // Слухач вікна — обов'язково, а не лише як запасний варіант:
    // ResizeObserver доставляє сповіщення на кадрах, і поки вкладка
    // прихована, їх немає зовсім.
    window.addEventListener('resize', measure);

    // typeof, а не `'ResizeObserver' in window`: у другому випадку
    // TypeScript вважає, що в гілці «спостерігача немає» самого window
    // теж не існує, і не дає до нього звернутися.
    if (typeof ResizeObserver === 'undefined') {
      return () => {
        cancelAnimationFrame(again[0]);
        window.clearTimeout(again[1]);
        window.clearTimeout(again[2]);
        window.removeEventListener('load', measure);
        window.removeEventListener('resize', measure);
      };
    }

    // Стежимо за обома: контейнер міняється від ширини вікна, копія —
    // від кількості карток і від того, як лягли шрифти.
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(copy);
    return () => {
      cancelAnimationFrame(again[0]);
      window.clearTimeout(again[1]);
      window.clearTimeout(again[2]);
      window.removeEventListener('load', measure);
      window.removeEventListener('resize', measure);
      observer.disconnect();
    };
  }, [container, copy, speed, overflow]);

  useEffect(() => {
    const timer = resumeTimerRef;
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  const hold = useCallback(() => {
    setPaused(true);
    if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = window.setTimeout(() => setPaused(false), resumeMs);
  }, [resumeMs]);

  return { attachContainer: setContainer, attachCopy: setCopy, animate, duration, paused, hold };
}

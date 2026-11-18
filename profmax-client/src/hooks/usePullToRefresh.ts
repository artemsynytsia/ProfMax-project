import { useEffect, useRef, useState } from 'react';

// ============================================================
//  usePullToRefresh — оновлення сторінки довгим тягненням від верху
//
//  Той самий знак, що й на заставці завантаження: хатинка в кільці.
//  Застосунок уже показує його, коли відкривається, тож і ручне
//  оновлення показує його ж — це одна й та сама подія, просто одну
//  почав браузер, а другу людина.
//
//  ЧОМУ НЕ РІДНИЙ ЖЕСТ БРАУЗЕРА. Він є лише в Chrome на Android, і то
//  не у встановленому застосунку: у standalone його немає зовсім, а
//  саме так застосунок і відкривають з екрана телефона. На iOS його
//  немає ніде. Тобто покладатися на нього означало б дати оновлення
//  меншості користувачів.
//
//  ОПІР. Палець і знак не рухаються один в один: зсув гальмує за
//  гіперболою й ніколи не переходить MAX. Без цього знак виїжджав би
//  на півекрана від різкого змаху, а поріг перетинався б випадково.
//
//  НА ПК тягнути нічого — там те саме роблять колесом угору, коли
//  сторінка вже на самому верху й далі їхати нікуди. Накопичення
//  скидається за чверть секунди без подій: оновлення має бути одним
//  рішучим рухом, а не сумою випадкових дотиків до тачпада.
// ============================================================

/** Скільки знак проходить щонайбільше, хоч як тягни. */
const MAX = 104;
/** Після цього зсуву відпускання оновлює сторінку. */
const THRESHOLD = 64;
/** М'якість опору: чим більше, тим довше тягнути. */
const RESIST = 90;
/** Колесо рахуємо скупіше за палець — випадковий змах не має оновлювати. */
const WHEEL_FACTOR = 0.45;
/** Пауза в подіях колеса, після якої накопичене забувається. */
const WHEEL_IDLE = 220;

/** Гіпербола: 0 лишається 0, а нескінченність прагне MAX. */
function resist(distance: number): number {
  if (distance <= 0) return 0;
  return MAX * (1 - 1 / (1 + distance / RESIST));
}

export interface PullToRefreshState {
  /** Поточний зсув знака в пікселях. */
  pull: number;
  /** Найбільший можливий зсув — щоб намалювати поступ. */
  max: number;
  /** Наскільки близько до порога: 0…1. Саме це малює дуга. */
  progress: number;
  /** Поріг перейдено: відпустиш — оновиться. */
  ready: boolean;
  /** Рішення вже прийнято, чекаємо на перезавантаження. */
  refreshing: boolean;
}

interface Options {
  /** За умовчанням — перезавантаження сторінки. */
  onRefresh?: () => void;
  /** Вимкнути жест (наприклад, на сторінці з власною прокруткою). */
  enabled?: boolean;
}

/** Сторінка справді на самому верху, і зверху нічого не відкрито. */
function canStart(): boolean {
  if (window.scrollY > 0) return false;
  // Відкрите вікно блокує прокрутку сторінки (див. useScrollLock).
  // Тягнути під ним нічого: сторінка й так не їде.
  return document.documentElement.style.overflow !== 'hidden';
}

/**
 * Дотик почався всередині власного списку, який уже прокручений?
 * Тоді жест його, а не наш: людина гортає список, а не сторінку.
 */
function insideScrolledArea(target: EventTarget | null): boolean {
  let node = target instanceof Element ? target : null;
  while (node && node !== document.body) {
    if (node.scrollTop > 0) {
      const overflow = getComputedStyle(node).overflowY;
      if (overflow === 'auto' || overflow === 'scroll') return true;
    }
    node = node.parentElement;
  }
  return false;
}

export function usePullToRefresh({ onRefresh, enabled = true }: Options = {}): PullToRefreshState {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  // Колбек тримаємо в ref: інакше кожен новий рендер батька
  // перевішував би слухачів посеред жесту.
  const refresh = useRef(onRefresh);
  useEffect(() => {
    refresh.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (!enabled) return;

    let startY = 0;
    let active = false;
    let distance = 0;
    let done = false;
    let wheelAcc = 0;
    let wheelTimer = 0;

    const finish = () => {
      if (done) return;
      done = true;
      setRefreshing(true);
      // Кадр на те, щоб знак устиг стати в кінцеве положення: інакше
      // перезавантаження почнеться в тому ж кадрі й руху ніхто не побачить.
      window.setTimeout(() => {
        if (refresh.current) refresh.current();
        else window.location.reload();
      }, 260);
    };

    const onTouchStart = (event: TouchEvent) => {
      if (done || event.touches.length !== 1) return;
      if (!canStart() || insideScrolledArea(event.target)) return;
      startY = event.touches[0].clientY;
      active = true;
      distance = 0;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!active || done) return;
      distance = event.touches[0].clientY - startY;

      // Потягли назад угору або сторінка поїхала — жест не наш.
      if (distance <= 0 || window.scrollY > 0) {
        active = false;
        distance = 0;
        setPull(0);
        return;
      }

      // Поки знак їде, гумовий відскок браузера тільки заважає.
      // Слухач навмисне не passive — інакше цей рядок не має сили.
      if (event.cancelable) event.preventDefault();
      setPull(resist(distance));
    };

    const onTouchEnd = () => {
      if (!active || done) return;
      active = false;
      if (resist(distance) >= THRESHOLD) {
        setPull(THRESHOLD);
        finish();
        return;
      }
      setPull(0);
    };

    const onWheel = (event: WheelEvent) => {
      if (done) return;
      // Угору — від'ємна deltaY. Усе інше скидає накопичене: пішли вниз,
      // значить, оновлювати не збиралися.
      if (event.deltaY >= 0 || !canStart()) {
        wheelAcc = 0;
        setPull(0);
        return;
      }
      wheelAcc += -event.deltaY * WHEEL_FACTOR;
      const next = resist(wheelAcc);
      setPull(next);

      window.clearTimeout(wheelTimer);
      if (next >= THRESHOLD) {
        finish();
        return;
      }
      wheelTimer = window.setTimeout(() => {
        wheelAcc = 0;
        setPull(0);
      }, WHEEL_IDLE);
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });

    return () => {
      window.clearTimeout(wheelTimer);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('wheel', onWheel);
    };
  }, [enabled]);

  return {
    pull,
    max: MAX,
    progress: Math.min(1, pull / THRESHOLD),
    ready: pull >= THRESHOLD,
    refreshing,
  };
}

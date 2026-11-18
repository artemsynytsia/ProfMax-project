import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';

interface Options {
  /** Жест увімкнено лише там, де за ним є дія (у менеджера). */
  enabled: boolean;
  /** Наскільки відкривається дія праворуч, у пікселях. */
  revealWidth?: number;
}

/** Як їде картка, коли її відпустили. М'яко гальмує в кінці. */
const SETTLE = 'transform 260ms cubic-bezier(0.22, 0.61, 0.36, 1)';

/**
 * Свайп уліво, що відкриває дію під елементом.
 *
 * Сама дія (кнопка «Видалити») лежить ПІД карткою, а картка від'їжджає
 * вліво й показує її. Так зроблено в пошті й месенджерах, і саме тому
 * жест не треба пояснювати.
 *
 * Що тут важливо і чому саме так:
 *
 * — зсув пишеться ПРЯМО в style картки, а не в стан React. Спершу тут
 *   був setState на кожному pointermove: картку з фото, кольорами й
 *   кнопками перемальовувало шістдесят разів на секунду, і палець
 *   помітно обганяв її. Тепер React про рух не знає зовсім, а стан
 *   зберігає лише те, відкрита дія чи ні;
 *
 * — запис іде одним кадром через requestAnimationFrame: на дотику
 *   pointermove приходить частіше, ніж екран устигає малювати;
 *
 * — працює лише на дотику й пері, миша ігнорується. На комп'ютері та
 *   сама дія живе на правій кнопці, а тягнути картку мишею ніхто не
 *   здогадається, зате випадково зачепити при виділенні тексту —
 *   легко;
 *
 * — вісь вирішується ОДИН раз, після перших 8px руху. Палець рідко йде
 *   строго горизонтально: без замикання осі кожне гортання сторінки
 *   трохи совало б картку вбік. Пішов уздовж — це гортання, і жест
 *   відпускає палець браузеру;
 *
 * — `touch-action: pan-y pinch-zoom` на самій картці. Він віддає
 *   браузеру вертикальну прокрутку й масштаб, а горизонталь лишає нам;
 *
 * — після горизонтального жесту ковтаємо click. Інакше палець, що
 *   відпустили над кнопкою «Додати», натиснув би її;
 *
 * — поки дію відкрито, тап по самій картці її ЗАКРИВАЄ, а не натискає
 *   те, що під пальцем.
 */
export function useSwipeReveal<T extends HTMLElement = HTMLDivElement>({
  enabled,
  revealWidth = 88,
}: Options) {
  /** Лише «відкрито чи ні» — саме положення живе в DOM. */
  const [open, setOpen] = useState(false);

  const offsetRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const suppressClickRef = useRef(false);
  /** Сама картка: її ж style і рухаємо. */
  const cardRef = useRef<T | null>(null);
  const frameRef = useRef<number | null>(null);
  const pendingRef = useRef(0);

  /**
   * Поставити картку в положення.
   *
   * `animate: false` — під пальцем: перехід вимкнено, інакше картка
   * відставала б від нього рівно на його тривалість.
   * Нуль повертає `transform` у порожнечу: навіть translateX(0) робить
   * картку контейнером для position: fixed усередині неї.
   */
  const place = useCallback((value: number, animate: boolean) => {
    const el = cardRef.current;
    if (!el) return;
    el.style.transition = animate ? SETTLE : 'none';
    el.style.transform = value ? 'translateX(' + value + 'px)' : '';
  }, []);

  /** Рух під пальцем — не частіше за кадр екрана. */
  const drag = useCallback((value: number) => {
    offsetRef.current = value;
    pendingRef.current = value;
    if (frameRef.current !== null) return;
    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = null;
      place(pendingRef.current, false);
    });
  }, [place]);

  const settle = useCallback((value: number) => {
    if (frameRef.current !== null) {
      window.cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    offsetRef.current = value;
    place(value, true);
    setOpen(value !== 0);
  }, [place]);

  const close = useCallback(() => settle(0), [settle]);

  // Жест вимкнули (скажімо, змінилася роль) — картка стає на місце.
  useEffect(() => {
    if (!enabled && offsetRef.current !== 0) settle(0);
  }, [enabled, settle]);

  // Слухачі одного жесту не мають пережити розмонтування картки.
  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
    },
    [],
  );

  // Відкриту дію закриває дотик будь-де поза цією карткою.
  useEffect(() => {
    if (!open) return;
    const onOutside = (event: PointerEvent) => {
      // Обгортка, а не сама картка: кнопка «Видалити» лежить поруч із
      // карткою, і дотик по ній не є дотиком «ззовні».
      const wrap = cardRef.current?.parentElement;
      if (wrap && wrap.contains(event.target as Node)) return;
      close();
    };
    document.addEventListener('pointerdown', onOutside, true);
    return () => document.removeEventListener('pointerdown', onOutside, true);
  }, [open, close]);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (!enabled || event.pointerType === 'mouse') return;

      suppressClickRef.current = false;

      const startX = event.clientX;
      const startY = event.clientY;
      const base = offsetRef.current;
      const pointerId = event.pointerId;
      let axis: 'x' | 'y' | null = null;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const { signal } = controller;

      const onMove = (moved: PointerEvent) => {
        if (moved.pointerId !== pointerId) return;
        const dx = moved.clientX - startX;
        const dy = moved.clientY - startY;

        if (axis === null) {
          if (Math.hypot(dx, dy) < 8) return;
          axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
          if (axis === 'y') {
            controller.abort();
            return;
          }
          suppressClickRef.current = true;
        }

        // Лише вліво й не далі за ширину дії: тягнути картку вправо за
        // її місце або відкривати порожнечу за кнопкою нема сенсу.
        drag(Math.max(-revealWidth, Math.min(0, base + dx)));
      };

      const finish = (ended: PointerEvent) => {
        if (ended.pointerId !== pointerId) return;
        controller.abort();
        if (axis !== 'x') return;
        // Відпустили далі за половину — дія лишається відкритою.
        settle(offsetRef.current < -revealWidth / 2 ? -revealWidth : 0);
        // click приходить одразу за pointerup; якщо не прийшов —
        // прапорець не має проковтнути наступний звичайний тап.
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 400);
      };

      window.addEventListener('pointermove', onMove, { signal });
      window.addEventListener('pointerup', finish, { signal });
      window.addEventListener('pointercancel', finish, { signal });
    },
    [enabled, revealWidth, drag, settle],
  );

  const onClickCapture = useCallback(
    (event: ReactMouseEvent<HTMLElement>) => {
      if (suppressClickRef.current || offsetRef.current !== 0) {
        event.preventDefault();
        event.stopPropagation();
        suppressClickRef.current = false;
        if (offsetRef.current !== 0) close();
      }
    },
    [close],
  );

  // У стилі лишився тільки touch-action: положення картки задає DOM.
  const style: CSSProperties | undefined = enabled
    ? { touchAction: 'pan-y pinch-zoom' }
    : undefined;

  return {
    open,
    close,
    bind: enabled ? { ref: cardRef, onPointerDown, onClickCapture } : {},
    style,
  };
}

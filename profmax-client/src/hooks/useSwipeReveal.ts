import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';

interface Options {
  /** Жест увімкнено лише там, де за ним є дія (у менеджера). */
  enabled: boolean;
  /** Наскільки відкривається дія праворуч, у пікселях. */
  revealWidth?: number;
}

/**
 * Свайп уліво, що відкриває дію під елементом.
 *
 * Сама дія (кнопка «Видалити») лежить ПІД карткою, а картка від'їжджає
 * вліво й показує її. Так зроблено в пошті й месенджерах, і саме тому
 * жест не треба пояснювати.
 *
 * Що тут важливо і чому саме так:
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
 *   браузеру вертикальну прокрутку й масштаб, а горизонталь лишає нам.
 *   Без нього браузер забирав би горизонтальний рух собі ще до того,
 *   як ми вирішимо вісь;
 *
 * — після горизонтального жесту ковтаємо click. Інакше палець, що
 *   відпустили над кнопкою «Додати», натиснув би її;
 *
 * — поки дію відкрито, тап по самій картці її ЗАКРИВАЄ, а не натискає
 *   те, що під пальцем. Відкрита дія — окремий стан, і перший дотик
 *   мусить із нього вивести, а не діяти в ньому наосліп.
 */
export function useSwipeReveal({ enabled, revealWidth = 88 }: Options) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);

  // Зсув дублюється в ref: обробники руху живуть на window і бачать
  // значення з моменту натискання, а не свіже зі стану.
  const offsetRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const suppressClickRef = useRef(false);
  // Обгортка картки — щоб дотик по кнопці «Видалити» не вважався
  // «дотиком ззовні» й не закривав дію.
  const wrapRef = useRef<HTMLElement | null>(null);

  const apply = (value: number) => {
    offsetRef.current = value;
    setOffset(value);
  };

  const close = useCallback(() => apply(0), []);

  // Жест вимкнули (скажімо, змінилась роль) — картка стає на місце.
  // Виводимо зі стану, а не скидаємо його ефектом: скидання в ефекті —
  // це зайвий рендер із карткою, ще зсунутою вбік.
  const shown = enabled ? offset : 0;

  // Слухачі одного жесту не мають пережити розмонтування картки.
  useEffect(() => () => abortRef.current?.abort(), []);

  // Відкриту дію закриває дотик будь-де поза цією карткою.
  useEffect(() => {
    if (shown === 0) return;
    const onOutside = (event: PointerEvent) => {
      const wrap = wrapRef.current;
      if (wrap && wrap.contains(event.target as Node)) return;
      close();
    };
    document.addEventListener('pointerdown', onOutside, true);
    return () => document.removeEventListener('pointerdown', onOutside, true);
  }, [shown, close]);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (!enabled || event.pointerType === 'mouse') return;

      wrapRef.current = event.currentTarget.parentElement;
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
          setDragging(true);
          suppressClickRef.current = true;
        }

        // Лише вліво й не далі за ширину дії: тягнути картку вправо за
        // її місце або відкривати порожнечу за кнопкою нема сенсу.
        apply(Math.max(-revealWidth, Math.min(0, base + dx)));
      };

      const finish = (ended: PointerEvent) => {
        if (ended.pointerId !== pointerId) return;
        controller.abort();
        if (axis !== 'x') return;
        setDragging(false);
        // Відпустили далі за половину — дія лишається відкритою.
        apply(offsetRef.current < -revealWidth / 2 ? -revealWidth : 0);
        // click приходить одразу за pointerup; якщо не прийшов — прапорець
        // не має проковтнути наступний звичайний тап.
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 400);
      };

      window.addEventListener('pointermove', onMove, { signal });
      window.addEventListener('pointerup', finish, { signal });
      window.addEventListener('pointercancel', finish, { signal });
    },
    [enabled, revealWidth],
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

  const style: CSSProperties | undefined = enabled
    ? {
        // Без transform у спокої: навіть translateX(0) робить картку
        // контейнером для position: fixed усередині неї.
        transform: shown ? `translateX(${shown}px)` : undefined,
        transition: dragging ? 'none' : 'transform 0.2s ease',
        touchAction: 'pan-y pinch-zoom',
      }
    : undefined;

  return {
    open: shown !== 0,
    close,
    bind: enabled ? { onPointerDown, onClickCapture } : {},
    style,
  };
}

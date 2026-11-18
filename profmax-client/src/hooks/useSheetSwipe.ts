import { useCallback, useEffect, useRef, useState } from 'react';

interface Options {
  /** Закрити аркуш. Викликається, коли протягнули далі за поріг. */
  onClose: () => void;
  /** Жест живе лише на телефоні: на комп'ютері аркуша немає. */
  enabled: boolean;
  /** Скільки треба протягнути вниз, щоб аркуш закрився. */
  closeAt?: number;
}

// ============================================================
//  useSheetSwipe — закривання нижнього аркуша протягуванням униз
//
//  Жест починається З РУЧКИ вгорі аркуша, а не з будь-якого місця:
//  усередині прокручується вміст, і тягнути за нього означало б щоразу
//  вибирати між «гортаю» і «закриваю». Смужка над заголовком саме про
//  це й натякає.
//
//  Рух і відпускання слухаються на WINDOW, а не на самій ручці. Палець
//  легко з'їжджає з вузької смуги, а на телефоні ще й виходить за межу
//  екрана; зі слухачами лише на елементі аркуш у такому разі лишався б
//  висіти напіввідкритим — відпускання до нього просто не доходить.
//
//  Хук нічого не малює: він віддає дві порції пропсів — на ручку й на
//  сам аркуш, — а як вони виглядають, вирішує компонент.
// ============================================================

export function useSheetSwipe({ onClose, enabled, closeAt = 110 }: Options) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startY = useRef<number | null>(null);
  // Той самий зсув у ref: слухачі на window створюються один раз, і
  // читати з них стан через замикання означало б читати застаріле.
  const offsetRef = useRef(0);

  const apply = useCallback((value: number) => {
    offsetRef.current = value;
    setOffset(value);
  }, []);

  useEffect(() => {
    if (!dragging) return;

    const controller = new AbortController();
    const { signal } = controller;

    const onMove = (event: PointerEvent) => {
      if (startY.current === null) return;
      // Тільки вниз: угору аркуш і так упирається у свою межу, а
      // від'ємний зсув відкривав би смугу під ним.
      apply(Math.max(0, event.clientY - startY.current));
    };

    const finish = () => {
      startY.current = null;
      setDragging(false);
      if (offsetRef.current > closeAt) onClose();
      else apply(0);
    };

    window.addEventListener('pointermove', onMove, { signal });
    window.addEventListener('pointerup', finish, { signal });
    window.addEventListener('pointercancel', finish, { signal });

    return () => controller.abort();
  }, [dragging, apply, onClose, closeAt]);

  /** Скинути зсув — при відкритті аркуша заново. */
  const reset = useCallback(() => {
    startY.current = null;
    setDragging(false);
    apply(0);
  }, [apply]);

  const handleProps = {
    onPointerDown: (event: React.PointerEvent) => {
      // Права кнопка миші жестом не є; на комп'ютері аркуша немає зовсім.
      if (!enabled || event.button !== 0) return;
      startY.current = event.clientY;
      setDragging(true);
    },
  };

  const sheetProps = {
    style: offset
      ? // Поки палець тягне — рухаємо аркуш за ним і вимикаємо перехід,
        // інакше він відставав би від пальця на його тривалість.
        // Повернення на місце анімує CSS.
        ({ transform: `translateY(${offset}px)`, transition: 'none' } as const)
      : undefined,
  };

  return { handleProps, sheetProps, reset, dragging };
}

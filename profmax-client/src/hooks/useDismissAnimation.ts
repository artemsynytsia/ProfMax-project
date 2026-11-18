import { useCallback, useEffect, useRef, useState } from 'react';

// ============================================================
//  useDismissAnimation — вікно має ЗАЇЖДЖАТИ назад, а не зникати
//
//  Аркуш виїжджає знизу плавно, а закривався миттєво: тап повз нього —
//  і шторки просто немає. Поява й зникнення мають бути однієї природи,
//  інакше закриття читається як збій, а не як дія.
//
//  Хук не малює нічого. Він лише тримає ознаку «зараз зачиняємось» —
//  її компонент вішає класом на підкладку й панель, а CSS робить рух, —
//  і відкладає справжнє onClose до кінця анімації. Саме тому вікно
//  встигає доїхати: доки таймер не спрацював, компонент ще змонтований.
//
//  Кому рух заважає (prefers-reduced-motion), для того анімації немає
//  зовсім — і чекати теж нема чого, вікно закривається одразу.
// ============================================================

/** Стільки ж, скільки триває анімація закриття в стилях. */
const DURATION = 200;

export function useDismissAnimation(onClose: () => void, duration = DURATION) {
  const [closing, setClosing] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const requestClose = useCallback(() => {
    // Другий тап поки вікно зачиняється нічого не пришвидшує: таймер уже
    // йде, а повторний запуск лише подовжив би зникання.
    if (timerRef.current !== null) return;

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) {
      onClose();
      return;
    }

    setClosing(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      // Ознаку знімаємо ОБОВ'ЯЗКОВО: там, де компонент не зникає з
      // дерева (вікно характеристик живе в самій картці), вона лишилася
      // б увімкненою, і наступне відкриття почалося б із кадру зникання.
      setClosing(false);
      onClose();
    }, duration);
  }, [onClose, duration]);

  return { closing, requestClose };
}

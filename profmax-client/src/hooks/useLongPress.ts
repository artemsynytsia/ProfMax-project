import { useCallback, useEffect, useRef } from 'react';

interface Options {
  /**
   * Що зробити, коли утримання дотривало до кінця.
   *
   * `rect` — коробка того елемента, який тримали. Потрібна тому, що
   * жест висить на ДВОХ різних пунктах (у шапці й у нижній навігації),
   * а попап, який він відкриває, має стати саме біля натиснутого. Хто
   * саме спрацював, знає тільки сама подія.
   */
  onLongPress: (rect: DOMRect) => void;
  /** Скільки тримати. 480 мс — довше за випадковий дотик, коротше за нетерпіння. */
  delay?: number;
  /** Наскільки палець може зсунутись і це все ще утримання, а не гортання. */
  moveTolerance?: number;
}

/**
 * Довге утримання як спосіб відкрити щось поверх звичайної дії.
 *
 * Місць застосування два — пункт «Профіль» у шапці й він же в нижній
 * навігації, — і поведінка має бути однаковою до мілісекунди, інакше
 * жест доведеться вчити двічі.
 *
 * Що тут важливо і чому саме так:
 *
 * — слухачі руху й відпускання вішаються на WINDOW, а не на сам
 *   елемент. Палець нерідко з'їжджає з кнопки ще до того, як його
 *   піднімуть; з обробниками на елементі таймер лишався б жити, і
 *   попап вискакував би через півсекунди після того, як людина вже
 *   передумала;
 *
 * — знімаються вони через AbortController, а не по одному. Слухачів
 *   чотири, знімати їх треба всі разом і рівно ті самі екземпляри, що
 *   вішали; спроба зробити це вручну вимагала б, щоб `cleanup`
 *   посилався сам на себе;
 *
 * — після спрацювання ковтаємо наступний click. Браузер надішле його
 *   так само, як після звичайного тапу, і NavLink під нами перейде на
 *   /profile — тобто попап відкриється й одразу зникне разом зі
 *   сторінкою, що під ним змінилася;
 *
 * — `preventDefault()` на pointerdown тут НЕ ставимо, хоч у спеці й
 *   стояло. На дотику це скасовує сумісні мишачі події, а разом з ними
 *   і click, тобто ламає звичайний тап по тому самому пункту. Системне
 *   меню посилання на iOS прибирається з боку CSS —
 *   `-webkit-touch-callout: none` на самому пункті (див.
 *   header.shared.module.css).
 */
export function useLongPress({ onLongPress, delay = 480, moveTolerance = 10 }: Options) {
  const timerRef = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number } | null>(null);
  // Жест уже спрацював — наступний click належить йому, а не переходу.
  const firedRef = useRef(false);
  // Усі слухачі одного натискання разом.
  const abortRef = useRef<AbortController | null>(null);
  // Елемент, який тримають зараз. Запам'ятовуємо на pointerdown: до
  // моменту спрацювання таймера події вже немає, а коробку треба
  // віддати саме того пункту, з якого жест почався.
  const targetRef = useRef<HTMLElement | null>(null);
  // Свіже посилання на колбек: таймер запускається один раз, а
  // обробник до моменту спрацювання може змінитись разом із рендером.
  const callbackRef = useRef(onLongPress);

  useEffect(() => {
    callbackRef.current = onLongPress;
  }, [onLongPress]);

  const cleanup = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    originRef.current = null;
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const fire = useCallback(() => {
    firedRef.current = true;
    const target = targetRef.current;
    cleanup();
    // Коротко — це підтвердження дотику, а не сигнал тривоги. Пристрої
    // без вібромотора (і весь desktop) просто не мають цього методу.
    navigator.vibrate?.(15);
    if (target) callbackRef.current(target.getBoundingClientRect());
  }, [cleanup]);

  // Таймер переживе розмонтування (перехід між сторінками під час
  // утримання) — і спрацює вже нікуди.
  useEffect(() => cleanup, [cleanup]);

  const onPointerDown = useCallback(
    (event: React.PointerEvent) => {
      // Права кнопка приходить окремою подією contextmenu — тут її
      // пропускаємо, інакше жест зарахується двічі.
      if (event.button !== 0) return;

      cleanup();
      firedRef.current = false;
      targetRef.current = event.currentTarget as HTMLElement;
      originRef.current = { x: event.clientX, y: event.clientY };

      const controller = new AbortController();
      abortRef.current = controller;
      const { signal } = controller;

      // Палець зсунувся більше, ніж на допуск, — це гортання.
      const onMove = (moved: PointerEvent) => {
        const origin = originRef.current;
        if (!origin) return;

        const shift = Math.hypot(moved.clientX - origin.x, moved.clientY - origin.y);
        if (shift > moveTolerance) cleanup();
      };

      window.addEventListener('pointerup', cleanup, { signal });
      window.addEventListener('pointercancel', cleanup, { signal });
      window.addEventListener('pointermove', onMove, { signal });
      // Сторінка поїхала під пальцем — теж гортання. capture: true, бо
      // прокручується внутрішній контейнер, і до window подія інакше
      // не дійде.
      window.addEventListener('scroll', cleanup, { capture: true, signal });

      timerRef.current = window.setTimeout(fire, delay);
    },
    [cleanup, delay, fire, moveTolerance],
  );

  const onContextMenu = useCallback(
    (event: React.MouseEvent) => {
      // Комп'ютер: нижньої навігації там немає, а утримання лівої
      // кнопки на посиланні — жест, якого ніхто не знає. Права кнопка
      // означає рівно те саме, що утримання на телефоні.
      const rect = event.currentTarget.getBoundingClientRect();
      event.preventDefault();
      cleanup();
      firedRef.current = true;
      callbackRef.current(rect);
    },
    [cleanup],
  );

  const onClick = useCallback((event: React.MouseEvent) => {
    if (!firedRef.current) return;
    firedRef.current = false;
    // NavLink переходить лише якщо подію не скасували — саме на це
    // розраховано (react-router викликає наш onClick першим).
    event.preventDefault();
    event.stopPropagation();
  }, []);

  return { onPointerDown, onContextMenu, onClick };
}

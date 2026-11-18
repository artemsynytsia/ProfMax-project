import { useLayoutEffect, useRef } from 'react';

// ============================================================
//  useKeepActiveVisible — обраний пункт ряду має бути видним одразу
//
//  Ряди категорій і підрозділів каталогу на телефоні не вміщаються й
//  прокручуються вбік. Прокрутка живе в самому елементі, а кожен перехід
//  між розділами малює ряд заново — тобто з нульовою прокруткою. Через
//  це «Підвіконники», останні в ряду, після відкриття свого розділу
//  опинялися за краєм екрана: сторінка виглядала так, ніби нічого не
//  вибрано, хоч розділ уже відкрився.
//
//  Рахуємо scrollLeft самі, а не кличемо scrollIntoView: той заразом
//  тягне ВЕРТИКАЛЬНУ прокрутку сторінки, і каталог смикався б до шапки
//  при кожному перемиканні розділу.
//
//  useLayoutEffect, а не useEffect: прокрутка має стати на місце до
//  першого кадру, інакше видно, як ряд від'їжджає вже після появи.
// ============================================================

export function useKeepActiveVisible<
  L extends HTMLElement = HTMLUListElement,
  A extends HTMLElement = HTMLAnchorElement,
>(
  /** Що саме зараз обране: зміниться — ряд наздожене новий пункт. */
  active: unknown,
  /** Вимикається там, де ряд не прокручується (випадайка в шапці). */
  enabled = true,
) {
  const listRef = useRef<L | null>(null);
  const activeRef = useRef<A | null>(null);

  useLayoutEffect(() => {
    if (!enabled) return;
    const list = listRef.current;
    const item = activeRef.current;
    if (!list || !item) return;
    // Ряд помістився цілком — рухати нічого.
    if (list.scrollWidth <= list.clientWidth) return;

    // По координатах на екрані, а не по offsetLeft: offsetLeft рахується
    // від найближчого позиціонованого предка, а він у двох рядів різний.
    const listBox = list.getBoundingClientRect();
    const itemBox = item.getBoundingClientRect();
    const delta = itemBox.left - listBox.left - (list.clientWidth - itemBox.width) / 2;
    if (Math.abs(delta) < 1) return;
    list.scrollLeft += delta;
  }, [active, enabled]);

  return { listRef, activeRef };
}

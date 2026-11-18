import { useEffect, useState } from 'react';

export interface ViewportBox {
  /** Висота ВИДИМОЇ частини сторінки, тобто без клавіатури. */
  height: number;
  /** Наскільки видима частина зсунута вниз від верху layout-в'юпорта. */
  offsetTop: number;
}

// ============================================================
//  useVisualViewport — де саме зараз видима частина екрана
//
//  Навіщо. У браузері два в'юпорти, і при відкритій клавіатурі вони
//  розходяться:
//
//    layout viewport  — те, від чого рахується position: fixed. Він НЕ
//                       міняється, коли з'являється клавіатура;
//    visual viewport  — те, що людина справді бачить. Він і меншає, і
//                       зсувається.
//
//  Через це нижній аркуш, прибитий до низу через position: fixed,
//  опиняється частково під клавіатурою: його низ лежить там, де екран
//  уже закінчився. Виглядає це як «аркуш обрізало знизу».
//
//  На Android це лікує interactive-widget=resizes-content у мета-тезі
//  viewport: Chrome тоді стискає сам layout. Safari на iOS цього
//  значення НЕ розуміє — там єдиний спосіб дізнатися правду це
//  visualViewport, і саме тому баг видно на телефоні, а на комп'ютері
//  при звуженні вікна все гаразд: без клавіатури в'юпорти збігаються.
//
//  Хук нічого не малює. Він лише повертає коробку видимої частини, а
//  куди її прикласти — вирішує компонент.
// ============================================================

export function useVisualViewport(active: boolean): ViewportBox | null {
  const [box, setBox] = useState<ViewportBox | null>(null);

  useEffect(() => {
    const viewport = window.visualViewport;

    // Немає API — немає й поправки: компонент лишиться на звичайному
    // inset: 0, як було. Це не гірше за теперішнє, просто без лікування.
    //
    // Скидати коробку тут не треба: неактивний хук її просто не віддає
    // (див. return нижче). Інакше вимкнення означало б зайвий рендер.
    if (!active || !viewport) return;

    const update = () => setBox({ height: viewport.height, offsetTop: viewport.offsetTop });

    update();
    // resize — поява й зникнення клавіатури; scroll — її ж зсув, коли
    // браузер підкручує сторінку до поля, у яке щойно тицьнули.
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    // Третій, підстраховий: поворот екрана й зміна розміру вікна
    // приходять сюди завжди, тоді як visualViewport у деяких складаннях
    // на них мовчить. Зайвий виклик update коштує одного читання двох
    // чисел, тож дублювання тут дешевше за пропущену подію.
    window.addEventListener('resize', update);

    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [active]);

  // Поки хук неактивний, віддаємо null незалежно від того, що лишилося
  // в стані з минулого разу: інакше закритий аркуш ніс би з собою
  // розміри, зняті при відкритій клавіатурі.
  return active ? box : null;
}

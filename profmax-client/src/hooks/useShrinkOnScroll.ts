import { useEffect, useState } from 'react';

// ============================================================
//  useShrinkOnScroll — нижній острівець меншає, коли читають далі
//
//  Гортають ВНИЗ (тобто читають далі) — бар стискається: лишаються самі
//  значки, ширина сідає до них. Гортають ВГОРУ — повертається повний
//  вигляд із підписами. Обидва стани робочі: у стислому кнопки такі
//  самі й так само натискаються, менший лише вигляд.
//
//  Чому не за позицією, а за напрямком. «Внизу сторінки — стислий»
//  нічого не дає на коротких сторінках, де прокрутки майже немає.
//  Напрямок же відповідає наміру: рухаюсь далі — прибери зайве; повертаюсь
//  назад — швидше за все, шукаю навігацію.
//
//  Поріг у 8px обов'язковий. Без нього бар мерехтів би на інерційному
//  скролі iOS: там напрямок раз у раз міняється на пів пікселя, і кожна
//  така зміна перемикала б стан.
// ============================================================

export function useShrinkOnScroll(enabled = true, threshold = 8): boolean {
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    if (!enabled) return;

    let last = window.scrollY;
    let scheduled = false;

    const onScroll = () => {
      // Один замір на кадр: подія scroll приходить частіше, ніж екран
      // устигає малювати.
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        const y = window.scrollY;
        const dy = y - last;
        if (Math.abs(dy) < threshold) return;
        last = y;
        // Біля самого верху бар завжди повний: там немає «далі», від
        // якого ховатися.
        setCompact(y > 40 && dy > 0);
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [enabled, threshold]);

  return compact;
}

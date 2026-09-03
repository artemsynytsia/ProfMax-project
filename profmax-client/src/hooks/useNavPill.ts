import { useCallback, useEffect, useLayoutEffect, type RefObject } from 'react';
import { useLocation } from 'react-router-dom';

// ============================================================
//  useNavPill — рухома підкладка активного пункту нижньої навігації
//
//  Доти активний пункт просто фарбувався: підкладка зникала під одним
//  значком і в тому ж кадрі з'являлася під іншим. Тепер підкладка одна
//  на весь ряд і переїжджає між пунктами.
//
//  Чому не самим CSS. Ширина пункту не задана числом — вона ділиться
//  між ними через flex: 1 і залежить від довжини підписів, які в
//  кожній ролі свої й ще й міняються з мовою. Порахувати, куди стати
//  підкладці, можна тільки вимірявши сам елемент.
//
//  Хук нічого не малює: він лише кладе на контейнер три змінні —
//  --pill-x, --pill-w і --pill-o. Усе інше робить ::before у CSS.
//  Через це один і той самий хук годиться трьом оболонкам із трьома
//  різними наборами пунктів.
// ============================================================

export function useNavPill(navRef: RefObject<HTMLElement | null>) {
  const location = useLocation();

  const measure = useCallback(() => {
    const nav = navRef.current;
    if (!nav) return;

    // aria-current="page" NavLink проставляє сам, і це надійніше за
    // клас із CSS-модуля: імена класів після збірки захешовані.
    const active = nav.querySelector<HTMLElement>('[aria-current="page"]');

    // Активного пункту може не бути зовсім — наприклад, менеджер
    // відкрив сторінку, якої в навігації немає. Ховаємо підкладку, а не
    // лишаємо її під випадковим пунктом.
    if (!active) {
      nav.style.setProperty('--pill-o', '0');
      return;
    }

    const navBox = nav.getBoundingClientRect();
    const box = active.getBoundingClientRect();

    nav.style.setProperty('--pill-x', `${box.left - navBox.left}px`);
    nav.style.setProperty('--pill-w', `${box.width}px`);
    nav.style.setProperty('--pill-o', '1');
  }, [navRef]);

  // Перший замір — синхронно, до відмальовки. Через rAF він не годиться:
  // у прихованій або фоновій вкладці кадри не видаються взагалі, і
  // підкладка лишалася б невидимою, поки на застосунок не глянуть. А
  // саме так його й відкривають — з іншої вкладки.
  useLayoutEffect(measure, [measure, location.pathname]);

  // Другий, уже кадром пізніше: підписи набрані DM Sans, і поки шрифт
  // не приїхав, ширина пункту інша. Тут rAF доречний — це уточнення, а
  // не сам замір.
  useEffect(() => {
    const frame = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(frame);
  }, [measure, location.pathname]);

  // Поворот екрана, поява клавіатури, зміна мови — ширина пунктів
  // міняється без зміни маршруту.
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;

    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    // Самі пункти теж: підпис може стати довшим, а ряд лишитися тієї
    // самої ширини.
    nav.querySelectorAll(':scope > *').forEach((child) => observer.observe(child));

    return () => observer.disconnect();
  }, [measure, navRef]);
}

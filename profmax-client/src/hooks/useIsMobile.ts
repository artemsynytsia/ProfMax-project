import { useEffect, useState } from 'react';

// ============================================================
//  useIsMobile — чи ми на телефонній ширині
//
//  Не всяку різницю між телефоном і комп'ютером можна виразити в CSS.
//  Вікно, яке на комп'ютері поповер, а на телефоні окремий екран на всю
//  площу, — це РІЗНА розмітка з різними ролями для читалки, а не той
//  самий блок в інших координатах. Тому питаємо ширину в JS.
//
//  Той самий поріг, що в медіазапитах застосунку. Одне число в одному
//  місці: коли розійдуться CSS і JS, вікно на 641px буде поповером зі
//  стилями повного екрана, і зрозуміти це з коду буде важко.
// ============================================================

/** Той самий поріг, що @media (max-width: 640px) по всьому проєкту. */
export const MOBILE_QUERY = '(max-width: 640px)';

/**
 * Компактна оболонка: шапка з лого й гамбургером і нижня навігація.
 * Ширше за телефон — планшети й повернутий телефон теж: там рядок шапки
 * ПК не вміщається, а змішана «планшетна» шапка плутала.
 * Той самий поріг, що @media (max-width: 1024px) у стилях оболонок.
 */
export const COMPACT_QUERY = '(max-width: 1024px)';

export function useIsMobile(mediaQuery: string = MOBILE_QUERY): boolean {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(mediaQuery).matches,
  );

  useEffect(() => {
    const query = window.matchMedia(mediaQuery);
    const onChange = () => setIsMobile(query.matches);
    query.addEventListener('change', onChange);
    // Ширина могла змінитися між першим рендером і підпискою — поворот
    // телефона встигає статися й за менший час.
    onChange();
    return () => query.removeEventListener('change', onChange);
  }, [mediaQuery]);

  return isMobile;
}

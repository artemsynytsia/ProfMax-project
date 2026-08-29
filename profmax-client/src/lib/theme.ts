// ============================================================
//  lib/theme.ts — одне місце, де тема застосовується до сторінки
//
//  Доти цим займалися двоє: main.tsx ставив атрибут при старті, а
//  сторінка профілю — при перемиканні. Обидва писали те саме, і третю
//  річ, яку тепер треба робити разом з ними (колір смуги стану), довелося
//  б дописувати двічі.
// ============================================================

import type { ThemeMode } from '../type';

/** Ключ у сховищі. Той самий, що читає main.tsx при першому кадрі. */
export const THEME_KEY = 'profmax-theme';

/**
 * Колір, який система бере для смуги під годинником у встановленому
 * застосунку. Це ті самі кольори, що й тло сторінки в index.css:
 * смуга має продовжувати сторінку, а не бути окремим елементом.
 */
const BAR_COLOR: Record<ThemeMode, string> = {
  light: '#F9F7F4',
  dark: '#18191A',
};

/**
 * Застосувати тему до документа.
 *
 * Три речі, і всі три обовʼязкові:
 *
 *   • data-theme — за ним ідуть усі стилі застосунку;
 *   • color-scheme — за ним браузер малює СВОЄ: смуги прокрутки,
 *     стандартні поля, календар у datetime-local. Без нього в темній
 *     темі вони лишалися світлими плямами;
 *   • theme-color — колір смуги стану на телефоні. Саме через нього
 *     верх екрана в темній темі виглядав білим, ніби це браузер.
 */
export function applyTheme(mode: ThemeMode) {
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.style.colorScheme = mode;

  // Тег може ще не існувати: index.html його має, але сторінку могли
  // відкрити з кешу старої версії.
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.content = BAR_COLOR[mode];
}

/** Тема з минулого разу; світла, поки вибору не було. */
export function readStoredTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    // Сховище недоступне (приватний режим) — лишається світла.
    return 'light';
  }
}

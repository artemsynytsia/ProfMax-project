// ============================================================
//  lib/theme.ts — одне місце, де тема застосовується до сторінки
//
//  Доти цим займалися двоє: main.tsx ставив атрибут при старті, а
//  сторінка профілю — при перемиканні. Обидва писали те саме, і третю
//  річ, яку тепер треба робити разом з ними (колір смуги стану),
//  довелося б дописувати двічі.
//
//  Тут же живе різниця між ВИБОРОМ людини й ТЕМОЮ на екрані. Це не одне
//  й те саме: «як у системі» — теж вибір, але тема при ньому міняється
//  сама, коли телефон перемикається на нічний режим.
// ============================================================

import type { ThemeMode } from '../type';

/** Що обрала людина. 'system' — рішення віддане операційній системі. */
export type ThemePreference = 'system' | ThemeMode;

/** Ключ у сховищі. Той самий, що читає main.tsx при першому кадрі. */
export const THEME_KEY = 'profmax-theme';

/**
 * Колір, який система бере для смуги під годинником у встановленому
 * застосунку. Ті самі кольори, що й тло сторінки в index.css: смуга має
 * продовжувати сторінку, а не бути окремим елементом.
 */
const BAR_COLOR: Record<ThemeMode, string> = {
  light: '#F9F7F4',
  dark: '#18191A',
};

const DARK_QUERY = '(prefers-color-scheme: dark)';

/** Що зараз каже система. Поза браузером — світла. */
export function systemTheme(): ThemeMode {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

/** Вибір людини → тема на екрані. */
export function resolveTheme(preference: ThemePreference): ThemeMode {
  return preference === 'system' ? systemTheme() : preference;
}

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

  /*
   * Тег СТВОРЮЄМО ЗАНОВО, а не правимо content на місці.
   *
   * Заміна самого значення — те, що тут було, — доходить не до всіх
   * браузерів: Safari перечитує theme-color, коли тег з'являється в
   * <head>, а не коли в ньому змінився атрибут. Через це смуга над
   * сторінкою лишалася кольором старої теми, доки сторінку не
   * перезавантажать — саме те, на що скаржився власник.
   *
   * Тег може й не існувати зовсім: index.html його має, але сторінку
   * могли відкрити з кешу старої версії.
   */
  const colour = BAR_COLOR[mode];
  const meta = document.createElement('meta');
  meta.name = 'theme-color';
  meta.content = colour;

  const previous = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  previous.forEach((tag) => tag.remove());
  document.head.appendChild(meta);
}

/**
 * Вибір із минулого разу.
 *
 * За умовчанням — 'system': застосунок, який відкривається світлим о
 * другій ночі, коли весь телефон уже темний, виглядає зламаним.
 * Порожнє сховище означає, що людина ще нічого не вирішувала, а не що
 * вона хоче світлу.
 */
export function readStoredPreference(): ThemePreference {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    return saved === 'dark' || saved === 'light' ? saved : 'system';
  } catch {
    // Сховище недоступне (приватний режим) — питаємо систему.
    return 'system';
  }
}

/** Записати вибір. 'system' зберігаємо саме рядком, а не порожнечею:
    інакше «повернути як у системі» не відрізнити від «ще не обирав». */
export function storePreference(preference: ThemePreference) {
  try {
    window.localStorage.setItem(THEME_KEY, preference);
  } catch {
    // Сховище недоступне — вибір проживе до кінця сеансу.
  }
}

/**
 * Стежити за нічним режимом системи.
 *
 * Потрібно лише при виборі 'system', але підписку тримаємо завжди:
 * вимикати й вмикати її на кожну зміну вибору дорожче, ніж один
 * слухач, який просто нічого не робить.
 *
 * @returns функція відписки
 */
export function watchSystemTheme(onChange: (mode: ThemeMode) => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};

  const query = window.matchMedia(DARK_QUERY);
  const handler = (event: MediaQueryListEvent) => onChange(event.matches ? 'dark' : 'light');
  query.addEventListener('change', handler);
  return () => query.removeEventListener('change', handler);
}

// hooks/useTheme.ts
import { useEffect, useState } from 'react';
import type { ThemeMode } from '../type';

const readTheme = (): ThemeMode =>
  (typeof document !== 'undefined' && (document.documentElement.dataset.theme as ThemeMode)) || 'light';

export function useTheme(): ThemeMode {
  const [theme, setTheme] = useState<ThemeMode>(readTheme);

  useEffect(() => {
    const handler = () => setTheme(readTheme());
    window.addEventListener('themechange', handler);
    window.addEventListener('storage', handler);
    return () => {
      window.removeEventListener('themechange', handler);
      window.removeEventListener('storage', handler);
    };
  }, []);

  return theme;
}
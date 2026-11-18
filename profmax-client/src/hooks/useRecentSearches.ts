import { useCallback, useState } from 'react';

// ============================================================
//  useRecentSearches — що людина вже шукала
//
//  Зберігається в localStorage цього пристрою, а не на сервері: історія
//  пошуку потрібна тут і зараз, а не між пристроями, і питати заради
//  неї акаунт — зайве. Гість теж має свою.
//
//  Порядок — найсвіжіше першим, повтор запиту піднімає його нагору.
//  Порівняння без огляду на регістр: «Двері» і «двері» — той самий
//  запит, і тримати обидва означало б засмітити список тим самим.
// ============================================================

const KEY = 'profmax-recent-searches';

/** Скільки запитів пам'ятаємо. Більше — і список перестає бути списком. */
const MAX = 8;

function read(): string[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Чужі дані: у сховищі могло лежати що завгодно, зокрема з іншої
    // версії застосунку.
    return parsed.filter((item): item is string => typeof item === 'string' && item.trim() !== '').slice(0, MAX);
  } catch {
    // Приватний режим забороняє сховище — просто живемо без історії.
    return [];
  }
}

function write(items: string[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    /* Не змогли зберегти — не біда, це лише зручність. */
  }
}

export function useRecentSearches() {
  const [items, setItems] = useState<string[]>(read);

  const add = useCallback((query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setItems((prev) => {
      const next = [trimmed, ...prev.filter((item) => item.toLowerCase() !== trimmed.toLowerCase())].slice(0, MAX);
      write(next);
      return next;
    });
  }, []);

  const remove = useCallback((query: string) => {
    setItems((prev) => {
      const next = prev.filter((item) => item !== query);
      write(next);
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    setItems([]);
    write([]);
  }, []);

  return { items, add, remove, clear };
}

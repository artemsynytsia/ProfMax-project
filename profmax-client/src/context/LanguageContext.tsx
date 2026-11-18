import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ApiError, apiFetch } from "../lib/api";

// ============================================================
//  LanguageContext — одна мова на весь застосунок
//
//  До цього мова жила лише в ProfilePage: перемикач змінював текст
//  тільки на тій сторінці, а головна, чат і картки товарів лишались
//  українськими. Тепер вибір мови зберігається тут і доступний усім.
//
//  Розподіл обов'язків:
//    • статичні надписи інтерфейсу — словники на клієнті (безкоштовно,
//      і формулювання кращі за машинні);
//    • змінний контент (чат, назви товарів, адреси) — через наш бекенд,
//      який уже сам говорить з Google Translate.
// ============================================================

export type Language = "uk" | "en";

const STORAGE_KEY = "profmax-language";

// Межі одного запиту на переклад — трохи нижче за серверні
// (routes/translate.js: 60 рядків, 8000 символів, 1200 на рядок), щоб
// частина гарантовано проходила, а не відхилялася цілком.
const MAX_TEXTS_PER_REQUEST = 50;
const MAX_CHARS_PER_REQUEST = 7000;
const MAX_CHARS_PER_TEXT = 1200;
/** Мова, якою написаний контент у базі та в коді. */
export const SOURCE_LANGUAGE: Language = "uk";

interface LanguageContextValue {
  language: Language;
  setLanguage: (next: Language) => void;
  /** Перекладає масив рядків. Для української повертає їх без змін. */
  translateMany: (texts: string[]) => Promise<string[]>;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

const readStoredLanguage = (): Language => {
  if (typeof window === "undefined") return SOURCE_LANGUAGE;
  const value = window.localStorage.getItem(STORAGE_KEY);
  return value === "uk" || value === "en" ? value : SOURCE_LANGUAGE;
};

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(readStoredLanguage);

  // Кеш перекладів на клієнті: та сама назва товару в списку зустрічається
  // багато разів, і без кешу ми б ганяли зайві запити на бекенд.
  const cacheRef = useRef<Map<string, string>>(new Map());

  // Чи налаштований переклад на сервері. Питаємо один раз: якщо ключа немає,
  // немає сенсу слати запити, які все одно повернуть 503.
  // null — ще не знаємо, тоді пробуємо (і дізнаємось з першої відповіді).
  const isEnabledRef = useRef<boolean | null>(null);
  // Запит статусу тримаємо як проміс, а не просто пишемо результат у ref:
  // усі картки монтуються одночасно й питали б переклад ще до відповіді.
  // Тепер вони чекають на один спільний запит.
  const statusPromiseRef = useRef<Promise<boolean> | null>(null);

  const checkEnabled = useCallback(async (): Promise<boolean> => {
    if (isEnabledRef.current !== null) return isEnabledRef.current;

    if (!statusPromiseRef.current) {
      statusPromiseRef.current = apiFetch<{ enabled: boolean }>("/api/translate/status")
        .then((res) => res.enabled)
        .catch(() => false)
        .then((enabled) => {
          isEnabledRef.current = enabled;
          return enabled;
        });
    }

    return statusPromiseRef.current;
  }, []);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, language);
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
  }, []);

  const translateMany = useCallback(
    async (texts: string[]): Promise<string[]> => {
      // Джерельна мова — нічого перекладати не треба
      if (language === SOURCE_LANGUAGE) return texts;
      // Ключа на сервері немає — не сміттимо запитами, які повернуть 503
      if (!(await checkEnabled())) return texts;

      const result = [...texts];
      const missing: string[] = [];
      const missingIndexes: number[] = [];

      texts.forEach((text, index) => {
        if (!text || !text.trim()) return;
        const key = `${language} ${text}`;
        const cached = cacheRef.current.get(key);
        if (cached !== undefined) {
          result[index] = cached;
        } else {
          missing.push(text);
          missingIndexes.push(index);
        }
      });

      if (missing.length === 0) return result;

      // Частинами, а не одним запитом. Сервер (routes/translate.js) бере
      // до 60 рядків і 8000 символів за раз і відхиляє запит ЦІЛКОМ, якщо
      // їх більше. Для карток товару цього вистачало, а розмова в чаті
      // легко довша — і доти не перекладалося жодне повідомлення.
      const batches: number[][] = [];
      let current: number[] = [];
      let chars = 0;
      missing.forEach((text, i) => {
        // Такий рядок сервер не прийме взагалі — лишаємо оригінал.
        if (text.length > MAX_CHARS_PER_TEXT) return;
        if (current.length >= MAX_TEXTS_PER_REQUEST || chars + text.length > MAX_CHARS_PER_REQUEST) {
          batches.push(current);
          current = [];
          chars = 0;
        }
        current.push(i);
        chars += text.length;
      });
      if (current.length) batches.push(current);

      for (const batch of batches) {
        try {
          const res = await apiFetch<{ translations: string[] }>("/api/translate", {
            method: "POST",
            body: JSON.stringify({
              texts: batch.map((i) => missing[i]),
              target: language,
              source: SOURCE_LANGUAGE,
            }),
          });

          batch.forEach((i, k) => {
            const translated = res.translations[k] ?? missing[i];
            result[missingIndexes[i]] = translated;
            cacheRef.current.set(`${language} ${missing[i]}`, translated);
          });
        } catch (err) {
          // Переклад — не критична функція: якщо бекенд недоступний або ключ
          // не налаштований, показуємо оригінальний текст замість помилки.
          // 503 означає "ключа немає" — запам'ятовуємо й більше не питаємо.
          if (err instanceof ApiError && err.status === 503) {
            isEnabledRef.current = false;
          }
          // Решту частин не шлемо: якщо впала одна, наступні впадуть так
          // само, а ліміт запитів на хвилину спільний.
          break;
        }
      }

      return result;
    },
    [language, checkEnabled],
  );

  const value = useMemo<LanguageContextValue>(
    () => ({ language, setLanguage, translateMany }),
    [language, setLanguage, translateMany],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used within LanguageProvider");
  return ctx;
}

/**
 * Перекладає набір рядків і повертає їх у тому ж порядку.
 * Поки переклад їде, віддає оригінали — інтерфейс не блимає порожнім.
 */
export function useTranslated(texts: string[]): string[] {
  const { language, translateMany } = useLanguage();
  const [translated, setTranslated] = useState<string[]>(texts);
  // Рядки часто передають новим масивом щорендеру — порівнюємо за вмістом,
  // інакше ефект ішов би в нескінченний цикл.
  const signature = JSON.stringify(texts);

  useEffect(() => {
    let cancelled = false;
    const source = JSON.parse(signature) as string[];

    if (language === SOURCE_LANGUAGE) {
      setTranslated(source);
      return;
    }

    translateMany(source).then((next) => {
      if (!cancelled) setTranslated(next);
    });

    return () => {
      cancelled = true;
    };
  }, [signature, language, translateMany]);

  return translated;
}

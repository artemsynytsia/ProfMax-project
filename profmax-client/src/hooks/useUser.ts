import type { UserRole } from "../type/index";
import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../lib/api";

export interface User {
  id: number | string;
  name: string;
  role: UserRole;
  // тільки для MANAGER та WORKER
  login?: string | null;
  // тільки для CUSTOMER
  phone?: string | null;
  lastName?: string | null;
  address?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
}

interface MeUser {
  id: number;
  first_name?: string | null;
  last_name?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  avatar_url?: string | null;
  role: "customer" | "manager" | "worker";
}

const AUTH_CHANGED_EVENT = "profmax-auth-changed";

/**
 * Повідомити застосунок, що сесія змінилася (вхід або вихід).
 * ProfilePage веде власний стан у localStorage, а решта сторінок читає
 * useUser() — без цього сигналу привітання на головній оновлювалося б
 * лише після перезавантаження сторінки.
 */
export function notifyAuthChanged() {
  // Кеш більше не дійсний: наступний читач має піти на сервер.
  cache = null;
  inFlight = null;
  window.dispatchEvent(new CustomEvent(AUTH_CHANGED_EVENT));
}

// Бекенд віддає роль малими літерами ('customer'), фронтенд історично
// оперує великими ('CUSTOMER') — нормалізуємо один раз тут, на межі API.
const normalizeRole = (role: MeUser["role"]): UserRole => role.toUpperCase() as UserRole;

const mapUser = (raw: MeUser): User => ({
  id: raw.id,
  name: raw.first_name || "",
  lastName: raw.last_name ?? null,
  role: normalizeRole(raw.role),
  phone: raw.phone ?? null,
  email: raw.email ?? null,
  address: raw.address ?? null,
  avatarUrl: raw.avatar_url ?? null,
});

// ============================================================
//  Один запит «хто я» на весь застосунок
//
//  useUser() викликають ДВАНАДЦЯТЬ компонентів — шапка, нижня
//  навігація, сторінки, картки. Кожен вів власний стан і сам ходив на
//  /api/auth/me, тож одне завантаження сторінки давало дванадцять
//  однакових запитів і дванадцять червоних рядків у консолі. Саме
//  звідси й бралася «купа помилок» у F12.
//
//  Тепер відповідь одна на всіх: перший читач починає запит, решта
//  чекає на той самий проміс, а результат лишається в кеші до сигналу
//  про зміну сесії. Контекст тут був би зайвим — стан глобальний за
//  своєю природою, а хуком користуються й у місцях, які провайдером не
//  обгорнеш.
// ============================================================

let cache: { user: User | null } | null = null;
let inFlight: Promise<User | null> | null = null;

/** Ті, хто зараз показує користувача на екрані. */
const listeners = new Set<(user: User | null) => void>();

async function fetchMe(): Promise<User | null> {
  try {
    // Гість — це не помилка, а звичайна відповідь: сервер віддає
    // { user: null }. Старіший сервер на те саме питання відповідає
    // 401, і його ловить catch нижче — обидві форми означають одне.
    const data = await apiFetch<{ user: MeUser | null }>("/api/auth/me");
    return data?.user ? mapUser(data.user) : null;
  } catch {
    return null;
  }
}

function load(): Promise<User | null> {
  if (cache) return Promise.resolve(cache.user);
  if (inFlight) return inFlight;

  inFlight = fetchMe().then((user) => {
    cache = { user };
    inFlight = null;
    listeners.forEach((listener) => listener(user));
    return user;
  });

  return inFlight;
}

export function useUser() {
  // Якщо відповідь уже є, беремо її одразу: перехід між сторінками не
  // має щоразу показувати скелетон над тим, що ми вже знаємо.
  const [user, setUser] = useState<User | null>(() => cache?.user ?? null);
  const [isLoading, setIsLoading] = useState(() => cache === null);

  const refetch = useCallback(async () => {
    cache = null;
    inFlight = null;
    setIsLoading(true);
    const next = await load();
    setUser(next);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    let alive = true;

    // Підписка ПЕРЕД запитом: інакше відповідь, що прийшла між рендером
    // і підпискою, дісталася б лише тому, хто її почав.
    const listener = (next: User | null) => {
      if (alive) setUser(next);
    };
    listeners.add(listener);

    load().then((next) => {
      if (!alive) return;
      setUser(next);
      setIsLoading(false);
    });

    return () => {
      alive = false;
      listeners.delete(listener);
    };
  }, []);

  // Перепитуємо сервер після входу/виходу
  useEffect(() => {
    const handler = () => {
      setIsLoading(cache === null);
      load().then((next) => setUser(next));
    };
    window.addEventListener(AUTH_CHANGED_EVENT, handler);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, handler);
  }, []);

  const isCustomer = user?.role === "CUSTOMER";
  const isManager = user?.role === "MANAGER";
  const isWorker = user?.role === "WORKER";

  return { user, isLoading, isCustomer, isManager, isWorker, refetch };
}

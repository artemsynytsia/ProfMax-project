import type { UserRole } from "../type/index";
import { useState, useEffect, useCallback } from "react";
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

export function useUser() {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await apiFetch<{ user: MeUser }>("/api/auth/me");
      setUser(mapUser(data.user));
    } catch {
      // Не авторизований — це не помилка застосунку, а звичайний стан гостя
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const isCustomer = user?.role === "CUSTOMER";
  const isManager = user?.role === "MANAGER";
  const isWorker = user?.role === "WORKER";

  return { user, isLoading, isCustomer, isManager, isWorker, refetch };
}

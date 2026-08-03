import type { UserRole } from "../type/index";
import { useState, useEffect } from "react";

export interface User {
  id: number | string;
  name: string;
  role: UserRole;
  // тільки для MANAGER та WORKER
  login?: string | null;
  // тільки для CUSTOMER — гість без логіну
  phone?: string | null;
  lastName?: string | null;
  address?: string | null;
}
 
export function useUser() {
  const [user, setUser] = useState<User | null>(null);
 
  useEffect(() => {
    try {
      const raw = localStorage.getItem("currentUser");
      if (raw) setUser(JSON.parse(raw) as User);
    } catch {
      setUser(null);
    }
 
    const onStorage = (e: StorageEvent) => {
      if (e.key === "currentUser") {
        try { setUser(e.newValue ? JSON.parse(e.newValue) : null); }
        catch { setUser(null); }
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
 
  const isCustomer = user?.role === "CUSTOMER";
  const isManager  = user?.role === "MANAGER";
  const isWorker   = user?.role === "WORKER";
 
  return { user, isCustomer, isManager, isWorker };
}
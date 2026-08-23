import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import NotificationIcon from "../assets/icons/notification.svg?react";
import CancelIcon from "../assets/icons/cancel.svg?react";
import styles from "./Notification.module.css";

export interface AppNotification {
  id: string;
  message: string;
  createdAt: number;
}

interface NotificationContextValue {
  history: AppNotification[];
  notify: (message: string) => void;
  clearHistory: () => void;
}

const STORAGE_KEY = "profmax-notifications";
const AUTO_DISMISS_MS = 4200;

const NotificationContext = createContext<NotificationContextValue | null>(null);

const readStoredHistory = (): AppNotification[] => {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AppNotification[]) : [];
  } catch {
    return [];
  }
};

const createId = () =>
  typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `note-${Date.now()}`;

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [history, setHistory] = useState<AppNotification[]>(readStoredHistory);
  const [toast, setToast] = useState<AppNotification | null>(null);
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
    } catch {
      /* сховище недоступне — просто не зберігаємо */
    }
  }, [history]);

  useEffect(() => () => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
  }, []);

  const notify = useCallback((message: string) => {
    const entry: AppNotification = { id: createId(), message, createdAt: Date.now() };
    setHistory((prev) => [entry, ...prev].slice(0, 50));
    setToast(entry);

    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    dismissTimer.current = setTimeout(() => setToast(null), AUTO_DISMISS_MS);
  }, []);

  const clearHistory = useCallback(() => setHistory([]), []);

  return (
    <NotificationContext.Provider value={{ history, notify, clearHistory }}>
      {children}

      <div className={styles.toastLayer} aria-live="polite">
        {toast && (
          <div className={styles.toast} role="status" key={toast.id}>
            <span className={styles.toastIcon}>
              <NotificationIcon />
              <span className={styles.toastIconDot} aria-hidden="true" />
            </span>
            <p className={styles.toastText}>{toast.message}</p>
            <button
              type="button"
              className={styles.toastClose}
              onClick={() => setToast(null)}
              aria-label="Закрити сповіщення"
            >
              <CancelIcon className={styles.toastCloseIcon} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error("useNotifications must be used within NotificationProvider");
  return ctx;
}

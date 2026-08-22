import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { API_BASE } from "../lib/api";
import { useUser } from "../hooks/useUser";
import { useNotifications } from "./NotificationContext";
import { useLanguage } from "./LanguageContext";
import {
  REQUEST_EVENT_COPY,
  type RequestCreatedPayload,
  type RequestUpdatedPayload,
} from "./requestEvents.copy";

export interface ChatMessagePayload {
  id: number;
  sender_id: number;
  sender_role: "customer" | "manager" | "worker";
  message: string;
  created_at: string;
  /** Шлях до фото чи відео; null у звичайного текстового повідомлення. */
  attachment_url?: string | null;
  attachment_type?: "image" | "video" | null;
  /** Проставляється при редагуванні; null — повідомлення не змінювали. */
  edited_at?: string | null;
}

type MessageHandler = (threadId: number, message: ChatMessagePayload) => void;
type MessageDeletedHandler = (threadId: number, messageId: number) => void;

interface ChatSocketContextValue {
  hasUnread: boolean;
  onMessage: (handler: MessageHandler) => () => void;
  /** Повідомлення відредаговане автором — треба замінити наявне. */
  onMessageUpdated: (handler: MessageHandler) => () => void;
  onMessageDeleted: (handler: MessageDeletedHandler) => () => void;
  markThreadRead: (threadId: number) => void;
  /**
   * Заявки змінилися — комусь треба перечитати список.
   *
   * Сповіщення показує сам контекст (воно потрібне скрізь), а от
   * ПЕРЕЧИТУВАННЯ стосується лише тих сторінок, які цей список
   * показують. Тому підписка окрема.
   */
  onRequestsChanged: (handler: () => void) => () => void;
}

const ChatSocketContext = createContext<ChatSocketContextValue | null>(null);

export function ChatSocketProvider({ children }: { children: ReactNode }) {
  const { user } = useUser();
  const { notify } = useNotifications();
  const { language } = useLanguage();
  const [unreadThreadIds, setUnreadThreadIds] = useState<Set<number>>(new Set());
  const requestHandlersRef = useRef<Set<() => void>>(new Set());

  // Мова й notify живуть у ref, а не в залежностях ефекту із сокетом:
  // інакше перемикання мови рвало б і піднімало з'єднання заново, а
  // разом із ним губилися б підписки на чат.
  //
  // Оновлюємо їх у власному ефекті, а не просто присвоєнням у тілі
  // компонента: запис у ref під час рендеру — це побічна дія, і React
  // не гарантує, коли саме рендер відбудеться.
  const notifyRef = useRef(notify);
  const languageRef = useRef(language);

  useEffect(() => {
    notifyRef.current = notify;
    languageRef.current = language;
  }, [notify, language]);
  // Обробники з ChatPage (поки відкрита сторінка чату) — у ref, бо
  // Set/callback не повинні тригерити переприв'язку сокета.
  const handlersRef = useRef<Set<MessageHandler>>(new Set());
  const updatedHandlersRef = useRef<Set<MessageHandler>>(new Set());
  const deletedHandlersRef = useRef<Set<MessageDeletedHandler>>(new Set());

  useEffect(() => {
    if (!user) return;

    // withCredentials — щоб httpOnly-кука token (той самий JWT, що й REST)
    // поїхала разом з хендшейком; сервер нею й авторизує сокет.
    const socket: Socket = io(API_BASE, { withCredentials: true });

    socket.on("chat:message", ({ threadId, message }: { threadId: number; message: ChatMessagePayload }) => {
      handlersRef.current.forEach((handler) => handler(threadId, message));

      // Власне надіслане повідомлення не рахуємо як "непрочитане для мене"
      if (message.sender_id === user.id && message.sender_role === user.role.toLowerCase()) return;
      setUnreadThreadIds((prev) => new Set(prev).add(threadId));
    });

    // Редагування й видалення не можна доганяти звичайним опитуванням:
    // воно тягне лише повідомлення з id більшим за курсор, а тут
    // змінюються вже отримані. Тому окремі події.
    socket.on("chat:message-updated", ({ threadId, message }: { threadId: number; message: ChatMessagePayload }) => {
      updatedHandlersRef.current.forEach((handler) => handler(threadId, message));
    });

    socket.on("chat:message-deleted", ({ threadId, messageId }: { threadId: number; messageId: number }) => {
      deletedHandlersRef.current.forEach((handler) => handler(threadId, messageId));
    });

    // ─── Заявки ───────────────────────────────────────────────
    //
    // Сервер шле подію в кімнату ролі: 'request:new' бачать усі
    // менеджери, 'request:updated' — тільки той клієнт, чиєї заявки
    // це стосується. Тобто фільтрувати за адресатом тут не потрібно,
    // це вже зробила кімната.
    //
    // Це доповнення до push, а не заміна: push будить того, хто
    // застосунок закрив, а тост — того, хто дивиться в екран.
    socket.on("request:new", (payload: RequestCreatedPayload) => {
      const copy = REQUEST_EVENT_COPY[languageRef.current];
      notifyRef.current(
        copy.created(payload.kind, payload.customerName?.trim() || copy.someone, payload.address),
      );
      requestHandlersRef.current.forEach((handler) => handler());
    });

    socket.on("request:updated", (payload: RequestUpdatedPayload) => {
      const copy = REQUEST_EVENT_COPY[languageRef.current];
      const locale = languageRef.current === "uk" ? "uk-UA" : "en-GB";
      const when = payload.scheduledAt
        ? new Date(payload.scheduledAt).toLocaleString(locale, {
            day: "2-digit",
            month: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
          })
        : "";

      const text =
        payload.action === "confirm"
          ? copy.confirmed
          : payload.action === "worker"
            ? copy.workerAssigned
            : payload.action === "schedule"
              ? copy.scheduled(when)
              : copy.paymentChosen;
      notifyRef.current(text);
      requestHandlersRef.current.forEach((handler) => handler());
    });

    return () => {
      socket.disconnect();
    };
  }, [user]);

  const value = useMemo<ChatSocketContextValue>(
    () => ({
      hasUnread: unreadThreadIds.size > 0,
      onMessage: (handler) => {
        handlersRef.current.add(handler);
        return () => handlersRef.current.delete(handler);
      },
      onMessageUpdated: (handler) => {
        updatedHandlersRef.current.add(handler);
        return () => updatedHandlersRef.current.delete(handler);
      },
      onMessageDeleted: (handler) => {
        deletedHandlersRef.current.add(handler);
        return () => deletedHandlersRef.current.delete(handler);
      },
      onRequestsChanged: (handler) => {
        requestHandlersRef.current.add(handler);
        return () => requestHandlersRef.current.delete(handler);
      },
      markThreadRead: (threadId) => {
        setUnreadThreadIds((prev) => {
          if (!prev.has(threadId)) return prev;
          const next = new Set(prev);
          next.delete(threadId);
          return next;
        });
      },
    }),
    [unreadThreadIds],
  );

  return <ChatSocketContext.Provider value={value}>{children}</ChatSocketContext.Provider>;
}

export function useChatSocket() {
  const ctx = useContext(ChatSocketContext);
  if (!ctx) throw new Error("useChatSocket must be used within ChatSocketProvider");
  return ctx;
}

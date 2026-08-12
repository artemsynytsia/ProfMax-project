import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { API_BASE } from "../lib/api";
import { useUser } from "../hooks/useUser";

export interface ChatMessagePayload {
  id: number;
  sender_id: number;
  sender_role: "customer" | "manager" | "worker";
  message: string;
  created_at: string;
  /** Шлях до фото чи відео; null у звичайного текстового повідомлення. */
  attachment_url?: string | null;
  attachment_type?: "image" | "video" | null;
}

type MessageHandler = (threadId: number, message: ChatMessagePayload) => void;

interface ChatSocketContextValue {
  hasUnread: boolean;
  onMessage: (handler: MessageHandler) => () => void;
  markThreadRead: (threadId: number) => void;
}

const ChatSocketContext = createContext<ChatSocketContextValue | null>(null);

export function ChatSocketProvider({ children }: { children: ReactNode }) {
  const { user } = useUser();
  const [unreadThreadIds, setUnreadThreadIds] = useState<Set<number>>(new Set());
  // Обробники з ChatPage (поки відкрита сторінка чату) — у ref, бо
  // Set/callback не повинні тригерити переприв'язку сокета.
  const handlersRef = useRef<Set<MessageHandler>>(new Set());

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

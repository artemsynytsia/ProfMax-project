import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import styles from "./ChatPage.module.css";
import ProfileIcon from "../../../../assets/icons/profile.svg?react";
import ChevronIcon from "../../../../assets/icons/chevron.svg?react";
import ManagerCharacter from "../../../animations/ManagerCharacter";
import { useUser } from "../../../../hooks/useUser";
import { apiFetch } from "../../../../lib/api";
import { useChatSocket, type ChatMessagePayload } from "../../../../context/ChatSocketContext";
import { ChatMessagesSkeleton } from "../../../shared/Skeletons";

type ThreadType = "order" | "support" | "internal";

interface ChatThread {
  id: number;
  customer_id: number | null;
  order_id: number | null;
  thread_type: ThreadType;
  status: string;
  employee_id: number | null;
}

type ChatMessage = ChatMessagePayload;

type Section = "manager" | "worker";

export default function ChatPage() {
  const { user } = useUser();
  const { onMessage, markThreadRead } = useChatSocket();

  const [supportThread, setSupportThread] = useState<ChatThread | null>(null);
  const [orderThread, setOrderThread] = useState<ChatThread | null>(null);
  const [expandedSection, setExpandedSection] = useState<Section>("manager");
  const [messages, setMessages] = useState<Record<number, ChatMessage[]>>({});
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isLoadingThreads, setIsLoadingThreads] = useState(true);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  // Курсор "after" тримаємо в ref, а не в стані — інакше setInterval
  // ловить застаріле замикання і кожен полінг тягне ті самі повідомлення.
  const afterIdsRef = useRef<Record<number, number>>({});

  // ── Завантажуємо мої треди ──
  const loadThreads = useCallback(async () => {
    try {
      const threads = await apiFetch<ChatThread[]>("/api/chat/threads");
      setSupportThread(threads.find((t) => t.thread_type === "support") ?? null);
      setOrderThread(threads.find((t) => t.thread_type === "order") ?? null);
    } catch {
      // Гість без активних тредів — це нормальний стан, не помилка
    } finally {
      setIsLoadingThreads(false);
    }
  }, []);

  useEffect(() => {
    loadThreads();
  }, [loadThreads]);

  const activeThread = expandedSection === "manager" ? supportThread : orderThread;

  // ── Підвантажуємо/опитуємо повідомлення активного треду ──
  const loadMessages = useCallback(async (threadId: number) => {
    const after = afterIdsRef.current[threadId] ?? 0;
    try {
      const fresh = await apiFetch<ChatMessage[]>(`/api/chat/threads/${threadId}/messages?after=${after}`);
      if (fresh.length) {
        afterIdsRef.current[threadId] = fresh[fresh.length - 1].id;
        // Захист від дублів: два одночасні виклики (polling + одразу після
        // відправки) можуть прочитати той самий курсор "after" раніше,
        // ніж хтось із них встигне його оновити.
        setMessages((prev) => {
          const existing = prev[threadId] ?? [];
          const existingIds = new Set(existing.map((m) => m.id));
          const newOnes = fresh.filter((m) => !existingIds.has(m.id));
          return newOnes.length ? { ...prev, [threadId]: [...existing, ...newOnes] } : prev;
        });
      }
    } catch {
      // мовчки пропускаємо один невдалий цикл опитування
    }
  }, []);

  // Відкритий розділ вважаємо прочитаним — і зараз, і коли в нього
  // приходить нове повідомлення, поки він на екрані.
  useEffect(() => {
    if (!activeThread) return;
    loadMessages(activeThread.id);
    markThreadRead(activeThread.id);
  }, [activeThread?.id, loadMessages, markThreadRead]);

  // Живі повідомлення з WebSocket замінюють опитування раз на кілька
  // секунд — сервер сам штовхає нове повідомлення одразу після запису в БД.
  useEffect(() => {
    return onMessage((threadId, message) => {
      if (!activeThread || threadId !== activeThread.id) return;
      markThreadRead(threadId);
      setMessages((prev) => {
        const existing = prev[threadId] ?? [];
        if (existing.some((m) => m.id === message.id)) return prev;
        afterIdsRef.current[threadId] = message.id;
        return { ...prev, [threadId]: [...existing, message] };
      });
    });
  }, [activeThread, onMessage, markThreadRead]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeThread && messages[activeThread.id]?.length]);

  // ── Надсилання повідомлення (створює тред, якщо його ще нема) ──
  const handleSend = async (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || isSending) return;

    setIsSending(true);
    try {
      let thread = activeThread;

      if (!thread) {
        const created = await apiFetch<{ threadId: number }>("/api/chat/threads", {
          method: "POST",
          body: JSON.stringify(expandedSection === "worker" && orderThread?.order_id ? { orderId: orderThread.order_id } : {}),
        });
        thread = { id: created.threadId, customer_id: null, order_id: null, thread_type: expandedSection === "manager" ? "support" : "order", status: "open", employee_id: null };
        if (expandedSection === "manager") setSupportThread(thread);
        else setOrderThread(thread);
      }

      await apiFetch<ChatMessage>(`/api/chat/threads/${thread.id}/messages`, {
        method: "POST",
        body: JSON.stringify({ message: text }),
      });

      setDraft("");
      // Одне джерело правди для стану messages — сам polling/fetch,
      // а не ручне дописування щойно надісланого повідомлення.
      await loadMessages(thread.id);
    } catch {
      // TODO: показати помилку через систему сповіщень, коли буде треба
    } finally {
      setIsSending(false);
    }
  };

  const renderMessages = (threadId: number | undefined) => {
    const list = threadId ? messages[threadId] ?? [] : [];
    // Поки треди ще їдуть з сервера, невідомо чи розмова порожня —
    // показувати "повідомлень немає" в цей момент було б брехнею.
    if (isLoadingThreads) {
      return <ChatMessagesSkeleton />;
    }
    if (!list.length) {
      return <p className={styles.emptyMessages}>Повідомлень поки немає — напишіть перше!</p>;
    }
    return (
      <div className={styles.messageList}>
        {list.map((m) => (
          <div
            key={m.id}
            className={`${styles.bubble} ${m.sender_role === "customer" ? styles.bubbleMine : styles.bubbleTheirs}`}
          >
            <p>{m.message}</p>
            <span className={styles.bubbleTime}>
              {new Date(m.created_at).toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" })}
            </span>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>
    );
  };

  return (
    <div className={styles.chatPage}>
      <div className={styles.chatHeader}>
        <div className={styles.chatHeaderText}>
          <div className={styles.logoRow}>
            <span className={styles.logoIcon}>🏠</span>
            <span className={styles.logoText}>
              <span className={styles.logoAccentP}>P</span>rof<span className={styles.logoAccentM}>M</span>ax
            </span>
          </div>
          <h1 className={styles.title}>
            Виникли запитання{user?.name ? `, ${user.name}` : ""}?
          </h1>
          <p className={styles.subtitle}>Наш працівник зв'яжеться з вами якомога швидше!</p>
        </div>
        <ManagerCharacter width={180} height={140} />
      </div>

      <div className={styles.sections}>
        <div className={styles.section}>
          <button
            type="button"
            className={styles.sectionToggle}
            onClick={() => setExpandedSection("manager")}
            aria-expanded={expandedSection === "manager"}
          >
            <ProfileIcon className={styles.sectionIcon} />
            <span>Менеджер</span>
            <ChevronIcon
              className={`${styles.sectionChevron} ${expandedSection === "manager" ? styles.sectionChevronOpen : ""}`}
            />
          </button>
          {expandedSection === "manager" && (
            <div className={styles.sectionBody}>{renderMessages(supportThread?.id)}</div>
          )}
        </div>

        <div className={styles.section}>
          <button
            type="button"
            className={`${styles.sectionToggle} ${!orderThread ? styles.sectionToggleDisabled : ""}`}
            onClick={() => orderThread && setExpandedSection("worker")}
            aria-expanded={expandedSection === "worker"}
            disabled={!orderThread}
          >
            <ProfileIcon className={styles.sectionIcon} />
            <span>Майстер</span>
          </button>
          {!orderThread && (
            <p className={styles.sectionHint}>З'явиться, коли буде оформлено заявку на замір</p>
          )}
          {expandedSection === "worker" && orderThread && (
            <div className={styles.sectionBody}>{renderMessages(orderThread.id)}</div>
          )}
        </div>
      </div>

      <form className={styles.messageBar} onSubmit={handleSend}>
        <span className={styles.messageBarPlus}>+</span>
        <input
          type="text"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={`Напишіть нашому ${expandedSection === "worker" ? "майстру" : "менеджеру"}`}
          disabled={isLoadingThreads || (expandedSection === "worker" && !orderThread)}
        />
      </form>
    </div>
  );
}

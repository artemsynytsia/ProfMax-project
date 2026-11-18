import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { io, type Socket } from "socket.io-client";
import { API_BASE, apiFetch } from "../lib/api";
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
  /** Шлях до вкладення; null у звичайного текстового повідомлення. */
  attachment_url?: string | null;
  /** 'file' — документ: pdf, таблиця, архів. Показується не картинкою,
      а рядком з назвою, бо показувати в ньому нічого. */
  attachment_type?: "image" | "video" | "file" | null;
  /** Назва, яку дала файлу людина. Документ від сусіднього документа
      відрізняє тільки вона. */
  attachment_name?: string | null;
  /** Проставляється при редагуванні; null — повідомлення не змінювали. */
  edited_at?: string | null;
}

type MessageHandler = (threadId: number, message: ChatMessagePayload) => void;
type MessageDeletedHandler = (threadId: number, messageId: number) => void;
/** Розмову дочитали — час прочитання обох сторін. */
type ThreadReadHandler = (
  threadId: number,
  stamps: { customer_read_at: string | null; employee_read_at: string | null },
) => void;

interface ChatSocketContextValue {
  hasUnread: boolean;
  onMessage: (handler: MessageHandler) => () => void;
  /** Повідомлення відредаговане автором — треба замінити наявне. */
  onMessageUpdated: (handler: MessageHandler) => () => void;
  onMessageDeleted: (handler: MessageDeletedHandler) => () => void;
  /** Співрозмовник дочитав розмову — треба пересунути «Переглянуто». */
  onThreadRead: (handler: ThreadReadHandler) => () => void;
  markThreadRead: (threadId: number) => void;
  /**
   * Заявки змінилися — комусь треба перечитати список.
   *
   * Сповіщення показує сам контекст (воно потрібне скрізь), а от
   * ПЕРЕЧИТУВАННЯ стосується лише тих сторінок, які цей список
   * показують. Тому підписка окрема.
   */
  onRequestsChanged: (handler: () => void) => () => void;
  /**
   * Хтось прийшов або пішов — четверта крапка статистики менеджера.
   *
   * Подія без чисел навмисно: панель перечитує їх тим самим запитом,
   * що й решту статистики. Інакше та сама відповідь складалася б у
   * двох місцях і розійшлася б із першої ж правки.
   */
  onPresenceChanged: (handler: () => void) => () => void;
  /**
   * Людина відкрила або закрила вікно заявки.
   *
   * Маршруту в нього немає — це модальне вікно поверх головної, — тож
   * із адреси сторінки його не видно. А саме воно й відрізняє «просто
   * дивиться каталог» від «оформлює заявку просто зараз».
   */
  reportRequestFlow: (active: boolean) => void;
}

/** Де людина зараз. Три значення, бо саме на три частки ділиться
    показник присутності: у чаті, оформлює заявку, просто дивиться. */
type PresenceWhere = "chat" | "request" | "app";

const ChatSocketContext = createContext<ChatSocketContextValue | null>(null);

/**
 * Коли людина востаннє ВІДКРИВАЛА кожну розмову.
 *
 * Стану «прочитано» на сервері немає, а без нього правило «останнім
 * писав не я» ніколи не гасне: розмова, де співрозмовник відповів
 * останнім, світилася позначкою вічно — після кожного входу знову, хоч
 * її вже сто разів відкривали. Саме це й виглядало як «мені хтось
 * написав» щоразу.
 *
 * Ключ на КОЖЕН профіль окремо: у застосунку є перемикач профілів, і
 * спільний ключ змішав би позначки різних людей в одному браузері.
 */
const seenKey = (userId: number | string) => `profmax-chat-read:${userId}`;

function readSeen(userId: number | string): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(seenKey(userId));
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function rememberSeen(userId: number | string, threadId: number) {
  try {
    const all = readSeen(userId);
    all[String(threadId)] = Date.now();
    window.localStorage.setItem(seenKey(userId), JSON.stringify(all));
  } catch {
    /* приватний режим — позначка проживе лише до перезавантаження */
  }
}

export function ChatSocketProvider({ children }: { children: ReactNode }) {
  const { user } = useUser();
  const { notify } = useNotifications();
  const { language } = useLanguage();
  const [unreadThreadIds, setUnreadThreadIds] = useState<Set<number>>(new Set());
  const requestHandlersRef = useRef<Set<() => void>>(new Set());
  const presenceHandlersRef = useRef<Set<() => void>>(new Set());

  // ── Присутність ──
  //
  // Сервер бачить, що з'єднання є, але не бачить, ЩО людина відкрила:
  // маршрут живе тільки в браузері. А різниця між «дивиться каталог» і
  // «сидить у чаті» — це весь сенс показника, тож сторінку називає сам
  // клієнт.
  //
  // Вікно заявки окремо від маршруту: воно модальне, поверх головної,
  // і адреса при цьому не міняється.
  const { pathname } = useLocation();
  const [inRequestFlow, setInRequestFlow] = useState(false);
  const where: PresenceWhere = inRequestFlow
    ? "request"
    : pathname.startsWith("/chat")
      ? "chat"
      : "app";

  // Сокет у ref, а не в стані: присутність надсилається з іншого
  // ефекту, і перестворювати з'єднання від зміни сторінки не можна —
  // разом із ним губилися б підписки чату.
  const socketRef = useRef<Socket | null>(null);
  const whereRef = useRef<PresenceWhere>(where);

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
  const readHandlersRef = useRef<Set<ThreadReadHandler>>(new Set());

  // ── Позначка непрочитаного при завантаженні сторінки ──
  //
  // Набір unreadThreadIds наповнювався ВИКЛЮЧНО живими подіями сокета,
  // тобто пам'ятав тільки те, що прийшло за поточний сеанс. Наслідок
  // сталий і непомітний: повідомлення, яке надійшло, поки застосунок був
  // закритий, позначки не запалювало взагалі, а перезавантаження
  // сторінки гасило її навіть тоді, коли непрочитане лишалося.
  //
  // Стану «прочитано» на сервері немає, і заводити його заради позначки
  // дорого. Але є те, з чого він видно: кожен тред у списку несе
  // last_sender_role. Якщо останнім писав НЕ я — черга за мною, і саме
  // це позначка й означає. Тим самим правилом ChatPage підсвічує рядки
  // у списку, тож позначка збігається з тим, що людина бачить поруч.
  useEffect(() => {
    if (!user) return;
    let alive = true;

    apiFetch<Array<{ id: number; last_sender_role?: string | null; last_message_at?: string | null }>>(
      '/api/chat/threads',
    )
      .then((threads) => {
        if (!alive) return;
        const mine = user.role.toLowerCase();
        const seen = readSeen(user.id);
        const unread = threads
          .filter((thread) => thread.last_sender_role && thread.last_sender_role !== mine)
          // …і відтоді розмову ще не відкривали. Без цієї умови позначка
          // не гасла ніколи.
          .filter((thread) => {
            const at = thread.last_message_at ? Date.parse(thread.last_message_at) : 0;
            return at > (seen[String(thread.id)] ?? 0);
          })
          .map((thread) => thread.id);

        // Додаємо, а не заміщаємо: поки летів запит, сокет міг уже
        // принести щось нове, і затирати його було б кроком назад.
        if (unread.length) setUnreadThreadIds((prev) => new Set([...prev, ...unread]));
      })
      .catch(() => {
        // Гість без розмов і будь-яка мережева невдача означають те
        // саме — «позначки немає», а не привід щось показувати.
      });

    return () => {
      alive = false;
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;

    // withCredentials — щоб httpOnly-кука token (той самий JWT, що й REST)
    // поїхала разом з хендшейком; сервер нею й авторизує сокет.
    const socket: Socket = io(API_BASE, { withCredentials: true });
    socketRef.current = socket;

    // Саме на 'connect', а не одразу: перше з'єднання ще летить, а
    // після обриву мережі socket.io підіймає його заново — і сервер
    // тоді знає лише те, що вкладка є, але не де вона.
    socket.on("connect", () => socket.emit("presence:where", whereRef.current));

    socket.on("presence:changed", () => {
      presenceHandlersRef.current.forEach((handler) => handler());
    });

    socket.on("chat:message", ({ threadId, message }: { threadId: number; message: ChatMessagePayload }) => {
      // Власне надіслане повідомлення не рахуємо як «непрочитане для мене»
      const mine =
        message.sender_id === user.id && message.sender_role === user.role.toLowerCase();

      // ПОЗНАЧКА ПЕРШОЮ, обробники сторінки — після неї. Саме порядок
      // тут і був багом: ChatPage у своєму обробнику викликає
      // markThreadRead для відкритого розділу, а цей рядок ставив
      // позначку назад тим самим тактом. Розділ, у який людина дивиться
      // просто зараз, лишався «непрочитаним», і зняти позначку вдавалося
      // тільки переходом на іншу сторінку й назад: там ефект викликав
      // markThreadRead ще раз, уже без додавання слідом.
      //
      // Обидва виклики — функціональні оновлення того самого стану, тож
      // React застосує їх у порядку черги: спершу додати, потім
      // прибрати. Для відкритого розділу підсумок — прочитано.
      if (!mine) setUnreadThreadIds((prev) => new Set(prev).add(threadId));

      handlersRef.current.forEach((handler) => handler(threadId, message));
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

    // Розмову дочитали.
    //
    // Подія несе ЧАС обох сторін, а не «прочитано так/ні»: напис
    // «Переглянуто» стоїть під конкретним повідомленням, і щоб знати,
    // під яким саме, потрібен момент, а не прапорець.
    socket.on(
      "chat:read",
      (payload: {
        threadId: number;
        customer_read_at: string | null;
        employee_read_at: string | null;
      }) => {
        readHandlersRef.current.forEach((handler) =>
          handler(payload.threadId, {
            customer_read_at: payload.customer_read_at,
            employee_read_at: payload.employee_read_at,
          }),
        );
      },
    );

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

      // Кожна дія має СВІЙ текст, а невідома не має жодного.
      //
      // Доти це був ланцюг тернарників, який закінчувався на
      // copy.paymentChosen — тобто БУДЬ-ЯКА дія поза трьома відомими
      // оголошувала клієнтові, що йому обрали інший спосіб оплати.
      // Сервер тим часом слав ще й 'quote' та 'worker-event', тож
      // натиснувши «Замір виконано» або вписавши суму, майстер
      // відправляв клієнтові повідомлення про оплату.
      const text = (() => {
        switch (payload.action) {
          case 'confirm':
            return copy.confirmed;
          case 'worker':
            return copy.workerAssigned;
          case 'schedule':
            return copy.scheduled(when);
          case 'payment':
            return copy.paymentChosen;
          case 'quote':
            return copy.quoteReady;
          case 'worker-event':
            // Клієнту цікаві саме ці два кроки: коли майстер виїхав і
            // коли закінчив. Решта подій виїзду — його внутрішня кухня.
            if (payload.kind === 'measure_on_way' || payload.kind === 'install_on_way') {
              return copy.workerOnWay;
            }
            if (payload.kind === 'measure_done' || payload.kind === 'install_done') {
              return copy.workerDone;
            }
            return null;
          case 'in_production':
            return copy.inProduction;
          case 'ready':
            return copy.orderReady;
          case 'delivered':
            return copy.orderDelivered;
          default:
            // Мовчання чесніше за вигаданий текст: список дій росте, і
            // кожна нова не має видавати себе за оплату.
            return null;
        }
      })();

      if (text) notifyRef.current(text);
      requestHandlersRef.current.forEach((handler) => handler());
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user]);

  // Перехід між сторінками — не привід чіпати саме з'єднання, тож
  // окремий ефект з власною залежністю.
  useEffect(() => {
    whereRef.current = where;
    socketRef.current?.emit("presence:where", where);
  }, [where]);

  // Підписки й markThreadRead оголошені ОКРЕМО від useMemo і з порожнім
  // списком залежностей: вони працюють лише з ref'ами й функціональними
  // оновленнями, тобто нічого зі стану їм не потрібно.
  //
  // Доти вони жили всередині useMemo із залежністю [unreadThreadIds] і
  // отримували нову тотожність від кожного прочитаного повідомлення.
  // Для ChatPage це означало ефекти, які перезапускалися на кожну
  // позначку: сокет-обробник переприв'язувався, а loadMessages ішов у
  // мережу зайвий раз.
  const onMessage = useCallback<ChatSocketContextValue["onMessage"]>((handler) => {
    handlersRef.current.add(handler);
    return () => handlersRef.current.delete(handler);
  }, []);

  const onMessageUpdated = useCallback<ChatSocketContextValue["onMessageUpdated"]>((handler) => {
    updatedHandlersRef.current.add(handler);
    return () => updatedHandlersRef.current.delete(handler);
  }, []);

  const onMessageDeleted = useCallback<ChatSocketContextValue["onMessageDeleted"]>((handler) => {
    deletedHandlersRef.current.add(handler);
    return () => deletedHandlersRef.current.delete(handler);
  }, []);

  const onThreadRead = useCallback<ChatSocketContextValue["onThreadRead"]>((handler) => {
    readHandlersRef.current.add(handler);
    return () => readHandlersRef.current.delete(handler);
  }, []);

  const onRequestsChanged = useCallback<ChatSocketContextValue["onRequestsChanged"]>((handler) => {
    requestHandlersRef.current.add(handler);
    return () => requestHandlersRef.current.delete(handler);
  }, []);

  const onPresenceChanged = useCallback<ChatSocketContextValue["onPresenceChanged"]>((handler) => {
    presenceHandlersRef.current.add(handler);
    return () => presenceHandlersRef.current.delete(handler);
  }, []);

  const reportRequestFlow = useCallback((active: boolean) => setInRequestFlow(active), []);

  const markThreadRead = useCallback((threadId: number) => {
    // Запам’ятовуємо НАЗАВЖДИ, а не лише в пам’яті сеансу: інакше
    // наступний вхід знову порахував би цю розмову непрочитаною.
    if (user) rememberSeen(user.id, threadId);
    setUnreadThreadIds((prev) => {
      if (!prev.has(threadId)) return prev;
      const next = new Set(prev);
      next.delete(threadId);
      return next;
    });
  }, [user]);

  const hasUnread = unreadThreadIds.size > 0;

  const value = useMemo<ChatSocketContextValue>(
    () => ({
      hasUnread,
      onMessage,
      onMessageUpdated,
      onMessageDeleted,
      onThreadRead,
      onRequestsChanged,
      onPresenceChanged,
      reportRequestFlow,
      markThreadRead,
    }),
    [
      hasUnread,
      onMessage,
      onMessageUpdated,
      onMessageDeleted,
      onThreadRead,
      onRequestsChanged,
      onPresenceChanged,
      reportRequestFlow,
      markThreadRead,
    ],
  );

  return <ChatSocketContext.Provider value={value}>{children}</ChatSocketContext.Provider>;
}

export function useChatSocket() {
  const ctx = useContext(ChatSocketContext);
  if (!ctx) throw new Error("useChatSocket must be used within ChatSocketProvider");
  return ctx;
}

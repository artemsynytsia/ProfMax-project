import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useScrollLock } from "../../../../hooks/useScrollLock";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import EditIcon from "../../../../assets/icons/edit.svg?react";
import DeleteIcon from "../../../../assets/icons/delete.svg?react";
import CancelIcon from "../../../../assets/icons/cancel.svg?react";
import BackIcon from "../../../../assets/icons/back.svg?react";
import styles from "./ChatPage.module.css";
import PhotoViewer from "../../../shared/PhotoViewer";
import ManagerIcon from "../../../../assets/icons/manager.svg?react";
import ManagerActiveIcon from '../../../../assets/icons/manager-active.svg?react'
import ManagerCharacter from "../../../animations/ManagerCharacter";
import WorkerIcon from "../../../../assets/icons/worker.svg?react";
import WorkerActiveIcon from '../../../../assets/icons/worker-active.svg?react'
import SendIcon from "../../../../assets/icons/send.svg?react";
// Гола галочка, намальована так само, як літачок: та сама сітка 24×24,
// той самий штрих у 2 і ті самі круглі кінці. Тут стояв approved.svg, а
// в ньому галочка не намальована, а ВИРІЗАНА в залитому колі — усередині
// круглої кнопки виходило коло в колі, тобто значок у значку.
import CheckIcon from "../../../../assets/icons/check.svg?react";
// lookfiles.svg переведено на currentColor: у файлі стояв зашитий
// stroke="black", і в темній темі значок зникав на темному тлі.
import MediaIcon from "../../../../assets/icons/lookfiles.svg?react";
import ProfileIcon from "../../../../assets/icons/profile.svg?react";
import { useUser } from "../../../../hooks/useUser";
import { useTranslated } from "../../../../context/LanguageContext";
import { API_BASE, apiFetch } from "../../../../lib/api";
import { useChatSocket, type ChatMessagePayload } from "../../../../context/ChatSocketContext";
import {
  ChatMessagesSkeleton,
  MediaGridSkeleton,
  PeopleListSkeleton,
} from "../../../shared/Skeletons";
import { useWorkerRequests } from "../../../../hooks/useWorkerRequests";
import { useIsMobile } from "../../../../hooks/useIsMobile";
import LoginModal from "../../shared/LoginModal";

type ThreadType = "order" | "support" | "internal";

interface ChatThread {
  id: number;
  customer_id: number | null;
  order_id: number | null;
  thread_type: ThreadType;
  status: string;
  employee_id: number | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  customer_avatar?: string | null;
  /** Стан клієнта: розмова з заблокованим лишається в списку — це
      історія, — але писати в неї вже нема кому, і сказати про це має
      сам рядок, а не мовчазна помилка при надсиланні. */
  customer_blocked_at?: string | null;
  customer_anonymized_at?: string | null;
  /** Ім'я майстра — для внутрішніх розмов, де клієнта немає. */
  worker_name?: string | null;
  worker_avatar?: string | null;
  last_message?: string | null;
  last_message_at?: string | null;
  /** Хто написав останнім. Якщо клієнт — черга менеджера. */
  last_sender_role?: "customer" | "manager" | "worker" | null;
  /** Докуди дочитала кожна сторона. Звідси береться «Переглянуто»:
      воно рахується порівнянням часу, без запиту на кожне
      повідомлення. */
  customer_read_at?: string | null;
  employee_read_at?: string | null;
  /** Обличчя менеджера для клієнта: хто веде розмову, хто зараз
      онлайн, або той, кого призначено за замовчуванням. Правило
      вибору — на сервері, в routes/chatManager.js. */
  manager?: {
    /** Немає у відповіді /api/chat/manager: гостю id співробітника ні до чого. */
    id?: number;
    full_name: string;
    avatar_url: string | null;
    online: boolean;
  } | null;
}

type ChatMessage = ChatMessagePayload;

type Section = "manager" | "worker";

export default function ChatPage() {
  const { user } = useUser();
  const navigate = useNavigate();
  const inquiry = useLocation().state?.grandInquiry;
  const grandInquiry = typeof inquiry === "string" ? inquiry.slice(0, 600) : "";
  const { onMessage, onMessageUpdated, onMessageDeleted, onThreadRead, markThreadRead } =
    useChatSocket();
  const isMobile = useIsMobile();

  // Менеджер бачить усі розмови — сервер віддає їх без фільтра за роллю
  const [allThreads, setAllThreads] = useState<ChatThread[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<number | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [supportThread, setSupportThread] = useState<ChatThread | null>(null);
  const [orderThread, setOrderThread] = useState<ChatThread | null>(null);
  const [activeTab, setActiveTab] = useState<Section>("manager");

  // Обличчя менеджера. Сервер кладе його в кожну розмову клієнта
  // однаковим, тож беремо з першої, яка його має, — і не залежимо від
  // того, яку саме вкладку зараз відкрито.
  // Запасне обличчя — для гостя й для того, хто ще не писав. /threads
  // кладе менеджера лише в наявні розмови, і доти вкладка в такому разі
  // показувала безликий значок, хоча відповідати буде той самий менеджер.
  const [publicManager, setPublicManager] = useState<ChatThread["manager"]>(null);
  const chatManager =
    supportThread?.manager ?? allThreads.find((t) => t.manager)?.manager ?? publicManager;
  const [messages, setMessages] = useState<Record<number, ChatMessage[]>>({});
  const [draft, setDraft] = useState(() => user?.role === "MANAGER" || user?.role === "WORKER" ? "" : grandInquiry);
  const [attachment, setAttachment] = useState<File | null>(null);

  // ── Перегляд надісланих файлів ──
  //
  // Доти вкладення жили ТІЛЬКИ там, де їх надіслали: щоб знайти фото
  // отвору, зроблене два тижні тому, треба було прогорнути всю
  // розмову. Тому окремий перелік — те саме, що «Медіа» в будь-якому
  // месенджері.
  //
  // Список беремо з уже завантажених повідомлень, а не окремим
  // запитом: сторінка й так тримає в собі всю розмову (loadMessages
  // добирає нове за курсором і накопичує), тож другий похід у мережу
  // дав би рівно ті самі рядки.
  const [mediaOpen, setMediaOpen] = useState(false);

  // Що саме зараз відкрито на весь екран. Доти клік по фото вів на
  // ПОСИЛАННЯ в нову вкладку — тобто людина йшла з застосунку в голий
  // браузер і поверталася кнопкою «назад».
  /**
   * Котре вкладення дивляться на весь екран; null — жодне.
   *
   * Номер, а не сам знімок: із перегляду тепер гортають сусідні
   * вкладення тієї ж розмови, а для цього треба знати місце в списку,
   * а не лише адресу файлу.
   */
  const [preview, setPreview] = useState<number | null>(null);

  // Мініатюра ще не надісланого вкладення. Локальний blob-URL, а не
  // читання файлу в base64: браузер віддає його миттєво й не тримає
  // копію знімка в пам'яті сторінки.
  const [attachmentPreview, setAttachmentPreview] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isLoadingThreads, setIsLoadingThreads] = useState(true);

  // Повідомлення, на якому зараз відкрите меню дій (утримання пальцем
  // на мобільному, права кнопка миші на десктопі)
  const [actionsForId, setActionsForId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  /** Чому не вийшло надіслати: 'auth' — гість без акаунта, 'network' — решта. */
  const [sendError, setSendError] = useState<"auth" | "network" | null>(null);
  /** Вікно входу поверх чату — лише на телефоні. */
  const [loginOpen, setLoginOpen] = useState(false);
  const composerRef = useRef<HTMLFormElement>(null);
  /** Замовлення, для якого зараз створюється тред — блокує повторний клік. */
  const [openingOrder, setOpeningOrder] = useState<number | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Курсор "after" тримаємо в ref, а не в стані — інакше setInterval
  // ловить застаріле замикання і кожен полінг тягне ті самі повідомлення.
  const afterIdsRef = useRef<Record<number, number>>({});

  // ── Завантажуємо мої треди ──
  const loadThreads = useCallback(async () => {
    try {
      const threads = await apiFetch<ChatThread[]>("/api/chat/threads");
      setAllThreads(threads);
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

  // Питаємо лише тоді, коли розмови вже приїхали й менеджера в них немає:
  // інакше зайвий запит ішов би й від тих, у кого обличчя вже є.
  const hasThreadManager = allThreads.some((t) => t.manager);
  useEffect(() => {
    if (isLoadingThreads || hasThreadManager) return;
    let cancelled = false;
    apiFetch<ChatThread["manager"]>("/api/chat/manager")
      .then((manager) => {
        if (!cancelled) setPublicManager(manager);
      })
      .catch(() => {
        // Без обличчя вкладка просто лишиться зі значком — як і було.
      });
    return () => {
      cancelled = true;
    };
  }, [isLoadingThreads, hasThreadManager]);

  // ── Відкрити розмову по замовленню (майстер) ──
  //
  // Створення саме тут, а не в handleSend: майстер має побачити порожню
  // розмову й поле вводу ще до того, як щось напише.
  const openOrderThread = async (orderId: number) => {
    const existing = threadForOrder(orderId);
    if (existing) return setSelectedThreadId(existing.id);

    setOpeningOrder(orderId);
    try {
      const created = await apiFetch<{ threadId: number }>("/api/chat/threads", {
        method: "POST",
        body: JSON.stringify({ orderId }),
      });
      // Перечитуємо список: далі тред шукається в allThreads за id, і
      // дописати його лише в локальний стан означало б розходження.
      await loadThreads();
      setSelectedThreadId(created.threadId);
    } catch {
      // Той самий текст, що й для невдалого надсилання: для людини це
      // однаково «зв'язок не спрацював», окремий напис нічого не додав би.
      setSendError("network");
    } finally {
      setOpeningOrder(null);
    }
  };

  // ── Прихід із картки заявки: /chat?customer=12 ──
  //
  // Кнопка «Написати» в панелі менеджера веде саме до цього клієнта,
  // а не в загальний список: інакше менеджер щоразу шукав би потрібну
  // розмову серед десятків однакових рядків.
  //
  // Чекаємо, поки треди завантажаться: до того шукати нема в чому.
  const askedCustomer = searchParams.get("customer");
  useEffect(() => {
    if (!askedCustomer || !allThreads.length) return;
    const wanted = allThreads.find((t) => String(t.customer_id) === askedCustomer);
    if (!wanted) return;
    setActiveTab("manager");
    setSelectedThreadId(wanted.id);
    // Параметр прибираємо: інакше кнопка «назад» у списку розмов
    // щоразу відкидала б менеджера в ту саму розмову.
    setSearchParams({}, { replace: true });
  }, [askedCustomer, allThreads, setSearchParams]);

  const isManager = user?.role === "MANAGER";
  const isWorker = user?.role === "WORKER";

  /**
   * Як підписати розмову.
   *
   * Порядок не випадковий: у клієнтської є ім'я клієнта, у внутрішньої —
   * ім'я майстра, і лише коли немає ні того, ні того, лишається номер
   * рядка. Доти внутрішні треди підписувалися саме номером, і менеджер
   * бачив «Розмова #12» замість людини, з якою говорить.
   */
  const threadTitle = (thread: ChatThread) =>
    thread.customer_name?.trim() ||
    thread.worker_name?.trim() ||
    thread.customer_phone ||
    `Розмова #${thread.id}`;

  /** Обличчя розмови; null — намалюємо заглушку. */
  const threadAvatar = (thread: ChatThread) =>
    thread.customer_avatar || thread.worker_avatar || null;

  // У менеджера вкладки означають інше: не «з ким я говорю», а «чиї
  // розмови показати». Сам співрозмовник обирається зі списку нижче.
  const managerThreads = allThreads.filter((t) =>
    activeTab === "manager" ? t.customer_id !== null : t.customer_id === null,
  );

  // Виїзди майстра — джерело списку співрозмовників. Хук уже є й уже
  // вміє перечитуватися по сокету, коли менеджер призначив новий виїзд.
  // loading теж, і це не зайве поле: список клієнтів майстра будується
  // з його ВИЇЗДІВ, а не з тредів, тобто має власне завантаження. Без
  // нього порожній масив у дорозі показував «розмови зʼявляться, щойно
  // вам призначать виїзд» — тобто неправду тому, у кого виїзди є.
  const { requests: workerOrders, loading: isLoadingWorkerOrders } = useWorkerRequests();

  /** Внутрішня розмова з панеллю. У неї немає клієнта — цим і впізнається. */
  const workerManagerThread = allThreads.find((t) => t.thread_type === "internal") ?? null;

  /** Тред цього замовлення, якщо його вже створено. */
  const threadForOrder = (orderId: number) =>
    allThreads.find((t) => t.order_id === orderId) ?? null;

  const activeThread = isManager
    ? allThreads.find((t) => t.id === selectedThreadId) ?? null
    : isWorker
      ? activeTab === "manager"
        ? workerManagerThread
        : allThreads.find((t) => t.id === selectedThreadId) ?? null
      : activeTab === "manager"
        ? supportThread
        : orderThread;

  /**
   * Чи ця роль заходить у розмову зі СПИСКУ.
   *
   * Менеджер обирає клієнта, майстер на своїй вкладці — теж. У клієнта
   * списку немає взагалі: сервер віддає йому один тред із менеджером і
   * один із майстром, і перемикається він вкладками.
   *
   * Від цього залежить і кнопка «назад», і те, чи ховати острівець
   * вкладок: обидві відповідають на одне питання — «звідки я сюди
   * прийшов».
   */
  const isFromList = isManager || (isWorker && activeTab === "worker");

  // Текст повідомлень — мовою інтерфейсу. Досі перекладалися лише назви
  // товарів, а розмова лишалася українською навіть в англійській версії.
  // Переклад іде через наш бекенд і кешується, тож нове повідомлення
  // коштує один короткий запит, а не перекладу всієї історії заново.
  const activeMessages = activeThread ? messages[activeThread.id] ?? [] : [];
  const translatedTexts = useTranslated(activeMessages.map((m) => m.message ?? ""));
  const translatedById = new Map(activeMessages.map((m, i) => [m.id, translatedTexts[i]]));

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

  /**
   * Сказати серверу, що розмову дочитано.
   *
   * markThreadRead із сокета — це інше: він гасить оранжеву крапку в
   * ЦЬОМУ браузері й далі свого пристрою не йде. А «Переглянуто» має
   * побачити співрозмовник, тож час прочитання мусить дійти до бази.
   *
   * Відповідь несе час обох сторін, і ми одразу кладемо його в розмову:
   * інакше напис оновився б аж при наступному перезавантаженні списку.
   *
   * Помилку ковтаємо навмисно. Не дійшла позначка — співрозмовник
   * побачить її трохи пізніше; сварити людину вікном помилки за те,
   * чого вона не робила, було б гірше за саму затримку.
   */
  const markReadOnServer = useCallback(async (threadId: number) => {
    try {
      const stamps = await apiFetch<{
        customer_read_at: string | null;
        employee_read_at: string | null;
      }>(`/api/chat/threads/${threadId}/read`, { method: "POST" });

      const apply = (t: ChatThread | null) =>
        t && t.id === threadId ? { ...t, ...stamps } : t;

      setAllThreads((prev) => prev.map((t) => apply(t) as ChatThread));
      setSupportThread((prev) => apply(prev));
      setOrderThread((prev) => apply(prev));
    } catch {
      /* див. коментар вище */
    }
  }, []);

  // Співрозмовник дочитав — пересуваємо «Переглянуто» одразу.
  //
  // Без цього напис з'являвся б аж при наступному перезавантаженні
  // списку розмов, тобто через хвилини після того, як людина справді
  // прочитала. Саме миттєвість тут і є вся суть позначки.
  useEffect(() => {
    return onThreadRead((threadId, stamps) => {
      const apply = (t: ChatThread | null) =>
        t && t.id === threadId ? { ...t, ...stamps } : t;

      setAllThreads((prev) => prev.map((t) => apply(t) as ChatThread));
      setSupportThread((prev) => apply(prev));
      setOrderThread((prev) => apply(prev));
    });
  }, [onThreadRead]);

  // Відкритий розділ вважаємо прочитаним — і зараз, і коли в нього
  // приходить нове повідомлення, поки він на екрані.
  useEffect(() => {
    if (!activeThread) return;
    loadMessages(activeThread.id);
    markThreadRead(activeThread.id);
    markReadOnServer(activeThread.id);
  }, [activeThread?.id, loadMessages, markThreadRead, markReadOnServer]);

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

  // Редагування й видалення приходять окремими подіями: звичайне
  // опитування їх не побачить, бо тягне лише повідомлення з новішим id.
  useEffect(() => {
    const offUpdated = onMessageUpdated((threadId, updated) => {
      setMessages((prev) => {
        const existing = prev[threadId];
        if (!existing) return prev;
        return { ...prev, [threadId]: existing.map((m) => (m.id === updated.id ? updated : m)) };
      });
    });

    const offDeleted = onMessageDeleted((threadId, messageId) => {
      setMessages((prev) => {
        const existing = prev[threadId];
        if (!existing) return prev;
        return { ...prev, [threadId]: existing.filter((m) => m.id !== messageId) };
      });
    });

    return () => {
      offUpdated();
      offDeleted();
    };
  }, [onMessageUpdated, onMessageDeleted]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeThread && messages[activeThread.id]?.length]);

  // Клік будь-де поза меню закриває його — окремої кнопки «закрити» не треба
  useEffect(() => {
    if (actionsForId === null) return;
    const close = () => setActionsForId(null);
    // Саме фаза спливання, без capture. React вішає свої обробники на
    // кореневий контейнер, який лежить усередині document, тому
    // stopPropagation у меню встигає спрацювати раніше й не дає закрити
    // меню до того, як клік дійде до кнопки. З capture слухач document
    // спрацьовував першим, і кнопки були недосяжні.
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [actionsForId]);

  // blob-URL треба відкликати, інакше кожен перегляданий файл лишає по
  // собі посилання, яке браузер тримає до кінця життя вкладки.
  useEffect(() => {
    if (!attachment || !attachment.type.startsWith("image/")) {
      setAttachmentPreview(null);
      return;
    }
    const url = URL.createObjectURL(attachment);
    setAttachmentPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [attachment]);

  // ── Шари поверх розмови: перелік файлів і фото на весь екран ──
  //
  // Esc закриває ВЕРХНІЙ шар, а не обидва: у перегляд заходять із
  // переліку, і закриття має вертати назад у нього.
  useEffect(() => {
    if (!mediaOpen && !preview) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Поки відкрито знімок, Escape належить йому: PhotoViewer ловить
      // його сам і встигає програти зникання. Тут ми лише не чіпаємо
      // перелік під ним, інакше обидва шари закрилися б одним разом.
      if (preview !== null) return;
      setMediaOpen(false);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mediaOpen, preview]);

  // Сторінка під шаром не прокручується: інакше на телефоні палець
  // гортає розмову замість того, що зверху.
  // Блокування прокрутки — спільним хуком: він тримає html і body
  // (на самому body воно не діє: прокруткою керує html) і рахує
  // вкладені вікна, щоб верхнє не розблоковувало сторінку за нижнє.
  useScrollLock(mediaOpen || preview !== null);

  // ── Надсилання повідомлення (створює тред, якщо його ще нема) ──
  const handleSend = async (event: FormEvent) => {
    event.preventDefault();
    if (editingId !== null) return handleSaveEdit();

    const text = draft.trim();
    // Файл сам по собі вже зміст — підпис до нього не обов'язковий
    if ((!text && !attachment) || isSending) return;

    setIsSending(true);
    try {
      let thread = activeThread;

      if (!thread) {
        const created = await apiFetch<{ threadId: number }>("/api/chat/threads", {
          method: "POST",
          body: JSON.stringify(activeTab === "worker" && orderThread?.order_id ? { orderId: orderThread.order_id } : {}),
        });
        thread = { id: created.threadId, customer_id: null, order_id: null, thread_type: activeTab === "manager" ? "support" : "order", status: "open", employee_id: null };
        if (isWorker) {
          // Майстер читає треди з allThreads, а не з локальних полів —
          // перечитуємо список і одразу обираємо створений.
          await loadThreads();
          setSelectedThreadId(created.threadId);
        } else if (activeTab === "manager") {
          setSupportThread(thread);
        } else {
          setOrderThread(thread);
        }
      }

      // З файлом ідемо через FormData — apiFetch тоді сам не чіпає
      // Content-Type, щоб браузер проставив multipart boundary.
      let body: BodyInit;
      if (attachment) {
        const form = new FormData();
        form.append("message", text);
        form.append("attachment", attachment);
        body = form;
      } else {
        body = JSON.stringify({ message: text });
      }

      await apiFetch<ChatMessage>(`/api/chat/threads/${thread.id}/messages`, {
        method: "POST",
        body,
      });

      setDraft("");
      clearAttachment();
      setSendError(null);
      // Одне джерело правди для стану messages — сам polling/fetch,
      // а не ручне дописування щойно надісланого повідомлення.
      await loadMessages(thread.id);
    } catch (err: unknown) {
      // Мовчазний catch тут коштував дорого: гість без куки отримує 401
      // на створення треду, і кнопка «надіслати» для нього просто нічого
      // не робила — ні повідомлення, ні пояснення. Набране лишається в
      // полі, щоб людина не втратила текст.
      const status = (err as { status?: number })?.status;
      setSendError(status === 401 || status === 403 ? "auth" : "network");
      // Гість без профілю — вхід одразу тут, поверх розмови, а не
      // перехід на сторінку профілю, де новий відвідувач губився.
      // Лише 401: 403 — це заблокований клієнт, вхід йому не допоможе.
      // Гість без профілю: ведемо на сторінку входу, а вона повертає
      // назад у чат. Лише 401: 403 це заблокований клієнт, вхід йому не
      // допоможе.
      if (status === 401) {
        if (isMobile || grandInquiry) setLoginOpen(true);
        else navigate("/login?next=/chat");
      }
    } finally {
      setIsSending(false);
    }
  };

  /** Утримання ~500 мс відкриває меню дій. Менше — і меню вискакувало б
   *  під час звичайної прокрутки стрічки пальцем. */
  const LONG_PRESS_MS = 500;

  const startLongPress = (messageId: number) => {
    cancelLongPress();
    longPressTimer.current = setTimeout(() => setActionsForId(messageId), LONG_PRESS_MS);
  };

  const cancelLongPress = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  useEffect(() => cancelLongPress, []);

  const startEditing = (message: ChatMessage) => {
    setActionsForId(null);
    setEditingId(message.id);
    setDraft(message.message);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setDraft("");
  };

  const handleDelete = async (message: ChatMessage) => {
    if (!activeThread) return;
    setActionsForId(null);

    // Прибираємо одразу, не чекаючи сервера: сокет-подія все одно
    // прийде й підтвердить те саме, а затримка тут виглядає як зависання.
    setMessages((prev) => ({
      ...prev,
      [activeThread.id]: (prev[activeThread.id] ?? []).filter((m) => m.id !== message.id),
    }));
    if (editingId === message.id) cancelEditing();

    try {
      await apiFetch(`/api/chat/threads/${activeThread.id}/messages/${message.id}`, {
        method: "DELETE",
      });
    } catch {
      // Не вийшло — повертаємо повідомлення на місце, у вихідному порядку
      setMessages((prev) => ({
        ...prev,
        [activeThread.id]: [...(prev[activeThread.id] ?? []), message].sort((a, b) => a.id - b.id),
      }));
    }
  };

  const handleSaveEdit = async () => {
    if (!activeThread || editingId === null) return;
    const text = draft.trim();
    const original = (messages[activeThread.id] ?? []).find((m) => m.id === editingId);
    if (!original) return cancelEditing();
    if (!text && !original.attachment_url) return;

    setIsSending(true);
    try {
      const updated = await apiFetch<ChatMessage>(
        `/api/chat/threads/${activeThread.id}/messages/${editingId}`,
        { method: "PATCH", body: JSON.stringify({ message: text }) },
      );
      setMessages((prev) => ({
        ...prev,
        [activeThread.id]: (prev[activeThread.id] ?? []).map((m) => (m.id === updated.id ? updated : m)),
      }));
      cancelEditing();
    } catch {
      // Лишаємо режим редагування — текст користувача не зникає
    } finally {
      setIsSending(false);
    }
  };

  const clearAttachment = () => {
    setAttachment(null);
    // Скидаємо і сам input: без цього повторний вибір того самого файлу
    // не викликав би change, і прикріпити його вдруге було б неможливо.
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // Писати нема кому, поки не обрано співрозмовника. У майстра це
  // стосується лише вкладки з клієнтами: розмова з панеллю в нього одна,
  // і якщо її ще немає, її створить перше ж надіслане повідомлення.
  const isComposerDisabled =
    isLoadingThreads ||
    (isManager
      ? !activeThread
      : isWorker
        ? activeTab === "worker" && !activeThread
        : activeTab === "worker" && !orderThread);

  /**
   * Співрозмовника ще не обрано, і обирають його СПИСКОМ.
   *
   * У такому стані поля вводу не має бути взагалі. У менеджера це вже
   * було зроблено, а майстра забули: він бачив вимкнену смугу з
   * підказкою «Оберіть клієнта зі списку» — тобто поле вводу пропонувало
   * зробити вибір, якого в полі вводу зробити не можна. Вибір робиться
   * у списку над ним, і сказати про це має рядок тексту, а не мертвий
   * елемент керування.
   */
  const isPickingThread =
    !activeThread && (isManager || (isWorker && activeTab === "worker"));

  /**
   * Що написано в порожньому полі вводу.
   *
   * Доти рядок був один на всіх: «Напишіть нашому менеджеру». Для
   * клієнта це правда, а для самого менеджера — пропозиція написати
   * собі; він же відповідає КЛІЄНТОВІ, і ім'я співрозмовника в нього
   * перед очима у списку розмов.
   */
  const composerHint = (() => {
    if (editingId !== null) return "Змініть повідомлення";
    if (isManager) {
      // Через спільний помічник: у внутрішній розмові співрозмовник —
      // майстер, і поле вводу має називати саме його.
      const who = activeThread ? threadTitle(activeThread) : null;
      return who ? `Відповісти: ${who}` : "Відповісти клієнту";
    }
    if (isWorker) {
      if (activeTab === "manager") return "Напишіть менеджеру";
      const who = activeThread?.customer_name?.trim();
      return who ? `Відповісти: ${who}` : "Оберіть клієнта зі списку";
    }
    return `Напишіть нашому ${activeTab === "worker" ? "майстру" : "менеджеру"}`;
  })();

  const renderConversation = () => {
    // Поки треди ще їдуть з сервера, невідомо чи розмова порожня —
    // показувати "повідомлень немає" в цей момент було б брехнею.
    //
    // Заглушка САМЕ ТА, що відповідає майбутньому екрану. Доти тут
    // завжди стояли бульбашки, і менеджер бачив форму розмови там, де
    // за секунду зʼявиться перелік клієнтів. Скелетон, що показує не
    // те, що приїде, гірший за його відсутність: він обіцяє інший
    // екран.
    if (isLoadingThreads) {
      return isFromList && !activeThread ? (
        // Рядки заглушки в тій самій картці, що й справжні: інакше,
        // щойно список приїде, сторінка стрибне на різницю у висоті —
        // тобто заглушка зробить рівно те, від чого мала б рятувати.
        <div className={styles.threadListSkeleton}>
          <PeopleListSkeleton count={5} rowClassName={styles.threadItemSkeleton} />
        </div>
      ) : (
        <ChatMessagesSkeleton />
      );
    }

    // Менеджер спершу обирає, з ким говорити
    if (isManager && !activeThread) {
      if (!managerThreads.length) {
        return (
          <p className={styles.emptyMessages}>
            {activeTab === "manager"
              ? "Розмови з'являться тут, щойно клієнт напише або залишить заявку."
              : "Тут будуть внутрішні розмови з майстрами."}
          </p>
        );
      }
      return (
        <ul className={styles.threadList}>
          {managerThreads.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                className={styles.threadItem}
                onClick={() => setSelectedThreadId(t.id)}
              >
                {/* Обличчя розмови. Той самий прийом, що в картці
                    заявки: своя аватарка, а без неї — загальний значок.
                    Рядок без обличчя відрізняється від сусіднього лише
                    написом, і потрібну розмову доводилося читати. */}
                {threadAvatar(t) ? (
                  <img
                    className={styles.threadAvatar}
                    src={`${API_BASE}${threadAvatar(t)}`}
                    alt=""
                    loading="lazy"
                  />
                ) : (
                  <span className={styles.threadAvatar} aria-hidden="true">
                    <ProfileIcon className={styles.threadAvatarIcon} />
                  </span>
                )}

                <span className={styles.threadText}>
                  <span className={styles.threadName}>
                    {threadTitle(t)}
                    {/* Стан клієнта поруч з іменем: розмова лишається в
                        списку як історія, але писати в неї вже нема
                        кому — і про це має сказати сам рядок, а не
                        мовчазна помилка при надсиланні. */}
                    {t.customer_anonymized_at ? (
                      <span className={styles.threadBadgeOff}>видалено</span>
                    ) : t.customer_blocked_at ? (
                      <span className={styles.threadBadgeBlocked}>заблоковано</span>
                    ) : null}
                  </span>
                  {/* Останнє повідомлення світиться, коли воно ВІД
                      КЛІЄНТА: тоді черга відповідати за менеджером, і
                      саме такі розмови треба знаходити в списку
                      поглядом. Якщо останнім писав сам менеджер —
                      підсвічувати нічого, він уже відповів. */}
                  <span
                    className={`${styles.threadLast} ${
                      t.last_sender_role === 'customer' ? styles.threadLastNew : ''
                    }`}
                  >
                    {t.last_message?.trim() || 'Вкладення'}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      );
    }

    // Майстер спершу обирає клієнта — список будується з його виїздів,
    // а не з наявних тредів: тред клієнт міг ще й не почати.
    if (isWorker && activeTab === "worker" && !activeThread) {
      if (isLoadingWorkerOrders) {
        return (
          <div className={styles.threadListSkeleton}>
            <PeopleListSkeleton count={4} rowClassName={styles.threadItemSkeleton} />
          </div>
        );
      }
      if (!workerOrders.length) {
        return (
          <p className={styles.emptyMessages}>
            Розмови з клієнтами з'являться, щойно вам призначать виїзд.
          </p>
        );
      }
      return (
        <ul className={styles.threadList}>
          {workerOrders.map((order) => {
            const thread = threadForOrder(order.id);
            return (
              <li key={order.id}>
                <button
                  type="button"
                  className={styles.threadItem}
                  disabled={openingOrder === order.id}
                  onClick={() => void openOrderThread(order.id)}
                >
                  <span className={styles.threadName}>
                    {order.customer_name?.trim() || order.customer_phone || `Замовлення #${order.id}`}
                  </span>
                  {/* Підсвічуємо, коли останнім писав КЛІЄНТ: тоді черга
                      відповідати за майстром. Якщо треда ще немає —
                      показуємо адресу, щоб рядок було з чим упізнати. */}
                  <span
                    className={`${styles.threadLast} ${
                      thread?.last_sender_role === "customer" ? styles.threadLastNew : ""
                    }`}
                  >
                    {thread?.last_message?.trim() || order.address || "Написати першим"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      );
    }

    if (!isManager && activeTab === "worker" && !orderThread) {
      return (
        <p className={styles.emptyMessages}>
          Розмова з майстром з'явиться, коли буде оформлено заявку на замір.
        </p>
      );
    }

    // Розмову відкрили, а повідомлень ще не приносили: у сховищі просто
    // немає ключа цього треда. Це НЕ порожня розмова — відрізняти їх
    // обовʼязково, інакше на секунду показується «повідомлень поки
    // немає» там, де їх сотня.
    if (activeThread && messages[activeThread.id] === undefined) {
      return <ChatMessagesSkeleton />;
    }

    const list = activeThread ? messages[activeThread.id] ?? [] : [];
    if (!list.length) {
      return  <p className={styles.emptyMessages}>Повідомлень поки немає — напишіть перше!</p>; 
    }
    if (!list.length){
       <span> <ManagerCharacter/> </span> ;
    }
if (!list.length) {
  return (
    <div className={styles.emptyStateContainer}>
      <span className={styles.emptyCharacter}>
        <ManagerCharacter />
      </span>
      <p className={styles.emptyMessages}>
        Повідомлень поки немає — напишіть перше!
      </p>
    </div>
  );
}
    // ── Де показати «Переглянуто» ──
    //
    // Один напис на всю розмову, під ОСТАННІМ моїм повідомленням, яке
    // співрозмовник устиг прочитати. Так це зроблено в месенджерах, і
    // причина проста: позначка біля кожної репліки перетворює стрічку
    // на частокіл написів, а відповідає вона щоразу на те саме
    // питання — «докуди мене прочитали».
    //
    // Час беремо з ПРОТИЛЕЖНОЇ сторони: клієнта цікавить
    // employee_read_at, працівника — customer_read_at. Свій власний час
    // означав би «я прочитав те, що сам і написав».
    const otherReadAt = !activeThread
      ? null
      : user?.role.toLowerCase() === "customer"
        ? activeThread.employee_read_at
        : activeThread.customer_read_at;

    const seenIndex = (() => {
      if (!otherReadAt || !user) return -1;
      const readMs = new Date(otherReadAt).getTime();
      // Ідемо з кінця: потрібне ОСТАННЄ прочитане, і на довгій розмові
      // так виходить за кілька кроків замість повного проходу.
      for (let i = list.length - 1; i >= 0; i--) {
        const m = list[i];
        const mine =
          m.sender_id === Number(user.id) && m.sender_role === user.role.toLowerCase();
        if (mine && new Date(m.created_at).getTime() <= readMs) return i;
      }
      return -1;
    })();

    return (
      <div className={styles.messageList}>
        {list.map((m, index) => {
          // Правити й видаляти можна лише своє — сервер це теж перевіряє,
          // тут просто не показуємо дій, яких усе одно не дозволять.
          // Порівнюємо з тим, хто ЗАРАЗ увійшов, а не з роллю «customer».
          // Раніше своїм вважалося будь-яке повідомлення від клієнта, тому
          // менеджер бачив власні репліки як чужі, а клієнтські як свої —
          // і міг «редагувати» те, чого не писав (сервер, на щастя, такі
          // спроби відхиляв 403-ю).
          const isMine =
            !!user &&
            m.sender_id === Number(user.id) &&
            m.sender_role === user.role.toLowerCase();

          // ── Серія реплік одного автора ──
          //
          // Порівнюємо ПАРУ «id + роль», а не самий id: employee й
          // customer нумеруються незалежно, тож клієнт 7 і майстер 7 —
          // різні люди, і за самим числом їхні репліки склеїлися б в
          // одну серію.
          const sameAuthor = (other?: ChatMessage) =>
            !!other && other.sender_id === m.sender_id && other.sender_role === m.sender_role;

          const contAbove = sameAuthor(list[index - 1]);
          const contBelow = sameAuthor(list[index + 1]);

          return (
          <div
            key={m.id}
            className={`${styles.bubbleRow} ${isMine ? styles.bubbleRowMine : ""} ${
              contAbove ? styles.bubbleRowCont : ""
            }`}
          >
          <div
            className={`${styles.bubble} ${isMine ? styles.bubbleMine : styles.bubbleTheirs} ${
              contAbove ? styles.bubbleContAbove : ""
            } ${contBelow ? styles.bubbleContBelow : ""} ${
              editingId === m.id ? styles.bubbleEditing : ""
            }`}
            onPointerDown={isMine ? () => startLongPress(m.id) : undefined}
            onPointerUp={cancelLongPress}
            onPointerLeave={cancelLongPress}
            onPointerCancel={cancelLongPress}
            onContextMenu={isMine ? (e) => { e.preventDefault(); setActionsForId(m.id); } : undefined}
          >
            {m.attachment_url && (
              m.attachment_type === "file" ? (
                // Документ — рядок із назвою, а не картинка: показувати
                // в ньому нічого, а відкривати треба тим, що вміє його
                // читати. Тому саме посилання: це справді перехід із
                // застосунку, на відміну від фото, яке ми показуємо
                // самі.
                <a
                  className={styles.attachmentFile}
                  href={`${API_BASE}${m.attachment_url}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={m.attachment_name ?? undefined}
                >
                  <MediaIcon className={styles.attachmentFileIcon} aria-hidden="true" />
                  <span className={styles.attachmentFileName}>
                    {m.attachment_name || "Файл"}
                  </span>
                </a>
              ) : m.attachment_type === "video" ? (
                <video className={styles.attachmentVideo} src={`${API_BASE}${m.attachment_url}`} controls preload="metadata" />
              ) : (
                // Клік відкриває оригінал у вікні поверх розмови, а не
                // посиланням у новій вкладці. Доти фото вело в голий
                // браузер: людина виходила із застосунку заради одного
                // погляду й поверталася кнопкою «назад», а на телефоні
                // це ще й втрачало місце в стрічці.
                //
                // Кнопка, а не <a>: це дія всередині сторінки, і
                // посилання обіцяло б перехід, якого більше немає.
                <button
                  type="button"
                  className={styles.attachmentLink}
                  onClick={() => openPreview(`${API_BASE}${m.attachment_url}`)}
                  aria-label="Відкрити фото"
                >
                  <img className={styles.attachment} src={`${API_BASE}${m.attachment_url}`} alt="Вкладення" loading="lazy" />
                </button>
              )
            )}
            {m.message && <p>{translatedById.get(m.id) || m.message}</p>}
            <span className={styles.bubbleTime}>
              {new Date(m.created_at).toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" })}
              {m.edited_at && <span className={styles.editedMark}> · змінено</span>}
            </span>
          </div>

          {actionsForId === m.id && (
            // pointerdown зупиняємо, бо глобальний слухач закриття
            // спрацьовує в фазі захоплення й інакше згорнув би меню
            // раніше, ніж клік дійде до кнопки
            <div className={styles.messageActions} onPointerDown={(e) => e.stopPropagation()}>
              <button
                type="button"
                className={`${styles.messageAction} ${styles.messageActionEdit}`}
                onClick={() => startEditing(m)}
              >
                <EditIcon className={styles.messageActionIcon} aria-hidden="true" />
                Редагувати
              </button>
              <button
                type="button"
                className={`${styles.messageAction} ${styles.messageActionDelete}`}
                onClick={() => handleDelete(m)}
              >
                <DeleteIcon className={styles.messageActionIcon} aria-hidden="true" />
                Видалити
              </button>
            </div>
          )}
          {/* Поза бульбашкою, окремим рядком під нею: це стан розмови,
              а не частина повідомлення. Усередині напис читався б як
              текст, який хтось надіслав. */}
          {index === seenIndex && (
            <span className={styles.seenMark}>Переглянуто</span>
          )}
          </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>
    );
  };

  // Вкладення цієї розмови, найновіші згори — так само, як у «Медіа»
  // будь-якого месенджера: шукають зазвичай щойно надіслане.
  const threadMedia = (activeThread ? messages[activeThread.id] ?? [] : [])
    .filter((m) => m.attachment_url)
    .map((m) => ({
      id: m.id,
      url: `${API_BASE}${m.attachment_url}`,
      type:
        m.attachment_type === "video"
          ? ("video" as const)
          : m.attachment_type === "file"
            ? ("file" as const)
            : ("image" as const),
      name: m.attachment_name ?? null,
      at: m.created_at,
    }))
    .reverse();

  /**
   * Те з вкладень, що має вигляд: фото й відео. Документи сюди не
   * входять — їх відкриває не наш перегляд, а програма, яка вміє їх
   * читати, і в стрічці гортання вони були б порожніми кадрами.
   */
  const viewable = threadMedia.filter((item) => item.type !== "file");

  /** Відкрити перегляд на тому вкладенні, у яке тицьнули. */
  const openPreview = (url: string) => {
    const at = viewable.findIndex((item) => item.url === url);
    // -1 не буває: усе, у що можна тицьнути, прийшло з тих самих
    // повідомлень. Але як опора нуля дешевша за порожній шар.
    setPreview(at < 0 ? 0 : at);
  };

  return (
    <div className={styles.chatPage}>
      

      {/* Вкладки НАКЛАДАЮТЬСЯ на стрічку, а не стоять окремим рядом над
          нею. Разом із лого цей ряд забирав до чверті висоти екрана — на
          комп'ютері розмова стискалася в смужку. Саме лого тут і зовсім
          зайве: людина вже в застосунку, і нагадувати їй про це коштом
          повідомлень нема сенсу. */}
      {/* Острівець зникає, коли розмову ОБРАЛИ зі списку.
          Він лежить поверх стрічки в позиції absolute й накривав собою
          рядок «назад до списку» разом із кнопкою «Файли». Сенсу в
          ньому там теж немає: вкладка вже обрана, а вихід із розмови
          веде назад у список, де острівець знову на місці.

          Умова саме така, як у кнопки «назад», і це принципово. У
          КЛІЄНТА розмова активна завжди — сервер віддає йому один тред
          із менеджером і один із майстром, — і вкладки для нього єдиний
          спосіб перемкнутися між ними. За умовою «є активна розмова»
          він не побачив би їх ніколи. */}
      {!(isFromList && activeThread) && (
      // Коли поруч стоїть кнопка «Файли», острівець з'їжджає вліво.
      // Обидва лежать ПОВЕРХ стрічки в одному рядку: острівець по
      // центру, кнопка праворуч, — і на вузькому екрані вони просто
      // накладалися. Найпомітніше це там, де повідомлень ще немає:
      // порожня стрічка не дає жодної підказки, що це два різні
      // елементи.
      <nav
        className={`${styles.tabs} ${threadMedia.length > 0 ? styles.tabsAside : ""}`}
        aria-label="Розмови"
      >
        <div className={styles.tabsGroup}>
       <button
  type="button"
  className={`${styles.tab} ${activeTab === "manager" ? styles.tabActive : ""}`}
  onClick={() => setActiveTab("manager")}
  aria-current={activeTab === "manager" ? "true" : undefined}
>
  {/* Обличчя замість значка.

      Клієнт говорить не з «підтримкою», а з людиною, і бачити він має
      саме її. Значок лишається запасним варіантом, і не лише поки
      завантажується список: у менеджера може просто не бути фото, і
      тоді порожній кружечок гірший за звичайну іконку.

      Кому показувати чиє обличчя, вирішує сервер (routes/chatManager.js):
      той, хто веде розмову; якщо нікого — хто зараз онлайн; якщо й
      таких немає — менеджер за замовчуванням. Тут ми лише малюємо. */}
  {!isManager && chatManager?.avatar_url ? (
    <img
      src={`${API_BASE}${chatManager.avatar_url}`}
      alt=""
      className={`${styles.tabIcon} ${styles.tabAvatar}`}
      aria-hidden="true"
    />
  ) : activeTab === "manager" ? (
    <ManagerActiveIcon className={styles.tabIcon} aria-hidden="true" />
  ) : (
    <ManagerIcon className={styles.tabIcon} aria-hidden="true" />
  )}
  <span>
    {isManager
      ? "Клієнти"
      : /* Ім'я замість слова «Менеджер» — коли воно відоме. Перше слово,
           а не повне: у вкладку більше не влазить, а «Дем'ян» упізнається
           не гірше за «Дем'ян Ткачук». */
        (chatManager?.full_name?.split(" ")[0] ?? "Менеджер")}
  </span>
</button>

        <button
  type="button"
  className={`${styles.tab} ${activeTab === "worker" ? styles.tabActive : ""}`}
  onClick={() => setActiveTab("worker")}
  aria-current={activeTab === "worker" ? "true" : undefined}
  disabled={!isManager && !isWorker && !orderThread}
  title={orderThread ? undefined : "З'явиться, коли буде оформлено заявку на замір"}
>
  {/* Обличчя майстра — за іншим правилом, ніж у менеджера, і це
      навмисно.

      До менеджера є запасний ланцюжок: не веде розмову ніхто —
      показуємо будь-кого онлайн, немає й таких — того, хто за
      замовчуванням. Це чесно, бо в підтримці відповість той, хто
      вільний.

      Майстер натомість завжди КОНКРЕТНИЙ: він призначений на цей
      замір і приїде саме він. Підставити «будь-якого онлайн» тут
      означало б показати клієнтові чуже обличчя перед візитом
      незнайомця. Тому поки майстра не призначено — звичайний значок,
      без вигадок. */}
  {!isManager && !isWorker && orderThread?.worker_avatar ? (
    <img
      src={`${API_BASE}${orderThread.worker_avatar}`}
      alt=""
      className={`${styles.tabIcon} ${styles.tabAvatar}`}
      aria-hidden="true"
    />
  ) : activeTab === "worker" ? (
    <WorkerActiveIcon className={styles.tabIcon} aria-hidden="true" />
  ) : (
    <WorkerIcon className={styles.tabIcon} aria-hidden="true" />
  )}
  <span>
    {isManager
      ? "Майстри"
      : isWorker
        ? "Клієнти"
        : (orderThread?.worker_name?.split(" ")[0] ?? "Майстер")}
  </span>
</button>
        </div>
      </nav>
      )}

      {/* Рядок над розмовою: шлях назад до списку й перелік файлів.
          Обидві кнопки стосуються ВІДКРИТОЇ розмови, тож стоять разом,
          а не по різних кутках екрана. */}
      {activeThread && (
        <div className={styles.threadBar}>
          {/* Зайшли в розмову зі списку — даємо шлях назад. Без цього
              єдиним способом повернутись було б перезавантаження. */}
          {isFromList && (
            <button
              type="button"
              className={styles.backToList}
              onClick={() => setSelectedThreadId(null)}
            >
              {/* Значок, а не символ «←»: типографська стрілка бере кегль
                  і накреслення від шрифту, тож поруч із текстом сиділа
                  то вище, то нижче за базову лінію. */}
              <BackIcon className={styles.backIcon} aria-hidden="true" />
              {activeThread.customer_name?.trim() || activeThread.customer_phone || 'До списку'}
            </button>
          )}

          {/* Кнопки немає, поки в розмові немає жодного файлу: порожній
              перелік — це обіцянка, за якою нічого немає. */}
          {threadMedia.length > 0 && (
            <button
              type="button"
              className={styles.mediaButton}
              onClick={() => setMediaOpen(true)}
            >
              <MediaIcon className={styles.mediaButtonIcon} aria-hidden="true" />
              Файли
              <span className={styles.mediaCount}>{threadMedia.length}</span>
            </button>
          )}
        </div>
      )}

      <div
        className={`${styles.conversation} ${
          isFromList && activeThread ? styles.conversationOpen : ""
        }`}
      >
        {renderConversation()}
      </div>

      <div className={styles.composerArea}>
        {editingId !== null && (
          <div className={styles.editingBanner}>
            <span>Редагування повідомлення</span>
            <button type="button" className={styles.editingCancel} onClick={cancelEditing}>
              {/* Хрестик перед словом: «Скасувати» підкресленим текстом
                  читалося як посилання кудись, а це відмова від дії. */}
              <CancelIcon className={styles.editingCancelIcon} aria-hidden="true" />
              Скасувати
            </button>
          </div>
        )}

        {/* Обране, але ще не надіслане вкладення. Показуємо його до поля
            вводу, щоб було видно, що саме поїде разом із підписом. */}
        {attachment && (
          <div className={styles.attachmentChip}>
            {/* Мініатюра, а не сама лише назва файлу. «IMG_2342.png»
                не відповідає на єдине питання, яке тут виникає, — чи
                те саме фото я обрав. Особливо на телефоні, де в
                галереї поспіль лежать двадцять майже однакових. */}
            {attachmentPreview && (
              <img className={styles.attachmentPreview} src={attachmentPreview} alt="" />
            )}
            <span className={styles.attachmentName}>{attachment.name}</span>
            <button
              type="button"
              className={styles.attachmentRemove}
              onClick={clearAttachment}
              aria-label="Прибрати вкладення"
            >
              <CancelIcon className={styles.attachmentRemoveIcon} aria-hidden="true" />
            </button>
          </div>
        )}

        <LoginModal
          open={loginOpen}
          reason="chat"
          onClose={() => setLoginOpen(false)}
          onCustomerLogin={async () => {
            setSendError(null);
            await loadThreads();
            // Набране нікуди не ділося — надсилаємо його одразу.
            if (!grandInquiry) composerRef.current?.requestSubmit();
          }}
        />

        {sendError && (
          <p className={styles.sendError} role="alert">
            {sendError === "auth" ? (
              <>
                Щоб написати, потрібен акаунт — ми маємо знати, кому відповідати.{" "}
                <button
                  type="button"
                  className={styles.sendErrorLink}
                  onClick={() => ((isMobile || grandInquiry) ? setLoginOpen(true) : navigate("/login?next=/chat"))}
                >
                  Увійти
                </button>
              </>
            ) : (
              "Повідомлення не надіслалося. Перевірте зв’язок і спробуйте ще раз"
            )}
          </p>
        )}

        {/* Хто ще не обрав співрозмовника, не бачить поля вводу взагалі.
            Доти воно просто стояло вимкненим — сіра смуга з підказкою,
            тобто пропозиція зробити в полі вводу те, чого в ньому
            зробити не можна. Замість неї — рядок про те, що робити
            далі. */}
        {isPickingThread ? (
          <p className={styles.composerHint}>
            {isWorker ? "Оберіть клієнта зі списку" : "Оберіть чат, щоб почати розмову"}
          </p>
        ) : (
        <form ref={composerRef} className={styles.composer} onSubmit={handleSend}>
          <input
            ref={fileInputRef}
            type="file"
            className={styles.fileInput}
            // Перелік збігається з тим, що приймає сервер
            // (middleware/uploadChat.js). Розходження тут коштувало б
            // людині вибраного файлу й сухої відмови після відправки.
            accept={
              "image/png,image/jpeg,image/webp,image/gif," +
              "video/mp4,video/webm,video/quicktime," +
              "application/pdf,text/plain,text/csv," +
              "application/msword," +
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document," +
              "application/vnd.ms-excel," +
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet," +
              "application/zip,application/x-zip-compressed," +
              "application/x-7z-compressed,application/vnd.rar,application/x-rar-compressed"
            }
            onChange={(event) => setAttachment(event.target.files?.[0] ?? null)}
            tabIndex={-1}
          />

          {/* Під час редагування вкладення не міняємо — правиться лише
              текст, тому плюс тут був би оманливим */}
          <button
            type="button"
            className={styles.composerPlus}
            onClick={() => fileInputRef.current?.click()}
            disabled={isComposerDisabled || editingId !== null}
            aria-label="Прикріпити файл"
            title="Прикріпити фото, відео або документ"
          >
            +
          </button>

          <input
            type="text"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={composerHint}
            disabled={isComposerDisabled}
            aria-label={composerHint}
          />

          {/* Раніше кнопки не було зовсім — надіслати можна було лише Enter,
              що на телефоні майже глухий кут. */}
          <button
            type="submit"
            className={styles.sendButton}
            disabled={isComposerDisabled || (!draft.trim() && !attachment) || isSending}
            aria-label="Надіслати"
          >
            {/* Під час редагування кнопка не «надсилає», а ПІДТВЕРДЖУЄ
                правку — нового повідомлення від неї не зʼявиться.
                Літачок обіцяв би саме нове, тож на час редагування він
                поступається галочці. */}
            {editingId !== null ? (
              <CheckIcon className={styles.sendIcon} />
            ) : (
              <SendIcon className={styles.sendIcon} />
            )}
          </button>
        </form>
        )}
      </div>

      {/* ── Перелік файлів розмови ──
          Сітка мініатюр замість списку рядків: шукають тут очима, а не
          за назвою — імена файлів у месенджері однаково нічого не
          кажуть («IMG_20260828_141233.jpg»). */}
      {mediaOpen && (
        // На телефоні це окремий екран, а не вікно поверх розмови: з
        // нього відкривається ще один шар — фото на весь екран, — і
        // два затемнення одне на одному перетворювали чат під ними на
        // чорний прямокутник. Той самий прийом, що в пошуку.
        <div
          className={isMobile ? styles.mediaScreen : styles.mediaOverlay}
          role="presentation"
          onClick={isMobile ? undefined : () => setMediaOpen(false)}
        >
          <section
            className={isMobile ? styles.mediaSheetFull : styles.mediaSheet}
            role="dialog"
            aria-modal="true"
            aria-label="Файли розмови"
            onClick={(event) => event.stopPropagation()}
          >
            <header className={styles.mediaHead}>
              {/* Стрілка назад замість хрестика: це вихід з екрана, а
                  не закриття вікна, і жест той самий, що в каталозі. */}
              {isMobile && (
                <button
                  type="button"
                  className={styles.mediaBack}
                  onClick={() => setMediaOpen(false)}
                  aria-label="Назад"
                >
                  <BackIcon className={styles.mediaBackIcon} aria-hidden="true" />
                </button>
              )}
              {/* Той самий значок, що на кнопці, яка сюди привела:
                  екран має впізнаватися як її продовження. */}
              <h2 className={styles.mediaTitle}>
                <MediaIcon className={styles.mediaTitleIcon} aria-hidden="true" />
                Файли розмови
              </h2>
              {!isMobile && (
                <button
                  type="button"
                  className={styles.mediaClose}
                  onClick={() => setMediaOpen(false)}
                  aria-label="Закрити"
                >
                  <CancelIcon className={styles.mediaCloseIcon} aria-hidden="true" />
                </button>
              )}
            </header>

            {/* Повідомлення цього треда ще їдуть — значить, і файли теж:
                перелік будується саме з них. Порожня сітка в цей момент
                читалася б як «файлів немає». */}
            {activeThread && messages[activeThread.id] === undefined ? (
              <MediaGridSkeleton />
            ) : (
            <ul className={styles.mediaGrid}>
              {threadMedia.map((item) =>
                item.type === "file" ? (
                  // Документ показувати нічим — тільки назвати. І
                  // відкривати його має та програма, що вміє його
                  // читати, тож посилання, а не наш перегляд.
                  <li key={item.id}>
                    <a
                      className={`${styles.mediaCell} ${styles.mediaCellFile}`}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      download={item.name ?? undefined}
                      title={item.name ?? undefined}
                    >
                      <MediaIcon className={styles.mediaCellIcon} aria-hidden="true" />
                      <span className={styles.mediaCellName}>{item.name || "Файл"}</span>
                    </a>
                  </li>
                ) : (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={styles.mediaCell}
                      // У цій гілці 'file' уже відсіяно вище, але
                      // звузити тип за тернарником TS не вміє.
                      onClick={() => openPreview(item.url)}
                    >
                      {item.type === "video" ? (
                        // Відео мініатюрою малює сам браузер за першим
                        // кадром — preload="metadata" саме для цього.
                        // Керування вимкнене: тут це картинка, а
                        // дивитися його треба на весь екран.
                        <video className={styles.mediaThumb} src={item.url} preload="metadata" muted />
                      ) : (
                        <img className={styles.mediaThumb} src={item.url} alt="" loading="lazy" />
                      )}
                    </button>
                  </li>
                ),
              )}
            </ul>
            )}
          </section>
        </div>
      )}

      {/* ── Вкладення на весь екран ──

          Спільний перегляд застосунку: той самий, що для робіт на
          головній і фото товару. Він же дає гортання вбік — сусідні
          вкладення тієї ж розмови тепер за один жест, а не за
          «закрити, знайти, відкрити». */}
      {preview !== null && viewable[preview] && (
        <PhotoViewer
          items={viewable.map((item) => ({
            url: item.url,
            type: item.type === "video" ? ("video" as const) : ("image" as const),
            alt: item.name ?? "Вкладення",
          }))}
          index={preview}
          onIndexChange={setPreview}
          onClose={() => setPreview(null)}
          label="Перегляд вкладення"
        />
      )}
    </div>
  );
}

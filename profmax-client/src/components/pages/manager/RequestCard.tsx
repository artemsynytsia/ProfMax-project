import { formatMoney, formatCurrencyTotals, totalsByCurrency } from '../../../lib/money';
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSearchSuggestions } from "../../../hooks/useSearchSuggestions";
import { createPortal } from "react-dom";
import styles from "./RequestCard.module.css";
import { API_BASE } from "../../../lib/api";
import { useTheme } from "../../../hooks/useTheme";
import { ErrorBoundary } from "../../shared/ErrorBoundary";
import { OrderMap } from "../../map-google-api/mapSection";
import StageTimeline from "../../shared/StageTimeline";
import { managerStages } from "../../shared/timelines";
import type { ManagerCopy } from "./Manager.copy";
import type { ManagerRequest, ManagerWorker } from "../../../hooks/useManagerRequests";

import MarkerIcon from "../../../assets/icons/mapMarker.svg?react";
import ClockIcon from "../../../assets/icons/clock.svg?react";
import UserIcon from "../../../assets/icons/profile.svg?react";
import ChatIcon from "../../../assets/icons/chat.svg?react";
import PhoneIcon from "../../../assets/icons/phone.svg?react";
import CashIcon from "../../../assets/icons/cash.svg?react";
import CardIcon from "../../../assets/icons/card.svg?react";
import ChevronIcon from "../../../assets/icons/chevron.svg?react";
import SizeIcon from "../../../assets/icons/measurment.svg?react";
import EditIcon from "../../../assets/icons/edit.svg?react";
import AddIcon from "../../../assets/icons/add.svg?react";
// approved.svg на currentColor — один значок на обидві кнопки
// збереження. Зелений варіант звідси прибрано: у ньому ОБИДВА кольори
// зашиті у файлі, і на темній підкладці попапа кільце майже зникало.
import ApprovedIcon from "../../../assets/icons/approved.svg?react";
import SearchIcon from "../../../assets/icons/search.svg?react";
import ReloadIcon from "../../../assets/icons/reload.svg?react";
import { isFresh } from "../../../lib/freshness";

// ============================================================
//  RequestCard — картка однієї заявки на замір
//
//  Винесена зі сторінки менеджера окремо навмисно: та сама картка
//  показується і на головній (остання заявка), і в переліку всіх
//  замірів. Доки вона жила всередині ManagerHome, другий показ означав
//  би копію розмітки, яка почала б розходитись із першою з першої ж
//  правки.
//
//  Дії відкриваються послідовно — підтвердження, робітник, оплата.
//  Призначати робітника на непідтверджений замір рано, тому до
//  підтвердження решти просто немає на екрані.
// ============================================================

const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";
const mapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || "";

/**
 * Координати попапа. Ключі збігаються з CSS навмисно — обʼєкт іде
 * просто в style, без перекладання полів.
 *
 * `top` і `bottom` взаємовиключні: попап або спадає вниз від кнопки,
 * або росте вгору, коли внизу місця немає.
 */
type PopoverPos = {
  left: number;
  width: number;
  maxHeight: number;
  top?: number;
  bottom?: number;
};

/** Відступ від краю вікна — щоб попап не торкався межі екрана. */
const EDGE = 12;

/** Менше цього попап не вміщає навіть двох рядків списку. */
const MIN_POPOVER_HEIGHT = 180;

/**
 * ISO з бази → значення для datetime-local.
 *
 * Інпут приймає РІВНО «YYYY-MM-DDTHH:mm» і рівно в місцевому часі —
 * ані зони, ані секунд він не розуміє, і на будь-що інше просто
 * лишається порожнім. Тому не slice(0, 16) від ISO: той рядок у UTC,
 * і час візиту зсунувся б на дві години, а помітили б це вже на місці.
 */
function toInputValue(iso: string | null): string {
  if (!iso) return "";
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

interface Props {
  request: ManagerRequest;
  workers: ManagerWorker[];
  copy: ManagerCopy;
  /** Дія над заявкою: PATCH на /api/manager/orders/:id/<path>. */
  onAction: (id: number, path: string, body?: unknown) => void;
  busy: boolean;
  /** Дата візиту людською мовою; форматує сторінка, бо знає мову. */
  when: (value: string | null) => string | null;
}

export default function RequestCard({ request, workers, copy, onAction, busy, when }: Props) {
  const theme = useTheme();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerPos, setPickerPos] = useState<PopoverPos | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const [payOpen, setPayOpen] = useState(false);
  const [payPos, setPayPos] = useState<PopoverPos | null>(null);
  const payRef = useRef<HTMLButtonElement>(null);
  const chosenPay = request.payment_system;

  // ── Час візиту ──
  //
  // Доти в картці назавжди лишалося «час узгоджується»: поле в базі
  // не заповнював ніхто. Саме узгодження відбувається в дзвінку або
  // чаті — тут менеджер лише ЗАПИСУЄ результат, тому це один інпут,
  // а не календар із вибором вільних слотів.
  const [timeOpen, setTimeOpen] = useState(false);
  const [timePos, setTimePos] = useState<PopoverPos | null>(null);
  const timeRef = useRef<HTMLButtonElement>(null);
  // Поле відкривається з уже призначеним часом, а не порожнім.
  //
  // Доти воно було порожнім завжди, і «змінити» означало набрати дату
  // заново — включно з тією її половиною, яку міняти не збиралися.
  // Гірше: порожнє datetime-local на телефоні виглядає просто сірою
  // смугою, і зрозуміти, чи час узагалі призначений, з попапа було
  // неможливо.
  const [timeValue, setTimeValue] = useState(() => toInputValue(request.scheduled_at));

  // ── Сума прорахунку ──
  //
  // Обробник спільний із майстром (routes/quote.js), і менеджер має ту
  // саму потребу: суму часто називають у розмові, а не на місці. Доти
  // вписати її з панелі не було чим — лишалося просити майстра.
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [quotePos, setQuotePos] = useState<PopoverPos | null>(null);
  const quoteRef = useRef<HTMLButtonElement>(null);
  // Поля відкриваються заповненими: суму частіше уточнюють, ніж вводять
  // уперше, і починати щоразу з порожнього означало б набирати її знову.
  const [goods, setGoods] = useState(request.quoted_goods?.toString() ?? "");
  const [service, setService] = useState(request.quoted_service?.toString() ?? "");

  // ── Розміри з місця ──
  //
  // Поле ОДНЕ й вільне, а не пара «ширина/висота». Пара вже є вище —
  // це те, що клієнт увів сам, і за нею заявка поїхала в монтаж. Тут
  // інше: у ролети є ще вал і короб, у сітки глибина чверті, у дверей
  // сторона відкривання, і завести під кожну характеристику своє поле
  // означало б переробляти форму на кожен новий товар у прайсі.
  //
  // Обробник спільний із майстром (routes/measuredSizes.js): міряє
  // зазвичай він, але половину замовлень уточнюють у дзвінку.
  const [sizesOpen, setSizesOpen] = useState(false);
  const [sizesPos, setSizesPos] = useState<PopoverPos | null>(null);
  const sizesRef = useRef<HTMLButtonElement>(null);
  const [sizes, setSizes] = useState(request.measured_sizes ?? "");

  const navigate = useNavigate();

  // ── Товари в замовленні ──
  //
  // Крок вибору товару в заявці необовязковий, і більшість клієнтів
  // його пропускає — картка сама обіцяє, що «менеджер додасть їх
  // після розмови». Доти додати їх не було чим: у order_item писав
  // лише сам клієнт при створенні заявки.
  const [itemsOpen, setItemsOpen] = useState(false);
  const [itemsPos, setItemsPos] = useState<PopoverPos | null>(null);
  const itemsRef = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState("");
  const suggestions = useSearchSuggestions(query);

  const name = request.customer_name ?? copy.requestsNoName;
  const confirmed = request.status !== "new";
  /**
   * Замовлення закрите: видане клієнту або скасоване.
   *
   * Доти панель цього не показувала ніяк. Видана заявка лишалася
   * першою в списку з повним набором дій — «Додати товар», «Вказати
   * суму», вибір майстра, — тобто виглядала як робота, яку ще треба
   * зробити. Саме звідси й бралося відчуття, що замовлення не
   * завершуються.
   */
  const closed = request.status === "delivered" || request.status === "cancelled";
  const hasPoint = request.lat != null && request.lng != null;

  /** Той самий формат, що й на сторінці замовлень клієнта. */
  const money = formatMoney;

  /** Позиції замовлення. Поле спільне з майстром, у чиїй відповіді його
   *  немає, тому підстраховка порожнім масивом. */
  const items = request.items ?? [];

  /**
   * Наступний крок виробництва — рівно один, за поточним статусом.
   *
   * Порядок тут жорсткий, і показувати всі три кнопки одразу означало б
   * запропонувати вибір, якого немає. Скасовану заявку не рухаємо
   * взагалі: у неї свій кінець.
   */
  const nextStep =
    request.status === "confirmed"
      ? { status: "in_production", label: copy.toProduction }
      : request.status === "in_production"
        ? { status: "ready", label: copy.productionDone }
        : request.status === "ready"
          ? { status: "delivered", label: copy.markDelivered }
          : null;

  /**
   * Попап тримається своєї кнопки, але не вилазить за край вікна.
   *
   * Рахувати треба ОБИДВІ осі. Доти клампився лише `left`, а `top`
   * ставився як `rect.bottom + 8` без огляду на висоту екрана — і на
   * телефоні це ламало дію повністю. Кнопки картки стоять унизу
   * довгого екрана, попап у `position: fixed` отримував top близько
   * 1010px при висоті вікна 812 і опинявся ПІД видимою областю. На
   * дотик це виглядало як «натиснув — нічого не сталося»: ні списку,
   * ні помилки, хоч сам попап існував і був розкритий.
   *
   * Тому: якщо під кнопкою місця мало, а над нею більше — розкриваємо
   * вгору (тоді координата `bottom`, а не `top`). І в будь-якому разі
   * віддаємо `maxHeight` за доступним місцем, щоб довгий список
   * прокручувався всередині себе, а не тікав за межу екрана.
   */
  const positionFor = (
    ref: React.RefObject<HTMLButtonElement | null>,
    set: (pos: PopoverPos) => void,
    maxWidth: number,
  ) => () => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;

    const width = Math.min(maxWidth, window.innerWidth - EDGE * 2);
    const left = Math.max(EDGE, Math.min(rect.left, window.innerWidth - width - EDGE));

    const below = window.innerHeight - rect.bottom - 8 - EDGE;
    const above = rect.top - 8 - EDGE;
    const openUp = below < MIN_POPOVER_HEIGHT && above > below;

    set(
      openUp
        ? {
            left,
            width,
            bottom: window.innerHeight - rect.top + 8,
            maxHeight: Math.max(MIN_POPOVER_HEIGHT, above),
          }
        : {
            left,
            width,
            top: rect.bottom + 8,
            maxHeight: Math.max(MIN_POPOVER_HEIGHT, below),
          },
    );
  };

  // 420, а не 360: у рядку майстра чотири речі поспіль — обличчя, ім'я,
  // стан і кнопка. На 360 вони не вміщалися, і список отримував власну
  // горизонтальну смугу прокрутки: «Підтвердити» стояла за краєм, а
  // дістати її можна було лише прогорнувши список убік.
  const place = positionFor(triggerRef, setPickerPos, 420);
  const placePay = positionFor(payRef, setPayPos, 260);
  const placeTime = positionFor(timeRef, setTimePos, 300);
  const placeItems = positionFor(itemsRef, setItemsPos, 340);
  const placeQuote = positionFor(quoteRef, setQuotePos, 300);
  const placeSizes = positionFor(sizesRef, setSizesPos, 340);

  useEffect(() => {
    if (!payOpen) return;
    placePay();
    const close = (event: PointerEvent) => {
      if (!payRef.current?.contains(event.target as Node)) setPayOpen(false);
    };
    window.addEventListener("resize", placePay);
    window.addEventListener("scroll", placePay, true);
    document.addEventListener("pointerdown", close);
    return () => {
      window.removeEventListener("resize", placePay);
      window.removeEventListener("scroll", placePay, true);
      document.removeEventListener("pointerdown", close);
    };
  }, [payOpen]);

  useEffect(() => {
    if (!itemsOpen) return;
    placeItems();
    const close = (event: PointerEvent) => {
      // Клік усередині попапа не закриває його: інакше торкнутися
      // поля пошуку було б неможливо.
      const insideTrigger = itemsRef.current?.contains(event.target as Node);
      const insidePopover = (event.target as HTMLElement)?.closest?.("[data-items-popover]");
      if (!insideTrigger && !insidePopover) setItemsOpen(false);
    };
    window.addEventListener("resize", placeItems);
    window.addEventListener("scroll", placeItems, true);
    document.addEventListener("pointerdown", close);
    return () => {
      window.removeEventListener("resize", placeItems);
      window.removeEventListener("scroll", placeItems, true);
      document.removeEventListener("pointerdown", close);
    };
  }, [itemsOpen]);

  useEffect(() => {
    if (!timeOpen) return;
    // Беремо час із заявки саме на відкритті: між двома відкриттями
    // його міг переставити інший менеджер, і поле показувало б те, чого
    // в базі вже немає.
    setTimeValue(toInputValue(request.scheduled_at));
    placeTime();
    const close = (event: PointerEvent) => {
      // Клік ВСЕРЕДИНІ попапа не закриває його: інакше торкнутися
      // інпута було б неможливо — він зникав би під пальцем.
      const insideTrigger = timeRef.current?.contains(event.target as Node);
      const insidePopover = (event.target as HTMLElement)?.closest?.("[data-time-popover]");
      if (!insideTrigger && !insidePopover) setTimeOpen(false);
    };
    window.addEventListener("resize", placeTime);
    window.addEventListener("scroll", placeTime, true);
    document.addEventListener("pointerdown", close);
    return () => {
      window.removeEventListener("resize", placeTime);
      window.removeEventListener("scroll", placeTime, true);
      document.removeEventListener("pointerdown", close);
    };
  }, [timeOpen]);

  useEffect(() => {
    if (!quoteOpen) return;
    placeQuote();
    // Другий замір після відмальовки: перший робиться до того, як попап
    // потрапив у дерево, і кнопка ще може стояти не там, де стане.
    const settle = requestAnimationFrame(placeQuote);
    const close = (event: PointerEvent) => {
      // Клік ВСЕРЕДИНІ попапа не закриває його: інакше торкнутися поля
      // суми було б неможливо — воно зникало б під пальцем.
      const insideTrigger = quoteRef.current?.contains(event.target as Node);
      const insidePopover = (event.target as HTMLElement)?.closest?.("[data-quote-popover]");
      if (!insideTrigger && !insidePopover) setQuoteOpen(false);
    };
    window.addEventListener("resize", placeQuote);
    window.addEventListener("scroll", placeQuote, true);
    document.addEventListener("pointerdown", close);
    return () => {
      window.removeEventListener("resize", placeQuote);
      window.removeEventListener("scroll", placeQuote, true);
      document.removeEventListener("pointerdown", close);
      cancelAnimationFrame(settle);
    };
  }, [quoteOpen]);

  useEffect(() => {
    if (!sizesOpen) return;
    // Те саме, що з часом: розміри міг уточнити майстер на місці, поки
    // картка була відкрита.
    setSizes(request.measured_sizes ?? "");
    placeSizes();
    // Другий замір після відмальовки — з тієї ж причини, що в попапі
    // суми: перший робиться до того, як попап потрапив у дерево.
    const settle = requestAnimationFrame(placeSizes);
    const close = (event: PointerEvent) => {
      const insideTrigger = sizesRef.current?.contains(event.target as Node);
      const insidePopover = (event.target as HTMLElement)?.closest?.("[data-sizes-popover]");
      if (!insideTrigger && !insidePopover) setSizesOpen(false);
    };
    window.addEventListener("resize", placeSizes);
    window.addEventListener("scroll", placeSizes, true);
    document.addEventListener("pointerdown", close);
    return () => {
      window.removeEventListener("resize", placeSizes);
      window.removeEventListener("scroll", placeSizes, true);
      document.removeEventListener("pointerdown", close);
      cancelAnimationFrame(settle);
    };
  }, [sizesOpen]);

  useEffect(() => {
    if (!pickerOpen) return;
    place();
    const close = (event: PointerEvent) => {
      if (!triggerRef.current?.contains(event.target as Node)) setPickerOpen(false);
    };
    // Слухаємо на capture: інакше клік по самому рядку робітника встиг
    // би закрити попап раніше, ніж спрацює призначення.
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    document.addEventListener("pointerdown", close);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      document.removeEventListener("pointerdown", close);
    };
  }, [pickerOpen]);

  const avatar = (url: string | null, alt: string, small = false) =>
    url ? (
      <img
        className={`${styles.avatar} ${small ? styles.avatarSmall : ""}`}
        src={`${API_BASE}${url}`}
        alt={alt}
        loading="lazy"
      />
    ) : (
      <span className={`${styles.avatar} ${small ? styles.avatarSmall : ""}`} aria-hidden="true">
        <UserIcon className={styles.avatarIcon} />
      </span>
    );

  return (
    <article className={styles.card}>
      <header className={styles.head}>
        {avatar(request.customer_avatar, name)}
        <h3 className={styles.name}>{name}</h3>
        {/* Позначка замість зниклих дій: картка без жодної кнопки
            інакше читалася б як зламана, а не як закрита. */}
        {closed && (
          <span className={styles.closedBadge}>
            {request.status === "cancelled" ? copy.closedCancelled : copy.closedDelivered}
          </span>
        )}

        {/* Стан клієнта поруч із його іменем. Саме тут, а не в кінці
            картки: ім'я читають першим, і «дзвонити не варто» має
            стояти там само, а не через півекрана. */}
        {request.customer_anonymized_at ? (
          <span className={styles.removedBadge}>{copy.customers.removedBadge}</span>
        ) : request.customer_blocked_at ? (
          <span className={styles.blockedBadge}>{copy.customers.blockedBadge}</span>
        ) : null}

        {/* Правий стовпчик шапки: позначка «нова» над номером.
            Саме над, а не поруч, — номер тут найдовший елемент, і
            позначка збоку від нього губилася б у кінці рядка. Той
            самий status === "new", що й у переліку, тож картка й
            рядок не можуть розійтися. */}
        <span className={styles.headSide}>
          {request.status === "new" && isFresh(request.created_at) && (
            <span className={styles.newBadge}>{copy.badgeNew}</span>
          )}
          {request.customer_phone && (
            <a className={styles.phone} href={`tel:${request.customer_phone.replace(/\s/g, "")}`}>
              {/* Саме phone.svg: тут номер, за яким дзвонять, а значок
                  чату поруч із ним обіцяв листування. */}
              <PhoneIcon className={styles.phoneIcon} aria-hidden="true" />
              {request.customer_phone}
            </a>
          )}
        </span>
      </header>
      {request.pricing_requires_conversion ? <p role="status">Заявка містить USD. Валютні суми збережені окремо; оплату й гривневий прорахунок потрібно погодити перед фінансовими діями.</p> : null}

      <div className={styles.body}>
        {/* Карта тими самими налаштуваннями, що на головній клієнта:
            вона там міняє вигляд разом із темою, і друга копія правил
            розійшлася б із першою. */}
        <div className={styles.map}>
          {/* Карта є, щойно є хоч адреса: координат бракує — вона знайде
              їх сама (див. ResolvedMapContent у mapSection.tsx). */}
          {hasPoint || request.address ? (
            <ErrorBoundary fallback={<div className={styles.mapEmpty}>{copy.mapUnavailable}</div>}>
              <OrderMap
                width="100%"
                height="100%"
                apiKey={apiKey}
                mapId={mapId}
                role="MANAGER"
                emptyText={copy.mapNoPoint}
                theme={theme}
                initialCenter={hasPoint ? { lat: Number(request.lat), lng: Number(request.lng) } : undefined}
                orders={[
                  {
                    id: String(request.id),
                    lat: hasPoint ? Number(request.lat) : null,
                    lng: hasPoint ? Number(request.lng) : null,
                    address: request.address ?? "",
                    clientName: name,
                    status: request.status as never,
                  },
                ]}
              />
            </ErrorBoundary>
          ) : (
            // Порожня карта чесніша за карту не в тому місці: координат
            // немає, поки адресу не розпізнало геокодування.
            <div className={styles.mapEmpty}>{copy.mapNoPoint}</div>
          )}
        </div>

        <div className={styles.facts}>
          {/* Етапи над фактами: спершу «де ми зараз», потім подробиці.
              Кожен етап — питання до полів самої заявки, окремого
              журналу подій у системі немає. */}
          <StageTimeline label={copy.stagesLabel} stages={managerStages(request, copy)} />

          <p className={styles.line}>
            <MarkerIcon className={`${styles.lineIcon} ${styles.lineIconMarker}`} aria-hidden="true" />
            <span>{request.address}</span>
          </p>

          {/* Розміри й опис — те, що клієнт написав сам. Показуємо ПІД
              адресою: спершу куди їхати, потім що там. */}
          {request.width_mm && request.height_mm && (
            <p className={styles.line}>
              <SizeIcon className={styles.lineIcon} aria-hidden="true" />
              <span>{request.width_mm} × {request.height_mm} мм</span>
            </p>
          )}

          {request.extra_notes && (
            <p className={styles.line}>
              <EditIcon className={styles.lineIcon} aria-hidden="true" />
              <span className={styles.note}>{request.extra_notes}</span>
            </p>
          )}

          <p className={styles.line}>
            <ClockIcon className={`${styles.lineIcon} ${styles.lineIconStroke}`} aria-hidden="true" />
            <span>{when(request.scheduled_at) ?? copy.requestsNoDate}</span>
            {/* Кнопка з’являється лише після підтвердження: призначати
                час візиту в непідтверджену заявку — це домовлятися
                раніше, ніж вирішено, чи їхати взагалі. */}
            {confirmed && (
              <button
                ref={timeRef}
                type="button"
                className={styles.lineAction}
                disabled={busy}
                aria-expanded={timeOpen}
                onClick={() => setTimeOpen((open) => !open)}
              >
                {request.scheduled_at ? copy.timeChange : copy.timeSet}
              </button>
            )}
          </p>

          {/* Товари в замовленні.
              Доти картка не показувала їх узагалі. Менеджер натискав
              «Додати товар», сервер повертав 201 — і на екрані не
              змінювалося рівно нічого: ні рядка, ні суми. Дія читалася
              як зламана, хоч позиція вже лежала в базі. Тепер результат
              видно там само, де його роблять. */}
          {(confirmed || items.length > 0) && (
            <div className={styles.items}>
              <p className={styles.itemsTitle}>{copy.itemsTitle}</p>

              {items.length === 0 ? (
                <p className={styles.itemsEmpty}>{copy.itemsEmpty}</p>
              ) : (
                <>
                  <ul className={styles.itemsList}>
                    {items.map((item) => (
                      <li key={`${item.product_id}:${item.configuration_id ?? ''}`} className={styles.itemsRow}>
                        <span className={`${styles.itemsName} ${item.configuration ? styles.configuredItemName : ''}`}>{item.name}{item.configuration && <small className={styles.configurationComposition}>{item.configuration.composition}</small>}</span>
                        <span className={styles.itemsQty}>
                          {item.quantity > 1 && `× ${item.quantity} `}
                          {money(Number(item.price) * item.quantity, item.price_currency)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className={styles.itemsTotal}>
                    <span>{copy.itemsTotal}</span>
                    <span>{formatCurrencyTotals(request.totals_by_currency ?? totalsByCurrency(items.map(item => ({ ...item, currency: item.price_currency }))))}</span>
                  </p>
                </>
              )}
            </div>
          )}

          {/* Розміри з місця — та сама сіра підкладка, що в товарів і
              прорахунку: це три факти про замовлення, і третій не має
              виглядати як щось іншого роду.

              Поле ОДНЕ й вільне. Пара чисел вище — те, що клієнт увів
              сам; тут те, що зняв майстер, і в два числа воно не
              вкладається: у ролети ще вал і короб, у дверей сторона
              відкривання. Показуємо обом ролям одне й те саме поле —
              див. routes/measuredSizes.js. */}
          {confirmed && (
            <div className={styles.items}>
              <p className={styles.itemsTitle}>{copy.sizesTitle}</p>
              {request.measured_sizes ? (
                <p className={styles.sizesValue}>{request.measured_sizes}</p>
              ) : (
                <p className={styles.itemsEmpty}>{copy.sizesEmpty}</p>
              )}

              {!closed && (
                <button
                  ref={sizesRef}
                  type="button"
                  className={styles.quoteBtn}
                  disabled={busy}
                  aria-expanded={sizesOpen}
                  onClick={() => setSizesOpen((open) => !open)}
                >
                  <SizeIcon className={styles.quoteBtnIcon} aria-hidden="true" />
                  {request.measured_sizes ? copy.sizesChange : copy.sizesOpen}
                </button>
              )}
            </div>
          )}

          {/* Прорахунок після заміру — окремо від каталожної суми вище.
              Каталожна це орієнтир ДО візиту, а ця — те, що назвала жива
              людина після нього. Розмір майже завжди нестандартний, тож
              числа розходяться, і зливати їх в одне не можна.

              Доти менеджер не бачив цієї суми НІДЕ: майстер вписував її
              на місці, вона лягала в базу, і в панелі про це не було ні
              рядка. */}
          {confirmed && (
            <div className={styles.items}>
              <p className={styles.itemsTitle}>{copy.quoteTitle}</p>
              {request.quoted_goods === null || request.pricing_requires_conversion ? (
                <p className={styles.itemsEmpty}>{copy.quoteEmpty}</p>
              ) : (
                <>
                  <p className={styles.itemsRow}>
                    <span className={styles.itemsName}>{copy.quoteGoods}</span>
                    <span className={styles.itemsQty}>{money(request.quoted_goods)}</span>
                  </p>
                  {request.quoted_service !== null && (
                    <p className={styles.itemsRow}>
                      <span className={styles.itemsName}>{copy.quoteService}</span>
                      <span className={styles.itemsQty}>{money(request.quoted_service)}</span>
                    </p>
                  )}
                  <p className={styles.itemsTotal}>
                    <span>{copy.itemsTotal}</span>
                    <span>
                      {money(Number(request.quoted_goods) + Number(request.quoted_service ?? 0))}
                    </span>
                  </p>
                </>
              )}

              {/* Кнопка стоїть під самою сумою, а не в загальному ряду
                  дій: вона про це число, і поруч із ним зрозуміло, що
                  саме вона змінить. Обробник спільний із майстром —
                  routes/quote.js, і він уже сповіщає клієнта. */}
              {!closed && (
                <button
                  ref={quoteRef}
                type="button"
                className={styles.quoteBtn}
                disabled={busy || request.pricing_requires_conversion}
                aria-expanded={quoteOpen}
                onClick={() => setQuoteOpen((open) => !open)}
              >
                <EditIcon className={styles.quoteBtnIcon} aria-hidden="true" />
                {copy.quoteOpen}
              </button>
              )}
            </div>
          )}

          {!confirmed ? (
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.primary}
                disabled={busy}
                onClick={() => onAction(request.id, "confirm")}
              >
                {copy.actionConfirm}
              </button>
              {/* Доти тут стояло «Пізніше» — кнопка без жодного
                  обробника, тобто підпис, який вдавав дію. Замість неї
                  справжня: лист клієнтові в чат. Саме туди менеджер і
                  йде, коли з заявкою треба спершу розібратися. */}
              <button
                type="button"
                className={styles.ghost}
                disabled={busy}
                onClick={() => navigate(`/chat?customer=${request.customer_id}`)}
              >
                <ChatIcon className={styles.ghostIcon} aria-hidden="true" />
                {copy.actionWrite}
              </button>
            </div>
          ) : closed ? (
            // Закрите замовлення не редагують: воно вже поїхало до
            // клієнта або скасоване. Дії тут обіцяли б те, чого система
            // більше не робить, — а позначка в шапці вже все сказала.
            null
          ) : (
            <>
              <p className={styles.confirmed}>{copy.actionConfirmed}</p>

              <div className={styles.actions}>
                {/* Товар додається просто тут, а не окремою сторінкою:
                    менеджер робить це під час розмови з клієнтом, і
                    йти кудись означало б згубити картку з очей. */}
                <button
                  ref={itemsRef}
                  type="button"
                  className={styles.ghost}
                  disabled={busy}
                  aria-expanded={itemsOpen}
                  onClick={() => setItemsOpen((open) => !open)}
                >
                  <AddIcon className={styles.ghostIcon} aria-hidden="true" />
                  {copy.addProduct}
                </button>

                <button
                  ref={triggerRef}
                  type="button"
                  className={styles.ghost}
                  disabled={busy}
                  aria-expanded={pickerOpen}
                  onClick={() => setPickerOpen((open) => !open)}
                >
                  {request.worker_name ?? copy.actionAssign}
                  {/* Та сама стрілка, що в «Всіх характеристиках» товару:
                      обидві кнопки відкривають поповер, і без неї
                      натиснути її ніщо не запрошувало. Розвертається на
                      180°, коли поповер відкрито. */}
                  <ChevronIcon
                    className={`${styles.chevron} ${pickerOpen ? styles.chevronOpen : ""}`}
                    aria-hidden="true"
                  />
                </button>

                {/* Виробництво. Клієнт бачив ці етапи в таймлайні від
                    самого початку, а рухати їх не було чим: ендпоінт
                    статусу існував, але жоден екран його не викликав.
                    Через це жодне замовлення не доходило до кінця.

                    Кнопка рівно ОДНА — наступний крок. Три поруч
                    читалися б як вибір, хоч порядок тут жорсткий:
                    у виробництво → готово → видано.

                    Стоїть у ТОМУ САМОМУ ряду, що «Додати товар» і
                    майстер, а не в своєму. Власний ряд не додавав
                    сенсу, зате на комп'ютері ламав рядок: три пігулки
                    вміщаються в нього з великим запасом, і кнопка
                    сама собою висіла другим поверхом. На телефоні
                    ряд однаково стає стовпчиком — правило вже є в
                    медіазапиті. */}
                {nextStep && (
                  <button
                    type="button"
                    className={styles.primary}
                    disabled={busy}
                    onClick={() => onAction(request.id, "status", { status: nextStep.status })}
                  >
                    <ReloadIcon className={styles.ghostIcon} aria-hidden="true" />
                    {nextStep.label}
                  </button>
                )}
              </div>

              {/* Спосіб оплати теж попапом, як і робітник: дві дії підряд
                  просто в картці читалися як перемикач, хоч це вибір, і
                  його роблять один раз. */}
              <div className={styles.payment}>
                <span className={styles.paymentLabel}>{copy.paymentTitle}</span>
                <button
                  ref={payRef}
                  type="button"
                  className={styles.ghost}
                  disabled={busy || request.pricing_requires_conversion}
                  aria-expanded={payOpen}
                  onClick={() => setPayOpen((open) => !open)}
                >
                  {chosenPay ? (
                    <>
                      {chosenPay === "cash" ? (
                        <CashIcon className={styles.payIcon} aria-hidden="true" />
                      ) : (
                        <CardIcon className={styles.payIcon} aria-hidden="true" />
                      )}
                      {chosenPay === "cash" ? copy.paymentCash : copy.paymentOnline}
                    </>
                  ) : (
                    copy.paymentChoose
                  )}
                  <ChevronIcon
                    className={`${styles.chevron} ${payOpen ? styles.chevronOpen : ""}`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Попап робітників — тими самими стилями, що характеристики
          товару: портал у body, бо всередині картки його різало б
          переповнення, і фіксовані координати від кнопки. */}
      {pickerOpen &&
        pickerPos &&
        createPortal(
          <div
            className={styles.picker}
            style={pickerPos}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <p className={styles.pickerTitle}>{copy.actionAssign}</p>

            {workers.length === 0 && <p className={styles.pickerEmpty}>{copy.workersEmpty}</p>}

            <ul className={styles.pickerList}>
              {workers.map((worker) => (
                <li key={worker.id} className={styles.pickerItem}>
                  {avatar(worker.avatar_url, worker.full_name, true)}
                  <span className={styles.pickerName}>{worker.full_name}</span>
                  <span className={worker.is_busy ? styles.busy : styles.free}>
                    {worker.is_busy ? copy.workerBusy : copy.workerFree}
                  </span>
                  <button
                    type="button"
                    className={styles.pickBtn}
                    disabled={busy}
                    onClick={() => {
                      setPickerOpen(false);
                      onAction(request.id, "worker", { employee_id: worker.id });
                    }}
                  >
                    {copy.actionConfirm}
                  </button>
                </li>
              ))}
            </ul>

            <p className={styles.pickerHint}>{copy.workersHint}</p>
          </div>,
          document.body,
        )}

      {payOpen &&
        payPos &&
        createPortal(
          <div
            className={styles.picker}
            style={payPos}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <p className={styles.pickerTitle}>{copy.paymentTitle}</p>
            <ul className={styles.pickerList}>
              {([
                ["cash", copy.paymentCash, CashIcon, true],
                // Онлайн-оплати ще немає: платіжний провайдер
                // під’єднується окремо й лише на бойовому домені.
                // Кнопка лишається на місці, але не вдає робочу —
                // мовчазне збереження способу, якого не існує, гірше
                // за чесний підпис.
                ["liqpay", copy.paymentOnline, CardIcon, false],
              ] as const).map(([system, label, Icon, ready]) => (
                <li key={system}>
                  <button
                    type="button"
                    className={`${styles.payOption} ${chosenPay === system ? styles.payOptionActive : ""}`}
                    disabled={busy || !ready || request.pricing_requires_conversion}
                    aria-pressed={chosenPay === system}
                    onClick={() => {
                      if (!ready) return;
                      setPayOpen(false);
                      onAction(request.id, "payment", { payment_system: system });
                    }}
                  >
                    <Icon className={styles.payIcon} aria-hidden="true" />
                    {label}
                    {!ready && <span className={styles.paySoon}>{copy.paymentSoon}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>,
          document.body,
        )}

      {/* Пошук товару — той самий портал і ті самі координати, що в
          решти попапів картки. */}
      {itemsOpen &&
        itemsPos &&
        createPortal(
          <div
            className={styles.picker}
            data-items-popover
            style={itemsPos}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <p className={styles.pickerTitle}>
              <AddIcon className={styles.pickerTitleIcon} aria-hidden="true" />
              {copy.addProduct}
            </p>

            <div className={styles.itemSearch}>
              <SearchIcon className={styles.itemSearchIcon} aria-hidden="true" />
              <input
                className={styles.itemSearchInput}
                type="search"
                value={query}
                placeholder={copy.addProductSearch}
                onChange={(event) => setQuery(event.target.value)}
                autoFocus
              />
            </div>

            {!suggestions.idle && (
              <ul className={styles.pickerList}>
                {suggestions.products.length === 0 && !suggestions.loading && (
                  <li className={styles.pickerEmpty}>{copy.addProductEmpty}</li>
                )}
                {suggestions.products.map((product) => (
                  <li key={product.id}>
                    <button
                      type="button"
                      className={styles.payOption}
                      disabled={busy}
                      onClick={() => {
                        setItemsOpen(false);
                        setQuery("");
                        onAction(request.id, "items", { product_id: Number(product.id), quantity: 1 });
                      }}
                    >
                      {product.name} · {money(product.price, product.currency)}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>,
          document.body,
        )}

      {/* Попап часу візиту — той самий портал і ті самі координати, що в
          двох попередніх: три різні механіки в одній картці читалися б
          як три різні застосунки. */}
      {timeOpen &&
        timePos &&
        createPortal(
          <div
            className={styles.picker}
            data-time-popover
            style={timePos}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <p className={styles.pickerTitle}>
              <ClockIcon className={styles.pickerTitleIcon} aria-hidden="true" />
              {copy.timeTitle}
            </p>

            {/* datetime-local, а не два поля: дата й година тут — одна
                домовленість, і розводити їх означало б дати менеджеру
                можливість зберегти половину.

                Підпис над полем обовʼязковий саме тут. Порожній
                datetime-local на телефоні — просто сіра смуга: власного
                тексту браузер у неї не кладе, і поки часу не призначено,
                попап не пояснював, що це поле взагалі таке. */}
            <label className={styles.quoteField}>
              <span className={styles.quoteLabel}>{copy.timeLabel}</span>
              <input
                className={styles.timeInput}
                type="datetime-local"
                value={timeValue}
                onChange={(event) => setTimeValue(event.target.value)}
              />
            </label>

            <p className={styles.pickerHint}>{copy.timeHint}</p>

            <button
              type="button"
              className={styles.saveBtn}
              disabled={busy || !timeValue}
              onClick={() => {
                setTimeOpen(false);
                // Значення інпута — локальний час без зони. Проганяємо
                // через Date, щоб на сервер поїхав ISO, а не рядок, який
                // Postgres витлумачить як завгодно.
                onAction(request.id, "schedule", {
                  scheduled_at: new Date(timeValue).toISOString(),
                });
              }}
            >
              {/* approved.svg на currentColor, а не зашитий зелений.
                  У approved-green.svg обидва кольори задані у файлі, і
                  на темній підкладці попапа темно-зелене кільце майже
                  зникало. Тут галочка бере колір самої кнопки, тож
                  однаково читається в обох темах — той самий прийом,
                  що в «Додано!» на картці товару. */}
              <ApprovedIcon className={styles.saveBtnIcon} aria-hidden="true" />
              {copy.timeSave}
            </button>
          </div>,
          document.body,
        )}

      {/* Попап суми. Той самий портал і ті самі координати, що в решти
          попапів картки: чотири різні механіки в одному місці читалися б
          як чотири різні застосунки. */}
      {quoteOpen &&
        quotePos &&
        createPortal(
          <div
            className={styles.picker}
            data-quote-popover
            style={quotePos}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <p className={styles.pickerTitle}>{copy.quoteTitle}</p>

            <label className={styles.quoteField}>
              <span className={styles.quoteLabel}>{copy.quoteGoods}</span>
              <input
                className={styles.timeInput}
                // inputMode, а не type="number": лічильник зі стрілками в
                // полі суми нікому не потрібен, а цифрову клавіатуру на
                // телефоні дає й так.
                inputMode="decimal"
                value={goods}
                onChange={(event) => setGoods(event.target.value)}
              />
            </label>

            <label className={styles.quoteField}>
              <span className={styles.quoteLabel}>{copy.quoteService}</span>
              <input
                className={styles.timeInput}
                inputMode="decimal"
                value={service}
                onChange={(event) => setService(event.target.value)}
              />
            </label>

            <p className={styles.pickerHint}>{copy.quoteHint}</p>

            <button
              type="button"
              className={styles.saveBtn}
              disabled={busy || request.pricing_requires_conversion || (!goods.trim() && !service.trim())}
              onClick={() => {
                setQuoteOpen(false);
                // Порожнє поле НЕ надсилаємо: на сервері це означає
                // «не міняти», а не нуль. Інакше менеджер, уточнивши
                // лише монтаж, обнуляв би товар.
                onAction(request.id, "quote", {
                  goods: goods.trim() || undefined,
                  service: service.trim() || undefined,
                });
              }}
            >
              <ApprovedIcon className={styles.saveBtnIcon} aria-hidden="true" />
              {copy.quoteSave}
            </button>
          </div>,
          document.body,
        )}

      {/* Попап розмірів. Одне велике поле, а не форма з рядків: набір
          характеристик у ролети, сітки й дверей різний, і форма під
          них перетворилася б на анкету, де половина рядків завжди
          порожня. Пише сюди і майстер, і менеджер — обробник спільний
          (routes/measuredSizes.js). */}
      {sizesOpen &&
        sizesPos &&
        createPortal(
          <div
            className={styles.picker}
            data-sizes-popover
            style={sizesPos}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <p className={styles.pickerTitle}>
              <SizeIcon className={styles.pickerTitleIcon} aria-hidden="true" />
              {copy.sizesTitle}
            </p>

            <label className={styles.quoteField}>
              <span className={styles.quoteLabel}>{copy.sizesLabel}</span>
              <textarea
                className={styles.sizesInput}
                rows={4}
                value={sizes}
                placeholder={copy.sizesPlaceholder}
                onChange={(event) => setSizes(event.target.value)}
              />
            </label>

            <p className={styles.pickerHint}>{copy.sizesHint}</p>

            <button
              type="button"
              className={styles.saveBtn}
              disabled={busy}
              onClick={() => {
                setSizesOpen(false);
                onAction(request.id, "sizes", { sizes });
              }}
            >
              <ApprovedIcon className={styles.saveBtnIcon} aria-hidden="true" />
              {copy.sizesSave}
            </button>
          </div>,
          document.body,
        )}
    </article>
  );
}

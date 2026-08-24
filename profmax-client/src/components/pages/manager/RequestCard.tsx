import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import styles from "./RequestCard.module.css";
import { API_BASE } from "../../../lib/api";
import { useTheme } from "../../../hooks/useTheme";
import { ErrorBoundary } from "../../shared/ErrorBoundary";
import { OrderMap } from "../../map-google-api/mapSection";
import StageTimeline from "../../shared/StageTimeline";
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
  const [pickerPos, setPickerPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const [payOpen, setPayOpen] = useState(false);
  const [payPos, setPayPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const payRef = useRef<HTMLButtonElement>(null);
  const chosenPay = request.payment_system;

  // ── Час візиту ──
  //
  // Доти в картці назавжди лишалося «час узгоджується»: поле в базі
  // не заповнював ніхто. Саме узгодження відбувається в дзвінку або
  // чаті — тут менеджер лише ЗАПИСУЄ результат, тому це один інпут,
  // а не календар із вибором вільних слотів.
  const [timeOpen, setTimeOpen] = useState(false);
  const [timePos, setTimePos] = useState<{ top: number; left: number; width: number } | null>(null);
  const timeRef = useRef<HTMLButtonElement>(null);
  const [timeValue, setTimeValue] = useState("");

  const navigate = useNavigate();

  const name = request.customer_name ?? copy.requestsNoName;
  const confirmed = request.status !== "new";
  const hasPoint = request.lat != null && request.lng != null;

  /** Попап тримається своєї кнопки, але не вилазить за край вікна. */
  const positionFor = (
    ref: React.RefObject<HTMLButtonElement | null>,
    set: (pos: { top: number; left: number; width: number }) => void,
    maxWidth: number,
  ) => () => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(maxWidth, window.innerWidth - 24);
    set({
      top: rect.bottom + 8,
      left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
      width,
    });
  };

  const place = positionFor(triggerRef, setPickerPos, 360);
  const placePay = positionFor(payRef, setPayPos, 260);
  const placeTime = positionFor(timeRef, setTimePos, 300);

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
    if (!timeOpen) return;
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

        {request.customer_phone && (
          <a className={styles.phone} href={`tel:${request.customer_phone.replace(/\s/g, "")}`}>
            {/* Саме phone.svg: тут номер, за яким дзвонять, а значок
                чату поруч із ним обіцяв листування. */}
            <PhoneIcon className={styles.phoneIcon} aria-hidden="true" />
            {request.customer_phone}
          </a>
        )}
      </header>

      <div className={styles.body}>
        {/* Карта тими самими налаштуваннями, що на головній клієнта:
            вона там міняє вигляд разом із темою, і друга копія правил
            розійшлася б із першою. */}
        <div className={styles.map}>
          {hasPoint ? (
            <ErrorBoundary fallback={<div className={styles.mapEmpty}>{copy.mapUnavailable}</div>}>
              <OrderMap
                width="100%"
                height="100%"
                apiKey={apiKey}
                mapId={mapId}
                role="MANAGER"
                theme={theme}
                initialCenter={{ lat: Number(request.lat), lng: Number(request.lng) }}
                orders={[
                  {
                    id: String(request.id),
                    lat: Number(request.lat),
                    lng: Number(request.lng),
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
          <StageTimeline padding-top={20}
            label={copy.stagesLabel}
            stages={[
              // Заявка існує — інакше картки на екрані не було б.
              { label: copy.stageCreated, done: true },
              { label: copy.stageConfirmed, done: request.status !== "new" },
              { label: copy.stageWorker, done: Boolean(request.worker_name) },
              { label: copy.stageScheduled, done: Boolean(request.scheduled_at) },
              { label: copy.stageDone, done: request.measurement_status === "completed" },
            ]}
          />

          <p className={styles.line}>
            <MarkerIcon className={styles.lineIcon} aria-hidden="true" />
            <span>{request.address}</span>
          </p>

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
          ) : (
            <>
              <p className={styles.confirmed}>{copy.actionConfirmed}</p>

              <div className={styles.actions}>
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
                  disabled={busy}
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
            style={{ top: pickerPos.top, left: pickerPos.left, width: pickerPos.width }}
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
            style={{ top: payPos.top, left: payPos.left, width: payPos.width }}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <p className={styles.pickerTitle}>{copy.paymentTitle}</p>
            <ul className={styles.pickerList}>
              {([
                ["cash", copy.paymentCash, CashIcon],
                ["liqpay", copy.paymentOnline, CardIcon],
              ] as const).map(([system, label, Icon]) => (
                <li key={system}>
                  <button
                    type="button"
                    className={`${styles.payOption} ${chosenPay === system ? styles.payOptionActive : ""}`}
                    disabled={busy}
                    aria-pressed={chosenPay === system}
                    onClick={() => {
                      setPayOpen(false);
                      onAction(request.id, "payment", { payment_system: system });
                    }}
                  >
                    <Icon className={styles.payIcon} aria-hidden="true" />
                    {label}
                  </button>
                </li>
              ))}
            </ul>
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
            style={{ top: timePos.top, left: timePos.left, width: timePos.width }}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <p className={styles.pickerTitle}>
              <ClockIcon className={styles.pickerTitleIcon} aria-hidden="true" />
              {copy.timeTitle}
            </p>

            {/* datetime-local, а не два поля: дата й година тут — одна
                домовленість, і розводити їх означало б дати менеджеру
                можливість зберегти половину. */}
            <input
              className={styles.timeInput}
              type="datetime-local"
              value={timeValue}
              onChange={(event) => setTimeValue(event.target.value)}
            />

            <p className={styles.pickerHint}>{copy.timeHint}</p>

            <button
              type="button"
              className={styles.pickBtn}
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
              {copy.timeSave}
            </button>
          </div>,
          document.body,
        )}
    </article>
  );
}

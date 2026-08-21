import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./RequestCard.module.css";
import { API_BASE } from "../../../lib/api";
import { useTheme } from "../../../hooks/useTheme";
import { ErrorBoundary } from "../../shared/ErrorBoundary";
import { OrderMap } from "../../map-google-api/mapSection";
import type { ManagerCopy } from "./Manager.copy";
import type { ManagerRequest, ManagerWorker } from "../../../hooks/useManagerRequests";

import MarkerIcon from "../../../assets/icons/mapMarker.svg?react";
import ClockIcon from "../../../assets/icons/clock.svg?react";
import UserIcon from "../../../assets/icons/profile.svg?react";
import ChatIcon from "../../../assets/icons/chat.svg?react";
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
            <ChatIcon className={styles.phoneIcon} aria-hidden="true" />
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
          <p className={styles.line}>
            <MarkerIcon className={styles.lineIcon} aria-hidden="true" />
            <span>{request.address}</span>
          </p>

          <p className={styles.line}>
            <ClockIcon className={`${styles.lineIcon} ${styles.lineIconStroke}`} aria-hidden="true" />
            <span>{when(request.scheduled_at) ?? copy.requestsNoDate}</span>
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
              <button type="button" className={styles.ghost} disabled={busy}>
                {copy.actionLater}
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
    </article>
  );
}

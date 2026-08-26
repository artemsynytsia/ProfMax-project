import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./WorkerHome.module.css";
import card from "../manager/RequestCard.module.css";
import StageTimeline from "../../shared/StageTimeline";
import { ErrorBoundary } from "../../shared/ErrorBoundary";
import { OrderMap } from "../../map-google-api/mapSection";
import { useTheme } from "../../../hooks/useTheme";
import { API_BASE } from "../../../lib/api";
import type { WorkerCopy } from "./Worker.copy";
import type { WorkerRequest } from "../../../hooks/useWorkerRequests";

import MarkerIcon from "../../../assets/icons/mapMarker.svg?react";
import ClockIcon from "../../../assets/icons/clock.svg?react";
import PhoneIcon from "../../../assets/icons/phone.svg?react";
import UserIcon from "../../../assets/icons/profile.svg?react";
import SizeIcon from "../../../assets/icons/measurment.svg?react";
import EditIcon from "../../../assets/icons/edit.svg?react";
import InstallerIcon from "../../../assets/icons/installer.svg?react";
import RoadIcon from "../../../assets/icons/road.svg?react";

// ============================================================
//  WorkerCard — картка одного виїзду
//
//  Стилі беруться з RequestCard.module.css, а не пишуться заново:
//  картка майстра має бути тією самою карткою, що в менеджера, з іншими
//  кнопками. Дві копії розмітки розійшлися б із першої ж правки — рівно
//  та причина, з якої свого часу винесли RequestCard.
//
//  А от компонент окремий, і це не суперечність. У менеджера в картці
//  живуть три попапи з власним станом (робітник, оплата, час), і
//  вмонтувати в них четвертий набір кнопок означало б компонент, який
//  половину свого коду не використовує ніколи.
//
//  Карта та сама, що в менеджера. Спершу її тут не було — з міркування
//  «майстер однаково поїде навігатором». Хибно: навігатор веде за
//  адресою, яку ще треба прочитати й перенабрати, а майстер має бачити
//  ТОЧКУ — чи це той самий двір, чи інший бік вулиці. І саме він на неї
//  їде, тобто потреба в нього більша, ніж у менеджера.
// ============================================================

const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";
const mapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || "";

interface Props {
  request: WorkerRequest;
  copy: WorkerCopy;
  /** Записати подію: «в дорозі» або «виконано». */
  onEvent: (id: number, kind: string) => void;
  /** Зберегти суми після заміру. */
  onQuote: (id: number, goods: string, service: string) => void;
  busy: boolean;
  when: (value: string | null) => string | null;
}

export default function WorkerCard({ request, copy, onEvent, onQuote, busy, when }: Props) {
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [quotePos, setQuotePos] = useState<{
    left: number;
    width: number;
    maxHeight: number;
    top?: number;
    bottom?: number;
  } | null>(null);
  const quoteRef = useRef<HTMLButtonElement>(null);
  const theme = useTheme();

  // Поля відкриваються заповненими: суму частіше уточнюють, ніж вводять
  // уперше, і починати щоразу з порожнього означало б набирати її знову.
  const [goods, setGoods] = useState(request.quoted_goods?.toString() ?? "");
  const [service, setService] = useState(request.quoted_service?.toString() ?? "");

  /**
   * Той самий розрахунок, що в картці менеджера, і з тієї ж причини.
   *
   * Доти клампився лише `left`, а `top` брався як `rect.bottom + 8` без
   * огляду на висоту вікна. Кнопка «Вказати суму» стоїть унизу картки,
   * тож на телефоні попап у `position: fixed` опинявся ПІД видимою
   * областю: майстер натискав — і не бачив нічого. У нього це критичніше,
   * ніж у менеджера: телефон — його єдиний екран.
   */
  const place = () => {
    const rect = quoteRef.current?.getBoundingClientRect();
    if (!rect) return;

    const edge = 12;
    const minHeight = 180;
    const width = Math.min(300, window.innerWidth - edge * 2);
    const left = Math.max(edge, Math.min(rect.left, window.innerWidth - width - edge));

    const below = window.innerHeight - rect.bottom - 8 - edge;
    const above = rect.top - 8 - edge;

    setQuotePos(
      below < minHeight && above > below
        ? { left, width, bottom: window.innerHeight - rect.top + 8, maxHeight: Math.max(minHeight, above) }
        : { left, width, top: rect.bottom + 8, maxHeight: Math.max(minHeight, below) },
    );
  };

  useEffect(() => {
    if (!quoteOpen) return;
    place();
    const close = (event: PointerEvent) => {
      // Клік усередині попапа не закриває його: інакше торкнутися поля
      // було б неможливо — воно зникало б під пальцем.
      const inTrigger = quoteRef.current?.contains(event.target as Node);
      const inPopover = (event.target as HTMLElement)?.closest?.("[data-quote-popover]");
      if (!inTrigger && !inPopover) setQuoteOpen(false);
    };
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    document.addEventListener("pointerdown", close);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      document.removeEventListener("pointerdown", close);
    };
  }, [quoteOpen]);

  const name = request.customer_name ?? copy.requestsNoName;
  const install = request.is_installation;
  const finished = request.measurement_status === "completed";
  /** Майстер уже натиснув «Я в дорозі» — це пише сервер у статус заявки. */
  const onWay = request.measurement_status === "in_progress";
  const hasPoint = request.lat != null && request.lng != null;

  return (
    <article className={`${card.card} ${finished ? styles.cardDone : ""}`}>
      <header className={card.head}>
        {request.customer_avatar ? (
          <img className={card.avatar} src={`${API_BASE}${request.customer_avatar}`} alt={name} loading="lazy" />
        ) : (
          <span className={card.avatar} aria-hidden="true">
            <UserIcon className={card.avatarIcon} />
          </span>
        )}
        <h3 className={card.name}>{name}</h3>
        {/* Позначка замість зниклих кнопок: картка без жодної дії
            інакше читалася б як зламана, а не як закрита. */}
        {finished && <span className={styles.doneBadge}>{copy.stageDone}</span>}

        {request.customer_phone && (
          <a className={card.phone} href={`tel:${request.customer_phone.replace(/\s/g, "")}`}>
            <PhoneIcon className={card.phoneIcon} aria-hidden="true" />
            {request.customer_phone}
          </a>
        )}
      </header>

      {/* Дві колонки, як у менеджера: карта й факти поруч. На телефоні
          той самий card.body сам стає одним стовпцем — правило вже є в
          RequestCard.module.css, дублювати його тут не треба. */}
      <div className={card.body}>
        <div className={card.map}>
          {hasPoint ? (
            <ErrorBoundary fallback={<div className={card.mapEmpty}>{copy.mapUnavailable}</div>}>
              <OrderMap
                width="100%"
                height="100%"
                apiKey={apiKey}
                mapId={mapId}
                // Не CUSTOMER: у клієнта карта дозволяє ТКНУТИ в точку й
                // так задати адресу. Майстер адресу не міняє — він на неї
                // їде, і випадковий дотик по дорозі не має нічого зсувати.
                role="WORKER"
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
                  // Магазин на карті малюється сталим маркером у mapSection.tsx,
                  // тому тут його не додаємо — друга мітка в одній точці була б дефектом.
                ]}
              />
            </ErrorBoundary>
          ) : (
            // Порожня карта чесніша за карту не в тому місці: координат
            // немає, поки адресу не розпізнало геокодування.
            <div className={card.mapEmpty}>{copy.mapNoPoint}</div>
          )}
        </div>

      <div className={styles.cardBody}>
        {/* Етапи майстра — його власні, а не менеджерські.
            «Підтверджено» й «Майстер» він бачити не мусить: картка в
            нього є САМЕ тому, що заявку підтвердили й призначили на
            нього, тобто два з п'яти етапів були закриті завжди. Тут
            перелік про сам виїзд. */}
        <StageTimeline
          label={copy.stagesLabel}
          stages={[
            { label: copy.stageAssigned, done: true },
            { label: copy.stageScheduled, done: Boolean(request.scheduled_at) },
            // «В дорозі» тепер видно з поля, а не лише з журналу подій:
            // подія виїзду ставить заявці status = 'in_progress'.
            { label: copy.stageOnWay, done: onWay || finished },
            { label: copy.stageVisitDone, done: finished },
            // Сума потрібна лише після заміру: з монтажу майстер
            // повертається без прорахунку.
            {
              label: install ? copy.stageDone : copy.stageQuote,
              done: install ? finished : request.quoted_goods !== null,
            },
          ]}
        />

        {/* Тип виїзду першим рядком: на замір їдуть із рулеткою, на
            монтаж — із готовим виробом, і сплутати їх дорого. */}
        <p className={card.line}>
          {install ? (
            <InstallerIcon className={card.lineIcon} aria-hidden="true" />
          ) : (
            <SizeIcon className={card.lineIcon} aria-hidden="true" />
          )}
          <span>{install ? copy.kindInstall : copy.kindMeasure}</span>
        </p>

        <p className={card.line}>
          <MarkerIcon className={card.lineIcon} aria-hidden="true" />
          <span>{request.address}</span>
        </p>

        {request.width_mm && request.height_mm && (
          <p className={card.line}>
            <SizeIcon className={card.lineIcon} aria-hidden="true" />
            <span>{request.width_mm} × {request.height_mm} мм</span>
          </p>
        )}

        {request.extra_notes && (
          <p className={card.line}>
            <EditIcon className={card.lineIcon} aria-hidden="true" />
            <span className={card.note}>{request.extra_notes}</span>
          </p>
        )}

        <p className={card.line}>
          <ClockIcon className={`${card.lineIcon} ${card.lineIconStroke}`} aria-hidden="true" />
          <span>{when(request.scheduled_at) ?? copy.requestsNoDate}</span>
        </p>

        <div className={card.actions}>
          {/* Порядок дій — це і є порядок виїзду: спершу виїхав, потім
              виконав. Обидві кнопки одразу читалися б як вибір, хоча
              вибору немає. */}
          {!finished && (
            <>
              {/* «Я в дорозі» зникає, щойно на неї натиснули.
                  Доти вона лишалася на екрані до самого «Виконано», і
                  майстер не бачив, чи його дотик узагалі дійшов: підпис
                  той самий, кнопка на місці. Тепер її зникнення і є
                  відповіддю — виїзд уже позначений. */}
              {!onWay && (
                <button
                  type="button"
                  className={card.ghost}
                  disabled={busy}
                  onClick={() => onEvent(request.id, install ? "install_on_way" : "measure_on_way")}
                >
                  <RoadIcon className={card.ghostIcon} aria-hidden="true" />
                  {install ? copy.onWayInstall : copy.onWayMeasure}
                </button>
              )}

              <button
                type="button"
                className={card.primary}
                disabled={busy}
                onClick={() => onEvent(request.id, install ? "install_done" : "measure_done")}
              >
                {install ? copy.doneInstall : copy.doneMeasure}
              </button>
            </>
          )}

          {/* Суму називають ПІСЛЯ заміру, тож на монтажі кнопки немає:
              там ціна вже відома, і міняти її на місці нема підстав.

              На ЗАКРИТОМУ виїзді кнопки теж немає: виконана заявка
              нередагована. Далі нею розпоряджається менеджер, і тихо
              переписана заднім числом сума ставила б під сумнів усе,
              що на ній побудовано. */}
          {!install && !finished && (
            <button
              ref={quoteRef}
              type="button"
              className={card.ghost}
              disabled={busy}
              aria-expanded={quoteOpen}
              onClick={() => setQuoteOpen((open) => !open)}
            >
              {copy.quoteOpen}
            </button>
          )}
        </div>
      </div>
      </div>

      {quoteOpen &&
        quotePos &&
        createPortal(
          <div
            className={card.picker}
            data-quote-popover
            style={quotePos}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <p className={card.pickerTitle}>{copy.quoteTitle}</p>

            <label className={styles.quoteField}>
              <span className={styles.quoteLabel}>{copy.quoteGoods}</span>
              <input
                className={card.timeInput}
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
                className={card.timeInput}
                inputMode="decimal"
                value={service}
                onChange={(event) => setService(event.target.value)}
              />
            </label>

            <p className={card.pickerHint}>{copy.quoteHint}</p>

            <button
              type="button"
              className={card.pickBtn}
              disabled={busy || (!goods.trim() && !service.trim())}
              onClick={() => {
                setQuoteOpen(false);
                onQuote(request.id, goods.trim(), service.trim());
              }}
            >
              {copy.quoteSave}
            </button>
          </div>,
          document.body,
        )}
    </article>
  );
}

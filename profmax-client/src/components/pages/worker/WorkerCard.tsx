import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./WorkerHome.module.css";
import card from "../manager/RequestCard.module.css";
import StageTimeline from "../../shared/StageTimeline";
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
//  Карти тут немає навмисно. Менеджеру вона показує, куди їхати; майстер
//  цю адресу відкриває в навігаторі телефона, і копія карти в застосунку
//  лише забирає екран.
// ============================================================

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
  const [quotePos, setQuotePos] = useState<{ top: number; left: number; width: number } | null>(null);
  const quoteRef = useRef<HTMLButtonElement>(null);

  // Поля відкриваються заповненими: суму частіше уточнюють, ніж вводять
  // уперше, і починати щоразу з порожнього означало б набирати її знову.
  const [goods, setGoods] = useState(request.quoted_goods?.toString() ?? "");
  const [service, setService] = useState(request.quoted_service?.toString() ?? "");

  const place = () => {
    const rect = quoteRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(300, window.innerWidth - 24);
    setQuotePos({
      top: rect.bottom + 8,
      left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
      width,
    });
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

  return (
    <article className={card.card}>
      <header className={card.head}>
        {request.customer_avatar ? (
          <img className={card.avatar} src={`${API_BASE}${request.customer_avatar}`} alt={name} loading="lazy" />
        ) : (
          <span className={card.avatar} aria-hidden="true">
            <UserIcon className={card.avatarIcon} />
          </span>
        )}
        <h3 className={card.name}>{name}</h3>

        {request.customer_phone && (
          <a className={card.phone} href={`tel:${request.customer_phone.replace(/\s/g, "")}`}>
            <PhoneIcon className={card.phoneIcon} aria-hidden="true" />
            {request.customer_phone}
          </a>
        )}
      </header>

      {/* Одна колонка, без карти: майстер веде адресу в навігаторі, а не
          розглядає її тут. */}
      <div className={styles.cardBody}>
        <StageTimeline
          label={copy.stagesLabel}
          stages={[
            { label: copy.stageCreated, done: true },
            { label: copy.stageConfirmed, done: request.status !== "new" },
            { label: copy.stageWorker, done: Boolean(request.worker_name) },
            { label: copy.stageScheduled, done: Boolean(request.scheduled_at) },
            { label: copy.stageDone, done: finished },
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
              <button
                type="button"
                className={card.ghost}
                disabled={busy}
                onClick={() => onEvent(request.id, install ? "install_on_way" : "measure_on_way")}
              >
                {install ? copy.onWayInstall : copy.onWayMeasure}
              </button>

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
              там ціна вже відома, і міняти її на місці нема підстав. */}
          {!install && (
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

      {quoteOpen &&
        quotePos &&
        createPortal(
          <div
            className={card.picker}
            data-quote-popover
            style={{ top: quotePos.top, left: quotePos.left, width: quotePos.width }}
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

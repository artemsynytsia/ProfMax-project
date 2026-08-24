import { useState, type ComponentType, type SVGProps } from "react";
import styles from "./ManagerHome.module.css";
import RequestCard from "./RequestCard";
import ManagerCharacter from "../../animations/ManagerCharacter";
import { apiFetch, ApiError } from "../../../lib/api";
import type { ManagerCopy } from "./Manager.copy";
import type { ManagerRequest, ManagerWorker } from "../../../hooks/useManagerRequests";

import ClockIcon from "../../../assets/icons/clock.svg?react";

// ============================================================
//  RequestSection — один список заявок: заміри або монтажі
//
//  Винесено з ManagerHome, коли списків стало два. Обидва влаштовані
//  однаково — кнопка «Показати всі», одна картка на головній, решта у
//  вікні, — і другий список копією розмітки розійшовся б із першим із
//  першої ж правки. Рівно з тієї ж причини колись винесли RequestCard.
//
//  Стан у кожного списку СВІЙ: обрана заявка, відкрите вікно, зайнятий
//  рядок. Спільний стан означав би, що вибір монтажу міняє те, що видно
//  в замірах.
//
//  Дії в обох списків теж однакові й ідуть на /api/manager/orders/:id —
//  підтвердження, робітник і оплата стосуються ЗАМОВЛЕННЯ, а не того,
//  яким списком воно прийшло.
// ============================================================

interface Props {
  requests: ManagerRequest[];
  workers: ManagerWorker[];
  loading: boolean;
  failed: boolean;
  reload: () => void;
  copy: ManagerCopy;
  /** Значок, що називає список: заміри чи монтажі. */
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  showAllLabel: string;
  allTitle: string;
  emptyLabel: string;
  /** Дата візиту людською мовою; форматує сторінка, бо знає мову. */
  when: (value: string | null) => string | null;
  /** Коли заявку залишили — з датою І часом, на відміну від `when`. */
  stamp: (value: string | null) => string | null;
  /**
   * Чи малювати персонажа в порожньому стані. Він доречний РІВНО ОДИН
   * раз: двоє однакових персонажів поспіль читаються як помилка
   * верстки, а не як два порожні списки.
   */
  character?: boolean;
  /**
   * Вікно з переліком відкрилося або закрилося. Потрібно сторінці:
   * під напівпрозорим тлом лишався видимим перемикач статистики, і
   * його крапки читалися як частина вікна.
   */
  onOpenChange?: (open: boolean) => void;
}

export default function RequestSection({
  requests,
  workers,
  loading,
  failed,
  reload,
  copy,
  icon: Icon,
  showAllLabel,
  allTitle,
  emptyLabel,
  when,
  stamp,
  character = false,
  onOpenChange,
}: Props) {
  const [showAll, setShowAll] = useState(false);

  /**
   * Вікно відкриваємо ТІЛЬКИ через цю обгортку. Сторінці треба знати
   * про відкриття, і повідомляти її ефектом на showAll було б гірше:
   * ефект спрацював би ще й на першому рендері, коли нічого не
   * відкривали.
   */
  const setListOpen = (open: boolean) => {
    setShowAll(open);
    onOpenChange?.(open);
  };
  /** Яку заявку менеджер обрав із переліку; null — показуємо найсвіжішу. */
  const [pickedId, setPickedId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  /**
   * Текст помилки останньої дії, а не просто прапорець.
   *
   * Доти сюди писалося true, і на екран ішов один спільний рядок «Не
   * вдалося зберегти». Через це «товар недоступний» (400), «заявку не
   * знайдено» (404) і протухла сесія (401) виглядали однаково, хоч
   * вимагають різних дій. Сервер причину називає — лишалося її не
   * викидати.
   */
  const [actionError, setActionError] = useState<string | null>(null);

  /** Одна дія на заявку: викликаємо й перечитуємо список. */
  const act = async (id: number, path: string, body?: unknown) => {
    setBusyId(id);
    setActionError(null);
    try {
      await apiFetch(`/api/manager/orders/${id}/${path}`, {
        // Дії міняють наявну заявку, тому PATCH. Виняток — "items":
        // додавання товару СТВОРЮЄ рядок у замовленні, і сервер чекає
        // саме POST.
        method: path === "items" ? "POST" : "PATCH",
        body: body ? JSON.stringify(body) : undefined,
      });
      reload();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : copy.actionFailed);
    } finally {
      setBusyId(null);
    }
  };

  /** Що показуємо на головній: обрану заявку або найсвіжішу. */
  const shown = requests.find((request) => request.id === pickedId) ?? requests[0] ?? null;
  const empty = !loading && !failed && requests.length === 0;

  return (
    <>
      {/* Кнопка стоїть над карткою, за її межею — вона керує тим, що
          нижче, і всередині картки читалася б як частина самої заявки.

          Показуємо її від ПЕРШОЇ заявки, а не від другої. Доти умова
          була «більше однієї», і список монтажів із єдиним записом
          лишався взагалі без підпису: на екрані висіла картка, про яку
          неможливо здогадатися, що вона з іншого списку. Підпис зі
          значком тут головніший за саму дію. */}
      {!loading && !failed && requests.length > 0 && (
        <button type="button" className={styles.showAll} onClick={() => setListOpen(true)}>
          <Icon className={styles.showAllIcon} aria-hidden="true" />
          <span>{showAllLabel}</span>
          <span className={styles.showAllCount}>{requests.length}</span>
        </button>
      )}

      <section className={styles.card}>
        {/* Підпис із годинником лишається ЛИШЕ порожнім станом. Коли
            заявки є, він нічого не додає: сама картка вже про них. */}
        {empty && (
          <p className={styles.cardHint}>
            <ClockIcon className={`${styles.cardIcon} ${styles.cardIconStroke}`} aria-hidden="true" />
            {emptyLabel}
          </p>
        )}

        {loading && <p className={styles.requestsStatus}>{copy.requestsLoading}</p>}
        {!loading && failed && <p className={styles.requestsStatus}>{copy.requestsFailed}</p>}
        {/* Помилка дії — окремо від помилки завантаження: заявки на
            екрані, просто натискання не дійшло. */}
        {actionError && (
          <p className={styles.requestsStatus} role="alert">{actionError}</p>
        )}

        {/* Персонаж — це і є порожній стан картки: щойно з'являється
            перша заявка, список займає його місце. */}
        {empty && character && (
          <div className={styles.character}>
            <ManagerCharacter width={260} height={214} />
          </div>
        )}

        {/* На головній видно РІВНО ОДНУ заявку — щойно вибрану або
            найсвіжішу. Решта живе в переліку: п'ять карток із картами
            поспіль перетворювали головну на стрічку без початку. */}
        {!loading && !failed && shown && (
          <RequestCard
            request={shown}
            workers={workers}
            copy={copy}
            onAction={act}
            busy={busyId === shown.id}
            when={when}
          />
        )}
      </section>

      {/* Вікно з усіма заявками. Висота не задана: воно росте від
          кількості заявок і впирається в межу екрана, а далі
          прокручується всередині себе. */}
      {showAll && (
        <div
          className={styles.allOverlay}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setListOpen(false);
          }}
        >
          <div className={styles.allCard} role="dialog" aria-modal="true" aria-label={allTitle}>
            <header className={styles.allHead}>
              <h2 className={styles.allTitle}>
                <Icon className={styles.allTitleIcon} aria-hidden="true" />
                {allTitle}
              </h2>
              <button type="button" className={styles.allClose} onClick={() => setListOpen(false)}>
                {copy.requestsClose}
              </button>
            </header>
            <p className={styles.allHint}>{copy.requestsPickOne}</p>

            {/* Рядки, а не картки: у переліку потрібно швидко знайти
                свою заявку, а не роздивлятися кожну. Клік відкриває її
                на головній — саме там усі дії. */}
            <ul className={styles.allList}>
              {requests.map((request) => (
                <li key={request.id}>
                  <button
                    type="button"
                    className={`${styles.allItem} ${shown?.id === request.id ? styles.allItemActive : ""}`}
                    onClick={() => {
                      setPickedId(request.id);
                      setListOpen(false);
                    }}
                  >
                    {/* Ім'я і час стоять в одному рядку: у переліку
                        заявку шукають саме за «коли» — адреси часто
                        схожі, а імена повторюються. */}
                    <span className={styles.allTop}>
                      <span className={styles.allName}>
                        {request.customer_name ?? copy.requestsNoName}
                      </span>
                      <span className={styles.allWhen}>{stamp(request.created_at)}</span>
                    </span>
                    <span className={styles.allAddress}>{request.address}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}

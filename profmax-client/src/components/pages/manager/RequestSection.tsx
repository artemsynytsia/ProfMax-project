import { useState, type ComponentType, type SVGProps } from "react";
import styles from "../../shared/SectionList.module.css";
import pageStyles from "./ManagerHome.module.css";
import SectionList from "../../shared/SectionList";
import RequestCard from "./RequestCard";
import ManagerCharacter from "../../animations/ManagerCharacter";
import { apiFetch, ApiError } from "../../../lib/api";
import type { ManagerCopy } from "./Manager.copy";
import type { ManagerRequest, ManagerWorker } from "../../../hooks/useManagerRequests";

import ClockIcon from "../../../assets/icons/clock.svg?react";
import { isFresh } from "../../../lib/freshness";

// ============================================================
//  RequestSection — один список заявок: заміри або монтажі
//
//  Кнопка «Показати всі», картка на головній і вікно-перелік — це
//  тепер SectionList, спільна оболонка з ../../shared. Тут лишається
//  тільки те, чим заявки відрізняються від будь-якого іншого списку:
//  дії над замовленням (act, busyId, actionError), робітники для
//  призначення й сама RequestCard.
//
//  Стан у кожного списку СВІЙ — про це дбає SectionList: обрана
//  заявка, відкрите вікно і зайнятий рядок не течуть між замірами й
//  монтажами.
//
//  Дії в обох списків ідуть на /api/manager/orders/:id — підтвердження,
//  робітник і оплата стосуються ЗАМОВЛЕННЯ, а не того, яким списком
//  воно прийшло.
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
  icon,
  showAllLabel,
  allTitle,
  emptyLabel,
  when,
  stamp,
  character = false,
  onOpenChange,
}: Props) {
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
        // Дії міняють наявну заявку, тому PATCH. Два винятки: "items"
        // СТВОРЮЄ рядок (POST), а "status" заміщує поле цілком і
        // написаний на сервері як PUT. Метод тут не косметика —
        // помилка дає 404 на живому ендпоінті.
        method: path === "items" ? "POST" : path === "status" ? "PUT" : "PATCH",
        body: body ? JSON.stringify(body) : undefined,
      });
      reload();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : copy.actionFailed);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <SectionList
      items={requests}
      loading={loading}
      failed={failed}
      icon={icon}
      showAllLabel={showAllLabel}
      allTitle={allTitle}
      emptyLabel={emptyLabel}
      emptyIcon={ClockIcon}
      pickHint={copy.requestsPickOne}
      closeLabel={copy.requestsClose}
      loadingLabel={copy.requestsLoading}
      failedLabel={copy.requestsFailed}
      actionError={actionError}
      getKey={(request) => request.id}
      onOpenChange={onOpenChange}
      renderRow={(request) => (
        <>
          {/* Ім'я і час стоять в одному рядку: у переліку заявку
              шукають саме за «коли» — адреси часто схожі, а імена
              повторюються. */}
          <span className={styles.allTop}>
            <span className={styles.allName}>{request.customer_name ?? copy.requestsNoName}</span>
            <span className={styles.allWhen}>{stamp(request.created_at)}</span>
            {/* «Нова» — заявка, якої менеджер ще не підтверджував.
                Окремого поля під це немає й не треба: status === "new"
                означає рівно це, і саме за ним світиться перша крапка
                таймлайну.

                Останньою в рядку, після часу: позначка коротка й
                кольорова, і на правому краю всі вони стають одним
                стовпчиком, який видно, не читаючи рядків. */}
            {request.status === "new" && isFresh(request.created_at) && (
              <span className={styles.allBadge}>{copy.badgeNew}</span>
            )}
          </span>
          <span className={styles.allAddress}>{request.address}</span>
        </>
      )}
      renderCard={(request) => (
        <RequestCard
          request={request}
          workers={workers}
          copy={copy}
          onAction={act}
          busy={busyId === request.id}
          when={when}
        />
      )}
      emptyExtra={
        /* Персонаж — лише в одного списку, і клас звідси, бо він так і
           не переїхав із ManagerHome.module.css: більше ніде не
           використовується. Годинник сюди більше не пишемо — тепер
           це emptyIcon вище, малюється ВСЕРЕДИНІ cardHint поруч із
           текстом, а не окремим рядком під ним. */
        character && (
          <div className={pageStyles.character}>
            <ManagerCharacter width={260} height={214} />
          </div>
        )
      }
    />
  );
}

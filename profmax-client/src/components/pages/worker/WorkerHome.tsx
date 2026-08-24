import { useState } from "react";
import styles from "./WorkerHome.module.css";
import WorkerCard from "./WorkerCard";
import { WORKER_COPY } from "./Worker.copy";
import { pickGreeting } from "../../../lib/greeting";
import { useLanguage } from "../../../context/LanguageContext";
import { useUser } from "../../../hooks/useUser";
import { useTheme } from "../../../hooks/useTheme";
import { useWorkerRequests } from "../../../hooks/useWorkerRequests";
import { apiFetch } from "../../../lib/api";

import LogoLightIcon from "../../../assets/icons/logo-light.svg?react";
import LogoDarkIcon from "../../../assets/icons/logo-dark.svg?react";
import InstallerIcon from "../../../assets/icons/installer.svg?react";

// ============================================================
//  WorkerHome — виїзди майстра
//
//  Список, а не одна картка з переліком у вікні, як у менеджера. У них
//  різні задачі: менеджер веде десятки заявок і шукає потрібну, майстер
//  має на день дві-три й дивиться на них усі одразу. Ховати їх у вікно
//  означало б змусити його клікати заради того, що вміщається на екран.
//
//  Порядок задає сервер — за часом візиту. Найближчий виїзд згори, і це
//  єдиний порядок, який має сенс для того, хто в дорозі.
// ============================================================

export default function WorkerHome() {
  const { language } = useLanguage();
  const { user } = useUser();
  const theme = useTheme();
  const copy = WORKER_COPY[language];

  const { requests, loading, failed, reload } = useWorkerRequests();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState(false);

  const locale = language === "uk" ? "uk-UA" : "en-GB";

  /** Час візиту — з годиною: майстру важливо саме «коли», а не «якого дня». */
  const when = (value: string | null) =>
    value
      ? new Date(value).toLocaleString(locale, {
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        })
      : null;

  /** Спільна обгортка над дією: зайнятість, помилка, перечитування. */
  const run = async (id: number, request: () => Promise<unknown>) => {
    setBusyId(id);
    setActionError(false);
    try {
      await request();
      reload();
    } catch {
      setActionError(true);
    } finally {
      setBusyId(null);
    }
  };

  const onEvent = (id: number, kind: string) =>
    run(id, () =>
      apiFetch(`/api/worker/orders/${id}/event`, {
        method: "POST",
        body: JSON.stringify({ kind }),
      }),
    );

  const onQuote = (id: number, goods: string, service: string) =>
    run(id, () =>
      apiFetch(`/api/worker/orders/${id}/quote`, {
        method: "PATCH",
        // Порожнє поле НЕ надсилаємо: на сервері це означає «не міняти»,
        // а не нуль. Інакше майстер, уточнивши лише монтаж, обнуляв би
        // товар.
        body: JSON.stringify({
          goods: goods || undefined,
          service: service || undefined,
        }),
      }),
    );

  return (
    <div className={styles.page}>
      <header className={styles.greetingRow}>
        {theme === "dark" ? (
          <LogoDarkIcon className={styles.logo} />
        ) : (
          <LogoLightIcon className={styles.logo} />
        )}
        <h1 className={styles.greeting}>
          <span className={styles.greetingLead}>{pickGreeting(copy.greetings)}</span>{" "}
          <span className={styles.greetingRest}>
            {user?.name ? `${user.name}, ` : ""}
            {copy.greetingQuestion}
          </span>
        </h1>
      </header>

      {loading && <p className={styles.status}>{copy.requestsLoading}</p>}
      {!loading && failed && <p className={styles.status}>{copy.requestsFailed}</p>}
      {/* Помилка дії — окремо від помилки завантаження: заявки на
          екрані, просто натискання не дійшло. */}
      {actionError && <p className={styles.status}>{copy.actionFailed}</p>}

      {!loading && !failed && requests.length === 0 && (
        <div className={styles.empty}>
          <InstallerIcon className={styles.emptyIcon} aria-hidden="true" />
          <p className={styles.emptyText}>{copy.requestsEmpty}</p>
        </div>
      )}

      {!loading && !failed && requests.length > 0 && (
        <ul className={styles.list}>
          {requests.map((request) => (
            <li key={request.id}>
              <WorkerCard
                request={request}
                copy={copy}
                onEvent={onEvent}
                onQuote={onQuote}
                busy={busyId === request.id}
                when={when}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

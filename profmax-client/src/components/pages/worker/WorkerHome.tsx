import { useState } from "react";
import styles from "./WorkerHome.module.css";
import SectionList from "../../shared/SectionList";
import WorkerCard from "./WorkerCard";
import { WORKER_COPY } from "./Worker.copy";
import { pickGreeting } from "../../../lib/greeting";
import { useLanguage } from "../../../context/LanguageContext";
import { useUser } from "../../../hooks/useUser";
import { useWorkerRequests } from "../../../hooks/useWorkerRequests";
import { useManagerStats } from "../../../hooks/useManagerStats";
import StatsSlider from "../../shared/StatsSlider";
import { STATS_COPY } from "../../shared/stats.copy";
import { apiFetch } from "../../../lib/api";
import type { WorkerRequest } from "../../../hooks/useWorkerRequests";

import InstallerIcon from "../../../assets/icons/installer.svg?react";
import SizeIcon from "../../../assets/icons/measurment.svg?react";
import ClockIcon from "../../../assets/icons/clock.svg?react";
import { isFresh } from "../../../lib/freshness";

// ============================================================
//  WorkerHome — виїзди майстра
//
//  Три секції, та сама механіка, що в менеджера (SectionList): заміри,
//  монтажі, історія. Доти був один плаский список, і виконані виїзди
//  ніколи з нього не зникали — за тиждень роботи майстер гортав щоранку
//  ті самі закриті заявки, шукаючи серед них живі.
//
//  Порядок усередині кожної секції — за часом візиту, найближчий згори:
//  єдиний порядок, який має сенс для того, хто в дорозі.
// ============================================================

export default function WorkerHome() {
  const { language } = useLanguage();
  const { user } = useUser();
  const copy = WORKER_COPY[language];

  const { requests, loading, failed, reload } = useWorkerRequests();
  // Свій ендпоінт, спільний обробник: майстрові не можна ходити в
  // /api/manager, а числа там ті самі (routes/companyStats.js).
  const { stats, loading: statsLoading, month, setMonth } = useManagerStats("worker");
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

  /**
   * Розміри, зняті на місці.
   *
   * Порожній рядок надсилаємо як є: тут це СТИРАННЯ, а не «не міняти».
   * Поле одне, і не надіслати його означало б не викликати обробник
   * узагалі — на відміну від пари сум, де порожнє поле справді значить
   * «другу залиш як була».
   */
  const onSizes = (id: number, sizes: string) =>
    run(id, () =>
      apiFetch(`/api/worker/orders/${id}/sizes`, {
        method: "PATCH",
        body: JSON.stringify({ sizes }),
      }),
    );

  /** Найближчий виїзд згори; ті, кому час ще не призначили, — в кінець:
      доти вони спливали нагору, бо NULL сортувався як найменше. */
  const byVisitTime = (a: WorkerRequest, b: WorkerRequest) => {
    if (!a.scheduled_at && !b.scheduled_at) return 0;
    if (!a.scheduled_at) return 1;
    if (!b.scheduled_at) return -1;
    return a.scheduled_at.localeCompare(b.scheduled_at);
  };

  const done = (r: WorkerRequest) => r.measurement_status === "completed";

  /**
   * Виконані лишаються у СВОЇЙ секції, просто в кінці.
   *
   * Спершу вони жили окремою «Історією». Виявилося зайвим: майстер шукає
   * минулий виїзд там само, де робив його, — серед замірів або серед
   * монтажів, — а не в третьому списку, куди ще треба здогадатися
   * зазирнути. Від активних їх відрізняє не місце, а те, що з ними
   * більше нічого не зробиш.
   */
  const byDoneThenTime = (a: WorkerRequest, b: WorkerRequest) => {
    if (done(a) !== done(b)) return done(a) ? 1 : -1;
    return byVisitTime(a, b);
  };

  const measures = requests.filter((r) => !r.is_installation).sort(byDoneThenTime);
  const installs = requests.filter((r) => r.is_installation).sort(byDoneThenTime);

  const row = (request: WorkerRequest) => (
    <>
      <span className={styles.rowTop}>
        <span className={styles.rowName}>{request.customer_name ?? copy.requestsNoName}</span>
        {/* «Нова» — виїзд, за яким майстер ще не натиснув «Я в дорозі».
            Окремого поля для цього не заводимо: статус заявки вже має
            рівно три значення, і pending означає саме це. */}
        {request.measurement_status === "pending" && isFresh(request.created_at) && (
          <span className={styles.rowBadge}>{copy.badgeNew}</span>
        )}
        <span className={styles.rowWhen}>{when(request.scheduled_at) ?? copy.requestsNoDate}</span>
      </span>
      <span className={styles.rowAddress}>{request.address}</span>
    </>
  );

  const card = (request: WorkerRequest) => (
    <WorkerCard
      request={request}
      copy={copy}
      onEvent={onEvent}
      onQuote={onQuote}
      onSizes={onSizes}
      busy={busyId === request.id}
      when={when}
    />
  );

  return (
    <div className={styles.page}>
      <header className={styles.greetingRow}>
        {/* Лого тут більше немає: воно стоїть у шапці на кожній
            сторінці, і другий такий самий знак під нею був повтором. */}
        <h1 className={styles.greeting}>
          <span className={styles.greetingLead}>{pickGreeting(copy.greetings)}</span>{" "}
          <span className={styles.greetingRest}>
            {user?.name ? `${user.name}, ` : ""}
            {copy.greetingQuestion}
          </span>
        </h1>
      </header>

      <SectionList
        items={measures}
        loading={loading}
        failed={failed}
        icon={SizeIcon}
        showAllLabel={copy.showAllMeasure}
        allTitle={copy.sectionMeasure}
        emptyLabel={copy.emptyMeasure}
        emptyIcon={ClockIcon}
        pickHint={copy.requestsPickOne}
        closeLabel={copy.requestsClose}
        loadingLabel={copy.requestsLoading}
        failedLabel={copy.requestsFailed}
        actionError={actionError ? copy.actionFailed : null}
        getKey={(r) => `${r.is_installation ? "i" : "m"}-${r.visit_id}`}
        renderRow={row}
        renderCard={card}
      />

      <SectionList
        items={installs}
        loading={loading}
        failed={failed}
        icon={InstallerIcon}
        showAllLabel={copy.showAllInstall}
        allTitle={copy.sectionInstall}
        emptyLabel={copy.emptyInstall}
        emptyIcon={ClockIcon}
        pickHint={copy.requestsPickOne}
        closeLabel={copy.requestsClose}
        loadingLabel={copy.requestsLoading}
        failedLabel={copy.requestsFailed}
        actionError={actionError ? copy.actionFailed : null}
        getKey={(r) => `${r.is_installation ? "i" : "m"}-${r.visit_id}`}
        renderRow={row}
        renderCard={card}
      />

      {/* Та сама діаграма, що в менеджера, і той самий компонент.
          Майстер працює з тими самими замовленнями, а «скільки нас
          зараз онлайн» і «замірів проти монтажів» — питання про
          спільну роботу, не про чужу кухню. Дії «Керувати клієнтами»
          в нього немає: це не його справа. */}
      <StatsSlider
        copy={STATS_COPY[language]}
        stats={stats}
        loading={statsLoading}
        month={month}
        availableMonths={stats?.availableMonths}
        onMonthChange={setMonth}
        previousTotals={[
          stats?.previous
            ? stats.previous.products.reduce((sum, slice) => sum + slice.value, 0)
            : null,
          stats?.previous
            ? stats.previous.customers.registered + stats.previous.customers.guests
            : null,
          stats?.previous
            ? stats.previous.requests.measurements + stats.previous.requests.installations
            : null,
          null,
        ]}
      />
    </div>
  );
}

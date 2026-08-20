import { useState } from "react";
import styles from "./ManagerHome.module.css";
import StatsPie from "./StatsPie";
import { MANAGER_COPY } from "./Manager.copy";
import { pickGreeting } from "../../../lib/greeting";
import { useLanguage } from "../../../context/LanguageContext";
import { useUser } from "../../../hooks/useUser";
import { useTheme } from "../../../hooks/useTheme";
import ManagerCharacter from "../../animations/ManagerCharacter";

import LogoLightIcon from "../../../assets/icons/logo-light.svg?react";
import LogoDarkIcon from "../../../assets/icons/logo-dark.svg?react";
import ClockIcon from "../../../assets/icons/clock.svg?react";
import ChartIcon from "../../../assets/icons/analytics.svg?react";
import MarkerIcon from "../../../assets/icons/mapMarker.svg?react";
import ListIcon from "../../../assets/icons/list-orders.svg?react";
import UserIcon from "../../../assets/icons/profile.svg?react";
import { apiFetch, API_BASE } from "../../../lib/api";
import { useMeasurementRequests, type ManagerRequest } from "../../../hooks/useMeasurementRequests";

// ============================================================
//  ManagerHome — головний екран менеджера
//
//  Даних поки немає навмисно: замовлення й статистика — окремі задачі зі
//  своїми макетами. Тут стоять порожні стани, які показують менеджеру,
//  що саме тут з'явиться, і діаграма-заглушка в тому ж компоненті, який
//  потім намалює справжні частки.
// ============================================================

export default function ManagerHome() {
  const { language } = useLanguage();
  const { user } = useUser();
  const theme = useTheme();
  const copy = MANAGER_COPY[language];

  // Який із трьох показників зараз малює діаграма
  const [activeMetric, setActiveMetric] = useState(0);

  // Заявки на замір. Доти тут стояв порожній масив із поміткою «дані
  // поки навмисно відсутні» — через це картка не показувала нічого
  // навіть тоді, коли заявки в базі вже були.
  const { requests, workers, loading, failed, reload } = useMeasurementRequests();
  const [showAll, setShowAll] = useState(false);
  /** Для якої заявки зараз відкрито перелік робітників. */
  const [assigningFor, setAssigningFor] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState(false);

  /** Одна дія на заявку: викликаємо й перечитуємо список. */
  const act = async (id: number, path: string, body?: unknown) => {
    setBusyId(id);
    setActionError(false);
    try {
      await apiFetch(`/api/manager/orders/${id}/${path}`, {
        method: "PATCH",
        body: body ? JSON.stringify(body) : undefined,
      });
      setAssigningFor(null);
      reload();
    } catch {
      setActionError(true);
    } finally {
      setBusyId(null);
    }
  };

  const avatar = (url: string | null, alt: string) =>
    url ? (
      <img className={styles.avatar} src={`${API_BASE}${url}`} alt={alt} loading="lazy" />
    ) : (
      // Заглушки iuser.svg у теці немає, тому беремо profile.svg — вона
      // вже вживається як «людина» в навігації.
      <span className={styles.avatar} aria-hidden="true">
        <UserIcon className={styles.avatarIcon} />
      </span>
    );

  /** На головній — лише кілька останніх; решта за кнопкою. */
  const LATEST = 3;
  const latest = requests.slice(0, LATEST);

  const when = (value: string | null) =>
    value ? new Date(value).toLocaleDateString(language === "uk" ? "uk-UA" : "en-GB") : null;

  const renderRequest = (request: ManagerRequest) => {
    const name = request.customer_name ?? copy.requestsNoName;
    const confirmed = request.status !== "new";
    const working = busyId === request.id;

    return (
      <li key={request.id} className={styles.request}>
        <div className={styles.requestHead}>
          {avatar(request.customer_avatar, name)}
          <div className={styles.requestWho}>
            <p className={styles.requestName}>{name}</p>
            {request.customer_phone && (
              <a className={styles.requestPhone} href={`tel:${request.customer_phone.replace(/\s/g, "")}`}>
                {request.customer_phone}
              </a>
            )}
          </div>
        </div>

        <p className={styles.requestLine}>
          <MarkerIcon className={styles.requestIcon} aria-hidden="true" />
          <span>{request.address}</span>
        </p>

        <p className={styles.requestLine}>
          <ClockIcon className={`${styles.requestIcon} ${styles.requestIconStroke}`} aria-hidden="true" />
          <span>{when(request.scheduled_at) ?? copy.requestsNoDate}</span>
        </p>

        {/* Крок 1 — підтвердження. Доки заявка «new», решта дій не має
            сенсу: призначати робітника на непідтверджений замір рано. */}
        {!confirmed ? (
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.actionPrimary}
              disabled={working}
              onClick={() => act(request.id, "confirm")}
            >
              {copy.actionConfirm}
            </button>
            <button type="button" className={styles.actionGhost} disabled={working}>
              {copy.actionLater}
            </button>
          </div>
        ) : (
          <>
            <p className={styles.confirmed}>{copy.actionConfirmed}</p>

            {/* Крок 2 — робітник. */}
            {request.worker_name ? (
              <p className={styles.requestLine}>
                <span className={styles.assigned}>{request.worker_name}</span>
                <button
                  type="button"
                  className={styles.linkBtn}
                  onClick={() => setAssigningFor(assigningFor === request.id ? null : request.id)}
                >
                  {copy.actionChangeWorker}
                </button>
              </p>
            ) : (
              <button
                type="button"
                className={styles.linkBtn}
                onClick={() => setAssigningFor(assigningFor === request.id ? null : request.id)}
              >
                {copy.actionAssign}
              </button>
            )}

            {assigningFor === request.id && (
              <ul className={styles.workers}>
                {workers.length === 0 && <li className={styles.workersEmpty}>{copy.workersEmpty}</li>}
                {workers.map((worker) => (
                  <li key={worker.id} className={styles.worker}>
                    {avatar(worker.avatar_url, worker.full_name)}
                    <span className={styles.workerName}>{worker.full_name}</span>
                    <span className={worker.is_busy ? styles.workerBusy : styles.workerFree}>
                      {worker.is_busy ? copy.workerBusy : copy.workerFree}
                    </span>
                    <button
                      type="button"
                      className={styles.linkBtn}
                      disabled={working}
                      onClick={() => act(request.id, "worker", { employee_id: worker.id })}
                    >
                      {copy.actionAssign}
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {/* Крок 3 — спосіб оплати. Обирає менеджер; клієнт бачить
                результат у своєму замовленні. */}
            <div className={styles.payment}>
              <span className={styles.paymentLabel}>{copy.paymentTitle}</span>
              {([
                ["cash", copy.paymentCash],
                ["liqpay", copy.paymentOnline],
              ] as const).map(([system, label]) => (
                <button
                  key={system}
                  type="button"
                  className={`${styles.payBtn} ${request.payment_system === system ? styles.payActive : ""}`}
                  disabled={working}
                  aria-pressed={request.payment_system === system}
                  onClick={() => act(request.id, "payment", { payment_system: system })}
                >
                  {label}
                </button>
              ))}
            </div>
          </>
        )}

        {actionError && busyId === null && <p className={styles.requestsStatus}>{copy.actionFailed}</p>}
      </li>
    );
  };

  // Даних ще немає, тому всі значення null — діаграма сама покаже рівні
  // сектори з «%» замість чисел
  const segments = copy.metrics.map((label) => ({ label, value: null }));

  return (
    <div className={styles.page}>
      <header className={styles.greetingRow}>
        {theme === "dark" ? (
          <LogoDarkIcon className={styles.logo} />
        ) : (
          <LogoLightIcon className={styles.logo} />
        )}
        {/* Привітання розбите на дві частини так само, як у клієнта: на
            телефоні перша стоїть у рядку з лого, а друга переходить на
            свій рядок. На ширших екранах вони знову читаються як один
            текст. */}
        <h1 className={styles.greeting}>
          <span className={styles.greetingLead}>{pickGreeting(copy.greetings)}</span>{" "}
          <span className={styles.greetingRest}>
            {user?.name ? `${user.name}, ` : ""}
            {copy.greetingQuestion}
          </span>
        </h1>
      </header>

      {/* Персонаж живе всередині картки замовлень: він тут не прикраса, а
          сам порожній стан. Щойно з'явиться перше замовлення, список
          займе його місце — тримати обидва не потрібно, бо порожній стан
          на те й порожній. */}
      <section className={styles.card}>
        <p className={styles.cardHint}>
          <ClockIcon className={`${styles.cardIcon} ${styles.cardIconStroke}`} aria-hidden="true" />
          {requests.length > 0 ? copy.requestsTitle : copy.ordersEmpty}
        </p>

        {loading && <p className={styles.requestsStatus}>{copy.requestsLoading}</p>}
        {!loading && failed && <p className={styles.requestsStatus}>{copy.requestsFailed}</p>}

        {/* Персонаж — це і є порожній стан картки: щойно з'являється
            перша заявка, список займає його місце. */}
        {!loading && !failed && requests.length === 0 && (
          <div className={styles.character}>
            <ManagerCharacter width={260} height={214} />
          </div>
        )}

        {!loading && !failed && requests.length > 0 && (
          <>
            <ul className={styles.requests}>{latest.map(renderRequest)}</ul>

            {requests.length > LATEST && (
              <button type="button" className={styles.showAll} onClick={() => setShowAll(true)}>
                <ListIcon className={styles.showAllIcon} aria-hidden="true" />
                <span>{copy.requestsShowAll}</span>
                {/* Кількість — значком збоку, а не в дужках у рядку:
                    так вона читається як позначка, а не як частина
                    назви кнопки. */}
                <span className={styles.showAllCount}>{requests.length}</span>
              </button>
            )}
          </>
        )}
      </section>

      {/* Вікно з усіма заявками. Висота не задана: воно росте від
          кількості заявок і впирається в межу екрана, а далі
          прокручується всередині себе. */}
      {showAll && (
        <div
          className={styles.allOverlay}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowAll(false);
          }}
        >
          <div className={styles.allCard} role="dialog" aria-modal="true" aria-label={copy.requestsAllTitle}>
            <header className={styles.allHead}>
              <h2 className={styles.allTitle}>{copy.requestsAllTitle}</h2>
              <button type="button" className={styles.allClose} onClick={() => setShowAll(false)}>
                {copy.requestsClose}
              </button>
            </header>
            <ul className={`${styles.requests} ${styles.allList}`}>{requests.map(renderRequest)}</ul>
          </div>
        </div>
      )}

      <section className={styles.card}>
        <p className={styles.cardHint}>
          <ChartIcon className={styles.cardIcon} aria-hidden="true" />
          {copy.statsTitle}
        </p>

        <div className={styles.statsBody}>
          {/* Список і крапки показують те саме: список називає показники,
              крапки перемикають, який із них малює діаграма */}
          <ol className={styles.metricList}>
            {copy.metrics.map((metric, index) => (
              <li key={metric}>
                <button
                  type="button"
                  className={`${styles.metricItem} ${index === activeMetric ? styles.metricActive : ""}`}
                  onClick={() => setActiveMetric(index)}
                  aria-current={index === activeMetric ? "true" : undefined}
                >
                  {metric}
                </button>
              </li>
            ))}
          </ol>

          <div className={styles.chartWrap}>
            <StatsPie segments={segments} />
            <p className={styles.noData}>{copy.noData}</p>
          </div>
        </div>
      </section>

      <nav className={styles.pager} aria-label={copy.metricPagerLabel}>
        {copy.metrics.map((metric, index) => (
          <button
            key={metric}
            type="button"
            className={`${styles.dot} ${index === activeMetric ? styles.dotActive : ""}`}
            onClick={() => setActiveMetric(index)}
            aria-current={index === activeMetric ? "true" : undefined}
            aria-label={`${copy.metricPagerLabel} ${index + 1}: ${metric}`}
          />
        ))}
      </nav>
    </div>
  );
}

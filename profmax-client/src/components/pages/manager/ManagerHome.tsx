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
  const { requests, loading, failed } = useMeasurementRequests();
  const [showAll, setShowAll] = useState(false);

  /** На головній — лише кілька останніх; решта за кнопкою. */
  const LATEST = 3;
  const latest = requests.slice(0, LATEST);

  const when = (value: string | null) =>
    value ? new Date(value).toLocaleDateString(language === "uk" ? "uk-UA" : "en-GB") : null;

  const renderRequest = (request: ManagerRequest) => (
    <li key={request.id} className={styles.request}>
      <p className={styles.requestName}>{request.customer_name ?? copy.requestsNoName}</p>

      <p className={styles.requestLine}>
        <MarkerIcon className={styles.requestIcon} aria-hidden="true" />
        <span>{request.address}</span>
      </p>

      <p className={styles.requestLine}>
        <ClockIcon className={`${styles.requestIcon} ${styles.requestIconStroke}`} aria-hidden="true" />
        <span>{when(request.scheduled_at) ?? copy.requestsNoDate}</span>
      </p>

      {request.customer_phone && (
        <a className={styles.requestPhone} href={`tel:${request.customer_phone.replace(/\s/g, "")}`}>
          {request.customer_phone}
        </a>
      )}
    </li>
  );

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
        <h1 className={styles.greeting}>
          {pickGreeting(copy.greetings)}
          {user?.name ? ` ${user.name},` : ""} {copy.greetingQuestion}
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

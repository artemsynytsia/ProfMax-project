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
import MoreIcon from "../../../assets/icons/more.svg?react";
import { apiFetch } from "../../../lib/api";
import { useMeasurementRequests } from "../../../hooks/useMeasurementRequests";
import RequestCard from "./RequestCard";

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
  /** Яку заявку менеджер обрав із переліку; null — показуємо найсвіжішу. */
  const [pickedId, setPickedId] = useState<number | null>(null);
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
      reload();
    } catch {
      setActionError(true);
    } finally {
      setBusyId(null);
    }
  };

  /** Що показуємо на головній: обрану заявку або найсвіжішу. */
  const shown = requests.find((request) => request.id === pickedId) ?? requests[0] ?? null;

  const when = (value: string | null) =>
    value ? new Date(value).toLocaleDateString(language === "uk" ? "uk-UA" : "en-GB") : null;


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
      {/* Кнопка стоїть під привітанням, за межею — вона керує тим, що
          нижче, і всередині картки читалася б як частина самої заявки. */}
      {!loading && !failed && requests.length > 1 && (
        <button type="button" className={styles.showAll} onClick={() => setShowAll(true)}>
          <MoreIcon className={styles.showAllIcon} aria-hidden="true" />
          <span>{copy.requestsShowAll}</span>
          <span className={styles.showAllCount}>{requests.length}</span>
        </button>
      )}

      <section className={styles.card}>
        {/* Підпис із годинником лишається ЛИШЕ порожнім станом. Коли
            заявки є, він нічого не додає: сама картка вже про них. */}
        {!loading && !failed && requests.length === 0 && (
          <p className={styles.cardHint}>
            <ClockIcon className={`${styles.cardIcon} ${styles.cardIconStroke}`} aria-hidden="true" />
            {copy.ordersEmpty}
          </p>
        )}

        {loading && <p className={styles.requestsStatus}>{copy.requestsLoading}</p>}
        {!loading && failed && <p className={styles.requestsStatus}>{copy.requestsFailed}</p>}
        {/* Помилка дії — окремо від помилки завантаження: заявки на
            екрані, просто натискання не дійшло. */}
        {actionError && <p className={styles.requestsStatus}>{copy.actionFailed}</p>}

        {/* Персонаж — це і є порожній стан картки: щойно з'являється
            перша заявка, список займає його місце. */}
        {!loading && !failed && requests.length === 0 && (
          <div className={styles.character}>
            <ManagerCharacter width={260} height={214} />
          </div>
        )}

        {/* На головній видно РІВНО ОДНУ заявку — щойно вибрану або
            найсвіжішу. Решта живе в переліку: п'ять карток із картами
            поспіль перетворювали головну на стрічку без початку. */}
        {!loading && !failed && shown && (
          <>
            <RequestCard
              request={shown}
              workers={workers}
              copy={copy}
              onAction={act}
              busy={busyId === shown.id}
              when={when}
            />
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
                      setShowAll(false);
                    }}
                  >
                    <span className={styles.allName}>
                      {request.customer_name ?? copy.requestsNoName}
                    </span>
                    <span className={styles.allAddress}>{request.address}</span>
                  </button>
                </li>
              ))}
            </ul>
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

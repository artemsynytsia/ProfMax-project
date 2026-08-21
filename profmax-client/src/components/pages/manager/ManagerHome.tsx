import { useState } from "react";
import styles from "./ManagerHome.module.css";
import StatsPie from "./StatsPie";
import { MANAGER_COPY } from "./Manager.copy";
import { pickGreeting } from "../../../lib/greeting";
import { useLanguage } from "../../../context/LanguageContext";
import { useUser } from "../../../hooks/useUser";
import { useTheme } from "../../../hooks/useTheme";

import LogoLightIcon from "../../../assets/icons/logo-light.svg?react";
import LogoDarkIcon from "../../../assets/icons/logo-dark.svg?react";
import ChartIcon from "../../../assets/icons/analytics.svg?react";
import MeasurementIcon from "../../../assets/icons/measurment.svg?react";
import InstallerIcon from "../../../assets/icons/installer.svg?react";
import { useMeasurementRequests, useInstallationRequests } from "../../../hooks/useManagerRequests";
import RequestSection from "./RequestSection";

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

  // Два списки: заміри й монтажі. Розводить їх сервер — заявка з
  // розмірами створює installation_request замість measurement_request,
  // тож те саме замовлення у двох списках опинитися не може.
  //
  // Стан кожного списку живе в самому RequestSection: спільний означав
  // би, що вибір монтажу міняє те, що видно в замірах.
  const measurements = useMeasurementRequests();
  const installations = useInstallationRequests();

  // Чи відкрите зараз вікно з переліком заявок — хоч у замірів, хоч у
  // монтажів. Списки не знають один про одного, тому лічильник, а не
  // прапорець: інакше закриття одного вікна «гасило» б стан другого.
  const [openLists, setOpenLists] = useState(0);
  const listOpen = openLists > 0;
  const trackList = (open: boolean) => setOpenLists((count) => Math.max(0, count + (open ? 1 : -1)));

  const when = (value: string | null) =>
    value ? new Date(value).toLocaleDateString(language === "uk" ? "uk-UA" : "en-GB") : null;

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

      {/* Персонаж живе всередині картки замірів: він тут не прикраса, а
          сам порожній стан. Другому списку його НЕ передаємо — двоє
          однакових персонажів поспіль читаються як помилка верстки. */}
      <RequestSection
        {...measurements}
        copy={copy}
        icon={MeasurementIcon}
        showAllLabel={copy.requestsShowAll}
        allTitle={copy.requestsAllTitle}
        emptyLabel={copy.ordersEmpty}
        when={when}
        character
        onOpenChange={trackList}
      />

      <RequestSection
        {...installations}
        copy={copy}
        icon={InstallerIcon}
        showAllLabel={copy.installationsShowAll}
        allTitle={copy.installationsAllTitle}
        emptyLabel={copy.installationsEmpty}
        when={when}
        onOpenChange={trackList}
      />

      {/* Статистика — слайдер, а не одна картка зі списком збоку.
          Кожен показник має власну картку: доти три назви стояли
          стовпчиком поруч із однією діаграмою, і незрозуміло було, чи
          діаграма показує обраний показник, чи всі три відразу. */}
      <p className={styles.statsHead}>
        <ChartIcon className={styles.cardIcon} aria-hidden="true" />
        {copy.statsTitle}
      </p>

      <div className={styles.statsViewport}>
        {/* Доріжка їде цілком, картки лишаються на місці одна відносно
            одної — тому перехід плавний, а не перемальовування. */}
        <div
          className={styles.statsTrack}
          style={{ transform: `translateX(-${activeMetric * 100}%)` }}
        >
          {copy.metrics.map((metric, index) => {
            const current = index === activeMetric;
            return (
              <section
                key={metric}
                className={`${styles.card} ${styles.statsSlide}`}
                // Приховані картки лишаються в доріжці, але з екрана їх
                // треба прибрати повністю: інакше читалка озвучує три
                // показники поспіль, а Tab заходить у невидиме.
                aria-hidden={!current}
                inert={!current ? true : undefined}
              >
                <h3 className={styles.statsMetric}>{metric}</h3>
                <div className={styles.chartWrap}>
                  <StatsPie segments={[{ label: metric, value: null }]} size={200} />
                  <p className={styles.noData}>{copy.noData}</p>
                </div>
              </section>
            );
          })}
        </div>
      </div>

      {/* Крапки ховаємо, поки відкрито вікно з переліком: тло в нього
          напівпрозоре, і вони просвічували крізь нього так, ніби
          належать самому вікну. */}
      {!listOpen && (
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
      )}
    </div>
  );
}

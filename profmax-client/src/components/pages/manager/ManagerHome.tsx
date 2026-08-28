import { useState } from "react";
import styles from "./ManagerHome.module.css";
import StatsPie, { sliceOpacity } from "./StatsPie";
import { MANAGER_COPY } from "./Manager.copy";
import { pickGreeting } from "../../../lib/greeting";
import { useLanguage } from "../../../context/LanguageContext";
import { useUser } from "../../../hooks/useUser";
import { useTheme } from "../../../hooks/useTheme";

import LogoLightIcon from "../../../assets/icons/logo-light.svg?react";
import LogoDarkIcon from "../../../assets/icons/logo-dark.svg?react";
import ChartIcon from "../../../assets/icons/analytics.svg?react";
import PeopleIcon from "../../../assets/icons/peopleaddsomething.svg?react";
import MeasurementIcon from "../../../assets/icons/measurment.svg?react";
import InstallerIcon from "../../../assets/icons/installer.svg?react";
import { useMeasurementRequests, useInstallationRequests } from "../../../hooks/useManagerRequests";
import { useManagerStats } from "../../../hooks/useManagerStats";
import RequestSection from "./RequestSection";
import CustomersModal from "./CustomersModal";
import { useNotifications } from "../../../context/NotificationContext";
import type { PieSegment } from "./StatsPie";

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

  // Який із показників зараз малює діаграма
  const [activeMetric, setActiveMetric] = useState(0);

  // Перелік клієнтів із діями. Відкривається з картки «Клієнти» —
  // цифра й люди за нею мають бути в одному місці.
  const [customersOpen, setCustomersOpen] = useState(false);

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

  const locale = language === "uk" ? "uk-UA" : "en-GB";

  const when = (value: string | null) =>
    value ? new Date(value).toLocaleDateString(locale) : null;

  /** Коли заявку залишили: дата І час. Без часу дві заявки, що прийшли
      того самого дня, у переліку не розрізняються ніяк. */
  const stamp = (value: string | null) =>
    value
      ? new Date(value).toLocaleString(locale, {
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        })
      : null;

  // Числа для діаграми. Доти тут стояли самі null — три рівні сектори з
  // «%» замість чисел, бо джерела не існувало взагалі.
  const { stats, reload: reloadStats } = useManagerStats();
  const { notify } = useNotifications();

  /**
   * Частки того показника, який зараз на екрані.
   *
   * Кожен показник — це співвідношення, а не одне число: кругова
   * діаграма вміє показувати саме частки, і метрика без поділу лишила б
   * її суцільним кругом.
   *
   * Поки статистика не приїхала, віддаємо один сектор без значення —
   * StatsPie сам намалює заглушку й підпише «%».
   */
  const segmentsFor = (index: number): PieSegment[] => {
    if (!stats) return [{ label: copy.metrics[index], value: null }];

    if (index === 0) {
      // Категорій може не бути жодної — тоді порожній масив зламав би
      // діаграму, бо ділити на нуль секторів нема чого.
      return stats.products.length
        ? stats.products
        : [{ label: copy.metrics[0], value: null }];
    }

    if (index === 1) {
      return [
        { label: copy.statsRegistered, value: stats.customers.registered },
        { label: copy.statsGuests, value: stats.customers.guests },
      ];
    }

    if (index === 2) {
      return [
        { label: copy.statsMeasurements, value: stats.requests.measurements },
        { label: copy.statsInstallations, value: stats.requests.installations },
      ];
    }

    // Присутність. Єдиний показник, який не з бази: її там немає, і
    // жодна таблиця її не пам'ятає — рахує сервер у пам'яті процесу
    // (sockets/presence.js). Три частки в сумі й дають онлайн, тому
    // діаграма читає їх так само, як решту.
    //
    // Порядок від найважливішого: у чаті людину вже чекають, у заявці
    // вона на півдорозі, каталог — просто цікавість. Насиченість
    // сектора спадає в тому ж порядку, тож найтемніший сектор — той,
    // до якого варто підійти першим.
    return [
      { label: copy.statsInChat, value: stats.presence.chat },
      { label: copy.statsInRequest, value: stats.presence.request },
      { label: copy.statsBrowsing, value: stats.presence.browsing },
    ];
  };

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
        stamp={stamp}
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
        stamp={stamp}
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
            const slices = segmentsFor(index);
            // Підпис «Даних поки немає» показуємо лише тоді, коли їх і
            // справді немає: діаграма з нулями малює ту саму заглушку,
            // що й до появи API, і без підпису це виглядало б як факт.
            const hasData = slices.some((slice) => (slice.value ?? 0) > 0);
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
                {/* Люди за цифрою — тут же. Доти ендпоінт списку
                    клієнтів існував, але жоден екран його не викликав:
                    менеджер бачив співвідношення «зареєстровані /
                    гості» й нікого поіменно. */}
                {index === 1 && (
                  <button
                    type="button"
                    className={styles.statsLink}
                    onClick={() => setCustomersOpen(true)}
                  >
                    <PeopleIcon className={styles.statsLinkIcon} aria-hidden="true" />
                    {copy.customersOpen}
                  </button>
                )}
                {/* Тільки в присутності: частки відповідають «хто саме
                    зараз тут», а скільки їх усього — з них не видно, і
                    «40%» без цього числа нічого не важить. */}
                {index === 3 && stats && (
                  <p className={styles.statsOnline}>{copy.statsOnlineNow(stats.presence.online)}</p>
                )}
                <div className={styles.chartWrap}>
                  <StatsPie segments={slices} size={200} />
                  {hasData ? (
                    <ul className={styles.legend}>
                      {slices.map((slice, sliceIndex) => (
                        <li key={slice.label} className={styles.legendItem}>
                          {/* Насиченість позначки бере ту саму функцію,
                              що й сектор, — інакше легенда розійшлася б
                              із діаграмою з першої ж правки. */}
                          <span
                            className={styles.legendDot}
                            style={{ opacity: sliceOpacity(sliceIndex) }}
                            aria-hidden="true"
                          />
                          <span className={styles.legendLabel}>{slice.label}</span>
                          <span className={styles.legendValue}>{slice.value}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className={styles.noData}>{copy.noData}</p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      {customersOpen && (
        <CustomersModal
          copy={copy.customers}
          onClose={() => setCustomersOpen(false)}
          onNotify={notify}
          // Блокування міняє не сам показник «зареєстровані / гості»,
          // але видалення — міняє: знеособлений клієнт лишається
          // рядком, проте перестає бути зареєстрованим. Тому діаграму
          // перечитуємо після кожної дії.
          onChanged={reloadStats}
        />
      )}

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

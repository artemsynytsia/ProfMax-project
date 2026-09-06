import { useState } from "react";
import styles from "./ManagerHome.module.css";
import { MANAGER_COPY } from "./Manager.copy";
import { pickGreeting } from "../../../lib/greeting";
import { useLanguage } from "../../../context/LanguageContext";
import { useUser } from "../../../hooks/useUser";
import { useTheme } from "../../../hooks/useTheme";

import LogoLightIcon from "../../../assets/icons/logo-light.svg?react";
import LogoDarkIcon from "../../../assets/icons/logo-dark.svg?react";

import PeopleIcon from "../../../assets/icons/peopleaddsomething.svg?react";
import MeasurementIcon from "../../../assets/icons/measurment.svg?react";
import InstallerIcon from "../../../assets/icons/installer.svg?react";
import { useMeasurementRequests, useInstallationRequests } from "../../../hooks/useManagerRequests";
import { useManagerStats } from "../../../hooks/useManagerStats";
import RequestSection from "./RequestSection";
import CustomersModal from "./CustomersModal";
import StatsSlider from "../../shared/StatsSlider";
import { STATS_COPY } from "../../shared/stats.copy";
import { useNotifications } from "../../../context/NotificationContext";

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

  // Лічильника відкритих вікон із переліком тут більше немає. Він
  // існував заради крапок-перемикачів під діаграмою: тло вікна
  // напівпрозоре, і вони просвічували крізь нього так, ніби належать
  // самому вікну, тож їх ховали. Крапок немає — картки гортаються
  // пальцем, — і ховати нічого.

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
  const { stats, loading: statsLoading, reload: reloadStats, month, setMonth } = useManagerStats();
  const { notify } = useNotifications();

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

      />

      {/* Статистика винесена в спільний компонент: ту саму діаграму
          показує сторінка майстра, і копія розмітки розійшлася б із
          першої ж правки. Гортається пальцем, без крапок під
          картками — подробиці в самому StatsSlider. */}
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
        customersAction={
          // Люди за цифрою — тут же. Доти ендпоінт списку клієнтів
          // існував, але жоден екран його не викликав: менеджер
          // бачив співвідношення «зареєстровані / гості» й нікого
          // поіменно. Майстрові такої дії немає — це не його робота.
          <button
            type="button"
            className={styles.statsLink}
            onClick={() => setCustomersOpen(true)}
          >
            <PeopleIcon className={styles.statsLinkIcon} aria-hidden="true" />
            {copy.customersOpen}
          </button>
        }
      />

      {customersOpen && (
        <CustomersModal
          copy={copy.customers}
          onClose={() => setCustomersOpen(false)}
          onNotify={notify}
          // Блокування не міняє показник «зареєстровані / гості», а
          // видалення — міняє: знеособлений клієнт лишається рядком,
          // проте перестає бути зареєстрованим. Тому діаграму
          // перечитуємо після кожної дії.
          onChanged={reloadStats}
        />
      )}
    </div>
  );
}

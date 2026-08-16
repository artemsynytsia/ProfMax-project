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

  // Замовлень поки немає — список підключимо окремою задачею. Змінна
  // потрібна вже зараз, бо саме від неї залежить, чи показувати
  // персонажа: він і є порожнім станом цієї картки.
  const orders: unknown[] = [];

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
          {copy.ordersEmpty}
        </p>

        {orders.length === 0 && (
          <div className={styles.character}>
            <ManagerCharacter width={260} height={214} />
          </div>
        )}
      </section>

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
                  {index + 1}. {metric}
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

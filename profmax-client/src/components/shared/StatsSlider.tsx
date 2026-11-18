import { useRef, useState, type ReactNode } from "react";
import styles from "./StatsSlider.module.css";
import StatsPie, { sliceOpacity } from "../pages/manager/StatsPie";
import type { PieSegment } from "../pages/manager/StatsPie";
import type { StatsCopy } from "./stats.copy";
import type { ManagerStats } from "../../hooks/useManagerStats";
import ChartIcon from "../../assets/icons/analytics.svg?react";

// ============================================================
//  StatsSlider — діаграма компанії, спільна для менеджера й майстра
//
//  Винесено зі сторінки менеджера, коли ту саму статистику попросили
//  показати майстрові. Копія розмітки розійшлася б із першої ж правки —
//  рівно та причина, з якої свого часу винесли RequestCard.
//
//  Гортається ПАЛЬЦЕМ. pointer-події, а не touch: той самий жест мишею
//  на комп'ютері працює без окремого коду.
//
//  Крапки під картками — саме орієнтири, а не перемикачі: вони кажуть,
//  котра з чотирьох зараз перед очима, але цілитися в них не треба.
//  Мішень тут одна й велика — сама картка.
// ============================================================

/**
 * '2026-09' → «вересень 2026».
 *
 * Через Date, а не власним списком назв: місяці вже вміє відмінювати
 * сам браузер, і другий перелік у проєкті розійшовся б із першим.
 * День ставимо другим числом, а не першим: у частині часових поясів
 * опівніч першого належить ще попередньому місяцю.
 */
function monthLabel(value: string): string {
  const [year, month] = value.split('-').map(Number);
  if (!year || !month) return value;
  return new Date(year, month - 1, 2).toLocaleDateString('uk-UA', {
    month: 'long',
    year: 'numeric',
  });
}

interface Props {
  /** Обраний місяць (YYYY-MM) або null — «поточний». */
  month?: string | null;
  /** Лише місяці, де щось було: порожній у списку читався б як поломка. */
  availableMonths?: string[];
  onMonthChange?: (month: string) => void;
  /** Підсумок кожного показника за ПОПЕРЕДНІЙ місяць — для порівняння. */
  previousTotals?: (number | null)[];
  copy: StatsCopy;
  /** null — ще вантажиться або не приїхало. */
  stats: ManagerStats | null;
  /** Скелетон замість карток, поки числа в дорозі. */
  loading?: boolean;
  /**
   * Додаткова дія в картці «Клієнти» — у менеджера це перехід у
   * перелік людей. Майстрові такої немає, тож і властивість
   * необовʼязкова, а не «завжди є, але вимкнена».
   */
  customersAction?: ReactNode;
}

/** Скільки треба протягнути, щоб це рахувалося як гортання, а не
    промах пальцем по картці. */
const SWIPE_THRESHOLD = 45;

export default function StatsSlider({
  copy,
  stats,
  loading = false,
  customersAction,
  month,
  availableMonths,
  onMonthChange,
  previousTotals,
}: Props) {
  const [active, setActive] = useState(0);
  const startX = useRef<number | null>(null);

  const last = copy.metrics.length - 1;

  const onPointerDown = (event: React.PointerEvent) => {
    startX.current = event.clientX;
  };

  const onPointerUp = (event: React.PointerEvent) => {
    if (startX.current === null) return;
    const moved = event.clientX - startX.current;
    startX.current = null;

    if (Math.abs(moved) < SWIPE_THRESHOLD) return;
    // Тягнемо вліво — наступна картка. Межі не зациклюємо: список
    // короткий, і стрибок із останньої на першу читався б як збій.
    setActive((current) =>
      moved < 0 ? Math.min(last, current + 1) : Math.max(0, current - 1),
    );
  };

  /**
   * Частки того показника, який зараз на екрані.
   *
   * Поки статистика не приїхала, віддаємо один сектор без значення —
   * StatsPie сам намалює заглушку й підпише «%».
   */
  const segmentsFor = (index: number): PieSegment[] => {
    if (!stats) return [{ label: copy.metrics[index], value: null }];

    if (index === 0) {
      // Категорій може не бути жодної — тоді порожній масив зламав би
      // діаграму, бо ділити на нуль секторів нема чого.
      return stats.products.length ? stats.products : [{ label: copy.metrics[0], value: null }];
    }

    if (index === 1) {
      return [
        { label: copy.registered, value: stats.customers.registered },
        { label: copy.guests, value: stats.customers.guests },
      ];
    }

    if (index === 2) {
      return [
        { label: copy.measurements, value: stats.requests.measurements },
        { label: copy.installations, value: stats.requests.installations },
      ];
    }

    // Присутність. Єдиний показник не з бази: її там немає, і жодна
    // таблиця її не пам'ятає — рахує сервер у пам'яті процесу
    // (sockets/presence.js).
    //
    // Порядок від найважливішого: у чаті людину вже чекають, у заявці
    // вона на півдорозі, каталог — просто цікавість. Насиченість
    // сектора спадає в тому ж порядку, тож найтемніший сектор — той,
    // до якого варто підійти першим.
    const presence = stats.presence;
    return [
      { label: copy.inChat, value: presence?.chat ?? 0 },
      { label: copy.inRequest, value: presence?.request ?? 0 },
      { label: copy.browsing, value: presence?.browsing ?? 0 },
    ];
  };

  return (
    <section className={styles.stats}>
      <p className={styles.head}>
        <ChartIcon className={styles.headIcon} aria-hidden="true" />
        {copy.title}

        {/* Перемикач стоїть у шапці, а не над діаграмою: він міняє ВСІ
            чотири показники одразу, і місце над одним із них обіцяло б,
            що стосується лише його. Показуємо, лише коли є з чого
            вибирати: єдиний місяць у списку — не вибір, а прикраса. */}
        {availableMonths && availableMonths.length > 1 && onMonthChange && (
          <select
            className={styles.monthPick}
            value={month ?? availableMonths[0]}
            onChange={(event) => onMonthChange(event.target.value)}
            aria-label={copy.title}
          >
            {availableMonths.map((value) => (
              <option key={value} value={value}>
                {monthLabel(value)}
              </option>
            ))}
          </select>
        )}
      </p>

      {loading ? (
        <div className={`${styles.card} ${styles.skeletonCard}`} aria-hidden="true">
          <span className={`${styles.skeletonLine} ${styles.skeletonTitle}`} />
          <span className={styles.skeletonPie} />
          <span className={styles.skeletonLine} />
          <span className={`${styles.skeletonLine} ${styles.skeletonShort}`} />
        </div>
      ) : (
        <div
          className={styles.viewport}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={() => { startX.current = null; }}
        >
          {/* Доріжка їде цілком, картки лишаються на місці одна відносно
              одної — тому перехід плавний, а не перемальовування. */}
          <div className={styles.track} style={{ transform: `translateX(-${active * 100}%)` }}>
            {copy.metrics.map((metric, index) => {
              const current = index === active;
              const slices = segmentsFor(index);
              // Підпис «Даних поки немає» показуємо лише тоді, коли їх і
              // справді немає: діаграма з нулями малює ту саму заглушку,
              // що й до появи API, і без підпису це виглядало б як факт.
              const hasData = slices.some((slice) => (slice.value ?? 0) > 0);

              return (
                <div key={metric} className={styles.slide}>
                  <section
                    className={styles.card}
                    // Приховані картки лишаються в доріжці, але з екрана
                    // їх треба прибрати повністю: інакше читалка озвучує
                    // всі показники поспіль, а Tab заходить у невидиме.
                    aria-hidden={!current}
                    inert={!current ? true : undefined}
                  >
                    <h3 className={styles.metric}>{metric}</h3>

                    {/* Тільки в присутності: частки відповідають «хто
                        саме зараз тут», а скільки їх усього — з них не
                        видно, і «40%» без цього числа нічого не важить.

                        presence може не приїхати зовсім: якщо сервер
                        старіший за цю збірку, поля в відповіді немає.
                        Тоді показуємо нуль, а не валимо всю панель
                        зверненням до undefined. */}
                    {index === 3 && stats && (
                      <p className={styles.online}>{copy.onlineNow(stats.presence?.online ?? 0)}</p>
                    )}

                    {/* Порівняння з попереднім місяцем.

                        Присутність (index 3) пропускаємо навмисно: «онлайн
                        минулого місяця» не існує як факт — це стан просто
                        зараз, і порівнювати його нема з чим.

                        Нуль минулого місяця показуємо як «не було», а не
                        «+∞%»: ділити на нуль нема чого, і відсоток тут
                        збрехав би про масштаб. */}
                    {index !== 3 && previousTotals?.[index] != null && (() => {
                      const was = previousTotals[index] as number;
                      const now = slices.reduce((sum, slice) => sum + (slice.value ?? 0), 0);
                      const diff = now - was;
                      return (
                        <p className={styles.compare}>
                          {copy.wasBefore(was)}
                          {was > 0 && diff !== 0 && (
                            <span className={diff > 0 ? styles.up : styles.down}>
                              {diff > 0 ? "+" : "−"}
                              {Math.abs(Math.round((diff / was) * 100))}%
                            </span>
                          )}
                        </p>
                      );
                    })()}

                    <div className={styles.chartWrap}>
                      <StatsPie segments={slices} size={200} />
                      {hasData ? (
                        <ul className={styles.legend}>
                          {slices.map((slice, sliceIndex) => (
                            <li key={slice.label} className={styles.legendItem}>
                              {/* Насиченість позначки бере ту саму
                                  функцію, що й сектор, — інакше легенда
                                  розійшлася б із діаграмою з першої ж
                                  правки. */}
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

                    {index === 1 && customersAction}
                  </section>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Крапки-орієнтири: котра з чотирьох карток зараз перед очима.
          Не кнопки — гортають пальцем, а цілитися в крапку поруч із
          великою мішенню незручно. Для читалки їх немає: те саме вона
          дізнається із заголовка картки. */}
      {!loading && (
        <div className={styles.dots} aria-hidden="true">
          {copy.metrics.map((metric, index) => (
            <span
              key={metric}
              className={`${styles.dot} ${index === active ? styles.dotActive : ""}`}
            />
          ))}
        </div>
      )}
    </section>
  );
}

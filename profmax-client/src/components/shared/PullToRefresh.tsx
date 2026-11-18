import { createPortal } from 'react-dom';
import styles from './PullToRefresh.module.css';
import { usePullToRefresh } from '../../hooks/usePullToRefresh';

// ============================================================
//  PullToRefresh — знак оновлення, що виїжджає згори
//
//  Хатинка в кільці — той самий знак, що на заставці завантаження
//  (index.html). Це навмисно: людина вже бачила його, коли відкривала
//  застосунок, і впізнає, що зараз станеться те саме.
//
//  Кільце заповнюється, доки тягнуть: поки дуга неповна — відпустиш і
//  нічого не буде; замкнулася — відпустиш і сторінка оновиться. Обіцянку
//  видно ДО того, як палець відпустив, а не після.
//
//  Через портал у body, а не в розмітці оболонки: у шапки є
//  backdrop-filter, а він робить із себе систему координат для всього
//  position: fixed усередині. Знак у такій системі прилипав би до шапки
//  замість екрана — на цьому вже спіткнувся пошук.
// ============================================================

/** Довжина кола при r = 20 у системі 48×48. */
const CIRCUMFERENCE = 2 * Math.PI * 20;

export default function PullToRefresh() {
  const { pull, progress, ready, refreshing } = usePullToRefresh();

  if (pull <= 0 && !refreshing) return null;

  return createPortal(
    <div
      className={`${styles.wrap} ${refreshing ? styles.busy : ''}`}
      style={{
        transform: `translate3d(-50%, ${pull}px, 0)`,
        // Знак не зʼявляється від першого пікселя руху: інакше він
        // блимав би при кожному звичайному гортанні вгору.
        opacity: refreshing ? 1 : Math.min(1, pull / 22),
      }}
      role="status"
      aria-label="Потягніть, щоб оновити"
    >
      <span className={`${styles.mark} ${ready ? styles.ready : ''}`}>
        <svg className={styles.ring} viewBox="0 0 48 48" aria-hidden="true">
          <circle className={styles.track} cx="24" cy="24" r="20" />
          <circle
            className={styles.arc}
            cx="24"
            cy="24"
            r="20"
            strokeDasharray={CIRCUMFERENCE}
            // Поки тягнуть — дуга росте за пальцем. Щойно рішення
            // прийнято, вона стає чвертю кола й крутиться: це вже не
            // поступ, а очікування.
            strokeDashoffset={refreshing ? CIRCUMFERENCE * 0.75 : CIRCUMFERENCE * (1 - progress)}
          />
        </svg>
      </span>
    </div>,
    document.body,
  );
}

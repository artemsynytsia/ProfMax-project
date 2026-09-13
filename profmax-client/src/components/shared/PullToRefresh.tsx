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

        {/* Ті самі шляхи, що в заставці: одна хатинка на застосунок. */}
        <svg className={styles.house} viewBox="20 37 58 48" fill="none" aria-hidden="true">
          <path
            d="M49 42L25 58V60H29V80H69V60H73V58L49 42Z"
            fill="currentColor"
            fillOpacity="0.2"
            stroke="currentColor"
            strokeOpacity="0.95"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M49 42L25 58H73L49 42Z"
            fill="currentColor"
            fillOpacity="0.34"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <g className={styles.gold}>
            <path
              d="M45.5 62H36.5C35.6716 62 35 62.6716 35 63.5V74.5C35 75.3284 35.6716 76 36.5 76H45.5C46.3284 76 47 75.3284 47 74.5V63.5C47 62.6716 46.3284 62 45.5 62Z"
              fill="currentColor"
              fillOpacity="0.22"
              stroke="currentColor"
              strokeWidth="1.4"
            />
            <path d="M41 62V76" stroke="currentColor" />
            <path d="M35 69H47" stroke="currentColor" />
            <path
              d="M61.5 64H54.5C53.6716 64 53 64.6716 53 65.5V78.5C53 79.3284 53.6716 80 54.5 80H61.5C62.3284 80 63 79.3284 63 78.5V65.5C63 64.6716 62.3284 64 61.5 64Z"
              fill="currentColor"
              fillOpacity="0.22"
              stroke="currentColor"
              strokeWidth="1.4"
            />
            <path
              d="M60.9998 73.2008C61.6625 73.2008 62.1998 72.6635 62.1998 72.0008C62.1998 71.338 61.6625 70.8008 60.9998 70.8008C60.3371 70.8008 59.7998 71.338 59.7998 72.0008C59.7998 72.6635 60.3371 73.2008 60.9998 73.2008Z"
              fill="currentColor"
            />
          </g>
        </svg>
      </span>
    </div>,
    document.body,
  );
}

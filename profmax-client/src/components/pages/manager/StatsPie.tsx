import styles from './StatsPie.module.css';

// ============================================================
//  StatsPie — кругова діаграма показника
//
//  Малюємо вбудованим SVG, без бібліотеки: у проєкті немає жодної для
//  графіків, і тягнути окрему залежність заради кількох секторів — погана
//  угода.
//
//  Заглушка й робочий стан — це один код, а не два. Поки значень немає,
//  сектори рівні й підписані «%» замість чисел; коли з'явиться API
//  статистики, той самий компонент візьме справжні частки.
// ============================================================

export interface PieSegment {
  label: string;
  /** null — значення ще невідоме (немає даних) */
  value: number | null;
}

interface Props {
  segments: PieSegment[];
  size?: number;
}

const RADIUS = 100;
const CENTER = { x: 0, y: 0 };

/**
 * Насиченість сектора за його порядком.
 *
 * Колір у діаграми один — латунний, як на макеті. Поки вона малювала
 * заглушку з рівними частками, цього вистачало. Зі справжніми числами
 * однакові сектори перестали читатися: підпис усередині показує лише
 * відсоток, і котрий із них «Гості», а котрий «Зареєстровані», було
 * видно, тільки навівши курсор.
 *
 * Тому не інші кольори, а різна насиченість того самого: палітра
 * лишається спокійною, а сектори стають різними. Легенда бере цю ж
 * функцію, тож її позначки збігаються з секторами за побудовою.
 */
export function sliceOpacity(index: number): number {
  return Math.max(0.32, 1 - index * 0.24);
}

/** Точка на колі за кутом у градусах; 0° — верх, далі за годинниковою. */
function pointAt(angleDeg: number, radius = RADIUS) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: CENTER.x + radius * Math.cos(rad), y: CENTER.y + radius * Math.sin(rad) };
}

function sectorPath(startDeg: number, endDeg: number): string {
  const start = pointAt(startDeg);
  const end = pointAt(endDeg);
  // Прапорець великої дуги: для сектора, більшого за півколо, SVG інакше
  // намалює меншу з двох можливих дуг між тими самими точками.
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${CENTER.x} ${CENTER.y} L ${start.x} ${start.y} A ${RADIUS} ${RADIUS} 0 ${largeArc} 1 ${end.x} ${end.y} Z`;
}

export default function StatsPie({ segments, size = 240 }: Props) {
  const total = segments.reduce((sum, s) => sum + (s.value ?? 0), 0);
  // Даних немає, поки жоден сектор не має значення або всі вони нульові:
  // ділити на нуль не можна, та й порожня діаграма нічого не сказала б.
  const isEmpty = total <= 0;

  const shares = isEmpty
    ? segments.map(() => 1 / segments.length)
    : segments.map((s) => (s.value ?? 0) / total);

  let cursor = 0;
  const sectors = shares.map((share, index) => {
    const start = cursor;
    const end = cursor + share * 360;
    cursor = end;
    return {
      key: segments[index].label,
      d: sectorPath(start, end),
      // Підпис ставимо на середині сектора, ближче до краю, ніж до центру
      labelAt: pointAt((start + end) / 2, RADIUS * 0.62),
      text: isEmpty ? '%' : `${Math.round(share * 100)}%`,
      title: segments[index].label,
    };
  });

  return (
    <svg
      className={styles.pie}
      width={size}
      height={size}
      viewBox="-110 -110 220 220"
      role="img"
      aria-label={segments.map((s) => s.label).join(', ')}
    >
      {sectors.map((sector, index) => (
        <g key={sector.key}>
          <title>{sector.title}</title>
          {/* Поки даних немає, сектори однакові навмисно: різна
              насиченість там означала б різні частки, яких не існує. */}
          <path
            className={styles.sector}
            d={sector.d}
            fillOpacity={isEmpty ? 1 : sliceOpacity(index)}
          />
          <text className={styles.value} x={sector.labelAt.x} y={sector.labelAt.y}>
            {sector.text}
          </text>
        </g>
      ))}
    </svg>
  );
}

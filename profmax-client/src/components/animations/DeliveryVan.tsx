import { useEffect, useRef } from "react";

interface Props {
  width?: number;
  height?: number;
  className?: string;
}

// ============================================================
//  DeliveryVan — майстер веде фургон із дверима
//
//  Малюнок зроблено з фотографії білого панельного фургона у профілі:
//  високий дах, довга база, чорне облицювання вздовж низу борту, чорні
//  арки, легкосплавні диски на п'ять спиць із болтами, велика фара з
//  заходом на крило. Кабіна праворуч — машина їде ВПРАВО.
//
//  Усе намальоване тримається В МЕЖАХ viewBox: жодного overflow. Раніше
//  дорога й вітер виходили за рамку й лізли на сусідню колонку сторінки.
//
//  Дорога — не смуга через увесь екран, а короткий клаптик під самими
//  колесами: решта сторінки не має вдавати шосе.
//
//  Рух робить requestAnimationFrame, як у решти персонажів застосунку.
//  Кому рух заважає (prefers-reduced-motion), той бачить малюнок
//  нерухомим.
// ============================================================

/** Смуги вітру позаду машини: висота, довжина, товщина. */
const WIND_BARS: [number, number, number][] = [
  [96, 40, 6],
  [132, 56, 8],
  [172, 34, 5],
  [200, 46, 7],
];

/** Кут кожної спиці диска. */
const SPOKES = [0, 72, 144, 216, 288];

export default function DeliveryVan({ width = 560, height = 300, className }: Props) {
  const vanRef = useRef<SVGGElement>(null);
  const driverRef = useRef<SVGGElement>(null);
  const steeringRef = useRef<SVGGElement>(null);
  const frontWheelRef = useRef<SVGGElement>(null);
  const rearWheelRef = useRef<SVGGElement>(null);
  const roadRef = useRef<SVGGElement>(null);
  const windGroupRef = useRef<SVGGElement>(null);
  const smokeGroupRef = useRef<SVGGElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const winds = windGroupRef.current ? (Array.from(windGroupRef.current.children) as SVGElement[]) : [];
    const smoke = smokeGroupRef.current ? (Array.from(smokeGroupRef.current.children) as SVGElement[]) : [];

    let raf = 0;
    let t = 0;

    const tick = () => {
      t += 0.016;

      // Підвіска: коротке похитування. Фургон важкий, тож ледь помітне.
      if (vanRef.current) {
        const y = Math.sin(t * 3.1) * 0.9 + Math.sin(t * 7.3) * 0.3;
        vanRef.current.style.transform = `translateY(${y}px) rotate(${Math.sin(t * 3.1 + 0.5) * 0.14}deg)`;
        vanRef.current.style.transformOrigin = "340px 230px";
      }

      // Колеса: повільно, щоб спиці читалися.
      const spin = (t * 92) % 360;
      if (frontWheelRef.current) {
        frontWheelRef.current.style.transform = `rotate(${spin}deg)`;
        frontWheelRef.current.style.transformOrigin = "516px 228px";
      }
      if (rearWheelRef.current) {
        rearWheelRef.current.style.transform = `rotate(${spin}deg)`;
        rearWheelRef.current.style.transformOrigin = "168px 228px";
      }

      if (driverRef.current) {
        driverRef.current.style.transform = `translateY(${Math.sin(t * 3.1 + 0.4) * 0.8}px) rotate(${
          Math.sin(t * 1.3) * 1
        }deg)`;
        driverRef.current.style.transformOrigin = "466px 112px";
      }

      if (steeringRef.current) {
        steeringRef.current.style.transform = `rotate(${Math.sin(t * 1.5) * 9}deg)`;
        steeringRef.current.style.transformOrigin = "524px 118px";
      }

      // Клаптик дороги під колесами: риски тікають назад.
      if (roadRef.current) {
        roadRef.current.style.transform = `translateX(${-((t * 120) % 60)}px)`;
      }

      // Вітер: розмиті смуги позаду кузова.
      winds.forEach((node, i) => {
        const phase = (t * 0.8 + i * 0.29) % 1;
        node.style.transform = `translateX(${-phase * 52}px) scaleX(${0.8 + phase * 0.8})`;
        node.style.opacity = String(Math.sin(phase * Math.PI) * 0.45);
      });

      // Вихлоп: рівний димок, і раз на кілька секунд густіший клубок —
      // так їздить дизель під навантаженням.
      const chug = 0.5 + Math.pow(Math.max(0, Math.sin(t * 0.55)), 6) * 1;
      smoke.forEach((node, i) => {
        const phase = (t * 0.7 + i * 0.25) % 1;
        node.style.transform = `translate(${-phase * 46}px, ${-phase * 24}px) scale(${0.4 + phase * 1.6})`;
        node.style.opacity = String((1 - phase) * 0.3 * chug);
      });

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <svg
      className={className}
      width={width}
      height={height}
      viewBox="0 0 700 300"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Майстер ProfMax веде фургон із дверима"
    >
      <defs>
        <linearGradient id="dvBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.5" stopColor="#f4f5f6" />
          <stop offset="1" stopColor="#dfe1e4" />
        </linearGradient>
        <linearGradient id="dvGlass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5a6a73" />
          <stop offset="1" stopColor="#8a9aa3" />
        </linearGradient>
        <linearGradient id="dvRim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#eef0f2" />
          <stop offset="1" stopColor="#b2b8bf" />
        </linearGradient>
        <filter id="dvSoft" x="-70%" y="-70%" width="240%" height="240%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
        <filter id="dvSmokeBlur" x="-90%" y="-90%" width="280%" height="280%">
          <feGaussianBlur stdDeviation="5.5" />
        </filter>
        {/* Дорога живе тільки під машиною — решта малюнка чиста. */}
        <clipPath id="dvRoadClip">
          <rect x="96" y="256" width="500" height="12" rx="6" />
        </clipPath>
      </defs>

      {/* ═══════ КЛАПТИК ДОРОГИ ═══════ */}
      <rect x="96" y="256" width="500" height="12" rx="6" fill="#e6e1d8" />
      <g clipPath="url(#dvRoadClip)">
        <g ref={roadRef}>
          {[100, 160, 220, 280, 340, 400, 460, 520, 580, 640].map((x) => (
            <rect key={x} x={x} y="260" width="26" height="4" rx="2" fill="#c9c2b4" />
          ))}
        </g>
      </g>

      {/* ═══════ ВІТЕР ═══════ Розмитий, щоб читався як потік. */}
      <g ref={windGroupRef} filter="url(#dvSoft)">
        {WIND_BARS.map(([y, w, h]) => (
          <rect key={y} x={30} y={y} width={w} height={h} rx={h / 2} fill="#aebcc4" opacity="0.5" />
        ))}
      </g>

      {/* ═══════ ВИХЛОП ═══════ */}
      <g ref={smokeGroupRef} filter="url(#dvSmokeBlur)">
        {[0, 1, 2, 3].map((i) => (
          <circle key={i} cx={58} cy={222} r={8} fill="#b9b4ab" />
        ))}
      </g>

      {/* Тінь під машиною */}
      <ellipse cx="346" cy="258" rx="250" ry="7" fill="rgba(40, 40, 44, 0.16)" />

      <g ref={vanRef}>
        {/* ═══════ ДВЕРІ НА ДАХУ ═══════ */}
        <g>
          <rect x="150" y="46" width="286" height="6" rx="3" fill="#3b3f45" />
          <rect x="158" y="26" width="270" height="11" rx="2" fill="#cdb07a" />
          <rect x="164" y="29" width="258" height="2" rx="1" fill="#b08f52" opacity="0.55" />
          <rect x="154" y="35" width="278" height="11" rx="2" fill="#d8bd88" />
          <rect x="160" y="38" width="266" height="2" rx="1" fill="#b08f52" opacity="0.5" />
          <rect x="192" y="22" width="5" height="28" rx="2" fill="#2f333a" />
          <rect x="388" y="22" width="5" height="28" rx="2" fill="#2f333a" />
        </g>

        {/* ═══════ КУЗОВ ═══════ */}
        <path
          d="M64 214 L64 72 Q64 54 84 54 L470 54 Q490 54 500 66 L546 130 L594 138
             Q618 142 626 160 L630 184 Q630 214 608 214 Z"
          fill="url(#dvBody)"
          stroke="#cdd1d5"
          strokeWidth="1.3"
        />

        {/* Ледь помітне ребро вздовж борту — воно є й на знімку */}
        <rect x="80" y="140" width="392" height="3" rx="1.5" fill="#e7e9eb" />
        {/* Чорне облицювання по низу борту */}
        <rect x="70" y="196" width="548" height="18" rx="5" fill="#26282c" />

        {/* Шви: задні стулки, зсувні двері, двері кабіни */}
        <rect x="104" y="66" width="2" height="130" rx="1" fill="#d5d8dc" />
        <rect x="250" y="66" width="2" height="130" rx="1" fill="#d5d8dc" />
        <rect x="392" y="66" width="2" height="130" rx="1" fill="#d5d8dc" />
        {/* Ручки дверей */}
        <rect x="258" y="172" width="24" height="6" rx="3" fill="#b4b9bf" />
        <rect x="400" y="172" width="24" height="6" rx="3" fill="#b4b9bf" />
        {/* Лючок пального */}
        <circle cx="182" cy="180" r="8" fill="#eceef0" stroke="#cdd1d5" strokeWidth="1.1" />
        {/* Задній ліхтар — високий і вузький, як на фото */}
        <rect x="66" y="120" width="8" height="46" rx="3" fill="#8e2f2a" />

        {/* Напис на борту — дрібний підпис, а не вивіска */}
        <text
          x="292"
          y="166"
          textAnchor="middle"
          fontFamily="'Playfair Display', Georgia, serif"
          fontSize="18"
          fontWeight="600"
          fill="#3b4a3f"
          opacity="0.9"
        >
          ProfMax
        </text>
        <text
          x="292"
          y="180"
          textAnchor="middle"
          fontFamily="'DM Sans', sans-serif"
          fontSize="8.5"
          letterSpacing="1.5"
          fill="#6b6760"
        >
          ВІКНА · ДВЕРІ · РОЛЕТИ
        </text>

        {/* ═══════ КАБІНА ═══════ */}
        {/* Скло дверей */}
        <path d="M412 70 H486 L500 126 H412 Z" fill="url(#dvGlass)" />
        {/* Лобове */}
        <path d="M492 66 H498 L542 128 H514 Z" fill="url(#dvGlass)" opacity="0.92" />
        {/* Стійка між дверима й лобовим */}
        <path d="M486 70 L500 126 H492 L478 70 Z" fill="#eceef0" />

        {/* Майстер за кермом */}
        <g ref={driverRef}>
          {/* Плече й груди в робочій куртці */}
          <path d="M424 126 C428 108 440 100 454 100 C470 100 482 110 486 126 Z" fill="#6a8c40" />
          {/* Світловідбивна смуга */}
          <path d="M430 119 C436 111 444 107 454 107 C464 107 472 111 478 119" stroke="#e8e2c8" strokeWidth="2.6" fill="none" />
          {/* Шия */}
          <rect x="456" y="88" width="11" height="13" rx="5" fill="#e0b184" />
          {/* Голова в профіль */}
          <path
            d="M450 80 C450 69 457 62 467 62 C477 62 484 69 484 79 C484 87 480 93 473 95 L458 95 C453 93 450 87 450 80 Z"
            fill="#f0c89a"
          />
          {/* Вухо, око, брова, ніс, усмішка, борідка */}
          <circle cx="458" cy="81" r="2.7" fill="#e0b184" />
          <circle cx="475" cy="77" r="1.7" fill="#3a2f26" />
          <path d="M472 72 C474 71 477 71 479 72" stroke="#3a2f26" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M483 79 L486 83 L482 84" stroke="#d9a877" strokeWidth="1.3" fill="none" strokeLinecap="round" />
          <path d="M475 88 C478 89 480 88 482 86" stroke="#3a2f26" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M466 92 C471 94 476 92 479 88" stroke="#6b513a" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          {/* Кепка з козирком уперед */}
          <path d="M449 72 C450 63 457 57 467 57 C478 57 485 64 485 72 Z" fill="#5a7832" />
          <rect x="481" y="69" width="15" height="4.5" rx="2.2" fill="#4a6828" />
          {/* Рука на кермі */}
          <path d="M480 112 C492 110 502 112 510 118" stroke="#6a8c40" strokeWidth="8" strokeLinecap="round" />
          <circle cx="514" cy="120" r="5.5" fill="#f0c89a" />
        </g>

        {/* Кермо за лобовим */}
        <g ref={steeringRef}>
          <circle cx="524" cy="118" r="11" stroke="#2f333a" strokeWidth="2.8" fill="none" opacity="0.85" />
          <rect x="522" y="108" width="4" height="10" rx="2" fill="#2f333a" opacity="0.85" />
        </g>

        {/* Дзеркало на чорному кронштейні */}
        <path d="M498 78 L512 74" stroke="#2f333a" strokeWidth="2.6" strokeLinecap="round" />
        <rect x="510" y="66" width="9" height="15" rx="3" fill="#2f333a" />

        {/* Ніс: фара, решітка, бампер */}
        <path d="M556 132 L596 139 Q618 143 625 160 L556 160 Z" fill="#f4f5f6" />
        <path d="M566 138 H596 Q610 141 614 154 H566 Z" fill="#e2e6e9" stroke="#c6cbd0" strokeWidth="1.1" />
        <rect x="556" y="164" width="72" height="10" rx="4" fill="#2f333a" />
        <rect x="556" y="180" width="74" height="34" rx="7" fill="#33373d" />
        <rect x="566" y="190" width="44" height="9" rx="4" fill="#26282c" />

        {/* ═══════ КОЛЕСА ═══════ */}
        {/* Чорні арки */}
        <path d="M122 230 A46 46 0 0 1 214 230" fill="none" stroke="#26282c" strokeWidth="10" strokeLinecap="round" />
        <path d="M470 230 A46 46 0 0 1 562 230" fill="none" stroke="#26282c" strokeWidth="10" strokeLinecap="round" />

        {[
          { cx: 168, ref: rearWheelRef },
          { cx: 516, ref: frontWheelRef },
        ].map(({ cx, ref }) => (
          <g key={cx}>
            <circle cx={cx} cy={228} r={34} fill="#1f2125" />
            <circle cx={cx} cy={228} r={31} fill="none" stroke="#33363b" strokeWidth="2.5" />
            <circle cx={cx} cy={228} r={21} fill="url(#dvRim)" />
            <g ref={ref}>
              {SPOKES.map((a) => (
                <g key={a} transform={`rotate(${a} ${cx} 228)`}>
                  <rect x={cx - 3.2} y={210} width="6.4" height="18" rx="3.2" fill="#9aa1a8" />
                  <circle cx={cx} cy={214} r="1.8" fill="#7f868d" />
                </g>
              ))}
              <circle cx={cx} cy={228} r={6} fill="#8d949b" />
              <circle cx={cx} cy={228} r={2.6} fill="#6f767d" />
            </g>
          </g>
        ))}
      </g>
    </svg>
  );
}

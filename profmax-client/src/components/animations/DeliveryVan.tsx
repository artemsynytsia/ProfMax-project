import { useEffect, useRef } from "react";
// Лого зі світлої теми: на білому борті воно й читається, і збігається
// з підписом у шапці застосунку.
import LogoLight from "../../assets/icons/logo-light.svg?react";

interface Props {
  width?: number;
  height?: number;
  className?: string;
}

// ============================================================
//  DeliveryVan — майстер веде фургон
//
//  Малюнок зроблено з фотографії білого панельного фургона у профілі:
//  високий кузов (саме кузов, а не легковик), довга база, чорне
//  облицювання по низу борту, чорні арки, легкосплавні диски на п'ять
//  спиць із болтами, велика фара з поворотником. Кабіна праворуч —
//  машина їде ВПРАВО.
//
//  Три речі, на яких малюнок ламався раніше:
//    • усе тримається В МЕЖАХ viewBox — інакше дорога й вітер лізли на
//      сусідню колонку сторінки;
//    • майстер і кермо ОБРІЗАНІ по склу (clipPath): їх видно у вікні,
//      але за межі кабіни вони не виходять;
//    • на борту немає зайвих швів — лише контур зсувних дверей і ручки,
//      решта ліній читалася як сітка.
//
//  Рух робить requestAnimationFrame, як у решти персонажів застосунку.
//  Кому рух заважає (prefers-reduced-motion), той бачить малюнок
//  нерухомим.
// ============================================================

/** Смуги вітру позаду машини: висота, довжина, товщина. */
const WIND_BARS: [number, number, number][] = [
  [92, 40, 6],
  [130, 56, 8],
  [172, 34, 5],
  [206, 46, 7],
];

/** Кут кожної спиці диска. */
const SPOKES = [0, 72, 144, 216, 288];

export default function DeliveryVan({ width = 560, height = 320, className }: Props) {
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

      if (vanRef.current) {
        const y = Math.sin(t * 3.1) * 0.9 + Math.sin(t * 7.3) * 0.3;
        vanRef.current.style.transform = `translateY(${y}px) rotate(${Math.sin(t * 3.1 + 0.5) * 0.12}deg)`;
        vanRef.current.style.transformOrigin = "340px 250px";
      }

      const spin = (t * 92) % 360;
      if (frontWheelRef.current) {
        frontWheelRef.current.style.transform = `rotate(${spin}deg)`;
        frontWheelRef.current.style.transformOrigin = "512px 250px";
      }
      if (rearWheelRef.current) {
        rearWheelRef.current.style.transform = `rotate(${spin}deg)`;
        rearWheelRef.current.style.transformOrigin = "170px 250px";
      }

      if (driverRef.current) {
        driverRef.current.style.transform = `translateY(${Math.sin(t * 3.1 + 0.4) * 0.7}px) rotate(${
          Math.sin(t * 1.3) * 0.9
        }deg)`;
        driverRef.current.style.transformOrigin = "452px 104px";
      }

      if (steeringRef.current) {
        steeringRef.current.style.transform = `rotate(${Math.sin(t * 1.5) * 9}deg)`;
        steeringRef.current.style.transformOrigin = "516px 110px";
      }

      // Шосе під колесами: білі смуги тікають назад.
      if (roadRef.current) {
        roadRef.current.style.transform = `translateX(${-((t * 120) % 72)}px)`;
      }

      winds.forEach((node, i) => {
        const phase = (t * 0.8 + i * 0.29) % 1;
        node.style.transform = `translateX(${-phase * 50}px) scaleX(${0.8 + phase * 0.8})`;
        node.style.opacity = String(Math.sin(phase * Math.PI) * 0.45);
      });

      // Вихлоп: рівний димок, і раз на кілька секунд густіший клубок.
      const chug = 0.5 + Math.pow(Math.max(0, Math.sin(t * 0.55)), 6) * 1;
      smoke.forEach((node, i) => {
        const phase = (t * 0.7 + i * 0.25) % 1;
        node.style.transform = `translate(${-phase * 44}px, ${-phase * 22}px) scale(${0.4 + phase * 1.6})`;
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
      viewBox="0 0 700 320"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Майстер ProfMax веде фургон"
    >
      <defs>
        <linearGradient id="dvBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.45" stopColor="#f2f3f5" />
          <stop offset="1" stopColor="#dcdfe3" />
        </linearGradient>
        <linearGradient id="dvGlass" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0" stopColor="#46545d" />
          <stop offset="0.55" stopColor="#6e808a" />
          <stop offset="1" stopColor="#93a4ad" />
        </linearGradient>
        <linearGradient id="dvRim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f0f2f4" />
          <stop offset="1" stopColor="#adb4bb" />
        </linearGradient>
        {/* Фара: холодне скло з теплим відблиском усередині. */}
        <linearGradient id="dvLamp" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.5" stopColor="#dfe9f0" />
          <stop offset="1" stopColor="#a9b9c4" />
        </linearGradient>
        <radialGradient id="dvLampGlow" cx="0.35" cy="0.4" r="0.7">
          <stop offset="0" stopColor="#fff7de" />
          <stop offset="1" stopColor="#fff7de" stopOpacity="0" />
        </radialGradient>
        <filter id="dvSoft" x="-70%" y="-70%" width="240%" height="240%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
        <filter id="dvSmokeBlur" x="-90%" y="-90%" width="280%" height="280%">
          <feGaussianBlur stdDeviation="5.5" />
        </filter>

        {/* Шосе живе тільки під машиною. */}
        <clipPath id="dvRoadClip">
          <rect x="88" y="272" width="516" height="20" rx="4" />
        </clipPath>
        {/* Скло кабіни: усе, що всередині — майстер і кермо — обрізане
            саме по ньому, тож за межі вікон не виходить. */}
        <clipPath id="dvDoorGlassClip">
          <path d="M414 58 H482 Q488 58 490 63 L498 116 Q499 122 493 122 H414 Q408 122 408 116 V64 Q408 58 414 58 Z" />
        </clipPath>
        <clipPath id="dvWindshieldClip">
          <path d="M496 50 H500 Q505 50 508 55 L545 118 Q549 126 540 126 H516 Q511 126 508 121 L491 60 Q489 50 496 50 Z" />
        </clipPath>
      </defs>

      {/* ═══════ ШОСЕ ═══════ Чорний асфальт із білими смугами. */}
      <rect x="88" y="272" width="516" height="20" rx="4" fill="#26282c" />
      <g clipPath="url(#dvRoadClip)">
        <g ref={roadRef}>
          {[92, 164, 236, 308, 380, 452, 524, 596, 668].map((x) => (
            <rect key={x} x={x} y="280" width="34" height="4" rx="2" fill="#f2f2ef" />
          ))}
        </g>
      </g>

      {/* ═══════ ВІТЕР ═══════ */}
      <g ref={windGroupRef} filter="url(#dvSoft)">
        {WIND_BARS.map(([y, w, h]) => (
          <rect key={y} x={40} y={y} width={w} height={h} rx={h / 2} fill="#aebcc4" opacity="0.5" />
        ))}
      </g>

      {/* ═══════ ВИХЛОП ═══════ */}
      <g ref={smokeGroupRef} filter="url(#dvSmokeBlur)">
        {[0, 1, 2, 3].map((i) => (
          <circle key={i} cx={56} cy={238} r={8} fill="#b9b4ab" />
        ))}
      </g>

      {/* Тінь під машиною */}
      <ellipse cx="344" cy="274" rx="248" ry="7" fill="rgba(20, 20, 24, 0.3)" />

      <g ref={vanRef}>
        {/* ═══════ АНТЕНА ═══════ Коротка, з нахилом назад — як на даху
            будь-якої машини. */}
        <path d="M470 38 C466 26 462 18 458 12" stroke="#2f333a" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="471" cy="39" rx="7" ry="3.5" fill="#2f333a" />

        {/* ═══════ КУЗОВ ═══════
            Високий фургонний профіль: майже вертикальна задня стінка,
            довгий рівний дах, різко нахилене лобове, короткий капот. */}
        <path
          d="M62 232 L62 60 Q62 38 86 36 L452 32 Q478 32 488 46 L536 126 L586 138
             Q612 144 620 166 L624 196 Q624 232 600 232 Z"
          fill="url(#dvBody)"
          stroke="#ccd0d5"
          strokeWidth="1.3"
        />

        {/* Чорне облицювання по низу борту */}
        <rect x="68" y="210" width="546" height="22" rx="5" fill="#26282c" />

        {/* Зсувні двері: лише контур і ручка — решту швів прибрано, вони
            читалися як сітка. */}
        <rect
          x="252"
          y="58"
          width="148"
          height="152"
          rx="6"
          fill="none"
          stroke="#d7dade"
          strokeWidth="2"
        />
        <rect x="376" y="168" width="22" height="7" rx="3.5" fill="#aeb4bb" />
        {/* Двері кабіни: контур і ручка — щоб вони читалися дверима, а не
            стиком панелей. */}
        <path
          d="M404 210 V64 Q404 58 410 58 H486 L500 124 V210"
          fill="none"
          stroke="#d7dade"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <rect x="412" y="168" width="22" height="7" rx="3.5" fill="#aeb4bb" />

        {/* Задній ліхтар — високий і вузький, як у фургона */}
        <rect x="64" y="112" width="9" height="52" rx="3" fill="#8e2f2a" />
        <rect x="64" y="112" width="9" height="14" rx="3" fill="#d8b46a" />

        {/* Лого на борту — дрібно, як фірмовий підпис, а не вивіска. */}
        <LogoLight x="112" y="130" width="150" height="48" />

        {/* ═══════ СКЛО КАБІНИ ═══════ */}
        <path
          d="M414 58 H482 Q488 58 490 63 L498 116 Q499 122 493 122 H414 Q408 122 408 116 V64 Q408 58 414 58 Z"
          fill="url(#dvGlass)"
        />
        <path
          d="M496 50 H500 Q505 50 508 55 L545 118 Q549 126 540 126 H516 Q511 126 508 121 L491 60 Q489 50 496 50 Z"
          fill="url(#dvGlass)"
          opacity="0.95"
        />

        {/* Майстер — усередині скла дверей */}
        <g clipPath="url(#dvDoorGlassClip)">
          {/* Зсув і масштаб зовні, бо сам ref анімується стилем: фігура
              має сидіти у вікні, а не впиратися в його верх. */}
          <g transform="translate(30 22) scale(0.88)">
          <g ref={driverRef}>
            {/* Плече й груди в робочій куртці */}
            <path d="M412 122 C416 104 428 96 442 96 C458 96 470 106 474 122 Z" fill="#6a8c40" />
            <path d="M418 115 C424 107 432 103 442 103 C452 103 460 107 466 115" stroke="#e8e2c8" strokeWidth="2.6" fill="none" />
            {/* Шия */}
            <rect x="444" y="84" width="11" height="13" rx="5" fill="#e0b184" />
            {/* Голова в профіль: чоло, перенісся, ніс, губи, підборіддя.
                Одним контуром, а не колом із дрібницями зверху — саме
                тому ніс раніше читався плямою. */}
            <path
              d="M440 72
                 C440 62 447 56 456 56
                 C465 56 471 62 472 70
                 L474 76
                 C477 78 478 80 475 81
                 L472 82
                 C472 86 471 89 468 90
                 C468 93 466 95 462 95
                 L448 95
                 C442 94 440 89 440 84 Z"
              fill="#f0c89a"
            />
            {/* Вухо */}
            <path d="M446 78 C443 78 442 81 444 83 C446 85 448 84 448 82" fill="#e5b98c" />
            {/* Брова й око */}
            <path d="M462 69 C465 67 469 68 470 70" stroke="#5a4632" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M464 74 C466 73 468 73 470 74" stroke="#3a2f26" strokeWidth="1.4" strokeLinecap="round" />
            <circle cx="467" cy="75" r="1.5" fill="#3a2f26" />
            {/* Губи й тінь під нижньою */}
            <path d="M466 86 C469 87 471 86 472 84" stroke="#b96f5c" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M466 89 C468 90 470 89 471 88" stroke="#d9a877" strokeWidth="1.2" strokeLinecap="round" />
            {/* Щетина вздовж щелепи */}
            <path d="M450 93 C456 96 463 94 467 89" stroke="#6b513a" strokeWidth="1.6" fill="none" strokeLinecap="round" opacity="0.75" />
            {/* Кепка з козирком уперед */}
            <path d="M437 68 C438 59 445 53 455 53 C466 53 473 60 473 68 Z" fill="#5a7832" />
            <rect x="469" y="65" width="15" height="4.5" rx="2.2" fill="#4a6828" />
            {/* Рука до керма */}
            <path d="M468 108 C480 106 490 108 498 114" stroke="#6a8c40" strokeWidth="8" strokeLinecap="round" />
            <circle cx="500" cy="115" r="5.5" fill="#f0c89a" />
          </g>
          </g>
        </g>

        {/* Кермо — усередині лобового */}
        <g clipPath="url(#dvWindshieldClip)">
          <g ref={steeringRef}>
            {/* Ледь помітне: кермо в машині видно тьмяно, і воно не має
                сперечатися з майстром за увагу. */}
            <circle cx="518" cy="112" r="9" stroke="#20262b" strokeWidth="2.2" fill="none" opacity="0.32" />
            <rect x="516" y="104" width="3.4" height="9" rx="1.7" fill="#20262b" opacity="0.32" />
          </g>
        </g>

        {/* Відблиск на склі — поверх усього, що у вікнах */}
        <path d="M414 60 L436 60 L470 118 H448 Z" fill="#ffffff" opacity="0.12" />

        {/* Дзеркало на кронштейні — при самих дверях, як на машині, а не
            окремою деталлю в повітрі. */}
        <path d="M486 78 L496 74" stroke="#2f333a" strokeWidth="2.4" strokeLinecap="round" />
        <rect x="492" y="66" width="9" height="15" rx="3" fill="#2f333a" />

        {/* ═══════ НІС ═══════ */}
        {/* Капот */}
        <path d="M546 130 L586 138 Q612 144 620 166 L546 166 Z" fill="#f4f5f6" />
        {/* Фара: корпус, скло, відбивачі й поворотник */}
        <path
          d="M566 140 H592 Q608 144 614 162 H566 Z"
          fill="url(#dvLamp)"
          stroke="#b9c2c9"
          strokeWidth="1.2"
        />
        <ellipse cx="588" cy="152" rx="11" ry="7" fill="#ffffff" opacity="0.85" />
        <ellipse cx="588" cy="152" rx="6.5" ry="4" fill="#cfd9e0" />
        <ellipse cx="588" cy="152" rx="13" ry="9" fill="url(#dvLampGlow)" />
        <ellipse cx="571" cy="150" rx="5" ry="6" fill="#e9eef2" />
        <rect x="566" y="158" width="44" height="5" rx="2.5" fill="#e0a844" opacity="0.85" />
        {/* Решітка й бампер */}
        <rect x="548" y="170" width="74" height="10" rx="4" fill="#2f333a" />
        <rect x="548" y="186" width="76" height="46" rx="8" fill="#33373d" />
        <rect x="560" y="198" width="46" height="10" rx="4" fill="#26282c" />
        {/* Протитуманна фара */}
        <circle cx="596" cy="214" r="6" fill="#dfe6ea" opacity="0.9" />

        {/* ═══════ КОЛЕСА ═══════ */}
        <path d="M126 252 A44 44 0 0 1 214 252" fill="none" stroke="#26282c" strokeWidth="10" strokeLinecap="round" />
        <path d="M468 252 A44 44 0 0 1 556 252" fill="none" stroke="#26282c" strokeWidth="10" strokeLinecap="round" />

        {[
          { cx: 170, ref: rearWheelRef },
          { cx: 512, ref: frontWheelRef },
        ].map(({ cx, ref }) => (
          <g key={cx}>
            <circle cx={cx} cy={250} r={32} fill="#1f2125" />
            <circle cx={cx} cy={250} r={29} fill="none" stroke="#33363b" strokeWidth="2.5" />
            <circle cx={cx} cy={250} r={19} fill="url(#dvRim)" />
            <g ref={ref}>
              {SPOKES.map((a) => (
                <g key={a} transform={`rotate(${a} ${cx} 250)`}>
                  <rect x={cx - 3} y={234} width="6" height="16" rx="3" fill="#9aa1a8" />
                  <circle cx={cx} cy={238} r="1.7" fill="#7f868d" />
                </g>
              ))}
              <circle cx={cx} cy={250} r={5.5} fill="#8d949b" />
              <circle cx={cx} cy={250} r={2.4} fill="#6f767d" />
            </g>
          </g>
        ))}
      </g>
    </svg>
  );
}

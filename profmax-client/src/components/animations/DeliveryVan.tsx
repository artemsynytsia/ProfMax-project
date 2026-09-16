import { useEffect, useRef } from "react";

interface Props {
  width?: number;
  height?: number;
  className?: string;
}

// ============================================================
//  DeliveryVan — майстер везе двері
//
//  Той самий чоловічок, що в Handymancharacter (та сама куртка, той
//  самий тон шкіри), але вже за кермом: фургон їде ВПРАВО, колеса
//  крутяться, кузов підстрибує на вибоїнах, а майстер підрулює й
//  похитується разом із машиною. Позаду летять смуги вітру, з-під коліс
//  збивається пил, а на даху — двері, які він і везе.
//
//  Рух робить requestAnimationFrame, як у решти персонажів застосунку:
//  крок рахується від часу кадру, тож на слабкому пристрої анімація не
//  пришвидшується й не сповільнюється. Кому рух заважає
//  (prefers-reduced-motion), той бачить малюнок нерухомим — він і сам по
//  собі цілісний.
//
//  Смуги вітру й пил беремо ОДНИМ рефом на групу, а не рефом на кожен
//  елемент: масив рефів довелося б читати під час рендера, а це рівно
//  те, від чого застерігає правило react-hooks/refs.
// ============================================================

/** Смуги вітру: y та довжина. */
const WIND_BARS: [number, number][] = [
  [120, 70],
  [152, 92],
  [186, 58],
  [208, 78],
];

export default function DeliveryVan({ width = 460, height = 300, className }: Props) {
  const vanRef = useRef<SVGGElement>(null);
  const cabinRef = useRef<SVGGElement>(null);
  const driverRef = useRef<SVGGElement>(null);
  const steeringRef = useRef<SVGGElement>(null);
  const frontWheelRef = useRef<SVGGElement>(null);
  const rearWheelRef = useRef<SVGGElement>(null);
  const roadRef = useRef<SVGGElement>(null);
  const windGroupRef = useRef<SVGGElement>(null);
  const dustGroupRef = useRef<SVGGElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const winds = windGroupRef.current ? (Array.from(windGroupRef.current.children) as SVGElement[]) : [];
    const dust = dustGroupRef.current ? (Array.from(dustGroupRef.current.children) as SVGElement[]) : [];

    let raf = 0;
    let t = 0;

    const tick = () => {
      t += 0.018;

      // Кузов на підвісці: коротке підстрибування плюс ледь помітний
      // нахил — машина йде по нерівному, а не пливе.
      if (vanRef.current) {
        const y = Math.sin(t * 4.2) * 1.6 + Math.sin(t * 9.1) * 0.6;
        const tilt = Math.sin(t * 4.2 + 0.6) * 0.35;
        vanRef.current.style.transform = `translateY(${y}px) rotate(${tilt}deg)`;
        vanRef.current.style.transformOrigin = "240px 200px";
      }

      // Кабіна тремтить трохи сильніше за кузов: там двигун.
      if (cabinRef.current) {
        cabinRef.current.style.transform = `translateY(${Math.sin(t * 13) * 0.5}px)`;
      }

      // Колеса: рівне обертання. Швидкість підібрана так, щоб спиці не
      // зливалися в кашу й не «їхали назад».
      const spin = (t * 210) % 360;
      if (frontWheelRef.current) {
        frontWheelRef.current.style.transform = `rotate(${spin}deg)`;
        frontWheelRef.current.style.transformOrigin = "344px 214px";
      }
      if (rearWheelRef.current) {
        rearWheelRef.current.style.transform = `rotate(${spin}deg)`;
        rearWheelRef.current.style.transformOrigin = "150px 214px";
      }

      // Майстер: похитується на вибоїнах і ледь повертає голову.
      if (driverRef.current) {
        const y = Math.sin(t * 4.2 + 0.4) * 1.5 + Math.sin(t * 11) * 0.5;
        const r = Math.sin(t * 1.6) * 1.6;
        driverRef.current.style.transform = `translateY(${y}px) rotate(${r}deg)`;
        driverRef.current.style.transformOrigin = "348px 130px";
      }

      // Кермо: підрулює туди-сюди, як на дорозі.
      if (steeringRef.current) {
        steeringRef.current.style.transform = `rotate(${Math.sin(t * 1.9) * 13}deg)`;
        steeringRef.current.style.transformOrigin = "352px 172px";
      }

      // Дорога під колесами тікає назад — саме вона й каже, що машина
      // їде, а не стоїть на місці.
      if (roadRef.current) {
        roadRef.current.style.transform = `translateX(${-((t * 260) % 72)}px)`;
      }

      // Вітер: смуги зриваються з машини й летять назад, згасаючи.
      winds.forEach((node, i) => {
        const phase = (t * 1.5 + i * 0.27) % 1;
        node.style.transform = `translateX(${-phase * 132}px)`;
        node.style.opacity = String(Math.sin(phase * Math.PI) * 0.85);
      });

      // Пил з-під заднього колеса.
      dust.forEach((node, i) => {
        const phase = (t * 1.1 + i * 0.33) % 1;
        node.style.transform = `translate(${-phase * 70}px, ${-phase * 18}px) scale(${0.5 + phase * 1.1})`;
        node.style.opacity = String((1 - phase) * 0.35);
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
      viewBox="0 0 460 300"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Майстер ProfMax везе двері"
      style={{ overflow: "visible" }}
    >
      <defs>
        <linearGradient id="dvBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f6f2ea" />
          <stop offset="1" stopColor="#e2d9c8" />
        </linearGradient>
        <linearGradient id="dvPanel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3f5245" />
          <stop offset="1" stopColor="#324237" />
        </linearGradient>
        <linearGradient id="dvGlass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#cfe0e6" />
          <stop offset="1" stopColor="#a7c2cc" />
        </linearGradient>
        <linearGradient id="dvDoor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d8bd88" />
          <stop offset="1" stopColor="#c0a46a" />
        </linearGradient>
      </defs>

      {/* ═══════ ДОРОГА ═══════ */}
      <line x1="-40" y1="242" x2="500" y2="242" stroke="#d9d2c6" strokeWidth="3" strokeLinecap="round" />
      <g ref={roadRef}>
        {[-72, 0, 72, 144, 216, 288, 360, 432, 504].map((x) => (
          <rect key={x} x={x} y="240" width="34" height="4" rx="2" fill="#c3bbac" />
        ))}
      </g>

      {/* ═══════ ВІТЕР ═══════
          Смуги починаються біля машини й летять назад — так вони
          проходять повз кузов, а не з-під нього. */}
      <g ref={windGroupRef}>
        {WIND_BARS.map(([y, w]) => (
          <rect key={y} x={96} y={y} width={w} height="5" rx="2.5" fill="#b9c8bd" opacity="0.9" />
        ))}
      </g>

      {/* Пил з-під колеса */}
      <g ref={dustGroupRef}>
        {[0, 1, 2].map((i) => (
          <circle key={i} cx={132} cy={228} r={7} fill="#cfc6b6" />
        ))}
      </g>

      {/* Тінь під машиною */}
      <ellipse cx="248" cy="238" rx="150" ry="10" fill="rgba(44, 42, 38, 0.16)" />

      <g ref={vanRef}>
        {/* ═══════ ДВЕРІ НА ДАХУ ═══════ */}
        <g>
          {/* Багажник */}
          <rect x="128" y="96" width="196" height="8" rx="4" fill="#4a5a4e" />
          {/* Два полотна одне на одному */}
          <rect x="136" y="72" width="180" height="14" rx="3" fill="url(#dvDoor)" />
          <rect x="142" y="76" width="168" height="3" rx="1.5" fill="#b08f52" opacity="0.5" />
          <rect x="132" y="84" width="188" height="14" rx="3" fill="url(#dvDoor)" />
          <rect x="138" y="88" width="176" height="3" rx="1.5" fill="#b08f52" opacity="0.5" />
          {/* Ремені */}
          <rect x="166" y="68" width="7" height="34" rx="2" fill="#3a3a44" />
          <rect x="278" y="68" width="7" height="34" rx="2" fill="#3a3a44" />
          <rect x="164" y="80" width="11" height="6" rx="1.5" fill="#c8a96e" />
          <rect x="276" y="80" width="11" height="6" rx="1.5" fill="#c8a96e" />
        </g>

        {/* ═══════ КУЗОВ ═══════ */}
        <rect x="122" y="104" width="208" height="102" rx="12" fill="url(#dvBody)" />
        {/* Смуга кольору застосунку з написом */}
        <rect x="134" y="140" width="184" height="42" rx="8" fill="url(#dvPanel)" />
        <text
          x="226"
          y="169"
          textAnchor="middle"
          fontFamily="'Playfair Display', Georgia, serif"
          fontSize="26"
          fontWeight="600"
          fill="#f6f2ea"
        >
          ProfMax
        </text>
        {/* Заклепки й шов кузова */}
        <rect x="134" y="116" width="184" height="3" rx="1.5" fill="#d7ceba" />
        <rect x="292" y="112" width="3" height="88" rx="1.5" fill="#d7ceba" />

        {/* ═══════ КАБІНА ═══════ */}
        <g ref={cabinRef}>
          <path
            d="M330 104 H366 C374 104 381 108 385 115 L404 150 C407 155 408 160 408 166 V196 C408 202 404 206 398 206 H330 Z"
            fill="url(#dvBody)"
          />
          {/* Лобове скло */}
          <path d="M364 112 H371 C375 112 378 114 380 118 L394 145 H364 Z" fill="url(#dvGlass)" />
          {/* Бокове вікно з майстром */}
          <rect x="336" y="112" width="24" height="33" rx="5" fill="url(#dvGlass)" />

          <g ref={driverRef}>
            {/* Плечі в тій самій куртці, що й у майстра на інших екранах */}
            <path d="M334 146 C336 134 342 129 348 129 C354 129 360 134 362 146 Z" fill="#6a8c40" />
            {/* Голова */}
            <circle cx="348" cy="122" r="10" fill="#f0c89a" />
            {/* Кепка */}
            <path d="M338 118 C339 111 343 108 348 108 C353 108 357 111 358 118 Z" fill="#5a7832" />
            <rect x="356" y="116" width="9" height="4" rx="2" fill="#5a7832" />
            {/* Обличчя: профіль дивиться на дорогу */}
            <circle cx="353" cy="122" r="1.6" fill="#3a2f26" />
            <path d="M352 127 C354 128 356 128 357 127" stroke="#3a2f26" strokeWidth="1.2" strokeLinecap="round" />
          </g>

          {/* Кермо */}
          <g ref={steeringRef}>
            <circle cx="352" cy="172" r="12" stroke="#3a3a44" strokeWidth="3.4" fill="none" />
            <rect x="350" y="160" width="4" height="12" rx="2" fill="#3a3a44" />
            <rect x="340" y="170" width="24" height="4" rx="2" fill="#3a3a44" />
          </g>

          {/* Фара й бампер */}
          <rect x="396" y="158" width="14" height="12" rx="4" fill="#f4d68a" />
          <rect x="384" y="196" width="26" height="10" rx="4" fill="#4a5a4e" />
          {/* Дзеркало */}
          <rect x="326" y="128" width="10" height="6" rx="2" fill="#4a5a4e" />
        </g>

        {/* Пороги */}
        <rect x="122" y="198" width="286" height="10" rx="5" fill="#4a5a4e" />

        {/* ═══════ КОЛЕСА ═══════ */}
        <g>
          <circle cx="150" cy="214" r="26" fill="#2f2f34" />
          <circle cx="150" cy="214" r="15" fill="#e7dfcf" />
          <g ref={rearWheelRef}>
            <rect x="147" y="200" width="6" height="28" rx="3" fill="#c8a96e" />
            <rect x="136" y="211" width="28" height="6" rx="3" fill="#c8a96e" />
            <circle cx="150" cy="214" r="4" fill="#8f7434" />
          </g>
        </g>
        <g>
          <circle cx="344" cy="214" r="26" fill="#2f2f34" />
          <circle cx="344" cy="214" r="15" fill="#e7dfcf" />
          <g ref={frontWheelRef}>
            <rect x="341" y="200" width="6" height="28" rx="3" fill="#c8a96e" />
            <rect x="330" y="211" width="28" height="6" rx="3" fill="#c8a96e" />
            <circle cx="344" cy="214" r="4" fill="#8f7434" />
          </g>
        </g>
      </g>
    </svg>
  );
}

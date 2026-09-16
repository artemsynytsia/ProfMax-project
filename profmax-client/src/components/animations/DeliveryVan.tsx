import { useEffect, useRef } from "react";

interface Props {
  width?: number;
  height?: number;
  className?: string;
}

// ============================================================
//  DeliveryVan — майстер веде фургон із дверима
//
//  Малюнок зроблено з фотографії білого панельного фургона (Renault
//  Master у профілі): високий дах, довга база, чорний захисний молдинг
//  уздовж борту, чорні арки, легкосплавні диски на п'ять спиць, велика
//  фара з заходом на крило. Кабіна праворуч — машина їде ВПРАВО.
//
//  Що рухається:
//    • колеса — повільно, щоб спиці читалися, а не зливалися;
//    • кузов — коротке похитування на підвісці;
//    • майстер за кермом — підрулює й похитується разом із машиною;
//    • вітер позаду — розмиті смуги, що зриваються з кузова;
//    • вихлоп — димок із труби, час від часу густіший.
//
//  Рух робить requestAnimationFrame, як у решти персонажів застосунку.
//  Кому рух заважає (prefers-reduced-motion), той бачить малюнок
//  нерухомим.
// ============================================================

/** Смуги вітру: висота, довжина, товщина. */
const WIND_BARS: [number, number, number][] = [
  [118, 96, 7],
  [156, 132, 9],
  [196, 78, 6],
  [228, 110, 8],
];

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

      // Підвіска: коротке похитування. Менше, ніж у мультяшної машинки —
      // цей фургон важкий.
      if (vanRef.current) {
        const y = Math.sin(t * 3.1) * 1.1 + Math.sin(t * 7.3) * 0.35;
        vanRef.current.style.transform = `translateY(${y}px) rotate(${Math.sin(t * 3.1 + 0.5) * 0.18}deg)`;
        vanRef.current.style.transformOrigin = "340px 250px";
      }

      // Колеса: повільніше, ніж було, — спиці мають читатися.
      const spin = (t * 96) % 360;
      if (frontWheelRef.current) {
        frontWheelRef.current.style.transform = `rotate(${spin}deg)`;
        frontWheelRef.current.style.transformOrigin = "520px 236px";
      }
      if (rearWheelRef.current) {
        rearWheelRef.current.style.transform = `rotate(${spin}deg)`;
        rearWheelRef.current.style.transformOrigin = "176px 236px";
      }

      if (driverRef.current) {
        const y = Math.sin(t * 3.1 + 0.4) * 0.9;
        driverRef.current.style.transform = `translateY(${y}px) rotate(${Math.sin(t * 1.3) * 1.1}deg)`;
        driverRef.current.style.transformOrigin = "476px 126px";
      }

      // Кермо: підрулює туди-сюди.
      if (steeringRef.current) {
        steeringRef.current.style.transform = `rotate(${Math.sin(t * 1.5) * 10}deg)`;
        steeringRef.current.style.transformOrigin = "534px 130px";
      }

      // Дорога тікає назад — повільніше, ніж раніше.
      if (roadRef.current) {
        roadRef.current.style.transform = `translateX(${-((t * 130) % 80)}px)`;
      }

      // Вітер: розмиті смуги зриваються з кузова й летять назад.
      winds.forEach((node, i) => {
        const phase = (t * 0.85 + i * 0.29) % 1;
        node.style.transform = `translateX(${-phase * 190}px) scaleX(${0.7 + phase * 0.9})`;
        node.style.opacity = String(Math.sin(phase * Math.PI) * 0.5);
      });

      // Вихлоп: рівний димок, і раз на кілька секунд густіший клубок —
      // так їздить дизель під навантаженням.
      const chug = 0.55 + Math.pow(Math.max(0, Math.sin(t * 0.55)), 6) * 0.9;
      smoke.forEach((node, i) => {
        const phase = (t * 0.7 + i * 0.25) % 1;
        const drift = -phase * 120;
        const rise = -phase * 34;
        node.style.transform = `translate(${drift}px, ${rise}px) scale(${0.45 + phase * 2.1})`;
        node.style.opacity = String((1 - phase) * 0.34 * chug);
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
      aria-label="Майстер ProfMax веде фургон із дверима"
      style={{ overflow: "visible" }}
    >
      <defs>
        {/* Кузов: світло згори, легка тінь знизу — як на знімку. */}
        <linearGradient id="dvBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#f3f4f5" />
          <stop offset="1" stopColor="#dcdee1" />
        </linearGradient>
        <linearGradient id="dvGlass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4d5b63" />
          <stop offset="1" stopColor="#7b8d96" />
        </linearGradient>
        <linearGradient id="dvRim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e9ecef" />
          <stop offset="1" stopColor="#b9bfc6" />
        </linearGradient>
        <filter id="dvSoft" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="3.4" />
        </filter>
        <filter id="dvSmokeBlur" x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>

      {/* ═══════ ДОРОГА ═══════ */}
      <line x1="-60" y1="292" x2="760" y2="292" stroke="#d9d2c6" strokeWidth="3" strokeLinecap="round" />
      <g ref={roadRef}>
        {[-80, 0, 80, 160, 240, 320, 400, 480, 560, 640, 720].map((x) => (
          <rect key={x} x={x} y="290" width="38" height="4" rx="2" fill="#c7bfb1" />
        ))}
      </g>

      {/* ═══════ ВІТЕР ═══════ Розмитий, щоб читався як потік, а не як палички. */}
      <g ref={windGroupRef} filter="url(#dvSoft)">
        {WIND_BARS.map(([y, w, h]) => (
          <rect key={y} x={70} y={y} width={w} height={h} rx={h / 2} fill="#aebcc4" opacity="0.55" />
        ))}
      </g>

      {/* ═══════ ВИХЛОП ═══════ */}
      <g ref={smokeGroupRef} filter="url(#dvSmokeBlur)">
        {[0, 1, 2, 3].map((i) => (
          <circle key={i} cx={64} cy={244} r={9} fill="#b9b4ab" />
        ))}
      </g>

      {/* Тінь під машиною */}
      <ellipse cx="350" cy="284" rx="268" ry="11" fill="rgba(40, 40, 44, 0.18)" />

      <g ref={vanRef}>
        {/* ═══════ ДВЕРІ НА ДАХУ ═══════ */}
        <g>
          <rect x="150" y="70" width="300" height="7" rx="3.5" fill="#3b3f45" />
          <rect x="160" y="48" width="280" height="12" rx="2" fill="#cdb07a" />
          <rect x="166" y="51" width="268" height="2.5" rx="1.25" fill="#b08f52" opacity="0.55" />
          <rect x="156" y="59" width="288" height="12" rx="2" fill="#d8bd88" />
          <rect x="162" y="62" width="276" height="2.5" rx="1.25" fill="#b08f52" opacity="0.5" />
          <rect x="196" y="44" width="6" height="30" rx="2" fill="#2f333a" />
          <rect x="398" y="44" width="6" height="30" rx="2" fill="#2f333a" />
        </g>

        {/* ═══════ КУЗОВ ═══════
            Один контур: задня стінка, високий дах, нахилене лобове,
            короткий капот і округлий ніс — як у фургона на знімку. */}
        <path
          d="M76 236 L76 96 Q76 77 96 77 L492 77 Q506 77 514 88 L556 150 L598 157
             Q616 161 617 180 L617 214 Q617 236 598 236 Z"
          fill="url(#dvBody)"
          stroke="#c9ccd1"
          strokeWidth="1.4"
        />

        {/* Ребро жорсткості вздовж борту */}
        <rect x="92" y="150" width="396" height="4" rx="2" fill="#e3e5e8" />
        {/* Чорний молдинг */}
        <rect x="84" y="196" width="520" height="13" rx="4" fill="#26282c" />
        {/* Нижня кромка борту */}
        <rect x="84" y="226" width="520" height="10" rx="4" fill="#3a3d42" opacity="0.65" />

        {/* Шви дверей: задні стулки, зсувні двері, двері кабіни */}
        <rect x="112" y="92" width="2.5" height="132" rx="1.25" fill="#d3d6da" />
        <rect x="252" y="92" width="2.5" height="132" rx="1.25" fill="#d3d6da" />
        <rect x="404" y="92" width="2.5" height="132" rx="1.25" fill="#d3d6da" />
        {/* Ручки */}
        <rect x="262" y="178" width="26" height="7" rx="3.5" fill="#b9bec4" />
        <rect x="414" y="178" width="26" height="7" rx="3.5" fill="#b9bec4" />
        {/* Лючок пального */}
        <circle cx="188" cy="186" r="9" fill="#e6e8ea" stroke="#c9ccd1" strokeWidth="1.2" />

        {/* Ліхтар ззаду */}
        <rect x="78" y="150" width="9" height="40" rx="3" fill="#8e2f2a" />

        {/* Напис на борту — дрібний, як фірмовий підпис, а не вивіска */}
        <text
          x="300"
          y="180"
          textAnchor="middle"
          fontFamily="'Playfair Display', Georgia, serif"
          fontSize="19"
          fontWeight="600"
          fill="#3b4a3f"
          opacity="0.92"
        >
          ProfMax
        </text>
        <text
          x="300"
          y="194"
          textAnchor="middle"
          fontFamily="'DM Sans', sans-serif"
          fontSize="9"
          letterSpacing="1.6"
          fill="#6b6760"
        >
          ВІКНА · ДВЕРІ · РОЛЕТИ
        </text>

        {/* ═══════ КАБІНА ═══════ */}
        {/* Скло дверей */}
        <path d="M424 92 H498 L516 146 H424 Z" fill="url(#dvGlass)" />
        {/* Лобове */}
        <path d="M504 88 H512 L556 150 H534 Z" fill="url(#dvGlass)" opacity="0.95" />
        {/* Стійка між ними */}
        <path d="M498 92 L516 146 H508 L492 92 Z" fill="#e8eaec" />

        {/* Майстер за кермом */}
        <g ref={driverRef}>
          {/* Плече й груди в робочій куртці */}
          <path d="M436 146 C440 126 452 118 466 118 C482 118 494 128 498 146 Z" fill="#6a8c40" />
          {/* Світловідбивна смуга на куртці */}
          <path d="M442 138 C448 130 456 126 466 126 C476 126 484 130 490 138" stroke="#e8e2c8" strokeWidth="3" fill="none" />
          {/* Шия */}
          <rect x="468" y="104" width="12" height="14" rx="5" fill="#e0b184" />
          {/* Голова в профіль */}
          <path
            d="M462 96 C462 84 470 77 480 77 C490 77 497 84 497 95 C497 103 493 109 486 111 L470 111 C465 109 462 103 462 96 Z"
            fill="#f0c89a"
          />
          {/* Вухо, око, брова, ніс і усмішка */}
          <circle cx="470" cy="97" r="3" fill="#e0b184" />
          <circle cx="488" cy="93" r="1.8" fill="#3a2f26" />
          <path d="M485 88 C487 87 490 87 492 88" stroke="#3a2f26" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M496 95 L499 99 L495 100" stroke="#d9a877" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          <path d="M488 104 C491 105 493 104 495 102" stroke="#3a2f26" strokeWidth="1.3" strokeLinecap="round" />
          {/* Борідка */}
          <path d="M478 108 C483 110 489 108 492 104" stroke="#6b513a" strokeWidth="2" fill="none" strokeLinecap="round" />
          {/* Кепка з козирком уперед */}
          <path d="M461 88 C462 78 470 72 480 72 C491 72 498 79 498 88 Z" fill="#5a7832" />
          <rect x="494" y="85" width="16" height="5" rx="2.5" fill="#4a6828" />
          {/* Рука на кермі */}
          <path d="M492 128 C504 126 514 128 522 134" stroke="#6a8c40" strokeWidth="9" strokeLinecap="round" />
          <circle cx="526" cy="136" r="6" fill="#f0c89a" />
        </g>

        {/* Кермо за лобовим */}
        <g ref={steeringRef}>
          <circle cx="534" cy="130" r="13" stroke="#2f333a" strokeWidth="3.2" fill="none" opacity="0.9" />
          <rect x="532" y="118" width="4" height="12" rx="2" fill="#2f333a" opacity="0.9" />
        </g>

        {/* Дзеркало */}
        <path d="M506 96 L520 92" stroke="#2f333a" strokeWidth="3" strokeLinecap="round" />
        <rect x="518" y="84" width="10" height="16" rx="3" fill="#2f333a" />

        {/* Ніс: фара, решітка, бампер */}
        <path d="M566 152 L600 158 Q612 161 613 176 L566 176 Z" fill="#f0f1f2" />
        <path d="M574 158 H600 Q608 160 609 170 H574 Z" fill="#dfe3e6" stroke="#c3c8cd" strokeWidth="1.2" />
        <rect x="566" y="180" width="48" height="12" rx="4" fill="#2f333a" />
        <rect x="566" y="196" width="48" height="26" rx="6" fill="#3a3d42" />
        <rect x="574" y="204" width="30" height="8" rx="3" fill="#2a2c30" />

        {/* ═══════ КОЛЕСА ═══════ */}
        {/* Арки */}
        <path d="M120 238 A56 56 0 0 1 232 238" fill="none" stroke="#26282c" strokeWidth="11" strokeLinecap="round" />
        <path d="M464 238 A56 56 0 0 1 576 238" fill="none" stroke="#26282c" strokeWidth="11" strokeLinecap="round" />

        <g>
          <circle cx="176" cy="236" r="44" fill="#1f2125" />
          <circle cx="176" cy="236" r="41" fill="none" stroke="#33363b" strokeWidth="3" />
          <circle cx="176" cy="236" r="27" fill="url(#dvRim)" />
          <g ref={rearWheelRef}>
            {[0, 72, 144, 216, 288].map((a) => (
              <rect
                key={a}
                x="172"
                y="212"
                width="8"
                height="24"
                rx="4"
                fill="#9aa1a8"
                transform={`rotate(${a} 176 236)`}
              />
            ))}
            <circle cx="176" cy="236" r="7" fill="#7f868d" />
          </g>
        </g>

        <g>
          <circle cx="520" cy="236" r="44" fill="#1f2125" />
          <circle cx="520" cy="236" r="41" fill="none" stroke="#33363b" strokeWidth="3" />
          <circle cx="520" cy="236" r="27" fill="url(#dvRim)" />
          <g ref={frontWheelRef}>
            {[0, 72, 144, 216, 288].map((a) => (
              <rect
                key={a}
                x="516"
                y="212"
                width="8"
                height="24"
                rx="4"
                fill="#9aa1a8"
                transform={`rotate(${a} 520 236)`}
              />
            ))}
            <circle cx="520" cy="236" r="7" fill="#7f868d" />
          </g>
        </g>
      </g>
    </svg>
  );
}

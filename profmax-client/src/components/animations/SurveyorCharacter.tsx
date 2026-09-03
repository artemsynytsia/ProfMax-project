import { useEffect, useId, useRef } from "react";

interface Props {
  width?: number;
  height?: number;
  className?: string;
}

// ============================================================
//  SurveyorCharacter — замірник із лупою над кресленням
//
//  Третій персонаж поруч із HandymanCharacter і ManagerCharacter, у тій
//  самій манері: та сама палітра шкіри й взуття, ті самі пропорції
//  голови до тіла. Відрізняє його рід занять — він РОЗГЛЯДАЄ: у руці
//  лупа, під лупою аркуш із кресленням вікна.
//
//  Столу й ноутбука тут немає навмисно. Персонаж стоїть у порожньому
//  місці поруч із таймлайном замовлення, і будь-які меблі поруч
//  читалися б як окрема сцена, що вимагає свого місця на екрані.
//
//  ── Про сам зум ──
//  Лупа справді збільшує, а не малює «щось дрібне всередині кола».
//  Креслення описане РІВНО ОДИН раз (<g id={planId}>) і вставляється
//  двічі: як є — на аркуш, і вдруге — всередину кола, обрізаного
//  clipPath, з матрицею translate(...) scale(k). Точка, яку лупа
//  тримає в центрі, повільно повзе аркушем, а k дихає, — тому видно
//  саме наближення, а не статичну картинку в кружечку.
//
//  Формула матриці: щоб точка (fx, fy) креслення опинилася в центрі
//  лінзи (LENS_X, LENS_Y) при збільшенні k, зсув дорівнює
//  center − k · focus. Інакше при зміні k картинка «тікала» б з-під
//  лінзи вбік, бо scale розтягує ще й саму відстань до початку
//  координат.
// ============================================================

/** Центр лінзи в координатах viewBox — від нього рахується вся матриця. */
const LENS_X = 196;
const LENS_Y = 194;

export default function SurveyorCharacter({ width = 104, height = 136, className }: Props) {
  const bodyRef = useRef<SVGGElement>(null);
  const zoomRef = useRef<SVGGElement>(null);
  const glintRef = useRef<SVGPathElement>(null);

  // Ідентифікатори за useId, а не рядком: на сторінці замовлень картка
  // не одна, і два однакові id на clipPath означали б, що всі лінзи
  // обрізаються по першій із них.
  const uid = useId().replace(/:/g, "");
  const planId = `plan-${uid}`;
  const clipId = `lens-${uid}`;

  useEffect(() => {
    // Кому рух заважає — тому статична картинка. Персонаж декоративний,
    // і жодної інформації разом із анімацією не зникає.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let raf: number;
    let t = 0;
    const tick = () => {
      t += 0.018;

      if (bodyRef.current) {
        bodyRef.current.style.transform = `translateY(${Math.sin(t) * 3}px)`;
      }

      if (zoomRef.current) {
        // k «дихає» повільніше за рух точки фокуса: коли обидва
        // періоди близькі, рух читається як тремтіння, а не як огляд.
        const k = 2.2 + Math.sin(t * 0.55) * 0.45;
        const fx = 196 + Math.sin(t * 0.31) * 7;
        const fy = 196 + Math.sin(t * 0.43) * 4;
        zoomRef.current.setAttribute(
          "transform",
          `translate(${LENS_X - k * fx} ${LENS_Y - k * fy}) scale(${k})`,
        );
      }

      if (glintRef.current) {
        // Відблиск ходить склом туди-сюди: без нього лінза читається як
        // дірка в аркуші, а не як скло над ним.
        glintRef.current.style.transform = `translateX(${Math.sin(t * 0.7) * 5}px)`;
        glintRef.current.style.opacity = String(0.35 + Math.sin(t * 0.7) * 0.2);
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <svg
      width={width}
      height={height}
      viewBox="60 38 184 240"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        {/* Креслення на аркуші. Описане один раз — і на аркуші, і в
            лупі стоїть той самий <use>, тож збільшене й звичайне
            зображення не можуть розійтися. */}
        <g id={planId}>
          <rect x="172" y="170" width="32" height="4" rx="2" fill="#cfc7b8" />
          <rect x="210" y="170" width="18" height="4" rx="2" fill="#e0dacd" />

          <rect x="172" y="180" width="52" height="32" rx="2" fill="#eef4ef" stroke="#3a4f42" strokeWidth="2.5" />
          <line x1="198" y1="180" x2="198" y2="212" stroke="#3a4f42" strokeWidth="2.5" />
          <path d="M177 209 L193 183" stroke="#9ec3a8" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="202" cy="196" r="2" fill="#3a4f42" />

          {/* Розмірна лінія з засічками — те, заради чого замірник і
              приїжджає. */}
          <line x1="172" y1="218" x2="224" y2="218" stroke="#C8A96E" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="172" y1="215.5" x2="172" y2="220.5" stroke="#C8A96E" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="224" y1="215.5" x2="224" y2="220.5" stroke="#C8A96E" strokeWidth="1.5" strokeLinecap="round" />
        </g>

        <clipPath id={clipId}>
          <circle cx={LENS_X} cy={LENS_Y} r="14" />
        </clipPath>
      </defs>

      {/* Тіні лежать на «підлозі» й не гойдаються разом із персонажем:
          тінь від дихання не рухається. */}
      <ellipse cx="123" cy="256" rx="52" ry="8" fill="rgba(0,0,0,0.09)" />
      <ellipse cx="200" cy="232" rx="34" ry="4" fill="rgba(0,0,0,0.07)" />

      <g ref={bodyRef}>
        {/* ── Ноги й взуття ── */}
        <rect x="100" y="196" width="20" height="46" rx="8" fill="#2c3140" />
        <rect x="126" y="196" width="20" height="46" rx="8" fill="#2c3140" />
        <ellipse cx="110" cy="244" rx="18" ry="9" fill="#18182a" />
        <ellipse cx="136" cy="244" rx="18" ry="9" fill="#18182a" />
        <ellipse cx="106" cy="240" rx="7" ry="3.5" fill="#22223a" opacity="0.5" />
        <ellipse cx="132" cy="240" rx="7" ry="3.5" fill="#22223a" opacity="0.5" />

        {/* ── Торс: зелений піджак замість менеджерського синього.
               Персонажів троє, і розрізняти їх має одяг, а не лише те,
               що в руках. ── */}
        <rect x="88" y="126" width="72" height="76" rx="13" fill="#3a4f42" />
        <polygon points="119,126 129,126 133,150 124,202 115,150" fill="#f5f0e8" />
        <polygon points="119,126 100,150 116,158 124,150" fill="#33463b" />
        <polygon points="129,126 148,150 132,158 124,150" fill="#33463b" />
        <rect x="139" y="146" width="12" height="8" rx="1.5" fill="#C8A96E" />

        {/* Ліва рука вільна */}
        <rect x="70" y="132" width="20" height="54" rx="9" fill="#3a4f42" />
        <ellipse cx="80" cy="189" rx="13" ry="12" fill="#f0c89a" />
        <ellipse cx="68" cy="186" rx="7" ry="5" fill="#f0c89a" transform="rotate(-15,68,186)" />

        {/* Права рука тягнеться донизу-вправо, до аркуша */}
        <rect
          x="152"
          y="126"
          width="20"
          height="52"
          rx="9"
          fill="#3a4f42"
          transform="rotate(-70,162,134)"
        />

        <rect x="115" y="112" width="22" height="20" rx="6" fill="#f0c89a" />

        {/* ── ГОЛОВА ── */}
        <ellipse cx="126" cy="90" rx="38" ry="38" fill="#f0c89a" />
        <ellipse cx="89" cy="93" rx="8" ry="11" fill="#e8b888" />
        <ellipse cx="163" cy="93" rx="8" ry="11" fill="#e8b888" />
        <ellipse cx="90" cy="93" rx="4" ry="6" fill="#dda878" opacity="0.5" />

        {/* Коротка стрижка з чубчиком — щоб не сплутати з менеджером,
            у якого зачіска на бік. */}
        <path
          d="M90 86
             Q88 62 106 51
             Q126 42 146 51
             Q162 60 162 86
             Q156 68 140 62
             Q124 57 108 63
             Q94 69 90 86 Z"
          fill="#2f2118"
        />
        <path d="M116 48 Q127 40 139 48" stroke="#241a12" strokeWidth="4" fill="none" strokeLinecap="round" />

        <path d="M110 78 Q117 73 124 78" stroke="#5a3010" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M128 78 Q135 73 142 78" stroke="#5a3010" strokeWidth="3" fill="none" strokeLinecap="round" />

        <ellipse cx="116" cy="91" rx="10" ry="10" fill="white" />
        <ellipse cx="136" cy="91" rx="10" ry="10" fill="white" />
        <circle cx="117" cy="92" r="6" fill="#3a2010" />
        <circle cx="137" cy="92" r="6" fill="#3a2010" />
        <circle cx="119" cy="90" r="2.5" fill="white" />
        <circle cx="139" cy="90" r="2.5" fill="white" />

        <ellipse cx="126" cy="103" rx="5" ry="4.5" fill="#d4a070" />
        <circle cx="123" cy="104" r="1.8" fill="#c09060" opacity="0.6" />
        <circle cx="129" cy="104" r="1.8" fill="#c09060" opacity="0.6" />

        <path d="M114 112 Q126 122 138 112" stroke="#b86040" strokeWidth="3" fill="none" strokeLinecap="round" />

        <ellipse cx="101" cy="106" rx="10" ry="7" fill="#e89080" opacity="0.36" />
        <ellipse cx="151" cy="106" rx="10" ry="7" fill="#e89080" opacity="0.36" />

        {/* ── Аркуш із кресленням ── */}
        <rect x="164" y="162" width="74" height="64" rx="4" fill="#f5f0e8" stroke="#e0d8c8" strokeWidth="1" />
        <use href={`#${planId}`} />

        {/* ── Лупа ──
            Спершу скло з обрізаною копією креслення, потім оправа
            поверх нього, і аж потім держак із рукою: так рука тримає
            лупу, а не просвічує крізь неї. */}
        <circle cx={LENS_X} cy={LENS_Y} r="14" fill="#f5f0e8" />
        <g clipPath={`url(#${clipId})`}>
          <g ref={zoomRef}>
            <use href={`#${planId}`} />
          </g>
          {/* Ледь помітний теплий відтінок скла — саме він відрізняє
              «крізь лупу» від «вирізано ножицями». */}
          <circle cx={LENS_X} cy={LENS_Y} r="14" fill="#C8A96E" opacity="0.12" />
          <path
            ref={glintRef}
            d="M186 189 Q193 183 203 185"
            stroke="white"
            strokeWidth="4"
            fill="none"
            strokeLinecap="round"
            opacity="0.4"
          />
        </g>
        <circle cx={LENS_X} cy={LENS_Y} r="16" fill="none" stroke="#C8A96E" strokeWidth="5" />
        <circle cx={LENS_X} cy={LENS_Y} r="13" fill="none" stroke="#a88848" strokeWidth="1" opacity="0.5" />

        <line x1="205" y1="156" x2="200" y2="178" stroke="#8a6a3a" strokeWidth="8" strokeLinecap="round" />
        <ellipse cx="204" cy="151" rx="12" ry="11" fill="#f0c89a" />
        <ellipse cx="212" cy="155" rx="6" ry="4.5" fill="#f0c89a" transform="rotate(28,212,155)" />
      </g>
    </svg>
  );
}

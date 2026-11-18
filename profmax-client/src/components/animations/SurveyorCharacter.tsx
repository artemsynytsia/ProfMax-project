import { useEffect, useId, useRef } from "react";

interface Props {
  width?: number;
  height?: number;
  className?: string;
}

// ============================================================
//  SurveyorCharacter — замірник дивиться крізь лупу
//
//  Третій персонаж поруч із HandymanCharacter і ManagerCharacter, у тій
//  самій манері: та сама палітра шкіри й взуття, ті самі пропорції
//  голови до тіла, та сама зачіска на бік, що в менеджера. Відрізняє
//  його рід занять — він РОЗГЛЯДАЄ: у руці лупа, піднесена до ока, у
//  другій руці аркуш із кресленням вікна.
//
//  Столу й ноутбука тут немає навмисно: персонаж стоїть у порожньому
//  місці поруч із таймлайном замовлення, і меблі поруч читалися б як
//  окрема сцена, що вимагає свого місця на екрані.
//
//  ── Про зум ──
//  Збільшує саме ОКО, а не якийсь окремий візерунок усередині кола.
//  Око описане РІВНО ОДИН раз (<g id={eyeId}>) і вставляється тричі:
//  ліве, праве і третій раз — усередину лінзи, обрізаної clipPath, з
//  матрицею translate(...) scale(k). Через <use> усі три копії живі:
//  зіниця рухається в оригіналі, а повторюється в кожній, тож погляд
//  ніколи не розходиться між оком під лупою й оком поруч.
//
//  Матриця: щоб точка (fx, fy) опинилася в центрі лінзи при збільшенні
//  k, зсув дорівнює center − k · focus. Тут фокус збігається з центром
//  лінзи, тобто око просто росте на місці. Без цього доданка scale
//  розтягував би ще й відстань до початку координат, і око «тікало» б
//  з-під скла вбік, щойно k змінюється.
// ============================================================

/** Центр правого ока — він же центр лінзи, від нього рахується матриця. */
const EYE_X = 140;
const EYE_Y = 91;

export default function SurveyorCharacter({ width = 92, height = 161, className }: Props) {
  const bodyRef = useRef<SVGGElement>(null);
  const armRef = useRef<SVGGElement>(null);
  const zoomRef = useRef<SVGGElement>(null);
  const pupilRef = useRef<SVGGElement>(null);
  const glintRef = useRef<SVGPathElement>(null);

  // Ідентифікатори за useId, а не рядком: на сторінці замовлень картка
  // не одна, і два однакові id на clipPath означали б, що всі лінзи
  // обрізаються по першій із них.
  const uid = useId().replace(/:/g, "");
  const eyeId = `eye-${uid}`;
  const clipId = `lens-${uid}`;

  useEffect(() => {
    // Кому рух заважає — тому статична картинка. Персонаж декоративний,
    // і разом із анімацією не зникає жодної інформації.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let raf: number;
    let t = 0;
    const tick = () => {
      t += 0.018;

      if (bodyRef.current) {
        bodyRef.current.style.transform = `translateY(${Math.sin(t) * 3}px)`;
      }

      // Рука підводить і опускає лупу — саме цей рух і читається як
      // «придивляється». Обертання навколо плеча, а не зсув: плече
      // лишається на місці, рухається тільки передпліччя з лупою.
      if (armRef.current) {
        armRef.current.style.transform = `rotate(${Math.sin(t * 0.9) * 3.5}deg)`;
        armRef.current.style.transformOrigin = "158px 136px";
      }

      // Око росте й меншає на місці: k дихає повільно, інакше рух
      // читається як тремтіння, а не як наведення різкості.
      if (zoomRef.current) {
        const k = 2.05 + Math.sin(t * 0.6) * 0.25;
        zoomRef.current.setAttribute(
          "transform",
          `translate(${EYE_X - k * EYE_X} ${EYE_Y - k * EYE_Y}) scale(${k})`,
        );
      }

      // Зіниця в оригіналі — отже, і в обох <use> копіях. Під склом її
      // хід помножений на k, і саме тому крізь лупу видно, що герой
      // РОЗГЛЯДАЄ, а не просто тримає скло біля обличчя.
      if (pupilRef.current) {
        const dx = Math.sin(t * 0.9) * 2;
        const dy = Math.sin(t * 0.62) * 1.2;
        pupilRef.current.setAttribute("transform", `translate(${dx} ${dy})`);
      }

      if (glintRef.current) {
        // Відблиск ходить склом туди-сюди: без нього лінза читається як
        // дірка в обличчі, а не як скло перед ним.
        glintRef.current.style.transform = `translateX(${Math.sin(t * 0.7) * 4}px)`;
        glintRef.current.style.opacity = String(0.3 + Math.sin(t * 0.7) * 0.18);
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
      viewBox="58 38 134 234"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        {/* Око з бровою — одне на обидва боки обличчя й на те, що під
            лупою. Ліве отримує його зі зсувом на 32 вліво, тож обидва
            завжди дивляться в один бік. */}
        <g id={eyeId}>
          <path d="M133 78 Q140 73 147 78" stroke="#5a3010" strokeWidth="3" fill="none" strokeLinecap="round" />
          <ellipse cx={EYE_X} cy={EYE_Y} rx="10" ry="10" fill="white" />
          <g ref={pupilRef}>
            <circle cx="141" cy="92" r="6" fill="#3a2010" />
            <circle cx="143" cy="90" r="2.5" fill="white" />
          </g>
        </g>

        <clipPath id={clipId}>
          <circle cx={EYE_X} cy={EYE_Y} r="18" />
        </clipPath>
      </defs>

      {/* Тінь лежить на «підлозі» й не гойдається разом із персонажем:
          тінь від дихання не рухається. */}
      <ellipse cx="123" cy="256" rx="52" ry="8" fill="rgba(0,0,0,0.09)" />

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

        {/* Ліва рука зігнута — тримає аркуш перед собою */}
        <rect x="70" y="132" width="20" height="54" rx="9" fill="#3a4f42" transform="rotate(-20,80,140)" />

        {/* ── Аркуш із кресленням у лівій руці ── */}
        <rect x="94" y="156" width="66" height="54" rx="4" fill="#f5f0e8" stroke="#e0d8c8" strokeWidth="1" />
        <rect x="102" y="163" width="28" height="3.5" rx="1.75" fill="#cfc7b8" />
        <rect x="136" y="163" width="14" height="3.5" rx="1.75" fill="#e0dacd" />
        <rect x="102" y="172" width="46" height="26" rx="2" fill="#eef4ef" stroke="#3a4f42" strokeWidth="2" />
        <line x1="125" y1="172" x2="125" y2="198" stroke="#3a4f42" strokeWidth="2" />
        <path d="M106 195 L120 175" stroke="#9ec3a8" strokeWidth="1.3" strokeLinecap="round" />
        {/* Розмірна лінія з засічками — те, заради чого замірник і
            приїжджає. */}
        <line x1="102" y1="203" x2="148" y2="203" stroke="#C8A96E" strokeWidth="1.4" strokeLinecap="round" />
        <line x1="102" y1="200.5" x2="102" y2="205.5" stroke="#C8A96E" strokeWidth="1.4" strokeLinecap="round" />
        <line x1="148" y1="200.5" x2="148" y2="205.5" stroke="#C8A96E" strokeWidth="1.4" strokeLinecap="round" />

        {/* Долоня поверх аркуша — вона його й тримає */}
        <ellipse cx="97" cy="186" rx="12" ry="11" fill="#f0c89a" />
        <ellipse cx="88" cy="194" rx="6" ry="4.5" fill="#f0c89a" transform="rotate(-20,88,194)" />

        <rect x="115" y="112" width="22" height="20" rx="6" fill="#f0c89a" />

        {/* ── ГОЛОВА ── */}
        <ellipse cx="126" cy="90" rx="38" ry="38" fill="#f0c89a" />
        <ellipse cx="89" cy="93" rx="8" ry="11" fill="#e8b888" />
        <ellipse cx="163" cy="93" rx="8" ry="11" fill="#e8b888" />
        <ellipse cx="90" cy="93" rx="4" ry="6" fill="#dda878" opacity="0.5" />

        {/* ── Зачіска на бік — та сама, що в менеджера ── */}
        <path
          d="M92 84
             Q90 68 97 58
             Q105 49 120 46
             Q140 43 152 54
             Q160 61 158 75
             Q152 63 141 57
             Q126 50 111 53
             Q99 56 95 68
             Q93 76 92 84 Z"
          fill="#3a2a1a"
        />
        <path d="M148 48 Q130 50 113 61" stroke="#2a1c10" strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.75" />
        <path d="M139 46 Q148 50 154 57" stroke="#5a4530" strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.5" />
        <path d="M92 80 Q92 69 97 61" stroke="#2a1c10" strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.4" />

        {/* ── ОБЛИЧЧЯ ──
            Обидва ока — копії одного опису; ліве зсунуте на 32 вліво. */}
        <use href={`#${eyeId}`} transform="translate(-32 0)" />
        <use href={`#${eyeId}`} />

        <ellipse cx="126" cy="103" rx="5" ry="4.5" fill="#d4a070" />
        <circle cx="123" cy="104" r="1.8" fill="#c09060" opacity="0.6" />
        <circle cx="129" cy="104" r="1.8" fill="#c09060" opacity="0.6" />

        <path d="M114 112 Q126 122 138 112" stroke="#b86040" strokeWidth="3" fill="none" strokeLinecap="round" />

        <ellipse cx="101" cy="106" rx="10" ry="7" fill="#e89080" opacity="0.36" />
        <ellipse cx="151" cy="106" rx="10" ry="7" fill="#e89080" opacity="0.36" />

        {/* ── Права рука з лупою ──
            Рука, держак і саме скло рухаються одним вузлом: якби лінза
            стояла окремо, вона з'їжджала б з ока щоразу, коли рука
            хитнеться. */}
        <g ref={armRef}>
          <rect x="158" y="118" width="20" height="60" rx="9" fill="#3a4f42" />

          <line x1="171" y1="114" x2="156" y2="104" stroke="#8a6a3a" strokeWidth="8" strokeLinecap="round" />

          {/* Скло: спершу шкіра як тло — крізь лупу видно обличчя, а не
              порожнечу, — потім збільшене око, потім теплий відтінок і
              відблиск. */}
          <circle cx={EYE_X} cy={EYE_Y} r="18" fill="#f0c89a" />
          <g clipPath={`url(#${clipId})`}>
            <g ref={zoomRef}>
              <use href={`#${eyeId}`} />
            </g>
            <circle cx={EYE_X} cy={EYE_Y} r="18" fill="#C8A96E" opacity="0.1" />
            <path
              ref={glintRef}
              d="M129 84 Q137 77 148 79"
              stroke="white"
              strokeWidth="5"
              fill="none"
              strokeLinecap="round"
              opacity="0.35"
            />
          </g>
          <circle cx={EYE_X} cy={EYE_Y} r="20" fill="none" stroke="#C8A96E" strokeWidth="5" />
          <circle cx={EYE_X} cy={EYE_Y} r="16.5" fill="none" stroke="#a88848" strokeWidth="1" opacity="0.5" />

          {/* Долоня на держаку — після нього, інакше держак ішов би
              поверх пальців. */}
          <ellipse cx="172" cy="116" rx="12" ry="11" fill="#f0c89a" />
          <ellipse cx="180" cy="122" rx="6" ry="4.5" fill="#f0c89a" transform="rotate(28,180,122)" />
        </g>
      </g>
    </svg>
  );
}

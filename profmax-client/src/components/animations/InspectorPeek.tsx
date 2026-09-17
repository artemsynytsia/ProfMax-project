import { useEffect, useRef, useState } from 'react';
import styles from './InspectorPeek.module.css';

// ============================================================
//  InspectorPeek — майстер із лупою розглядає сторінку характеристик
//
//  Той самий чоловічок, що й у Handymancharacter: зелена каска, олівець
//  за нею, ті самі кольори шкіри й куртки. Але це не сцена з дверима, а
//  лише голова, плече й рука з лупою: він ВИЗИРАЄ з-за краю екрана.
//
//  Рух складається з двох шарів:
//    • сам виїзд із краю — переходами CSS (див. модуль стилів), бо це
//      одна властивість і браузер робить її на композиторі;
//    • дрібне життя — циклом rAF: дихання, поводження лупою, зіниця,
//      що бігає по «тексту», відблиск на склі. Саме воно не дає
//      картинці читатися наліпкою.
//
//  Місця обходяться по колу: ліворуч, праворуч, згори — щоб він не
//  визирав двічі з того самого кута поспіль.
// ============================================================

const SPOTS = [
  { side: 'left', style: { top: '20%' } },
  { side: 'right', style: { top: '54%' } },
  { side: 'top', style: { left: '58%' } },
  { side: 'left', style: { top: '64%' } },
  { side: 'top', style: { left: '22%' } },
  { side: 'right', style: { top: '18%' } },
] as const;

/** Скільки він дивиться, поки не сховається. */
const STAY_MS = 3600;
/** Стільки триває сам виїзд назад — має збігатися з transition у стилях. */
const EXIT_MS = 720;
/** Пауза між появами: без неї він мигтить і заважає читати. */
const PAUSE_MS = 3200;

const prefersReducedMotion = () =>
  typeof window !== 'undefined'
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function InspectorPeek() {
  // Починаємо з останнього місця, щоб ПЕРШИМ показати нульове.
  const [index, setIndex] = useState(SPOTS.length - 1);
  const [visible, setVisible] = useState(false);

  const bodyRef = useRef<SVGGElement>(null);
  const glassRef = useRef<SVGGElement>(null);
  const pupilRef = useRef<SVGGElement>(null);
  const glintRef = useRef<SVGPathElement>(null);

  // ── Обхід місць ──
  useEffect(() => {
    if (prefersReducedMotion()) return;

    let hideTimer = 0;
    let moveTimer = 0;
    let showTimer = 0;

    if (visible) {
      hideTimer = window.setTimeout(() => setVisible(false), STAY_MS);
    } else {
      // Спершу даємо йому доїхати за край і аж тоді переставляємо —
      // інакше він стрибав би між кутами на очах.
      moveTimer = window.setTimeout(() => setIndex((i) => (i + 1) % SPOTS.length), EXIT_MS);
      showTimer = window.setTimeout(() => setVisible(true), EXIT_MS + PAUSE_MS);
    }

    return () => {
      window.clearTimeout(hideTimer);
      window.clearTimeout(moveTimer);
      window.clearTimeout(showTimer);
    };
  }, [visible]);

  // ── Дрібне життя ──
  useEffect(() => {
    if (prefersReducedMotion()) return;

    let raf = 0;
    let t = 0;
    const tick = () => {
      t += 0.016;

      if (bodyRef.current) {
        bodyRef.current.style.transform = `translateY(${Math.sin(t * 1.1) * 2.6}px)`;
      }
      if (glassRef.current) {
        // Лупою він ВОДИТЬ: трохи повертає й пересуває, ніби веде нею
        // по рядку. Точка обертання — кисть, а не центр скла.
        const rot = Math.sin(t * 0.85) * 4.5;
        const dx = Math.sin(t * 0.6) * 3.2;
        const dy = Math.cos(t * 0.75) * 2.2;
        glassRef.current.style.transformOrigin = '142px 140px';
        glassRef.current.style.transform = `translate(${dx}px, ${dy}px) rotate(${rot}deg)`;
      }
      if (pupilRef.current) {
        // Зіниця бігає швидше за лупу — саме так очі й читають рядок.
        pupilRef.current.style.transform =
          `translate(${Math.sin(t * 1.6) * 3.6}px, ${Math.cos(t * 1.1) * 2}px)`;
      }
      if (glintRef.current) {
        glintRef.current.style.opacity = String(0.34 + (Math.sin(t * 1.3) + 1) * 0.14);
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const spot = SPOTS[index];

  return (
    <div
      className={`${styles.peek} ${styles[spot.side]} ${visible ? styles.visible : ''}`}
      style={spot.style}
      aria-hidden="true"
    >
      <svg viewBox="0 0 200 230" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <clipPath id="ipLens">
            <circle cx="98" cy="90" r="29" />
          </clipPath>
        </defs>

        <g ref={bodyRef}>
          {/* ── Плече й тулуб ── Нижній край навмисно виходить за кадр:
              людина визирає з-за краю, а не стоїть цілком. */}
          <path
            d="M10 230 V182 C10 160 28 146 52 146 H66 C90 146 106 160 106 182 V230 Z"
            fill="#6a8c40"
          />
          <path d="M58 146 L48 166 L58 172 Z" fill="#5a7832" />
          <path d="M58 146 L68 166 L58 172 Z" fill="#5a7832" />

          {/* Рука до кисті з лупою */}
          <path
            d="M84 176 C108 178 130 164 142 144"
            stroke="#6a8c40"
            strokeWidth="22"
            strokeLinecap="round"
            fill="none"
          />

          {/* Шия */}
          <rect x="52" y="118" width="24" height="30" rx="9" fill="#e8b888" />

          {/* ── Голова ── */}
          <ellipse cx="64" cy="92" rx="40" ry="40" fill="#f0c89a" />
          <ellipse cx="25" cy="97" rx="8" ry="11" fill="#e8b888" />
          <ellipse cx="26" cy="97" rx="4" ry="6" fill="#dda878" opacity="0.5" />

          {/* Каска з олівцем — упізнаваний знак саме цього чоловічка */}
          <path d="M26 84 Q28 44 64 38 Q100 44 102 84 Z" fill="#6a8c40" />
          <rect x="20" y="82" width="88" height="12" rx="6" fill="#5a7832" />
          <ellipse cx="50" cy="58" rx="18" ry="10" fill="#7aa048" opacity="0.45" />
          <g transform="rotate(14 92 52)">
            <rect x="90" y="40" width="5" height="28" rx="2" fill="#f0d040" />
            <polygon points="90,68 95,68 92.5,76" fill="#e8a030" />
            <rect x="90" y="40" width="5" height="6" rx="1" fill="#e87070" />
          </g>

          {/* ── Обличчя ── Праве око не малюємо: його видно крізь скло,
              і саме тому воно там більше за решту. */}
          <path d="M38 78 Q46 72 54 78" stroke="#5a3010" strokeWidth="3" fill="none" strokeLinecap="round" />
          <ellipse cx="48" cy="92" rx="9.5" ry="9.5" fill="white" />
          <circle cx="50" cy="93" r="5.5" fill="#3a2010" />
          <circle cx="52" cy="91" r="2.2" fill="white" />

          <ellipse cx="62" cy="106" rx="5" ry="4.5" fill="#d4a070" />
          <path d="M48 116 Q60 126 72 117" stroke="#b86040" strokeWidth="3" fill="none" strokeLinecap="round" />
          <ellipse cx="34" cy="108" rx="10" ry="7" fill="#e89080" opacity="0.34" />

          {/* ── Лупа ── */}
          <g ref={glassRef}>
            {/* Ручка під склом, щоб кисть накривала її стик */}
            <g transform="rotate(-40 118 112)">
              <rect x="112" y="108" width="13" height="52" rx="6" fill="#8a6a3a" />
              <rect x="112" y="122" width="13" height="16" rx="4" fill="#7a5a2c" />
            </g>

            {/* Скло */}
            <circle cx="98" cy="90" r="29" fill="#cfe4ef" opacity="0.42" />

            {/* Збільшене око — те саме, що й ліворуч, тільки більше:
                через це відразу зрозуміло, що він дивиться КРІЗЬ лупу. */}
            <g clipPath="url(#ipLens)">
              <ellipse cx="98" cy="90" rx="17" ry="17" fill="white" />
              <g ref={pupilRef}>
                <circle cx="99" cy="91" r="9.5" fill="#3a2010" />
                <circle cx="103" cy="87" r="3.4" fill="white" />
              </g>
              <path d="M74 74 Q86 60 102 58" stroke="white" strokeWidth="6" opacity="0.4" fill="none" strokeLinecap="round" />
            </g>

            {/* Обідок */}
            <circle cx="98" cy="90" r="29" fill="none" stroke="#8a6a3a" strokeWidth="7" />
            <circle cx="98" cy="90" r="24.5" fill="none" stroke="#b08a4e" strokeWidth="2" opacity="0.7" />
            <path
              ref={glintRef}
              d="M80 76 Q88 66 100 64"
              stroke="white"
              strokeWidth="5"
              fill="none"
              strokeLinecap="round"
              opacity="0.45"
            />

            {/* Кисть */}
            <ellipse cx="142" cy="140" rx="14" ry="13" fill="#f0c89a" />
            <ellipse cx="132" cy="132" rx="7" ry="5" fill="#f0c89a" transform="rotate(-30 132 132)" />
          </g>
        </g>
      </svg>
    </div>
  );
}

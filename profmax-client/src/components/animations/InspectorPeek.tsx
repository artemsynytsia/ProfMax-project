import { useEffect, useRef, useState } from 'react';
import styles from './InspectorPeek.module.css';

// ============================================================
//  InspectorPeek — майстер із лупою розглядає характеристики
//
//  Той самий чоловічок, що й у Handymancharacter: зелена каска з
//  олівцем, ті самі кольори куртки, шкіри й взуття. Тут він цілий — від
//  каски до черевиків, — бо ВИЛІЗАЄ РІВНО НАПОЛОВИНУ з-за краю: видно
//  півголови, руку з лупою, півкуртки й одну ногу. Саме тому фігура
//  намальована по центру кадру: межа кадру ділить її навпіл.
//
//  Згори він з'являється догори ногами — звисає, а не стоїть на стелі.
//
//  Рух складається з двох шарів:
//    • сам виїзд із краю — переходами CSS (одна властивість, браузер
//      робить її на композиторі);
//    • дрібне життя — циклом rAF: дихання, поводження лупою, зіниця,
//      відблиск на склі. Саме воно не дає картинці читатися наліпкою.
//
//  variant='sheet' — та сама фігура всередині нижнього аркуша на
//  телефоні. Там вона менша й обрізається краями самого аркуша, тож за
//  його межі не виходить.
// ============================================================

type Variant = 'page' | 'sheet';

const PAGE_SPOTS = [
  { side: 'left', style: { top: '24%' } },
  { side: 'right', style: { top: '52%' } },
  // Верхні місця підібрані так, щоб звисаюча голова не накривала ні
  // кнопку «Назад» у лівому куті, ні назву з ціною: він висить у
  // порожній смузі над самим вмістом.
  { side: 'top', style: { left: '26%' } },
  { side: 'left', style: { top: '62%' } },
  { side: 'right', style: { top: '22%' } },
  { side: 'top', style: { left: '70%' } },
] as const;

// В аркуші країв лише два: верх зайнятий пігулкою й хрестиком.
const SHEET_SPOTS = [
  { side: 'left', style: { top: '16%' } },
  { side: 'right', style: { top: '34%' } },
  { side: 'left', style: { top: '46%' } },
  { side: 'right', style: { top: '12%' } },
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

export default function InspectorPeek({ variant = 'page' }: { variant?: Variant }) {
  const spots = variant === 'sheet' ? SHEET_SPOTS : PAGE_SPOTS;

  // Починаємо з останнього місця, щоб ПЕРШИМ показати нульове.
  const [index, setIndex] = useState(spots.length - 1);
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
      moveTimer = window.setTimeout(() => setIndex((i) => (i + 1) % spots.length), EXIT_MS);
      showTimer = window.setTimeout(() => setVisible(true), EXIT_MS + PAUSE_MS);
    }

    return () => {
      window.clearTimeout(hideTimer);
      window.clearTimeout(moveTimer);
      window.clearTimeout(showTimer);
    };
  }, [visible, spots.length]);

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
        glassRef.current.style.transformOrigin = '178px 186px';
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

  const spot = spots[index];
  const lensId = variant === 'sheet' ? 'ipLensSheet' : 'ipLensPage';

  return (
    <div
      className={[
        styles.peek,
        variant === 'sheet' ? styles.inSheet : styles.onPage,
        styles[spot.side],
        visible ? styles.visible : '',
      ].join(' ')}
      style={spot.style}
      aria-hidden="true"
    >
      {/* Кадр 220×360, фігура по центру за шириною: край екрана ріже її
          рівно навпіл. */}
      <svg viewBox="0 0 220 360" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <clipPath id={lensId}>
            <circle cx="144" cy="96" r="29" />
          </clipPath>
        </defs>

        <g ref={bodyRef}>
          {/* ── Ноги ── Малюються першими: куртка має лягати поверх. */}
          <rect x="84" y="250" width="22" height="58" rx="9" fill="#2c3e6a" />
          <rect x="114" y="250" width="22" height="58" rx="9" fill="#2c3e6a" />
          <ellipse cx="93" cy="312" rx="19" ry="10" fill="#18182a" />
          <ellipse cx="125" cy="312" rx="19" ry="10" fill="#18182a" />
          <ellipse cx="89" cy="307" rx="7" ry="3.5" fill="#22223a" opacity="0.5" />
          <ellipse cx="121" cy="307" rx="7" ry="3.5" fill="#22223a" opacity="0.5" />

          {/* ── Куртка ── */}
          <rect x="70" y="152" width="80" height="108" rx="16" fill="#6a8c40" />
          <rect x="105" y="152" width="10" height="108" rx="3" fill="#5a7832" />
          <path d="M110 152 L98 174 L110 182 Z" fill="#5a7832" />
          <path d="M110 152 L122 174 L110 182 Z" fill="#5a7832" />
          <rect x="124" y="188" width="18" height="15" rx="3" fill="#5a7832" />
          <line x1="124" y1="196" x2="142" y2="196" stroke="#4a6828" strokeWidth="1.2" />

          {/* Ліва рука опущена — її видно, коли він визирає цілком */}
          <rect x="52" y="158" width="21" height="62" rx="10" fill="#6a8c40" />
          <ellipse cx="62" cy="224" rx="13" ry="12" fill="#f0c89a" />

          {/* Права рука тягнеться до лупи */}
          <path
            d="M140 176 C160 180 174 180 178 188"
            stroke="#6a8c40"
            strokeWidth="22"
            strokeLinecap="round"
            fill="none"
          />

          {/* Шия */}
          <rect x="98" y="124" width="24" height="32" rx="9" fill="#e8b888" />

          {/* ── Голова ── */}
          <ellipse cx="110" cy="96" rx="40" ry="40" fill="#f0c89a" />
          <ellipse cx="71" cy="101" rx="8" ry="11" fill="#e8b888" />
          <ellipse cx="72" cy="101" rx="4" ry="6" fill="#dda878" opacity="0.5" />

          {/* Каска з олівцем — упізнаваний знак саме цього чоловічка */}
          <path d="M72 88 Q74 48 110 42 Q146 48 148 88 Z" fill="#6a8c40" />
          <rect x="66" y="86" width="88" height="12" rx="6" fill="#5a7832" />
          <ellipse cx="96" cy="62" rx="18" ry="10" fill="#7aa048" opacity="0.45" />
          <g transform="rotate(14 138 56)">
            <rect x="136" y="44" width="5" height="28" rx="2" fill="#f0d040" />
            <polygon points="136,72 141,72 138.5,80" fill="#e8a030" />
            <rect x="136" y="44" width="5" height="6" rx="1" fill="#e87070" />
          </g>

          {/* ── Обличчя ── Праве око не малюємо: його видно крізь скло,
              і саме тому воно там більше за решту. */}
          <path d="M84 82 Q92 76 100 82" stroke="#5a3010" strokeWidth="3" fill="none" strokeLinecap="round" />
          <ellipse cx="94" cy="96" rx="9.5" ry="9.5" fill="white" />
          <circle cx="96" cy="97" r="5.5" fill="#3a2010" />
          <circle cx="98" cy="95" r="2.2" fill="white" />

          <ellipse cx="108" cy="110" rx="5" ry="4.5" fill="#d4a070" />
          <path d="M94 120 Q106 130 118 121" stroke="#b86040" strokeWidth="3" fill="none" strokeLinecap="round" />
          <ellipse cx="80" cy="112" rx="10" ry="7" fill="#e89080" opacity="0.34" />

          {/* ── Лупа ── */}
          <g ref={glassRef}>
            {/* Ручка йде від краю скла РІВНО в кулак — саме через це
                лупа читається як узята в руку, а не приставлена поруч. */}
            <path d="M154 123 L178 186" stroke="#8a6a3a" strokeWidth="13" strokeLinecap="round" fill="none" />
            <path d="M162 143 L172 168" stroke="#7a5a2c" strokeWidth="13" fill="none" />

            <circle cx="144" cy="96" r="29" fill="#cfe4ef" opacity="0.42" />

            {/* Збільшене око — те саме, що й ліворуч, тільки більше:
                через це відразу зрозуміло, що він дивиться КРІЗЬ лупу. */}
            <g clipPath={`url(#${lensId})`}>
              <ellipse cx="144" cy="96" rx="17" ry="17" fill="white" />
              <g ref={pupilRef}>
                <circle cx="145" cy="97" r="9.5" fill="#3a2010" />
                <circle cx="149" cy="93" r="3.4" fill="white" />
              </g>
              <path d="M120 80 Q132 66 148 64" stroke="white" strokeWidth="6" opacity="0.4" fill="none" strokeLinecap="round" />
            </g>

            <circle cx="144" cy="96" r="29" fill="none" stroke="#8a6a3a" strokeWidth="7" />
            <circle cx="144" cy="96" r="24.5" fill="none" stroke="#b08a4e" strokeWidth="2" opacity="0.7" />
            <path
              ref={glintRef}
              d="M126 82 Q134 72 146 70"
              stroke="white"
              strokeWidth="5"
              fill="none"
              strokeLinecap="round"
              opacity="0.45"
            />

            {/* Кисть */}
            <ellipse cx="178" cy="186" rx="14" ry="13" fill="#f0c89a" />
            <ellipse cx="168" cy="178" rx="7" ry="5" fill="#f0c89a" transform="rotate(-30 168 178)" />
          </g>
        </g>
      </svg>
    </div>
  );
}

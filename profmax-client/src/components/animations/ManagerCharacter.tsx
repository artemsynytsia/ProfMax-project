import { useEffect, useRef } from "react";

interface Props { width?: number; height?: number; }

export default function ManagerCharacter({ width = 340, height = 280 }: Props) {
  const bodyRef  = useRef<SVGGElement>(null);
  const rArmRef  = useRef<SVGGElement>(null);
  const steam1Ref = useRef<SVGPathElement>(null);
  const steam2Ref = useRef<SVGPathElement>(null);
  const steam3Ref = useRef<SVGPathElement>(null);
  const bar1Ref = useRef<SVGRectElement>(null);
  const bar2Ref = useRef<SVGRectElement>(null);
  const bar3Ref = useRef<SVGRectElement>(null);
  const bar4Ref = useRef<SVGRectElement>(null);

  useEffect(() => {
    let raf: number;
    let t = 0;
    const tick = () => {
      t += 0.018;

      // Тіло: плавний боб
      if (bodyRef.current) {
        const y = Math.sin(t) * 3.5;
        bodyRef.current.style.transform = `translateY(${y}px)`;
      }
      // Рука з телефоном: невелике похитування
      if (rArmRef.current) {
        const r = Math.sin(t * 1.1) * 3;
        rArmRef.current.style.transform = `rotate(${r}deg)`;
        rArmRef.current.style.transformOrigin = "158px 136px";
      }

      // Пара над чашкою кави: піднімається вгору і зникає, потім знову
      const steamCycle = 2.4;
      [steam1Ref, steam2Ref, steam3Ref].forEach((ref, i) => {
        if (!ref.current) return;
        const phase = ((t * 0.6 + i * 0.8) % steamCycle) / steamCycle; // 0..1
        const riseY = -phase * 16;
        const opacity = Math.sin(phase * Math.PI) * 0.6;
        ref.current.style.transform = `translateY(${riseY}px)`;
        ref.current.style.opacity = String(opacity);
      });

      // Графік аналітики на ноутбуці: стовпчики ростуть/падають, лишаючись в екрані
      const barOrigins: [number, number][] = [
        [260, 164],
        [270, 164],
        [280, 164],
        [290, 164],
      ];
      [bar1Ref, bar2Ref, bar3Ref, bar4Ref].forEach((ref, i) => {
        if (!ref.current) return;
        const scale = 0.55 + (Math.sin(t * 1.3 + i * 1.1) * 0.5 + 0.5) * 0.45;
        const [ox, oy] = barOrigins[i];
        ref.current.style.transform = `scaleY(${scale})`;
        ref.current.style.transformOrigin = `${ox}px ${oy}px`;
      });

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 340 280"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ overflow: "visible" }}
    >
      {/* ═══════ DESK + LAPTOP ═══════ */}
      <rect x="222" y="180" width="106" height="12" rx="3" fill="#bfa06a"/>
      <rect x="228" y="192" width="8" height="60" rx="2" fill="#a3854f"/>
      <rect x="314" y="192" width="8" height="60" rx="2" fill="#a3854f"/>
      <ellipse cx="275" cy="258" rx="52" ry="7" fill="rgba(0,0,0,0.10)"/>

      <rect x="242" y="170" width="66" height="10" rx="3" fill="#3a3a3a"/>
      <rect x="248" y="122" width="54" height="50" rx="4" fill="#242424"/>
      <rect x="252" y="126" width="46" height="42" rx="2" fill="#161d27"/>
      {/* Сітка дашборду, щоб екран читався як аналітика */}
      <line x1="252" y1="140" x2="298" y2="140" stroke="#3a4a5a" strokeWidth="1" opacity="0.5"/>
      <line x1="252" y1="152" x2="298" y2="152" stroke="#3a4a5a" strokeWidth="1" opacity="0.5"/>
      {/* Заголовок міні-панелі */}
      <circle cx="257" cy="131" r="1.6" fill="#5a8a5a"/>
      <line x1="262" y1="131" x2="284" y2="131" stroke="#4a5a6a" strokeWidth="1.4" opacity="0.7"/>

      {/* Аналітика — стовпчики, що ростуть/падають */}
      <rect ref={bar1Ref} x="257" y="140" width="6" height="24" rx="1.5" fill="#C8A96E"/>
      <rect ref={bar2Ref} x="267" y="140" width="6" height="24" rx="1.5" fill="#d9c08a"/>
      <rect ref={bar3Ref} x="277" y="140" width="6" height="24" rx="1.5" fill="#C8A96E"/>
      <rect ref={bar4Ref} x="287" y="140" width="6" height="24" rx="1.5" fill="#d9c08a"/>
      <line x1="256" y1="164" x2="292" y2="164" stroke="#5a7a5f" strokeWidth="1.5" opacity="0.6"/>

      {/* Чашка кави */}
      <rect x="228" y="160" width="16" height="18" rx="3" fill="#e8e6e1"/>
      <path d="M244 166 Q254 171 244 176" stroke="#e8e6e1" strokeWidth="2.5" fill="none"/>
      <ellipse cx="236" cy="160" rx="8" ry="2.5" fill="#c9beac"/>

      {/* Пара над кавою */}
      <path ref={steam1Ref} d="M230 156 Q226 146 231 138 Q235 131 231 124" stroke="#e8e6e1" strokeWidth="2.2" fill="none" strokeLinecap="round"/>
      <path ref={steam2Ref} d="M236 155 Q232 145 237 137 Q241 130 237 122" stroke="#e8e6e1" strokeWidth="2.2" fill="none" strokeLinecap="round"/>
      <path ref={steam3Ref} d="M242 156 Q238 146 243 138 Q247 131 243 124" stroke="#e8e6e1" strokeWidth="2.2" fill="none" strokeLinecap="round"/>

      {/* ── Тека на столі (дві папки, видно квадратну форму й корінець-язичок) ── */}
      <rect x="303" y="157" width="20" height="17" rx="2" fill="#4a6a50"/>
      <rect x="303" y="152" width="9" height="6" rx="1.5" fill="#4a6a50"/>
      <rect x="307" y="163" width="20" height="17" rx="2" fill="#C8A96E"/>
      <rect x="307" y="158" width="9" height="6" rx="1.5" fill="#C8A96E"/>
      <line x1="310" y1="173" x2="324" y2="173" stroke="#a88848" strokeWidth="1" opacity="0.6"/>
      <line x1="310" y1="177" x2="320" y2="177" stroke="#a88848" strokeWidth="1" opacity="0.4"/>

      {/* ═══════ CHARACTER ═══════ */}
      <g ref={bodyRef}>

        {/* Legs */}
        <rect x="100" y="196" width="20" height="46" rx="8" fill="#2c3140"/>
        <rect x="126" y="196" width="20" height="46" rx="8" fill="#2c3140"/>
        {/* Shoes */}
        <ellipse cx="110" cy="244" rx="18" ry="9"  fill="#18182a"/>
        <ellipse cx="136" cy="244" rx="18" ry="9"  fill="#18182a"/>
        <ellipse cx="106" cy="240" rx="7"  ry="3.5" fill="#22223a" opacity="0.5"/>
        <ellipse cx="132" cy="240" rx="7"  ry="3.5" fill="#22223a" opacity="0.5"/>

        {/* Blazer torso */}
        <rect x="88" y="126" width="72" height="76" rx="13" fill="#3a3f52"/>
        {/* Shirt front (V) */}
        <polygon points="119,126 129,126 133,150 124,202 115,150" fill="#f5f0e8"/>
        {/* Tie */}
        <polygon points="121,130 127,130 130,144 124,150 118,144" fill="#C8A96E"/>
        <polygon points="120,150 128,150 132,196 124,202 116,196" fill="#C8A96E"/>
        <line x1="124" y1="152" x2="124" y2="196" stroke="#b89848" strokeWidth="1.2"/>
        {/* Lapels */}
        <polygon points="119,126 100,150 116,158 124,150" fill="#333850"/>
        <polygon points="129,126 148,150 132,158 124,150" fill="#333850"/>
        {/* Chest pocket square */}
        <rect x="139" y="146" width="12" height="8" rx="1.5" fill="#e8e6e1"/>

        {/* Left arm (relaxed) */}
        <rect x="70" y="132" width="20" height="54" rx="9" fill="#3a3f52"/>
        <ellipse cx="80" cy="189" rx="13" ry="12" fill="#f0c89a"/>
        <ellipse cx="68" cy="186" rx="7"  ry="5"  fill="#f0c89a" transform="rotate(-15,68,186)"/>

        {/* Right arm + phone at the ear */}
        <g ref={rArmRef}>
          <rect x="158" y="112" width="20" height="64" rx="9" fill="#3a3f52"/>
          <ellipse cx="172" cy="108" rx="12" ry="11" fill="#f0c89a"/>
          {/* Phone */}
          <rect x="164" y="98" width="16" height="26" rx="6" fill="#242424"/>
          <rect x="167" y="102" width="10" height="14" rx="2" fill="#3B4A3F"/>
        </g>

        {/* Neck */}
        <rect x="115" y="112" width="22" height="20" rx="6" fill="#f0c89a"/>

        {/* HEAD */}
        <ellipse cx="126" cy="90" rx="38" ry="38" fill="#f0c89a"/>
        {/* Ears */}
        <ellipse cx="89"  cy="93" rx="8" ry="11" fill="#e8b888"/>
        <ellipse cx="163" cy="93" rx="8" ry="11" fill="#e8b888"/>
        <ellipse cx="90"  cy="93" rx="4" ry="6"  fill="#dda878" opacity="0.5"/>

        {/* ── Зачіска на бік (щільно до голови) ── */}
        <path d="M92 84
                 Q90 68 97 58
                 Q105 49 120 46
                 Q140 43 152 54
                 Q160 61 158 75
                 Q152 63 141 57
                 Q126 50 111 53
                 Q99 56 95 68
                 Q93 76 92 84 Z" fill="#3a2a1a"/>
        {/* Пасмо-заліза (side-swept fringe) */}
        <path d="M148 48 Q130 50 113 61" stroke="#2a1c10" strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.75"/>
        {/* Проділ / відблиск */}
        <path d="M139 46 Q148 50 154 57" stroke="#5a4530" strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.5"/>
        {/* Скроня — коротше підстрижена */}
        <path d="M92 80 Q92 69 97 61" stroke="#2a1c10" strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.4"/>

        {/* ── FACE ── */}
        <path d="M110 78 Q117 73 124 78" stroke="#5a3010" strokeWidth="3" fill="none" strokeLinecap="round"/>
        <path d="M128 78 Q135 73 142 78" stroke="#5a3010" strokeWidth="3" fill="none" strokeLinecap="round"/>

        <ellipse cx="116" cy="91" rx="10" ry="10" fill="white"/>
        <ellipse cx="136" cy="91" rx="10" ry="10" fill="white"/>
        <circle cx="117" cy="92" r="6"  fill="#3a2010"/>
        <circle cx="137" cy="92" r="6"  fill="#3a2010"/>
        <circle cx="119" cy="90" r="2.5" fill="white"/>
        <circle cx="139" cy="90" r="2.5" fill="white"/>

        <ellipse cx="126" cy="103" rx="5" ry="4.5" fill="#d4a070"/>
        <circle cx="123" cy="104" r="1.8" fill="#c09060" opacity="0.6"/>
        <circle cx="129" cy="104" r="1.8" fill="#c09060" opacity="0.6"/>

        <path d="M112 112 Q126 124 140 112" stroke="#b86040" strokeWidth="3" fill="none" strokeLinecap="round"/>

        <ellipse cx="101" cy="106" rx="10" ry="7" fill="#e89080" opacity="0.36"/>
        <ellipse cx="151" cy="106" rx="10" ry="7" fill="#e89080" opacity="0.36"/>

      </g>

      {/* Character shadow */}
      <ellipse cx="123" cy="256" rx="54" ry="8" fill="rgba(0,0,0,0.09)"/>
    </svg>
  );
}

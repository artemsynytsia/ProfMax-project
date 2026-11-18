import { useEffect, useRef } from "react";

interface Props { width?: number; height?: number; }

export default function HandymanCharacter({ width = 340, height = 280 }: Props) {
  const bodyRef   = useRef<SVGGElement>(null);
  const drillRef  = useRef<SVGGElement>(null);
  const rArmRef   = useRef<SVGGElement>(null);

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
      // Дриль: вібрація
      if (drillRef.current) {
        const dx = Math.sin(t * 9) * 1.2;
        const dy = Math.cos(t * 9) * 0.8;
        drillRef.current.style.transform = `translate(${dx}px,${dy}px)`;
      }
      // Рука з дрилем: невелике обертання
      if (rArmRef.current) {
        const r = Math.sin(t * 1.1) * 4;
        rArmRef.current.style.transform = `rotate(${r}deg)`;
        rArmRef.current.style.transformOrigin = "158px 136px";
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
      viewBox="0 0 340 280"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ overflow: "visible" }}
    >
      {/* ═══════ DOOR ═══════ */}
      {/* Door frame */}
      <rect x="228" y="22" width="14" height="230" rx="3" fill="#bfa06a"/>
      <rect x="310" y="22" width="14" height="230" rx="3" fill="#bfa06a"/>
      <rect x="228" y="22" width="96" height="14" rx="3" fill="#bfa06a"/>
      {/* Door slab */}
      <rect x="242" y="36" width="68" height="216" rx="3" fill="#cdb07a"/>
      {/* Panel top */}
      <rect x="250" y="44" width="52" height="76" rx="4" fill="#c0a46a"/>
      <rect x="254" y="48" width="44" height="68" rx="3" fill="#cdb07a" opacity="0.45"/>
      {/* Panel bottom */}
      <rect x="250" y="130" width="52" height="108" rx="4" fill="#c0a46a"/>
      <rect x="254" y="134" width="44" height="100" rx="3" fill="#cdb07a" opacity="0.45"/>
      {/* Knob */}
      <circle cx="244" cy="200" r="6" fill="#b89040"/>
      <circle cx="244" cy="200" r="3.5" fill="#d4aa58"/>
      <rect x="238" y="193" width="6" height="16" rx="2" fill="#a87c30"/>
      {/* Hinges */}
      <rect x="306" y="55" width="8" height="20" rx="2" fill="#9a7830"/>
      <rect x="306" y="185" width="8" height="20" rx="2" fill="#9a7830"/>
      {/* Key hole */}
      <circle cx="270" cy="170" r="5" fill="#a07828"/>
      <rect x="268" y="170" width="4" height="7" rx="2" fill="#a07828"/>
      {/* Wall indent light */}
      <rect x="242" y="36" width="68" height="216" rx="3" fill="white" opacity="0.06"/>
      {/* Door shadow bottom */}
      <ellipse cx="276" cy="258" rx="52" ry="7" fill="rgba(0,0,0,0.10)"/>

      {/* ═══════ TOOLBOX ═══════ */}
      <rect x="50" y="192" width="72" height="46" rx="6" fill="#d4843a"/>
      <rect x="50" y="192" width="72" height="10" rx="5" fill="#b86820"/>
      <path d="M72 192 Q86 178 100 192" stroke="#8a4e18" strokeWidth="4" fill="none" strokeLinecap="round"/>
      <rect x="78" y="195" width="16" height="8" rx="3" fill="#e0a040"/>
      <circle cx="57"  cy="222" r="3" fill="#b86820"/>
      <circle cx="115" cy="222" r="3" fill="#b86820"/>
      <line x1="50" y1="205" x2="122" y2="205" stroke="#b86820" strokeWidth="1.5" opacity="0.6"/>

      {/* ═══════ CHARACTER ═══════ */}
      <g ref={bodyRef}>

        {/* Legs */}
        <rect x="100" y="196" width="20" height="46" rx="8" fill="#2c3e6a"/>
        <rect x="126" y="196" width="20" height="46" rx="8" fill="#2c3e6a"/>
        {/* Shoes */}
        <ellipse cx="110" cy="244" rx="18" ry="9"  fill="#18182a"/>
        <ellipse cx="136" cy="244" rx="18" ry="9"  fill="#18182a"/>
        <ellipse cx="106" cy="240" rx="7"  ry="3.5" fill="#22223a" opacity="0.5"/>
        <ellipse cx="132" cy="240" rx="7"  ry="3.5" fill="#22223a" opacity="0.5"/>

        {/* Jacket torso */}
        <rect x="88" y="126" width="72" height="76" rx="13" fill="#6a8c40"/>
        {/* Jacket center stripe */}
        <rect x="119" y="126" width="10" height="76" rx="3" fill="#5a7832"/>
        {/* Collar */}
        <polygon points="124,126 114,144 124,150" fill="#5a7832"/>
        <polygon points="124,126 134,144 124,150" fill="#5a7832"/>
        {/* Chest pocket */}
        <rect x="136" y="148" width="18" height="15" rx="3" fill="#5a7832"/>
        <line x1="136" y1="156" x2="154" y2="156" stroke="#4a6828" strokeWidth="1.2"/>

        {/* Left arm (down, relaxed) */}
        <rect x="70" y="132" width="20" height="54" rx="9" fill="#6a8c40"/>
        {/* Left hand */}
        <ellipse cx="80" cy="189" rx="13" ry="12" fill="#f0c89a"/>
        <ellipse cx="68" cy="186" rx="7"  ry="5"  fill="#f0c89a" transform="rotate(-15,68,186)"/>

        {/* Right arm + drill */}
        <g ref={rArmRef}>
          <rect x="158" y="130" width="20" height="46" rx="9" fill="#6a8c40"/>
          <ellipse cx="168" cy="179" rx="13" ry="12" fill="#f0c89a"/>

          {/* DRILL */}
          <g ref={drillRef}>
            {/* Body barrel */}
            <rect x="162" y="156" width="68" height="24" rx="9" fill="#242424"/>
            {/* Chuck ring */}
            <rect x="210" y="160" width="14" height="16" rx="4" fill="#3a3a3a"/>
            {/* Chuck nose */}
            <rect x="224" y="163" width="10" height="10" rx="3" fill="#555"/>
            {/* Drill bit */}
            <rect x="234" y="165" width="30" height="5" rx="2.5" fill="#888"/>
            <polygon points="264,165 268,167.5 264,170" fill="#aaa"/>
            {/* Grip handle */}
            <rect x="172" y="175" width="22" height="32" rx="8" fill="#1a1a1a"/>
            {/* Grip lines */}
            <line x1="176" y1="182" x2="190" y2="182" stroke="#333" strokeWidth="1.8"/>
            <line x1="176" y1="188" x2="190" y2="188" stroke="#333" strokeWidth="1.8"/>
            <line x1="176" y1="194" x2="190" y2="194" stroke="#333" strokeWidth="1.8"/>
            {/* Trigger */}
            <rect x="176" y="198" width="12" height="7" rx="3" fill="#c03030"/>
            {/* Vent */}
            <line x1="166" y1="161" x2="166" y2="176" stroke="#3a3a3a" strokeWidth="1.8"/>
            <line x1="172" y1="161" x2="172" y2="176" stroke="#3a3a3a" strokeWidth="1.8"/>
            {/* Battery */}
            <rect x="170" y="204" width="26" height="9" rx="4" fill="#2a2a2a"/>
          </g>
        </g>

        {/* Neck */}
        <rect x="115" y="112" width="22" height="20" rx="6" fill="#f0c89a"/>

        {/* HEAD */}
        <ellipse cx="126" cy="90" rx="38" ry="38" fill="#f0c89a"/>
        {/* Ears */}
        <ellipse cx="89"  cy="93" rx="8" ry="11" fill="#e8b888"/>
        <ellipse cx="163" cy="93" rx="8" ry="11" fill="#e8b888"/>
        <ellipse cx="90"  cy="93" rx="4" ry="6"  fill="#dda878" opacity="0.5"/>

        {/* ── HELMET ── */}
        <path d="M92 84 Q94 48 126 42 Q158 48 160 84 Z" fill="#6a8c40"/>
        <rect x="86" y="82" width="80" height="12" rx="6" fill="#5a7832"/>
        {/* helmet highlight */}
        <ellipse cx="115" cy="60" rx="18" ry="10" fill="#7aa048" opacity="0.45"/>
        {/* Pencil */}
        <rect x="152" y="44" width="5" height="30" rx="2" fill="#f0d040" transform="rotate(16,154,56)"/>
        <polygon points="152,73 157,73 154.5,81" fill="#e8a030" transform="rotate(16,154,56)"/>
        <rect x="152" y="44" width="5" height="6" rx="1" fill="#e87070" transform="rotate(16,154,56)"/>
        <rect x="152" y="49" width="5" height="2" fill="#ccc" transform="rotate(16,154,56)"/>

        {/* ── FACE ── */}
        {/* Brows */}
        <path d="M110 78 Q117 73 124 78" stroke="#5a3010" strokeWidth="3" fill="none" strokeLinecap="round"/>
        <path d="M128 78 Q135 73 142 78" stroke="#5a3010" strokeWidth="3" fill="none" strokeLinecap="round"/>

        {/* Eyes */}
        <ellipse cx="116" cy="91" rx="10" ry="10" fill="white"/>
        <ellipse cx="136" cy="91" rx="10" ry="10" fill="white"/>
        <circle cx="117" cy="92" r="6"  fill="#3a2010"/>
        <circle cx="137" cy="92" r="6"  fill="#3a2010"/>
        <circle cx="119" cy="90" r="2.5" fill="white"/>
        <circle cx="139" cy="90" r="2.5" fill="white"/>

        {/* Nose */}
        <ellipse cx="126" cy="103" rx="5" ry="4.5" fill="#d4a070"/>
        <circle cx="123" cy="104" r="1.8" fill="#c09060" opacity="0.6"/>
        <circle cx="129" cy="104" r="1.8" fill="#c09060" opacity="0.6"/>

        {/* Smile */}
        <path d="M112 112 Q126 124 140 112" stroke="#b86040" strokeWidth="3" fill="none" strokeLinecap="round"/>

        {/* Cheeks */}
        <ellipse cx="101" cy="106" rx="10" ry="7" fill="#e89080" opacity="0.36"/>
        <ellipse cx="151" cy="106" rx="10" ry="7" fill="#e89080" opacity="0.36"/>

      </g>

      {/* Character shadow */}
      <ellipse cx="123" cy="256" rx="54" ry="8" fill="rgba(0,0,0,0.09)"/>
    </svg>
  );
}
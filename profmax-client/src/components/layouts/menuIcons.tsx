import type { SVGProps } from 'react';

// ============================================================
//  menuIcons — значки бічного меню однієї ваги
//
//  Значки розділів у проєкті намальовані по-різному: двері й вікна —
//  лініями, ролети, сітки й ручки — залитими контурами, у кожного свій
//  viewBox і своя товщина. У вкладках каталогу це було непомітно, а в
//  меню, де вони стоять стовпчиком один під одним, одні виглядали
//  жирними, інші — ледь видимими.
//
//  Тут той самий набір, намальований наново: один кадр 24×24, лише
//  лінії, currentColor. Товщину задає CSS меню (vector-effect:
//  non-scaling-stroke), тож вона однакова в пікселях і для цих значків,
//  і для лупи з дзвіночком поруч.
// ============================================================

type IconProps = SVGProps<SVGSVGElement>;

const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

export function DoorsLine(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M6.5 21V4.5A1.5 1.5 0 0 1 8 3h8a1.5 1.5 0 0 1 1.5 1.5V21" />
      <path d="M4 21h16" />
      <path d="M14.5 12.5h.01" />
    </svg>
  );
}

export function WindowsLine(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="4.5" y="3" width="15" height="18" rx="1.5" />
      <path d="M12 3v18" />
      <path d="M4.5 12h15" />
    </svg>
  );
}

export function ShuttersLine(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="3.5" y="3" width="17" height="3.5" rx="1" />
      <path d="M5.5 6.5V21" />
      <path d="M18.5 6.5V21" />
      <path d="M5.5 10.5h13" />
      <path d="M5.5 14h13" />
      <path d="M5.5 17.5h13" />
    </svg>
  );
}

export function NetsLine(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="4.5" y="3" width="15" height="18" rx="1.5" />
      <path d="M4.5 9h15" />
      <path d="M4.5 15h15" />
      <path d="M9.5 3v18" />
      <path d="M14.5 3v18" />
    </svg>
  );
}

export function HandlesLine(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="5" y="3" width="5.5" height="18" rx="2.75" />
      <path d="M7.75 9.5H19" />
      <path d="M7.75 15v2" />
    </svg>
  );
}

export function WindowsillsLine(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="5" y="3" width="14" height="13" rx="1.5" />
      <path d="M12 3v13" />
      <path d="M5 9.5h14" />
      <path d="M2.5 17.5h19v3h-19z" />
    </svg>
  );
}

export function BellLine(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M6 10a6 6 0 1 1 12 0c0 4.5 1.5 6.5 2.5 7.5h-17C4.5 16.5 6 14.5 6 10Z" />
      <path d="M10 20.5a2 2 0 0 0 4 0" />
    </svg>
  );
}


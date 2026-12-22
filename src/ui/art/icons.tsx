import type { ReactNode, SVGProps } from 'react';
import type { Role } from '../../logic';

type P = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 32, children, viewBox = '0 0 64 64', ...rest }: P & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox={viewBox} aria-hidden="true" focusable="false" {...rest}>
      {children}
    </svg>
  );
}

/** Testa di lupo frontale, stile xilografia. */
export function WolfIcon(p: P) {
  return (
    <Svg {...p}>
      <path
        fill="currentColor"
        d="M32 58 L22 48 L15 34 L11 8 L23 19 L28 17 L32 19 L36 17 L41 19 L53 8 L49 34 L42 48 Z"
      />
      <path fill="var(--icon-cut, #0b1430)" d="M19 30 L27 33 L25 36 Z M45 30 L37 33 L39 36 Z" />
      <path fill="var(--icon-cut, #0b1430)" d="M28 46 L32 50 L36 46 L32 44 Z" />
      <path fill="var(--icon-cut, #0b1430)" opacity=".55" d="M17 14 L22 21 L19 22 Z M47 14 L42 21 L45 22 Z" />
    </Svg>
  );
}

/** Occhio con mezzaluna: il veggente. */
export function SeerIcon(p: P) {
  return (
    <Svg {...p}>
      <g stroke="currentColor" strokeWidth="3" strokeLinecap="round" fill="none">
        <path d="M6 32 Q32 8 58 32 Q32 56 6 32 Z" />
        <path d="M32 6 V12 M14 12 L18 17 M50 12 L46 17 M32 52 V58" />
      </g>
      <circle cx="32" cy="32" r="11" fill="currentColor" />
      <path d="M36 25 A8 8 0 1 0 36 39 A6 6 0 1 1 36 25 Z" fill="var(--icon-cut, #0b1430)" />
    </Svg>
  );
}

/** Cucciolo di lupo: testa tonda, orecchie grandi. */
export function LupettoIcon(p: P) {
  return (
    <Svg {...p}>
      <path fill="currentColor" d="M14 30 L10 8 L26 20 Z M50 30 L54 8 L38 20 Z" />
      <circle cx="32" cy="35" r="19" fill="currentColor" />
      <ellipse cx="32" cy="44" rx="9" ry="7" fill="var(--icon-cut, #0b1430)" opacity=".35" />
      <circle cx="24" cy="32" r="3.2" fill="var(--icon-cut, #0b1430)" />
      <circle cx="40" cy="32" r="3.2" fill="var(--icon-cut, #0b1430)" />
      <path d="M29 41 L35 41 L32 45 Z" fill="var(--icon-cut, #0b1430)" />
    </Svg>
  );
}

/** Scudo con stella: il tenente. */
export function TenenteIcon(p: P) {
  return (
    <Svg {...p}>
      <path fill="currentColor" d="M32 4 L54 12 V30 C54 44 44 54 32 60 C20 54 10 44 10 30 V12 Z" />
      <path
        fill="var(--icon-cut, #0b1430)"
        d="M32 18 L35.5 27 L45 27.5 L37.6 33.3 L40.2 42.5 L32 37.2 L23.8 42.5 L26.4 33.3 L19 27.5 L28.5 27 Z"
      />
    </Svg>
  );
}

/** Casa con finestra accesa: il cittadino. */
export function CittadinoIcon(p: P) {
  return (
    <Svg {...p}>
      <path fill="currentColor" d="M8 30 L32 9 L56 30 L51 30 L51 57 L13 57 L13 30 Z" />
      <rect x="27" y="40" width="10" height="17" rx="5" fill="var(--icon-cut, #0b1430)" />
      <rect x="18" y="33" width="7" height="7" fill="var(--icon-window, #ffcf6b)" />
      <rect x="39" y="33" width="7" height="7" fill="var(--icon-window, #ffcf6b)" />
      <rect x="42" y="12" width="6" height="12" fill="currentColor" />
    </Svg>
  );
}

/** Gufo frontale con i ciuffi: il gufo. */
export function GufoIcon(p: P) {
  return (
    <Svg {...p}>
      <path fill="currentColor" d="M14 10 L24 20 Q32 16 40 20 L50 10 L50 40 Q50 58 32 60 Q14 58 14 40 Z" />
      <circle cx="24" cy="30" r="8" fill="var(--icon-cut, #0b1430)" />
      <circle cx="40" cy="30" r="8" fill="var(--icon-cut, #0b1430)" />
      <circle cx="24" cy="30" r="3.5" fill="currentColor" />
      <circle cx="40" cy="30" r="3.5" fill="currentColor" />
      <path d="M29 38 L35 38 L32 45 Z" fill="var(--icon-cut, #0b1430)" />
      <path d="M22 50 L26 47 L30 50 M34 50 L38 47 L42 50" stroke="var(--icon-cut, #0b1430)" strokeWidth="2" fill="none" opacity=".6" />
    </Svg>
  );
}

/** Criceto tondo con le guance piene e i dentini aguzzi: il criceto mannaro. */
export function CricetoIcon(p: P) {
  return (
    <Svg {...p}>
      <circle cx="17" cy="16" r="7" fill="currentColor" />
      <circle cx="47" cy="16" r="7" fill="currentColor" />
      <ellipse cx="32" cy="36" rx="24" ry="22" fill="currentColor" />
      <circle cx="17" cy="16" r="3" fill="var(--icon-cut, #0b1430)" opacity=".45" />
      <circle cx="47" cy="16" r="3" fill="var(--icon-cut, #0b1430)" opacity=".45" />
      <path d="M19 30 L28 33 L20 35 Z M45 30 L36 33 L44 35 Z" fill="var(--icon-cut, #0b1430)" />
      <ellipse cx="32" cy="41" rx="3" ry="2.2" fill="var(--icon-cut, #0b1430)" />
      <path d="M26 46 L29 53 L31 47 Z M38 46 L35 53 L33 47 Z" fill="var(--icon-cut, #0b1430)" />
    </Svg>
  );
}

/** Candela con uno spirito: il medium. */
export function MediumIcon(p: P) {
  return (
    <Svg {...p}>
      <path fill="currentColor" d="M12 56 V28 Q12 6 32 6 Q52 6 52 28 V56 L45 49 L38.5 57 L32 49 L25.5 57 L19 49 Z" />
      <ellipse cx="24" cy="27" rx="4.5" ry="6" fill="var(--icon-cut, #0b1430)" />
      <ellipse cx="40" cy="27" rx="4.5" ry="6" fill="var(--icon-cut, #0b1430)" />
      <ellipse cx="32" cy="40" rx="4" ry="3" fill="var(--icon-cut, #0b1430)" />
    </Svg>
  );
}

/** Rosa: la puttana. */
export function PuttanaIcon(p: P) {
  return (
    <Svg {...p}>
      <circle cx="32" cy="22" r="17" fill="currentColor" />
      <path d="M32 13 Q42 14 40 24 Q36 32 27 28 Q22 22 28 18 Q34 17 34 22" fill="none" stroke="var(--icon-cut, #0b1430)" strokeWidth="3" strokeLinecap="round" />
      <path d="M32 38 V60" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <path d="M32 54 Q32 42 48 42 Q47 54 32 54 Z M32 50 Q30 41 17 43 Q20 52 32 50 Z" fill="currentColor" />
    </Svg>
  );
}

/** Volto con le corna: l'indemoniato. */
export function IndemoniatoIcon(p: P) {
  return (
    <Svg {...p}>
      <path fill="currentColor" d="M10 4 Q12 18 22 20 Q32 14 42 20 Q52 18 54 4 Q62 20 50 30 Q52 54 32 61 Q12 54 14 30 Q2 20 10 4 Z" />
      <path d="M20 31 L30 36 L21 39 Z M44 31 L34 36 L43 39 Z" fill="var(--icon-cut, #0b1430)" />
      <path d="M22 46 Q32 54 42 46 L38 47 L36 51 L33 48 L31 48 L28 51 L26 47 Z" fill="var(--icon-cut, #0b1430)" />
    </Svg>
  );
}

/** Due maschere sovrapposte: il mitomane. */
export function MitomaneIcon(p: P) {
  return (
    <Svg {...p}>
      <path fill="currentColor" opacity=".55" d="M30 20 Q46 14 61 20 Q63 46 47 57 Q36 50 32 38 Z" />
      <path fill="currentColor" d="M3 9 Q20 2 38 9 Q41 38 21 49 Q1 38 3 9 Z" />
      <path d="M10 21 Q15 17 18 22 M24 22 Q28 17 32 21" stroke="var(--icon-cut, #0b1430)" strokeWidth="3.4" fill="none" strokeLinecap="round" />
      <path d="M12 31 Q21 41 31 31 Q21 35 12 31 Z" fill="var(--icon-cut, #0b1430)" />
    </Svg>
  );
}

export function RoleIcon({ role, ...p }: P & { role: Role }) {
  switch (role) {
    case 'lupo':
      return <WolfIcon {...p} />;
    case 'veggente':
      return <SeerIcon {...p} />;
    case 'lupetto':
      return <LupettoIcon {...p} />;
    case 'tenente':
      return <TenenteIcon {...p} />;
    case 'gufo':
      return <GufoIcon {...p} />;
    case 'criceto':
      return <CricetoIcon {...p} />;
    case 'medium':
      return <MediumIcon {...p} />;
    case 'puttana':
      return <PuttanaIcon {...p} />;
    case 'indemoniato':
      return <IndemoniatoIcon {...p} />;
    case 'mitomane':
      return <MitomaneIcon {...p} />;
    case 'cittadino':
      return <CittadinoIcon {...p} />;
  }
}

/** Moneta con rosetta a otto petali. */
export function CoinIcon(p: P) {
  const petals = Array.from({ length: 8 }, (_, i) => i * 45);
  return (
    <Svg {...p}>
      <circle cx="32" cy="32" r="29" fill="#b8832b" />
      <circle cx="32" cy="32" r="26" fill="#f2c14e" />
      <circle cx="32" cy="32" r="21" fill="none" stroke="#b8832b" strokeWidth="2" strokeDasharray="3 3" />
      <g fill="#c9471f">
        {petals.map((a) => (
          <ellipse key={a} cx="32" cy="21" rx="4" ry="8" transform={`rotate(${a} 32 32)`} />
        ))}
      </g>
      <circle cx="32" cy="32" r="6" fill="#2f6b3a" />
      <circle cx="32" cy="32" r="2.5" fill="#f2c14e" />
    </Svg>
  );
}

export function CoinSlot(p: P) {
  return (
    <Svg {...p}>
      <circle cx="32" cy="32" r="27" fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray="5 5" opacity=".55" />
    </Svg>
  );
}

export function BracciaIcon(p: P) {
  return (
    <Svg {...p}>
      <g stroke="currentColor" strokeWidth="9" strokeLinecap="round">
        <path d="M14 16 L50 48" />
        <path d="M50 16 L14 48" />
      </g>
      <circle cx="14" cy="16" r="6" fill="currentColor" />
      <circle cx="50" cy="16" r="6" fill="currentColor" />
    </Svg>
  );
}

export function PawIcon(p: P) {
  return (
    <Svg {...p}>
      <g fill="currentColor">
        <ellipse cx="32" cy="42" rx="13" ry="11" />
        <ellipse cx="15" cy="28" rx="5.5" ry="7" transform="rotate(-20 15 28)" />
        <ellipse cx="25" cy="17" rx="5.5" ry="7.5" />
        <ellipse cx="39" cy="17" rx="5.5" ry="7.5" />
        <ellipse cx="49" cy="28" rx="5.5" ry="7" transform="rotate(20 49 28)" />
      </g>
    </Svg>
  );
}

export function DoubleEyeIcon(p: P) {
  return (
    <Svg {...p}>
      <g stroke="currentColor" strokeWidth="3.5" fill="none">
        <path d="M3 26 Q18 10 33 26 Q18 42 3 26 Z" />
        <path d="M31 38 Q46 22 61 38 Q46 54 31 38 Z" />
      </g>
      <circle cx="18" cy="26" r="5.5" fill="currentColor" />
      <circle cx="46" cy="38" r="5.5" fill="currentColor" />
    </Svg>
  );
}

/** Labbra chiuse con un dito davanti: "zitto!". */
export function SilenceIcon(p: P) {
  return (
    <Svg {...p}>
      <path
        d="M8 36 Q20 26 32 31 Q44 26 56 36 Q44 48 32 46 Q20 48 8 36 Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path d="M10 36 H54" stroke="currentColor" strokeWidth="3" />
      <rect x="27" y="6" width="10" height="52" rx="5" fill="currentColor" />
    </Svg>
  );
}

export function MoonIcon(p: P) {
  return (
    <Svg {...p}>
      <path fill="currentColor" d="M40 6 A27 27 0 1 0 58 44 A22 22 0 1 1 40 6 Z" />
    </Svg>
  );
}

export function SunIcon(p: P) {
  const rays = Array.from({ length: 12 }, (_, i) => i * 30);
  return (
    <Svg {...p}>
      <g stroke="currentColor" strokeWidth="4" strokeLinecap="round">
        {rays.map((a) => (
          <path key={a} d="M32 4 V11" transform={`rotate(${a} 32 32)`} />
        ))}
      </g>
      <circle cx="32" cy="32" r="14" fill="currentColor" />
    </Svg>
  );
}

export function CardsIcon(p: P) {
  return (
    <Svg {...p}>
      <rect x="8" y="12" width="28" height="42" rx="4" fill="none" stroke="currentColor" strokeWidth="4" transform="rotate(-10 22 33)" />
      <rect x="28" y="10" width="28" height="42" rx="4" fill="currentColor" transform="rotate(8 42 31)" />
    </Svg>
  );
}

export function ScrollIcon(p: P) {
  return (
    <Svg {...p}>
      <path d="M16 8 H48 V52 A6 6 0 0 1 42 58 H14 A6 6 0 0 1 8 52 V46 H16 Z" fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" />
      <path d="M24 20 H40 M24 30 H40 M24 40 H36" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </Svg>
  );
}

export function BookIcon(p: P) {
  return (
    <Svg {...p}>
      <path d="M32 14 C24 8 14 8 6 10 V52 C14 50 24 50 32 56 C40 50 50 50 58 52 V10 C50 8 40 8 32 14 Z" fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" />
      <path d="M32 14 V56" stroke="currentColor" strokeWidth="4" />
    </Svg>
  );
}

export function ChartIcon(p: P) {
  return (
    <Svg {...p}>
      <path d="M8 56 H58" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <rect x="12" y="32" width="10" height="20" rx="2" fill="currentColor" />
      <rect x="28" y="18" width="10" height="34" rx="2" fill="currentColor" />
      <rect x="44" y="8" width="10" height="44" rx="2" fill="currentColor" />
    </Svg>
  );
}

export function GearIcon(p: P) {
  const teeth = Array.from({ length: 8 }, (_, i) => i * 45);
  return (
    <Svg {...p}>
      <g fill="currentColor">
        {teeth.map((a) => (
          <rect key={a} x="27" y="4" width="10" height="12" rx="2" transform={`rotate(${a} 32 32)`} />
        ))}
      </g>
      <circle cx="32" cy="32" r="18" fill="currentColor" />
      <circle cx="32" cy="32" r="8" fill="var(--icon-cut, #0b1430)" />
    </Svg>
  );
}

export function EyeOffIcon(p: P) {
  return (
    <Svg {...p}>
      <g stroke="currentColor" strokeWidth="4" fill="none" strokeLinecap="round">
        <path d="M6 32 Q32 8 58 32 Q32 56 6 32 Z" />
        <circle cx="32" cy="32" r="8" />
        <path d="M10 56 L54 8" />
      </g>
    </Svg>
  );
}

export function UndoIcon(p: P) {
  return (
    <Svg {...p}>
      <path d="M22 14 L8 28 L22 42" stroke="currentColor" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 28 H38 A16 16 0 0 1 38 60 H28" stroke="currentColor" strokeWidth="5" fill="none" strokeLinecap="round" />
    </Svg>
  );
}

export function SkullIcon(p: P) {
  return (
    <Svg {...p}>
      <path fill="currentColor" d="M32 6 C18 6 10 16 10 28 C10 36 14 41 18 43 V52 H46 V43 C50 41 54 36 54 28 C54 16 46 6 32 6 Z" />
      <circle cx="23" cy="29" r="6" fill="var(--icon-cut, #0b1430)" />
      <circle cx="41" cy="29" r="6" fill="var(--icon-cut, #0b1430)" />
      <path d="M32 36 L28 42 H36 Z" fill="var(--icon-cut, #0b1430)" />
      <path d="M26 52 V58 M32 52 V58 M38 52 V58" stroke="currentColor" strokeWidth="4" />
    </Svg>
  );
}

/** Pollice su (o giù con down): il segno da fare a lupetto e veggente. */
export function ThumbIcon({ down = false, ...p }: P & { down?: boolean }) {
  return (
    <Svg {...p}>
      <g transform={down ? 'rotate(180 32 32)' : undefined}>
        <rect x="6" y="28" width="12" height="28" rx="3" fill="currentColor" />
        <path
          d="M22 30 L31 11 Q34 5 39 8 Q43 11 41 19 L39 25 H52 Q59 25 58 32 L55 49 Q54 56 47 56 H22 Z"
          fill="currentColor"
        />
      </g>
    </Svg>
  );
}

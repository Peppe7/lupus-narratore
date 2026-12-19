import { memo } from 'react';

/** Pseudo-casuale deterministico per posizionare le stelle sempre allo stesso modo. */
function seeded(n: number) {
  let s = 1234567;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    s = (s * 16807) % 2147483647;
    out.push(s / 2147483647);
  }
  return out;
}

const R = seeded(240);
const STARS = Array.from({ length: 70 }, (_, i) => ({
  x: R[i * 3] * 400,
  y: R[i * 3 + 1] * 330,
  r: 0.4 + R[i * 3 + 2] * 1.3,
  d: (R[i * 3 + 2] * 4).toFixed(2),
}));

interface House {
  x: number;
  w: number;
  h: number;
  roof: number;
  win: boolean;
}

const HOUSES: House[] = [
  { x: 0, w: 46, h: 46, roof: 20, win: true },
  { x: 40, w: 38, h: 62, roof: 18, win: false },
  { x: 74, w: 52, h: 40, roof: 24, win: true },
  { x: 180, w: 44, h: 52, roof: 20, win: true },
  { x: 218, w: 56, h: 36, roof: 22, win: false },
  { x: 268, w: 40, h: 58, roof: 18, win: true },
  { x: 302, w: 50, h: 44, roof: 24, win: true },
  { x: 348, w: 52, h: 54, roof: 20, win: false },
];

/** Profilo del villaggio: case, campanile, mura. Il colore viene da currentColor. */
export const Village = memo(function Village({ className }: { className?: string }) {
  const base = 160;
  return (
    <svg className={className} viewBox="0 0 400 160" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <path d="M0 130 Q100 112 200 124 T400 118 V160 H0 Z" fill="currentColor" opacity=".55" />
      <g fill="currentColor">
        {HOUSES.map((h, i) => (
          <path
            key={i}
            d={`M${h.x} ${base} V${base - h.h} L${h.x + h.w / 2} ${base - h.h - h.roof} L${h.x + h.w} ${base - h.h} V${base} Z`}
          />
        ))}
        {/* campanile */}
        <path d="M126 160 V70 L134 62 V40 L141 22 L148 40 V62 L156 70 V160 Z" />
        <rect x="139.5" y="10" width="3" height="14" />
        <rect x="136" y="14" width="10" height="3" />
        {/* torre merlata */}
        <path d="M156 160 V92 H160 V86 H166 V92 H170 V86 H176 V92 H180 V160 Z" />
      </g>
      <g className="village-windows">
        {HOUSES.filter((h) => h.win).map((h, i) => (
          <rect key={i} x={h.x + h.w / 2 - 4} y={base - h.h + 12} width="8" height="10" rx="1" />
        ))}
        <path d="M138 50 a3 3 0 0 1 6 0 v8 h-6 Z" />
        <rect x="163" y="104" width="6" height="9" rx="1" />
      </g>
    </svg>
  );
});

/**
 * Cielo animato dietro all'app: due strati (notte e giorno) che si dissolvono l'uno nell'altro.
 * La luna tramonta e il sole sorge con la transizione.
 */
export const Sky = memo(function Sky({ mode }: { mode: 'notte' | 'giorno' | 'sangue' }) {
  return (
    <div className={`sky sky-${mode}`} aria-hidden="true">
      <div className="sky-layer sky-night-layer">
        <svg className="stars" viewBox="0 0 400 330" preserveAspectRatio="xMidYMin slice">
          {STARS.map((s, i) => (
            <circle key={i} cx={s.x} cy={s.y} r={s.r} style={{ animationDelay: `${s.d}s` }} />
          ))}
        </svg>
      </div>
      <div className="sky-layer sky-day-layer" />
      <div className="sky-layer sky-blood-layer" />
      <svg className="celestial moon" viewBox="0 0 100 100">
        <defs>
          <radialGradient id="moonGlow">
            <stop offset="0.55" stopColor="#e9eef8" stopOpacity=".35" />
            <stop offset="1" stopColor="#e9eef8" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="moonFace" cx=".4" cy=".35">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#c7d0e2" />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="48" fill="url(#moonGlow)" />
        <circle cx="50" cy="50" r="26" fill="url(#moonFace)" />
        <circle cx="42" cy="44" r="5" fill="#aeb8cf" opacity=".6" />
        <circle cx="58" cy="58" r="7" fill="#aeb8cf" opacity=".5" />
        <circle cx="57" cy="38" r="3" fill="#aeb8cf" opacity=".6" />
      </svg>
      <svg className="celestial sun" viewBox="0 0 100 100">
        <defs>
          <radialGradient id="sunGlow">
            <stop offset="0.4" stopColor="#ffd27a" stopOpacity=".55" />
            <stop offset="1" stopColor="#ffd27a" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="48" fill="url(#sunGlow)" />
        <circle cx="50" cy="50" r="22" fill="#ffc94d" />
      </svg>
      <Village className="village" />
    </div>
  );
});

/** Lupo seduto che ulula: sagoma originale per la vittoria dei lupi. */
export function HowlingWolf({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 200" aria-hidden="true">
      <path
        fill="currentColor"
        d="M68 190 L72 152 Q64 132 70 112 Q76 96 80 84 L68 66 L54 46 L57 40 L76 50 L84 44 L88 30 L95 16 L100 32 L106 40
           Q114 58 114 72 Q124 98 142 118 Q156 136 158 162 Q172 170 188 172 Q184 184 168 186 Q150 190 132 190
           L122 180 L112 190 Z"
      />
      <path d="M0 196 Q100 184 200 196 V200 H0 Z" fill="currentColor" />
    </svg>
  );
}

/** Villaggio addormentato sotto la luna, nello stesso formato delle scene dei ruoli. */
export function SleepingVillage({ width = 100 }: { width?: number }) {
  return (
    <svg width={width} height={(width * 112) / 100} viewBox="0 0 100 112" aria-hidden="true" className="rolescene">
      <defs>
        <linearGradient id="sv-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1c2d6b" />
          <stop offset="1" stopColor="#070d26" />
        </linearGradient>
        <clipPath id="sv-clip">
          <rect width="100" height="112" rx="12" />
        </clipPath>
      </defs>
      <g clipPath="url(#sv-clip)">
        <rect width="100" height="112" fill="url(#sv-sky)" />
        <g fill="#f3f5ff">
          <circle cx="12" cy="14" r="1" />
          <circle cx="30" cy="30" r=".8" />
          <circle cx="52" cy="10" r="1.1" />
          <circle cx="88" cy="46" r=".9" />
          <circle cx="8" cy="52" r=".8" />
        </g>
        <circle cx="72" cy="26" r="13" fill="#eef2fb" />
        <circle cx="67" cy="23" r="2.4" fill="#c9d1e3" />
        <circle cx="76" cy="31" r="3" fill="#c9d1e3" />
        <text x="24" y="58" fill="#cfd8f4" fontSize="9" fontFamily="Cinzel, serif" opacity=".8" className="zzz">z z z</text>
        <svg x="0" y="62" width="100" height="50" viewBox="0 0 400 160" preserveAspectRatio="xMidYMax slice" style={{ color: '#02050e' }}>
          <Village />
        </svg>
      </g>
    </svg>
  );
}

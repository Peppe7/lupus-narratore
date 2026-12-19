import { useId, type ReactNode } from 'react';
import type { Role } from '../../logic';
import { ROLES } from '../../logic';
import { RoleIcon } from './icons';

interface Look {
  band: string;
  sky: [string, string];
}

const LOOK: Record<Role, Look> = {
  lupo: { band: '#9b1c1c', sky: ['#1b2a5e', '#070d26'] },
  veggente: { band: '#3d3596', sky: ['#3a2c7a', '#120c33'] },
  lupetto: { band: '#b06a12', sky: ['#f0a85a', '#7a3d22'] },
  tenente: { band: '#1f6b4f', sky: ['#5f9e86', '#173b30'] },
  cittadino: { band: '#7a4e2a', sky: ['#f6c98a', '#b8673f'] },
};

/* Illustrazioni nel riquadro 100×112. Tutte originali, disegnate in SVG. */

function Wolf() {
  return (
    <g>
      <circle cx="74" cy="22" r="14" fill="#eef2fb" />
      <circle cx="69" cy="19" r="2.5" fill="#c9d1e3" />
      <circle cx="78" cy="26" r="3.5" fill="#c9d1e3" />
      {/* collina */}
      <path d="M0 98 Q50 86 100 96 V112 H0 Z" fill="#03060f" />
      {/* testa */}
      <path d="M50 100 L33 88 L22 71 L17 50 L15 20 L30 35 L40 31 L50 33 L60 31 L70 35 L85 20 L83 50 L78 71 L67 88 Z" fill="#5d6680" />
      <path d="M22 70 L12 74 L20 78 L16 84 L27 82 Z M78 70 L88 74 L80 78 L84 84 L73 82 Z" fill="#5d6680" />
      <path d="M20 28 L29 39 L23 44 Z M80 28 L71 39 L77 44 Z" fill="#c98f8f" />
      <path d="M50 33 L45 50 L50 56 L55 50 Z" fill="#454c63" />
      {/* muso */}
      <path d="M50 98 L40 86 L38 71 L44 61 L50 59 L56 61 L62 71 L60 86 Z" fill="#cdd2df" />
      {/* occhi */}
      <path d="M28 53 L44 58 L40 63 L31 60 Z M72 53 L56 58 L60 63 L69 60 Z" fill="#ffd54a" />
      <path d="M37 57.5 L40 58.5 L39 61.5 L36.5 60.5 Z M63 57.5 L60 58.5 L61 61.5 L63.5 60.5 Z" fill="#111" />
      {/* naso e bocca */}
      <path d="M44.5 71 L55.5 71 L50 77 Z" fill="#14161f" />
      <path d="M41 83 Q50 90 59 83" fill="none" stroke="#14161f" strokeWidth="2" strokeLinecap="round" />
      <path d="M43 84 L45 90 L46.5 85.5 Z M57 84 L55 90 L53.5 85.5 Z" fill="#fff" />
    </g>
  );
}

function Seer({ uid }: { uid: string }) {
  return (
    <g>
      <g fill="#fff8d6">
        <circle cx="12" cy="14" r="1.3" />
        <circle cx="86" cy="10" r="1.6" />
        <circle cx="90" cy="40" r="1.1" />
        <circle cx="10" cy="48" r="1.1" />
        <path d="M80 22 l1.5 3.5 3.5 1.5 -3.5 1.5 -1.5 3.5 -1.5 -3.5 -3.5 -1.5 3.5 -1.5 Z" />
      </g>
      {/* mantello */}
      <path d="M16 112 L28 62 Q50 50 72 62 L84 112 Z" fill="#2e246b" />
      <path d="M50 58 L50 112" stroke="#251d58" strokeWidth="2" />
      {/* cappuccio */}
      <path d="M28 66 Q26 20 50 14 Q74 20 72 66 Q62 58 50 58 Q38 58 28 66 Z" fill="#4a3c99" />
      <ellipse cx="50" cy="44" rx="12" ry="15" fill="#140f33" />
      <ellipse cx="45" cy="44" rx="2.6" ry="1.6" fill="#bfe3ff" />
      <ellipse cx="55" cy="44" rx="2.6" ry="1.6" fill="#bfe3ff" />
      {/* sfera di cristallo */}
      <circle cx="50" cy="84" r="22" fill="#9fd0ff" opacity=".25" />
      <circle cx="50" cy="84" r="13" fill={`url(#ball${uid})`} />
      <path d="M44 79 A7 7 0 0 1 50 75" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" opacity=".8" />
      <path d="M39 99 L61 99 L57 93 L43 93 Z" fill="#d9a441" />
      <ellipse cx="37" cy="92" rx="5" ry="4" fill="#e6c4a0" />
      <ellipse cx="63" cy="92" rx="5" ry="4" fill="#e6c4a0" />
    </g>
  );
}

function Lupetto() {
  return (
    <g>
      <path d="M78 14 A10 10 0 1 0 88 28 A8 8 0 1 1 78 14 Z" fill="#fff1cf" />
      <path d="M0 100 Q50 92 100 100 V112 H0 Z" fill="#5a2c18" />
      {/* coda */}
      <path d="M68 96 Q86 94 86 78 Q80 88 66 88 Z" fill="#8f6c4c" />
      {/* corpo */}
      <ellipse cx="50" cy="90" rx="22" ry="17" fill="#9a7a5a" />
      <ellipse cx="50" cy="94" rx="11" ry="11" fill="#d8c3a6" />
      {/* orecchie */}
      <path d="M32 50 L27 24 L46 40 Z M68 50 L73 24 L54 40 Z" fill="#9a7a5a" />
      <path d="M32 44 L30 30 L41 40 Z M68 44 L70 30 L59 40 Z" fill="#e3a6a0" />
      {/* testa */}
      <circle cx="50" cy="56" r="21" fill="#9a7a5a" />
      <ellipse cx="50" cy="66" rx="11" ry="8" fill="#e8d6c0" />
      <circle cx="41" cy="53" r="5" fill="#1d1410" />
      <circle cx="59" cy="53" r="5" fill="#1d1410" />
      <circle cx="42.6" cy="51.4" r="1.7" fill="#fff" />
      <circle cx="60.6" cy="51.4" r="1.7" fill="#fff" />
      <ellipse cx="50" cy="62" rx="3.6" ry="2.4" fill="#1d1410" />
      <path d="M46 67 Q50 70 54 67" stroke="#1d1410" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      {/* fazzoletto */}
      <path d="M33 73 Q50 82 67 73 L65 79 Q50 88 35 79 Z" fill="#c0392b" />
      <path d="M48 82 L52 82 L50 90 Z" fill="#a83224" />
      {/* zampe */}
      <ellipse cx="40" cy="106" rx="7" ry="4" fill="#d8c3a6" />
      <ellipse cx="60" cy="106" rx="7" ry="4" fill="#d8c3a6" />
    </g>
  );
}

function Tenente() {
  return (
    <g>
      {/* lancia */}
      <rect x="80" y="12" width="3" height="100" fill="#6b4423" />
      <path d="M81.5 2 L87 15 L76 15 Z" fill="#dfe5ee" />
      <path d="M77 18 L86 18 L84 23 L79 23 Z" fill="#c0392b" />
      {/* corazza */}
      <path d="M22 112 L27 78 Q50 67 73 78 L78 112 Z" fill="#8f9bb0" />
      <path d="M50 72 L50 112" stroke="#6c778c" strokeWidth="2" />
      <path d="M30 86 Q50 94 70 86" stroke="#b9c3d4" strokeWidth="2" fill="none" />
      {/* viso */}
      <rect x="44" y="60" width="12" height="10" fill="#d9b48f" />
      <circle cx="50" cy="54" r="14" fill="#e9c9a8" />
      <circle cx="45" cy="55" r="1.6" fill="#2a1a10" />
      <circle cx="55" cy="55" r="1.6" fill="#2a1a10" />
      <path d="M41 61 Q46 58 50 61 Q54 58 59 61 Q54 65 50 63 Q46 65 41 61 Z" fill="#5a3418" />
      {/* elmo */}
      <path d="M35 45 Q36 26 50 24 Q64 26 65 45 Z" fill="#b8c2d2" />
      <path d="M27 45 Q50 52 73 45 L71 41 Q50 47 29 41 Z" fill="#9aa5b8" />
      <path d="M50 25 Q44 11 57 6 Q52 17 55 26 Z" fill="#c0392b" />
      {/* scudo */}
      <path d="M8 74 L36 74 L36 93 Q36 106 22 112 Q8 106 8 93 Z" fill="#2f8a63" stroke="#e2b74f" strokeWidth="2.5" />
      <path
        d="M22 81 L24.4 87.2 L31 87.5 L25.9 91.6 L27.7 98 L22 94.3 L16.3 98 L18.1 91.6 L13 87.5 L19.6 87.2 Z"
        fill="#e2b74f"
      />
    </g>
  );
}

function Cittadino() {
  return (
    <g>
      {/* casa sullo sfondo */}
      <path d="M58 70 L80 50 L102 70 V112 H58 Z" fill="#8a4b2c" opacity=".75" />
      <rect x="74" y="78" width="10" height="12" fill="#ffd27a" />
      <path d="M0 104 Q50 98 100 104 V112 H0 Z" fill="#6e3a22" />
      {/* corpo */}
      <path d="M22 112 L27 78 Q45 69 63 78 L68 112 Z" fill="#8c6239" />
      <rect x="25" y="92" width="40" height="5" fill="#4b2e18" />
      <rect x="42" y="92" width="6" height="5" fill="#d9a441" />
      {/* testa */}
      <circle cx="45" cy="58" r="13" fill="#e9c9a8" />
      <circle cx="40.5" cy="58" r="1.6" fill="#2a1a10" />
      <circle cx="49.5" cy="58" r="1.6" fill="#2a1a10" />
      <path d="M41 64 Q45 67 49 64" stroke="#7a3b22" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      {/* cappello */}
      <ellipse cx="45" cy="48" rx="19" ry="4.5" fill="#4b2e18" />
      <path d="M35 48 Q35 33 45 33 Q55 33 55 48 Z" fill="#5a3b22" />
      <rect x="35" y="43" width="20" height="3" fill="#a4452a" />
      {/* braccio e lanterna */}
      <path d="M60 80 Q70 84 72 92" stroke="#8c6239" strokeWidth="7" fill="none" strokeLinecap="round" />
      <circle cx="74" cy="100" r="16" fill="#ffd27a" opacity=".35" />
      <path d="M74 88 V92" stroke="#3a2412" strokeWidth="2" />
      <path d="M68 93 H80 L78 108 H70 Z" fill="#3a2412" />
      <rect x="70.5" y="95" width="7" height="10" fill="#ffd27a" />
    </g>
  );
}

const ART: Record<Role, (p: { uid: string }) => ReactNode> = {
  lupo: Wolf,
  veggente: Seer,
  lupetto: Lupetto,
  tenente: Tenente,
  cittadino: Cittadino,
};

/**
 * Carta del ruolo: nome in alto, il personaggio disegnato al centro
 * e in basso il simbolo del ruolo con la squadra.
 */
export function RoleCard({ role, width = 120 }: { role: Role; width?: number }) {
  const uid = useId().replace(/:/g, '');
  const info = ROLES[role];
  const look = LOOK[role];
  const Art = ART[role];
  return (
    <svg
      width={width}
      height={(width * 190) / 120}
      viewBox="0 0 120 190"
      role="img"
      aria-label={`Ruolo: ${info.name}`}
      className="rolecard"
    >
      <defs>
        <linearGradient id={`paper${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbf2dc" />
          <stop offset="1" stopColor="#ead6ab" />
        </linearGradient>
        <linearGradient id={`sky${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={look.sky[0]} />
          <stop offset="1" stopColor={look.sky[1]} />
        </linearGradient>
        <radialGradient id={`ball${uid}`} cx=".4" cy=".35">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".6" stopColor="#9fd0ff" />
          <stop offset="1" stopColor="#4f7fd6" />
        </radialGradient>
        <clipPath id={`clip${uid}`}>
          <rect x="10" y="30" width="100" height="112" rx="6" />
        </clipPath>
      </defs>
      <rect x="1" y="1" width="118" height="188" rx="9" fill={`url(#paper${uid})`} stroke="#3b2a1a" strokeWidth="2" />
      <rect x="5" y="5" width="110" height="180" rx="6" fill="none" stroke={look.band} strokeWidth="1.2" />
      {/* nome del ruolo */}
      <rect x="10" y="9" width="100" height="18" rx="4" fill={look.band} />
      <text
        x="60"
        y="22.5"
        textAnchor="middle"
        fontFamily="Cinzel, serif"
        fontWeight="700"
        fontSize="12"
        letterSpacing="1.5"
        fill="#fff8e6"
      >
        {info.name.toUpperCase()}
      </text>
      {/* illustrazione */}
      <g clipPath={`url(#clip${uid})`}>
        <rect x="10" y="30" width="100" height="112" fill={`url(#sky${uid})`} />
        <g transform="translate(10 30)">
          <Art uid={uid} />
        </g>
      </g>
      <rect x="10" y="30" width="100" height="112" rx="6" fill="none" stroke="#3b2a1a" strokeWidth="1.5" />
      {/* simbolo del ruolo e squadra */}
      <line x1="22" y1="157" x2="46" y2="157" stroke={look.band} strokeWidth="1" opacity=".6" />
      <line x1="74" y1="157" x2="98" y2="157" stroke={look.band} strokeWidth="1" opacity=".6" />
      <g style={{ color: look.band, ['--icon-cut' as string]: '#f6e9c8' }}>
        <RoleIcon role={role} size={22} x={49} y={146} />
      </g>
      <text x="60" y="176" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="8.5" fill={look.band}>
        {role === 'lupetto' ? 'villaggio, poi forse lupo' : info.team === 'lupi' ? 'squadra dei lupi' : 'squadra del villaggio'}
      </text>
    </svg>
  );
}

/** Solo l'illustrazione del ruolo (senza cornice di carta), per le schermate della notte. */
export function RoleScene({ role, width = 100, dim = false }: { role: Role; width?: number; dim?: boolean }) {
  const uid = useId().replace(/:/g, '');
  const look = LOOK[role];
  const Art = ART[role];
  return (
    <svg
      width={width}
      height={(width * 112) / 100}
      viewBox="0 0 100 112"
      aria-hidden="true"
      className={`rolescene${dim ? ' dim' : ''}`}
    >
      <defs>
        <linearGradient id={`ssky${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={look.sky[0]} />
          <stop offset="1" stopColor={look.sky[1]} />
        </linearGradient>
        <radialGradient id={`ball${uid}`} cx=".4" cy=".35">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".6" stopColor="#9fd0ff" />
          <stop offset="1" stopColor="#4f7fd6" />
        </radialGradient>
        <clipPath id={`sclip${uid}`}>
          <rect width="100" height="112" rx="12" />
        </clipPath>
      </defs>
      <g clipPath={`url(#sclip${uid})`}>
        <rect width="100" height="112" fill={`url(#ssky${uid})`} />
        <Art uid={uid} />
      </g>
    </svg>
  );
}

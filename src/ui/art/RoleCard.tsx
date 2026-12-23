import { useId, type ReactNode } from 'react';
import type { Role, Universe, UniverseId } from '../../logic';
import { CAST, ROLES, universeOf } from '../../logic';
import { RoleIcon } from './icons';
import { IndemoniatoScene, MediumScene, MitomaneScene, GuaritriceScene } from './extraScenes';
import { cardPhoto, FRAMED } from './photos';
import { useUniverse } from './universe';

interface Look {
  band: string;
  sky: [string, string];
}

const LOOK: Record<Role, Look> = {
  lupo: { band: '#9b1c1c', sky: ['#1b2a5e', '#070d26'] },
  veggente: { band: '#3d3596', sky: ['#3a2c7a', '#120c33'] },
  lupetto: { band: '#b06a12', sky: ['#f0a85a', '#7a3d22'] },
  tenente: { band: '#1f6b4f', sky: ['#5f9e86', '#173b30'] },
  gufo: { band: '#4a5a2a', sky: ['#2c4a52', '#0d1c24'] },
  criceto: { band: '#a0346e', sky: ['#5b2a5e', '#1e0d24'] },
  medium: { band: '#256d73', sky: ['#1f4a55', '#0a161d'] },
  guaritrice: { band: '#8f1a2c', sky: ['#6d2238', '#1f0912'] },
  indemoniato: { band: '#8a2a10', sky: ['#7a2412', '#1b0608'] },
  mitomane: { band: '#1f6674', sky: ['#e9b872', '#8a4a30'] },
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

function Gufo() {
  return (
    <g>
      <circle cx="78" cy="20" r="12" fill="#f4ecd0" />
      <g fill="#fff8d6">
        <circle cx="14" cy="14" r="1.2" />
        <circle cx="30" cy="8" r="1" />
        <circle cx="92" cy="44" r="1.1" />
      </g>
      {/* ramo */}
      <path d="M-4 96 Q40 88 104 94 L104 100 Q40 96 -4 103 Z" fill="#3b2516" />
      <path d="M78 93 Q88 84 96 86" stroke="#3b2516" strokeWidth="3" fill="none" strokeLinecap="round" />
      {/* corpo */}
      <ellipse cx="50" cy="66" rx="23" ry="28" fill="#7a5a3a" />
      <path d="M27 62 Q20 80 32 92 Q36 76 34 62 Z M73 62 Q80 80 68 92 Q64 76 66 62 Z" fill="#5c4129" />
      <ellipse cx="50" cy="74" rx="14" ry="18" fill="#d6b98a" />
      <g stroke="#9c7a4e" strokeWidth="1.4" fill="none" strokeLinecap="round">
        <path d="M43 66 L46 69 L49 66 M51 66 L54 69 L57 66" />
        <path d="M43 74 L46 77 L49 74 M51 74 L54 77 L57 74" />
        <path d="M45 82 L48 85 L51 82 M53 82 L56 85" />
      </g>
      {/* ciuffi */}
      <path d="M30 38 L28 22 L40 34 Z M70 38 L72 22 L60 34 Z" fill="#5c4129" />
      {/* faccia */}
      <circle cx="40" cy="48" r="11" fill="#ead8b5" />
      <circle cx="60" cy="48" r="11" fill="#ead8b5" />
      <circle cx="40" cy="48" r="6.5" fill="#ffc93c" />
      <circle cx="60" cy="48" r="6.5" fill="#ffc93c" />
      <circle cx="40" cy="48" r="3.4" fill="#16120c" />
      <circle cx="60" cy="48" r="3.4" fill="#16120c" />
      <circle cx="41.3" cy="46.6" r="1.2" fill="#fff" />
      <circle cx="61.3" cy="46.6" r="1.2" fill="#fff" />
      <path d="M46.5 55 L53.5 55 L50 62 Z" fill="#e08a2c" />
      {/* zampe */}
      <path d="M41 92 l-3 5 M44 92 v6 M47 92 l3 5 M53 92 l-3 5 M56 92 v6 M59 92 l3 5" stroke="#e08a2c" strokeWidth="2.2" strokeLinecap="round" />
    </g>
  );
}

function Criceto() {
  return (
    <g>
      <circle cx="50" cy="40" r="30" fill="#f3e6c2" opacity=".18" />
      <circle cx="50" cy="40" r="22" fill="#f6edd2" opacity=".9" />
      <path d="M0 102 Q50 94 100 102 V112 H0 Z" fill="#160a1a" />
      {/* corpo */}
      <ellipse cx="50" cy="86" rx="29" ry="21" fill="#d49452" />
      <ellipse cx="50" cy="92" rx="17" ry="13" fill="#f4e1c1" />
      {/* orecchie */}
      <circle cx="31" cy="44" r="8" fill="#d49452" />
      <circle cx="69" cy="44" r="8" fill="#d49452" />
      <circle cx="31" cy="44" r="4.5" fill="#e79aa8" />
      <circle cx="69" cy="44" r="4.5" fill="#e79aa8" />
      {/* testa e guance */}
      <ellipse cx="50" cy="62" rx="24" ry="20" fill="#d49452" />
      <ellipse cx="33" cy="70" rx="10" ry="8" fill="#f4e1c1" />
      <ellipse cx="67" cy="70" rx="10" ry="8" fill="#f4e1c1" />
      <path d="M44 48 L47 40 L50 47 L53 40 L56 48 Z" fill="#a8642c" />
      {/* occhi da mannaro */}
      <path d="M36 57 L46 60 L37 63 Z M64 57 L54 60 L63 63 Z" fill="#ff5a3d" />
      <circle cx="40.5" cy="60" r="1.4" fill="#2a0a0a" />
      <circle cx="59.5" cy="60" r="1.4" fill="#2a0a0a" />
      {/* naso, baffi e dentini */}
      <ellipse cx="50" cy="67" rx="3.2" ry="2.2" fill="#e06d86" />
      <g stroke="#6b3a1a" strokeWidth="1" strokeLinecap="round">
        <path d="M40 68 L27 65 M40 70 L27 71 M60 68 L73 65 M60 70 L73 71" />
      </g>
      <path d="M46 71 Q50 74 54 71" stroke="#3a1a0a" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <path d="M46.5 72 L48 78 L49.5 72.6 Z M53.5 72 L52 78 L50.5 72.6 Z" fill="#fff" />
      {/* zampine */}
      <ellipse cx="42" cy="80" rx="4.5" ry="3.5" fill="#f0c7a8" />
      <ellipse cx="58" cy="80" rx="4.5" ry="3.5" fill="#f0c7a8" />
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
  gufo: Gufo,
  criceto: Criceto,
  medium: MediumScene,
  guaritrice: GuaritriceScene,
  indemoniato: IndemoniatoScene,
  mitomane: MitomaneScene,
  cittadino: Cittadino,
};

/** Colori delle carte-stemma degli altri universi: sfondo e tinta. */
const TINT: Record<Exclude<UniverseId, 'classico'>, { bg: [string, string]; ink: string }> = {
  grecia: { bg: ['#c2562b', '#3a1409'], ink: '#ffe3b8' },
  harrypotter: { bg: ['#6b1f2a', '#1c0a12'], ink: '#f3d58a' },
  pirati: { bg: ['#1f6f80', '#06212c'], ink: '#ffe2a3' },
  giganti: { bg: ['#7d8fa3', '#1d2733'], ink: '#f2f8ff' },
};

/** Stemma del ruolo su fondo colorato, finché manca l'illustrazione della carta. */
function Emblem({ role, uid, w, h, universe }: { role: Role; uid: string; w: number; h: number; universe: Exclude<UniverseId, 'classico'> }) {
  const t = TINT[universe];
  const size = w * 0.52;
  const cy = h * 0.44;
  return (
    <g>
      <defs>
        <radialGradient id={`emb${uid}`} cx=".5" cy=".4" r=".8">
          <stop offset="0" stopColor={t.bg[0]} />
          <stop offset="1" stopColor={t.bg[1]} />
        </radialGradient>
      </defs>
      <rect width={w} height={h} fill={`url(#emb${uid})`} />
      <circle cx={w / 2} cy={cy} r={w * 0.38} fill="none" stroke={t.ink} strokeOpacity=".45" strokeWidth="1" />
      <circle cx={w / 2} cy={cy} r={w * 0.35} fill="#000" fillOpacity=".18" stroke={t.ink} strokeOpacity=".25" strokeWidth=".6" />
      <g style={{ color: t.ink, ['--icon-cut' as string]: t.bg[1] }}>
        <RoleIcon role={role} size={size} x={(w - size) / 2} y={cy - size / 2} />
      </g>
    </g>
  );
}

function teamLabel(role: Role): string {
  if (role === 'lupetto' || role === 'mitomane') return 'villaggio, poi forse lupo';
  const team = ROLES[role].team;
  return team === 'lupi' ? 'squadra dei lupi' : team === 'criceto' ? 'gioca da solo' : 'squadra del villaggio';
}

/** Carta a tutta illustrazione: immagine (o stemma), nome in basso e squadra. */
function FullCard({ role, width, u, photo }: { role: Role; width: number; u: Universe; photo?: string }) {
  const uid = useId().replace(/:/g, '');
  const name = CAST[role].name;
  const character = u.characters?.[role].name;
  // Il nome del ruolo è già disegnato sulla carta: sotto si ripete solo il personaggio, più leggibile in piccolo.
  const framed = !!photo && !!FRAMED[u.id];
  const title = framed && character ? character : name;
  const fontSize = framed ? Math.min(10, 148 / title.length) : Math.min(13, 150 / title.length);
  return (
    <svg
      width={width}
      height={(width * 190) / 120}
      viewBox="0 0 120 190"
      role="img"
      aria-label={`Carta: ${name}${character ? ` (${character})` : ''}, ${teamLabel(role)}`}
      className="rolecard"
    >
      <defs>
        <clipPath id={`full${uid}`}>
          <rect width="120" height="190" rx="9" />
        </clipPath>
        <linearGradient id={`shade${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0" />
          <stop offset=".55" stopColor="#000" stopOpacity=".72" />
          <stop offset="1" stopColor="#000" stopOpacity=".92" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#full${uid})`}>
        {framed && <rect width="120" height="190" fill="#120c14" />}
        {photo ? (
          <image href={photo} width="120" height={framed ? 160 : 190} preserveAspectRatio="xMidYMid slice" />
        ) : (
          u.id !== 'classico' && <Emblem role={role} uid={uid} w={120} h={190} universe={u.id} />
        )}
        {!framed && <rect y="118" width="120" height="72" fill={`url(#shade${uid})`} />}
      </g>
      <rect x="1" y="1" width="118" height="188" rx="8.5" fill="none" stroke="#120c07" strokeWidth="2" />
      {!framed && <rect x="4.5" y="4.5" width="111" height="181" rx="6" fill="none" stroke="#e3c481" strokeOpacity=".75" strokeWidth=".9" />}
      <text x="60" y={framed ? 173 : 166} textAnchor="middle" fontFamily="Cinzel, serif" fontWeight="700" fontSize={fontSize} letterSpacing=".4" fill="#fff3d6">
        {title}
      </text>
      <text x="60" y={framed ? 183 : 178} textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="8" fill="#e3c481">
        {teamLabel(role)}
      </text>
    </svg>
  );
}

/**
 * Carta del ruolo: nome in alto, il personaggio disegnato al centro
 * e in basso il simbolo del ruolo con la squadra.
 */
export function RoleCard({ role, width = 120, universe }: { role: Role; width?: number; universe?: UniverseId }) {
  const active = useUniverse();
  const u = universe ? universeOf(universe) : active;
  const photo = cardPhoto(u.id, role);
  if (photo || u.id !== 'classico') return <FullCard role={role} width={width} u={u} photo={photo} />;
  return <DrawnCard role={role} width={width} />;
}

function DrawnCard({ role, width }: { role: Role; width: number }) {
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
        fontSize={Math.min(12, 96 / info.name.length)}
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
        {teamLabel(role)}
      </text>
    </svg>
  );
}

/** Solo l'illustrazione del ruolo (senza cornice di carta), per le schermate della notte. */
export function RoleScene({
  role,
  width = 100,
  dim = false,
  universe,
}: {
  role: Role;
  width?: number;
  dim?: boolean;
  universe?: UniverseId;
}) {
  const uid = useId().replace(/:/g, '');
  const active = useUniverse();
  const u = universe ? universeOf(universe) : active;
  const photo = cardPhoto(u.id, role);
  const framed = FRAMED[u.id];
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
        {photo && framed ? (
          <svg width="100" height="112" viewBox={framed.crop} preserveAspectRatio="xMidYMin slice">
            <image href={photo} width={framed.width} height={framed.height} />
          </svg>
        ) : photo ? (
          <image href={photo} width="100" height="112" preserveAspectRatio="xMidYMin slice" />
        ) : u.id !== 'classico' ? (
          <Emblem role={role} uid={uid} w={100} h={112} universe={u.id} />
        ) : (
          <>
            <rect width="100" height="112" fill={`url(#ssky${uid})`} />
            <Art uid={uid} />
          </>
        )}
      </g>
    </svg>
  );
}

import type { Role } from '../../logic';
import { ROLES } from '../../logic';
import { RoleIcon } from './icons';

const PALETTE: Record<Role, { ink: string; band: string }> = {
  lupo: { ink: '#8e1b1b', band: '#c23b2a' },
  veggente: { ink: '#283a8a', band: '#4f63c7' },
  lupetto: { ink: '#8a5a12', band: '#d18b1f' },
  tenente: { ink: '#1f5b45', band: '#2f8a63' },
  cittadino: { ink: '#5a3b22', band: '#8c6239' },
};

/**
 * Carta ispirata alle napoletane: cornice doppia, valore negli angoli,
 * figura centrale entro un arco (8, 9, 10) o medaglione grande (asso).
 */
export function NapCard({ role, width = 120, label = true }: { role: Role; width?: number; label?: boolean }) {
  const info = ROLES[role];
  const c = PALETTE[role];
  const value = info.cardShort;
  const isFigure = role === 'veggente' || role === 'lupetto' || role === 'tenente';
  const corners = [
    [12, 12],
    [108, 12],
    [12, 178],
    [108, 178],
  ];
  return (
    <svg
      width={width}
      height={(width * 190) / 120}
      viewBox="0 0 120 190"
      role="img"
      aria-label={`${info.name}, carta ${info.card}`}
      className="napcard"
    >
      <defs>
        <linearGradient id={`paper-${role}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbf2dc" />
          <stop offset="1" stopColor="#ecd9b0" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="118" height="188" rx="9" fill={`url(#paper-${role})`} stroke="#3b2a1a" strokeWidth="2" />
      <rect x="7" y="7" width="106" height="176" rx="5" fill="none" stroke={c.ink} strokeWidth="1.5" />
      <rect x="10" y="10" width="100" height="170" rx="4" fill="none" stroke={c.ink} strokeWidth=".6" strokeDasharray="2 2" />
      {corners.map(([x, y], i) => (
        <path key={i} d={`M${x - 3} ${y} L${x} ${y - 3} L${x + 3} ${y} L${x} ${y + 3} Z`} fill={c.band} />
      ))}
      <text x="16" y="28" fontFamily="Cinzel, serif" fontWeight="700" fontSize={value.length > 2 ? 12 : 17} fill={c.ink}>
        {value}
      </text>
      <text
        x="16"
        y="28"
        fontFamily="Cinzel, serif"
        fontWeight="700"
        fontSize={value.length > 2 ? 12 : 17}
        fill={c.ink}
        transform="rotate(180 60 95)"
      >
        {value}
      </text>
      {isFigure ? (
        <g>
          <path d="M28 132 V68 A32 32 0 0 1 92 68 V132 Z" fill={c.band} opacity=".16" stroke={c.ink} strokeWidth="1.5" />
          <path d="M34 132 V70 A26 26 0 0 1 86 70 V132" fill="none" stroke={c.ink} strokeWidth=".7" />
        </g>
      ) : (
        <g>
          <circle cx="60" cy="88" r="36" fill={c.band} opacity=".14" stroke={c.ink} strokeWidth="1.5" />
          <circle cx="60" cy="88" r="30" fill="none" stroke={c.ink} strokeWidth=".7" strokeDasharray="3 2" />
        </g>
      )}
      <g style={{ color: c.ink, ['--icon-cut' as string]: '#fbf2dc', ['--icon-window' as string]: '#f2c14e' }}>
        <svg x="30" y={isFigure ? 66 : 58} width="60" height="60" viewBox="0 0 64 64">
          <RoleIcon role={role} size={64} />
        </svg>
      </g>
      {label && (
        <g>
          <rect x="16" y="138" width="88" height="20" rx="3" fill={c.band} />
          <text
            x="60"
            y="152.5"
            textAnchor="middle"
            fontFamily="Cinzel, serif"
            fontWeight="700"
            fontSize="12"
            letterSpacing="1"
            fill="#fff8e6"
          >
            {info.name.toUpperCase()}
          </text>
        </g>
      )}
    </svg>
  );
}

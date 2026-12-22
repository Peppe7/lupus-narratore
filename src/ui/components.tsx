import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { GameState, Player } from '../logic';
import { aliveCounts, isWolf, visionsLeft } from '../logic';
import {
  BracciaIcon,
  CoinIcon,
  CoinSlot,
  DoubleEyeIcon,
  EyeOffIcon,
  MoonIcon,
  PawIcon,
  RoleIcon,
  SilenceIcon,
  SunIcon,
  WolfIcon,
  CittadinoIcon,
} from './art/icons';

/* ---------- Monete animate ---------- */

type CoinAnim = { kind: 'in' | 'spend' | 'vanish'; from: number; to: number } | null;

export function Coins({ count, vanish, size = 26 }: { count: number; vanish: boolean; size?: number }) {
  const prev = useRef(count);
  const [anim, setAnim] = useState<CoinAnim>(null);

  useEffect(() => {
    const from = prev.current;
    prev.current = count;
    if (from === count) return;
    const kind = count > from ? 'in' : vanish ? 'vanish' : 'spend';
    setAnim({ kind, from, to: count });
    const t = window.setTimeout(() => setAnim(null), 900);
    return () => window.clearTimeout(t);
  }, [count, vanish]);

  const shown = anim && anim.kind !== 'in' ? anim.from : count;
  return (
    <span className="coins" aria-label={`${count} monete su 2`} role="img">
      {[0, 1].map((i) => {
        let cls = '';
        if (anim?.kind === 'in' && i >= anim.from && i < anim.to) cls = 'coin-in';
        if (anim && anim.kind !== 'in' && i >= anim.to && i < anim.from) cls = `coin-${anim.kind}`;
        return (
          <span key={i} className={`coin ${cls}`}>
            {i < shown ? <CoinIcon size={size} /> : <CoinSlot size={size} />}
          </span>
        );
      })}
    </span>
  );
}

/* ---------- Barra superiore ---------- */

export function TopBar({ game, onCover, children }: { game: GameState | null; onCover: () => void; children?: ReactNode }) {
  if (!game) {
    return (
      <header className="topbar">
        <span className="topbar-title">
          <MoonIcon size={20} /> Lupus
        </span>
        <span className="spacer" />
        {children}
        <button className="icon-btn" onClick={onCover} aria-label="Copri schermo">
          <EyeOffIcon size={24} />
        </button>
      </header>
    );
  }
  const { wolves, village } = aliveCounts(game);
  const isNight = game.phase === 'notte';
  const label = game.phase === 'fine' ? 'Fine' : isNight ? `Notte ${game.night}` : `Giorno ${game.night}`;
  const vanish = game.phase === 'mattina' && game.morning?.outcome === 'sparite';
  const once: [boolean, ReactNode, string][] = [
    [game.used.braccia, <BracciaIcon size={18} />, 'Braccia incrociate'],
    [game.used.falsaTraccia, <PawIcon size={18} />, 'Falsa traccia'],
    [!visionsLeft(game), <DoubleEyeIcon size={18} />, `Visioni del veggente (${visionsLeft(game)} rimaste)`],
  ];
  return (
    <header className="topbar in-game">
      <span className="topbar-title">
        {isNight ? <MoonIcon size={20} /> : <SunIcon size={20} />}
        {label}
      </span>
      <Coins count={game.coins} vanish={vanish} />
      <span className="alive-count" aria-label={`Vivi: ${wolves} lupi, ${village} villaggio`}>
        <span className="ac-wolf">
          <WolfIcon size={16} />
          {wolves}
        </span>
        <span className="ac-village">
          <CittadinoIcon size={16} />
          {village}
        </span>
      </span>
      <span className="once" aria-label="Mosse una tantum">
        {once.map(([used, icon, name]) => (
          <span key={name} className={used ? 'once-used' : 'once-ok'} title={`${name}: ${used ? 'usata' : 'disponibile'}`}>
            {icon}
          </span>
        ))}
      </span>
      <span className="spacer" />
      {children}
      <button className="icon-btn" onClick={onCover} aria-label="Copri schermo">
        <EyeOffIcon size={24} />
      </button>
    </header>
  );
}

/* ---------- Frase da dire ---------- */

export function Phrase({ say, close, step }: { say: ReactNode; close?: string; step?: string }) {
  return (
    <section className="phrase card-panel">
      {step && <div className="phrase-step">{step}</div>}
      <p className="phrase-say">{say}</p>
      {close && (
        <p className="phrase-close">
          Poi di’: <strong>«{close}»</strong>
        </p>
      )}
    </section>
  );
}

/* ---------- Ricorda ---------- */

export function Remind({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <details className="remind">
      <summary>
        Ricorda <span className="remind-count">{items.length}</span>
      </summary>
      <ul>
        {items.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    </details>
  );
}

/* ---------- Avviso di scelta bloccata ---------- */

export function useBlocked(): [string | null, (msg: string | null) => void] {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!msg) return;
    const t = window.setTimeout(() => setMsg(null), 4500);
    return () => window.clearTimeout(t);
  }, [msg]);
  return [msg, setMsg];
}

export function Blocked({ msg }: { msg: string | null }) {
  return (
    <div className="blocked" role="alert" aria-live="assertive">
      {msg && <p>{msg}</p>}
    </div>
  );
}

/* ---------- Griglia giocatori ---------- */

export interface GridProps {
  g: GameState;
  players: Player[];
  selected?: string[];
  onPick: (id: string) => void;
  reason?: (id: string) => string | null;
  onBlocked?: (msg: string) => void;
  showRoles?: boolean;
  tag?: (p: Player) => ReactNode;
}

export function PlayerGrid({ g: game, players, selected = [], onPick, reason, onBlocked, showRoles = true, tag }: GridProps) {
  return (
    <div className="grid">
      {players.map((p) => {
        const why = reason?.(p.id) ?? null;
        const sel = selected.includes(p.id);
        return (
          <button
            key={p.id}
            className={`pbtn${sel ? ' sel' : ''}${why ? ' off' : ''}${isWolf(game, p) ? ' is-wolf' : ''}`}
            aria-pressed={sel}
            aria-disabled={!!why}
            onClick={() => (why ? onBlocked?.(why) : onPick(p.id))}
          >
            {showRoles && !p.hidden && (
              <span className="pbtn-role">
                <RoleIcon role={isWolf(game, p) ? 'lupo' : p.role} size={18} />
              </span>
            )}
            <span className="pbtn-name">{p.name}</span>
            {tag?.(p)}
          </button>
        );
      })}
    </div>
  );
}

export function DeadRole() {
  return (
    <div className="dead-role card-panel">
      <p className="big">Ruolo morto</p>
      <p>Chiama, aspetta qualche secondo, poi chiudi.</p>
    </div>
  );
}

export function SilenceBadge() {
  return (
    <span className="badge">
      <SilenceIcon size={14} /> zittito
    </span>
  );
}

/* ---------- Schermo coperto ---------- */

export function Cover({ onUncover }: { onUncover: () => void }) {
  return (
    <div className="cover" role="dialog" aria-label="Schermo coperto">
      <MoonIcon size={72} />
      <p>Schermo coperto</p>
      <button className="btn ghost" onClick={onUncover}>
        Torna all’app
      </button>
    </div>
  );
}

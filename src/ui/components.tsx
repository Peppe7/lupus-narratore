import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { GameState, Player } from '../logic';
import { aliveCounts, becameOf, boardFacts, boardTags, CAST, coinsOn, isWolf, onCard, onStage, trailOn } from '../logic';
import { useModal } from './hooks';
import { usePrefs } from './screens/shared';
import {
  BracciaIcon,
  CoinIcon,
  CoinSlot,
  EyeOffIcon,
  MoonIcon,
  PawIcon,
  RoleIcon,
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
          <MoonIcon size={20} /> LUPUS!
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
  const coins = coinsOn(game);
  const once: [boolean, ReactNode, string][] = [
    ...(coins ? [[game.used.braccia, <BracciaIcon size={18} />, 'Braccia incrociate'] as [boolean, ReactNode, string]] : []),
    ...(trailOn(game) ? [[game.used.falsaTraccia, <PawIcon size={18} />, 'Falsa traccia'] as [boolean, ReactNode, string]] : []),
  ];
  return (
    <header className="topbar in-game">
      <span className="topbar-title">
        {isNight ? <MoonIcon size={20} /> : <SunIcon size={20} />}
        {label}
      </span>
      {coins && <Coins count={game.coins} vanish={vanish} />}
      <span className="alive-count" aria-label={`Vivi: ${wolves === 1 ? '1 lupo' : `${wolves} lupi`}, ${village} villaggio`}>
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
  /** Solo sulla plancia: una nota in più sotto un nome. */
  note?: (p: Player) => string | null;
  /** Solo sulla plancia: a chi tocca, se non è il ruolo chiamato di notte. */
  turn?: string;
}

export function PlayerGrid(props: GridProps) {
  const { g: game, players, selected = [], onPick, reason, onBlocked, showRoles = true } = props;
  if (usePrefs().phones) return <Board {...props} />;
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
          </button>
        );
      })}
    </div>
  );
}

/**
 * Narratore al Tavolo: la plancia di chi narra. Tutti i giocatori sempre nello stesso ordine, con ruolo, stato ed effetti.
 * Quando un ruolo deve indicare qualcuno si tocca qui il nome; negli altri momenti si guarda soltanto.
 * Di notte, mentre si sceglie, chi è chiamato e non può indicare se stesso non compare: il suo nome è già in alto.
 */
export function Board({ g, players = [], selected = [], onPick, reason, onBlocked, note, turn }: Pick<GridProps, 'g'> & Partial<GridProps>) {
  const { phones } = usePrefs();
  const [blocked, setBlocked] = useBlocked();
  if (!phones) return null;
  const tags = boardTags(g);
  const now = turn ? [turn] : onStage(g).map((p) => p.id);
  const why = (p: Player) =>
    reason?.(p.id) ?? (players.includes(p) ? null : p.alive ? `${p.name} adesso non si può scegliere.` : `${p.name} è fuori dal gioco.`);
  const shown = onPick && !turn ? g.players.filter((p) => !now.includes(p.id) || !why(p)) : g.players;
  return (
    <section className="board-box" aria-label="Plancia">
      <div className="board">
        {shown.map((p) => {
          const wolf = isWolf(g, p);
          const became = becameOf(g, p);
          const sel = selected.includes(p.id);
          const no = onPick ? why(p) : null;
          const extra = note?.(p);
          const className = `bcell${wolf ? ' is-wolf' : ''}${p.alive ? '' : ' out'}${sel ? ' sel' : ''}${no ? ' off' : ''}${now.includes(p.id) ? ' now' : ''}`;
          const body = (
            <>
              <RoleIcon role={wolf ? 'lupo' : p.role} size={22} />
              <span className="bcell-who">
                <span className="bcell-name">{p.name}</span>
                <span className="bcell-role">
                  {onCard(g.settings.universe, p.role).name}
                  {became && `, ora ${CAST[became].name.toLowerCase()}`}
                  {!p.alive && ` · ${p.gone ? 'espulso' : 'fuori'}${p.death ? ` (${p.death.phase} ${p.death.n})` : ''}`}
                </span>
              </span>
              {(tags[p.id] || extra) && (
                <span className="bcell-tags">
                  {tags[p.id]?.map((t) => <span key={t.text} className={`btag ${t.tone}`}>{t.text}</span>)}
                  {extra && <span className="btag nota">{extra}</span>}
                </span>
              )}
            </>
          );
          return onPick ? (
            <button key={p.id} className={className} aria-pressed={sel} aria-disabled={!!no} onClick={() => (no ? (onBlocked ?? setBlocked)(no) : onPick(p.id))}>
              {body}
            </button>
          ) : (
            <div key={p.id} className={className}>{body}</div>
          );
        })}
      </div>
      <Blocked msg={blocked} />
      <ul className="board-facts">
        {boardFacts(g).map((f) => <li key={f}>{f}</li>)}
      </ul>
    </section>
  );
}

/* ---------- Schermo coperto ---------- */

export function Cover({ onUncover }: { onUncover: () => void }) {
  const dialog = useModal();
  return (
    // Si scopre solo con il pulsante: Esc, premuto per caso, non deve mostrare i segreti.
    <dialog ref={dialog} className="cover" aria-label="Schermo coperto" onCancel={(e) => e.preventDefault()} onClose={(e) => !e.currentTarget.open && e.currentTarget.isConnected && e.currentTarget.showModal()}>
      <MoonIcon size={72} />
      <p>Schermo coperto</p>
      <button className="btn ghost" onClick={onUncover}>
        Torna all’app
      </button>
    </dialog>
  );
}

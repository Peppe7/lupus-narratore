import { useMemo, useRef, useState, type ReactNode } from 'react';
import { WIN, becameOf, chronicle, hamsterWinner, onCard, roleInfo, teamOf, coinsOn, type GameState, type Player, type Role, type Winner } from '../logic';
import { MoonIcon, SunIcon } from './art/icons';
import { cardPhoto } from './art/photos';
import { RoleCard, RoleScene } from './art/RoleCard';
import { HowlingWolf, Village } from './art/Scene';
import { useUniverse } from './art/universe';
import { ChronicleCard } from './Chronicle';
import { Sheet } from './Sheet';
import './finale.css';

const solo = (w: Winner) => w === 'criceto' || w === 'scemo';

/** Chi ha vinto, in poco posto: sotto c'è il resoconto. `aloud`: le frasi le legge chi narra. */
export function Winners({ winner, lines, aloud }: { winner: Winner; lines: string[]; aloud?: boolean }) {
  return (
    <section className={`victory slim ${winner === 'lupi' ? 'v-wolves' : solo(winner) ? 'v-hamster' : 'v-village'}`}>
      <div className="v-pic">
        {winner === 'lupi' ? <HowlingWolf /> : solo(winner) ? <RoleScene role={winner as Role} width={76} /> : <Village />}
      </div>
      <div>
        <h1>{WIN[winner]}</h1>
        {aloud && <span className="say-tag">Di’ ad alta voce</span>}
        {lines.map((l) => (
          <p key={l}>{l}</p>
        ))}
      </div>
    </section>
  );
}

type Side = 'lupi' | 'villaggio' | 'solo';
const SIDES: [Side, string][] = [['lupi', 'Lupi'], ['solo', 'Per conto suo'], ['villaggio', 'Villaggio']];

/**
 * Il resoconto di una partita finita, uguale per chi narra e per chi gioca: le carte di tutti, e le azioni una notte e un giorno
 * alla volta. Una scheda per volta, perché su un telefono non si debba scorrere tutto. `me`: chi guarda, se giocava.
 */
export function Recap({ g, me, notes }: { g: GameState; me?: string; notes?: ReactNode }) {
  const [tab, setTab] = useState<'chi' | 'azioni' | 'appunti'>('chi');
  const tabs = [['chi', 'Chi era chi'], ['azioni', 'Notti e giorni'], ...(notes ? [['appunti', 'I tuoi appunti']] : [])] as [typeof tab, string][];
  return (
    <section className="recap">
      <div className="seg wide-seg" role="group" aria-label="Resoconto della partita">
        {tabs.map(([t, label]) => (
          <button key={t} className={`seg-btn${tab === t ? ' sel' : ''}`} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'chi' && <Cast g={g} me={me} />}
      {tab === 'azioni' && <Moments g={g} />}
      {tab === 'appunti' && notes}
    </section>
  );
}

/** Le carte scoperte di tutti, prima i lupi. Toccandone una si rilegge il ruolo. */
function Cast({ g, me }: { g: GameState; me?: string }) {
  const { id: universe } = useUniverse();
  const [open, setOpen] = useState<Player | null>(null);
  const side = (p: Player): Side => {
    const team = teamOf(g, p);
    return team === 'lupi' || team === 'villaggio' ? team : 'solo';
  };
  const plain = (p: Player) => +(p.role === 'cittadino') + 2 * +!!p.hidden;
  const groups = SIDES.map(([k, title]) => ({
    k,
    title,
    list: g.players.filter((p) => side(p) === k).sort((a, b) => plain(a) - plain(b) || a.role.localeCompare(b.role) || +b.alive - +a.alive),
  })).filter((x) => x.list.length);
  const role = (p: Player) => {
    if (p.hidden) return 'ruolo da scoprire';
    const became = becameOf(g, p);
    return onCard(universe, p.role).name + (became ? ` → ${became}` : '');
  };
  const extra = (p: Player) =>
    [
      (g.fool === p.id || hamsterWinner(g)?.id === p.id) && 'ha vinto',
      g.ghosts?.includes(p.id) && 'fantasma',
      g.lovers?.includes(p.id) && 'frecciato',
    ].filter(Boolean).join(' · ');
  const fate = (p: Player) => (p.alive ? 'in gioco' : p.gone ? 'espulso' : p.death ? `† ${p.death.phase} ${p.death.n}` : '† fuori');
  return (
    <>
      <p className="cast-sides">
        {groups.map((x) => (
          <span key={x.k} className={`side-${x.k}`}>
            {x.title} <b>{x.list.length}</b>
          </span>
        ))}
      </p>
      <ul className="cast">
        {groups.flatMap((x) =>
          x.list.map((p) => {
            const photo = p.hidden ? undefined : cardPhoto(universe, p.role);
            return (
              <li key={p.id} className={`side-${x.k}`}>
                <button className={`cast-card${p.alive ? '' : ' out'}${p.id === me ? ' mine' : ''}`} disabled={p.hidden} onClick={() => setOpen(p)}>
                  <span className="cast-art">
                    {photo ? <img src={photo} alt="" /> : p.hidden ? <span className="cast-unknown">?</span> : <RoleScene role={p.role} width={90} />}
                  </span>
                  <strong>{p.name}{p.id === me && ' (tu)'}</strong>
                  <span className="cast-role">{role(p)}</span>
                  <span className="cast-fate">{[fate(p), extra(p)].filter(Boolean).join(' · ')}</span>
                </button>
              </li>
            );
          }),
        )}
      </ul>
      {open && (
        <Sheet title={open.name} onClose={() => setOpen(null)}>
          <div className="cast-open">
            <RoleCard role={open.role} width={190} />
            <p><strong>{role(open)}</strong>{` · ${[fate(open), extra(open)].filter(Boolean).join(' · ')}`}</p>
            <p className="small">{roleInfo(open.role, coinsOn(g), universe).power}</p>
          </div>
          <button className="btn wide" onClick={() => setOpen(null)}>
            Chiudi
          </button>
        </Sheet>
      )}
    </>
  );
}

/** Cos'è successo: si sfoglia una notte o un giorno alla volta. */
function Moments({ g }: { g: GameState }) {
  const sections = useMemo(() => chronicle(g.log, g.settings.universe), [g.log, g.settings.universe]);
  const [at, setAt] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  if (!sections.length) return <p className="muted small">Ancora niente da raccontare.</p>;
  const label = (i: number) => `${sections[i].kind === 'notte' ? 'Notte' : 'Giorno'} ${sections[i].n}`;
  const go = (i: number) => {
    setAt(i);
    row.current?.children[i]?.scrollIntoView({ block: 'nearest', inline: 'center' });
    top.current?.scrollIntoView({ block: 'nearest' });
  };
  return (
    <div className="moments" ref={top}>
      <div className="moment-row" ref={row} role="group" aria-label="Notti e giorni della partita">
        {sections.map((s, i) => (
          <button key={i} className={`moment m-${s.kind}${i === at ? ' on' : ''}`} aria-pressed={i === at} aria-label={label(i)} onClick={() => go(i)}>
            {s.kind === 'notte' ? <MoonIcon size={16} /> : <SunIcon size={16} />} {s.n}
          </button>
        ))}
      </div>
      <ChronicleCard section={sections[at]} />
      <div className="moment-nav">
        <button className="btn ghost small" disabled={at === 0} onClick={() => go(at - 1)}>
          ← {at > 0 ? label(at - 1) : 'Inizio'}
        </button>
        <button className="btn small" disabled={at === sections.length - 1} onClick={() => go(at + 1)}>
          {at < sections.length - 1 ? label(at + 1) : 'Fine'} →
        </button>
      </div>
    </div>
  );
}

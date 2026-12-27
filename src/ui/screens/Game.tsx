import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CoinDecision, GameState, Role, Player } from '../../logic';
import {
  CAST,
  WIN,
  alivePlayers,
  coinDeferral,
  dayCandidates,
  dayMajority,
  dayOutcomeLine,
  dayVoteResult,
  majorityNeeded,
  manualMajorityError,
  morningLinesFlavored,
  toRecord,
  victoryLine,
  nameOf,
  needsCoinDecision,
  reminders,
  tallyDayVotes,
} from '../../logic';
import { CoinIcon, ScrollIcon, UndoIcon } from '../art/icons';
import { RoleScene } from '../art/RoleCard';
import { HowlingWolf, Village } from '../art/Scene';
import { Blocked, Phrase, PlayerGrid, Remind, useBlocked } from '../components';
import { playSound } from '../sounds';
import { Night } from './Night';
import { ActionBar, NextButton, usePrefs, type Dispatch } from './shared';
import { StorySheet } from './Story';
import { NightRecap } from '../NightRecap';
import { DiscussionTimer } from './Timer';


interface Props {
  /** Si sta guardando un'altra scheda. */
  hidden: boolean;
  g: GameState;
  /** Mosse che si possono ancora annullare. */
  moves: number;
  dispatch: Dispatch;
  sounds: boolean;
  /** Pulsante accanto a «Nuova partita». */
  home?: string;
  onHome: () => void;
  onNewGame: () => void;
}

/** Cambia a ogni passo: la pagina torna in cima. */
export const sceneOf = (g: GameState) => `${g.phase}-${g.nightStep}-${g.night}-${g.day?.step}-${g.day?.round}-${g.draft.suspectIndex}`;

export function Game({ hidden, g, moves, dispatch, sounds, home = 'Home', onHome, onNewGame }: Props) {
  useAmbientSounds(g, moves, sounds);
  const key = `${g.night}-${g.phase}-${g.nightStep}-${g.day?.step ?? ''}-${g.day?.round ?? ''}`;

  let body: ReactNode;
  if (g.phase === 'fine') body = <Victory g={g} home={home} onHome={onHome} onNewGame={onNewGame} />;
  else if (g.phase === 'notte') body = <Night key={key} g={g} dispatch={dispatch} />;
  else if (g.phase === 'mattina') body = <Morning key={key} g={g} dispatch={dispatch} />;
  else body = <Day key={key} g={g} dispatch={dispatch} />;

  return (
    <div className="screen game" hidden={hidden}>
      {g.phase !== 'fine' && <Fallen g={g} />}
      {body}
      <div className="undo-row">
        <button className="btn ghost small" disabled={!moves} onClick={() => dispatch({ type: 'UNDO' })}>
          <UndoIcon size={18} /> Annulla ultima azione
        </button>
      </div>
    </div>
  );
}

/** Chi è già fuori, sempre in vista. */
function Fallen({ g }: { g: GameState }) {
  const out = g.players.filter((p) => !p.alive);
  if (!out.length) return null;
  return (
    <p className="fallen-line">
      <strong>Eliminati ({out.length}):</strong> {out.map((p) => p.name).join(', ')}
    </p>
  );
}

function useAmbientSounds(g: GameState, moves: number, enabled: boolean) {
  const prev = useRef<{ len: number; phase: string; step: string } | null>(null);
  useEffect(() => {
    const cur = { len: moves, phase: g.phase, step: g.nightStep };
    const before = prev.current;
    prev.current = cur;
    if (!enabled || !before || cur.len <= before.len) return; // niente suoni all'avvio o dopo "Annulla"
    if (cur.phase === 'notte' && cur.step === 'intro' && before.phase !== 'notte') playSound('gufo', .32);
    else if (cur.phase === 'notte' && cur.step === 'lupi' && before.step !== 'lupi') playSound('ululato', .28);
    else if (cur.phase === 'mattina' && before.phase === 'notte') playSound('gallo');
    else if (cur.phase === 'fine' && before.phase !== 'fine') playSound(g.winner === 'lupi' ? 'ululato' : 'gallo');
  }, [moves, g.phase, g.nightStep, g.winner, enabled]);
}

/* ====================== MATTINA ====================== */

function Morning({ g, dispatch }: { g: GameState; dispatch: Dispatch }) {
  const m = g.morning!;
  const { flavor } = usePrefs();
  const lines = morningLinesFlavored(g, flavor);
  const needCoins = needsCoinDecision(g);
  return (
    <>
      <Phrase step={`Mattina del giorno ${g.night} · Leggi ad alta voce`} say={<MultiLine lines={lines} />} />
      {needCoins && <CoinChoice g={g} dispatch={dispatch} />}
      {m.coinDecision && <CoinDecisionNote g={g} d={m.coinDecision} />}
      <SecretNight g={g} />
      <Remind items={reminders(g)} />
      <ActionBar>
        <NextButton g={g} dispatch={dispatch} label="Inizia il giorno" />
      </ActionBar>
    </>
  );
}

function MultiLine({ lines }: { lines: string[] }) {
  return (
    <>
      {lines.map((l, i) => (
        <span key={i} className="line">
          {l}
        </span>
      ))}
    </>
  );
}

function CoinDecisionNote({ g, d }: { g: GameState; d: CoinDecision }) {
  const text =
    d.kind === 'rimanda'
      ? coinDeferral[d.reason ?? 'scelta']
      : d.kind === 'doppioVoto'
        ? `Doppio voto a ${nameOf(g, d.target)}: oggi vale 2 voti.`
        : `Scudo a ${nameOf(g, d.target)}: la prossima notte non può essere ucciso né trasformato.`;
  return (
    <div className="callout">
      <CoinIcon size={28} />
      <p>{text}</p>
    </div>
  );
}

function CoinChoice({ g, dispatch }: { g: GameState; dispatch: Dispatch }) {
  const [power, setPower] = useState<'doppioVoto' | 'scudo' | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const needed = majorityNeeded(alivePlayers(g).length);
  return (
    <section className="sub coins-choice card-panel">
      <h3>
        <CoinIcon size={24} /> Il villaggio ha 2 monete
      </h3>
      <p>Servono almeno <strong>{needed} voti</strong> prima sul potere, poi sul destinatario. Senza maggioranza assoluta, fate un ballottaggio tra i primi due, inclusi i pari merito.</p>
      <div className="seg wide-seg">
        <button className={`seg-btn${power === 'doppioVoto' ? ' sel' : ''}`} onClick={() => { setPower('doppioVoto'); setTarget(null); }}>
          Doppio voto
        </button>
        <button className={`seg-btn${power === 'scudo' ? ' sel' : ''}`} onClick={() => { setPower('scudo'); setTarget(null); }}>
          Scudo
        </button>
      </div>
      <p className="hint">
        {power === 'doppioVoto'
          ? 'Il destinatario vale 2 voti nella votazione di oggi.'
          : power === 'scudo'
            ? 'La prossima notte i lupi non potranno uccidere né trasformare chi riceve lo scudo.'
            : 'Registra la scelta che ha raggiunto la maggioranza.'}
      </p>
      {power && (
        <PlayerGrid g={g} players={alivePlayers(g)} selected={target ? [target] : []} onPick={setTarget} showRoles={false} />
      )}
      <div className="row">
        {power ? (
          <button className="btn ghost" onClick={() => { setPower(null); setTarget(null); }}>Indietro</button>
        ) : (
          <button className="btn ghost" onClick={() => dispatch({ type: 'COINS', decision: { kind: 'rimanda', reason: 'scelta' } })}>
            La maggioranza vuole rimandare
          </button>
        )}
        {power && (
          <button
            className="btn primary"
            disabled={!target}
            onClick={() => target && dispatch({ type: 'COINS', decision: { kind: power, target } })}
          >
            Usa le monete
          </button>
        )}
      </div>
      <button className="btn ghost wide" onClick={() => dispatch({ type: 'COINS', decision: { kind: 'rimanda', reason: power ? 'destinatario' : 'potere' } })}>
        Nessuna maggioranza sul {power ? 'destinatario' : 'potere'} dopo il ballottaggio
      </button>
    </section>
  );
}

function SecretNight({ g }: { g: GameState }) {
  const m = g.morning;
  if (!m) return null;
  const fate: Record<string, string> = {
    morto: 'è morto',
    protetto: 'salvato dal tenente',
    scudo: 'salvato dallo scudo',
    trasformato: 'era il lupetto: ora è lupo',
    criceto: 'era il criceto mannaro: i lupi non possono ucciderlo',
  };
  const tally = Object.entries(m.suspicionTally).sort((a, b) => b[1] - a[1]);
  return (
    <details className="secret">
      <summary>Dettagli segreti della notte</summary>
      <ul>
        <li>
          Vittima dei lupi:{' '}
          {m.victim ? `${nameOf(g, m.victim.id)} — ${fate[m.victim.fate]}` : 'nessuna (braccia incrociate)'}
        </li>
        {m.seerDead && <li>Criceto mannaro scoperto dal veggente: {nameOf(g, m.seerDead)} lascia il villaggio.</li>}
        {m.revived && <li>Riportato in vita dalla guaritrice: {nameOf(g, m.revived)}</li>}
        {m.owl && <li>Indicato dal gufo: {nameOf(g, m.owl)}</li>}
        <li>
          Sospetti validi: {tally.length ? tally.map(([id, v]) => `${nameOf(g, id)} ${v}`).join(', ') : 'nessuno'}
        </li>
        <li>
          Monete: {m.coinsBefore} → {m.coinsAfter}
          {m.capped ? ' (già al massimo)' : ''}
        </li>
      </ul>
    </details>
  );
}

/* ====================== GIORNO ====================== */

function Day({ g, dispatch }: { g: GameState; dispatch: Dispatch }) {
  const day = g.day!;
  const rem = reminders(g);
  const { flavor } = usePrefs();
  if (day.step === 'discussione') {
    return (
      <>
        <Phrase
          step={`Giorno ${g.night} · Discussione`}
          say={`Il villaggio discute: chi sono ${CAST.lupo.the}? Poi si vota.`}
        />
        <DiscussionTimer timerKey={`${g.id}-${g.night}`} />
        <Remind items={rem} />
        <ActionBar>
          <NextButton g={g} dispatch={dispatch} label="Passa alla votazione" />
        </ActionBar>
      </>
    );
  }
  if (day.step === 'voto') return <Vote g={g} dispatch={dispatch} rem={rem} />;
  return (
    <>
      <Phrase
        step={`Giorno ${g.night} · Esito`}
        say={dayOutcomeLine(g, flavor)}
      />
      {day.lastTally && <TallyView g={g} tally={day.lastTally} />}
      <Remind items={['Il doppio voto si azzera con la nuova notte.']} />
      <ActionBar>
        <NextButton g={g} dispatch={dispatch} label={`Inizia la notte ${g.night + 1}`} />
      </ActionBar>
    </>
  );
}

function TallyView({ g, tally }: { g: GameState; tally: Record<string, number> }) {
  const rows = Object.entries(tally).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return <p className="muted">Nessun voto espresso.</p>;
  const max = rows[0][1];
  return (
    <ul className="tally">
      {rows.map(([id, v]) => (
        <li key={id} className={v === max ? 'top' : ''}>
          <span>{nameOf(g, id)}</span>
          <span className="bar" style={{ width: `${(v / max) * 100}%` }} />
          <strong>{v}</strong>
        </li>
      ))}
    </ul>
  );
}

function Vote({ g, dispatch, rem }: { g: GameState; dispatch: Dispatch; rem: string[] }) {
  const day = g.day!;
  const [mode, setMode] = useState<'voti' | 'eliminato'>('voti');
  const voters = alivePlayers(g);
  const cands = dayCandidates(g);
  const [votes, setVotes] = useState<Record<string, string | null>>({});
  const [i, setI] = useState(0);
  const [elim, setElim] = useState<string | null | undefined>(undefined);
  const [blocked, setBlocked] = useBlocked();
  const title = day.round === 2 ? 'Ballottaggio' : 'Votazione';
  const owl = day.round === 1 && g.owlToday && g.players.find((p) => p.id === g.owlToday)?.alive ? g.owlToday : null;

  const done = i >= voters.length;
  const tally = useMemo(() => tallyDayVotes(g, votes), [g, votes]);
  const { winner, runoff } = dayVoteResult(g, tally);
  const needed = dayMajority(g);

  const cast = (target: string | null) => {
    const v = voters[i];
    setVotes({ ...votes, [v.id]: target });
    setI(i + 1);
  };

  return (
    <>
      <Phrase
        step={`Giorno ${g.night} · ${title}`}
        say={
          day.round === 2
            ? cands.length === 1
              ? `Chi vuole eliminare ${cands[0].name}? Gli altri si astengono.`
              : `Si rivota solo tra ${cands.map((c) => c.name).join(' e ')}.`
            : owl
              ? `Il gufo ha indicato ${nameOf(g, owl)}. Se non riceve la maggioranza assoluta, va al ballottaggio. Ora votate.`
              : 'È il momento di votare. Ognuno indichi chi eliminare.'
        }
      />
      <p className="hint">Maggioranza assoluta · almeno <strong>{needed} voti</strong>. Le astensioni non abbassano la soglia.</p>
      <div className="seg wide-seg" role="tablist">
        <button className={`seg-btn${mode === 'voti' ? ' sel' : ''}`} onClick={() => setMode('voti')}>
          Voto per voto
        </button>
        <button className={`seg-btn${mode === 'eliminato' ? ' sel' : ''}`} onClick={() => setMode('eliminato')}>
          Esito del tavolo
        </button>
      </div>

      {mode === 'voti' ? (
        done ? (
          <>
            <TallyView g={g} tally={tally} />
            <p className="progress">
              {winner
                ? `Esce ${nameOf(g, winner)}.`
                : runoff.length
                  ? `Al ballottaggio: ${runoff.map((id) => nameOf(g, id)).join(', ')}.`
                  : 'Nessuna maggioranza assoluta. Non esce nessuno.'}
            </p>
            <ActionBar>
              <button className="btn ghost" onClick={() => setI(i - 1)}>
                ← Correggi
              </button>
              <button className="btn primary" onClick={() => dispatch({ type: 'DAY_VOTES', votes })}>
                Conferma
              </button>
            </ActionBar>
          </>
        ) : (
          <>
            <p className="progress">
              Vota <strong>{voters[i].name}</strong> ({i + 1} di {voters.length})
              {g.doubleVote === voters[i].id && <span className="badge">doppio voto</span>}
            </p>
            <PlayerGrid
              g={g}
              players={cands}
              showRoles={false}
              selected={votes[voters[i].id] ? [votes[voters[i].id]!] : []}
              reason={(id) => (id === voters[i].id ? `${voters[i].name} non può votare se stesso.` : null)}
              onBlocked={setBlocked}
              onPick={cast}
            />
            <div className="row">
              <button className="btn ghost" disabled={i === 0} onClick={() => setI(i - 1)}>
                ← Indietro
              </button>
              <button className="btn ghost" onClick={() => cast(null)}>
                Astenuto
              </button>
            </div>
            <Blocked msg={blocked} />
          </>
        )
      ) : (
        <>
          <p className="hint">
            Seleziona solo chi ha ricevuto almeno {needed} voti.
            {day.round === 1 && ' Se ci sono voti ma manca la maggioranza, usa «Voto per voto» per calcolare il ballottaggio.'}
          </p>
          <PlayerGrid
            g={g}
            players={cands}
            showRoles={false}
            selected={elim ? [elim] : []}
            reason={(id) => manualMajorityError(g, id)}
            onBlocked={setBlocked}
            onPick={(id) => setElim(id)}
          />
          <Blocked msg={blocked} />
          <button className={`btn ghost wide${elim === null ? ' sel' : ''}`} onClick={() => setElim(null)}>
            {day.round === 1 ? 'Tutti astenuti' : 'Nessuna maggioranza'}
          </button>
          <ActionBar>
            <button
              className="btn primary"
              disabled={elim === undefined}
              onClick={() => elim !== undefined && dispatch({ type: 'DAY_ELIMINATE', target: elim })}
            >
              {elim
                ? owl && elim !== owl
                  ? `Ballottaggio: ${nameOf(g, elim)} e ${nameOf(g, owl)}`
                  : `Elimina ${nameOf(g, elim)}`
                : elim === undefined
                  ? 'Scegli l’esito'
                  : owl
                    ? `Ballottaggio per ${nameOf(g, owl)}`
                    : 'Conferma: nessuno'}
            </button>
          </ActionBar>
        </>
      )}
      <Remind items={rem} />
    </>
  );
}

/* ====================== VITTORIA ====================== */

function Victory({ g, home, onHome, onNewGame }: { g: GameState; home: string; onHome: () => void; onNewGame: () => void }) {
  const wolves = g.winner === 'lupi';
  const hamster = g.winner === 'criceto';
  const day = g.day;
  const { flavor } = usePrefs();
  const [story, setStory] = useState(false);
  const record = useMemo(() => toRecord(g, g.endedAt ?? new Date().toISOString()), [g]);
  return (
    <>
      {day?.eliminated ? (
        <Phrase step="Leggi ad alta voce" say={dayOutcomeLine(g, flavor)} />
      ) : g.morning ? (
        <Phrase step="Leggi ad alta voce" say={<MultiLine lines={morningLinesFlavored(g, flavor)} />} />
      ) : null}
      <section className={`victory ${wolves ? 'v-wolves' : hamster ? 'v-hamster' : 'v-village'}`}>
        {wolves ? (
          <HowlingWolf className="v-art" />
        ) : hamster ? (
          <div className="v-art v-art-role">
            <RoleScene role="criceto" width={150} />
          </div>
        ) : (
          <Village className="v-art" />
        )}
        <h1>{WIN[g.winner!]}</h1>
        <p>{victoryLine(g, flavor)}</p>
        <p className="muted">Notti giocate: {g.night}. La partita è stata salvata nello storico.</p>
        <button className="btn wide story-btn" onClick={() => setStory(true)}>
          <ScrollIcon size={22} /> Racconto della partita
        </button>
      </section>
      {story && <StorySheet record={record} onClose={() => setStory(false)} />}
      <NightRecap record={record} />
      <RoleList g={g} />
      <ActionBar>
        <button className="btn ghost" onClick={onHome}>
          {home}
        </button>
        <button className="btn primary" onClick={onNewGame}>
          Nuova partita
        </button>
      </ActionBar>
    </>
  );
}

export function RoleList({ g }: { g: GameState }) {
  const sorted = [...g.players].sort((a, b) => roleRank(a) - roleRank(b));
  return (
    <ul className="rolelist">
      {sorted.map((p) => (
        <li key={p.id} className={p.alive ? '' : 'dead'}>
          <span className="rl-name">{p.name}</span>
          <span className="rl-role">
            {p.hidden ? 'da scoprire' : CAST[p.role].name}
            {p.role === 'lupetto' && g.lupettoTransformedNight !== null ? ` (lupo dalla notte ${g.lupettoTransformedNight})` : ''}
            {p.role === 'mitomane' && g.mythoman ? ` (${g.mythoman})` : ''}
          </span>
          <span className="rl-state">
            {p.alive ? 'vivo' : p.death ? `morto (${p.death.phase} ${p.death.n})` : 'morto'}
          </span>
        </li>
      ))}
    </ul>
  );
}

const RANK: Role[] = ['lupo', 'lupetto', 'indemoniato', 'mitomane', 'veggente', 'tenente', 'medium', 'guaritrice', 'gufo', 'criceto', 'cittadino'];
function roleRank(p: Player) {
  return p.hidden ? RANK.length : RANK.indexOf(p.role);
}


import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CoinDecision, GameAction, GameHistory, GameState, NightStep, Player } from '../../logic';
import {
  ROLES,
  alivePlayers,
  awakeWolves,
  bracciaAvailability,
  canUndo,
  currentSuspectCaller,
  dayCandidates,
  doubleVisionAvailability,
  falseTrailAvailability,
  falseTrailTargetError,
  lupettoSignal,
  morningLines,
  nameOf,
  needsCoinDecision,
  protectTargetError,
  reminders,
  roleAlive,
  seerTargetError,
  silenceAvailability,
  silenceTargetError,
  tallyDayVotes,
  topOf,
  validateAction,
  victimError,
} from '../../logic';
import { BracciaIcon, CoinIcon, DoubleEyeIcon, PawIcon, SilenceIcon, UndoIcon } from '../art/icons';
import { HowlingWolf, Village } from '../art/Scene';
import { Blocked, DeadRole, Phrase, PlayerGrid, Remind, useBlocked } from '../components';
import { playSound } from '../sounds';

type Dispatch = (a: GameAction | { type: 'UNDO' }) => void;

const STEPS: NightStep[] = ['intro', 'sospetti', 'lupi', 'tenente', 'lupetto', 'veggente', 'giro'];
const STEP_LABEL: Record<NightStep, string> = {
  intro: 'Il villaggio dorme',
  sospetti: 'Sospetti',
  lupi: 'Lupi',
  tenente: 'Tenente',
  lupetto: 'Lupetto',
  veggente: 'Veggente',
  giro: 'Giro del tavolo',
};

interface Props {
  history: GameHistory;
  dispatch: Dispatch;
  sounds: boolean;
  onHome: () => void;
  onNewGame: () => void;
}

export function Game({ history, dispatch, sounds, onHome, onNewGame }: Props) {
  const g = history.present;
  useAmbientSounds(history, sounds);
  const undo = canUndo(history);
  const key = `${g.night}-${g.phase}-${g.nightStep}-${g.day?.step ?? ''}-${g.day?.round ?? ''}`;

  let body: ReactNode;
  if (g.phase === 'fine') body = <Victory g={g} onHome={onHome} onNewGame={onNewGame} />;
  else if (g.phase === 'notte') body = <Night key={key} g={g} dispatch={dispatch} />;
  else if (g.phase === 'mattina') body = <Morning key={key} g={g} dispatch={dispatch} />;
  else body = <Day key={key} g={g} dispatch={dispatch} />;

  return (
    <div className="screen game">
      {body}
      <div className="undo-row">
        <button className="btn ghost small" disabled={!undo} onClick={() => dispatch({ type: 'UNDO' })}>
          <UndoIcon size={18} /> Annulla ultima azione
        </button>
      </div>
    </div>
  );
}

function useAmbientSounds(history: GameHistory, enabled: boolean) {
  const prev = useRef<{ len: number; phase: string; step: string } | null>(null);
  const g = history.present;
  useEffect(() => {
    const cur = { len: history.past.length, phase: g.phase, step: g.nightStep };
    const before = prev.current;
    prev.current = cur;
    if (!enabled || !before || cur.len <= before.len) return; // niente suoni all'avvio o dopo "Annulla"
    if (cur.phase === 'notte' && cur.step === 'intro' && before.phase !== 'notte') playSound('gufo');
    else if (cur.phase === 'notte' && cur.step === 'lupi' && before.step !== 'lupi') playSound('ululato');
    else if (cur.phase === 'mattina' && before.phase === 'notte') playSound('gallo');
    else if (cur.phase === 'fine' && before.phase !== 'fine') playSound(g.winner === 'lupi' ? 'ululato' : 'gallo');
  }, [history.past.length, g.phase, g.nightStep, g.winner, enabled]);
}

function ActionBar({ children }: { children: ReactNode }) {
  return <div className="actionbar">{children}</div>;
}

function NextButton({ g, dispatch, label }: { g: GameState; dispatch: Dispatch; label: string }) {
  const err = validateAction(g, { type: 'NEXT' });
  return (
    <button className="btn primary" disabled={!!err} title={err ?? undefined} onClick={() => dispatch({ type: 'NEXT' })}>
      {label}
    </button>
  );
}

/* ====================== NOTTE ====================== */

function Night({ g, dispatch }: { g: GameState; dispatch: Dispatch }) {
  const idx = STEPS.indexOf(g.nightStep) + 1;
  const stepLabel = `Notte ${g.night} · Passo ${idx} di ${STEPS.length} · ${STEP_LABEL[g.nightStep]}`;
  const rem = reminders(g);
  switch (g.nightStep) {
    case 'intro':
      return (
        <>
          <Phrase step={stepLabel} say="Buonanotte villaggio. Chiudete gli occhi e tamburellate piano." />
          <Remind items={rem} />
          <ActionBar>
            <NextButton g={g} dispatch={dispatch} label="Avanti: sospetti" />
          </ActionBar>
        </>
      );
    case 'sospetti':
      return <Suspects g={g} dispatch={dispatch} stepLabel={stepLabel} rem={rem} />;
    case 'lupi':
      return <Wolves g={g} dispatch={dispatch} stepLabel={stepLabel} rem={rem} />;
    case 'tenente':
      return <Tenente g={g} dispatch={dispatch} stepLabel={stepLabel} rem={rem} />;
    case 'lupetto':
      return <Lupetto g={g} dispatch={dispatch} stepLabel={stepLabel} rem={rem} />;
    case 'veggente':
      return <Seer g={g} dispatch={dispatch} stepLabel={stepLabel} rem={rem} />;
    case 'giro':
      return (
        <>
          <Phrase step={stepLabel} say="Fai il giro del tavolo." />
          {g.draft.silence && (
            <div className="callout">
              <SilenceIcon size={28} />
              <p>
                Tocca sulla spalla <strong>{nameOf(g, g.draft.silence)}</strong>: domani è zittito.
              </p>
            </div>
          )}
          <Remind items={rem} />
          <ActionBar>
            <NextButton g={g} dispatch={dispatch} label="Arriva il mattino" />
          </ActionBar>
        </>
      );
  }
}

interface StepProps {
  g: GameState;
  dispatch: Dispatch;
  stepLabel: string;
  rem: string[];
}

function Suspects({ g, dispatch, stepLabel, rem }: StepProps) {
  const caller = currentSuspectCaller(g)!;
  const [blocked, setBlocked] = useBlocked();
  const others = alivePlayers(g).filter((p) => p.id !== caller.id);
  const counts = caller.role === 'cittadino';
  return (
    <>
      <Phrase step={stepLabel} say={<>{caller.name}, indica un sospettato.</>} />
      <p className="progress">
        Chiamato {g.draft.suspectIndex + 1} di {g.draft.suspectOrder.length} ·{' '}
        <span className={counts ? 'counts' : 'nocount'}>
          {counts ? 'il suo voto conta' : `${ROLES[caller.role].name}: il voto non conta`}
        </span>
      </p>
      <PlayerGrid
        g={g}
        players={others}
        onPick={(id) => dispatch({ type: 'SUSPECT', target: id })}
        onBlocked={setBlocked}
      />
      <button className="btn ghost wide" onClick={() => dispatch({ type: 'SUSPECT', target: null })}>
        Nessuno
      </button>
      <Blocked msg={blocked} />
      <Remind items={rem} />
    </>
  );
}

function Wolves({ g, dispatch, stepLabel, rem }: StepProps) {
  const [blocked, setBlocked] = useBlocked();
  const [kill, setKill] = useState<string | null>(null);
  const [braccia, setBraccia] = useState(false);
  const [silence, setSilence] = useState<string | null>(null);
  const [trail, setTrail] = useState<string | null>(null);
  const [showTrail, setShowTrail] = useState(false);
  const alive = alivePlayers(g);
  const wolves = awakeWolves(g);
  const bra = bracciaAvailability(g);
  const sil = silenceAvailability(g);
  const ft = falseTrailAvailability(g);

  const action: GameAction | null =
    kill || braccia
      ? {
          type: 'WOLVES',
          choice: braccia ? { kind: 'braccia' } : { kind: 'uccidi', target: kill! },
          silence,
          falseTrail: trail,
        }
      : null;
  const err = action ? validateAction(g, action) : 'Scegli una vittima o le braccia incrociate.';

  return (
    <>
      <Phrase step={stepLabel} say="Buongiorno lupi, chi volete uccidere?" close="Buonanotte lupi." />
      <p className="progress">
        Si svegliano: <strong>{wolves.map((w) => w.name).join(', ')}</strong>
      </p>
      <PlayerGrid
        g={g}
        players={alive}
        selected={kill && !braccia ? [kill] : []}
        reason={(id) => victimError(g, id)}
        onBlocked={setBlocked}
        onPick={(id) => {
          setBraccia(false);
          setKill(kill === id ? null : id);
        }}
      />
      <button
        className={`btn wide toggle${braccia ? ' sel' : ''}${bra.ok ? '' : ' off'}`}
        aria-pressed={braccia}
        aria-disabled={!bra.ok}
        onClick={() => {
          if (!bra.ok) return setBlocked(bra.reason!);
          setBraccia(!braccia);
          setKill(null);
        }}
      >
        <BracciaIcon size={22} /> Braccia incrociate
      </button>

      {(
        <section className="sub">
          <h3>
            <SilenceIcon size={20} /> «Volete zittire qualcuno?»
          </h3>
          {sil.ok ? (
            <>
              <PlayerGrid
                g={g}
                players={alive}
                selected={silence ? [silence] : []}
                reason={(id) => silenceTargetError(g, id)}
                onBlocked={setBlocked}
                onPick={(id) => setSilence(silence === id ? null : id)}
              />
              <p className="hint">Facoltativo. Tocca di nuovo per togliere la scelta.</p>
            </>
          ) : (
            <p className="hint">{sil.reason}</p>
          )}
        </section>
      )}

      <section className="sub">
        <h3>
          <PawIcon size={20} /> Falsa traccia
        </h3>
        {!ft.ok ? (
          <p className="hint">{ft.reason}</p>
        ) : !showTrail ? (
          <button className="btn ghost wide" onClick={() => setShowTrail(true)}>
            I lupi vogliono posare la falsa traccia
          </button>
        ) : (
          <>
            <PlayerGrid
              g={g}
              players={alive}
              selected={trail ? [trail] : []}
              reason={(id) => falseTrailTargetError(g, id)}
              onBlocked={setBlocked}
              onPick={(id) => setTrail(trail === id ? null : id)}
            />
            <p className="hint">Una volta a partita. Tocca di nuovo per togliere la scelta.</p>
          </>
        )}
      </section>

      <Blocked msg={blocked} />
      <Remind items={rem} />
      <ActionBar>
        <span className="err-hint">{action && err ? err : ''}</span>
        <button className="btn primary" disabled={!!err} onClick={() => action && dispatch(action)}>
          Conferma · Buonanotte lupi
        </button>
      </ActionBar>
    </>
  );
}

function Tenente({ g, dispatch, stepLabel, rem }: StepProps) {
  const [blocked, setBlocked] = useBlocked();
  const [target, setTarget] = useState<string | null>(null);
  const alive = roleAlive(g, 'tenente');
  return (
    <>
      <Phrase step={stepLabel} say="Buongiorno tenente, chi vuoi proteggere?" close="Buonanotte tenente." />
      {alive ? (
        <>
          <PlayerGrid
            g={g}
            players={alivePlayers(g)}
            selected={target ? [target] : []}
            reason={(id) => protectTargetError(g, id)}
            onBlocked={setBlocked}
            onPick={(id) => setTarget(id)}
          />
          <Blocked msg={blocked} />
        </>
      ) : (
        <DeadRole />
      )}
      <Remind items={rem} />
      <ActionBar>
        {alive ? (
          <button
            className="btn primary"
            disabled={!target}
            onClick={() => target && dispatch({ type: 'PROTECT', target })}
          >
            Conferma · Buonanotte tenente
          </button>
        ) : (
          <NextButton g={g} dispatch={dispatch} label="Fatto: avanti" />
        )}
      </ActionBar>
    </>
  );
}

function Lupetto({ g, dispatch, stepLabel, rem }: StepProps) {
  const sig = lupettoSignal(g);
  return (
    <>
      <Phrase step={stepLabel} say="Buongiorno lupetto." close="Buonanotte lupetto." />
      {sig === 'morto' ? (
        <DeadRole />
      ) : sig === 'gia-lupo' ? (
        <div className="signal cover-step card-panel">
          <p className="big">Copertura</p>
          <p>È già lupo e si sveglia con i lupi: chiama, aspetta qualche secondo, poi chiudi.</p>
        </div>
      ) : (
        <div className={`signal card-panel ${sig === 'si' ? 'yes' : 'no'}`}>
          <p className="huge">{sig === 'si' ? 'SÌ' : 'NO'}</p>
          <p>{sig === 'si' ? 'Trasformato questa notte: fagli segno di SÌ.' : 'Non trasformato: fagli segno di NO.'}</p>
        </div>
      )}
      <Remind items={rem} />
      <ActionBar>
        <NextButton g={g} dispatch={dispatch} label="Avanti: veggente" />
      </ActionBar>
    </>
  );
}

function Seer({ g, dispatch, stepLabel, rem }: StepProps) {
  const [blocked, setBlocked] = useBlocked();
  const [double, setDouble] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const alive = roleAlive(g, 'veggente');
  const dv = doubleVisionAvailability(g);
  const res = g.draft.seer;
  const max = double ? 2 : 1;

  const pick = (id: string) => {
    if (sel.includes(id)) setSel(sel.filter((x) => x !== id));
    else setSel(max === 1 ? [id] : [...sel, id].slice(-2));
  };

  return (
    <>
      <Phrase
        step={stepLabel}
        say={double ? 'Buongiorno veggente, di chi vuoi sapere? (doppia visione)' : 'Buongiorno veggente, di chi vuoi sapere?'}
        close="Buonanotte veggente."
      />
      {!alive ? (
        <DeadRole />
      ) : res ? (
        <div className="seer-results">
          {res.targets.map((id) => (
            <div key={id} className={`signal card-panel ${res.results[id] ? 'yes' : 'no'}`}>
              <p className="sig-name">{nameOf(g, id)}</p>
              <p className="huge">{res.results[id] ? 'SÌ' : 'NO'}</p>
            </div>
          ))}
        </div>
      ) : (
        <>
          <button
            className={`btn wide toggle${double ? ' sel' : ''}${dv.ok ? '' : ' off'}`}
            aria-pressed={double}
            aria-disabled={!dv.ok}
            onClick={() => {
              if (!dv.ok) return setBlocked(dv.reason!);
              setDouble(!double);
              setSel(sel.slice(0, 1));
            }}
          >
            <DoubleEyeIcon size={22} /> Doppia visione {dv.ok ? '(una volta a partita)' : '(già usata)'}
          </button>
          <PlayerGrid
            g={g}
            players={alivePlayers(g)}
            selected={sel}
            reason={(id) => seerTargetError(g, id)}
            onBlocked={setBlocked}
            onPick={pick}
          />
          <Blocked msg={blocked} />
        </>
      )}
      <Remind items={rem} />
      <ActionBar>
        {alive && !res ? (
          <button
            className="btn primary"
            disabled={sel.length !== max}
            onClick={() => dispatch({ type: 'SEE', targets: sel })}
          >
            Mostra la risposta
          </button>
        ) : (
          <NextButton g={g} dispatch={dispatch} label="Avanti: giro del tavolo" />
        )}
      </ActionBar>
    </>
  );
}

/* ====================== MATTINA ====================== */

function Morning({ g, dispatch }: { g: GameState; dispatch: Dispatch }) {
  const m = g.morning!;
  const lines = morningLines(g);
  const needCoins = needsCoinDecision(g);
  return (
    <>
      <Phrase step={`Mattina del giorno ${g.night} · Leggi ad alta voce`} say={<MultiLine lines={lines} />} />
      {needCoins && <CoinChoice g={g} dispatch={dispatch} />}
      {m.coinDecision && <CoinDecisionNote g={g} d={m.coinDecision} />}
      {g.silencedToday && (
        <div className="callout">
          <SilenceIcon size={28} />
          <p>
            Oggi <strong>{nameOf(g, g.silencedToday)}</strong> è zittito: non parla e non fa segni, ma vota.
          </p>
        </div>
      )}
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
      ? 'Monete rimandate: restano 2 fino a domattina.'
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
  return (
    <section className="sub coins-choice card-panel">
      <h3>
        <CoinIcon size={24} /> Il villaggio ha 2 monete
      </h3>
      <p>Il tavolo sceglie a maggioranza il potere e il destinatario.</p>
      <div className="seg wide-seg">
        <button className={`seg-btn${power === 'doppioVoto' ? ' sel' : ''}`} onClick={() => setPower('doppioVoto')}>
          Doppio voto
        </button>
        <button className={`seg-btn${power === 'scudo' ? ' sel' : ''}`} onClick={() => setPower('scudo')}>
          Scudo
        </button>
      </div>
      <p className="hint">
        {power === 'doppioVoto'
          ? 'Il destinatario vale 2 voti nella votazione di oggi.'
          : power === 'scudo'
            ? 'Il destinatario non può essere ucciso né trasformato la prossima notte.'
            : 'Se il tavolo è in parità, rimandate: le monete restano fino a domattina.'}
      </p>
      {power && (
        <PlayerGrid g={g} players={alivePlayers(g)} selected={target ? [target] : []} onPick={setTarget} showRoles={false} />
      )}
      <div className="row">
        <button className="btn ghost" onClick={() => dispatch({ type: 'COINS', decision: { kind: 'rimanda' } })}>
          Parità: rimanda
        </button>
        <button
          className="btn primary"
          disabled={!power || !target}
          onClick={() => power && target && dispatch({ type: 'COINS', decision: { kind: power, target } })}
        >
          Usa le monete
        </button>
      </div>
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
        <li>
          Sospetti dei cittadini: {tally.length ? tally.map(([id, v]) => `${nameOf(g, id)} ${v}`).join(', ') : 'nessuno'}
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
  if (day.step === 'discussione') {
    return (
      <>
        <Phrase
          step={`Giorno ${g.night} · Discussione`}
          say="Il villaggio discute: chi sono i lupi? Poi si vota."
        />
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
        say={
          day.eliminated
            ? `Il villaggio ha eliminato ${nameOf(g, day.eliminated)}.`
            : day.finalTie
              ? 'Parità anche al ballottaggio: oggi non esce nessuno.'
              : 'Oggi non esce nessuno.'
        }
      />
      {day.lastTally && <TallyView g={g} tally={day.lastTally} />}
      <Remind items={['Zittito e doppio voto si azzerano con la nuova notte.']} />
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

  const done = i >= voters.length;
  const tally = useMemo(() => tallyDayVotes(g, votes), [g, votes]);
  const top = topOf(tally);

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
            ? `Si rivota solo tra ${cands.map((c) => c.name).join(' e ')}.`
            : 'È il momento di votare. Ognuno indichi chi eliminare.'
        }
      />
      <div className="seg wide-seg" role="tablist">
        <button className={`seg-btn${mode === 'voti' ? ' sel' : ''}`} onClick={() => setMode('voti')}>
          Voto per voto
        </button>
        <button className={`seg-btn${mode === 'eliminato' ? ' sel' : ''}`} onClick={() => setMode('eliminato')}>
          Solo l’eliminato
        </button>
      </div>

      {mode === 'voti' ? (
        done ? (
          <>
            <TallyView g={g} tally={tally} />
            <p className="progress">
              {top.length === 1
                ? `Esce ${nameOf(g, top[0])}.`
                : top.length > 1
                  ? day.round === 1
                    ? 'Parità: si andrà al ballottaggio.'
                    : 'Parità al ballottaggio: non esce nessuno.'
                  : 'Nessun voto: non esce nessuno.'}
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
          <PlayerGrid
            g={g}
            players={cands}
            showRoles={false}
            selected={elim ? [elim] : []}
            onPick={(id) => setElim(id)}
          />
          <button className={`btn ghost wide${elim === null ? ' sel' : ''}`} onClick={() => setElim(null)}>
            Non esce nessuno
          </button>
          <ActionBar>
            <button
              className="btn primary"
              disabled={elim === undefined}
              onClick={() => elim !== undefined && dispatch({ type: 'DAY_ELIMINATE', target: elim })}
            >
              {elim ? `Elimina ${nameOf(g, elim)}` : elim === null ? 'Conferma: nessuno' : 'Scegli l’esito'}
            </button>
          </ActionBar>
        </>
      )}
      <Remind items={rem} />
    </>
  );
}

/* ====================== VITTORIA ====================== */

function Victory({ g, onHome, onNewGame }: { g: GameState; onHome: () => void; onNewGame: () => void }) {
  const wolves = g.winner === 'lupi';
  const day = g.day;
  return (
    <>
      {day?.eliminated ? (
        <Phrase step="Leggi ad alta voce" say={`Il villaggio ha eliminato ${nameOf(g, day.eliminated)}.`} />
      ) : g.morning ? (
        <Phrase step="Leggi ad alta voce" say={<MultiLine lines={morningLines(g)} />} />
      ) : null}
      <section className={`victory ${wolves ? 'v-wolves' : 'v-village'}`}>
        {wolves ? <HowlingWolf className="v-art" /> : <Village className="v-art" />}
        <h1>{wolves ? 'Vincono i lupi' : 'Vince il villaggio'}</h1>
        <p>
          {wolves
            ? 'Il branco ha preso il villaggio. Le case restano buie.'
            : 'Il sole sorge su un villaggio finalmente tranquillo.'}
        </p>
        <p className="muted">Notti giocate: {g.night}. La partita è stata salvata nello storico.</p>
      </section>
      <RoleList g={g} />
      <ActionBar>
        <button className="btn ghost" onClick={onHome}>
          Home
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
            {ROLES[p.role].name}
            {p.role === 'lupetto' && g.lupettoTransformedNight !== null ? ` (lupo dalla notte ${g.lupettoTransformedNight})` : ''}
          </span>
          <span className="rl-state">
            {p.alive ? 'vivo' : p.death ? `morto (${p.death.phase} ${p.death.n})` : 'morto'}
          </span>
        </li>
      ))}
    </ul>
  );
}

const RANK = { lupo: 0, lupetto: 1, veggente: 2, tenente: 3, cittadino: 4 } as const;
function roleRank(p: Player) {
  return RANK[p.role];
}


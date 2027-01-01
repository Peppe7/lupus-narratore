import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CoinDecision, GameState, Role, Player } from '../../logic';
import {
  CAST,
  actorsNow,
  alivePlayers,
  coinDeferral,
  coinTargetError,
  coinsOn,
  dayCandidates,
  dayOutcomeLines,
  dayVoteResult,
  dayVoters,
  hamsterWinner,
  listNames,
  majorityNeeded,
  manualPartner,
  expelTargetError,
  morningLinesFlavored,
  victoryLines,
  nameOf,
  onCard,
  needsCoinDecision,
  randomMove,
  randomVote,
  reminders,
  swapLines,
  tallyDayVotes,
} from '../../logic';
import { CoinIcon, UndoIcon } from '../art/icons';
import { Blocked, Board, Phrase, PlayerGrid, Remind, useBlocked } from '../components';
import { NameList, namesOrCount } from '../NameList';
import { useSettled } from '../hooks';
import { playSound } from '../sounds';
import { loadVotes, saveVotes } from '../storage';
import { pauseTimer, stopBell } from '../timer';
import { Night } from './Night';
import { Sheet } from '../Sheet';
import { ActionBar, NextButton, Option, usePrefs, type Dispatch } from './shared';
import { Recap, Winners } from '../Finale';
import { DiscussionTimer, timerKeyOf } from './Timer';


interface Props {
  /** Si sta guardando un'altra scheda. */
  hidden: boolean;
  g: GameState;
  /** Mosse che si possono ancora annullare. */
  moves: number;
  /** Numero della mossa: cresce anche quando `moves` è al massimo. Serve ai suoni. */
  turn?: number;
  dispatch: Dispatch;
  sounds: boolean;
  /** «Home» accanto a «Nuova partita». Nelle stanze non c'è. */
  onHome?: () => void;
  onNewGame: () => void;
}

/** Cambia a ogni passo: la pagina torna in cima. */
export const sceneOf = (g: GameState) => `${g.phase}-${g.nightStep}-${g.night}-${g.day?.step}-${g.day?.round}-${g.draft.suspectIndex}`;

export function Game({ hidden, g, moves, turn = moves, dispatch, sounds, onHome, onNewGame }: Props) {
  useAmbientSounds(g, turn, sounds);
  const step = g.day?.step;
  // Finita la votazione, o annullata, i voti segnati a metà non servono più.
  useEffect(() => {
    if (step !== 'voto') saveVotes(null);
  }, [step]);
  // Fuori dalla discussione la campana non suona; se ci si torna annullando, il timer riprende da dov'era.
  useEffect(() => {
    if (step !== 'discussione') pauseTimer();
  }, [step]);
  useEffect(() => stopBell, []);
  const { phones } = usePrefs();
  const key = `${g.night}-${g.phase}-${g.nightStep}-${g.day?.step ?? ''}-${g.day?.round ?? ''}`;

  let body: ReactNode;
  if (g.phase === 'fine') body = <Victory g={g} onHome={onHome} onNewGame={onNewGame} />;
  else if (g.phase === 'notte') body = <Night key={key} g={g} dispatch={dispatch} />;
  else if (g.phase === 'mattina') body = <Morning key={key} g={g} dispatch={dispatch} />;
  else body = <Day key={key} g={g} dispatch={dispatch} />;

  return (
    <div className="screen game" hidden={hidden}>
      {/* Sulla plancia si vede già chi è fuori. */}
      {g.phase !== 'fine' && !phones && <Fallen g={g} />}
      <BotTurn g={g} dispatch={dispatch} />
      {g.day?.drawn && <p className="hint">Parità al ballottaggio decisivo. L’app ha sorteggiato chi esce tra i più votati.</p>}
      {body}
      <div className="undo-row">
        <button className="btn ghost small" disabled={!moves} onClick={() => dispatch({ type: 'UNDO' })}>
          <UndoIcon size={18} /> Annulla ultima azione
        </button>
        {/* Con le stanze si toglie anche dalla stanza: il comando è fra quelli della stanza. */}
        {g.phase !== 'fine' && !phones && <Expel g={g} dispatch={dispatch} />}
      </div>
    </div>
  );
}

/** Narratore al Tavolo: quando tocca a un giocatore di prova, la sua scelta la fa l'app. */
function BotTurn({ g, dispatch }: { g: GameState; dispatch: Dispatch }) {
  const { bots } = usePrefs();
  const [chain, setChain] = useState(false);
  const who = bots?.size ? actorsNow(g) : [];
  // Se nel gruppo c'è una persona vera, decide lei.
  const turn = who.length > 0 && who.every((p) => bots!.has(p.id));
  const suspects = g.nightStep === 'sospetti';
  const move = () => {
    const a = randomMove(g, Math.random);
    if (a) dispatch(a);
  };
  // Nei sospetti i bot indicano uno dopo l'altro, fino alla prossima persona vera.
  useEffect(() => {
    if (!chain) return;
    if (turn && suspects) move();
    else setChain(false);
  }, [chain, g]);
  if (!turn) return null;
  return (
    <div className="callout bot-turn">
      <p>
        Tocca a <strong>{who.map((p) => p.name).join(', ')}</strong>
      </p>
      <button className="btn small" disabled={chain} onClick={() => (suspects ? setChain(true) : move())}>
        {suspects ? 'Fai indicare i bot' : who.length > 1 ? 'Fai scegliere i bot' : 'Fai scegliere il bot'}
      </button>
    </div>
  );
}

/** Una persona deve andare via: chi narra la toglie, e la partita continua. */
function Expel({ g, dispatch }: { g: GameState; dispatch: Dispatch }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const who = g.players.find((p) => p.id === picked);
  const list = g.players.filter((p) => !p.gone);
  const blocked = expelTargetError(g, list[0].id);
  const close = () => {
    setOpen(false);
    setPicked(null);
  };
  return (
    <>
      <button className="btn ghost small" onClick={() => setOpen(true)}>
        Togli un giocatore
      </button>
      {open && !who && (
        <Sheet title="Chi lascia la partita?" onClose={close}>
          {blocked ? (
            <p className="muted">{blocked}</p>
          ) : (
            <div className="kick-list">
              {list.map((p) => (
                <button key={p.id} className="btn" onClick={() => setPicked(p.id)}>
                  {p.name}
                  {!p.alive && <small className="muted"> · già fuori</small>}
                </button>
              ))}
            </div>
          )}
          <button className="btn ghost wide" autoFocus onClick={close}>
            {blocked ? 'Ho capito' : 'Annulla'}
          </button>
        </Sheet>
      )}
      {open && who && (
        <Sheet title={`Togliere ${who.name}?`} onClose={close}>
          <p className="muted">
            Esce subito dalla partita e la sua carta resta segreta. Non diventa un fantasma, non può tornare in vita e un eventuale legame di Cupido si scioglie.
            Se sbagli, usa «Annulla ultima azione».
          </p>
          <button
            className="btn primary wide"
            onClick={() => {
              close();
              dispatch({ type: 'EXPEL', target: who.id });
            }}
          >
            Togli {who.name}
          </button>
          <button className="btn ghost wide" autoFocus onClick={() => setPicked(null)}>
            Scegli un’altra persona
          </button>
        </Sheet>
      )}
    </>
  );
}

/** Chi è già fuori, sempre in vista. */
function Fallen({ g }: { g: GameState }) {
  const out = g.players.filter((p) => !p.alive);
  if (!out.length) return null;
  return (
    <p className="fallen-line">
      <strong>Eliminati ({out.length}):</strong> {out.map((p) => (g.ghosts?.includes(p.id) ? `${p.name} (fantasma)` : p.name)).join(', ')}
    </p>
  );
}

function useAmbientSounds(g: GameState, turn: number, enabled: boolean) {
  const prev = useRef<{ turn: number; phase: string; step: string } | null>(null);
  useEffect(() => {
    const cur = { turn, phase: g.phase, step: g.nightStep };
    const before = prev.current;
    prev.current = cur;
    if (!enabled || !before || cur.turn <= before.turn) return; // niente suoni all'avvio o dopo "Annulla"
    if (cur.phase === 'notte' && cur.step === 'intro' && before.phase !== 'notte') playSound('gufo', .32);
    else if (cur.phase === 'notte' && cur.step === 'lupi' && before.step !== 'lupi') playSound('ululato', .28);
    else if (cur.phase === 'mattina' && before.phase === 'notte') playSound('gallo');
    else if (cur.phase === 'fine' && before.phase !== 'fine') playSound(g.winner === 'lupi' ? 'ululato' : 'gallo');
  }, [turn, g.phase, g.nightStep, g.winner, enabled]);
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
      {m.scared && needCoins && <p className="hint">{nameOf(g, m.scared)} non vota nemmeno sulle monete.</p>}
      {needCoins && <CoinChoice g={g} dispatch={dispatch} />}
      {m.coinDecision && <CoinDecisionNote g={g} d={m.coinDecision} />}
      {!needCoins && <Board g={g} />}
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
        : `Scudo a ${nameOf(g, d.target)}: la prossima notte blocca solo il morso e la conseguente trasformazione.`;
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
  /** Monete da rimandare: il motivo scelto, ancora da confermare. */
  const [defer, setDefer] = useState<'scelta' | 'potere' | 'destinatario' | null>(null);
  const [blocked, setBlocked] = useBlocked();
  const { bots } = usePrefs();
  const choose = (p: typeof power, t: string | null = null, d: typeof defer = null) => {
    setPower(p);
    setTarget(t);
    setDefer(d);
  };
  const none = power ? 'destinatario' : 'potere';
  const needed = majorityNeeded(dayVoters(g).length);
  return (
    <section className="sub coins-choice card-panel">
      <h3>
        <CoinIcon size={24} /> Il villaggio ha 2 monete
      </h3>
      <p>Servono almeno <strong>{needed} voti</strong> prima sul potere, poi sul destinatario. Senza maggioranza assoluta, fate un ballottaggio tra i primi due, inclusi i pari merito.</p>
      <div className="seg wide-seg">
        <button className={`seg-btn${power === 'doppioVoto' ? ' sel' : ''}`} onClick={() => choose('doppioVoto')}>
          Doppio voto
        </button>
        <button className={`seg-btn${power === 'scudo' ? ' sel' : ''}`} onClick={() => choose('scudo')}>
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
      {!power && <Board g={g} />}
      {power && (
        <PlayerGrid
          g={g}
          players={alivePlayers(g)}
          selected={target ? [target] : []}
          reason={(id) => coinTargetError(g, power, id)}
          onBlocked={setBlocked}
          onPick={(id) => choose(power, id)}
          showRoles={false}
        />
      )}
      <Blocked msg={blocked} />
      {!power && (
        <Option on={defer === 'scelta'} onPick={() => choose(null, null, 'scelta')}>
          La maggioranza vuole rimandare
        </Option>
      )}
      <Option on={defer === none} onPick={() => choose(power, null, none)}>
        Nessuna maggioranza sul {none} dopo il ballottaggio
      </Option>
      <div className="row">
        {power && (
          <button className="btn ghost" onClick={() => choose(null)}>
            Indietro
          </button>
        )}
        <button
          className="btn primary"
          disabled={!defer && !target}
          onClick={() => {
            if (defer) dispatch({ type: 'COINS', decision: { kind: 'rimanda', reason: defer } });
            else if (power && target) dispatch({ type: 'COINS', decision: { kind: power, target } });
          }}
        >
          {defer
            ? 'Conferma: monete rimandate'
            : power && target
              ? `Conferma: ${power === 'scudo' ? 'scudo' : 'doppio voto'} a ${nameOf(g, target)}`
              : power
                ? 'Scegli il destinatario'
                : 'Scegli come usarle'}
        </button>
      </div>
      {!!bots?.size && !power && (
        <button
          className="btn ghost wide"
          onClick={() => {
            const a = randomMove(g, Math.random);
            if (a) dispatch(a);
          }}
        >
          Fai decidere i bot
        </button>
      )}
    </section>
  );
}

function SecretNight({ g }: { g: GameState }) {
  const m = g.morning;
  const { phones } = usePrefs();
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
    <details className="secret" open={phones}>
      <summary>Dettagli segreti della notte</summary>
      <ul>
        <li>
          Vittima dei lupi:{' '}
          {m.victim ? `${nameOf(g, m.victim.id)} — ${fate[m.victim.fate]}` : 'nessuna (braccia incrociate)'}
        </li>
        {m.seerDead && <li>Criceto mannaro scoperto dal veggente: {nameOf(g, m.seerDead)} lascia il villaggio.</li>}
        {m.heartbroken && <li>Legato da Cupido a chi è morto: anche {nameOf(g, m.heartbroken)} lascia il villaggio.</li>}
        {m.revived && <li>Riportato in vita dalla guaritrice: {nameOf(g, m.revived)}</li>}
        {m.owl && <li>Indicato dal gufo: {nameOf(g, m.owl)}</li>}
        {g.lovers && <li>Legati da Cupido: {listNames(g.lovers.map((id) => nameOf(g, id)))}</li>}
        {g.cupidFirst && <li>Colpito dalla prima freccia di Cupido: {nameOf(g, g.cupidFirst)}</li>}
        {g.rigged && <li>Coppia del truccavoti: {listNames(g.rigged.map((id) => nameOf(g, id)))}</li>}
        {coinsOn(g) && (
          <>
            <li>
              Sospetti validi: {tally.length ? tally.map(([id, v]) => `${nameOf(g, id)} ${v}`).join(', ') : 'nessuno'}
            </li>
            <li>
              Monete: {m.coinsBefore} → {m.coinsAfter}
              {m.capped ? ' (già al massimo)' : ''}
            </li>
          </>
        )}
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
        <DiscussionTimer timerKey={timerKeyOf(g)} />
        <Board g={g} />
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
        say={<MultiLine lines={dayOutcomeLines(g, flavor)} />}
      />
      {day.lastTally && <TallyView g={g} tally={day.lastTally} />}
      {day.swapped && day.lastTally && <p className="hint">I voti qui sopra sono quelli veri, prima dello scambio.</p>}
      <Board g={g} />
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
  const { bots } = usePrefs();
  // I giocatori di prova votano per ultimi, tutti insieme.
  const voters = useMemo(() => {
    const all = dayVoters(g);
    return [...all.filter((p) => !bots?.has(p.id)), ...all.filter((p) => bots?.has(p.id))];
  }, [g, bots]);
  const cands = dayCandidates(g);
  // Se la pagina si ricarica a metà si riprende da chi doveva votare.
  const voteKey = [g.id, g.night, day.round, ...voters.map((p) => p.id), '', ...cands.map((p) => p.id)].join('|');
  const [draft] = useState(() => loadVotes(voteKey));
  const [votes, setVotes] = useState<Record<string, string | null>>(draft?.votes ?? {});
  const [i, setI] = useState(draft?.next ?? 0);
  useEffect(() => void saveVotes({ key: voteKey, votes, next: i }), [voteKey, votes, i]);
  const [elim, setElim] = useState<string | null | undefined>(undefined);
  /** Nel conteggio a voce: ha preso voti anche l'altra persona della coppia del truccavoti? */
  const [both, setBoth] = useState<boolean | undefined>(undefined);
  const [blocked, setBlocked] = useBlocked();
  const decisive = day.decisive && day.round === 2;
  /** Un nome solo, indicato dal gufo: si risponde sì o no. */
  const alone = day.round === 2 && cands.length === 1;
  const title = decisive ? 'Ballottaggio decisivo' : day.round === 2 ? 'Ballottaggio' : 'Votazione';
  const owl = day.round === 1 && g.owlToday && g.players.find((p) => p.id === g.owlToday)?.alive ? g.owlToday : null;

  const done = i >= voters.length;
  // Il nome toccato vale solo per chi sta votando, e solo dopo la conferma. Tornando indietro si ritrova il voto già dato.
  const [touched, setTouched] = useState<{ i: number; target: string | null } | null>(null);
  const pick = done ? undefined : touched?.i === i ? touched.target : votes[voters[i].id];
  // Un doppio tocco sull'ultimo voto non deve confermare anche lo scrutinio.
  const settled = useSettled(String(i));
  const tally = useMemo(() => tallyDayVotes(g, votes), [g, votes]);
  const { winner, runoff, swapped, draw, tie } = dayVoteResult(g, tally);
  const partner = manualPartner(g, elim);
  // La domanda sta sotto la griglia: senza spostarsi, sul telefono non si vedrebbe.
  const asked = useRef<HTMLDivElement>(null);
  useEffect(() => asked.current?.scrollIntoView({ block: 'center' }), [partner]);
  const manual = elim && !(partner && both === undefined) ? dayVoteResult(g, null, elim, both) : null;
  /** Sul tasto c'è l'esito vero, già con lo scambio. */
  const manualLabel = manual && [
    manual.swapped && 'Voti scambiati',
    manual.winner ? `Elimina ${nameOf(g, manual.winner)}` : `Ballottaggio: ${listNames(manual.runoff.map((id) => nameOf(g, id)))}`,
  ].filter(Boolean).join(' · ');

  const votesOf = (p: Player) => (tally[p.id] ? `voti: ${tally[p.id]}` : null);
  const cast = () => {
    if (pick === undefined || !settled()) return;
    setVotes({ ...votes, [voters[i].id]: pick });
    setI(i + 1);
  };

  const call = day.round === 2
    ? cands.length === 1
      ? decisive
        ? `Al ballottaggio decisivo c’è solo ${cands[0].name}. Votate.`
        : `Chi vuole eliminare ${cands[0].name}? Gli altri si astengono.`
      : `Si rivota solo tra ${namesOrCount(cands.map((c) => c.name), listNames)}.`
    : owl
      ? `Il gufo ha indicato ${nameOf(g, owl)}. Va al ballottaggio, a meno che abbia già più voti di tutti. Ora votate.`
      : 'È il momento di votare. Ognuno indichi chi eliminare.';

  return (
    <>
      <Phrase
        step={`Giorno ${g.night} · ${title}`}
        say={<MultiLine lines={[...swapLines(g), call]} />}
      />
      {day.round === 2 && <NameList names={cands.map((c) => c.name)} label="Leggi i nomi" />}
      {decisive
        ? <p className="hint">{cands.length === 1
            ? 'È l’unico nome, indicato dal gufo: esce anche se si astengono tutti.'
            : 'Esce il più votato dopo gli eventuali scambi. In parità l’app sorteggia tra i primi, anche a zero voti.'}</p>
        : <p className="hint">{alone
            ? 'Esce se i voti sono più delle astensioni.'
            : `Esce chi ha più voti di tutti: ne basta uno in più. ${day.round === 1 ? 'In parità si rivota tra i pari.' : 'Se resta la parità non esce nessuno.'}`}</p>}
      {!decisive && <div className="seg wide-seg" role="tablist">
        <button className={`seg-btn${mode === 'voti' ? ' sel' : ''}`} onClick={() => setMode('voti')}>
          Voto per voto
        </button>
        <button className={`seg-btn${mode === 'eliminato' ? ' sel' : ''}`} onClick={() => setMode('eliminato')}>
          Esito del tavolo
        </button>
      </div>}

      {mode === 'voti' ? (
        done ? (
          <>
            <TallyView g={g} tally={tally} />
            <p className="progress">
              {swapped && `I voti di ${listNames(swapped.map((id) => nameOf(g, id)))} si scambiano. `}
              {draw ? `Alla conferma si sorteggia tra ${namesOrCount(draw.map((id) => nameOf(g, id)), listNames)}.` : winner
                ? `Esce ${nameOf(g, winner)}.`
                : runoff.length
                  ? `Al ballottaggio: ${namesOrCount(runoff.map((id) => nameOf(g, id)), listNames)}.`
                  : `${tie ? 'Ancora parità' : alone ? 'I voti non superano le astensioni' : 'Nessun voto'}. Non esce nessuno.`}
            </p>
            <Board g={g} note={votesOf} />
            <ActionBar>
              <button className="btn ghost" onClick={() => setI(i - 1)}>
                ← Correggi
              </button>
              <button className="btn primary" onClick={() => settled() && dispatch({ type: 'DAY_VOTES', votes })}>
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
            {bots?.has(voters[i].id) && (
              <button
                className="btn wide"
                onClick={() => {
                  const rest = voters.slice(i).map((p) => [p.id, randomVote(g, p.id, Math.random)]);
                  setVotes({ ...votes, ...Object.fromEntries(rest) });
                  setI(voters.length);
                }}
              >
                Fai votare i bot ({voters.length - i})
              </button>
            )}
            <PlayerGrid
              g={g}
              players={cands}
              showRoles={false}
              turn={voters[i].id}
              note={votesOf}
              selected={pick ? [pick] : []}
              reason={(id) => (id === voters[i].id ? `${voters[i].name} non può votare se stesso.` : null)}
              onBlocked={setBlocked}
              onPick={(target) => setTouched({ i, target })}
            />
            <Option on={pick === null} onPick={() => setTouched({ i, target: null })}>
              Astenuto
            </Option>
            <Blocked msg={blocked} />
            <ActionBar>
              <button className="btn ghost" disabled={i === 0} onClick={() => setI(i - 1)}>
                ← Indietro
              </button>
              <button className="btn primary" disabled={pick === undefined} onClick={cast}>
                {pick ? `Conferma: voto a ${nameOf(g, pick)}` : pick === null ? 'Conferma: astenuto' : 'Scegli un nome'}
              </button>
            </ActionBar>
          </>
        )
      ) : (
        <>
          <p className="hint">
            {alone ? 'Seleziona il nome solo se i voti sono più delle astensioni.' : 'Seleziona chi ha ricevuto più voti di tutti.'}
            {day.round === 1 && ' Se in testa c’è parità, usa «Voto per voto» per calcolare il ballottaggio.'}
          </p>
          <PlayerGrid
            g={g}
            players={cands}
            showRoles={false}
            selected={elim ? [elim] : []}
            onBlocked={setBlocked}
            onPick={(id) => {
              setElim(id);
              setBoth(undefined);
            }}
          />
          <Blocked msg={blocked} />
          {partner && (
            <div ref={asked}>
              <p className="progress">Anche {nameOf(g, partner)} ha ricevuto almeno un voto?</p>
              <Option on={both === true} onPick={() => setBoth(true)}>
                Sì, almeno uno
              </Option>
              <Option on={both === false} onPick={() => setBoth(false)}>
                No, nessuno
              </Option>
            </div>
          )}
          <button className={`btn ghost wide${elim === null ? ' sel' : ''}`} onClick={() => setElim(null)}>
            {day.round === 1 ? 'Tutti astenuti' : alone ? 'Resta in gioco' : 'Parità o nessun voto'}
          </button>
          <ActionBar>
            <button
              className="btn primary"
              disabled={elim === undefined || (!!elim && !manual)}
              onClick={() => elim !== undefined && dispatch({ type: 'DAY_ELIMINATE', target: elim, ...(partner && { both }) })}
            >
              {elim
                ? manualLabel || 'Rispondi alla domanda'
                : elim === undefined
                  ? 'Scegli l’esito'
                  : owl
                    ? `Ballottaggio per ${nameOf(g, owl)}`
                    : day.decisive ? 'Ballottaggio tra tutti' : 'Conferma: nessuno'}
            </button>
          </ActionBar>
        </>
      )}
      <Remind items={rem} />
    </>
  );
}

/* ====================== VITTORIA ====================== */

function Victory({ g, onHome, onNewGame }: { g: GameState; onHome?: () => void; onNewGame: () => void }) {
  const { flavor, bots } = usePrefs();
  return (
    <>
      <Winners winner={g.winner!} lines={victoryLines(g, flavor)} aloud />
      <Recap g={g} />
      <p className="muted small">
        Notti giocate: {g.night}. {bots?.size ? 'È una partita di prova: non va nello storico.' : 'La partita è stata salvata nello storico.'}
      </p>
      <ActionBar>
        {onHome && (
          <button className="btn ghost" onClick={onHome}>
            Home
          </button>
        )}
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
            {p.hidden ? 'da scoprire' : onCard(g.settings.universe, p.role).name}
            {p.role === 'lupetto' && g.lupettoTransformedNight !== null ? ` (lupo dalla notte ${g.lupettoTransformedNight})` : ''}
            {p.role === 'mitomane' && g.mythoman ? ` (${g.mythoman})` : ''}
            {g.fool === p.id || hamsterWinner(g)?.id === p.id ? ' (ha vinto)' : ''}
            {g.lovers?.includes(p.id) ? ' · frecciato' : ''}
          </span>
          <span className="rl-state">
            {p.alive ? 'vivo' : p.gone ? 'espulso' : p.death ? `morto (${p.death.phase} ${p.death.n})` : 'morto'}
          </span>
        </li>
      ))}
    </ul>
  );
}

const RANK: Role[] = [
  'lupo',
  'lupetto',
  'indemoniato',
  'truccavoti',
  'mitomane',
  'veggente',
  'tenente',
  'medium',
  'guaritrice',
  'gufo',
  'burattinaio',
  'pettegola',
  'fantasma',
  'cupido',
  'criceto',
  'scemo',
  'cittadino',
];
function roleRank(p: Player) {
  return p.hidden ? RANK.length : RANK.indexOf(p.role);
}


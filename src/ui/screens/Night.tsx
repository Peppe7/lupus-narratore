import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { GameAction, GameState, NightStep, PairRole, Role, SpecialRole, WolfChoice } from '../../logic';
import {
  CAST,
  ROLES,
  alivePlayers,
  awakeWolves,
  bracciaAvailability,
  capital,
  coinsOn,
  currentSuspectCaller,
  copyTargetError,
  deadPlayers,
  falseTrailAvailability,
  falseTrailTargetError,
  gossipTargetError,
  identifyRole,
  identifyTargetError,
  lupettoSignal,
  mediumAnswer,
  mythoMustCopy,
  nameOf,
  inUniverse,
  onCard,
  nightSteps,
  nobodyToPick,
  onStage,
  owlTargetError,
  isFeminine,
  listNames,
  pairLeft,
  pairTargetError,
  playersWithRole,
  protectTargetError,
  puppetTargetError,
  reminders,
  reviveTargetError,
  revivesLeft,
  roleAlive,
  roleCount,
  rolesToIdentify,
  scareTargetError,
  seerOfStep,
  seerResult,
  seerTargetError,
  victimError,
  type SeerKind,
  roleCall,
  wakeCall,
  wakeTitle,
  SUSPECT_ROLES,
  WAKES_TO_BE_KNOWN,
} from '../../logic';
import {
  BracciaIcon,
  CittadinoIcon,
  CricetoIcon,
  GufoIcon,
  LupettoIcon,
  MoonIcon,
  PawIcon,
  RoleIcon,
  SeerIcon,
  TenenteIcon,
  SunIcon,
  ThumbIcon,
  WolfIcon,
} from '../art/icons';
import { ASK_TRAIL, nightMood, tableLines } from '../../online/narration';
import { RoleScene } from '../art/RoleCard';
import { SleepingVillage } from '../art/Scene';
import { useUniverse, useWords } from '../art/universe';
import { Blocked, Board, PlayerGrid, Remind, useBlocked } from '../components';
import { useScrollTop } from '../hooks';
import { ActionBar, NextButton, Say, Todo, usePrefs, type Dispatch } from './shared';

const STEPS: { step: NightStep; label: string; icon: ReactNode }[] = [
  { step: 'intro', label: 'Si dorme', icon: <MoonIcon size={18} /> },
  { step: 'sospetti', label: 'Sospetti', icon: <CittadinoIcon size={18} /> },
  { step: 'lupi', label: 'Lupi', icon: <WolfIcon size={18} /> },
  { step: 'tenente', label: 'Tenente', icon: <TenenteIcon size={18} /> },
  { step: 'lupetto', label: 'Lupetto', icon: <LupettoIcon size={18} /> },
  { step: 'veggente', label: 'Veggente', icon: <SeerIcon size={18} /> },
  { step: 'medium', label: 'Medium', icon: <RoleIcon role="medium" size={18} /> },
  { step: 'gufo', label: 'Gufo', icon: <GufoIcon size={18} /> },
  { step: 'burattinaio', label: 'Burattinaio', icon: <RoleIcon role="burattinaio" size={18} /> },
  { step: 'pettegola', label: 'Pettegola', icon: <RoleIcon role="pettegola" size={18} /> },
  { step: 'fantasma', label: 'Fantasma', icon: <RoleIcon role="fantasma" size={18} /> },
  { step: 'guaritrice', label: 'Guaritrice', icon: <RoleIcon role="guaritrice" size={18} /> },
  { step: 'cupido', label: 'Cupido', icon: <RoleIcon role="cupido" size={18} /> },
  { step: 'criceto', label: 'Criceto', icon: <CricetoIcon size={18} /> },
  { step: 'scemo', label: 'Scemo', icon: <RoleIcon role="scemo" size={18} /> },
  { step: 'indemoniato', label: 'Indemoniato', icon: <RoleIcon role="indemoniato" size={18} /> },
  { step: 'truccavoti', label: 'Truccavoti', icon: <RoleIcon role="truccavoti" size={18} /> },
  { step: 'mitomane', label: 'Mitomane', icon: <RoleIcon role="mitomane" size={18} /> },
  { step: 'giro', label: 'Alba', icon: <SunIcon size={18} /> },
];

/* ---------------- Struttura comune di ogni passo ---------------- */

/** Percorso della notte: dove siamo e cosa manca. */
function NightPath({ g }: { g: GameState }) {
  const active = nightSteps(g);
  const steps = STEPS.filter((s) => active.includes(s.step));
  const idx = steps.findIndex((s) => s.step === g.nightStep);
  return (
    <ol
      className={`nightpath${steps.length > 7 ? ' many' : ''}`}
      style={{ '--n': steps.length } as CSSProperties}
      aria-label={`Passo ${idx + 1} di ${steps.length}`}
    >
      {steps.map((s, i) => (
        <li key={s.step} className={i < idx ? 'done' : i === idx ? 'now' : ''} aria-current={i === idx ? 'step' : undefined}>
          <span className="np-dot">{s.icon}</span>
          <span className="np-label">{inUniverse(g.settings.universe, s.label)}</span>
        </li>
      ))}
    </ol>
  );
}

interface StageProps {
  g: GameState;
  accent: Role | 'villaggio';
  art: ReactNode;
  who: ReactNode;
  children: ReactNode;
  /** Cambia per rianimare l'ingresso nei sotto-passi. */
  sub?: string;
}

function Stage({ g, accent, art, who, children, sub }: StageProps) {
  const { phones } = usePrefs();
  // Anche quando cambia solo la domanda o arriva la risposta si riparte dall'alto.
  useScrollTop(`${g.nightStep}|${sub}`);
  // Sulla plancia si legge sempre chi ha il ruolo chiamato: questi passi lo dicono già da soli.
  const named = !phones || identifyRole(g) || ['sospetti', 'lupi', 'fantasma'].includes(g.nightStep);
  const names = named ? [] : onStage(g).map((p) => (p.alive ? p.name : `${p.name} (fuori dal gioco)`));
  return (
    <div className={`stage accent-${accent}`}>
      <NightPath g={g} />
      <div className="stage-body" key={sub ?? g.nightStep}>
        <div className="stage-head">
          <div className="stage-art">{art}</div>
          <div className="stage-who">
            <span className="stage-night">Notte {g.night}</span>
            <strong>
              {who}
              {names.length > 0 && <span className="who-names">{names.join(' · ')}</span>}
            </strong>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Ruolo morto (o senza più niente da fare): si chiama comunque, con un piccolo conto alla rovescia. */
function DeadCall({ role, closing = `Buonanotte ${roleCall(role)}.`, why }: { role: Role; closing?: string; why?: string }) {
  const { id } = useUniverse();
  const [done, setDone] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setDone(true), 4000);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className="deadcall">
      <svg className={`ring${done ? ' ring-done' : ''}`} viewBox="0 0 44 44" aria-hidden="true">
        <circle cx="22" cy="22" r="19" />
        <circle cx="22" cy="22" r="19" className="ring-fill" />
      </svg>
      <p>
        {why ?? `${capital(onCard(id, role).the)} è ${isFeminine(id, role) ? 'morta, ma va chiamata' : 'morto, ma va chiamato'} lo stesso per non farlo capire.`}{' '}
        {done ? (
          <strong>Ora di’ «{inUniverse(id, closing)}»</strong>
        ) : (
          'Aspetta qualche secondo in silenzio…'
        )}
      </p>
    </div>
  );
}

export function Night({ g, dispatch }: { g: GameState; dispatch: Dispatch }) {
  const unknown = identifyRole(g);
  if (unknown) return <Identify g={g} dispatch={dispatch} role={unknown} />;
  if (nobodyToPick(g)) return <NobodyToPick g={g} dispatch={dispatch} role={g.nightStep === 'lupi' ? 'lupo' : (g.nightStep as SpecialRole)} />;
  switch (g.nightStep) {
    case 'intro':
      return <Intro g={g} dispatch={dispatch} />;
    case 'sospetti':
      return <Suspects g={g} dispatch={dispatch} />;
    case 'lupi':
      return <Wolves g={g} dispatch={dispatch} />;
    case 'tenente':
      return <Tenente g={g} dispatch={dispatch} />;
    case 'lupetto':
      return <Lupetto g={g} dispatch={dispatch} />;
    case 'veggente':
      return <Seer g={g} dispatch={dispatch} />;
    case 'gufo':
      return <Owl g={g} dispatch={dispatch} />;
    case 'burattinaio':
      return (
        <PickOne
          g={g}
          dispatch={dispatch}
          role="burattinaio"
          todo="Il burattinaio indica chi farà la penitenza di domani: tocca il nome e conferma. La penitenza la estrae l’app."
          reason={(id) => puppetTargetError(g, id)}
          action={(target) => ({ type: 'PUPPET', target })}
        />
      );
    case 'pettegola':
      return (
        <PickOne
          g={g}
          dispatch={dispatch}
          role="pettegola"
          todo={inUniverse(g.settings.universe, 'La pettegola indica una persona: tocca il nome e conferma. Non dire niente: il confronto lo annunci a tutti domattina.')}
          reason={(id) => gossipTargetError(g, id)}
          action={(target) => ({ type: 'GOSSIP', target })}
        />
      );
    case 'fantasma':
      return <Ghosts g={g} dispatch={dispatch} />;
    case 'cupido':
    case 'truccavoti':
      return <PickPair g={g} dispatch={dispatch} role={g.nightStep} />;
    case 'criceto':
    case 'scemo':
    case 'indemoniato':
      return <Resting g={g} dispatch={dispatch} role={g.nightStep} />;
    case 'medium':
      return <Medium g={g} dispatch={dispatch} />;
    case 'guaritrice':
      return <Revive g={g} dispatch={dispatch} />;
    case 'mitomane':
      return <Mythoman g={g} dispatch={dispatch} />;
    case 'giro':
      return <Round g={g} dispatch={dispatch} />;
  }
}

interface StepProps {
  g: GameState;
  dispatch: Dispatch;
}

/** In fondo a ogni passo: la plancia, quando non è già lì sopra per scegliere un nome, e le cose da ricordare. */
function Below({ g, picking = false }: { g: GameState; picking?: boolean }) {
  return (
    <>
      {!picking && <Board g={g} />}
      <Remind items={reminders(g)} />
    </>
  );
}

function Call({ g, children }: { g: GameState; children: ReactNode }) {
  const { flavor } = usePrefs();
  // A carte coperte la frase è già stata letta quando si è riconosciuto il ruolo.
  const recognized = g.night === 1 && g.discovering !== undefined && !identifyRole(g);
  const mood = !recognized && nightMood(g, flavor);
  return <Say>{mood && `${mood} `}{children}</Say>;
}

/* ---------------- Chiamato, ma senza nessuno da indicare ---------------- */

function NobodyToPick({ g, dispatch, role }: StepProps & { role: SpecialRole }) {
  const w = useWords();
  const many = role === 'fantasma' && playersWithRole(g, role).length > 1;
  return (
    <Stage
      g={g}
      accent={role}
      art={<RoleScene role={role} width={92} />}
      who={
        <>
          {w(wakeTitle(role, many))}
          {(role === 'lupo' || role === 'fantasma') && <span className="who-names">{onStage(g).map((p) => p.name).join(' · ')}</span>}
        </>
      }
    >
      <Call g={g}>{w(wakeCall(role, many))}</Call>
      <DeadCall
        role={role}
        closing={`Buonanotte ${roleCall(role, many)}.`}
        why="Stanotte non può indicare nessuno: il turno passa, ma la chiamata va fatta lo stesso."
      />
      <Below g={g} />
      <ActionBar>
        <NextButton g={g} dispatch={dispatch} label="Avanti" />
      </ActionBar>
    </Stage>
  );
}

/* ---------------- 1. Il villaggio si addormenta ---------------- */

function Intro({ g, dispatch }: StepProps) {
  const { flavor } = usePrefs();
  const lines = tableLines(g, flavor);
  return (
    <Stage g={g} accent="villaggio" art={<SleepingVillage width={92} />} who="Scende la notte">
      <Say small={lines.length > 1}>
        {lines.length === 1 ? lines[0] : (
          <>
            {lines.slice(0, -1).join(' ')}
            <br />
            <strong>«{lines.at(-1)}»</strong>
          </>
        )}
      </Say>
      <Todo>Aspetta che tutti abbiano gli occhi chiusi, poi vai avanti.</Todo>
      <Below g={g} />
      <ActionBar>
        <NextButton g={g} dispatch={dispatch} label="Tutti dormono: avanti" />
      </ActionBar>
    </Stage>
  );
}

/* ---------------- Carte coperte: chi ha aperto gli occhi? ---------------- */

function Identify({ g, dispatch, role }: StepProps & { role: SpecialRole }) {
  const want = roleCount(g, role);
  const [sel, setSel] = useState<string[]>([]);
  const [blocked, setBlocked] = useBlocked();
  const candidates = alivePlayers(g).filter((p) => p.hidden);
  const pick = (id: string) => {
    if (sel.includes(id)) setSel(sel.filter((x) => x !== id));
    else if (want === 1) setSel([id]);
    else if (sel.length < want) setSel([...sel, id]);
    else setBlocked(`Sono ${want}: togli prima un nome.`);
  };
  const w = useWords();
  const names = listNames(sel.map((id) => nameOf(g, id)));
  const many = want > 1;
  return (
    <Stage
      g={g}
      accent={role}
      sub={`chi-${role}`}
      art={<RoleScene role={role} width={92} />}
      who={
        <>
          {w(wakeTitle(role, many))}
          <span className="who-names">Prima notte: scopri chi {many ? 'sono' : 'è'}</span>
        </>
      }
    >
      <Call g={g}>
        Buongiorno {w(roleCall(role, many))}, {role === 'lupo' || many ? 'aprite' : 'apri'} gli occhi.
      </Call>
      <Todo>
        Guarda chi apre gli occhi e tocca {want > 1 ? `i ${want} nomi` : 'il suo nome'}.
        {rolesToIdentify(g).length === 1 && w(' Tutti quelli che restano saranno cittadini.')}
        {WAKES_TO_BE_KNOWN.includes(role) && ` Poi di’ «Buonanotte ${roleCall(role)}.»`}
        <span className="count-chip yes">
          {sel.length}/{want} {want > 1 ? 'indicati' : 'indicato'}
        </span>
      </Todo>
      <PlayerGrid
        g={g}
        players={candidates}
        selected={sel}
        reason={(id) => identifyTargetError(g, id)}
        onBlocked={setBlocked}
        onPick={pick}
      />
      <Blocked msg={blocked} />
      <Below g={g} picking />
      <ActionBar>
        <button
          className="btn primary"
          disabled={sel.length !== want}
          onClick={() => dispatch({ type: 'IDENTIFY', role, ids: sel })}
        >
          {sel.length === want ? `${want > 1 ? 'Sono' : 'È'} ${names}: avanti` : `Tocca ${want - sel.length > 1 ? `altri ${want - sel.length}` : want > 1 ? 'un altro nome' : 'un nome'}`}
        </button>
      </ActionBar>
    </Stage>
  );
}

/* ---------------- 2. Sospetti ---------------- */

function Suspects({ g, dispatch }: StepProps) {
  const { flavor } = usePrefs();
  const caller = currentSuspectCaller(g)!;
  const [blocked, setBlocked] = useBlocked();
  const others = alivePlayers(g).filter((p) => p.id !== caller.id);
  const counts = SUSPECT_ROLES.includes(caller.role);
  const i = g.draft.suspectIndex;
  const n = g.draft.suspectOrder.length;
  return (
    <Stage
      g={g}
      accent="cittadino"
      sub={`s${i}`}
      art={<RoleScene role="cittadino" width={92} />}
      who={
        <>
          Tocca a <span className="big-name">{caller.name}</span>
        </>
      }
    >
      <div className="progress-bar" aria-label={`Chiamato ${i + 1} di ${n}`}>
        <span style={{ width: `${((i + 1) / n) * 100}%` }} />
        <em>
          {i + 1} di {n}
        </em>
      </div>
      <Say>{tableLines(g, flavor).join(' ')}</Say>
      <Todo>
        {caller.name} apre gli occhi e punta il dito su qualcuno: tocca quel nome. Se non indica nessuno, tocca «Nessuno».
        {caller.hidden ? (
          <span className="count-chip no">Carte coperte: se il suo voto conta lo calcola l’app a fine notte</span>
        ) : (
          <span className={`count-chip ${counts ? 'yes' : 'no'}`}>
            {counts ? 'Il suo voto conta' : `${ROLES[caller.role].name}: il voto non conta`}
          </span>
        )}
      </Todo>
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
      <Below g={g} picking />
    </Stage>
  );
}

/* ---------------- 3. Lupi: un sotto-passo per ogni domanda ---------------- */

type WolfSub = 'vittima' | 'traccia' | 'conferma';

function Wolves({ g, dispatch }: StepProps) {
  const bra = bracciaAvailability(g);
  const ft = falseTrailAvailability(g);
  const subs: WolfSub[] = ['vittima', ...(ft.ok ? (['traccia'] as const) : []), 'conferma'];
  const [idx, setIdx] = useState(0);
  const [choice, setChoice] = useState<WolfChoice | null>(null);
  const [trail, setTrail] = useState<string | null>(null);
  const sub = subs[idx];
  const { say } = usePrefs();
  useEffect(() => {
    if (sub === 'traccia') say([ASK_TRAIL]);
  }, [sub, say]);
  const next = () => setIdx((i) => Math.min(i + 1, subs.length - 1));
  const back = () => setIdx((i) => Math.max(i - 1, 0));
  const wolves = awakeWolves(g);
  const alive = alivePlayers(g);

  const who = (
    <>
      {wakeTitle('lupo')}
      <span className="who-names">{wolves.map((w) => w.name).join(' · ')}</span>
    </>
  );
  const art = <RoleScene role="lupo" width={92} />;

  const backBtn = idx > 0 && (
    <button className="btn ghost small" onClick={back}>
      ← Indietro
    </button>
  );

  if (sub === 'vittima') {
    return (
      <Stage g={g} accent="lupo" art={art} who={who} sub="vittima">
        <Call g={g}>{wakeCall('lupo')}</Call>
        <Todo>Quando i lupi si mettono d’accordo, tocca il nome della vittima. I lupi non compaiono: non possono sbranarsi tra loro.</Todo>
        <PlayerGrid
          g={g}
          players={alive.filter((p) => !victimError(g, p.id))}
          selected={choice?.kind === 'uccidi' ? [choice.target] : []}
          onPick={(id) => {
            setChoice({ kind: 'uccidi', target: id });
            next();
          }}
        />
        {!bra.ok && coinsOn(g) && <p className="hint">{bra.reason}</p>}
        {bra.ok && (
          <button
            className={`btn wide option${choice?.kind === 'braccia' ? ' sel' : ''}`}
            onClick={() => {
              setChoice({ kind: 'braccia' });
              next();
            }}
          >
            <BracciaIcon size={22} /> Oppure: braccia incrociate (nessun morso)
          </button>
        )}
        <Below g={g} picking />
      </Stage>
    );
  }

  if (sub === 'traccia') {
    return (
      <Stage g={g} accent="lupo" art={art} who={who} sub="traccia">
        <Say>{ASK_TRAIL}</Say>
        <Todo>
          Stanotte quella persona sembrerà un lupo. Sul veggente stesso la traccia si consuma senza effetto. Non rivelarlo al branco. Se non la vogliono, tocca «No».
        </Todo>
        <PlayerGrid
          g={g}
          players={alive.filter((p) => !falseTrailTargetError(g, p.id))}
          note={(p) => (choice?.kind === 'uccidi' && choice.target === p.id ? 'vittima di stanotte' : null)}
          selected={trail ? [trail] : []}
          onPick={(id) => {
            setTrail(id);
            next();
          }}
        />
        <div className="row">
          {backBtn}
          <button
            className="btn ghost"
            onClick={() => {
              setTrail(null);
              next();
            }}
          >
            No
          </button>
        </div>
      </Stage>
    );
  }

  // conferma
  const summary: [ReactNode, string][] = [
    [<WolfIcon size={20} />, choice?.kind === 'uccidi' ? `Vittima: ${nameOf(g, choice.target)}` : 'Braccia incrociate: nessuna vittima'],
  ];
  if (ft.ok) summary.push([<PawIcon size={20} />, trail ? `Falsa traccia: ${nameOf(g, trail)}` : 'Nessuna falsa traccia']);
  return (
    <Stage g={g} accent="lupo" art={art} who={who} sub="conferma">
      <ul className="summary">
        {summary.map(([icon, text], i) => (
          <li key={i} style={{ animationDelay: `${i * 90}ms` }}>
            {icon}
            {text}
          </li>
        ))}
      </ul>
      <Say>Buonanotte {roleCall('lupo')}.</Say>
      <Todo>Controlla il riepilogo e conferma quando i lupi hanno chiuso gli occhi.</Todo>
      <Board g={g} selected={choice?.kind === 'uccidi' ? [choice.target] : []} note={(p) => (p.id === trail ? 'falsa traccia' : null)} />
      <ActionBar>
        {backBtn}
        <button
          className="btn primary"
          disabled={!choice}
          onClick={() => choice && dispatch({ type: 'WOLVES', choice, falseTrail: trail })}
        >
          Confermo
        </button>
      </ActionBar>
    </Stage>
  );
}

/* ---------------- 4. Tenente ---------------- */

function Tenente({ g, dispatch }: StepProps) {
  const [blocked, setBlocked] = useBlocked();
  const [target, setTarget] = useState<string | null>(null);
  const alive = roleAlive(g, 'tenente');
  return (
    <Stage g={g} accent="tenente" art={<RoleScene role="tenente" width={92} dim={!alive} />} who={wakeTitle('tenente')}>
      <Call g={g}>{wakeCall('tenente')}</Call>
      {alive ? (
        <>
          <Todo>Il tenente indica chi vuole salvare stanotte: tocca il nome e conferma. Può scegliere anche se stesso.</Todo>
          <PlayerGrid
            g={g}
            players={alivePlayers(g)}
            selected={target ? [target] : []}
            reason={(id) => protectTargetError(g, id)}
            onBlocked={setBlocked}
            onPick={setTarget}
          />
          <Blocked msg={blocked} />
        </>
      ) : (
        <DeadCall role="tenente" />
      )}
      <Below g={g} picking={alive} />
      <ActionBar>
        {alive ? (
          <button className="btn primary" disabled={!target} onClick={() => target && dispatch({ type: 'PROTECT', target })}>
            {target ? `Protegge ${nameOf(g, target)} · Buonanotte ${roleCall('tenente')}` : 'Scegli chi protegge'}
          </button>
        ) : (
          <NextButton g={g} dispatch={dispatch} label="Avanti" />
        )}
      </ActionBar>
    </Stage>
  );
}

/* ---------------- 5. Lupetto ---------------- */

function Lupetto({ g, dispatch }: StepProps) {
  const sig = lupettoSignal(g);
  return (
    <Stage g={g} accent="lupetto" art={<RoleScene role="lupetto" width={92} dim={sig === 'morto'} />} who={wakeTitle('lupetto')}>
      <Call g={g}>{wakeCall('lupetto')}</Call>
      {sig === 'morto' ? (
        <DeadCall role="lupetto" />
      ) : sig === 'gia-lupo' ? (
        <div className="deadcall">
          <p>
            È già un lupo e stanotte si è svegliato con il branco. Questo passo serve solo a non far capire niente agli altri: chiamalo, aspetta un
            attimo e di’ <strong>«Buonanotte {roleCall('lupetto')}.»</strong>
          </p>
        </div>
      ) : (
        <>
          <div className={`thumb-card inline ${sig === 'si' ? 'yes' : 'no'}`}>
            <ThumbIcon size={64} down={sig === 'no'} />
            <p className="thumb-word">{sig === 'si' ? 'SÌ' : 'NO'}</p>
          </div>
          <Todo>
            {sig === 'si'
              ? 'Fagli il pollice in SU: i lupi lo hanno scelto e nessuno l’ha salvato, quindi da domani notte è un lupo.'
              : 'Fagli il pollice in GIÙ: per ora resta con il villaggio.'}{' '}
            Poi di’ «Buonanotte {roleCall('lupetto')}.»
          </Todo>
        </>
      )}
      <Below g={g} />
      <ActionBar>
        <NextButton g={g} dispatch={dispatch} label="Fatto: avanti" />
      </ActionBar>
    </Stage>
  );
}

/* ---------------- 6. Veggente ---------------- */

function Seer({ g, dispatch, who = 'veggente' }: StepProps & { who?: SeerKind }) {
  const [blocked, setBlocked] = useBlocked();
  const [sel, setSel] = useState<string | null>(null);
  const alive = roleAlive(g, who);
  const res = seerResult(g, who);
  const choosing = alive && !res;

  return (
    <Stage
      g={g}
      accent={who}
      sub={res ? 'risposta' : 'scelta'}
      art={<RoleScene role={who} width={92} dim={!alive} />}
      who={wakeTitle(who)}
    >
      {res ? (
        <>
          <div className="seer-results">
            {res.targets.map((id) => (
              <div key={id} className={`thumb-card flip ${res.results[id] ? 'yes' : 'no'}`}>
                <p className="sig-name">{nameOf(g, id)}</p>
                <ThumbIcon size={72} down={!res.results[id]} />
                <p className="thumb-word">{res.results[id] ? 'SÌ' : 'NO'}</p>
              </div>
            ))}
          </div>
          <Todo>
            Fai il segno al {who}: pollice in SU se è un lupo, in GIÙ se non lo è. Poi di’ «Buonanotte {roleCall(who)}.»
          </Todo>
          {res.targets.some((id) => id !== g.draft.protect && g.players.find((p) => p.id === id)?.role === 'criceto') && (
            <p className="hint secret-note">Solo per te. Era il criceto mannaro e a fine notte muore, anche se c’è una falsa traccia.</p>
          )}
        </>
      ) : (
        <>
          <Call g={g}>{wakeCall(who)}</Call>
          {!alive ? (
            <DeadCall role={who} />
          ) : (
            <>
              <Todo>
                {who === 'mitomane' && 'È diventato veggente. '}
                Indica una persona: tocca il nome, poi «Mostra la risposta».
              </Todo>
              <PlayerGrid
                g={g}
                players={alivePlayers(g)}
                selected={sel ? [sel] : []}
                reason={(id) => seerTargetError(g, id, who)}
                onBlocked={setBlocked}
                onPick={(id) => setSel(sel === id ? null : id)}
              />
              <Blocked msg={blocked} />
            </>
          )}
        </>
      )}
      <Below g={g} picking={choosing} />
      <ActionBar>
        {choosing ? (
          <button className="btn primary" disabled={!sel} onClick={() => sel && dispatch({ type: 'SEE', targets: [sel] })}>
            Mostra la risposta
          </button>
        ) : (
          <NextButton g={g} dispatch={dispatch} label="Fatto: avanti" />
        )}
      </ActionBar>
    </Stage>
  );
}

/* ---------------- Medium ---------------- */

function Medium({ g, dispatch }: StepProps) {
  const alive = roleAlive(g, 'medium');
  const m = mediumAnswer(g);
  return (
    <Stage g={g} accent="medium" art={<RoleScene role="medium" width={92} dim={!alive} />} who={wakeTitle('medium')}>
      <Call g={g}>{wakeCall('medium')}</Call>
      {!alive ? (
        <DeadCall role="medium" />
      ) : m ? (
        <>
          <div className={`thumb-card inline ${m.wolf ? 'yes' : 'no'}`}>
            <ThumbIcon size={64} down={!m.wolf} />
            <p className="thumb-word">{m.wolf ? 'SÌ' : 'NO'}</p>
          </div>
          <Todo>
            Ieri è uscito al voto {nameOf(g, m.id)}: {m.wolf ? 'era un lupo, fai il pollice in SU' : 'non era un lupo, fai il pollice in GIÙ'}. Poi di’
            «Buonanotte {roleCall('medium')}.»
          </Todo>
        </>
      ) : (
        <DeadCall role="medium" why="Ieri non è uscito nessuno al voto: non c’è niente da rivelare, ma va chiamato lo stesso." />
      )}
      <Below g={g} />
      <ActionBar>
        <NextButton g={g} dispatch={dispatch} label="Fatto: avanti" />
      </ActionBar>
    </Stage>
  );
}

/* ---------------- Guaritrice ---------------- */

function Revive({ g, dispatch }: StepProps) {
  const [blocked, setBlocked] = useBlocked();
  const [target, setTarget] = useState<string | null>(null);
  const alive = roleAlive(g, 'guaritrice');
  const left = revivesLeft(g);
  const dead = deadPlayers(g);
  const can = alive && left > 0 && dead.length > 0;
  return (
    <Stage
      g={g}
      accent="guaritrice"
      art={<RoleScene role="guaritrice" width={92} dim={!alive} />}
      who={
        <>
          {wakeTitle('guaritrice')}
          {alive && <span className="who-names">{left === 1 ? 'Resta 1 risurrezione' : `Restano ${left} risurrezioni`}</span>}
        </>
      }
    >
      <Call g={g}>{wakeCall('guaritrice')}</Call>
      {can ? (
        <>
          <Todo>Indica tra chi è già fuori la persona da riportare in vita: tocca il nome e conferma, oppure «Nessuno».</Todo>
          <PlayerGrid
            g={g}
            players={dead}
            selected={target ? [target] : []}
            reason={(id) => reviveTargetError(g, id)}
            onBlocked={setBlocked}
            onPick={(id) => setTarget(target === id ? null : id)}
          />
          <Blocked msg={blocked} />
        </>
      ) : (
        <DeadCall
          role="guaritrice"
          why={!alive ? undefined : left ? 'Non c’è ancora nessuno da riportare in vita, ma va chiamata lo stesso.' : 'Ha finito le risurrezioni, ma va chiamata lo stesso per non farlo capire.'}
        />
      )}
      <Below g={g} picking={can} />
      <ActionBar>
        {can ? (
          <>
            <button className="btn ghost" onClick={() => dispatch({ type: 'REVIVE', target: null })}>
              Nessuno
            </button>
            <button className="btn primary" disabled={!target} onClick={() => target && dispatch({ type: 'REVIVE', target })}>
              {target ? `Riporta in vita ${nameOf(g, target)}` : 'Scegli un nome'}
            </button>
          </>
        ) : (
          <NextButton g={g} dispatch={dispatch} label="Avanti" />
        )}
      </ActionBar>
    </Stage>
  );
}

/* ---------------- Mitomane ---------------- */

function Mythoman({ g, dispatch }: StepProps) {
  const [blocked, setBlocked] = useBlocked();
  const [target, setTarget] = useState<string | null>(null);
  if (seerOfStep(g) && roleAlive(g, 'mitomane')) return <Seer g={g} dispatch={dispatch} who="mitomane" />;
  const alive = roleAlive(g, 'mitomane');
  const copy = g.draft.copy;
  const choosing = mythoMustCopy(g);
  return (
    <Stage
      g={g}
      accent="mitomane"
      sub={copy ? 'esito' : 'scelta'}
      art={<RoleScene role="mitomane" width={92} dim={!alive} />}
      who={wakeTitle('mitomane')}
    >
      {!copy && <Call g={g}>{wakeCall('mitomane')}</Call>}
      {choosing ? (
        <>
          <Todo>Il mitomane indica chi vuole imitare: tocca il nome e conferma. Vale una volta sola.</Todo>
          <PlayerGrid
            g={g}
            players={alivePlayers(g)}
            selected={target ? [target] : []}
            reason={(id) => copyTargetError(g, id)}
            onBlocked={setBlocked}
            onPick={setTarget}
          />
          <Blocked msg={blocked} />
        </>
      ) : copy ? (
        <>
          <div className={`thumb-card inline ${copy.becomes ? 'yes' : 'no'}`}>
            <RoleIcon role={copy.becomes ?? 'cittadino'} size={64} />
            <p className="thumb-word">{copy.becomes === 'lupo' ? 'LUPO' : copy.becomes ? 'VEGGENTE' : 'NIENTE'}</p>
          </div>
          <Todo>
            {copy.becomes === 'lupo'
              ? 'Ha imitato un lupo: mostragli la carta del lupo. Da domani notte si sveglia con il branco.'
              : copy.becomes
                ? 'Ha imitato il veggente: mostragli la carta del veggente. Da domani notte interroga anche lui una persona a notte.'
                : 'Fagli NO con la testa: resta un abitante senza poteri.'}{' '}
            Poi di’ «Buonanotte {roleCall('mitomane')}.»
          </Todo>
        </>
      ) : (
        <DeadCall
          role="mitomane"
          why={!alive ? undefined : g.mythoman === 'lupo' ? 'È un lupo e si è già svegliato con il branco: questo passo serve solo a non farlo capire.' : 'Non ha poteri, ma va chiamato lo stesso per non farlo capire.'}
        />
      )}
      <Below g={g} picking={choosing} />
      <ActionBar>
        {choosing ? (
          <button className="btn primary" disabled={!target} onClick={() => target && dispatch({ type: 'COPY', target })}>
            {target ? `Imita ${nameOf(g, target)}` : 'Scegli chi imita'}
          </button>
        ) : (
          <NextButton g={g} dispatch={dispatch} label="Fatto: avanti" />
        )}
      </ActionBar>
    </Stage>
  );
}

/* ---------------- Gufo ---------------- */

function Owl({ g, dispatch }: StepProps) {
  const [blocked, setBlocked] = useBlocked();
  const [target, setTarget] = useState<string | null>(null);
  const alive = roleAlive(g, 'gufo');
  return (
    <Stage g={g} accent="gufo" art={<RoleScene role="gufo" width={92} dim={!alive} />} who={wakeTitle('gufo')}>
      <Call g={g}>{wakeCall('gufo')}</Call>
      {alive ? (
        <>
          <Todo>
            Il gufo può mandare una persona al ballottaggio. Tocca il nome e conferma, oppure «Nessuno».
          </Todo>
          <PlayerGrid
            g={g}
            players={alivePlayers(g)}
            selected={target ? [target] : []}
            reason={(id) => owlTargetError(g, id)}
            onBlocked={setBlocked}
            onPick={setTarget}
          />
          <Blocked msg={blocked} />
        </>
      ) : (
        <DeadCall role="gufo" />
      )}
      <Below g={g} picking={alive} />
      <ActionBar>
        {alive ? (
          <>
            <button className="btn ghost" onClick={() => dispatch({ type: 'OWL', target: null })}>
              Nessuno
            </button>
            <button className="btn primary" disabled={!target} onClick={() => target && dispatch({ type: 'OWL', target })}>
              {target ? `${nameOf(g, target)} · Buonanotte ${roleCall('gufo')}` : 'Scegli un nome'}
            </button>
          </>
        ) : (
          <NextButton g={g} dispatch={dispatch} label="Avanti" />
        )}
      </ActionBar>
    </Stage>
  );
}

/* ---------------- Chi indica una persona ogni notte ---------------- */

function PickOne({
  g,
  dispatch,
  role,
  todo,
  reason,
  action,
}: StepProps & {
  role: 'burattinaio' | 'pettegola';
  todo: string;
  reason: (id: string) => string | null;
  action: (target: string) => GameAction;
}) {
  const w = useWords();
  const [blocked, setBlocked] = useBlocked();
  const [target, setTarget] = useState<string | null>(null);
  const alive = roleAlive(g, role);
  return (
    <Stage g={g} accent={role} art={<RoleScene role={role} width={92} dim={!alive} />} who={w(wakeTitle(role))}>
      <Call g={g}>{w(wakeCall(role))}</Call>
      {alive ? (
        <>
          <Todo>{todo}</Todo>
          <PlayerGrid
            g={g}
            players={alivePlayers(g)}
            selected={target ? [target] : []}
            reason={reason}
            onBlocked={setBlocked}
            onPick={setTarget}
          />
          <Blocked msg={blocked} />
        </>
      ) : (
        <DeadCall role={role} />
      )}
      <Below g={g} picking={alive} />
      <ActionBar>
        {alive ? (
          <button className="btn primary" disabled={!target} onClick={() => target && dispatch(action(target))}>
            {target ? `${nameOf(g, target)} · Buonanotte ${w(roleCall(role))}` : 'Scegli un nome'}
          </button>
        ) : (
          <NextButton g={g} dispatch={dispatch} label="Avanti" />
        )}
      </ActionBar>
    </Stage>
  );
}

/* ---------------- Fantasmi: agiscono anche da morti ---------------- */

function Ghosts({ g, dispatch }: StepProps) {
  const [blocked, setBlocked] = useBlocked();
  const [target, setTarget] = useState<string | null>(null);
  const ghosts = playersWithRole(g, 'fantasma');
  const many = ghosts.length > 1;
  return (
    <Stage
      g={g}
      accent="fantasma"
      art={<RoleScene role="fantasma" width={92} />}
      who={
        <>
          {wakeTitle('fantasma', many)}
          <span className="who-names">{ghosts.map((p) => (p.alive ? p.name : `${p.name} (fuori dal gioco)`)).join(' · ')}</span>
        </>
      }
    >
      <Call g={g}>{wakeCall('fantasma', many)}</Call>
      <Todo>
        {many
          ? 'I fantasmi, vivi o morti, si mettono d’accordo su una persona sola: tocca il nome e conferma.'
          : 'Il fantasma indica chi spaventare, anche se è già fuori dal gioco: tocca il nome e conferma.'}{' '}
        Domani quella persona non vota.
      </Todo>
      <PlayerGrid
        g={g}
        players={alivePlayers(g)}
        selected={target ? [target] : []}
        reason={(id) => scareTargetError(g, id)}
        onBlocked={setBlocked}
        onPick={setTarget}
      />
      <Blocked msg={blocked} />
      <Below g={g} picking />
      <ActionBar>
        <button className="btn primary" disabled={!target} onClick={() => target && dispatch({ type: 'SCARE', target })}>
          {target ? `${nameOf(g, target)} · Buonanotte ${roleCall('fantasma', many)}` : 'Scegli un nome'}
        </button>
      </ActionBar>
    </Stage>
  );
}

/* ---------------- Cupido e truccavoti: due nomi, una volta a partita ---------------- */

function PickPair({ g, dispatch, role }: StepProps & { role: PairRole }) {
  const { phones } = usePrefs();
  const [blocked, setBlocked] = useBlocked();
  const [sel, setSel] = useState<string[]>([]);
  const alive = roleAlive(g, role);
  const can = alive && pairLeft(g, role);
  const send = (pair: [string, string] | null) => dispatch({ type: role === 'cupido' ? 'CUPID' : 'RIG', pair });
  const pick = (id: string) => {
    if (sel.includes(id)) setSel(sel.filter((x) => x !== id));
    else if (sel.length < 2) setSel([...sel, id]);
    else setBlocked('Sono già due: togli prima un nome.');
  };
  const [a, b] = sel;
  const names = listNames(sel.map((id) => nameOf(g, id)));
  return (
    <Stage
      g={g}
      accent={role}
      art={<RoleScene role={role} width={92} dim={!alive} />}
      who={
        <>
          {wakeTitle(role)}
          {alive && <span className="who-names">{can ? 'Una volta sola in tutta la partita' : 'Ha già scelto'}</span>}
        </>
      }
    >
      <Call g={g}>{wakeCall(role)}</Call>
      {can ? (
        <>
          <Todo>
            {role === 'cupido' ? (
              <>
                Se vuole legare due persone, tocca i due nomi e conferma, altrimenti «Non stanotte».{' '}
                {phones
                  ? 'I due lo leggono aprendo la loro carta sul telefono: domattina di’ a tutti di guardarla, così non si capisce chi sono.'
                  : 'Poi, mentre tutti dormono, fai il giro del tavolo e tocca sulla spalla solo i due frecciati: non devono sapere con chi sono legati.'}
              </>
            ) : (
              'Se vuole scambiare i voti di due persone, tocca i due nomi e conferma, altrimenti «Non stanotte». Vale solo se finiscono insieme al ballottaggio.'
            )}
            <span className="count-chip yes">{sel.length}/2 scelti</span>
          </Todo>
          <PlayerGrid
            g={g}
            players={alivePlayers(g)}
            selected={sel}
            reason={(id) => pairTargetError(g, role, id)}
            onBlocked={setBlocked}
            onPick={pick}
          />
          <Blocked msg={blocked} />
        </>
      ) : (
        <DeadCall role={role} why={alive ? 'Ha già usato il suo potere, ma va chiamato lo stesso per non farlo capire.' : undefined} />
      )}
      <Below g={g} picking={can} />
      <ActionBar>
        {can ? (
          <>
            <button className="btn ghost" onClick={() => send(null)}>
              Non stanotte
            </button>
            <button className="btn primary" disabled={!a || !b} onClick={() => a && b && send([a, b])}>
              {b ? `${role === 'cupido' ? 'Lega' : 'Scambia'} ${names}` : 'Scegli due nomi'}
            </button>
          </>
        ) : (
          <NextButton g={g} dispatch={dispatch} label="Avanti" />
        )}
      </ActionBar>
    </Stage>
  );
}

/** Ruolo già riconosciuto e senza poteri di notte: si passa oltre. */
function Resting({ g, dispatch, role }: StepProps & { role: Role }) {
  return (
    <Stage g={g} accent={role} art={<RoleScene role={role} width={92} />} who={capital(CAST[role].the)}>
      <Todo>
        {capital(CAST[role].the)} non ha poteri di notte. Di’ «Buonanotte {roleCall(role)}.»
      </Todo>
      <Board g={g} />
      <ActionBar>
        <NextButton g={g} dispatch={dispatch} label="Avanti" />
      </ActionBar>
    </Stage>
  );
}

/* ---------------- 7. Fine della notte ---------------- */

function Round({ g, dispatch }: StepProps) {
  const { flavor } = usePrefs();
  return (
    <Stage g={g} accent="villaggio" art={<SleepingVillage width={92} />} who="Sta per fare giorno">
      <Say>{tableLines(g, flavor).join(' ')}</Say>
      <Todo>Controlla che tutti abbiano gli occhi chiusi, poi annuncia il mattino.</Todo>
      <Board g={g} />
      <ActionBar>
        <NextButton g={g} dispatch={dispatch} label="Arriva il mattino" />
      </ActionBar>
    </Stage>
  );
}

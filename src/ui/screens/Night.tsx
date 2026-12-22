import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { GameState, NightStep, Player, Role, SpecialRole, WolfChoice } from '../../logic';
import {
  CAST,
  ROLES,
  alivePlayers,
  awakeWolves,
  bracciaAvailability,
  capital,
  currentSuspectCaller,
  copyTargetError,
  deadPlayers,
  falseTrailAvailability,
  falseTrailTargetError,
  identifyRole,
  identifyTargetError,
  lupettoSignal,
  mediumAnswer,
  mythoMustCopy,
  nightIntroLine,
  nameOf,
  nightSteps,
  owlTargetError,
  protectTargetError,
  reminders,
  reviveTargetError,
  revivesLeft,
  roleAlive,
  roleCount,
  rolesToIdentify,
  seerOfStep,
  seerResult,
  seerTargetError,
  silenceAvailability,
  silenceTargetError,
  victimError,
  visionsLeft,
  type SeerKind,
  roleCall,
  wakeCall,
  wakeTitle,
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
  SilenceIcon,
  TenenteIcon,
  ThumbIcon,
  WolfIcon,
} from '../art/icons';
import { ASK_SILENCE, ASK_TRAIL } from '../../online/narration';
import { RoleScene } from '../art/RoleCard';
import { SleepingVillage } from '../art/Scene';
import { Blocked, PlayerGrid, Remind, useBlocked } from '../components';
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
  { step: 'puttana', label: 'Puttana', icon: <RoleIcon role="puttana" size={18} /> },
  { step: 'criceto', label: 'Criceto', icon: <CricetoIcon size={18} /> },
  { step: 'indemoniato', label: 'Indemoniato', icon: <RoleIcon role="indemoniato" size={18} /> },
  { step: 'mitomane', label: 'Mitomane', icon: <RoleIcon role="mitomane" size={18} /> },
  { step: 'giro', label: 'Giro', icon: <SilenceIcon size={18} /> },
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
          <span className="np-label">{s.label}</span>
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
  return (
    <div className={`stage accent-${accent}`}>
      <NightPath g={g} />
      <div className="stage-body" key={sub ?? g.nightStep}>
        <div className="stage-head">
          <div className="stage-art">{art}</div>
          <div className="stage-who">
            <span className="stage-night">Notte {g.night}</span>
            <strong>{who}</strong>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Ruolo morto (o senza più niente da fare): si chiama comunque, con un piccolo conto alla rovescia. */
function DeadCall({ role, closing = `Buonanotte ${roleCall(role)}.`, why }: { role: Role; closing?: string; why?: string }) {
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
        {why ?? `${capital(CAST[role].the)} è ${role === 'puttana' ? 'morta, ma va chiamata' : 'morto, ma va chiamato'} lo stesso per non farlo capire.`}{' '}
        {done ? (
          <strong>Ora di’ «{closing}»</strong>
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
    case 'criceto':
      return <Resting g={g} dispatch={dispatch} role="criceto" />;
    case 'indemoniato':
      return <Resting g={g} dispatch={dispatch} role="indemoniato" />;
    case 'medium':
      return <Medium g={g} dispatch={dispatch} />;
    case 'puttana':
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

/* ---------------- 1. Il villaggio si addormenta ---------------- */

function Intro({ g, dispatch }: StepProps) {
  const { flavor } = usePrefs();
  return (
    <Stage g={g} accent="villaggio" art={<SleepingVillage width={92} />} who="Scende la notte">
      <Say>{nightIntroLine(g, flavor)}</Say>
      <Todo>Aspetta che tutti abbiano gli occhi chiusi e tamburellino sul tavolo, poi vai avanti.</Todo>
      <Remind items={reminders(g)} />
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
  const names = sel.map((id) => nameOf(g, id)).join(' e ');
  return (
    <Stage
      g={g}
      accent={role}
      sub={`chi-${role}`}
      art={<RoleScene role={role} width={92} />}
      who={
        <>
          {wakeTitle(role)}
          <span className="who-names">Prima notte: scopri chi {want > 1 ? 'sono' : 'è'}</span>
        </>
      }
    >
      <Say>
        Buongiorno {roleCall(role)}, {role === 'lupo' ? 'aprite' : 'apri'} gli occhi.
      </Say>
      <Todo>
        Guarda chi apre gli occhi e tocca {want > 1 ? `i ${want} nomi` : 'il suo nome'}.
        {rolesToIdentify(g).length === 1 && ' Tutti quelli che restano saranno cittadini.'}
        {['criceto', 'indemoniato', 'medium', 'puttana'].includes(role) && ` Poi di’ «Buonanotte ${roleCall(role)}.»`}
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
      <Remind items={reminders(g)} />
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
  const caller = currentSuspectCaller(g)!;
  const [blocked, setBlocked] = useBlocked();
  const others = alivePlayers(g).filter((p) => p.id !== caller.id);
  const counts = caller.role === 'cittadino';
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
      <Say>{caller.name}, indica un sospettato.</Say>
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
      <Remind items={reminders(g)} />
    </Stage>
  );
}

/* ---------------- 3. Lupi: un sotto-passo per ogni domanda ---------------- */

type WolfSub = 'vittima' | 'silenzio' | 'traccia' | 'conferma';

function Wolves({ g, dispatch }: StepProps) {
  const bra = bracciaAvailability(g);
  const sil = silenceAvailability(g);
  const ft = falseTrailAvailability(g);
  const subs: WolfSub[] = ['vittima', ...(sil.ok ? (['silenzio'] as const) : []), ...(ft.ok ? (['traccia'] as const) : []), 'conferma'];
  const [idx, setIdx] = useState(0);
  const [choice, setChoice] = useState<WolfChoice | null>(null);
  const [silence, setSilence] = useState<string | null>(null);
  const [trail, setTrail] = useState<string | null>(null);
  const sub = subs[idx];
  const { say } = usePrefs();
  useEffect(() => {
    if (sub === 'silenzio') say([ASK_SILENCE]);
    else if (sub === 'traccia') say([ASK_TRAIL]);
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
        <Say>{wakeCall('lupo')}</Say>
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
        {!bra.ok && <p className="hint">{bra.reason}</p>}
        {bra.ok && (
          <button
            className={`btn wide option${choice?.kind === 'braccia' ? ' sel' : ''}`}
            onClick={() => {
              setChoice({ kind: 'braccia' });
              next();
            }}
          >
            <BracciaIcon size={22} /> Oppure: braccia incrociate (nessuna vittima)
          </button>
        )}
        <Remind items={reminders(g)} />
      </Stage>
    );
  }

  if (sub === 'silenzio') {
    return (
      <Stage g={g} accent="lupo" art={art} who={who} sub="silenzio">
        <Say>{ASK_SILENCE}</Say>
        <Todo>Se indicano qualcuno, tocca il nome: domani non potrà parlare. Se fanno no con la testa, tocca «Nessuno».</Todo>
        <PlayerGrid
          g={g}
          players={alive.filter((p) => !silenceTargetError(g, p.id))}
          selected={silence ? [silence] : []}
          onPick={(id) => {
            setSilence(id);
            next();
          }}
        />
        <div className="row">
          {backBtn}
          <button
            className="btn ghost"
            onClick={() => {
              setSilence(null);
              next();
            }}
          >
            Nessuno
          </button>
        </div>
        {g.silencedEver.length > 0 && (
          <p className="hint">Già zittiti (non selezionabili): {g.silencedEver.map((id) => nameOf(g, id)).join(', ')}.</p>
        )}
      </Stage>
    );
  }

  if (sub === 'traccia') {
    return (
      <Stage g={g} accent="lupo" art={art} who={who} sub="traccia">
        <Say>{ASK_TRAIL}</Say>
        <Todo>
          Serve a ingannare il veggente: stanotte quella persona gli sembrerà un lupo. Si usa una volta sola. Se non la vogliono, tocca «No».
        </Todo>
        <PlayerGrid
          g={g}
          players={alive.filter((p) => !falseTrailTargetError(g, p.id))}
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
  if (sil.ok) summary.push([<SilenceIcon size={20} />, silence ? `Zittito: ${nameOf(g, silence)}` : 'Nessuno zittito']);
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
      <ActionBar>
        {backBtn}
        <button
          className="btn primary"
          disabled={!choice}
          onClick={() => choice && dispatch({ type: 'WOLVES', choice, silence, falseTrail: trail })}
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
      <Say>{wakeCall('tenente')}</Say>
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
      <Remind items={reminders(g)} />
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
      <Say>{wakeCall('lupetto')}</Say>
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
      <Remind items={reminders(g)} />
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
  const left = visionsLeft(g, who);
  const res = seerResult(g, who);
  const choosing = alive && !res && left > 0;

  return (
    <Stage
      g={g}
      accent={who}
      sub={res ? 'risposta' : 'scelta'}
      art={<RoleScene role={who} width={92} dim={!alive} />}
      who={
        <>
          {wakeTitle(who)}
          {alive && (
            <span className="who-names">{left === 1 ? 'Resta 1 visione' : left ? `Restano ${left} visioni` : 'Visioni finite'}</span>
          )}
        </>
      }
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
          {res.targets.some((id) => g.players.find((p) => p.id === id)?.role === 'criceto') && (
            <p className="hint secret-note">Solo per te: era il criceto mannaro. Per il veggente è NO, ma a fine notte muore.</p>
          )}
        </>
      ) : (
        <>
          <Say>{wakeCall(who)}</Say>
          {!alive ? (
            <DeadCall role={who} />
          ) : !left ? (
            <DeadCall role={who} why="Ha finito le visioni, ma va chiamato lo stesso per non farlo capire." />
          ) : (
            <>
              <Todo>
                {who === 'mitomane' && 'È diventato veggente. '}
                Se vuole usare una visione indica una persona: tocca il nome, poi «Mostra la risposta». Se scuote la testa, tocca «Se la tiene».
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
      <Remind items={reminders(g)} />
      <ActionBar>
        {choosing ? (
          <>
            <button className="btn ghost" onClick={() => dispatch({ type: 'SEE', targets: [] })}>
              Se la tiene
            </button>
            <button className="btn primary" disabled={!sel} onClick={() => sel && dispatch({ type: 'SEE', targets: [sel] })}>
              Mostra la risposta
            </button>
          </>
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
      <Say>{wakeCall('medium')}</Say>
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
      <Remind items={reminders(g)} />
      <ActionBar>
        <NextButton g={g} dispatch={dispatch} label="Fatto: avanti" />
      </ActionBar>
    </Stage>
  );
}

/* ---------------- Puttana ---------------- */

function Revive({ g, dispatch }: StepProps) {
  const [blocked, setBlocked] = useBlocked();
  const [target, setTarget] = useState<string | null>(null);
  const alive = roleAlive(g, 'puttana');
  const left = revivesLeft(g);
  const dead = deadPlayers(g);
  const can = alive && left > 0 && dead.length > 0;
  return (
    <Stage
      g={g}
      accent="puttana"
      art={<RoleScene role="puttana" width={92} dim={!alive} />}
      who={
        <>
          {wakeTitle('puttana')}
          {alive && <span className="who-names">{left === 1 ? 'Resta 1 risurrezione' : `Restano ${left} risurrezioni`}</span>}
        </>
      }
    >
      <Say>{wakeCall('puttana')}</Say>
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
          role="puttana"
          why={!alive ? undefined : left ? 'Non c’è ancora nessuno da riportare in vita, ma va chiamata lo stesso.' : 'Ha finito le risurrezioni, ma va chiamata lo stesso per non farlo capire.'}
        />
      )}
      <Remind items={reminders(g)} />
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
      {!copy && <Say>{wakeCall('mitomane')}</Say>}
      {choosing ? (
        <>
          <Todo>Il mitomane indica chi vuole imitare: tocca il nome e conferma. Succede solo stanotte.</Todo>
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
                ? 'Ha imitato il veggente: mostragli la carta del veggente. Da domani notte ha 2 visioni sue.'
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
      <Remind items={reminders(g)} />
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
      <Say>{wakeCall('gufo')}</Say>
      {alive ? (
        <>
          <Todo>
            Il gufo indica una persona: domani andrà comunque al ballottaggio. Tocca il nome e conferma, oppure «Nessuno».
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
      <Remind items={reminders(g)} />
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

/** Ruolo già riconosciuto e senza poteri di notte: si passa oltre. */
function Resting({ g, dispatch, role }: StepProps & { role: Role }) {
  return (
    <Stage g={g} accent={role} art={<RoleScene role={role} width={92} />} who={capital(CAST[role].the)}>
      <Todo>
        {capital(CAST[role].the)} non ha poteri di notte. Di’ «Buonanotte {roleCall(role)}.»
      </Todo>
      <ActionBar>
        <NextButton g={g} dispatch={dispatch} label="Avanti" />
      </ActionBar>
    </Stage>
  );
}

/* ---------------- 7. Giro del tavolo ---------------- */

function Round({ g, dispatch }: StepProps) {
  const target: Player | undefined = g.draft.silence ? g.players.find((p) => p.id === g.draft.silence) : undefined;
  return (
    <Stage g={g} accent="villaggio" art={<SleepingVillage width={92} />} who="Ultimo passo della notte">
      {target ? (
        <div className="tap-card">
          <SilenceIcon size={34} />
          <p>
            Tocca sulla spalla
            <span className="big-name">{target.name}</span>
            domani è zittito.
          </p>
        </div>
      ) : null}
      <Todo>
        In silenzio, alzati e fai il giro del tavolo: passa dietro a tutti allo stesso modo, così nessuno capisce chi hai toccato.
        {!target && ' Stanotte non devi toccare nessuno, ma fai comunque il giro.'}
      </Todo>
      <Remind items={reminders(g)} />
      <ActionBar>
        <NextButton g={g} dispatch={dispatch} label="Arriva il mattino" />
      </ActionBar>
    </Stage>
  );
}

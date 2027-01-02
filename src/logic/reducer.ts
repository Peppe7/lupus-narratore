import { nextRandom } from './rng';
import {
  alivePlayers,
  bracciaAvailability,
  checkWinner,
  coinDeferral,
  coinTargetError,
  coinsOn,
  currentSuspectCaller,
  copyTargetError,
  cupidLeft,
  gossipLeft,
  cupidTargetError,
  dayCandidates,
  dayVoteResult,
  dayVoters,
  deadPlayers,
  expelTargetError,
  falseTrailAvailability,
  falseTrailTargetError,
  gossipTargetError,
  hamsterWinner,
  heartbroken,
  identifyRole,
  identifyTargetError,
  isWolf,
  mediumAnswer,
  mythoMustCopy,
  nameOf,
  needsCoinDecision,
  needsIdentify,
  nightSteps,
  owlTargetError,
  playerById,
  ghostsOf,
  protectTargetError,
  puppetTargetError,
  ROLE_STEP,
  reviveTargetError,
  revivesLeft,
  manualPartner,
  rigLeft,
  rigTargetError,
  roleAlive,
  roleCount,
  rolesToIdentify,
  scaredToday,
  scareTargetError,
  scaredLine,
  seerAnswer,
  seerOfStep,
  seerResult,
  seerTargetError,
  stepAfter,
  tallyDayVotes,
  tallySuspicions,
  teamOf,
  topOf,
  victimError,
  votedOutFool,
} from './rules';
import { drawPenance, penanceLine } from './penances';
import { morningDeaths } from './reminders';
import { ROLES, SUSPECT_ROLES } from './roles';
import { MAX_GHOSTS, makeDraft } from './setup';
import { capital, inUniverse, isFeminine, onCard } from './universes';
import type {
  CoinOutcome,
  GameAction,
  GameState,
  LogEntry,
  MorningState,
  MythoRole,
  NightStep,
  SpecialRole,
  StoryEvent,
  VictimFate,
  Winner,
} from './types';

export const MAX_COINS = 2;

/**
 * Verifica un'azione: restituisce il motivo del blocco, oppure null se è valida.
 * Il reducer ignora le azioni non valide (lo stato resta identico).
 */
export function validateAction(state: GameState, action: GameAction): string | null {
  if (state.phase === 'fine') return 'La partita è finita.';
  switch (action.type) {
    case 'NEXT':
      return validateNext(state);

    case 'SUSPECT': {
      if (state.phase !== 'notte' || state.nightStep !== 'sospetti') return 'Non è il momento dei sospetti.';
      const caller = currentSuspectCaller(state);
      if (!caller) return 'Tutti i vivi sono già stati chiamati.';
      if (action.target === null) return null;
      const t = playerById(state, action.target);
      if (!t) return 'Giocatore sconosciuto.';
      if (!t.alive) return `${t.name} è già morto.`;
      if (t.id === caller.id) return `${caller.name} non può indicare se stesso.`;
      return null;
    }

    case 'IDENTIFY': {
      if (!state.discovering) return 'I ruoli sono già tutti noti.';
      if (state.phase !== 'notte' || state.nightStep !== ROLE_STEP[action.role]) return 'Non è il turno di questo ruolo.';
      if (!needsIdentify(state, action.role)) return 'Questo ruolo è già stato indicato.';
      const want = roleCount(state, action.role);
      if (new Set(action.ids).size !== action.ids.length) return 'Nomi ripetuti.';
      if (action.ids.length !== want) return want === 1 ? 'Indica una persona.' : `Indica ${want} persone.`;
      for (const id of action.ids) {
        const e = identifyTargetError(state, id);
        if (e) return e;
      }
      return null;
    }

    case 'WOLVES': {
      if (state.phase !== 'notte' || state.nightStep !== 'lupi') return 'Non è il turno dei lupi.';
      if (needsIdentify(state, 'lupo')) return 'Prima indica chi sono i lupi.';
      const { choice } = action;
      if (choice.kind === 'braccia') {
        const a = bracciaAvailability(state);
        if (!a.ok) return a.reason!;
      } else {
        const e = victimError(state, choice.target);
        if (e) return e;
      }
      if (action.falseTrail) {
        const a = falseTrailAvailability(state);
        if (!a.ok) return a.reason!;
        const e = falseTrailTargetError(state, action.falseTrail);
        if (e) return e;
      }
      return null;
    }

    case 'PROTECT': {
      if (state.phase !== 'notte' || state.nightStep !== 'tenente') return 'Non è il turno del tenente.';
      if (needsIdentify(state, 'tenente')) return 'Prima indica chi è il tenente.';
      if (!roleAlive(state, 'tenente')) return 'Il tenente è morto: chiama e chiudi senza scegliere.';
      return protectTargetError(state, action.target);
    }

    case 'SEE': {
      const who = seerOfStep(state);
      if (!who) return 'Non è il turno del veggente.';
      if (needsIdentify(state, 'veggente')) return 'Prima indica chi è il veggente.';
      if (!roleAlive(state, who)) return `Il ${who} è morto: chiama e chiudi senza scegliere.`;
      if (seerResult(state, who)) return `Il ${who} ha già avuto la sua risposta stanotte.`;
      const t = action.targets;
      if (t.length > 1) return 'Una sola persona per notte.';
      if (!t.length) return 'Indica un nome.';
      return seerTargetError(state, t[0], who);
    }

    case 'REVIVE': {
      if (state.phase !== 'notte' || state.nightStep !== 'guaritrice') return 'Non è il turno della guaritrice.';
      if (needsIdentify(state, 'guaritrice')) return 'Prima indica chi è la guaritrice.';
      if (!roleAlive(state, 'guaritrice')) return 'La guaritrice è morta: chiama e chiudi senza scegliere.';
      if (action.target === null) return null;
      if (!revivesLeft(state)) return 'La guaritrice ha già usato tutte le risurrezioni.';
      return reviveTargetError(state, action.target);
    }

    case 'COPY': {
      if (state.phase !== 'notte' || state.nightStep !== 'mitomane') return 'Non è il turno del mitomane.';
      if (needsIdentify(state, 'mitomane')) return 'Prima indica chi è il mitomane.';
      if (!mythoMustCopy(state)) return 'Il mitomane ha già scelto.';
      return copyTargetError(state, action.target);
    }

    case 'OWL': {
      if (state.phase !== 'notte' || state.nightStep !== 'gufo') return 'Non è il turno del gufo.';
      if (needsIdentify(state, 'gufo')) return 'Prima indica chi è il gufo.';
      if (!roleAlive(state, 'gufo')) return 'Il gufo è morto: chiama e chiudi senza scegliere.';
      if (action.target === null) return null;
      return owlTargetError(state, action.target);
    }

    case 'PUPPET': {
      if (state.phase !== 'notte' || state.nightStep !== 'burattinaio') return 'Non è il turno del burattinaio.';
      if (needsIdentify(state, 'burattinaio')) return 'Prima indica chi è il burattinaio.';
      if (!roleAlive(state, 'burattinaio')) return 'Il burattinaio è morto: chiama e chiudi senza scegliere.';
      return puppetTargetError(state, action.target);
    }

    case 'GOSSIP': {
      if (state.phase !== 'notte' || state.nightStep !== 'pettegola') return inUniverse(state.settings.universe, 'Non è il turno della pettegola.');
      if (needsIdentify(state, 'pettegola')) return `Prima indica ${identifyWho(state, 'pettegola')}.`;
      if (!roleAlive(state, 'pettegola'))
        return `${capital(onCard(state.settings.universe, 'pettegola').the)} è ${isFeminine(state.settings.universe, 'pettegola') ? 'morta' : 'morto'}: chiama e chiudi senza scegliere.`;
      return gossipTargetError(state, action.target);
    }

    case 'SCARE': {
      if (state.phase !== 'notte' || state.nightStep !== 'fantasma') return 'Non è il turno del fantasma.';
      if (needsIdentify(state, 'fantasma')) return `Prima indica ${identifyWho(state, 'fantasma')}.`;
      if (!ghostsOf(state).length) return 'Nessuno è un fantasma: chiama e chiudi senza scegliere.';
      return scareTargetError(state, action.target);
    }

    case 'CUPID': {
      if (state.phase !== 'notte' || state.nightStep !== 'cupido') return 'Non è il turno di Cupido.';
      if (needsIdentify(state, 'cupido')) return `Prima indica ${IDENTIFY_WHO.cupido}.`;
      if (!roleAlive(state, 'cupido')) return 'Cupido è morto: chiama e chiudi senza scegliere.';
      if (!cupidLeft(state)) return state.lovers ? 'Cupido ha già una coppia: chiama e chiudi senza scegliere.' : 'Cupido ha già colpito tutti: chiama e chiudi senza scegliere.';
      return action.target === null ? null : cupidTargetError(state, action.target);
    }

    case 'RIG': {
      if (state.phase !== 'notte' || state.nightStep !== 'truccavoti') return 'Non è il turno del truccavoti.';
      if (needsIdentify(state, 'truccavoti')) return `Prima indica ${IDENTIFY_WHO.truccavoti}.`;
      if (!roleAlive(state, 'truccavoti')) return 'Il truccavoti è morto: chiama e chiudi senza scegliere.';
      if (state.rigged) return 'Il truccavoti ha già una coppia pronta: chiama e chiudi senza scegliere.';
      return rigTargetError(state, action.target);
    }

    case 'COINS': {
      if (state.phase !== 'mattina') return 'Le monete si usano al mattino.';
      if (state.coins < MAX_COINS) return 'Servono 2 monete per usare un potere.';
      if (state.morning?.coinDecision) return 'Le monete sono già state usate stamattina.';
      const d = action.decision;
      return d.kind === 'rimanda' ? null : coinTargetError(state, d.kind, d.target);
    }

    case 'DAY_VOTES': {
      if (state.phase !== 'giorno' || state.day?.step !== 'voto') return 'Non è il momento della votazione.';
      const cands = new Set(dayCandidates(state).map((p) => p.id));
      for (const p of dayVoters(state)) {
        if (!(p.id in action.votes)) return `Manca il voto di ${p.name}.`;
      }
      for (const [voter, target] of Object.entries(action.votes)) {
        const v = playerById(state, voter);
        if (!v || !v.alive) return 'Può votare solo chi è vivo.';
        if (voter === scaredToday(state)) return scaredLine(v.name);
        if (target === null) continue;
        if (target === voter) return `${v.name} non può votare se stesso.`;
        if (!cands.has(target)) return `${nameOf(state, target)} non è votabile in questo turno.`;
      }
      return null;
    }

    case 'DAY_ELIMINATE': {
      if (state.phase !== 'giorno' || state.day?.step !== 'voto') return 'Non è il momento della votazione.';
      if (state.day.decisive && state.day.round === 2) return 'Ballottaggio decisivo: registra i singoli voti.';
      if (action.target === null) return null;
      const ok = dayCandidates(state).some((p) => p.id === action.target);
      if (!ok) return `${nameOf(state, action.target)} non è votabile in questo turno.`;
      const other = manualPartner(state, action.target);
      return other && typeof action.both !== 'boolean' ? `Segna se anche ${nameOf(state, other)} ha ricevuto almeno un voto.` : null;
    }

    case 'EXPEL':
      return expelTargetError(state, action.target);
  }
}

function validateNext(state: GameState): string | null {
  const unknown = identifyRole(state);
  if (unknown) return `Prima indica ${identifyWho(state, unknown)}.`;
  if (state.phase === 'notte') {
    switch (state.nightStep) {
      case 'intro':
      case 'lupetto':
      case 'giro':
        return null;
      case 'sospetti':
        return 'Inserisci il sospettato di chi è stato chiamato.';
      case 'lupi':
        return 'Inserisci la scelta dei lupi.';
      case 'tenente':
        return roleAlive(state, 'tenente') ? 'Scegli chi protegge il tenente.' : null;
      case 'veggente':
        return roleAlive(state, 'veggente') && !state.draft.seer ? 'Scegli chi interroga il veggente.' : null;
      case 'gufo':
        return roleAlive(state, 'gufo') ? 'Scegli chi indica il gufo (o nessuno).' : null;
      case 'burattinaio':
        return roleAlive(state, 'burattinaio') ? 'Scegli a chi tocca la penitenza.' : null;
      case 'pettegola':
        return roleAlive(state, 'pettegola') && gossipLeft(state) ? inUniverse(state.settings.universe, 'Scegli chi indica la pettegola.') : null;
      case 'fantasma':
        return ghostsOf(state).length ? 'Scegli chi viene spaventato.' : null;
      case 'cupido':
        return roleAlive(state, 'cupido') && cupidLeft(state) ? 'Scegli chi colpisce Cupido (o nessuno).' : null;
      case 'truccavoti':
        return roleAlive(state, 'truccavoti') && rigLeft(state) ? 'Scegli chi indica il truccavoti.' : null;
      case 'guaritrice':
        return roleAlive(state, 'guaritrice') && revivesLeft(state) && deadPlayers(state).length
          ? 'Scegli chi riporta in vita la guaritrice (o nessuno).'
          : null;
      case 'mitomane':
        if (mythoMustCopy(state)) return 'Scegli chi imita il mitomane.';
        return seerOfStep(state) && roleAlive(state, 'mitomane') && !state.draft.mythoSeer
          ? 'Scegli chi interroga il mitomane.'
          : null;
      case 'medium':
      case 'criceto':
      case 'scemo':
      case 'indemoniato':
        return null;
    }
  }
  if (state.phase === 'mattina') {
    return needsCoinDecision(state) ? 'Prima decidete come usare le 2 monete (o rimandate).' : null;
  }
  if (state.phase === 'giorno') {
    if (state.day?.step === 'voto') return 'Inserisci l’esito della votazione.';
    return null;
  }
  return 'Azione non disponibile.';
}

/** Scelte raggruppate per nome indicato, dal più indicato; chi si è astenuto in fondo. */
function groupVotes(state: GameState, votes: Record<string, string | null>): LogEntry['votes'] {
  const by = new Map<string | null, string[]>();
  for (const p of state.players) {
    if (!(p.id in votes)) continue;
    const name = p.name + (state.phase === 'giorno' && state.doubleVote === p.id && votes[p.id] ? ' (vale 2)' : '');
    by.set(votes[p.id], [...(by.get(votes[p.id]) ?? []), name]);
  }
  return [...by]
    .sort(([a, x], [b, y]) => Number(a === null) - Number(b === null) || y.length - x.length)
    .map(([target, names]) => ({ target: target && nameOf(state, target), by: names }));
}

/** Solo i sospetti che valgono per le monete. */
const suspectVotes = (state: GameState) =>
  groupVotes(
    state,
    Object.fromEntries(
      Object.entries(state.draft.suspicions).filter(([id]) => SUSPECT_ROLES.includes(playerById(state, id)!.role)),
    ),
  );

function addLog(state: GameState, phase: LogEntry['phase'], text: string, ev?: StoryEvent, votes?: LogEntry['votes']): GameState {
  const n = state.night;
  return { ...state, log: [...state.log, { n, phase, text, ...(ev && { ev }), ...(votes && { votes }) }] };
}

function setStep(state: GameState, step: NightStep): GameState {
  return { ...state, nightStep: step };
}

/** Chiamati tutti, si passa ai lupi. */
function closeSuspects(state: GameState): GameState {
  if (state.draft.suspectIndex < state.draft.suspectOrder.length) return state;
  const parts = Object.entries(tallySuspicions(state))
    .sort((a, b) => b[1] - a[1])
    .map(([id, v]) => `${nameOf(state, id)} ${v}`);
  const s = addLog(
    state,
    'notte',
    state.discovering
      ? 'Sospetti raccolti: si contano a fine notte, quando i ruoli sono noti.'
      : `Sospetti validi: ${parts.length ? parts.join(', ') : 'nessuno'}.`,
    undefined,
    state.discovering ? undefined : suspectVotes(state),
  );
  return setStep(s, stepAfter(s, 'sospetti'));
}

/**
 * Chi narra toglie una persona dalla partita. Non è una morte di gioco: il legame di Cupido si scioglie senza vittime,
 * niente fantasma, niente risurrezione, e per il medium non è uscita al voto. Le scelte già fatte su di lei decadono.
 */
function expel(state: GameState, id: string): GameState {
  const { draft, day, morning } = state;
  const drop = <T extends string | null | undefined>(x: T) => (x === id ? null : x);
  const called = draft.suspectOrder.indexOf(id);
  const { [id]: _, ...suspicions } = draft.suspicions;
  const phase = state.phase === 'giorno' ? 'giorno' : 'notte';
  let s: GameState = {
    ...state,
    players: state.players.map((p) => (p.id === id ? { ...p, alive: false, gone: true, death: p.death ?? { phase, n: state.night } } : p)),
    ...(state.ghosts && { ghosts: state.ghosts.filter((x) => x !== id) }),
    // Chi era legato a chi esce tiene la prima freccia: Cupido può abbinare una persona nuova.
    ...(state.lovers?.includes(id) && { lovers: null, cupidFirst: state.lovers.find((x) => x !== id) }),
    ...(state.cupidFirst === id && { cupidFirst: null }),
    ...(state.lastGossip === id && { lastGossip: null }),
    doubleVote: drop(state.doubleVote),
    shield: drop(state.shield),
    owlToday: drop(state.owlToday),
    morning: morning && { ...morning, scared: drop(morning.scared), penance: morning.penance?.id === id ? null : morning.penance },
    draft: {
      ...draft,
      aliveAtStart: draft.aliveAtStart.filter((x) => x !== id),
      suspectOrder: draft.suspectOrder.filter((x) => x !== id),
      suspectIndex: draft.suspectIndex - Number(called >= 0 && called < draft.suspectIndex),
      suspicions,
      wolves: draft.wolves?.kind === 'uccidi' && draft.wolves.target === id ? null : draft.wolves,
      falseTrail: drop(draft.falseTrail),
      owl: drop(draft.owl),
      revive: drop(draft.revive),
      scare: drop(draft.scare),
      puppet: draft.puppet?.id === id ? null : draft.puppet,
    },
  };
  s = settleRig(s, rigStanding(s));
  s = addLog(s, phase, `${nameOf(s, id)} lascia la partita: tolto da chi narra.`, { k: 'espulso', who: nameOf(s, id) });
  const winner = checkWinner(s);
  if (winner) return endGame(s, winner);
  if (s.phase === 'notte') {
    if (s.nightStep === 'sospetti') return closeSuspects(s);
    // Era l'unico fantasma, e toccava a lui.
    return nightSteps(s).includes(s.nightStep) ? s : setStep(s, stepAfter(s, s.nightStep));
  }
  if (day?.step !== 'voto' || !day.candidates) return s;
  const candidates = day.candidates.filter((x) => x !== id);
  if (candidates.length) return { ...s, day: { ...day, candidates } };
  s = addLog(s, 'giorno', 'Nessuno è eliminato. Al ballottaggio non resta nessuno.', { k: 'salvi', tie: false });
  return { ...s, day: { ...day, candidates, step: 'esito', eliminated: null, finalTie: false } };
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  if (validateAction(state, action)) return state;
  switch (action.type) {
    case 'NEXT':
      return applyNext(state);

    case 'SUSPECT': {
      const caller = currentSuspectCaller(state)!;
      const draft = {
        ...state.draft,
        suspicions: { ...state.draft.suspicions, [caller.id]: action.target },
        suspectIndex: state.draft.suspectIndex + 1,
      };
      return closeSuspects({ ...state, draft });
    }

    case 'EXPEL':
      return expel(state, action.target);

    case 'IDENTIFY':
      return identify(state, action.role, action.ids);

    case 'WOLVES': {
      const falseTrail = action.falseTrail ?? null;
      let s: GameState = {
        ...state,
        draft: { ...state.draft, wolves: action.choice, falseTrail },
      };
      s = addLog(
        s,
        'notte',
        action.choice.kind === 'braccia'
          ? 'I lupi incrociano le braccia.'
          : `I lupi scelgono ${nameOf(s, action.choice.target)}.`,
      );
      const marked = playerById(s, falseTrail);
      if (falseTrail && (marked?.role === 'veggente' || (marked?.role === 'mitomane' && s.mythoman === 'veggente')))
        s = wasteTrailOnSeer(s, falseTrail);
      else if (falseTrail)
        s = addLog(s, 'notte', `Falsa traccia su ${nameOf(s, falseTrail)}.`, { k: 'traccia', who: nameOf(s, falseTrail) });
      return setStep(s, 'tenente');
    }

    case 'PROTECT': {
      const s = addLog(
        { ...state, draft: { ...state.draft, protect: action.target } },
        'notte',
        `Il tenente protegge ${nameOf(state, action.target)}.`,
      );
      return setStep(s, stepAfter(s, 'tenente'));
    }

    case 'SEE': {
      const who = seerOfStep(state)!;
      const [target] = action.targets;
      const yes = seerAnswer(state, target);
      const seen = { targets: [target], results: { [target]: yes } };
      const s: GameState = {
        ...state,
        draft: { ...state.draft, ...(who === 'veggente' ? { seer: seen } : { mythoSeer: seen }) },
        powers: { ...state.powers, visioni: (state.powers.visioni ?? 0) + 1 },
      };
      return addLog(
        s,
        'notte',
        `Il ${who} interroga — ${nameOf(s, target)}: ${yes ? 'SÌ' : 'NO'}.`,
        { k: 'visione', seen: [{ who: nameOf(s, target), yes, falseTrail: s.draft.falseTrail === target }] },
      );
    }

    case 'REVIVE': {
      const s = addLog(
        { ...state, draft: { ...state.draft, revive: action.target } },
        'notte',
        action.target ? `La guaritrice riporta in vita ${nameOf(state, action.target)}.` : 'La guaritrice non riporta in vita nessuno.',
      );
      return setStep(s, stepAfter(s, 'guaritrice'));
    }

    case 'COPY': {
      const t = playerById(state, action.target)!;
      const becomes: MythoRole | null = isWolf(state, t) ? 'lupo' : t.role === 'veggente' ? 'veggente' : null;
      const who = state.players.find((p) => p.role === 'mitomane')!.name;
      return addLog(
        { ...state, draft: { ...state.draft, copy: { target: t.id, becomes } } },
        'notte',
        `Il mitomane imita ${t.name}: ${becomes ? `da domani è ${becomes}` : 'resta un semplice abitante'}.`,
        { k: 'imitazione', who, target: t.name, becomes },
      );
    }

    case 'OWL': {
      const s: GameState = { ...state, draft: { ...state.draft, owl: action.target } };
      const logged = action.target
        ? addLog(s, 'notte', `Il gufo indica ${nameOf(s, action.target)}.`, { k: 'gufo', who: nameOf(s, action.target) })
        : addLog(s, 'notte', 'Il gufo non indica nessuno.');
      return setStep(logged, stepAfter(logged, 'gufo'));
    }

    case 'PUPPET': {
      const [what, rngSeed] = drawPenance(state.rngSeed, state.lastPenance);
      const who = nameOf(state, action.target);
      const s = addLog(
        { ...state, rngSeed, lastPenance: what, draft: { ...state.draft, puppet: { id: action.target, what } } },
        'notte',
        `Il burattinaio sceglie ${who}: ${what}.`,
      );
      return setStep(s, stepAfter(s, 'burattinaio'));
    }

    case 'GOSSIP': {
      const s = addLog(
        { ...state, gossipNames: named(state.gossipNames, state.lastGossip, action.target), draft: { ...state.draft, gossip: action.target } },
        'notte',
        `La pettegola indica ${nameOf(state, action.target)}.`,
      );
      return setStep(s, stepAfter(s, 'pettegola'));
    }

    case 'SCARE': {
      const who = nameOf(state, action.target);
      const s = addLog(
        { ...state, draft: { ...state.draft, scare: action.target } },
        'notte',
        ghostsOf(state).length > 1 ? `I fantasmi spaventano ${who}.` : `Il fantasma spaventa ${who}.`,
      );
      return setStep(s, stepAfter(s, 'fantasma'));
    }

    case 'CUPID': {
      const { target } = action;
      const first = state.cupidFirst;
      const cupidNames = named(state.cupidNames, first, target);
      let s: GameState;
      if (target === null) s = addLog(state, 'notte', 'Cupido non scocca nessuna freccia.');
      else if (!first) s = addLog({ ...state, cupidNames, cupidFirst: target }, 'notte', `Cupido colpisce ${nameOf(state, target)} con la prima freccia.`);
      else {
        const [who, other] = [nameOf(state, first), nameOf(state, target)];
        s = addLog(
          { ...state, cupidNames, lovers: [first, target], cupidFirst: null },
          'notte',
          `Cupido lega ${who} e ${other}.`,
          { k: 'frecce', who, other },
        );
      }
      return setStep(s, stepAfter(s, 'cupido'));
    }

    case 'RIG': {
      const s = addLog(
        { ...state, rigNames: [...(state.rigNames ?? []), action.target], draft: { ...state.draft, rig: action.target } },
        'notte',
        `Il truccavoti indica ${nameOf(state, action.target)}.`,
      );
      return setStep(s, stepAfter(s, 'truccavoti'));
    }

    case 'COINS': {
      const d = action.decision;
      const morning = { ...state.morning!, coinDecision: d };
      if (d.kind === 'rimanda') {
        const s: GameState = {
          ...state,
          morning,
          coinsHeld: true,
          powers: { ...state.powers, rimanda: state.powers.rimanda + 1 },
        };
        return addLog(s, 'mattina', coinDeferral[d.reason ?? 'scelta'], { k: 'monete', power: 'rimanda' });
      }
      const base: GameState = { ...state, morning, coins: 0, coinsHeld: false };
      if (d.kind === 'doppioVoto') {
        return addLog(
          { ...base, doubleVote: d.target, powers: { ...base.powers, doppioVoto: base.powers.doppioVoto + 1 } },
          'mattina',
          `Monete spese: doppio voto a ${nameOf(state, d.target)}.`,
          { k: 'monete', power: 'doppioVoto', who: nameOf(state, d.target) },
        );
      }
      return addLog(
        { ...base, shield: d.target, powers: { ...base.powers, scudo: base.powers.scudo + 1 } },
        'mattina',
        `Monete spese: scudo a ${nameOf(state, d.target)} per la prossima notte.`,
        { k: 'monete', power: 'scudo', who: nameOf(state, d.target) },
      );
    }

    case 'DAY_VOTES': {
      const tally = tallyDayVotes(state, action.votes);
      const day = state.day!;
      const parts = Object.entries(tally)
        .sort((a, b) => b[1] - a[1])
        .map(([id, v]) => `${nameOf(state, id)} ${v}`)
        .join(', ');
      const s = addLog(
        state,
        'giorno',
        `${day.round === 2 ? 'Ballottaggio' : 'Votazione'}: ${parts || 'nessun voto'}.`,
        undefined,
        groupVotes(state, action.votes),
      );
      return finishVote(s, tally);
    }

    case 'DAY_ELIMINATE':
      return finishVote(state, null, action.target, action.both);
  }
}

function finishVote(state: GameState, tally: Record<string, number> | null, confirmed?: string | null, both?: boolean): GameState {
  const { winner, tie, runoff, swapped, draw } = dayVoteResult(state, tally, confirmed, both);
  if (swapped) {
    const [who, other] = swapped.map((id) => nameOf(state, id));
    state = addLog({ ...state, rigShown: true }, 'giorno', `Voti truccati: ${who} e ${other} si scambiano i voti.`, { k: 'scambio', who, other });
  }
  // Quello svelato al primo turno non si ripete se al ballottaggio non cambia niente.
  if (swapped || state.day!.swapped) state = { ...state, day: { ...state.day!, swapped } };
  if (draw?.length) {
    const [random, rngSeed] = nextRandom(state.rngSeed);
    const chosen = draw[Math.floor(random * draw.length)];
    state = addLog({ ...state, rngSeed, day: { ...state.day!, drawn: true } }, 'giorno',
      `Parità al ballottaggio decisivo. Sorteggio tra ${draw.map((id) => nameOf(state, id)).join(', ')}.`);
    return eliminate(state, chosen, tally);
  }
  if (winner) return eliminate(state, winner, tally);
  if (runoff.length) {
    const names = runoff.map((id) => nameOf(state, id)).join(', ');
    const s = addLog(state, 'giorno', `Al ballottaggio: ${names}.`);
    return { ...s, day: { ...s.day!, round: 2, candidates: runoff, lastTally: tally } };
  }
  const text = tie ? 'Parità anche al ballottaggio: non esce nessuno.' : 'Nessuno è eliminato.';
  const s = addLog(state, 'giorno', text, { k: 'salvi', tie });
  return { ...s, day: { ...s.day!, step: 'esito', lastTally: tally, eliminated: null, finalTie: tie } };
}

/** La scelta viene accettata anche sul veggente per non tradirne l'identità. */
function wasteTrailOnSeer(s: GameState, target: string): GameState {
  const spent = countTrail(s, false);
  const seer = playerById(s, target)?.role === 'mitomane' ? 'mitomane già veggente' : 'veggente';
  return addLog(
    { ...spent, draft: { ...spent.draft, falseTrail: null } },
    'notte',
    `Falsa traccia sul ${seer} (${nameOf(s, target)}): sprecata.`,
    { k: 'traccia', who: nameOf(s, target), wasted: true },
  );
}

function countTrail(s: GameState, success: boolean): GameState {
  const key = success ? 'tracceRiuscite' : 'tracceSprecate';
  return {
    ...s,
    used: { ...s.used, falsaTraccia: true },
    powers: { ...s.powers, falsaTraccia: s.powers.falsaTraccia + 1, [key]: (s.powers[key] ?? 0) + 1 },
  };
}

export const IDENTIFY_WHO: Record<SpecialRole, string> = {
  lupo: 'chi sono i lupi',
  tenente: 'chi è il tenente',
  lupetto: 'chi è il lupetto',
  veggente: 'chi è il veggente',
  medium: 'chi è il medium',
  gufo: 'chi è il gufo',
  burattinaio: 'chi è il burattinaio',
  pettegola: 'chi è la pettegola',
  fantasma: 'chi è il fantasma',
  guaritrice: 'chi è la guaritrice',
  cupido: 'chi è Cupido',
  scemo: 'chi è lo scemo del villaggio',
  truccavoti: 'chi è il truccavoti',
  indemoniato: 'chi è l’indemoniato',
  mitomane: 'chi è il mitomane',
  criceto: 'chi è il criceto mannaro',
};

/** Ruoli che nella prima notte non fanno altro che farsi riconoscere. */
export const WAKES_TO_BE_KNOWN: readonly SpecialRole[] = ['criceto', 'scemo', 'indemoniato', 'medium', 'guaritrice'];

export const identifyWho = (state: GameState, role: SpecialRole): string =>
  role === 'fantasma' && roleCount(state, role) > 1 ? 'chi sono i fantasmi' : inUniverse(state.settings.universe, IDENTIFY_WHO[role]);

/**
 * Carte coperte: il narratore indica chi ha aperto gli occhi.
 * Quando l'ultimo ruolo è stato indicato, tutti gli altri sono cittadini.
 */
function identify(state: GameState, role: SpecialRole, ids: string[]): GameState {
  let s: GameState = {
    ...state,
    players: state.players.map((p) => (ids.includes(p.id) ? { ...p, role, hidden: false } : p)),
  };
  const names = ids.map((id) => nameOf(s, id)).join(', ');
  s = addLog(s, 'notte', role === 'lupo' ? `I lupi sono: ${names}.` : `${ids.length > 1 ? ROLES[role].plural : ROLES[role].name}: ${names}.`);
  if (role === 'veggente' && s.draft.falseTrail && ids.includes(s.draft.falseTrail)) {
    s = wasteTrailOnSeer(s, s.draft.falseTrail);
  }
  if (!rolesToIdentify(s).length) {
    s = { ...s, discovering: false, players: s.players.map((p) => (p.hidden ? { ...p, hidden: false } : p)) };
    s = addLog(s, 'notte', 'Tutti gli altri sono cittadini.');
    if (coinsOn(s)) {
      const parts = Object.entries(tallySuspicions(s))
        .sort((a, b) => b[1] - a[1])
        .map(([id, v]) => `${nameOf(s, id)} ${v}`);
      s = addLog(s, 'notte', `Sospetti validi: ${parts.length ? parts.join(', ') : 'nessuno'}.`, undefined, suspectVotes(s));
    }
  }
  // Nella prima notte questi ruoli si svegliano solo per farsi riconoscere: si passa subito oltre.
  if (WAKES_TO_BE_KNOWN.includes(role))
    s = setStep(s, stepAfter(s, ROLE_STEP[role]));
  return s;
}

function eliminate(state: GameState, id: string, tally: Record<string, number> | null): GameState {
  const players = state.players.map((p) =>
    p.id === id ? { ...p, alive: false, death: { phase: 'giorno' as const, n: state.night, vote: true } } : p,
  );
  let s: GameState = { ...state, players, quietNights: 0 };
  const out = playerById(s, id)!;
  const turned = out.role === 'lupetto' || out.role === 'mitomane' ? { turned: isWolf(s, out) } : {};
  s = addLog(s, 'giorno', `Il villaggio elimina ${out.name}.`, { k: 'eliminato', who: out.name, ...turned });
  s = { ...s, day: { ...s.day!, step: 'esito', eliminated: id, lastTally: tally, finalTie: false } };
  const [chained, lover] = breakHearts(s, 'giorno');
  s = lover ? { ...chained, day: { ...chained.day!, heartbroken: lover } } : chained;
  const winner = checkWinner(s);
  if (winner) return endGame(s, winner);
  return raiseGhosts(s, 'giorno', lover ? [id, lover] : [id]);
}

/** Chi esce diventa fantasma, finché c'è posto, se non sta con i lupi. Chi torna in vita lascia il suo a chi esce dopo, non a chi era già fuori. */
function raiseGhosts(state: GameState, phase: 'notte' | 'giorno', fallen: string[]): GameState {
  if (!state.ghosts) return state;
  const good = fallen.filter((id) => teamOf(state, playerById(state, id)!) !== 'lupi');
  const added = good.slice(0, Math.max(0, MAX_GHOSTS - state.ghosts.length));
  return added.reduce<GameState>((s, id) => addLog(s, phase, `${nameOf(s, id)} diventa un fantasma.`), { ...state, ghosts: [...state.ghosts, ...added] });
}

/** Se è morto uno dei due legati da Cupido muore anche l'altro; con loro finisce il legame. Se è morto chi era colpito da una freccia sola, Cupido ne sceglie un altro. */
function breakHearts(before: GameState, phase: 'notte' | 'giorno'): [GameState, string | null] {
  const state: GameState = before.cupidFirst && !playerById(before, before.cupidFirst)?.alive ? { ...before, cupidFirst: null } : before;
  const next = heartbroken(state);
  if (!next) return [state.lovers?.every((id) => !playerById(state, id)?.alive) ? { ...state, lovers: null } : state, null];
  const other = nameOf(state, state.lovers!.find((id) => id !== next.id));
  const s: GameState = {
    ...state,
    lovers: null,
    players: state.players.map((p) => (p.id === next.id ? { ...p, alive: false, death: { phase, n: state.night } } : p)),
  };
  return [addLog(s, phase, `${next.name} muore con ${other}: Cupido li aveva legati.`, { k: 'cuore', who: next.name, other }), next.id];
}

function endGame(state: GameState, winner: Winner): GameState {
  const fool = winner === 'villaggio' ? votedOutFool(state) : undefined;
  const hamster = hamsterWinner({ ...state, winner });
  const text =
    winner === 'villaggio'
      ? fool
        ? 'Vincono il villaggio e lo scemo del villaggio.'
        : 'Vince il villaggio.'
      : hamster
        ? 'Vincono i lupi e il criceto mannaro.'
        : 'Vincono i lupi.';
  const s = addLog(fool ? { ...state, fool: fool.id } : state, state.phase === 'giorno' ? 'giorno' : 'mattina', text, {
    k: 'vittoria',
    team: winner,
  });
  return { ...s, winner, phase: 'fine' };
}

function applyNext(state: GameState): GameState {
  if (state.phase === 'notte') {
    switch (state.nightStep) {
      case 'intro':
        return setStep(state, stepAfter(state, 'intro'));
      case 'tenente':
        return setStep(addLog(state, 'notte', 'Tenente morto: chiamato per copertura.'), stepAfter(state, 'tenente'));
      case 'veggente':
        return setStep(
          state.draft.seer
            ? state
            : addLog(state, 'notte', 'Veggente morto: chiamato per copertura.'),
          stepAfter(state, 'veggente'),
        );
      case 'gufo':
        return setStep(addLog(state, 'notte', 'Gufo morto: chiamato per copertura.'), stepAfter(state, 'gufo'));
      case 'burattinaio':
        return setStep(addLog(state, 'notte', 'Burattinaio morto: chiamato per copertura.'), stepAfter(state, 'burattinaio'));
      case 'pettegola':
        return setStep(addLog(state, 'notte', 'Pettegola morta: chiamata per copertura.'), stepAfter(state, 'pettegola'));
      case 'medium': {
        const m = mediumAnswer(state);
        const s =
          m && roleAlive(state, 'medium')
            ? addLog(state, 'notte', `Il medium scopre che ${nameOf(state, m.id)} ${m.wolf ? 'era un lupo' : 'non era un lupo'}.`, {
                k: 'spiriti',
                who: nameOf(state, m.id),
                yes: m.wolf,
              })
            : state;
        return setStep(s, stepAfter(s, 'medium'));
      }
      case 'lupetto':
      case 'fantasma':
      case 'guaritrice':
      case 'cupido':
      case 'criceto':
      case 'scemo':
      case 'indemoniato':
      case 'truccavoti':
      case 'mitomane':
        return setStep(state, stepAfter(state, state.nightStep));
      case 'giro':
        return resolveNight(state);
      default:
        return state;
    }
  }
  if (state.phase === 'mattina') {
    return {
      ...state,
      phase: 'giorno',
      day: { step: 'discussione', decisive: (state.quietNights ?? 0) >= 3, round: 1, candidates: null, lastTally: null, eliminated: null, finalTie: false },
    };
  }
  if (state.phase === 'giorno') {
    if (state.day?.step === 'discussione') return { ...state, day: { ...state.day, step: 'voto' } };
    if (state.day?.step === 'esito') return startNextNight(state);
  }
  return state;
}

/** I nomi già usati, più quelli di adesso. Le partite di prima non li segnavano: chi aspetta la coppia conta lo stesso. */
const named = (names: string[] | undefined, ...more: (string | null | undefined)[]): string[] => [...new Set([...(names ?? []), ...more.filter((id): id is string => !!id)])];

/** I nomi del truccavoti ancora in gioco: due sono la coppia, uno solo aspetta il prossimo. */
function settleRig(state: GameState, names: (string | null | undefined)[]): GameState {
  const [one, two] = names.filter((id): id is string => !!playerById(state, id)?.alive);
  return { ...state, rigged: two ? [one, two] : null, rigFirst: two ? null : (one ?? null) };
}
const rigStanding = (state: GameState) => state.rigged ?? [state.rigFirst];

function startNextNight(state: GameState): GameState {
  const [draft, seed] = makeDraft(state.players, state.rngSeed);
  // Una volta annunciato lo scambio si ricomincia da due persone nuove. Le partite di prima non segnavano chi era già stato indicato.
  const rig = settleRig(state, state.rigShown ? [] : rigStanding(state));
  return {
    ...rig,
    ...(state.rigged && { rigNames: named(state.rigNames, ...state.rigged) }),
    // Chi aspettava il confronto ed è uscito oggi non rientra nella coppia, nemmeno se torna in vita.
    lastGossip: playerById(state, state.lastGossip)?.alive ? state.lastGossip : null,
    rigShown: false,
    night: state.night + 1,
    phase: 'notte',
    nightStep: 'intro',
    draft,
    rngSeed: seed,
    doubleVote: null,
    owlToday: null,
    morning: null,
    lastVoted: state.day?.eliminated ?? null,
    day: null,
  };
}

/** Risoluzione della notte, nell'ordine del regolamento. */
export function resolveNight(state: GameState): GameState {
  const d = state.draft;
  const n = state.night;
  let s: GameState = state;
  const coinsBefore = state.coins;
  let dead: string | null = null;
  let victim: MorningState['victim'] = null;
  let outcome: CoinOutcome = 'nessuno';
  let capped = false;
  // Il conteggio dei sospetti usa lo stato di inizio risoluzione: il lupetto trasformato stanotte è innocente.
  const tally = tallySuspicions(state);

  if (d.wolves?.kind === 'braccia') {
    // 1. Braccia incrociate: nessuna vittima, monete azzerate, nessuna nuova moneta.
    s = {
      ...s,
      coins: 0,
      coinsHeld: false,
      used: { ...s.used, braccia: true },
      powers: { ...s.powers, braccia: s.powers.braccia + 1 },
    };
    outcome = 'sparite';
    s = addLog(s, 'notte', 'Braccia incrociate: nessuna vittima, le monete spariscono.', { k: 'braccia' });
  } else {
    // 2. Vittima.
    if (d.wolves?.kind === 'uccidi') {
      const target = playerById(s, d.wolves.target)!;
      let fate: VictimFate;
      if (d.protect === target.id) fate = 'protetto';
      else if (s.shield === target.id) fate = 'scudo';
      else if (target.role === 'lupetto' && s.lupettoTransformedNight === null) fate = 'trasformato';
      else if (target.role === 'criceto') fate = 'criceto';
      else fate = 'morto';
      victim = { id: target.id, fate };
      if (fate === 'morto') {
        dead = target.id;
        s = {
          ...s,
          players: s.players.map((p) => (p.id === target.id ? { ...p, alive: false, death: { phase: 'notte', n } } : p)),
        };
        s = addLog(s, 'notte', `${target.name} viene sbranato.`, { k: 'ucciso', who: target.name });
      } else if (fate === 'criceto') {
        s = addLog(s, 'notte', `${target.name}, il criceto mannaro, è attaccato ma i lupi non possono ucciderlo.`, {
          k: 'pelliccia',
          who: target.name,
        });
      } else if (fate === 'trasformato') {
        s = { ...s, lupettoTransformedNight: n };
        s = addLog(s, 'notte', `${target.name}, il lupetto, è attaccato e diventa lupo.`, { k: 'trasformato', who: target.name });
      } else {
        if (fate === 'protetto') s = { ...s, powers: { ...s.powers, protezioniRiuscite: s.powers.protezioniRiuscite + 1 } };
        s = addLog(s, 'notte', `${target.name} è attaccato ma si salva (${fate === 'protetto' ? 'protetto dal tenente' : 'scudo'}).`, {
          k: 'salvato',
          who: target.name,
          by: fate === 'protetto' ? 'tenente' : 'scudo',
        });
      }
    }
    // 3. Monete.
    const top = topOf(tally);
    if (top.length > 1) {
      outcome = 'diviso';
      s = addLog(s, 'notte', 'Sospetti in parità: il villaggio è diviso.', { k: 'diviso' });
    } else if (top.length === 1 && isWolf(state, playerById(state, top[0]))) {
      outcome = 'fiutato';
      if (s.coins >= MAX_COINS) {
        capped = true;
        s = addLog(s, 'notte', `Il villaggio fiuta ${nameOf(s, top[0])}, ma le monete sono già al massimo.`, {
          k: 'fiutato',
          who: nameOf(s, top[0]),
        });
      } else {
        s = { ...s, coins: s.coins + 1 };
        s = addLog(s, 'notte', `Il villaggio fiuta ${nameOf(s, top[0])}: +1 moneta (${s.coins}).`, {
          k: 'fiutato',
          who: nameOf(s, top[0]),
        });
      }
    }
  }

  // Il criceto mannaro interrogato muore salvo protezione del tenente.
  let seerDead: string | null = null;
  const hamster = [...(d.seer?.targets ?? []), ...(d.mythoSeer?.targets ?? [])]
    .map((id) => playerById(s, id))
    .find((p) => p?.role === 'criceto' && p.alive && p.id !== d.protect);
  if (hamster) {
    seerDead = hamster.id;
    s = {
      ...s,
      players: s.players.map((p) => (p.id === hamster.id ? { ...p, alive: false, death: { phase: 'notte', n } } : p)),
    };
    s = addLog(s, 'notte', `Il veggente ha guardato ${hamster.name}, il criceto mannaro: muore.`, { k: 'smascherato', who: hamster.name });
  }

  // Il legame di Cupido vale per tutte le morti di stanotte.
  let lover: string | null;
  [s, lover] = breakHearts(s, 'notte');

  // Chi torna in vita era già fuori prima di stanotte: la risurrezione vale anche se la guaritrice muore adesso.
  const back = playerById(s, d.revive);
  if (back) {
    s = {
      ...s,
      revives: (s.revives ?? 0) + 1,
      powers: { ...s.powers, risurrezioni: (s.powers.risurrezioni ?? 0) + 1 },
      players: s.players.map((p) => {
        if (p.id !== back.id) return p;
        const { death: _death, ...rest } = p;
        return { ...rest, alive: true };
      }),
      // Il mitomane torna quello dell'inizio, senza poteri: dalla prossima notte sceglie di nuovo chi imitare.
      ...(back.role === 'mitomane' && { mythoman: null, mythoAgain: true }),
      // Chi risorge smette subito di essere un fantasma, anche se la partita finisce proprio all'alba.
      ...(s.ghosts && { ghosts: s.ghosts.filter((id) => id !== back.id) }),
    };
    s = addLog(s, 'notte', `${back.name} torna in vita.`, { k: 'risorto', who: back.name });
  }

  // Il mitomane prende il ruolo imitato.
  if (d.copy) s = { ...s, mythoman: d.copy.becomes, mythoAgain: false };

  if (d.falseTrail) {
    // Anche con due visioni nella stessa notte, il branco spende un solo potere.
    s = countTrail(s, !!(d.seer?.results[d.falseTrail] || d.mythoSeer?.results[d.falseTrail]));
  }
  // 4. Lo scudo scade a fine notte; la falsa traccia vale solo stanotte (resta nella bozza della notte).
  s = { ...s, shield: null, lastProtected: d.protect };

  // La pettegola confronta le fazioni di inizio notte, prima delle trasformazioni. Servono due persone in gioco:
  // se una esce l'altra aspetta il nome della notte dopo, e fatto il confronto si ricomincia da due persone nuove.
  let gossip: MorningState['gossip'] = null;
  const [first, second] = [s.lastGossip, d.gossip].map((id) => playerById(s, id)).filter((p) => p?.alive);
  if (first && second) {
    gossip = { pair: [first.id, second.id], same: teamOf(state, first) === teamOf(state, second) };
    s = addLog(s, 'notte', `La pettegola confronta ${first.name} e ${second.name}: ${gossip.same ? 'stessa fazione' : 'fazioni diverse'}.`, {
      k: 'pettegolezzo',
      who: first.name,
      other: second.name,
      same: gossip.same,
    });
  }
  s = { ...s, lastGossip: gossip ? null : (first?.id ?? null) };

  const ifAlive = (id: string | null | undefined) => (id && playerById(s, id)?.alive ? id : null);
  s = settleRig(s, [...rigStanding(s), d.rig]);
  if (s.rigged && !state.rigged) {
    const [who, other] = s.rigged.map((id) => nameOf(s, id));
    s = addLog(s, 'notte', `Il truccavoti abbina ${who} e ${other}.`, { k: 'trucco', who, other });
  }
  const owlAlive = ifAlive(d.owl);
  // Si contano i vivi all’alba, dopo il legame di Cupido e l’eventuale risurrezione.
  const scared = alivePlayers(s).length <= 3 ? null : ifAlive(d.scare);
  // Le penitenze si fanno con la voce: chi è spaventato oggi non parla.
  const penance = ifAlive(d.puppet?.id) && d.puppet!.id !== scared ? d.puppet! : null;
  if (penance) s = addLog(s, 'notte', penanceLine(nameOf(s, penance.id), penance.what), { k: 'penitenza', who: nameOf(s, penance.id), what: penance.what });
  if (scared) s = addLog(s, 'notte', scaredLine(nameOf(s, scared)), { k: 'spavento', who: nameOf(s, scared) });
  const morning: MorningState = {
    night: n,
    dead,
    seerDead,
    owl: owlAlive,
    revived: back?.id ?? null,
    heartbroken: lover,
    penance,
    gossip,
    scared,
    victim,
    outcome,
    suspicionTally: tally,
    coinsBefore,
    coinsAfter: s.coins,
    capped,
    coinDecision: null,
  };
  // Solo ciò che si annuncia: se una trasformazione azzerasse il conto, il giorno decisivo mancato la rivelerebbe.
  const quietNights = dead || seerDead || lover || back ? 0 : (state.quietNights ?? 0) + 1;
  s = { ...s, phase: 'mattina', morning, owlToday: owlAlive, quietNights };
  const winner = checkWinner(s);
  if (winner) return endGame(s, winner);
  // Nell'ordine in cui si annunciano: quello delle cause direbbe chi è morto per mano dei lupi.
  return raiseGhosts(s, 'notte', morningDeaths(s));
}

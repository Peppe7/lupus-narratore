import {
  alivePlayers,
  bracciaAvailability,
  checkWinner,
  coinDeferral,
  currentSuspectCaller,
  copyTargetError,
  dayCandidates,
  dayVoteResult,
  deadPlayers,
  falseTrailAvailability,
  falseTrailTargetError,
  identifyRole,
  identifyTargetError,
  isWolf,
  manualMajorityError,
  mediumAnswer,
  mythoMustCopy,
  nameOf,
  needsCoinDecision,
  needsIdentify,
  owlTargetError,
  playerById,
  protectTargetError,
  ROLE_STEP,
  reviveTargetError,
  revivesLeft,
  roleAlive,
  roleCount,
  rolesToIdentify,
  seerAnswer,
  seerOfStep,
  seerResult,
  seerTargetError,
  stepAfter,
  tallyDayVotes,
  tallySuspicions,
  topOf,
  victimError,
} from './rules';
import { ROLES, SUSPECT_ROLES } from './roles';
import { makeDraft } from './setup';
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
  Team,
  VictimFate,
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

    case 'COINS': {
      if (state.phase !== 'mattina') return 'Le monete si usano al mattino.';
      if (state.coins < MAX_COINS) return 'Servono 2 monete per usare un potere.';
      if (state.morning?.coinDecision) return 'Le monete sono già state usate stamattina.';
      const d = action.decision;
      if (d.kind === 'rimanda') return null;
      const p = playerById(state, d.target);
      if (!p) return 'Giocatore sconosciuto.';
      if (!p.alive) return `${p.name} è morto.`;
      return null;
    }

    case 'DAY_VOTES': {
      if (state.phase !== 'giorno' || state.day?.step !== 'voto') return 'Non è il momento della votazione.';
      const cands = new Set(dayCandidates(state).map((p) => p.id));
      for (const p of alivePlayers(state)) {
        if (!(p.id in action.votes)) return `Manca il voto di ${p.name}.`;
      }
      for (const [voter, target] of Object.entries(action.votes)) {
        const v = playerById(state, voter);
        if (!v || !v.alive) return 'Può votare solo chi è vivo.';
        if (target === null) continue;
        if (target === voter) return `${v.name} non può votare se stesso.`;
        if (!cands.has(target)) return `${nameOf(state, target)} non è votabile in questo turno.`;
      }
      return null;
    }

    case 'DAY_ELIMINATE': {
      if (state.phase !== 'giorno' || state.day?.step !== 'voto') return 'Non è il momento della votazione.';
      if (action.target === null) return null;
      const ok = dayCandidates(state).some((p) => p.id === action.target);
      return ok ? manualMajorityError(state, action.target) : `${nameOf(state, action.target)} non è votabile in questo turno.`;
    }
  }
}

function validateNext(state: GameState): string | null {
  const unknown = identifyRole(state);
  if (unknown) return `Prima indica ${IDENTIFY_WHO[unknown]}.`;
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
      let s: GameState = { ...state, draft };
      if (draft.suspectIndex >= draft.suspectOrder.length) {
        const tally = tallySuspicions(s);
        const parts = Object.entries(tally)
          .sort((a, b) => b[1] - a[1])
          .map(([id, v]) => `${nameOf(s, id)} ${v}`);
        s = addLog(
          s,
          'notte',
          s.discovering
            ? 'Sospetti raccolti: si contano a fine notte, quando i ruoli sono noti.'
            : `Sospetti validi: ${parts.length ? parts.join(', ') : 'nessuno'}.`,
          undefined,
          s.discovering ? undefined : suspectVotes(s),
        );
        s = setStep(s, 'lupi');
      }
      return s;
    }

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
      if (falseTrail && playerById(s, falseTrail)?.role === 'veggente')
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
      return setStep(s, 'lupetto');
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
      return finishVote(state, null, action.target);
  }
}

function finishVote(state: GameState, tally: Record<string, number> | null, confirmed?: string | null): GameState {
  const { winner, tie, runoff } = dayVoteResult(state, tally, confirmed);
  if (winner) return eliminate(state, winner, tally);
  if (runoff.length) {
    const names = runoff.map((id) => nameOf(state, id)).join(', ');
    const s = addLog(state, 'giorno', `Al ballottaggio: ${names}.`);
    return { ...s, day: { ...s.day!, round: 2, candidates: runoff, lastTally: tally } };
  }
  const text = tie ? 'Parità anche al ballottaggio: non esce nessuno.' : 'Nessuno è eliminato. Manca la maggioranza assoluta.';
  const s = addLog(state, 'giorno', text, { k: 'salvi', tie });
  return { ...s, day: { ...s.day!, step: 'esito', lastTally: tally, eliminated: null, finalTie: tie } };
}

/** La scelta viene accettata anche sul veggente per non tradirne l'identità. */
function wasteTrailOnSeer(s: GameState, target: string): GameState {
  const spent = countTrail(s, false);
  return addLog(
    { ...spent, draft: { ...spent.draft, falseTrail: null } },
    'notte',
    `Falsa traccia sul veggente (${nameOf(s, target)}): sprecata.`,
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
  guaritrice: 'chi è la guaritrice',
  indemoniato: 'chi è l’indemoniato',
  mitomane: 'chi è il mitomane',
  criceto: 'chi è il criceto mannaro',
};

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
  s = addLog(s, 'notte', role === 'lupo' ? `I lupi sono: ${names}.` : `${ROLES[role].name}: ${names}.`);
  if (role === 'veggente' && s.draft.falseTrail && ids.includes(s.draft.falseTrail)) {
    s = wasteTrailOnSeer(s, s.draft.falseTrail);
  }
  if (!rolesToIdentify(s).length) {
    s = { ...s, discovering: false, players: s.players.map((p) => (p.hidden ? { ...p, hidden: false } : p)) };
    s = addLog(s, 'notte', 'Tutti gli altri sono cittadini.');
    const parts = Object.entries(tallySuspicions(s))
      .sort((a, b) => b[1] - a[1])
      .map(([id, v]) => `${nameOf(s, id)} ${v}`);
    s = addLog(s, 'notte', `Sospetti validi: ${parts.length ? parts.join(', ') : 'nessuno'}.`, undefined, suspectVotes(s));
  }
  // Nella prima notte questi ruoli si svegliano solo per farsi riconoscere: si passa subito oltre.
  if (role === 'criceto' || role === 'indemoniato' || role === 'medium' || role === 'guaritrice')
    s = setStep(s, stepAfter(s, ROLE_STEP[role]));
  return s;
}

function eliminate(state: GameState, id: string, tally: Record<string, number> | null): GameState {
  const players = state.players.map((p) =>
    p.id === id ? { ...p, alive: false, death: { phase: 'giorno' as const, n: state.night } } : p,
  );
  let s: GameState = { ...state, players };
  s = addLog(s, 'giorno', `Il villaggio elimina ${nameOf(s, id)}.`, { k: 'eliminato', who: nameOf(s, id) });
  s = { ...s, day: { ...s.day!, step: 'esito', eliminated: id, lastTally: tally, finalTie: false } };
  const winner = checkWinner(s);
  if (winner) return endGame(s, winner);
  return s;
}

function endGame(state: GameState, winner: Team): GameState {
  const text = winner === 'lupi' ? 'Vincono i lupi.' : winner === 'criceto' ? 'Vince il criceto mannaro.' : 'Vince il villaggio.';
  const s = addLog(state, state.phase === 'giorno' ? 'giorno' : 'mattina', text, {
    k: 'vittoria',
    team: winner,
  });
  return { ...s, winner, phase: 'fine' };
}

function applyNext(state: GameState): GameState {
  if (state.phase === 'notte') {
    switch (state.nightStep) {
      case 'intro':
        return setStep(state, 'sospetti');
      case 'tenente':
        return setStep(addLog(state, 'notte', 'Tenente morto: chiamato per copertura.'), 'lupetto');
      case 'lupetto':
        return setStep(state, 'veggente');
      case 'veggente':
        return setStep(
          state.draft.seer
            ? state
            : addLog(state, 'notte', 'Veggente morto: chiamato per copertura.'),
          stepAfter(state, 'veggente'),
        );
      case 'gufo':
        return setStep(addLog(state, 'notte', 'Gufo morto: chiamato per copertura.'), stepAfter(state, 'gufo'));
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
      case 'guaritrice':
      case 'criceto':
      case 'indemoniato':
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
      day: { step: 'discussione', round: 1, candidates: null, lastTally: null, eliminated: null, finalTie: false },
    };
  }
  if (state.phase === 'giorno') {
    if (state.day?.step === 'discussione') return { ...state, day: { ...state.day, step: 'voto' } };
    if (state.day?.step === 'esito') return startNextNight(state);
  }
  return state;
}

function startNextNight(state: GameState): GameState {
  const [draft, seed] = makeDraft(state.players, state.rngSeed);
  return {
    ...state,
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

  // Il criceto mannaro interrogato dal veggente muore.
  let seerDead: string | null = null;
  const hamster = [...(d.seer?.targets ?? []), ...(d.mythoSeer?.targets ?? [])]
    .map((id) => playerById(s, id))
    .find((p) => p?.role === 'criceto' && p.alive);
  if (hamster) {
    seerDead = hamster.id;
    s = {
      ...s,
      players: s.players.map((p) => (p.id === hamster.id ? { ...p, alive: false, death: { phase: 'notte', n } } : p)),
    };
    s = addLog(s, 'notte', `Il veggente ha guardato ${hamster.name}, il criceto mannaro: muore.`, { k: 'smascherato', who: hamster.name });
  }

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
    };
    s = addLog(s, 'notte', `${back.name} torna in vita.`, { k: 'risorto', who: back.name });
  }

  // Il mitomane prende il ruolo imitato.
  if (d.copy) s = { ...s, mythoman: d.copy.becomes };

  if (d.falseTrail) {
    // Anche con due visioni nella stessa notte, il branco spende un solo potere.
    s = countTrail(s, !!(d.seer?.results[d.falseTrail] || d.mythoSeer?.results[d.falseTrail]));
  }
  // 4. Lo scudo scade a fine notte; la falsa traccia vale solo stanotte (resta nella bozza della notte).
  s = { ...s, shield: null, lastProtected: d.protect };

  const owlAlive = d.owl && playerById(s, d.owl)?.alive ? d.owl : null;
  const morning: MorningState = {
    night: n,
    dead,
    seerDead,
    owl: owlAlive,
    revived: back?.id ?? null,
    victim,
    outcome,
    suspicionTally: tally,
    coinsBefore,
    coinsAfter: s.coins,
    capped,
    coinDecision: null,
  };
  s = { ...s, phase: 'mattina', morning, owlToday: owlAlive };
  const winner = checkWinner(s);
  if (winner) return endGame(s, winner);
  return s;
}

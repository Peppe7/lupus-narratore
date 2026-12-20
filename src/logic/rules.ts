import { compositionFor, normalizeExtras } from './setup';
import type { ExtraRole, GameState, NightStep, Player, Role, SpecialRole, Team } from './types';

export function playerById(state: GameState, id: string | null | undefined): Player | undefined {
  if (!id) return undefined;
  return state.players.find((p) => p.id === id);
}

export function nameOf(state: GameState, id: string | null | undefined): string {
  return playerById(state, id)?.name ?? '—';
}

export function alivePlayers(state: GameState): Player[] {
  return state.players.filter((p) => p.alive);
}

export function isLupettoTransformed(state: GameState): boolean {
  return state.lupettoTransformedNight !== null;
}

/** È un lupo adesso? Il lupetto lo è solo dopo la trasformazione (che avviene alla risoluzione della notte). */
export function isWolf(state: GameState, p: Player | undefined): boolean {
  if (!p) return false;
  return p.role === 'lupo' || (p.role === 'lupetto' && isLupettoTransformed(state));
}

export function teamOf(state: GameState, p: Player): Team {
  if (isWolf(state, p)) return 'lupi';
  return p.role === 'criceto' ? 'criceto' : 'villaggio';
}

/** Ruoli facoltativi scelti per questa partita. */
export function gameExtras(state: GameState): ExtraRole[] {
  return normalizeExtras(state.settings.extras);
}

/** Il ruolo è in partita (anche se ancora coperto)? */
export function roleInGame(state: GameState, role: Role): boolean {
  return roleCount(state, role) > 0;
}

export function playersWithRole(state: GameState, role: Role): Player[] {
  return state.players.filter((p) => p.role === role);
}

export function roleAlive(state: GameState, role: Role): boolean {
  return state.players.some((p) => p.role === role && p.alive);
}

/** Lupi che si svegliano stanotte: lupi vivi + lupetto trasformato nelle notti precedenti. */
export function awakeWolves(state: GameState): Player[] {
  return state.players.filter((p) => p.alive && isWolf(state, p));
}

export function aliveCounts(state: GameState): { wolves: number; village: number } {
  if (state.discovering) {
    // Carte coperte: nella prima notte nessuno è ancora morto, valgono i numeri della composizione.
    const wolves = roleCount(state, 'lupo');
    return { wolves, village: state.players.length - wolves };
  }
  let wolves = 0;
  let village = 0;
  for (const p of state.players) {
    if (!p.alive) continue;
    if (isWolf(state, p)) wolves++;
    else village++;
  }
  return { wolves, village };
}

/**
 * Chi vince adesso (null = si continua). Il criceto mannaro conta tra i non lupi;
 * se è vivo quando la partita finisce, la vittoria è sua.
 */
export function checkWinner(state: GameState): Team | null {
  const { wolves, village } = aliveCounts(state);
  let team: Team | null = null;
  if (wolves === 0) team = 'villaggio';
  else if (wolves >= village) team = 'lupi';
  if (team && roleAlive(state, 'criceto')) return 'criceto';
  return team;
}

export interface Availability {
  ok: boolean;
  reason?: string;
}

export function silenceAvailability(state: GameState): Availability {
  const mode = state.settings.silenceMode;
  if (mode === 'dispari' && state.night % 2 === 0)
    return { ok: false, reason: 'Il silenzio si usa solo nelle notti dispari.' };
  if (mode === 'max2' && state.silenceCount >= 2)
    return { ok: false, reason: 'Il silenzio è già stato usato 2 volte in questa partita.' };
  const candidates = alivePlayers(state).filter((p) => !state.silencedEver.includes(p.id));
  if (!candidates.length) return { ok: false, reason: 'Non c’è nessun vivo che non sia già stato zittito.' };
  return { ok: true };
}

export function bracciaAvailability(state: GameState): Availability {
  if (state.used.braccia) return { ok: false, reason: 'Le braccia incrociate sono già state usate.' };
  if (state.coins < 1) return { ok: false, reason: 'Braccia incrociate non disponibili: il villaggio ha 0 monete.' };
  return { ok: true };
}

export function falseTrailAvailability(state: GameState): Availability {
  if (state.used.falsaTraccia) return { ok: false, reason: 'La falsa traccia è già stata usata.' };
  return { ok: true };
}

export function doubleVisionAvailability(state: GameState): Availability {
  if (state.used.doppiaVisione) return { ok: false, reason: 'La doppia visione è già stata usata.' };
  return { ok: true };
}

/** Motivo per cui un giocatore non può essere vittima dei lupi (null = valido). */
export function victimError(state: GameState, id: string): string | null {
  const p = playerById(state, id);
  if (!p) return 'Giocatore sconosciuto.';
  if (!p.alive) return `${p.name} è già morto.`;
  if (isWolf(state, p)) return `${p.name} è un lupo: i lupi non possono sbranarlo.`;
  return null;
}

export function silenceTargetError(state: GameState, id: string): string | null {
  const p = playerById(state, id);
  if (!p) return 'Giocatore sconosciuto.';
  if (!p.alive) return `${p.name} è già morto.`;
  if (state.silencedEver.includes(id)) return `${p.name} è già stato zittito in questa partita.`;
  return null;
}

export function falseTrailTargetError(state: GameState, id: string): string | null {
  const p = playerById(state, id);
  if (!p) return 'Giocatore sconosciuto.';
  if (!p.alive) return `${p.name} è già morto.`;
  if (isWolf(state, p)) return `${p.name} è un lupo: la falsa traccia va su un innocente.`;
  if (p.role === 'veggente') return 'La falsa traccia non può essere posata sul veggente.';
  return null;
}

export function protectTargetError(state: GameState, id: string): string | null {
  const p = playerById(state, id);
  if (!p) return 'Giocatore sconosciuto.';
  if (!p.alive) return `${p.name} è già morto.`;
  if (state.lastProtected === id) return `Il tenente non può proteggere ${p.name}: l’ha protetto la notte scorsa.`;
  return null;
}

export function owlTargetError(state: GameState, id: string): string | null {
  const p = playerById(state, id);
  if (!p) return 'Giocatore sconosciuto.';
  if (!p.alive) return `${p.name} è già morto.`;
  if (p.role === 'gufo') return 'Il gufo non può indicare se stesso.';
  return null;
}

export function seerTargetError(state: GameState, id: string): string | null {
  const p = playerById(state, id);
  if (!p) return 'Giocatore sconosciuto.';
  if (!p.alive) return `${p.name} è già morto.`;
  if (p.role === 'veggente') return 'Il veggente non può interrogare se stesso.';
  return null;
}

/**
 * Risposta del narratore al veggente: SÌ se il giocatore è un lupo adesso
 * (il lupetto trasformato stanotte non lo è ancora) o se è il bersaglio della falsa traccia di stanotte.
 */
export function seerAnswer(state: GameState, id: string): boolean {
  const p = playerById(state, id);
  if (!p) return false;
  return isWolf(state, p) || state.draft.falseTrail === id;
}

/** Il lupetto verrà trasformato alla risoluzione di questa notte? */
export function lupettoWillTransform(state: GameState): boolean {
  const w = state.draft.wolves;
  if (!w || w.kind !== 'uccidi') return false;
  const p = playerById(state, w.target);
  if (!p || p.role !== 'lupetto' || isLupettoTransformed(state)) return false;
  return state.draft.protect !== p.id && state.shield !== p.id;
}

export type LupettoSignal = 'gia-lupo' | 'si' | 'no' | 'morto';

export function lupettoSignal(state: GameState): LupettoSignal {
  const lup = playersWithRole(state, 'lupetto')[0];
  if (!lup || !lup.alive) return 'morto';
  if (isLupettoTransformed(state)) return 'gia-lupo';
  return lupettoWillTransform(state) ? 'si' : 'no';
}

/** Conteggio dei sospetti: solo cittadini semplici vivi all'inizio della notte. */
export function tallySuspicions(state: GameState): Record<string, number> {
  const tally: Record<string, number> = {};
  for (const voter of state.draft.aliveAtStart) {
    const p = playerById(state, voter);
    if (!p || p.role !== 'cittadino') continue;
    const target = state.draft.suspicions[voter];
    if (!target) continue;
    tally[target] = (tally[target] ?? 0) + 1;
  }
  return tally;
}

/** Restituisce i più votati (array vuoto se nessun voto). */
export function topOf(tally: Record<string, number>): string[] {
  let max = 0;
  let top: string[] = [];
  for (const [id, v] of Object.entries(tally)) {
    if (v > max) {
      max = v;
      top = [id];
    } else if (v === max && v > 0) top.push(id);
  }
  return top;
}

export function currentSuspectCaller(state: GameState): Player | undefined {
  return playerById(state, state.draft.suspectOrder[state.draft.suspectIndex]);
}

/** Pesi di voto del giorno: chi ha il doppio voto vale 2. */
export function tallyDayVotes(state: GameState, votes: Record<string, string | null>): Record<string, number> {
  const tally: Record<string, number> = {};
  for (const [voter, target] of Object.entries(votes)) {
    if (!target) continue;
    const w = state.doubleVote === voter ? 2 : 1;
    tally[target] = (tally[target] ?? 0) + w;
  }
  return tally;
}

export function dayCandidates(state: GameState): Player[] {
  const c = state.day?.candidates;
  return alivePlayers(state).filter((p) => !c || c.includes(p.id));
}

export function needsCoinDecision(state: GameState): boolean {
  return state.phase === 'mattina' && state.coins >= 2 && !state.morning?.coinDecision;
}

/* ---------------- Carte coperte: scoperta dei ruoli nella prima notte ---------------- */

export const ROLE_STEP: Record<SpecialRole, NightStep> = {
  lupo: 'lupi',
  tenente: 'tenente',
  lupetto: 'lupetto',
  veggente: 'veggente',
  gufo: 'gufo',
  criceto: 'criceto',
};

/** Ordine dei passi della notte. */
const STEP_ORDER: NightStep[] = ['intro', 'sospetti', 'lupi', 'tenente', 'lupetto', 'veggente', 'gufo', 'criceto', 'giro'];

/**
 * Passi di questa notte: il gufo solo se è in partita; il criceto mannaro non ha poteri
 * e si sveglia solo nella prima notte a carte coperte, per farsi riconoscere.
 */
export function nightSteps(state: GameState): NightStep[] {
  return STEP_ORDER.filter((s) => {
    if (s === 'gufo') return roleInGame(state, 'gufo');
    if (s === 'criceto') return roleInGame(state, 'criceto') && !!state.discovering;
    return true;
  });
}

/** Passo successivo della notte. */
export function stepAfter(state: GameState, step: NightStep): NightStep {
  const steps = nightSteps(state);
  return steps[steps.indexOf(step) + 1] ?? 'giro';
}

/** Quanti giocatori hanno questo ruolo, secondo la composizione della partita. */
export function roleCount(state: GameState, role: Role): number {
  return compositionFor(state.players.length, state.settings.wolves, gameExtras(state))[role];
}

/** Il ruolo va ancora indicato (prima notte con le carte coperte)? */
export function needsIdentify(state: GameState, role: SpecialRole): boolean {
  return !!state.discovering && roleInGame(state, role) && !state.players.some((p) => p.role === role && !p.hidden);
}

/** Ruoli ancora da indicare in questa prima notte. */
export function rolesToIdentify(state: GameState): SpecialRole[] {
  return (Object.keys(ROLE_STEP) as SpecialRole[]).filter((r) => needsIdentify(state, r));
}

/** Il ruolo del passo attuale, se va ancora indicato. */
export function identifyRole(state: GameState): SpecialRole | null {
  if (state.phase !== 'notte') return null;
  const role = (Object.keys(ROLE_STEP) as SpecialRole[]).find((r) => ROLE_STEP[r] === state.nightStep);
  return role && needsIdentify(state, role) ? role : null;
}

export function identifyTargetError(state: GameState, id: string): string | null {
  const p = playerById(state, id);
  if (!p) return 'Giocatore sconosciuto.';
  if (!p.alive) return `${p.name} è già morto.`;
  if (!p.hidden) return `${p.name} ha già un ruolo.`;
  return null;
}

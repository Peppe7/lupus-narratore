import { ROLE_ORDER, SUSPECT_ROLES } from './roles';
import { compositionFor, normalizeExtras, wolvesOf } from './setup';
import type { ExtraRole, GameState, MythoRole, NightStep, Pair, Player, Role, SpecialRole, Team, Winner } from './types';
import { capital, onCard } from './universes';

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
  return (
    p.role === 'lupo' ||
    (p.role === 'lupetto' && isLupettoTransformed(state)) ||
    (p.role === 'mitomane' && state.mythoman === 'lupo')
  );
}

/** Come si chiama adesso il ruolo di un giocatore: "Mitomane (lupo)". */
export function becameOf(state: GameState, p: Player): MythoRole | null {
  if (p.role === 'lupetto') return isLupettoTransformed(state) ? 'lupo' : null;
  return p.role === 'mitomane' ? state.mythoman ?? null : null;
}

export function teamOf(state: GameState, p: Player): Team {
  // Indemoniato e truccavoti non sono lupi, ma vincono con loro.
  if (isWolf(state, p) || p.role === 'indemoniato' || p.role === 'truccavoti') return 'lupi';
  return p.role === 'criceto' || p.role === 'scemo' ? p.role : 'villaggio';
}

/** Ruoli facoltativi scelti per questa partita. */
export function gameExtras(state: GameState): ExtraRole[] {
  return normalizeExtras(state.settings.extras);
}

/** Il ruolo è in partita (anche se ancora coperto)? */
export function roleInGame(state: GameState, role: Role): boolean {
  return roleCount(state, role) > 0;
}

export interface RoleTally {
  role: Role;
  /** Quante carte. Zero per il fantasma, che non è una carta. */
  n: number;
}

/** I ruoli distribuiti in questa partita, per tutti: mai di chi sono né chi è già fuori, o da chi esce si capirebbe la sua carta. */
export function rolesInPlay(state: GameState): RoleTally[] {
  return ROLE_ORDER.flatMap((role) => {
    const n = state.players.filter((p) => !p.hidden && p.role === role).length;
    return n || (role === 'fantasma' && state.ghosts) ? [{ role, n }] : [];
  });
}

export function playersWithRole(state: GameState, role: Role): Player[] {
  return state.players.filter((p) => p.role === role);
}

/** I fantasmi di adesso, in ordine di uscita. Nelle partite cominciate quando il fantasma era una carta, chi ha quella carta. */
export function ghostsOf(state: GameState): Player[] {
  return state.ghosts ? state.ghosts.map((id) => playerById(state, id)!) : playersWithRole(state, 'fantasma');
}

/**
 * Si chiamano «i fantasmi» appena è fuori più di una persona, anche se non lo sono tutte: dal numero vero si capirebbe chi stava con i lupi.
 */
export const manyGhosts = (state: GameState): boolean => (state.ghosts ? deadPlayers(state) : ghostsOf(state)).length > 1;

/** Chi apre gli occhi quando si chiama questo ruolo, anche se è fuori dal gioco. */
export const calledPlayers = (state: GameState, role: Role): Player[] =>
  role === 'fantasma' ? ghostsOf(state) : playersWithRole(state, role);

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
 * Chi vince adesso (null = si continua). Il criceto mannaro conta tra i non lupi.
 */
export function checkWinner(state: GameState): Winner | null {
  if (state.phase === 'fine') return state.winner;
  const { wolves, village } = aliveCounts(state);
  if (wolves === 0) return 'villaggio';
  return wolves >= village ? 'lupi' : null;
}

/** Il criceto mannaro ancora vivo vince insieme ai lupi. Vale per la partita e per lo storico. */
export function hamsterWinner<P extends { role?: Role; alive: boolean }>(g: { winner: Winner | null; players: readonly P[] }): P | undefined {
  return g.winner === 'lupi' ? g.players.find((p) => p.role === 'criceto' && p.alive) : undefined;
}

/** Lo scemo del villaggio fuori per il voto: se vince il villaggio, vince anche lui. Se torna in vita deve farsi eliminare di nuovo. */
export function votedOutFool(state: GameState): Player | undefined {
  return state.players.find((p) => p.role === 'scemo' && !p.alive && p.death?.vote);
}

export interface Availability {
  ok: boolean;
  reason?: string;
}

/** Si gioca con le monete? Senza, saltano anche i sospetti di ogni notte e le braccia incrociate. */
export const coinsOn = (state: GameState): boolean => state.settings.coins !== false;

export function bracciaAvailability(state: GameState): Availability {
  if (!coinsOn(state)) return { ok: false, reason: 'Si gioca senza monete: niente braccia incrociate.' };
  if (state.used.braccia) return { ok: false, reason: 'Le braccia incrociate sono già state usate.' };
  if (state.coins < 1) return { ok: false, reason: 'Braccia incrociate non disponibili: il villaggio ha 0 monete.' };
  return { ok: true };
}

/** I lupi possono lasciare una falsa traccia, una volta a partita? */
export const trailOn = (state: GameState): boolean => state.settings.falseTrail !== false;

export function falseTrailAvailability(state: GameState): Availability {
  if (!trailOn(state)) return { ok: false, reason: 'Si gioca senza falsa traccia.' };
  if (state.used.falsaTraccia) return { ok: false, reason: 'La falsa traccia è già stata usata.' };
  return { ok: true };
}

/** Persone che la guaritrice può riportare in vita in tutta la partita. */
export const MAX_REVIVES = 2;

export type SeerKind = 'veggente' | 'mitomane';

/** Chi può interrogare nel passo attuale della notte. */
export function seerOfStep(state: GameState): SeerKind | null {
  if (state.phase !== 'notte') return null;
  if (state.nightStep === 'veggente') return 'veggente';
  return state.nightStep === 'mitomane' && state.mythoman === 'veggente' ? 'mitomane' : null;
}

export function seerResult(state: GameState, who: SeerKind) {
  return (who === 'veggente' ? state.draft.seer : state.draft.mythoSeer) ?? null;
}

export function revivesLeft(state: GameState): number {
  return Math.max(0, MAX_REVIVES - (state.revives ?? 0));
}

export function reviveTargetError(state: GameState, id: string): string | null {
  const p = playerById(state, id);
  if (!p) return 'Giocatore sconosciuto.';
  if (p.gone) return `${p.name} è fuori dalla partita.`;
  return p.alive ? `${p.name} è già in gioco.` : null;
}

/** Chi può tornare in vita: non chi è stato tolto dalla partita. */
export function deadPlayers(state: GameState): Player[] {
  return state.players.filter((p) => !p.alive && !p.gone);
}

/** Motivo per cui chi narra non può togliere questa persona dalla partita (null = può). */
export function expelTargetError(state: GameState, id: string): string | null {
  const p = playerById(state, id);
  if (!p) return 'Giocatore sconosciuto.';
  if (p.gone) return `${p.name} è già fuori dalla partita.`;
  if (state.phase === 'fine') return 'La partita è finita.';
  // Senza conoscere la sua carta non si saprebbe chi sta vincendo.
  return state.discovering ? 'Prima finite di scoprire i ruoli: si può fare dalla prima alba.' : null;
}

export function copyTargetError(state: GameState, id: string): string | null {
  const p = playerById(state, id);
  if (!p) return 'Giocatore sconosciuto.';
  if (!p.alive) return `${p.name} è già morto.`;
  if (p.role === 'mitomane') return 'Il mitomane non può imitare se stesso.';
  return null;
}

/** Il mitomane deve ancora scegliere chi imitare? Nella prima notte, e di nuovo ogni volta che torna in vita. */
export function mythoMustCopy(state: GameState): boolean {
  return (state.night === 1 || !!state.mythoAgain) && roleAlive(state, 'mitomane') && !state.draft.copy;
}

/** Cosa dice il narratore al medium: chi è uscito al voto e se era un lupo (null = nessuno). */
export function mediumAnswer(state: GameState): { id: string; wolf: boolean } | null {
  const p = playerById(state, state.lastVoted);
  return p ? { id: p.id, wolf: isWolf(state, p) } : null;
}

/** Motivo per cui un giocatore non può essere vittima dei lupi (null = valido). */
export function victimError(state: GameState, id: string): string | null {
  const p = playerById(state, id);
  if (!p) return 'Giocatore sconosciuto.';
  if (!p.alive) return `${p.name} è già morto.`;
  if (isWolf(state, p)) return `${p.name} è un lupo: i lupi non possono sbranarlo.`;
  return null;
}

export function falseTrailTargetError(state: GameState, id: string): string | null {
  const p = playerById(state, id);
  if (!p) return 'Giocatore sconosciuto.';
  if (!p.alive) return `${p.name} è già morto.`;
  if (isWolf(state, p)) return `${p.name} è un lupo: la falsa traccia va su un innocente.`;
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

export function puppetTargetError(state: GameState, id: string): string | null {
  const p = playerById(state, id);
  if (!p) return 'Giocatore sconosciuto.';
  if (!p.alive) return `${p.name} è già morto.`;
  if (p.role === 'burattinaio') return 'Il burattinaio non può scegliere se stesso.';
  return null;
}

export function gossipTargetError(state: GameState, id: string): string | null {
  const p = playerById(state, id);
  if (!p) return 'Giocatore sconosciuto.';
  if (!p.alive) return `${p.name} è già morto.`;
  const the = capital(onCard(state.settings.universe, 'pettegola').the);
  if (p.role === 'pettegola') return `${the} deve indicare un’altra persona.`;
  if (state.lastGossip === id || state.gossipNames?.includes(id)) return `${the} ha già indicato ${p.name}: ogni persona si può indicare una volta sola.`;
  return null;
}

/** Alla pettegola resta almeno un nome mai indicato. */
export const gossipLeft = (state: GameState): boolean => state.players.some((p) => !gossipTargetError(state, p.id));

export function rigTargetError(state: GameState, id: string): string | null {
  const p = playerById(state, id);
  if (!p) return 'Giocatore sconosciuto.';
  if (!p.alive) return `${p.name} è già morto.`;
  if (p.role === 'truccavoti') return 'Il truccavoti deve indicare un’altra persona.';
  if (state.rigged?.includes(id) || state.rigFirst === id || state.rigNames?.includes(id))
    return `Il truccavoti ha già indicato ${p.name}: ogni persona si può indicare una volta sola.`;
  return null;
}

/** Stanotte il truccavoti deve indicare qualcuno: non ha una coppia pronta e resta un nome mai usato. */
export const rigLeft = (state: GameState): boolean => !state.rigged && state.players.some((p) => !rigTargetError(state, p.id));

export function scareTargetError(state: GameState, id: string): string | null {
  const p = playerById(state, id);
  if (!p) return 'Giocatore sconosciuto.';
  if (!p.alive) return `${p.name} è già morto.`;
  if (p.role === 'fantasma') return 'Un fantasma non può spaventare un fantasma.';
  return null;
}

/** Cupido può scoccare una freccia: una coppia alla volta, e resta un nome mai colpito. */
export const cupidLeft = (state: GameState): boolean => !state.lovers && state.players.some((p) => !cupidTargetError(state, p.id));

export function cupidTargetError(state: GameState, id: string): string | null {
  const p = playerById(state, id);
  if (!p) return 'Giocatore sconosciuto.';
  if (!p.alive) return `${p.name} è già morto.`;
  // I due non devono sapere con chi sono legati: Cupido saprebbe di sé.
  if (p.role === 'cupido') return 'Cupido non può legare se stesso.';
  if (state.cupidFirst === id) return `Cupido ha già colpito ${p.name}: la seconda freccia va a un’altra persona.`;
  if (state.lovers?.includes(id) || state.cupidNames?.includes(id)) return `Cupido ha già colpito ${p.name}: ogni persona si può colpire una volta sola.`;
  return null;
}

/** Chi muore per il legame, quando almeno uno dei due è già morto (null = nessuno). */
export function heartbroken(state: GameState): Player | null {
  const [a, b] = (state.lovers ?? []).map((id) => playerById(state, id));
  if (!a || !b || a.alive === b.alive) return null;
  return a.alive ? a : b;
}

export const scaredLine = (name: string): string => `${name} ha visto un fantasma: oggi non parla e non vota.`;

/** Chi oggi non parla e non vota perché i fantasmi l'hanno spaventato. */
export const scaredToday = (state: GameState): string | null => state.morning?.scared ?? null;

/** Chi vota oggi, per eliminare e sulle monete: i vivi, tranne chi è spaventato. */
export function dayVoters(state: GameState): Player[] {
  const scared = scaredToday(state);
  return alivePlayers(state).filter((p) => p.id !== scared);
}

/** La coppia del truccavoti, se in questo scrutinio si possono votare entrambi. I voti si scambiano se ne ricevono almeno uno a testa. */
export function swappedPair(state: GameState): Pair | null {
  const ids = dayCandidates(state).map((p) => p.id);
  return state.rigged?.every((id) => ids.includes(id)) ? state.rigged : null;
}

/** Motivo per cui un giocatore non può ricevere un potere delle monete (null = valido). */
export function coinTargetError(state: GameState, power: 'doppioVoto' | 'scudo', id: string): string | null {
  const p = playerById(state, id);
  if (!p) return 'Giocatore sconosciuto.';
  if (!p.alive) return `${p.name} è morto.`;
  if (power === 'doppioVoto' && scaredToday(state) === id) return scaredLine(p.name);
  return null;
}

export function seerTargetError(state: GameState, id: string, who: SeerKind = 'veggente'): string | null {
  const p = playerById(state, id);
  if (!p) return 'Giocatore sconosciuto.';
  if (!p.alive) return `${p.name} è già morto.`;
  if (p.role === who) return `Il ${who} non può interrogare se stesso.`;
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

/** Conteggio dei sospetti: solo chi ha un voto valido ed era in vita all'inizio della notte. */
export function tallySuspicions(state: GameState): Record<string, number> {
  const tally: Record<string, number> = {};
  for (const voter of state.draft.aliveAtStart) {
    const p = playerById(state, voter);
    if (!p || !p.role || !SUSPECT_ROLES.includes(p.role)) continue;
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

export const majorityNeeded = (weight: number) => Math.floor(weight / 2) + 1;

/** Monete: serve la maggioranza assoluta. Al ballottaggio passano i primi due e gli eventuali pari merito. */
export function ballot<T extends string>(scores: [T, number][], needed: number) {
  const ranked = scores.filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const winner = ranked.length && ranked[0][1] >= needed ? ranked[0][0] : null;
  const runoff = winner ? [] : ranked.filter(([, n]) => n >= (ranked[1]?.[1] ?? 1)).map(([id]) => id);
  return { winner, runoff };
}

/** I voti disponibili per eliminare, doppio voto compreso. */
const dayWeight = (state: GameState) => dayVoters(state).reduce((n, p) => n + (p.id === state.doubleVote ? 2 : 1), 0);

/** Eliminazione: i più votati. Se è uno solo esce, anche con un voto più degli altri. */
function mostVoted(tally: [string, number][]): string[] {
  const most = Math.max(0, ...tally.map(([, n]) => n));
  return most ? tally.filter(([, n]) => n === most).map(([id]) => id) : [];
}

/** Nel conteggio a voce: l'altra persona della coppia, di cui serve sapere se ha ricevuto voti. */
export function manualPartner(state: GameState, target: string | null | undefined): string | null {
  const pair = swappedPair(state);
  return (target && pair?.includes(target) && pair.find((id) => id !== target)) || null;
}

/**
 * Nel voto rapido il narratore comunica chi ha più voti di tutti, già contati al tavolo.
 * `tally` e `confirmed` sono i voti veri: lo scambio del truccavoti si applica qui, se hanno ricevuto voti entrambi (`both`, nel voto rapido).
 * `swapped`: la coppia, solo se senza lo scambio sarebbe finita in un altro modo. Altrimenti il trucco non si vede, e non si svela.
 */
export function dayVoteResult(state: GameState, tally: Record<string, number> | null, confirmed: string | null = null, both = false) {
  const ready = swappedPair(state);
  const pair = ready && (tally ? ready.every((id) => tally[id] > 0) : both) ? ready : null;
  const real = countDay(state, tally, confirmed, pair);
  const same = !pair || outcomeKey(real) === outcomeKey(countDay(state, tally, confirmed, null));
  return { ...real, swapped: same ? null : pair };
}

interface DayCount {
  winner: string | null;
  tie: boolean;
  runoff: string[];
  /** Ballottaggio decisivo in parità: fra chi si sorteggia. */
  draw?: string[];
}

const outcomeKey = ({ winner, runoff, draw = [] }: DayCount) => JSON.stringify([winner, [...runoff].sort(), [...draw].sort()]);

function countDay(state: GameState, tally: Record<string, number> | null, confirmed: string | null, pair: Pair | null): DayCount {
  const other = (id: string) => (pair?.includes(id) ? pair.find((x) => x !== id)! : id);
  const top = tally ? mostVoted(Object.entries(tally).map(([id, n]) => [other(id), n])) : confirmed ? [other(confirmed)] : [];
  // Con un nome solo si risponde sì o no: chi si astiene lo salva.
  const spared = state.day?.round === 2 && state.day.candidates?.length === 1 && !!tally && top.length === 1 && tally[top[0]] * 2 <= dayWeight(state);
  const winner = top.length === 1 && !spared ? top[0] : null;
  const tie = top.length > 1;
  if (state.day?.round === 2) {
    if (state.day.decisive && !winner && tally) {
      // Tutti a zero sono pari. L'estrazione avviene solo alla conferma.
      const leaders = tie ? top : dayCandidates(state).map((p) => p.id);
      if (leaders.length === 1) return { winner: leaders[0], tie: false, runoff: [] };
      return { winner: null, tie: true, runoff: [], draw: leaders };
    }
    return { winner, tie, runoff: [] };
  }
  const owl = state.owlToday;
  if (owl && playerById(state, owl)?.alive && !top.includes(owl)) {
    // Anche se tutti si astengono, si vota per confermare o salvare l'indicato.
    return { winner: null, tie, runoff: [...top, owl] };
  }
  if (tie) return { winner: null, tie, runoff: top };
  // Nel giorno decisivo qualcuno deve uscire: se nessuno vota, al ballottaggio vanno tutti.
  return { winner, tie, runoff: state.day?.decisive && !winner ? dayCandidates(state).map((p) => p.id) : [] };
}

export const coinDeferral = {
  scelta: 'Il villaggio sceglie di tenere le monete per domani.',
  potere: 'Nessuna maggioranza assoluta sul potere. Monete conservate per domani.',
  destinatario: 'Nessuna maggioranza assoluta sul destinatario. Monete conservate per domani.',
};

export function needsCoinDecision(state: GameState): boolean {
  return state.phase === 'mattina' && state.coins >= 2 && !state.morning?.coinDecision;
}

/* ---------------- Carte coperte: scoperta dei ruoli nella prima notte ---------------- */

export const ROLE_STEP: Record<SpecialRole, NightStep> = {
  lupo: 'lupi',
  tenente: 'tenente',
  lupetto: 'lupetto',
  veggente: 'veggente',
  medium: 'medium',
  gufo: 'gufo',
  burattinaio: 'burattinaio',
  pettegola: 'pettegola',
  fantasma: 'fantasma',
  guaritrice: 'guaritrice',
  cupido: 'cupido',
  criceto: 'criceto',
  scemo: 'scemo',
  indemoniato: 'indemoniato',
  truccavoti: 'truccavoti',
  // Per ultimo: imita ruoli che a questo punto sono già noti.
  mitomane: 'mitomane',
};

/** Ordine dei passi della notte. */
const STEP_ORDER: NightStep[] = [
  'intro',
  'sospetti',
  'lupi',
  'tenente',
  'lupetto',
  'veggente',
  'medium',
  'gufo',
  'burattinaio',
  'pettegola',
  'fantasma',
  'guaritrice',
  'cupido',
  'criceto',
  'scemo',
  'indemoniato',
  'truccavoti',
  'mitomane',
  'giro',
];

/**
 * Passi di questa notte. I sospetti solo se si gioca con le monete; i ruoli facoltativi solo se sono in partita; criceto mannaro, scemo e
 * indemoniato si svegliano solo nella prima notte a carte coperte, per farsi riconoscere; medium e
 * guaritrice non hanno niente da fare finché non c'è un morto, quindi cominciano dalla seconda;
 * il fantasma si chiama appena è uscito qualcuno, anche se nessuno lo è diventato: saltarlo direbbe che chi è fuori stava con i lupi.
 */
export function nightSteps(state: GameState): NightStep[] {
  return STEP_ORDER.filter((s) => {
    switch (s) {
      case 'lupi':
        return !!state.discovering || awakeWolves(state).length > 0;
      case 'sospetti':
        return coinsOn(state);
      case 'lupetto':
      case 'gufo':
      case 'burattinaio':
      case 'pettegola':
      case 'cupido':
      case 'truccavoti':
      case 'mitomane':
        return roleInGame(state, s);
      case 'fantasma':
        return state.ghosts ? deadPlayers(state).length > 0 : roleInGame(state, s);
      case 'criceto':
      case 'scemo':
      case 'indemoniato':
        return roleInGame(state, s) && !!state.discovering;
      case 'medium':
      case 'guaritrice':
        return roleInGame(state, s) && (state.night > 1 || !!state.discovering);
      default:
        return true;
    }
  });
}

/** Passo successivo della notte. */
export function stepAfter(state: GameState, step: NightStep): NightStep {
  const steps = nightSteps(state);
  return steps.find((s) => STEP_ORDER.indexOf(s) > STEP_ORDER.indexOf(step)) ?? 'giro';
}

/** Quanti giocatori hanno questo ruolo, secondo la composizione della partita. */
export function roleCount(state: GameState, role: Role): number {
  const n = compositionFor(state.players.length, wolvesOf(state), gameExtras(state))[role];
  // Nelle partite cominciate quando il fantasma era una carta, ognuno occupa ancora il posto di un cittadino.
  const cards = state.ghosts ? 0 : (state.settings.extras ?? []).filter((r) => r === 'fantasma').length;
  return role === 'fantasma' ? cards : role === 'cittadino' ? n - cards : n;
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

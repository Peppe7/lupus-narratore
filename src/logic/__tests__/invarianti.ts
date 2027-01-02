import {
  EXTRA_ROLES,
  MAX_COINS,
  MAX_GHOSTS,
  MAX_PLAYERS,
  MAX_REVIVES,
  MIN_PLAYERS,
  ROLE_ORDER,
  aliveCounts,
  compositionFor,
  countRoles,
  createGame,
  dayCandidates,
  dayVoters,
  gameExtras,
  gameReducer,
  historyReducer,
  identifyRole,
  initHistory,
  isPlayable,
  isWolf,
  maxWolves,
  normalizeExtras,
  playerById,
  scaredToday,
  teamOf,
  validateAction,
  wolvesOf,
} from '..';
import type { ExtraRole, GameAction, GameState, Role } from '../types';
import type { UniverseId } from '../universes';

/**
 * Partite a caso, ripetibili dal seme, con le regole ricontrollate a ogni mossa senza passare dal reducer.
 * Le usano la suite (poche) e `scripts/qa/motore.mjs` (tante).
 */

export interface Table {
  seed: number;
  players: number;
  wolves: number;
  extras: ExtraRole[];
  coins: boolean;
  covered: boolean;
  universe: UniverseId;
  /** Quanto spesso chi narra toglie qualcuno dalla partita, da 0 a 1 (se manca: mai). */
  expel?: number;
  /** Senza la falsa traccia dei lupi. */
  noTrail?: boolean;
}
export interface Failure {
  table: Table;
  problem: string;
  night: number;
  phase: string;
  step: string;
  action: GameAction | null;
  before: GameState;
  after: GameState;
  /** Le mosse che portano fin lì, dalla prima. */
  actions: GameAction[];
}

export const random = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
};
type Rand = () => number;
const pick = <T,>(list: readonly T[], rand: Rand): T => list[Math.floor(rand() * list.length)];
const shuffle = <T,>(list: readonly T[], rand: Rand): T[] => list.map((x) => [rand(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

/** Un tavolo a caso, sempre valido: ogni ruolo facoltativo c'è una volta su due, se ci sta. */
export function randomTable(seed: number, players?: number): Table {
  const rand = random(seed);
  const n = players ?? MIN_PLAYERS + Math.floor(rand() * (MAX_PLAYERS - MIN_PLAYERS + 1));
  const cards = shuffle(EXTRA_ROLES, rand).filter(() => rand() < 0.5).slice(0, n - MIN_PLAYERS);
  const extras = normalizeExtras([...cards, ...(rand() < 0.5 ? ['fantasma'] : [])]);
  const universe = pick<UniverseId>(['classico', 'harrypotter', 'pirati'], rand);
  return { seed, players: n, wolves: 1 + Math.floor(rand() * maxWolves(n, extras)), extras, coins: rand() < 0.5, covered: rand() < 0.25, universe };
}

export function deal(t: Table): { game: GameState; truth: Role[] } {
  const rand = random(t.seed ^ 0x5bd1e995);
  const comp = compositionFor(t.players, t.wolves, t.extras);
  const truth = shuffle(ROLE_ORDER.flatMap((r) => Array<Role>(comp[r]).fill(r)), rand);
  const game = createGame({
    players: truth.map((role, i) => ({ name: `Nome ${i + 1}`, role: t.covered ? null : role })),
    discover: t.covered,
    wolves: t.wolves,
    extras: t.extras,
    coins: t.coins,
    ...(t.noTrail && { falseTrail: false }),
    universe: t.universe,
    seed: t.seed + 1,
    id: `seme-${t.seed}`,
  });
  return { game, truth };
}

/** Una mossa qualsiasi, anche senza senso: serve a trovare quelle che non dovrebbero passare. */
function anyMove(g: GameState, rand: Rand, truth: Role[], kind = Math.floor(rand() * 17)): GameAction {
  const id = () => (rand() < 0.02 ? 'p99' : pick(g.players, rand).id);
  const maybe = () => (rand() < 0.2 ? null : id());
  const role = identifyRole(g);
  switch (kind) {
    case 0: return { type: 'SUSPECT', target: maybe() };
    case 1: return { type: 'WOLVES', choice: rand() < 0.15 ? { kind: 'braccia' } : { kind: 'uccidi', target: id() }, falseTrail: rand() < 0.2 ? id() : null };
    case 2: return { type: 'PROTECT', target: id() };
    case 3: return { type: 'SEE', targets: rand() < 0.05 ? [id(), id()] : [id()] };
    case 4: return { type: 'REVIVE', target: maybe() };
    case 5: return { type: 'COPY', target: id() };
    case 6: return { type: 'OWL', target: maybe() };
    case 7: return { type: 'PUPPET', target: id() };
    case 8: return { type: 'GOSSIP', target: id() };
    case 9: return { type: 'SCARE', target: id() };
    case 10: return { type: 'CUPID', target: maybe() };
    case 11: return { type: 'RIG', target: id() };
    case 12: return { type: 'COINS', decision: rand() < 0.3 ? { kind: 'rimanda', reason: 'scelta' } : { kind: rand() < 0.5 ? 'doppioVoto' : 'scudo', target: id() } };
    case 13: return { type: 'DAY_ELIMINATE', target: maybe(), ...(rand() < 0.9 && { both: rand() < 0.5 }) };
    case 14: return { type: 'DAY_VOTES', votes: Object.fromEntries(g.players.map((p) => [p.id, maybe()])) };
    case 15: return { type: 'IDENTIFY', role: role ?? 'lupo', ids: role ? [id()] : g.players.filter((_, i) => truth[i] === 'lupo').map((p) => p.id) };
    default: return { type: 'NEXT' };
  }
}

/** Quali mosse di `anyMove` hanno senso adesso. */
const KINDS: Partial<Record<GameState['nightStep'], number[]>> = {
  sospetti: [0], lupi: [1], tenente: [2], veggente: [3], guaritrice: [4], mitomane: [3, 5], gufo: [6], burattinaio: [7], pettegola: [8], fantasma: [9], cupido: [10], truccavoti: [11],
};
const kindsNow = (g: GameState) => (g.phase === 'notte' ? KINDS[g.nightStep]! : g.phase === 'mattina' ? [12] : [13]);

/** I voti del giorno: dispersi, concentrati su qualcuno o tutti astenuti. */
function ballots(g: GameState, rand: Rand): GameAction {
  const cands = dayCandidates(g).map((p) => p.id);
  const loved = pick(cands, rand);
  const mood = rand();
  const votes = Object.fromEntries(
    dayVoters(g).map((p) => {
      if (mood < 0.06 || rand() < 0.1) return [p.id, null];
      const target = mood < 0.7 && rand() < 0.8 ? loved : pick(cands, rand);
      return [p.id, target === p.id ? (cands.find((c) => c !== p.id) ?? null) : target];
    }),
  );
  return { type: 'DAY_VOTES', votes };
}

/** Una mossa valida per il momento attuale. Con le carte coperte vale anche rispetto ai ruoli veri. */
function goodMove(g: GameState, rand: Rand, truth: Role[]): GameAction | null {
  const role = identifyRole(g);
  if (role) return { type: 'IDENTIFY', role, ids: g.players.filter((_, i) => truth[i] === role).map((p) => p.id) };
  // Il ballottaggio decisivo vuole i singoli voti.
  if (g.phase === 'giorno' && g.day!.step === 'voto' && (rand() < 0.85 || (g.day!.decisive && g.day!.round === 2))) return ballots(g, rand);
  // Con le carte coperte il narratore registra ciò che fanno i giocatori veri: non sceglie mosse impossibili per loro.
  const real: GameState = g.discovering ? { ...g, discovering: false, players: g.players.map((p, i) => ({ ...p, role: truth[i], hidden: false })) } : g;
  const ok = (a: GameAction) => validateAction(g, a) === null && (a.type === 'NEXT' || validateAction(real, a) === null);
  const next: GameAction = { type: 'NEXT' };
  if (ok(next)) return next;
  for (let i = 0; i < 4000; i++) {
    const a = anyMove(g, rand, truth, pick(kindsNow(g), rand));
    if (ok(a)) return a;
  }
  return null;
}

/* ---------------- Controlli ---------------- */

/** Ciò che deve valere in ogni momento. Il primo problema trovato, o null. */
export function stateProblem(g: GameState): string | null {
  const ids = new Set(g.players.map((p) => p.id));
  if (ids.size !== g.players.length) return 'id ripetuti';
  const refs = [
    ...g.draft.aliveAtStart, ...g.draft.suspectOrder, ...Object.keys(g.draft.suspicions), ...Object.values(g.draft.suspicions),
    g.draft.wolves?.kind === 'uccidi' ? g.draft.wolves.target : null, g.draft.falseTrail, g.draft.protect, g.draft.owl, g.draft.revive, g.draft.copy?.target,
    ...(g.draft.seer?.targets ?? []), ...(g.draft.mythoSeer?.targets ?? []), g.draft.puppet?.id, g.draft.gossip, g.draft.rig, g.draft.scare,
    ...(g.ghosts ?? []), ...(g.lovers ?? []), ...(g.rigged ?? []), g.lastProtected, g.lastVoted, g.lastGossip, g.rigFirst, g.cupidFirst, g.doubleVote, g.owlToday, g.shield, g.fool,
    g.morning?.dead, g.morning?.seerDead, g.morning?.revived, g.morning?.heartbroken, g.morning?.scared, g.morning?.owl, g.morning?.victim?.id,
    ...(g.day?.candidates ?? []), g.day?.eliminated, g.day?.heartbroken,
  ];
  for (const id of refs) if (id != null && !ids.has(id)) return `giocatore inesistente: ${id}`;
  if (g.coins < 0 || g.coins > MAX_COINS) return `monete: ${g.coins}`;
  if (g.settings.coins === false && (g.coins || g.used.braccia || g.powers.doppioVoto || g.powers.scudo)) return 'monete in una partita senza';
  if (!g.discovering) {
    const want = compositionFor(g.players.length, wolvesOf(g), gameExtras(g));
    const have = countRoles(g.players.map((p) => p.role));
    for (const r of ROLE_ORDER) if (want[r] !== have[r]) return `carte: ${r} ${have[r]} invece di ${want[r]}`;
    if (g.players.some((p) => p.hidden)) return 'carta coperta dopo la scoperta';
  } else if (g.phase !== 'notte' || g.night !== 1) return 'scoperta dei ruoli dopo la prima notte';
  for (const p of g.players) if (p.alive === !!p.death) return `${p.id}: vivo ${p.alive}, morte ${JSON.stringify(p.death)}`;
  if (g.ghosts) {
    if (g.ghosts.length > MAX_GHOSTS || new Set(g.ghosts).size !== g.ghosts.length) return `fantasmi: ${g.ghosts}`;
    const alive = g.ghosts.find((id) => playerById(g, id)!.alive);
    if (alive) return `fantasma vivo: ${alive}`;
    const evil = g.ghosts.find((id) => teamOf(g, playerById(g, id)!) === 'lupi');
    if (evil) return `fantasma dalla parte dei lupi: ${evil}`;
  }
  if ((g.revives ?? 0) > MAX_REVIVES || (g.revives ?? 0) !== (g.powers.risurrezioni ?? 0)) return `risurrezioni: ${g.revives}`;
  if (g.powers.braccia > 1 || g.used.braccia !== g.powers.braccia > 0) return 'braccia incrociate';
  if (g.settings.falseTrail === false && (g.used.falsaTraccia || g.draft.falseTrail)) return 'falsa traccia in una partita senza';
  if (g.powers.falsaTraccia > 1 || (g.powers.falsaTraccia > 0 && !g.used.falsaTraccia)) return 'falsa traccia';
  if (g.lovers && !g.lovers.every((id) => playerById(g, id)!.alive)) return 'legame rimasto con un morto';
  if (g.cupidFirst && !playerById(g, g.cupidFirst)!.alive) return 'prima freccia rimasta su un morto';
  if (g.cupidFirst && g.lovers) return 'una freccia di troppo';
  if (g.lastGossip && (g.phase === 'notte' || g.phase === 'mattina') && !playerById(g, g.lastGossip)!.alive) return 'confronto in attesa di un morto';
  for (const names of [g.cupidNames, g.gossipNames, g.rigNames]) if (names && new Set(names).size !== names.length) return 'la stessa persona indicata due volte';
  if (g.mythoAgain && g.mythoman) return 'mitomane tornato con il ruolo di prima';
  const { wolves, village } = aliveCounts(g);
  const due = wolves === 0 ? 'villaggio' : wolves >= village ? 'lupi' : null;
  if ((g.phase === 'fine') !== (g.winner !== null)) return `fase ${g.phase} con vincitore ${g.winner}`;
  if (g.winner !== due && !g.discovering) return `vincitore ${g.winner}, ma ${wolves} lupi e ${village} altri`;
  if (g.phase === 'giorno') {
    const scared = scaredToday(g);
    const voters = dayVoters(g);
    if (voters.some((p) => !p.alive || p.id === scared)) return 'vota chi non può';
    if (scared && g.morning!.scared && g.players.filter((p) => p.alive).length <= 2) return 'spavento con troppo pochi vivi';
    if (g.day!.step === 'voto' && dayCandidates(g).some((p) => !p.alive)) return 'candidato morto';
    if (g.day!.step === 'voto' && !dayCandidates(g).length) return 'nessun candidato';
  }
  if (!isPlayable(JSON.parse(JSON.stringify(g)))) return 'il salvataggio non si riaprirebbe';
  return null;
}

/** L'esito della notte ricalcolato da capo, dalle scelte registrate: chi deve essere vivo all'alba. */
function dawnAlive(g: GameState): Set<string> {
  const alive = new Set(g.players.filter((p) => p.alive).map((p) => p.id));
  const d = g.draft;
  const role = (id: string) => playerById(g, id)!.role;
  const dead: string[] = [];
  if (d.wolves?.kind === 'uccidi') {
    const v = d.wolves.target;
    const bitten = role(v) === 'lupetto' && g.lupettoTransformedNight === null;
    if (v !== d.protect && v !== g.shield && !bitten && role(v) !== 'criceto') dead.push(v);
  }
  for (const id of [...(d.seer?.targets ?? []), ...(d.mythoSeer?.targets ?? [])]) if (role(id) === 'criceto' && id !== d.protect) dead.push(id);
  if (g.lovers?.some((id) => dead.includes(id))) dead.push(...g.lovers);
  dead.forEach((id) => alive.delete(id));
  if (d.revive) alive.add(d.revive);
  return alive;
}

/** Il totale dei voti ricontato da capo. */
function recount(g: GameState, votes: Record<string, string | null>): Map<string, number> {
  const out = new Map<string, number>();
  for (const [voter, target] of Object.entries(votes)) if (target) out.set(target, (out.get(target) ?? 0) + (voter === g.doubleVote ? 2 : 1));
  return out;
}

/** Ciò che deve valere fra una mossa e la seguente. */
export function moveProblem(a: GameState, action: GameAction, b: GameState): string | null {
  if (b === a) return 'mossa valida senza effetto';
  if (b.log.length < a.log.length || a.log.some((e, i) => e !== b.log[i])) return 'registro riscritto';
  if (b.id !== a.id || b.settings !== a.settings) return 'partita cambiata';
  if (b.night < a.night || b.night > a.night + 1) return 'notte saltata';
  for (const [i, p] of a.players.entries()) {
    const q = b.players[i];
    if (q.id !== p.id || q.name !== p.name) return `identità cambiata: ${p.id}`;
    if (q.role !== p.role && !(a.discovering && p.hidden)) return `carta cambiata: ${p.id}`;
  }
  for (const k of ['braccia', 'falsaTraccia'] as const) if (a.used[k] && !b.used[k]) return `potere ricaricato: ${k}`;
  if (a.lupettoTransformedNight !== null && b.lupettoTransformedNight !== a.lupettoTransformedNight) return 'il lupetto è tornato indietro';
  // Il mitomane cambia solo all'alba: quando torna in vita, e dopo aver scelto chi imitare.
  const dawn = a.phase === 'notte' && b.phase !== 'notte' && action.type !== 'EXPEL';
  if (dawn && playerById(a, a.draft.revive)?.role === 'mitomane') {
    if (b.mythoman !== null || !b.mythoAgain) return 'il mitomane risorto non è tornato quello dell’inizio';
  } else if (dawn && a.draft.copy) {
    if (a.night > 1 && !a.mythoAgain) return 'il mitomane ha imitato di nuovo senza essere risorto';
    if (b.mythoman !== a.draft.copy.becomes || b.mythoAgain) return 'il mitomane non è diventato chi ha imitato';
  } else if (b.mythoman !== a.mythoman || b.mythoAgain !== a.mythoAgain) return 'il mitomane è cambiato da solo';
  if (b.lovers && b.lovers !== a.lovers && !(action.type === 'CUPID' && a.cupidFirst && b.lovers.join() === [a.cupidFirst, action.target].join())) return 'legame nato senza la seconda freccia';
  const left = action.type === 'EXPEL' && a.lovers?.includes(action.target) ? a.lovers.find((id) => id !== action.target) : null;
  if (b.cupidFirst && b.cupidFirst !== a.cupidFirst && b.cupidFirst !== left && !(action.type === 'CUPID' && !a.cupidFirst && b.cupidFirst === action.target)) return 'prima freccia cambiata';
  const alive = (g: GameState) => g.players.filter((p) => p.alive).map((p) => p.id);
  const died = alive(a).filter((id) => !playerById(b, id)!.alive);
  const born = alive(b).filter((id) => !playerById(a, id)!.alive);

  if (action.type === 'EXPEL') {
    const p = playerById(a, action.target)!;
    if (died.join() !== (p.alive ? p.id : '') || born.length) return `espulso ${p.id}: escono ${died}, tornano ${born}`;
    if (!playerById(b, p.id)!.gone || b.ghosts?.includes(p.id)) return 'chi è stato espulso è ancora in gioco';
    if (b.night !== a.night || b.coins !== a.coins) return 'l’espulsione ha cambiato altro';
    return null;
  }
  if (a.players.some((p, i) => p.gone !== b.players[i].gone)) return 'espulso senza un comando';
  if (b.players.some((p) => p.gone && p.alive)) return 'chi è stato espulso è tornato in vita';
  if (a.phase === 'notte' && b.phase !== 'notte') {
    const want = dawnAlive(a);
    if (b.players.some((p) => p.alive !== want.has(p.id))) return `alba: vivi ${alive(b)} invece di ${[...want]}`;
    if (b.phase === 'mattina' && b.ghosts) {
      const stay = a.ghosts!.filter((id) => id !== a.draft.revive);
      if (stay.some((id, i) => b.ghosts![i] !== id)) return 'fantasmi: qualcuno ha perso il posto';
      const good = died.filter((id) => teamOf(b, playerById(b, id)!) !== 'lupi');
      if (b.ghosts.length !== Math.min(MAX_GHOSTS, stay.length + good.length)) return 'fantasmi: posti contati male';
      if (b.ghosts.slice(stay.length).some((id) => !died.includes(id))) return 'fantasmi: è subentrato chi era già fuori';
    }
    if (b.shield) return 'scudo oltre la notte';
    const names = [...(a.rigged ?? [a.rigFirst]), a.draft.rig].filter((id) => id && playerById(b, id)!.alive);
    if ((b.rigged ?? [b.rigFirst]).filter(Boolean).join() !== names.join() || !!b.rigged !== (names.length === 2)) return 'coppia del truccavoti sbagliata';
    const pair = [a.lastGossip, a.draft.gossip].filter((id) => id && playerById(b, id)!.alive);
    if ((b.morning!.gossip?.pair ?? []).join() !== (pair.length === 2 ? pair.join() : '') || (b.lastGossip ?? null) !== (pair.length === 1 ? pair[0] : null)) return 'confronto della pettegola sbagliato';
    const gained = b.coins - a.coins;
    if (gained > 1 || (a.draft.wolves?.kind === 'braccia' ? b.coins !== 0 : gained < 0)) return `monete da ${a.coins} a ${b.coins}`;
  } else if (action.type === 'DAY_VOTES' || action.type === 'DAY_ELIMINATE') {
    const out = b.day!.step === 'esito' ? b.day!.eliminated : null;
    const lover = out && a.lovers?.includes(out) ? a.lovers.find((id) => id !== out)! : null;
    if ([...died].sort().join() !== [out, lover].filter(Boolean).sort().join()) return `al voto escono ${died}, non ${out}`;
    if (born.length) return 'qualcuno è risorto al voto';
    const given = action.type === 'DAY_VOTES' ? recount(a, action.votes) : null;
    const swapped = !!a.rigged?.every((id) => playerById(a, id)!.alive && (!a.day!.candidates || a.day!.candidates.includes(id)) && (given ? given.has(id) : action.type === 'DAY_ELIMINATE' && action.both));
    if (b.rigged !== a.rigged || (b.day!.swapped && !(swapped && b.rigShown))) return 'scambio dei voti fuori posto';
    if (action.type === 'DAY_VOTES') {
      const count = recount(a, action.votes);
      const max = Math.max(0, ...count.values());
      const voters = dayVoters(a);
      const weight = voters.length + Number(voters.some((p) => p.id === a.doubleVote));
      if ([...count.values()].reduce((x, y) => x + y, 0) > weight) return 'più voti che votanti';
      const real = (id: string) => count.get(swapped && a.rigged!.includes(id) ? a.rigged!.find((x) => x !== id)! : id) ?? 0;
      // Se esce uno dei due con i voti dell'altro, si deve dire.
      if (swapped && out && a.rigged!.includes(out) && !a.day!.decisive && !b.day!.swapped) return 'scambio taciuto';
      const first = [...count.keys()].filter((id) => real(id) === max);
      const last = a.day!.round === 2;
      // Su un nome solo, quello del gufo, servono più voti che astensioni.
      const due = last && a.day!.candidates!.length === 1 ? max * 2 > weight : first.length === 1;
      if (out) {
        if (real(out) !== max) return 'esce chi non era in testa';
        if (!due && !(last && a.day!.decisive)) return 'esce qualcuno senza un voto in più degli altri';
      } else if (last ? due || a.day!.decisive : due && first[0] === (a.owlToday ?? first[0])) return 'qualcuno doveva uscire';
      if (b.day!.round === 2 && a.day!.round === 1 && !b.day!.candidates!.length) return 'ballottaggio vuoto';
    }
    if (a.day!.round === 2 && b.day!.step === 'voto') return 'terzo turno di voto';
  } else if (died.length || born.length) return 'morti o risorti nel momento sbagliato';
  if (a.phase === 'giorno' && b.phase === 'notte') {
    if (b.doubleVote || b.owlToday || b.rigShown || b.morning || b.day) return 'effetti del giorno rimasti nella notte';
    if (b.draft.wolves || b.draft.protect || b.draft.seer || b.draft.revive || b.draft.scare || b.draft.owl || b.draft.rig || Object.keys(b.draft.suspicions).length) return 'scelte della notte prima';
    if (b.draft.aliveAtStart.join() !== alive(b).join()) return 'vivi di inizio notte sbagliati';
    const stay = a.rigShown ? [] : (a.rigged ?? [a.rigFirst]).filter((id) => id && playerById(b, id)!.alive);
    if ((b.rigged ?? [b.rigFirst]).filter(Boolean).join() !== stay.join() || !!b.rigged !== (stay.length === 2)) return 'coppia del truccavoti rimasta o persa';
    if ((b.lastGossip ?? null) !== (a.lastGossip && playerById(b, a.lastGossip)!.alive ? a.lastGossip : null)) return 'confronto in attesa perso o rimasto su un morto';
  }
  return null;
}

/** Chi compie l'azione della notte deve essere vivo (o un fantasma, per lo spavento). */
function actorProblem(g: GameState, action: GameAction, truth: Role[]): string | null {
  const alive = (role: Role) => g.players.some((p, i) => p.alive && truth[i] === role);
  switch (action.type) {
    case 'WOLVES': return g.players.some((p, i) => p.alive && (isWolf(g, p) || truth[i] === 'lupo')) ? null : 'agiscono lupi morti';
    case 'PROTECT': return alive('tenente') ? null : 'agisce un tenente morto';
    case 'SEE': return alive(g.nightStep === 'mitomane' ? 'mitomane' : 'veggente') ? null : 'agisce un veggente morto';
    case 'REVIVE': return alive('guaritrice') ? null : 'agisce una guaritrice morta';
    case 'COPY': return alive('mitomane') ? null : 'agisce un mitomane morto';
    case 'OWL': return alive('gufo') ? null : 'agisce un gufo morto';
    case 'PUPPET': return alive('burattinaio') ? null : 'agisce un burattinaio morto';
    case 'GOSSIP': return alive('pettegola') && !g.gossipNames?.includes(action.target) ? null : 'la pettegola non può';
    case 'CUPID': return alive('cupido') && !g.lovers && !(action.target && g.cupidNames?.includes(action.target)) ? null : 'Cupido non può';
    case 'RIG': return alive('truccavoti') && !g.rigged && !g.rigNames?.includes(action.target) ? null : 'il truccavoti non può';
    case 'SCARE': return g.ghosts?.length && playerById(g, action.target)?.alive ? null : 'spavento senza fantasmi';
    default: return null;
  }
}

const MAX_MOVES = 20_000;

/** Gioca una partita fino in fondo e si ferma al primo problema. */
export function playChecked(table: Table): { start: GameState; game: GameState; actions: GameAction[]; failure: Failure | null } {
  const rand = random(table.seed);
  const { game: start, truth } = deal(table);
  const actions: GameAction[] = [];
  let g = start;
  const fail = (problem: string, action: GameAction | null, after = g) => ({
    start, game: g, actions, failure: { table, problem, night: g.night, phase: g.phase, step: g.phase === 'giorno' ? g.day!.step : g.nightStep, action, before: g, after, actions },
  });
  const first = stateProblem(g);
  if (first) return fail(first, null);
  while (g.phase !== 'fine') {
    if (actions.length > MAX_MOVES || g.night > 300) return fail('la partita non finisce', null);
    // Una mossa a caso: se non è valida non deve cambiare niente.
    const odd = anyMove(g, rand, truth);
    if ((validateAction(g, odd) === null) === (gameReducer(g, odd) === g)) return fail('controllo e motore non sono d’accordo', odd, gameReducer(g, odd));
    const out: GameAction | null = table.expel && rand() < table.expel ? { type: 'EXPEL', target: pick(g.players, rand).id } : null;
    const action = out && !validateAction(g, out) ? out : goodMove(g, rand, truth);
    if (!action) return fail('nessuna mossa possibile', null);
    const frozen = JSON.stringify(g);
    const next = gameReducer(g, action);
    if (JSON.stringify(g) !== frozen) return fail('il motore ha modificato lo stato di prima', action, next);
    const problem = actorProblem(g, action, truth) ?? moveProblem(g, action, next) ?? stateProblem(next);
    if (problem) return fail(problem, action, next);
    actions.push(action);
    g = next;
  }
  for (let i = 0; i < 20; i++) {
    const a = anyMove(g, rand, truth);
    if (gameReducer(g, a) !== g) return fail('la partita finita continua', a, gameReducer(g, a));
  }
  return { start, game: g, actions, failure: null };
}

/** Le stesse mosse danno la stessa partita, anche salvando e riaprendo a ogni passo, e annullare riporta indietro. */
export function replayProblem(table: Table, actions: GameAction[], end: GameState): string | null {
  let saved = deal(table).game;
  let h = initHistory(deal(table).game);
  const seen: GameState[] = [];
  for (const a of actions) {
    saved = JSON.parse(JSON.stringify(gameReducer(saved, a)));
    seen.push(h.present);
    h = historyReducer(h, a);
  }
  if (JSON.stringify(saved) !== JSON.stringify(end)) return 'salvando e riaprendo la partita cambia';
  if (JSON.stringify(h.present) !== JSON.stringify(end)) return 'le stesse mosse danno un’altra partita';
  for (let i = 0; h.past.length; i++) {
    h = historyReducer(h, { type: 'UNDO' });
    if (h.present !== seen[seen.length - 1 - i]) return `annullare ${i + 1} mosse non riporta indietro`;
  }
  return null;
}

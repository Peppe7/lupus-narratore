import { inUniverse, universeOf, type UniverseId } from './universes';
import { shuffle } from './rng';
import { ROLE_ORDER } from './roles';
import type { ExtraCard, ExtraRole, GameState, NightDraft, Player, Role, SetupPlayer } from './types';

/** Ruoli sempre in partita, uno ciascuno, oltre ai lupi. */
const FIXED_ROLES: readonly Role[] = ['veggente', 'tenente'];
/** Non c'è un minimo di gioco: con meno persone non ci starebbero un lupo e i ruoli fissi. */
export const MIN_PLAYERS = FIXED_ROLES.length + 1;
/** Chi narra è escluso dal conto. */
export const MAX_PLAYERS = 30;
/** Grandezza minima del tavolo nelle partite di prova. */
export const TEST_PLAYERS = 10;

export type Composition = Record<Role, number>;

/** I ruoli facoltativi che si distribuiscono: ognuno è una carta del mazzo. */
export const EXTRA_ROLES: ExtraCard[] = [
  'lupetto',
  'medium',
  'gufo',
  'burattinaio',
  'pettegola',
  'guaritrice',
  'cupido',
  'criceto',
  'scemo',
  'indemoniato',
  'truccavoti',
  'mitomane',
];
/** Fantasmi insieme, al massimo: i primi che escono dal gioco. */
export const MAX_GHOSTS = 3;

/** Opzioni facoltative valide, nell'ordine standard e senza doppioni. Il fantasma è una scelta come le altre, ma non una carta. */
export function normalizeExtras(extras?: readonly string[] | null): ExtraRole[] {
  return [...EXTRA_ROLES, 'fantasma' as const].filter((r) => extras?.includes(r));
}

/** Le carte da mettere nel mazzo: fantasma non lo è nessuno all'inizio, lo diventa chi esce. */
export const extraCards = (extras: readonly ExtraRole[]): ExtraCard[] => extras.filter((r) => r !== 'fantasma');

/** Mette o toglie un'opzione. */
export function toggleExtra(extras: readonly ExtraRole[], role: ExtraRole): ExtraRole[] {
  return normalizeExtras(extras.includes(role) ? extras.filter((x) => x !== role) : [...extras, role]);
}

/** Quanti posti servono, con un lupo solo, perché ci stiano tutti i ruoli scelti. */
export function testTable(extras: readonly ExtraRole[]): number {
  return Math.max(TEST_PLAYERS, 1 + FIXED_ROLES.length + extraCards(extras).length);
}
/** Il tavolo di prova in cui ci sta un ruolo di ogni tipo. */
export const FULL_TEST_PLAYERS = testTable(EXTRA_ROLES);

/** Composizione suggerita, senza ruoli facoltativi. */
export function suggestedComposition(n: number): Composition {
  return compositionFor(n, null, []);
}

/** Un lupo fino a 7 giocatori, poi uno in più ogni sei: 2 da 8, 3 da 14, 4 da 20. */
function suggestedWolves(n: number): number {
  return Math.max(1, 1 + Math.floor((n - 2) / 6));
}

/**
 * Lupi massimi: devono essere meno di tutti gli altri (o vincerebbero subito) anche dopo la prima notte,
 * in cui esce una persona (due, se le ha legate Cupido) oppure il lupetto passa con loro,
 * e può passarci anche il mitomane.
 * Uno è sempre ammesso: con pochissimi giocatori la partita può finire alla prima alba.
 */
export function maxWolves(n: number, extras: readonly ExtraRole[] = []): number {
  const swing = (extras.includes('lupetto') || extras.includes('cupido') ? 2 : 1) + (extras.includes('mitomane') ? 2 : 0);
  return Math.max(1, Math.min(Math.floor((n - 1 - swing) / 2), n - FIXED_ROLES.length - extraCards(extras).length));
}

/** Quanti ruoli facoltativi ci stanno: servono i lupi e i ruoli fissi, anche senza semplici cittadini. */
export function maxExtras(n: number, wolves = 1): number {
  return Math.max(0, Math.min(EXTRA_ROLES.length, n - wolves - FIXED_ROLES.length));
}

export function extrasError(n: number, extras: readonly ExtraRole[]): string | null {
  const max = maxExtras(n);
  return n >= MIN_PLAYERS && extraCards(extras).length > max ? `Con ${n} giocatori i ruoli facoltativi possono essere al massimo ${max}.` : null;
}

/**
 * Composizione della partita: i lupi li sceglie il narratore (predefinito: quelli suggeriti);
 * veggente e tenente sono sempre uno ciascuno; ogni ruolo facoltativo uno se scelto;
 * finiti i ruoli, tutti gli altri sono cittadini.
 */
export function compositionFor(n: number, wolves?: number | null, extras: readonly ExtraRole[] = []): Composition {
  const lupo = wolves ?? Math.min(suggestedWolves(n), maxWolves(n, extras));
  const cards = extraCards(normalizeExtras(extras));
  const some = Object.fromEntries(EXTRA_ROLES.map((r) => [r, Number(cards.includes(r))])) as Record<ExtraCard, number>;
  return { lupo, veggente: 1, tenente: 1, ...some, fantasma: 0, cittadino: n - lupo - FIXED_ROLES.length - cards.length };
}

export function countRoles(roles: (Role | null)[]): Composition {
  const c = Object.fromEntries(ROLE_ORDER.map((r) => [r, 0])) as Composition;
  for (const r of roles) if (r) c[r]++;
  return c;
}

/** Restituisce l'elenco dei problemi; vuoto se la partita può iniziare. */
export function validateSetup(
  players: SetupPlayer[],
  opts: { rolesLater?: boolean; wolves?: number | null; extras?: readonly ExtraRole[]; universe?: UniverseId } = {},
): string[] {
  const errors: string[] = [];
  const n = players.length;
  if (n < MIN_PLAYERS) errors.push(`Servono almeno ${MIN_PLAYERS} giocatori (ora ${n}).`);
  if (n > MAX_PLAYERS) errors.push(`Si gioca al massimo in ${MAX_PLAYERS} (ora ${n}).`);
  const seen = new Set<string>();
  for (const p of players) {
    const key = p.name.trim().toLocaleLowerCase('it');
    if (!key) errors.push('C’è un giocatore senza nome.');
    else if (seen.has(key)) errors.push(`Nome ripetuto: ${p.name.trim()}.`);
    seen.add(key);
  }
  const wolves = opts.wolves ?? null;
  const extras = normalizeExtras(opts.extras);
  const tooMany = extrasError(n, extras);
  if (tooMany) errors.push(tooMany);
  const max = maxWolves(n, extras);
  if (wolves !== null && n >= MIN_PLAYERS && (!Number.isInteger(wolves) || wolves < 1 || wolves > max))
    errors.push(`Con ${n} giocatori${extras.length ? ' e questi ruoli' : ''} i lupi possono essere da 1 a ${max}.`);
  if (opts.rolesLater) return errors;
  const missing = players.filter((p) => !p.role).map((p) => p.name.trim());
  if (missing.length) errors.push(`Ruolo da assegnare: ${missing.join(', ')}.`);
  if (n >= MIN_PLAYERS) {
    const want = compositionFor(n, wolves, extras);
    const have = countRoles(players.map((p) => p.role));
    const labels: Record<Role, string> = {
      lupo: 'lupi',
      veggente: 'veggente',
      lupetto: 'lupetti',
      tenente: 'tenente',
      medium: 'medium',
      gufo: 'gufi',
      burattinaio: 'burattinai',
      pettegola: 'pettegole',
      fantasma: 'fantasmi',
      guaritrice: 'guaritrici',
      cupido: 'Cupido',
      criceto: 'criceti mannari',
      scemo: 'scemi del villaggio',
      indemoniato: 'indemoniati',
      truccavoti: 'truccavoti',
      mitomane: 'mitomani',
      cittadino: 'cittadini',
    };
    for (const r of Object.keys(want) as Role[]) {
      const label = inUniverse(opts.universe, labels[r]);
      if (have[r] !== want[r] && !missing.length) {
        errors.push(`Con ${n} giocatori servono ${want[r]} ${label}: ne hai assegnati ${have[r]}.`);
      } else if (have[r] > want[r]) {
        errors.push(`Troppi ${label}: ${have[r]} invece di ${want[r]}.`);
      }
    }
  }
  return errors;
}

export function makeDraft(players: Player[], seed: number): [NightDraft, number] {
  const alive = players.filter((p) => p.alive).map((p) => p.id);
  const [order, nextSeed] = shuffle(alive, seed);
  return [
    {
      aliveAtStart: alive,
      suspectOrder: order,
      suspectIndex: 0,
      suspicions: {},
      wolves: null,
      falseTrail: null,
      protect: null,
      seer: null,
      owl: null,
      revive: null,
      copy: null,
      mythoSeer: null,
      puppet: null,
      gossip: null,
      scare: null,
    },
    nextSeed,
  ];
}

export interface CreateGameOptions {
  players: SetupPlayer[];
  seed?: number;
  id?: string;
  now?: string;
  /** Carte distribuite coperte: i ruoli si scoprono durante la prima notte. */
  discover?: boolean;
  /** Numero di lupi scelto (predefinito: quello suggerito). */
  wolves?: number | null;
  /** Ruoli facoltativi in partita (e il fantasma, se chi esce può diventarlo). */
  extras?: readonly ExtraRole[];
  /** Universo: nomi, luoghi e frasi (predefinito: classico). */
  universe?: UniverseId;
  /** Monete del villaggio, con i sospetti di ogni notte (predefinito: sì). */
  coins?: boolean;
}

export function createGame(opts: CreateGameOptions): GameState {
  const discover = !!opts.discover;
  const extras = normalizeExtras(opts.extras);
  const errors = validateSetup(opts.players, { rolesLater: discover, wolves: opts.wolves, extras, universe: opts.universe });
  if (errors.length) throw new Error(errors.join(' '));
  const players: Player[] = opts.players.map((p, i) =>
    discover
      ? { id: `p${i + 1}`, name: p.name.trim(), role: 'cittadino', alive: true, hidden: true }
      : { id: `p${i + 1}`, name: p.name.trim(), role: p.role as Role, alive: true },
  );
  const seed = (opts.seed ?? 1) >>> 0;
  const [draft, nextSeed] = makeDraft(players, seed);
  return {
    version: 2,
    id: opts.id ?? `g-${seed.toString(36)}`,
    startedAt: opts.now ?? new Date(0).toISOString(),
    endedAt: null,
    settings: {
      ...(opts.wolves != null ? { wolves: opts.wolves } : {}),
      ...(extras.length ? { extras } : {}),
      ...(opts.universe && opts.universe !== 'classico' ? { universe: universeOf(opts.universe).id } : {}),
      ...(opts.coins === false ? { coins: false as const } : {}),
    },
    players,
    ...(extras.includes('fantasma') ? { ghosts: [] } : {}),
    ...(discover ? { discovering: true } : {}),
    rngSeed: nextSeed,
    night: 1,
    phase: 'notte',
    nightStep: 'intro',
    draft,
    coins: 0,
    coinsHeld: false,
    lupettoTransformedNight: null,
    lastProtected: null,
    used: { braccia: false, falsaTraccia: false },
    doubleVote: null,
    owlToday: null,
    shield: null,
    morning: null,
    day: null,
    log: [],
    winner: null,
    powers: {
      braccia: 0,
      falsaTraccia: 0,
      tracceRiuscite: 0,
      tracceSprecate: 0,
      visioni: 0,
      risurrezioni: 0,
      doppioVoto: 0,
      scudo: 0,
      rimanda: 0,
      protezioniRiuscite: 0,
    },
  };
}

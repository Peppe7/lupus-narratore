import { inUniverse, onCard, universeOf, type UniverseId } from './universes';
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
 * Lupi massimi: devono essere meno di tutti gli altri (o vincerebbero subito) anche dopo la prima notte più
 * sfortunata, che può avvicinare le due squadre così:
 * - i lupi uccidono una persona (1), oppure mordono il lupetto, che passa con loro (2);
 * - il veggente guarda il criceto mannaro, che muore (1);
 * - chi era legato da Cupido a uno dei morti muore con lui (1);
 * - il mitomane imita un lupo e passa con loro (2).
 * Uno è sempre ammesso: con pochissimi giocatori la partita può finire alla prima alba.
 */
export function maxWolves(n: number, extras: readonly ExtraRole[] = []): number {
  const has = (r: ExtraRole) => Number(extras.includes(r));
  const killed = 1 + has('criceto') + has('cupido');
  // Morso il lupetto, i lupi non uccidono nessuno: per un cuore spezzato serve la morte del criceto.
  const bitten = has('lupetto') * (2 + has('criceto') + has('criceto') * has('cupido'));
  return wolvesFor(n, extras, Math.max(killed, bitten) + 2 * has('mitomane'));
}

const wolvesFor = (n: number, extras: readonly ExtraRole[], swing: number): number =>
  Math.max(1, Math.min(Math.floor((n - 1 - swing) / 2), n - FIXED_ROLES.length - extraCards(extras).length));

/** Il massimo di prima, che non contava la morte del criceto: serve alle partite cominciate allora. */
function oldMaxWolves(n: number, extras: readonly ExtraRole[]): number {
  return wolvesFor(n, extras, (extras.includes('lupetto') || extras.includes('cupido') ? 2 : 1) + (extras.includes('mitomane') ? 2 : 0));
}

/** I lupi di una partita: le prime non ne salvavano il numero, se era quello suggerito. */
export const wolvesOf = ({ settings, players }: Pick<GameState, 'settings' | 'players'>): number =>
  settings.wolves ?? Math.min(suggestedWolves(players.length), oldMaxWolves(players.length, normalizeExtras(settings.extras)));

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
  opts: { rolesLater?: boolean; wolves?: number | null; extras?: readonly ExtraRole[]; universe?: UniverseId; again?: boolean } = {},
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
  const max = opts.again ? Math.max(maxWolves(n, extras), oldMaxWolves(n, extras)) : maxWolves(n, extras);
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
        errors.push(`Con ${n} giocatori ${want[r] === 1 ? `serve 1 ${onCard(opts.universe, r).name}` : `servono ${want[r]} ${label}`}: ne hai assegnati ${have[r]}.`);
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
      rig: null,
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
  /** I lupi possono lasciare una falsa traccia, una volta a partita (predefinito: sì). */
  falseTrail?: boolean;
  /** Si rifà una partita già giocata: va bene il numero di lupi con cui era cominciata. */
  again?: boolean;
}

export function createGame(opts: CreateGameOptions): GameState {
  const discover = !!opts.discover;
  const extras = normalizeExtras(opts.extras);
  const errors = validateSetup(opts.players, { rolesLater: discover, wolves: opts.wolves, extras, universe: opts.universe, again: opts.again });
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
      wolves: opts.wolves ?? compositionFor(players.length, null, extras).lupo,
      ...(extras.length ? { extras } : {}),
      ...(opts.universe && opts.universe !== 'classico' ? { universe: universeOf(opts.universe).id } : {}),
      ...(opts.coins === false ? { coins: false as const } : {}),
      ...(opts.falseTrail === false ? { falseTrail: false as const } : {}),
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

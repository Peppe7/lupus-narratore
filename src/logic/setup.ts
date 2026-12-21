import { universeOf, type UniverseId } from './universes';
import { shuffle } from './rng';
import type { ExtraRole, GameState, NightDraft, Player, Role, SetupPlayer, SilenceMode } from './types';

export const MIN_PLAYERS = 10;
export const MAX_PLAYERS = 15;

export type Composition = Record<Role, number>;

export const EXTRA_ROLES: ExtraRole[] = ['gufo', 'criceto'];

/** Ruoli facoltativi validi, senza doppioni e nell'ordine standard. */
export function normalizeExtras(extras?: readonly string[] | null): ExtraRole[] {
  return EXTRA_ROLES.filter((r) => extras?.includes(r));
}

/** Composizione suggerita: 2 lupi fino a 13 giocatori, 3 lupi con 14–15. */
export function suggestedComposition(n: number): Composition {
  return compositionFor(n, null, []);
}

function suggestedWolves(n: number): number {
  return n >= 14 ? 3 : 2;
}

/** Cittadini minimi: servono per i sospetti e le monete. */
export const MIN_CITIZENS = 2;

/**
 * Lupi massimi: devono essere meno di tutti gli altri (o vincerebbero subito)
 * e devono restare almeno 2 cittadini.
 */
export function maxWolves(n: number, extras: readonly ExtraRole[] = []): number {
  return Math.max(1, Math.min(Math.floor((n - 1) / 2), n - 3 - extras.length - MIN_CITIZENS));
}

/**
 * Composizione della partita: i lupi li sceglie il narratore (predefinito: quelli suggeriti);
 * veggente, lupetto e tenente sono sempre uno ciascuno; gufo e criceto mannaro uno se scelti;
 * tutti gli altri sono cittadini.
 */
export function compositionFor(n: number, wolves?: number | null, extras: readonly ExtraRole[] = []): Composition {
  const lupo = wolves ?? Math.min(suggestedWolves(n), maxWolves(n, extras));
  const gufo = extras.includes('gufo') ? 1 : 0;
  const criceto = extras.includes('criceto') ? 1 : 0;
  return { lupo, veggente: 1, lupetto: 1, tenente: 1, gufo, criceto, cittadino: n - lupo - 3 - gufo - criceto };
}

export function countRoles(roles: (Role | null)[]): Composition {
  const c: Composition = { lupo: 0, veggente: 0, lupetto: 0, tenente: 0, gufo: 0, criceto: 0, cittadino: 0 };
  for (const r of roles) if (r) c[r]++;
  return c;
}

/** Restituisce l'elenco dei problemi; vuoto se la partita può iniziare. */
export function validateSetup(
  players: SetupPlayer[],
  opts: { rolesLater?: boolean; wolves?: number | null; extras?: readonly ExtraRole[] } = {},
): string[] {
  const errors: string[] = [];
  const n = players.length;
  if (n < MIN_PLAYERS) errors.push(`Servono almeno ${MIN_PLAYERS} giocatori (ora ${n}).`);
  if (n > MAX_PLAYERS) errors.push(`Massimo ${MAX_PLAYERS} giocatori (ora ${n}).`);
  const seen = new Set<string>();
  for (const p of players) {
    const key = p.name.trim().toLocaleLowerCase('it');
    if (!key) errors.push('C’è un giocatore senza nome.');
    else if (seen.has(key)) errors.push(`Nome ripetuto: ${p.name.trim()}.`);
    seen.add(key);
  }
  const wolves = opts.wolves ?? null;
  const extras = normalizeExtras(opts.extras);
  const max = maxWolves(n, extras);
  if (wolves !== null && n >= MIN_PLAYERS && n <= MAX_PLAYERS && (!Number.isInteger(wolves) || wolves < 1 || wolves > max))
    errors.push(`Con ${n} giocatori${extras.length ? ' e questi ruoli' : ''} i lupi possono essere da 1 a ${max}.`);
  if (opts.rolesLater) return errors;
  const missing = players.filter((p) => !p.role).map((p) => p.name.trim());
  if (missing.length) errors.push(`Ruolo da assegnare: ${missing.join(', ')}.`);
  if (n >= MIN_PLAYERS && n <= MAX_PLAYERS) {
    const want = compositionFor(n, wolves, extras);
    const have = countRoles(players.map((p) => p.role));
    const labels: Record<Role, string> = {
      lupo: 'lupi',
      veggente: 'veggente',
      lupetto: 'lupetto',
      tenente: 'tenente',
      gufo: 'gufi',
      criceto: 'criceti mannari',
      cittadino: 'cittadini',
    };
    for (const r of Object.keys(want) as Role[]) {
      if (have[r] !== want[r] && !missing.length) {
        errors.push(`Con ${n} giocatori servono ${want[r]} ${labels[r]}: ne hai assegnati ${have[r]}.`);
      } else if (have[r] > want[r]) {
        errors.push(`Troppi ${labels[r]}: ${have[r]} invece di ${want[r]}.`);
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
      silence: null,
      falseTrail: null,
      protect: null,
      seer: null,
      owl: null,
    },
    nextSeed,
  ];
}

export interface CreateGameOptions {
  players: SetupPlayer[];
  silenceMode?: SilenceMode;
  seed?: number;
  id?: string;
  now?: string;
  /** Carte distribuite coperte: i ruoli si scoprono durante la prima notte. */
  discover?: boolean;
  /** Numero di lupi scelto (predefinito: quello suggerito). */
  wolves?: number | null;
  /** Ruoli facoltativi in partita. */
  extras?: readonly ExtraRole[];
  /** Universo: nomi, luoghi e frasi (predefinito: classico). */
  universe?: UniverseId;
}

export function createGame(opts: CreateGameOptions): GameState {
  const discover = !!opts.discover;
  const extras = normalizeExtras(opts.extras);
  const errors = validateSetup(opts.players, { rolesLater: discover, wolves: opts.wolves, extras });
  if (errors.length) throw new Error(errors.join(' '));
  const players: Player[] = opts.players.map((p, i) =>
    discover
      ? { id: `p${i + 1}`, name: p.name.trim(), role: 'cittadino', alive: true, hidden: true }
      : { id: `p${i + 1}`, name: p.name.trim(), role: p.role as Role, alive: true },
  );
  const seed = (opts.seed ?? 1) >>> 0;
  const [draft, nextSeed] = makeDraft(players, seed);
  return {
    version: 1,
    id: opts.id ?? `g-${seed.toString(36)}`,
    startedAt: opts.now ?? new Date(0).toISOString(),
    endedAt: null,
    settings: {
      silenceMode: opts.silenceMode ?? 'dispari',
      ...(opts.wolves != null ? { wolves: opts.wolves } : {}),
      ...(extras.length ? { extras } : {}),
      ...(opts.universe && opts.universe !== 'classico' ? { universe: universeOf(opts.universe).id } : {}),
    },
    players,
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
    silencedEver: [],
    silenceCount: 0,
    used: { braccia: false, falsaTraccia: false, doppiaVisione: false },
    silencedToday: null,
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
      doppiaVisione: 0,
      silenzi: 0,
      doppioVoto: 0,
      scudo: 0,
      rimanda: 0,
      protezioniRiuscite: 0,
    },
  };
}

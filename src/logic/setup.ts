import { shuffle } from './rng';
import type { GameState, NightDraft, Player, Role, SetupPlayer, SilenceMode } from './types';

export const MIN_PLAYERS = 10;
export const MAX_PLAYERS = 15;

export type Composition = Record<Role, number>;

/** Composizione suggerita: 2 lupi fino a 13 giocatori, 3 lupi con 14–15. */
export function suggestedComposition(n: number): Composition {
  const lupo = n >= 14 ? 3 : 2;
  return { lupo, veggente: 1, lupetto: 1, tenente: 1, cittadino: n - lupo - 3 };
}

/** Più lupi di così e i lupi vincerebbero subito (devono essere meno di tutti gli altri). */
export function maxWolves(n: number): number {
  return Math.max(1, Math.floor((n - 1) / 2));
}

/**
 * Composizione della partita: i lupi li sceglie il narratore (predefinito: quelli suggeriti);
 * veggente, lupetto e tenente sono sempre uno ciascuno; tutti gli altri sono cittadini.
 */
export function compositionFor(n: number, wolves?: number | null): Composition {
  const lupo = wolves ?? suggestedComposition(n).lupo;
  return { lupo, veggente: 1, lupetto: 1, tenente: 1, cittadino: n - lupo - 3 };
}

export function countRoles(roles: (Role | null)[]): Composition {
  const c: Composition = { lupo: 0, veggente: 0, lupetto: 0, tenente: 0, cittadino: 0 };
  for (const r of roles) if (r) c[r]++;
  return c;
}

/** Restituisce l'elenco dei problemi; vuoto se la partita può iniziare. */
export function validateSetup(
  players: SetupPlayer[],
  opts: { rolesLater?: boolean; wolves?: number | null } = {},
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
  if (wolves !== null && n >= MIN_PLAYERS && n <= MAX_PLAYERS && (!Number.isInteger(wolves) || wolves < 1 || wolves > maxWolves(n)))
    errors.push(`Con ${n} giocatori i lupi possono essere da 1 a ${maxWolves(n)}.`);
  if (opts.rolesLater) return errors;
  const missing = players.filter((p) => !p.role).map((p) => p.name.trim());
  if (missing.length) errors.push(`Ruolo da assegnare: ${missing.join(', ')}.`);
  if (n >= MIN_PLAYERS && n <= MAX_PLAYERS) {
    const want = compositionFor(n, wolves);
    const have = countRoles(players.map((p) => p.role));
    const labels: Record<Role, string> = {
      lupo: 'lupi',
      veggente: 'veggente',
      lupetto: 'lupetto',
      tenente: 'tenente',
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
}

export function createGame(opts: CreateGameOptions): GameState {
  const discover = !!opts.discover;
  const errors = validateSetup(opts.players, { rolesLater: discover, wolves: opts.wolves });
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

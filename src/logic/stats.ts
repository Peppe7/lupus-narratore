import { universeOf } from './universes';
import { teamOf } from './rules';
import type { GameRecord, GameState, PowerCounts, SilenceMode, Team } from './types';

export function toRecord(state: GameState, endedAt: string): GameRecord {
  if (!state.winner) throw new Error('La partita non è conclusa.');
  return {
    id: state.id,
    date: state.startedAt,
    endedAt,
    players: state.players.map((p) => ({
      name: p.name,
      role: p.role,
      team: teamOf(state, p),
      alive: p.alive,
    })),
    winner: state.winner,
    nights: state.night,
    log: state.log,
    powers: state.powers,
    silenceMode: state.settings.silenceMode,
    ...(state.settings.universe ? { universe: state.settings.universe } : {}),
  };
}

export interface PlayerStats {
  name: string;
  played: number;
  won: number;
  wonAsWolf: number;
  wonAsVillage: number;
}

export type PowerKey = keyof PowerCounts;

export interface Stats {
  games: number;
  wolfWins: number;
  villageWins: number;
  wolfPct: number;
  villagePct: number;
  avgNights: number;
  players: PlayerStats[];
  /** Per ogni potere: partite in cui è stato usato e utilizzi totali. */
  powers: Record<PowerKey, { games: number; total: number; pct: number }>;
  balance: BalanceAdvice | null;
}

export interface BalanceAdvice {
  dominant: Team;
  pct: number;
  suggestion: SilenceMode;
  text: string;
}

export const BALANCE_MIN_GAMES = 10;
export const BALANCE_THRESHOLD = 0.7;

const POWER_KEYS: PowerKey[] = [
  'braccia',
  'falsaTraccia',
  'visioni',
  'risurrezioni',
  'silenzi',
  'doppioVoto',
  'scudo',
  'rimanda',
  'protezioniRiuscite',
];

export const POWER_LABELS: Record<PowerKey, string> = {
  braccia: 'Braccia incrociate',
  falsaTraccia: 'Falsa traccia',
  visioni: 'Visioni del veggente',
  risurrezioni: 'Risurrezioni',
  silenzi: 'Silenzio',
  doppioVoto: 'Doppio voto',
  scudo: 'Scudo',
  rimanda: 'Monete rimandate',
  protezioniRiuscite: 'Protezioni riuscite',
};

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);

export function balanceAdvice(games: number, wolfWins: number, villageWins: number): BalanceAdvice | null {
  if (games < BALANCE_MIN_GAMES) return null;
  if (wolfWins / games > BALANCE_THRESHOLD)
    return {
      dominant: 'lupi',
      pct: pct(wolfWins, games),
      suggestion: 'max2',
      text: 'I lupi vincono troppo spesso: prova a concedere il silenzio solo 2 volte a partita.',
    };
  if (villageWins / games > BALANCE_THRESHOLD)
    return {
      dominant: 'villaggio',
      pct: pct(villageWins, games),
      suggestion: 'ogni',
      text: 'Il villaggio vince troppo spesso: prova a concedere il silenzio ogni notte.',
    };
  return null;
}

export function computeStats(records: GameRecord[]): Stats {
  const games = records.length;
  const wolfWins = records.filter((r) => r.winner === 'lupi').length;
  const villageWins = records.filter((r) => r.winner === 'villaggio').length;
  const byName = new Map<string, PlayerStats>();
  const powers = Object.fromEntries(POWER_KEYS.map((k) => [k, { games: 0, total: 0, pct: 0 }])) as Stats['powers'];
  let nights = 0;
  for (const r of records) {
    nights += r.nights;
    for (const p of r.players) {
      const key = p.name.trim().toLocaleLowerCase('it');
      const s = byName.get(key) ?? { name: p.name.trim(), played: 0, won: 0, wonAsWolf: 0, wonAsVillage: 0 };
      s.played++;
      if (p.team === r.winner) {
        s.won++;
        if (p.team === 'lupi') s.wonAsWolf++;
        else if (p.team === 'villaggio') s.wonAsVillage++;
      }
      byName.set(key, s);
    }
    for (const k of POWER_KEYS) {
      const v = r.powers?.[k] ?? 0;
      if (v > 0) powers[k].games++;
      powers[k].total += v;
    }
  }
  for (const k of POWER_KEYS) powers[k].pct = pct(powers[k].games, games);
  return {
    games,
    wolfWins,
    villageWins,
    wolfPct: pct(wolfWins, games),
    villagePct: pct(villageWins, games),
    avgNights: games ? Math.round((nights / games) * 10) / 10 : 0,
    players: [...byName.values()].sort((a, b) => b.won - a.won || b.played - a.played || a.name.localeCompare(b.name, 'it')),
    powers,
    balance: balanceAdvice(games, wolfWins, villageWins),
  };
}

/** Valida in modo difensivo un file di backup importato. */
export function parseBackup(json: unknown): GameRecord[] {
  const list = Array.isArray(json) ? json : (json as { games?: unknown })?.games;
  if (!Array.isArray(list)) throw new Error('File non valido: manca l’elenco delle partite.');
  return list.map((g, i) => {
    const r = g as Partial<GameRecord>;
    if (
      typeof r?.id !== 'string' ||
      !isTeam(r.winner) ||
      !Array.isArray(r.players) ||
      typeof r.nights !== 'number'
    )
      throw new Error(`Partita ${i + 1} non valida.`);
    for (const p of r.players) {
      if (typeof p?.name !== 'string' || !isTeam(p.team) || typeof p.role !== 'string')
        throw new Error(`Partita ${i + 1}: giocatore non valido.`);
    }
    return {
      id: r.id,
      date: typeof r.date === 'string' ? r.date : '',
      endedAt: typeof r.endedAt === 'string' ? r.endedAt : '',
      players: r.players,
      winner: r.winner,
      nights: r.nights,
      log: Array.isArray(r.log) ? r.log : [],
      powers: { ...emptyPowers(), ...(r.powers ?? {}) },
      silenceMode: r.silenceMode ?? 'dispari',
      ...(r.universe && r.universe !== 'classico' ? { universe: universeOf(r.universe).id } : {}),
    } as GameRecord;
  });
}

function isTeam(x: unknown): x is Team {
  return x === 'lupi' || x === 'villaggio' || x === 'criceto';
}

export function emptyPowers(): PowerCounts {
  return {
    braccia: 0,
    falsaTraccia: 0,
    visioni: 0,
    risurrezioni: 0,
    silenzi: 0,
    doppioVoto: 0,
    scudo: 0,
    rimanda: 0,
    protezioniRiuscite: 0,
  };
}

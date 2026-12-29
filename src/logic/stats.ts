import { universeOf } from './universes';
import { renameRoles } from './renamed';
import { hamsterWinner, playerById, teamOf } from './rules';
import type { GameRecord, GameState, LogEntry, PowerCounts, Team, Winner } from './types';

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
    ...(state.fool ? { fool: playerById(state, state.fool)!.name } : {}),
    nights: state.night,
    log: state.log,
    powers: state.powers,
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
  /** Vittorie da solo, con la vecchia regola. */
  hamsterWins: number;
  /** Vittorie del criceto insieme ai lupi. */
  hamsterShared: number;
  /** Vittorie dello scemo, incluse quelle personali dello storico. */
  foolWins: number;
  wolfPct: number;
  villagePct: number;
  hamsterPct: number;
  foolSoloPct: number;
  avgNights: number;
  players: PlayerStats[];
  /** Per ogni potere: partite in cui è stato usato e utilizzi totali. */
  powers: Record<PowerKey, { games: number; total: number; pct: number }>;
  balance: BalanceAdvice | null;
}

export interface BalanceAdvice {
  dominant: Winner;
  pct: number;
  text: string;
}

export const BALANCE_MIN_GAMES = 10;
export const BALANCE_THRESHOLD = 0.7;

const POWER_KEYS: PowerKey[] = [
  'braccia',
  'falsaTraccia',
  'tracceRiuscite',
  'tracceSprecate',
  'visioni',
  'risurrezioni',
  'doppioVoto',
  'scudo',
  'rimanda',
  'protezioniRiuscite',
];

export const POWER_LABELS: Record<PowerKey, string> = {
  braccia: 'Braccia incrociate',
  falsaTraccia: 'False tracce usate',
  tracceRiuscite: 'False tracce riuscite',
  tracceSprecate: 'False tracce sprecate',
  visioni: 'Visioni del veggente',
  risurrezioni: 'Risurrezioni',
  doppioVoto: 'Doppio voto',
  scudo: 'Scudo',
  rimanda: 'Monete rimandate',
  protezioniRiuscite: 'Protezioni riuscite',
};

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);

export function balanceAdvice(games: number, wolfWins: number, villageWins: number, hamsterWins = 0): BalanceAdvice | null {
  if (games < BALANCE_MIN_GAMES) return null;
  if (wolfWins / games > BALANCE_THRESHOLD)
    return {
      dominant: 'lupi',
      pct: pct(wolfWins, games),
      text: 'I lupi vincono troppo spesso: prova con un lupo in meno, oppure togli l’indemoniato.',
    };
  if (villageWins / games > BALANCE_THRESHOLD)
    return {
      dominant: 'villaggio',
      pct: pct(villageWins, games),
      text: 'Il villaggio vince troppo spesso: prova con un lupo in più, oppure aggiungi l’indemoniato.',
    };
  if (hamsterWins / games > BALANCE_THRESHOLD)
    return {
      dominant: 'criceto',
      pct: pct(hamsterWins, games),
      text: 'Il criceto vince spesso. Per confrontare i risultati provate anche una partita senza di lui.',
    };
  return null;
}

export function computeStats(records: GameRecord[]): Stats {
  const games = records.length;
  const wolfWins = records.filter((r) => r.winner === 'lupi').length;
  const villageWins = records.filter((r) => r.winner === 'villaggio').length;
  const hamsterWins = records.filter((r) => r.winner === 'criceto').length;
  const hamsterShared = records.filter(hamsterWinner).length;
  const foolWins = records.filter((r) => r.winner === 'scemo' || r.fool).length;
  const byName = new Map<string, PlayerStats>();
  const powers = Object.fromEntries(POWER_KEYS.map((k) => [k, { games: 0, total: 0, pct: 0 }])) as Stats['powers'];
  let nights = 0;
  for (const r of records) {
    nights += r.nights;
    for (const p of r.players) {
      const key = p.name.trim().toLocaleLowerCase('it');
      const s = byName.get(key) ?? { name: p.name.trim(), played: 0, won: 0, wonAsWolf: 0, wonAsVillage: 0 };
      s.played++;
      if (p.team === r.winner || p === hamsterWinner(r) || (p.role === 'scemo' && p.name === r.fool)) {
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
    hamsterWins,
    hamsterShared,
    foolWins,
    wolfPct: pct(wolfWins, games),
    villagePct: pct(villageWins, games),
    hamsterPct: pct(hamsterWins, games),
    foolSoloPct: pct(records.filter((r) => r.winner === 'scemo').length, games),
    avgNights: games ? Math.round((nights / games) * 10) / 10 : 0,
    players: [...byName.values()].sort((a, b) => b.won - a.won || b.played - a.played || a.name.localeCompare(b.name, 'it')),
    powers,
    balance: balanceAdvice(games, wolfWins, villageWins, hamsterWins),
  };
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isText = (v: unknown): v is string => typeof v === 'string';

/** Gli eventi si leggono per campi: basta che quelli presenti abbiano la forma giusta. */
function isEvent(ev: unknown): ev is NonNullable<LogEntry['ev']> {
  if (!isObject(ev) || !isText(ev.k)) return false;
  if (ev.k === 'monete') return ['doppioVoto', 'scudo', 'rimanda'].includes(ev.power as string) && (ev.who === undefined || isText(ev.who));
  if (ev.k === 'visione') return Array.isArray(ev.seen) && ev.seen.every((s) => isObject(s) && isText(s.who));
  return ['who', 'other', 'target', 'what'].every((k) => ev[k] === undefined || isText(ev[k]));
}

const isTally = (v: unknown): v is NonNullable<LogEntry['votes']> =>
  Array.isArray(v) && v.every((x) => isObject(x) && (x.target === null || isText(x.target)) && Array.isArray(x.by) && x.by.every(isText));

/** Una riga illeggibile del registro si salta; di una leggibile si tiene quello che è intero. */
function readLog(log: unknown): LogEntry[] {
  if (!Array.isArray(log)) return [];
  return (log as unknown[]).flatMap((e) => {
    if (!isObject(e) || !isText(e.text) || !isCount(e.n) || !['notte', 'mattina', 'giorno'].includes(e.phase as string)) return [];
    const { ev, votes, ...line } = e;
    return [{ ...line, ...(isEvent(ev) && { ev }), ...(isTally(votes) && { votes }) } as unknown as LogEntry];
  });
}

const isRecordPlayer = (p: unknown): p is GameRecord['players'][number] => isObject(p) && isText(p.name) && isTeam(p.team) && isText(p.role);

/** I campi che le schermate leggono, tutti della forma giusta: quello che manca o è rovinato vale come assente. */
function mend(r: Record<string, unknown>): Omit<GameRecord, 'id' | 'winner'> {
  const powers = Object.entries(isObject(r.powers) ? r.powers : {}).filter(([k, n]) => (POWER_KEYS as string[]).includes(k) && isCount(n));
  return {
    date: isText(r.date) ? r.date : '',
    endedAt: isText(r.endedAt) ? r.endedAt : '',
    players: Array.isArray(r.players) ? r.players.filter(isRecordPlayer) : [],
    ...(isText(r.fool) ? { fool: r.fool } : {}),
    nights: isCount(r.nights) ? r.nights : 0,
    log: readLog(r.log),
    powers: { ...emptyPowers(), ...Object.fromEntries(powers) },
    ...(r.universe && r.universe !== 'classico' ? { universe: universeOf(r.universe as GameRecord['universe']).id } : {}),
  };
}

/** Lo storico salvato sul telefono: una partita rovinata si vede (e si può eliminare) senza nascondere le altre. */
export const readRecords = (list: readonly unknown[]): GameRecord[] =>
  renameRoles(list)
    .filter(isObject)
    .map((r) => ({ ...r, fool: undefined, universe: undefined, ...mend(r) }) as unknown as GameRecord);

/** Valida in modo difensivo un file di backup importato. */
export function parseBackup(json: unknown): GameRecord[] {
  const list = renameRoles(Array.isArray(json) ? json : (json as { games?: unknown })?.games);
  if (!Array.isArray(list)) throw new Error('File non valido: manca l’elenco delle partite.');
  return list.map((r: unknown, i) => {
    if (!isObject(r) || !isText(r.id) || !isWinner(r.winner) || !Array.isArray(r.players) || !isCount(r.nights)) throw new Error(`Partita ${i + 1} non valida.`);
    if (!r.players.every(isRecordPlayer)) throw new Error(`Partita ${i + 1}: giocatore non valido.`);
    return { id: r.id, winner: r.winner, ...mend(r) };
  });
}

function isWinner(x: unknown): x is Winner {
  return x === 'lupi' || x === 'villaggio' || x === 'criceto' || x === 'scemo';
}

const isTeam = (x: unknown): x is Team => isWinner(x);

export function emptyPowers(): PowerCounts {
  return {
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
  };
}

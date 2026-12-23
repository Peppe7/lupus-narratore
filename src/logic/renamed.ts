import { normalizeExtras } from './setup';
import type { GameState } from './types';

/** Nomi di ruolo cambiati nel tempo: chi ha partite o backup di prima li ritrova con quello nuovo. */
const now = (s: string) => s.replace(/puttana/g, 'guaritrice').replace(/Puttana/g, 'Guaritrice');

/** Aggiorna ruoli, chiavi e registro di dati salvati da una versione precedente. */
export function renameRoles<T>(data: T): T {
  if (typeof data === 'string') return now(data) as T;
  if (Array.isArray(data)) return data.map(renameRoles) as T;
  if (data && typeof data === 'object')
    return Object.fromEntries(Object.entries(data).map(([k, v]) => [now(k), renameRoles(v)])) as T;
  return data;
}

/** Ruoli facoltativi di quando il lupetto era sempre in gioco. */
export const withLupetto = (extras?: readonly string[] | null) => normalizeExtras(['lupetto', ...(extras ?? [])]);

/** Una partita cominciata quando il lupetto non era facoltativo continua ad averlo. */
export function upgradeGame(g: GameState): GameState {
  return g.version === 1 ? { ...g, version: 2, settings: { ...g.settings, extras: withLupetto(g.settings?.extras) } } : g;
}

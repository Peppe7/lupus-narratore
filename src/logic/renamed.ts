import { normalizeExtras } from './setup';
import type { GameState } from './types';

/** Nomi di ruolo cambiati nel tempo: chi ha partite o backup di prima li ritrova con quello nuovo. */
const now = (s: string) => s.replace(/puttana/g, 'guaritrice').replace(/Puttana/g, 'Guaritrice');

/**
 * Aggiorna ruoli, chiavi e registro di dati salvati da una versione precedente.
 * Un oggetto condiviso resta condiviso: i passi annullabili di una stanza hanno quasi tutto in comune, e copiarli uno
 * per uno la porterebbe oltre il limite di quanto si può salvare.
 */
export function renameRoles<T>(data: T): T {
  const seen = new Map<object, unknown>();
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return now(v);
    if (!v || typeof v !== 'object') return v;
    if (!seen.has(v)) seen.set(v, Array.isArray(v) ? v.map(walk) : Object.fromEntries(Object.entries(v).map(([k, x]) => [now(k), walk(x)])));
    return seen.get(v);
  };
  return walk(data) as T;
}

/** Ruoli facoltativi di quando il lupetto era sempre in gioco. */
export const withLupetto = (extras?: readonly string[] | null) => normalizeExtras(['lupetto', ...(extras ?? [])]);

/** Una partita cominciata quando il lupetto non era facoltativo continua ad averlo. */
export function upgradeGame(g: GameState): GameState {
  return g.version === 1 ? { ...g, version: 2, settings: { ...g.settings, extras: withLupetto(g.settings?.extras) } } : g;
}

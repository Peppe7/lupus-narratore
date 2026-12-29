import { normalizeExtras } from './setup';
import type { GameState } from './types';

/** Nomi di ruolo cambiati nel tempo: chi ha partite o backup di prima li ritrova con quello nuovo. */
const NOW = new Map([
  ['puttana', 'guaritrice'],
  ['Puttana', 'Guaritrice'],
]);
const now = (id: string) => NOW.get(id) ?? id;
/** Le chiavi le scrive l'app, mai una persona: qui il nome del ruolo può anche stare in mezzo. */
const nowKey = (key: string) => key.replace(/[Pp]uttana/g, now);

/** Campi che contengono il codice di un ruolo o di un passo della notte. */
const ROLE_FIELDS = new Set(['role', 'nightStep', 'step', 'extras', 'becomes', 'mythoman', 'mark']);

type Fields = Record<string, unknown>;
const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** I nomi delle persone in una partita, in un tavolo o in una voce dello storico. */
function namesIn(v: Fields): string[] {
  const game = (v.game ?? v.present) as Fields | null | undefined;
  return [...listOf(v.players), ...listOf(v.members), ...listOf(game?.players)]
    .map((p) => (p as Fields | null)?.name)
    .filter((n): n is string => typeof n === 'string' && !!n);
}

/** Frase scritta dall'app (registro, promemoria): cambia il ruolo come parola intera, mai dentro o al posto di un nome. */
function phrase(names: string[]): (text: string) => string {
  const people = [...names].sort((a, b) => b.length - a.length).map((n) => `${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`);
  // «La puttana» è il ruolo e «Puttana: Bea.» la sua etichetta, anche se qualcuno si chiama così.
  const words = new RegExp(`(${people.join('|') || '(?!)'})|((?:[Ll]a|[Dd]ella|[Aa]lla|[Dd]alla) )puttana(?![\\p{L}\\p{N}])|[\\p{L}\\p{N}]+`, 'gu');
  return (text) =>
    text.includes('uttana')
      ? text.replace(/^Puttana(?=:)/, now).replace(words, (word, person?: string, article?: string) => person ?? (article ? article + now('puttana') : now(word)))
      : text;
}

/**
 * Aggiorna ruoli, chiavi e registro di dati salvati da una versione precedente. Nomi, codici, chat e tutto ciò che
 * scrivono le persone restano come sono.
 * Un oggetto condiviso resta condiviso: i passi annullabili di una stanza hanno quasi tutto in comune, e copiarli uno
 * per uno la porterebbe oltre il limite di quanto si può salvare. Quello che non cambia non viene nemmeno copiato.
 */
export function renameRoles<T>(data: T): T {
  const seen = new Map<object, unknown>();
  const walk = (v: unknown, field: string, inside: string, text: (s: string) => string): unknown => {
    if (typeof v === 'string') {
      if (ROLE_FIELDS.has(field)) return now(v);
      // Il momento della partita: «2|notte|puttana||0».
      if (field === 'key') return v.split('|').map(now).join('|');
      return (field === 'text' || field === 'label') && (inside === 'log' || inside === 'notes') ? text(v) : v;
    }
    if (!v || typeof v !== 'object') return v;
    if (seen.has(v)) return seen.get(v);
    let out: unknown;
    if (Array.isArray(v)) {
      const next = v.map((x) => walk(x, field, inside, text));
      out = next.some((x, i) => x !== v[i]) ? next : v;
    } else {
      const names = namesIn(v as Fields);
      const say = names.length ? phrase(names) : text;
      const next = Object.entries(v).map(([k, x]) => [nowKey(k), walk(x, k, k === 'log' || k === 'notes' || k === 'wolfChat' ? k : inside, say)] as const);
      out = Object.entries(v).some(([k, x], i) => next[i][0] !== k || next[i][1] !== x) ? Object.fromEntries(next) : v;
    }
    seen.set(v, out);
    return out;
  };
  return walk(data, '', '', phrase([])) as T;
}

/** Ruoli facoltativi di quando il lupetto era sempre in gioco. */
export const withLupetto = (extras?: readonly string[] | null) => normalizeExtras(['lupetto', ...(extras ?? [])]);

/** Una partita cominciata quando il lupetto non era facoltativo continua ad averlo. */
export function upgradeGame(g: GameState): GameState {
  return g.version === 1 ? { ...g, version: 2, settings: { ...g.settings, extras: withLupetto(g.settings?.extras) } } : g;
}

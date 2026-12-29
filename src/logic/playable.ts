import { ROLES } from './roles';
import { ROLE_STEP } from './rules';
import type { GameState } from './types';

type Fields = Record<string, unknown>;
const isFields = (v: unknown): v is Fields => !!v && typeof v === 'object' && !Array.isArray(v);
const STEPS = new Set<unknown>(['intro', 'sospetti', 'giro', ...Object.values(ROLE_STEP)]);
const DAY_STEPS = new Set<unknown>(['discussione', 'voto', 'esito']);

/**
 * La partita salvata si può riaprire? Controlla solo la forma da cui dipendono le schermate: un salvataggio troncato o
 * scritto da altri non deve impedire all'app di aprirsi.
 */
export function isPlayable(g: unknown): g is GameState {
  if (!isFields(g) || typeof g.id !== 'string' || typeof g.night !== 'number' || typeof g.coins !== 'number' || typeof g.rngSeed !== 'number') return false;
  const { players, draft, day, morning } = g;
  if (!Array.isArray(players) || !players.length || !isFields(g.settings) || !isFields(g.used) || !isFields(g.powers) || !isFields(draft)) return false;
  const ids = new Set<unknown>();
  for (const p of players) {
    if (!isFields(p) || typeof p.id !== 'string' || typeof p.name !== 'string' || typeof p.alive !== 'boolean' || !Object.hasOwn(ROLES, String(p.role))) return false;
    ids.add(p.id);
  }
  const known = (v: unknown) => Array.isArray(v) && v.every((id) => ids.has(id));
  if (ids.size !== players.length || !known(draft.aliveAtStart) || !known(draft.suspectOrder) || typeof draft.suspectIndex !== 'number' || !isFields(draft.suspicions)) return false;
  if (g.ghosts !== undefined && !known(g.ghosts)) return false;
  if (!Array.isArray(g.log) || !g.log.every((e) => isFields(e) && typeof e.text === 'string')) return false;
  if (!STEPS.has(g.nightStep)) return false;
  switch (g.phase) {
    case 'notte':
      return true;
    case 'mattina':
      return isFields(morning) && isFields(morning.suspicionTally);
    case 'giorno':
      return isFields(morning) && isFields(day) && DAY_STEPS.has(day.step) && (day.candidates === null || known(day.candidates));
    case 'fine':
      return typeof g.winner === 'string';
    default:
      return false;
  }
}

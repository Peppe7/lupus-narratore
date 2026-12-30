import { isPlayable, normalizeExtras, readRecords, renameRoles, ROLES, universeOf, upgradeGame, type ExtraRole, type GameHistory, type GameRecord, type GameState, type SetupPlayer, type UniverseId } from '../logic';
import { isRecord, local, withDefaults } from './safeStorage';
import { MUSIC_TRACKS, type MusicTrack } from './sounds';

const KEY_GAME = 'lupus.partita.v1';
const KEY_ROSTER = 'lupus.rubrica.v1';
const KEY_SETTINGS = 'lupus.impostazioni.v1';
const KEY_SETUP = 'lupus.preparazione.v1';
const KEY_ARCHIVED = 'lupus.archiviate.v1';
const KEY_VOTES = 'lupus.voti.v1';

/** Mosse annullabili che si salvano sul telefono: in memoria sono di più, ma lo spazio è limitato. */
const SAVED_UNDO = 60;

export interface Settings {
  /** Versi reali: gufo, ululato, gallo. */
  sounds: boolean;
  /** Voce che legge le frasi del narratore. */
  voice: boolean;
  /** Tutto spento con un tocco, senza perdere le scelte. */
  muted: boolean;
  /** Musica di sottofondo (di notte con i grilli). */
  music: boolean;
  musicTrack: MusicTrack;
  musicVolume: number;
  wakeLock: boolean;
  /** Varianti divertenti delle frasi da leggere. */
  flavor: boolean;
  /** Durata del timer della discussione, in minuti. */
  timerMinutes: number;
  /** Numero di lupi scelto nell'ultima preparazione (null = suggerito). */
  wolves: number | null;
  /** Ruoli facoltativi scelti nell'ultima preparazione. */
  extras: ExtraRole[];
  /** Universo scelto per la prossima partita. */
  universe: UniverseId;
  /** Monete del villaggio nella prossima partita. */
  coins: boolean;
  /** I lupi possono lasciare una falsa traccia, una volta a partita. */
  falseTrail: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  sounds: false,
  voice: false,
  muted: false,
  music: false,
  musicTrack: 'inquietante',
  musicVolume: 0.7,
  wakeLock: true,
  flavor: true,
  timerMinutes: 3,
  wolves: null,
  extras: [],
  universe: 'classico',
  coins: true,
  falseTrail: true,
};

function readJSON<T>(key: string): T | null {
  return renameRoles(local.json(key) as T | null);
}

/** Falso se il telefono non ha spazio (o non permette di salvare): il valore resta solo in questa pagina. */
const writeJSON = (key: string, value: unknown): boolean => (value === null ? local.remove(key) : local.set(key, JSON.stringify(value)));

/**
 * Un passo annullabile, come differenza da quello dopo: solo le voci cambiate. Il registro si allunga e basta,
 * quindi ne resta la lunghezza; intero in ogni passo, in 30 peserebbe milioni di caratteri a ogni tocco.
 */
interface Step {
  was: Record<string, unknown>;
  log?: number;
  /** Voci che prima non c'erano. */
  not?: string[];
}
type Fields = Record<string, unknown>;

function toStep(before: GameState, after: GameState): Step {
  const a = before as unknown as Fields;
  const b = after as unknown as Fields;
  const { log } = before;
  const grew = Array.isArray(log) && Array.isArray(after.log) && log.length <= after.log.length && log.every((e, i) => e === after.log[i]);
  const was = Object.fromEntries(Object.entries(a).filter(([k, v]) => v !== b[k] && !(k === 'log' && grew)));
  const not = Object.keys(b).filter((k) => a[k] === undefined && b[k] !== undefined);
  return { was, ...(grew && { log: log.length }), ...(not.length > 0 && { not }) };
}

function fromStep(s: Step, after: GameState): GameState {
  const g = { ...after, ...s.was } as unknown as Fields;
  if (s.log !== undefined) g.log = s.log === after.log.length ? after.log : after.log.slice(0, s.log);
  for (const k of s.not ?? []) delete g[k];
  return g as unknown as GameState;
}

export function loadGame(): GameHistory | null {
  // `past` intero: salvataggi di prima.
  const h = readJSON<{ present: GameState; past?: GameState[]; steps?: Step[] }>(KEY_GAME);
  if (!h || !h.present || ![1, 2].includes(h.present.version)) return null;
  if (Array.isArray(h.past)) return { past: h.past.map(upgradeGame), present: upgradeGame(h.present) };
  if (!Array.isArray(h.steps)) return null;
  const past: GameState[] = [];
  for (let i = h.steps.length - 1; i >= 0; i--) past.push(fromStep(h.steps[i], past.at(-1) ?? h.present));
  return { past: past.reverse(), present: h.present };
}
/** La partita com'era l'ultima volta che questa scheda l'ha letta o scritta. */
let known: string | null = null;
/** Un'altra scheda aperta sulla stessa app è andata avanti con la partita. */
export const gameChangedElsewhere = () => local.get(KEY_GAME) !== known;

/** La partita salvata, se è ancora intera: con un salvataggio rovinato l'app si apre comunque, senza partita. */
export function loadPlayable(): GameHistory | null {
  known = local.get(KEY_GAME);
  const h = loadGame();
  if (!h || !isPlayable(h.present)) return null;
  // Le mosse annullabili illeggibili si perdono, insieme a quelle di prima.
  return { present: h.present, past: h.past.slice(h.past.findLastIndex((g) => !isPlayable(g)) + 1) };
}

/** Se lo spazio non basta rinuncia prima alle mosse annullabili: la partita in corso conta di più. */
export function saveGame(h: GameHistory | null): boolean {
  const past = h?.past.slice(-SAVED_UNDO) ?? [];
  const steps = past.map((s, i) => toStep(s, past[i + 1] ?? h!.present));
  const ok = h ? [SAVED_UNDO, 10, 0].some((n) => writeJSON(KEY_GAME, { steps: n ? steps.slice(-n) : [], present: h.present })) : writeJSON(KEY_GAME, null);
  known = local.get(KEY_GAME);
  return ok;
}

/** I voti già segnati prima di confermare. `key` dice di quale votazione sono: per un'altra non valgono. */
export interface VotesDraft {
  key: string;
  votes: Record<string, string | null>;
  /** A chi tocca. */
  next: number;
}
export function loadVotes(key: string): VotesDraft | null {
  const d = readJSON<unknown>(KEY_VOTES);
  return isRecord(d) && d.key === key && isRecord(d.votes) && Number.isInteger(d.next) ? (d as unknown as VotesDraft) : null;
}
export const saveVotes = (d: VotesDraft | null) => writeJSON(KEY_VOTES, d);

export function loadRoster(): string[] {
  const r = local.json(KEY_ROSTER);
  return Array.isArray(r) ? r.filter((x): x is string => typeof x === 'string') : [];
}
export const saveRoster = (r: string[]) => writeJSON(KEY_ROSTER, r);

export function loadSettings(): Settings {
  const saved = readJSON<Partial<Settings>>(KEY_SETTINGS);
  const s = withDefaults(DEFAULT_SETTINGS, saved);
  const wolves = saved?.wolves;
  return {
    ...s,
    wolves: Number.isInteger(wolves) && wolves! > 0 ? wolves! : null,
    extras: normalizeExtras(s.extras),
    universe: universeOf(s.universe).id,
    musicTrack: Object.hasOwn(MUSIC_TRACKS, s.musicTrack) ? s.musicTrack : DEFAULT_SETTINGS.musicTrack,
    musicVolume: Math.min(1, Math.max(0, s.musicVolume)),
    timerMinutes: Math.min(20, Math.max(1, s.timerMinutes)),
  };
}
export const saveSettings = (s: Settings) => writeJSON(KEY_SETTINGS, s);

export function loadSetup(): SetupPlayer[] {
  const s = readJSON<unknown>(KEY_SETUP);
  if (!Array.isArray(s)) return [];
  return s.filter((p) => isRecord(p) && typeof p.name === 'string').map((p) => ({ name: p.name, role: Object.hasOwn(ROLES, p.role) ? p.role : null }));
}
export const saveSetup = (s: SetupPlayer[] | null) => writeJSON(KEY_SETUP, s);

/* ---------- IndexedDB: storico delle partite concluse ---------- */

const DB_NAME = 'lupus-narratore';
const STORE = 'partite';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => {
      db.close();
      resolve(req ? req.result : undefined);
    };
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export async function listRecords(): Promise<GameRecord[]> {
  const all = (await tx<unknown[]>('readonly', (s) => s.getAll())) ?? [];
  return readRecords(all).sort((a, b) => (b.endedAt || b.date).localeCompare(a.endedAt || a.date));
}

export const putRecord = (r: GameRecord) => tx('readwrite', (s) => s.put(r));
export const deleteRecord = (id: string) => tx('readwrite', (s) => s.delete(id));

const archived = () => {
  const ids = local.json(KEY_ARCHIVED);
  return Array.isArray(ids) ? ids : [];
};

/** Fine e annullamento si seguono in fretta: ognuno aspetta che quello di prima abbia scritto tutto. */
let archiving: Promise<unknown> = Promise.resolve();
function inTurn(job: () => Promise<void>): Promise<void> {
  const mine = archiving.then(job);
  archiving = mine.catch(() => undefined);
  return mine;
}

/** Mette nello storico una partita finita, una volta sola: riaprendo l'app non cambia ora e non torna se è stata eliminata. */
export const saveFinished = (r: GameRecord): Promise<void> =>
  inTurn(async () => {
    if (archived().includes(r.id)) return;
    await putRecord(r);
    writeJSON(KEY_ARCHIVED, [...archived().filter((id) => id !== r.id), r.id].slice(-30));
  });

/** La fine è stata annullata: la partita esce dallo storico e potrà rientrarci. */
export const reopenFinished = (id: string): Promise<void> =>
  inTurn(async () => {
    const ids = archived();
    if (ids.includes(id)) writeJSON(KEY_ARCHIVED, ids.filter((x) => x !== id));
    await deleteRecord(id);
  });

export const clearRecords = () => tx('readwrite', (s) => s.clear());

export async function putRecords(rs: GameRecord[]) {
  await tx('readwrite', (s) => {
    for (const r of rs) s.put(r);
  });
}

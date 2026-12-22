import type { ExtraRole, GameHistory, GameRecord, SetupPlayer, SilenceMode, UniverseId } from '../logic';
import type { MusicTrack } from './sounds';

const KEY_GAME = 'lupus.partita.v1';
const KEY_ROSTER = 'lupus.rubrica.v1';
const KEY_SETTINGS = 'lupus.impostazioni.v1';
const KEY_SETUP = 'lupus.preparazione.v1';

export interface Settings {
  silenceMode: SilenceMode;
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
}

export const DEFAULT_SETTINGS: Settings = {
  silenceMode: 'dispari',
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
};

function readJSON<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJSON(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // quota piena o modalità privata: la partita continua in memoria
  }
}

export function loadGame(): GameHistory | null {
  const h = readJSON<GameHistory>(KEY_GAME);
  if (!h || !h.present || h.present.version !== 1 || !Array.isArray(h.past)) return null;
  return h;
}
export const saveGame = (h: GameHistory | null) => writeJSON(KEY_GAME, h);

export function loadRoster(): string[] {
  const r = readJSON<string[]>(KEY_ROSTER);
  return Array.isArray(r) ? r.filter((x) => typeof x === 'string') : [];
}
export const saveRoster = (r: string[]) => writeJSON(KEY_ROSTER, r);

export function loadSettings(): Settings {
  return { ...DEFAULT_SETTINGS, ...(readJSON<Partial<Settings>>(KEY_SETTINGS) ?? {}) };
}
export const saveSettings = (s: Settings) => writeJSON(KEY_SETTINGS, s);

export function loadSetup(): SetupPlayer[] {
  const s = readJSON<SetupPlayer[]>(KEY_SETUP);
  return Array.isArray(s) ? s : [];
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
  const all = (await tx<GameRecord[]>('readonly', (s) => s.getAll())) ?? [];
  return all.sort((a, b) => (b.endedAt || b.date).localeCompare(a.endedAt || a.date));
}

export const putRecord = (r: GameRecord) => tx('readwrite', (s) => s.put(r));
export const deleteRecord = (id: string) => tx('readwrite', (s) => s.delete(id));
export const clearRecords = () => tx('readwrite', (s) => s.clear());

export async function putRecords(rs: GameRecord[]) {
  await tx('readwrite', (s) => {
    for (const r of rs) s.put(r);
  });
}

import { useSyncExternalStore } from 'react';
import type { UniverseId } from '../logic';

/**
 * Musiche personali: brani scelti da chi usa il telefono, uno di notte e uno di giorno per universo.
 * Restano in IndexedDB su questo dispositivo: non passano da nessun server e funzionano offline.
 */
export type Moment = 'notte' | 'giorno';
export type OwnTrack = `${UniverseId}-${Moment}`;
/** Nome del file di ogni brano caricato. */
export type OwnMusic = Partial<Record<OwnTrack, string>>;

export const MAX_SECONDS = 180;
export const MAX_BYTES = 6 * 1024 * 1024;

const DB_NAME = 'lupus-musiche';
/** I nomi stanno a parte: per l'elenco non serve leggere tutti i brani. */
const NAMES = 'nomi';
const DATA = 'brani';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(NAMES);
      req.result.createObjectStore(DATA);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (names: IDBObjectStore, data: IDBObjectStore) => (() => T) | void): Promise<T | undefined> {
  const db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const t = db.transaction([NAMES, DATA], mode);
      const result = fn(t.objectStore(NAMES), t.objectStore(DATA));
      t.oncomplete = () => resolve(result?.());
      t.onerror = t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

let current: OwnMusic = {};
let loaded: Promise<void> | undefined;
const listeners = new Set<() => void>();

async function refresh() {
  const found = await tx('readonly', (names) => {
    const keys = names.getAllKeys();
    const values = names.getAll();
    return () => Object.fromEntries(keys.result.map((k, i) => [k, values.result[i]])) as OwnMusic;
  });
  current = found ?? {};
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  // Senza IndexedDB (navigazione privata) si resta sulle musiche dell'app.
  loaded ??= refresh().catch(() => undefined);
  return () => void listeners.delete(fn);
}

export const useOwnMusic = (): OwnMusic => useSyncExternalStore(subscribe, () => current);

export async function putOwn(track: OwnTrack, name: string, bytes: ArrayBuffer) {
  try {
    await tx('readwrite', (names, data) => {
      names.put(name, track);
      data.put(bytes, track);
    });
  } finally {
    // Anche se non è riuscito: chi ascolta l'elenco fa ripartire la musica.
    await refresh().catch(() => undefined);
  }
  // Chiede al browser di non cancellare i brani quando lo spazio scarseggia.
  void globalThis.navigator?.storage?.persist?.().catch(() => undefined);
}

export async function deleteOwn(track: OwnTrack) {
  await tx('readwrite', (names, data) => {
    names.delete(track);
    data.delete(track);
  });
  await refresh();
}

export async function readOwn(track: OwnTrack): Promise<ArrayBuffer> {
  const bytes = await tx<ArrayBuffer | undefined>('readonly', (_, data) => {
    const req = data.get(track);
    return () => req.result as ArrayBuffer | undefined;
  });
  if (!bytes) throw new Error(`Brano assente: ${track}`);
  return bytes;
}

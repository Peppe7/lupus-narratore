import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildStory, chronicle, computeStats, type GameRecord } from '../../logic';

const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
});
const { clearRecords, deleteRecord, listRecords, putRecord, reopenFinished, saveFinished } = await import('../storage');

const record = (id: string, nights = 3): GameRecord => ({
  id,
  date: '2026-01-01T20:00:00Z',
  endedAt: '2026-01-01T21:00:00Z',
  players: [{ name: 'Ada', role: 'lupo', team: 'lupi', alive: true }],
  winner: 'lupi',
  nights,
  log: [],
  powers: { braccia: 0, falsaTraccia: 0, visioni: 0, risurrezioni: 0, doppioVoto: 0, scudo: 0, rimanda: 0, protezioniRiuscite: 0 },
});
const ids = async () => (await listRecords()).map((r) => r.id);

beforeEach(async () => {
  store.clear();
  await clearRecords();
});

describe('storico: fine, annullamento e nuova fine', () => {
  it('annullare la vittoria mentre si sta ancora salvando non impedisce di archiviarla dopo', async () => {
    const first = saveFinished(record('a'));
    const undo = reopenFinished('a');
    await Promise.all([first, undo]);
    expect(await ids()).toEqual([]);
    await saveFinished(record('a', 4));
    expect(await listRecords()).toMatchObject([{ id: 'a', nights: 4 }]);
  });

  it('fine, annullamento e fine di seguito, senza aspettare: resta l’ultima', async () => {
    await Promise.all([saveFinished(record('a')), reopenFinished('a'), saveFinished(record('a', 5))]);
    expect(await listRecords()).toMatchObject([{ id: 'a', nights: 5 }]);
  });

  it('due schede con la stessa partita finita non la duplicano, ed eliminata non torna', async () => {
    await Promise.all([saveFinished(record('a')), saveFinished(record('a'))]);
    expect(await ids()).toEqual(['a']);
    await deleteRecord('a');
    await saveFinished(record('a'));
    expect(await ids()).toEqual([]);
  });

  it('una voce rovinata nel database non impedisce di aprire lo storico', async () => {
    await putRecord({ id: 'rotta', endedAt: 3, players: [null, 4], universe: 'boh' } as unknown as GameRecord);
    await putRecord({ ...record('b'), log: [{ n: 1, phase: 'notte' }, null], powers: { scudo: 'x' } } as unknown as GameRecord);
    const all = await listRecords();
    expect(all).toMatchObject([{ id: 'b', log: [], powers: { scudo: 0 } }, { id: 'rotta', players: [], nights: 0, universe: 'classico' }]);
    computeStats(all);
    all.forEach(buildStory);
    all.forEach((r) => chronicle(r.log, r.universe));
  });
});

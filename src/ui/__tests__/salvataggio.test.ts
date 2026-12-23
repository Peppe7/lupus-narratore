import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameHistory, GameRecord, GameState } from '../../logic';
import { clearRecords, deleteRecord, listRecords, loadGame, reopenFinished, saveFinished, saveGame } from '../storage';

/** Memoria del telefono con uno spazio massimo, come quella vera. */
function phone(limit = Infinity) {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    removeItem: (k: string) => void data.delete(k),
    setItem: (k: string, v: string) => {
      if (v.length > limit) throw new DOMException('pieno', 'QuotaExceededError');
      data.set(k, v);
    },
  });
}

const state = (night: number) => ({ version: 1, night, log: 'x'.repeat(100) }) as unknown as GameState;
const history = (moves: number): GameHistory => ({ past: Array.from({ length: moves }, (_, i) => state(i)), present: state(moves) });
const record = (id: string, endedAt: string) => ({ id, date: '2026-01-01T20:00:00.000Z', endedAt }) as GameRecord;

beforeEach(async () => {
  phone();
  await clearRecords();
});

describe('partita in corso', () => {
  it('conserva le ultime 60 mosse annullabili', () => {
    expect(saveGame(history(200))).toBe(true);
    const h = loadGame()!;
    expect(h.past).toHaveLength(60);
    expect(h.past.at(-1)!.night).toBe(199);
    expect(h.present.night).toBe(200);
  });

  it('con poco spazio salva comunque la mossa più recente', () => {
    phone(2500);
    expect(saveGame(history(200))).toBe(true);
    expect(loadGame()!.past).toHaveLength(10);
    phone(400);
    expect(saveGame(history(200))).toBe(true);
    expect(loadGame()).toMatchObject({ past: [], present: { night: 200 } });
  });

  it('dice se non è riuscito a salvare', () => {
    phone(10);
    expect(saveGame(history(3))).toBe(false);
  });
});

describe('storico', () => {
  it('registra la fine una volta sola', async () => {
    await saveFinished(record('a', '2026-01-01T22:00:00.000Z'));
    await saveFinished(record('a', '2026-01-02T09:00:00.000Z'));
    expect((await listRecords()).map((r) => r.endedAt)).toEqual(['2026-01-01T22:00:00.000Z']);
  });

  it('una partita eliminata non ritorna riaprendo l’app', async () => {
    await saveFinished(record('a', '2026-01-01T22:00:00.000Z'));
    await deleteRecord('a');
    await saveFinished(record('a', '2026-01-02T09:00:00.000Z'));
    expect(await listRecords()).toEqual([]);
  });

  it('se la fine viene annullata esce dallo storico e può rientrarci', async () => {
    await saveFinished(record('a', '2026-01-01T22:00:00.000Z'));
    await reopenFinished('a');
    expect(await listRecords()).toEqual([]);
    await saveFinished(record('a', '2026-01-01T23:00:00.000Z'));
    expect(await listRecords()).toHaveLength(1);
  });
});

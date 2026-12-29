import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EXTRA_ROLES, historyReducer, initHistory, parseBackup, type GameHistory, type GameRecord, type GameState } from '../../logic';
import { bigGame, nextMove } from '../../logic/__tests__/helpers';
import { clearRecords, deleteRecord, listRecords, loadGame, loadSettings, loadVotes, putRecord, reopenFinished, saveFinished, saveGame, saveVotes } from '../storage';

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

const state = (night: number) => ({ version: 2, night, log: `${night}`.padEnd(100, 'x') }) as unknown as GameState;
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

  it('una partita vera in 30 torna identica, annullamenti compresi, e pesa poco', () => {
    let s = 7;
    const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
    let h = initHistory(bigGame(30, EXTRA_ROLES));
    let most = 0;
    for (let i = 0; i < 1500 && h.present.phase !== 'fine'; i++) {
      h = historyReducer(h, nextMove(h.present, rand));
      if (rand() < 0.05) h = historyReducer(h, { type: 'UNDO' });
      if (i % 40 && h.present.phase !== 'fine') continue;
      expect(saveGame(h)).toBe(true);
      const size = localStorage.getItem('lupus.partita.v1')!.length;
      most = Math.max(most, size);
      const back = loadGame()!;
      expect(back.present).toEqual(h.present);
      expect(back.past).toEqual(h.past.slice(-60));
      // Ricaricata e risalvata non si gonfia.
      saveGame(back);
      expect(localStorage.getItem('lupus.partita.v1')!.length).toBe(size);
    }
    expect(h.present.phase).toBe('fine');
    expect(most).toBeLessThan(400_000);
  }, 60_000);

  it('una voce che non c’era ancora non ricompare annullando', () => {
    const before = { version: 2, night: 1, log: [] } as unknown as GameState;
    const after = { ...before, fool: 'p1' } as GameState;
    saveGame({ past: [before], present: after });
    expect(loadGame()).toEqual({ past: [before], present: after });
  });

  it('i voti segnati a metà valgono solo per la loro votazione', () => {
    saveVotes({ key: 'g|1|1', votes: { p1: 'p2', p2: null }, next: 2 });
    expect(loadVotes('g|1|1')).toMatchObject({ votes: { p1: 'p2', p2: null }, next: 2 });
    expect(loadVotes('g|1|2')).toBeNull();
    saveVotes(null);
    expect(loadVotes('g|1|1')).toBeNull();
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

describe('dati salvati prima del cambio di nome della guaritrice', () => {
  const players = [{ id: 'p1', name: 'Ada', role: 'puttana', team: 'villaggio', alive: true }];

  it('partita in corso: ruolo, fase e registro', () => {
    const present = { version: 1, nightStep: 'puttana', settings: { extras: ['puttana'] }, players, log: [{ text: 'La puttana riporta in vita Bea.' }], revived: undefined };
    localStorage.setItem('lupus.partita.v1', JSON.stringify({ past: [present], present }));
    const h = loadGame()!;
    for (const g of [h.present, h.past[0]])
      // Allora il lupetto c'era sempre: la partita continua ad averlo.
      expect(g).toMatchObject({ version: 2, settings: { extras: ['lupetto', 'guaritrice'] }, nightStep: 'guaritrice', players: [{ name: 'Ada', role: 'guaritrice', alive: true }], log: [{ text: 'La guaritrice riporta in vita Bea.' }] });
  });

  it('ruoli scelti, storico e backup importato', async () => {
    localStorage.setItem('lupus.impostazioni.v1', JSON.stringify({ extras: ['gufo', 'puttana'], timerMinutes: 5 }));
    expect(loadSettings()).toMatchObject({ extras: ['gufo', 'guaritrice'], timerMinutes: 5 });
    const old = { ...record('a', '2026-01-01T21:00:00.000Z'), winner: 'villaggio', nights: 2, players, composition: { puttana: 1 } } as unknown as GameRecord;
    await putRecord(old);
    expect((await listRecords())[0]).toMatchObject({ players: [{ role: 'guaritrice' }], composition: { guaritrice: 1 } });
    expect(parseBackup({ games: [old] })[0].players[0].role).toBe('guaritrice');
  });
});

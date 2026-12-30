import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const playSound = vi.hoisted(() => vi.fn());
vi.mock('../sounds', () => ({ playSound }));

let timer: typeof import('../timer');

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  playSound.mockClear();
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { addEventListener: () => {}, visibilityState: 'visible' });
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  timer = await import('../timer');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('campana della discussione', () => {
  it('alla fine suona tre rintocchi', () => {
    timer.startTimer('a', 1);
    vi.advanceTimersByTime(59_000);
    expect(playSound).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10_000);
    expect(playSound).toHaveBeenCalledTimes(3);
  });

  it('chi va avanti mentre suona non sente i rintocchi che mancano', () => {
    timer.startTimer('a', 1);
    vi.advanceTimersByTime(60_500);
    expect(playSound).toHaveBeenCalledTimes(1);
    timer.pauseTimer();
    vi.advanceTimersByTime(10_000);
    expect(playSound).toHaveBeenCalledTimes(1);
  });

  it('chi va avanti prima della fine non la sente durante il voto', () => {
    timer.startTimer('a', 3);
    vi.advanceTimersByTime(30_000);
    timer.pauseTimer();
    vi.advanceTimersByTime(600_000);
    expect(playSound).not.toHaveBeenCalled();
    timer.resumeTimer();
    vi.advanceTimersByTime(155_000);
    // Un rintocco leggero all'ultimo minuto, tre alla fine.
    expect(playSound).toHaveBeenCalledTimes(4);
  });

  it('ripreso dalla stanza continua da dov’era, senza ripetere l’avviso dell’ultimo minuto', () => {
    timer.adoptTimer('a', 180_000, 40_000, true);
    vi.advanceTimersByTime(39_000);
    expect(playSound).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10_000);
    expect(playSound).toHaveBeenCalledTimes(3);
    playSound.mockClear();
    // Già scaduto, o fermo: non suona niente.
    timer.adoptTimer('a', 180_000, 0, false);
    timer.adoptTimer('a', 180_000, 90_000, false);
    vi.advanceTimersByTime(200_000);
    expect(playSound).not.toHaveBeenCalled();
    timer.resumeTimer();
    vi.advanceTimersByTime(31_000);
    expect(playSound).toHaveBeenCalledTimes(1);
  });

  it('abbandonata la partita, o cominciatane una nuova, non suona più niente e non resta niente da riprendere', () => {
    const saved = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => saved.get(k) ?? null,
      setItem: (k: string, v: string) => void saved.set(k, v),
      removeItem: (k: string) => void saved.delete(k),
    });
    for (const when of [0, 30_000, 60_100]) {
      playSound.mockClear();
      timer.startTimer('vecchia', 1);
      expect(saved.has('lupus.timer.v1')).toBe(true);
      vi.advanceTimersByTime(when);
      const heard = playSound.mock.calls.length;
      timer.resetTimer();
      vi.advanceTimersByTime(65_000);
      expect(playSound).toHaveBeenCalledTimes(heard);
      expect(saved.has('lupus.timer.v1')).toBe(false);
    }
  });
});

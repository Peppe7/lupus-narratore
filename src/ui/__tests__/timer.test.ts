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
});

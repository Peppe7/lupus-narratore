import { describe, expect, it } from 'vitest';
import { crossfadeLoop, loopOffset } from '../loop';

const RATE = 1000;
/** Un brano che finisce lontano da dove comincia: ripetuto così com'è fa un clic. */
const track = (n: number) => Float32Array.from({ length: n }, (_, i) => 0.8 * Math.cos((i / n) * Math.PI));

describe('musica in loop', () => {
  it('la giuntura è continua: dalla fine del brano si riprende dove la dissolvenza è arrivata', () => {
    const raw = track(10 * RATE);
    const ch = raw.slice();
    const n = crossfadeLoop([ch], 0, ch.length, 2 * RATE);
    expect(n).toBe(2 * RATE);
    const jump = (a: Float32Array, from: number, to: number) => Math.abs(a[from] - a[to]);
    expect(jump(raw, raw.length - 1, 0)).toBeGreaterThan(1.5);
    expect(jump(ch, ch.length - 1, n)).toBeLessThan(0.01);
    // Nessuno scalino nemmeno dove la dissolvenza comincia o lungo il passaggio.
    for (let i = ch.length - n - 5; i < ch.length - 1; i++) expect(jump(ch, i, i + 1)).toBeLessThan(0.01);
    // Prima della coda il brano non cambia.
    expect(ch.slice(0, ch.length - n)).toEqual(raw.slice(0, raw.length - n));
  });

  it('due suoni diversi si passano il testimone senza buchi di volume', () => {
    const n = 40_000;
    const ch = Float32Array.from({ length: n }, (_, i) => Math.sin(i * (i < n / 2 ? 0.31 : 0.47)));
    const fade = crossfadeLoop([ch], 0, n, 8000);
    const rms = (from: number, len: number) => Math.sqrt(ch.slice(from, from + len).reduce((s, x) => s + x * x, 0) / len);
    for (let at = n - fade; at < n; at += 1000) expect(rms(at, 1000)).toBeCloseTo(Math.SQRT1_2, 1);
  });

  it('un brano corto accorcia la dissolvenza, uno vuoto resta com’è', () => {
    expect(crossfadeLoop([track(400)], 0, 400, 2000)).toBe(100);
    expect(crossfadeLoop([new Float32Array(2)], 0, 0, 2000)).toBe(0);
  });

  it('chi entra dopo riprende dallo stesso punto degli altri', () => {
    // Brano da 1 a 91 secondi, dissolvenza di 2: il primo giro dura 90, i seguenti 88.
    expect(loopOffset(1, 3, 91, 0)).toBe(1);
    expect(loopOffset(1, 3, 91, 89)).toBe(90);
    expect(loopOffset(1, 3, 91, 90)).toBe(3);
    expect(loopOffset(1, 3, 91, 90 + 88)).toBe(3);
    expect(loopOffset(1, 3, 91, 90 + 88 + 10)).toBe(13);
  });
});

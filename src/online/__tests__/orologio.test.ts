import { describe, expect, it } from 'vitest';
import { clockOffset } from '../client/clock';

/** Lo scarto dopo ogni messaggio, con l'orologio del server avanti di `ahead` e questi ritardi di rete. */
function run(delays: number[], ahead = 5000, seen: number[] = []) {
  return delays.map((d, i) => clockOffset(seen, i * 1000 + ahead, i * 1000 + d));
}

describe('orologio della stanza', () => {
  it('una rete che oscilla non sposta il tempo', () => {
    expect(run([40, 500, 60, 480, 45, 900])).toEqual(Array(6).fill(4960));
  });

  it('il primo messaggio lento si corregge al primo veloce', () => {
    expect(run([500, 40, 500])).toEqual([4500, 4960, 4960]);
  });

  it('se l’orologio del telefono cambia, lo si segue dopo qualche messaggio', () => {
    const seen: number[] = [];
    run([40, 50], 5000, seen);
    expect(run(Array(20).fill(40), -3000, seen).at(-1)).toBe(-3040);
  });
});

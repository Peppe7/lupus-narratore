import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { UNIVERSE_IDS } from '../../logic';
import { deleteOwn, putOwn, readOwn } from '../ownMusic';
import { trackFor } from '../sounds';

const bytes = (...n: number[]) => new Uint8Array(n).buffer;

describe('musiche personali', () => {
  it('senza brani caricati ogni universo usa le musiche dell’app', () => {
    for (const id of UNIVERSE_IDS) {
      expect(trackFor({}, id, 'notte')).toBe('inquietante');
      expect(trackFor({}, id, 'notte', 'orrore')).toBe('orrore');
      expect(trackFor({}, id, 'giorno')).toBe('giorno');
    }
  });

  it('un brano vale solo per il suo universo e il suo momento', () => {
    const own = { 'pirati-notte': 'mare.mp3' };
    expect(trackFor(own, 'pirati', 'notte', 'orrore')).toBe('pirati-notte');
    expect(trackFor(own, 'pirati', 'giorno')).toBe('giorno');
    expect(trackFor(own, 'harrypotter', 'notte')).toBe('inquietante');
  });

  it('salva, sostituisce e toglie un brano', async () => {
    await putOwn('pirati-giorno', 'a.mp3', bytes(1, 2));
    await putOwn('pirati-giorno', 'b.mp3', bytes(3));
    await putOwn('grecia-giorno', 'c.mp3', bytes(4));
    expect([...new Uint8Array(await readOwn('pirati-giorno'))]).toEqual([3]);
    await deleteOwn('pirati-giorno');
    await expect(readOwn('pirati-giorno')).rejects.toThrow();
    expect([...new Uint8Array(await readOwn('grecia-giorno'))]).toEqual([4]);
  });
});

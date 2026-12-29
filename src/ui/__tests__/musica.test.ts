import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { UNIVERSE_IDS } from '../../logic';
import { gameMusic, lobbyMusic } from '../sounds';

describe('musica', () => {
  it('prima della partita ogni universo ha il suo brano, il villaggio quello comune', () => {
    expect(lobbyMusic('pirati')).toBe('onepiece-attesa');
    expect(lobbyMusic('harrypotter')).toBe('harrypotter-attesa');
    for (const id of ['classico', 'sconosciuto', undefined]) expect(lobbyMusic(id)).toBe('attesa');
  });

  it('i brani di ogni universo ci sono tutti', () => {
    for (const id of UNIVERSE_IDS)
      for (const track of [lobbyMusic(id), gameMusic(id, false), ...(id === 'classico' ? [] : [gameMusic(id, true)])])
        expect(existsSync(new URL(`../../../public/sounds/${track}.m4a`, import.meta.url)), track).toBe(true);
  });
});

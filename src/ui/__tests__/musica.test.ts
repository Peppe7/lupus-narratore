import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UNIVERSE_IDS } from '../../logic';
import { MUSIC_TRACKS, dayTrack, nightTrack } from '../sounds';
import { loadSettings } from '../storage';

describe('musica per universo', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('ogni universo ha i suoi brani di notte e di giorno', () => {
    expect([nightTrack('classico'), dayTrack('classico')]).toEqual(['inquietante', 'giorno']);
    for (const id of UNIVERSE_IDS) {
      if (id === 'classico') continue;
      for (const t of [nightTrack(id), dayTrack(id)]) expect(existsSync(`public/sounds/universi/${t}.m4a`), t).toBe(true);
    }
    for (const t of Object.values(MUSIC_TRACKS)) expect(existsSync(`public/sounds/${t.file}`), t.file).toBe(true);
  });

  it('chi sceglie un brano fisso sente quello in ogni universo', () => {
    for (const id of UNIVERSE_IDS) expect(nightTrack(id, 'orrore')).toBe('orrore');
  });

  it('le impostazioni salvate prima conservano solo una scelta fatta davvero', () => {
    const load = (saved: object) => {
      vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(saved) });
      return loadSettings();
    };
    expect(load({ musicTrack: 'inquietante' }).nightMusic).toBe('universo');
    expect(load({ musicTrack: 'orrore' }).nightMusic).toBe('orrore');
    expect(load({ nightMusic: 'inquietante' }).nightMusic).toBe('inquietante');
    expect(load({ musicTrack: 'orrore' })).not.toHaveProperty('musicTrack');
  });
});

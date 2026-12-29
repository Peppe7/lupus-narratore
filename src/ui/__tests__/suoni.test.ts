import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Web Audio finta: tiene il conto di cosa è partito e di cosa sta ancora suonando. */
interface Source {
  file: string;
  started: number | null;
  stopped: number | null;
}
let sounds: typeof import('../sounds');
let sources: Source[];
let contexts: FakeContext[];
/** Risposta per ogni file: `null` manca, `'rotto'` non si decodifica, una promessa arriva quando si vuole. */
let files: Record<string, null | 'rotto' | Promise<unknown>>;

const param = () => {
  const p = { value: 1, setValueAtTime: () => undefined, linearRampToValueAtTime: () => undefined, setTargetAtTime: (v: number) => void (p.value = v) };
  return p;
};
class FakeContext {
  state = 'running';
  currentTime = 0;
  sampleRate = 100;
  destination = {};
  onstatechange: (() => void) | null = null;
  resumed = 0;
  constructor() {
    contexts.push(this);
  }
  resume() {
    this.resumed++;
    return this.state === 'bloccato' ? Promise.reject(new Error('serve un tocco')) : Promise.resolve();
  }
  suspend = () => Promise.resolve();
  close = () => Promise.resolve();
  createBuffer = () => ({});
  createGain = () => {
    const node = { context: this, gain: param(), to: null as unknown, connect: <T,>(x: T) => (node.to = x), disconnect: () => undefined };
    return node;
  };
  createBufferSource() {
    const s: Source & Record<string, unknown> = { file: '', started: null, stopped: null };
    return Object.assign(s, {
      connect: <T,>(x: T) => x,
      start: () => {
        s.file = (s.buffer as { file?: string } | undefined)?.file ?? '';
        s.started = this.currentTime;
        if (s.file) sources.push(s);
      },
      stop: (at = this.currentTime) => void (s.stopped = at),
    });
  }
  decodeAudioData(data: { file: string; broken: boolean }) {
    if (data.broken) return Promise.reject(new Error('non è un audio'));
    const samples = new Float32Array(1000).fill(0.5);
    return Promise.resolve({ file: data.file, sampleRate: 100, duration: 10, numberOfChannels: 1, getChannelData: () => samples });
  }
}
const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};
/** File che stanno suonando fra `at` secondi. */
const heard = (at = 60) => sources.filter((s) => s.stopped === null || s.stopped > at).map((s) => s.file);

beforeEach(async () => {
  vi.resetModules();
  sources = [];
  contexts = [];
  files = {};
  vi.stubGlobal('window', { AudioContext: FakeContext, addEventListener: () => undefined, setTimeout, clearTimeout });
  vi.stubGlobal('document', { addEventListener: () => undefined, visibilityState: 'visible' });
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('fetch', async (url: string) => {
    const file = url.split('/').at(-1)!;
    const how = files[file];
    if (how instanceof Promise) await how;
    return { ok: how !== null, status: how === null ? 404 : 200, arrayBuffer: () => Promise.resolve({ file, broken: how === 'rotto' }) };
  });
  sounds = await import('../sounds');
});
afterEach(() => vi.unstubAllGlobals());

describe('musica e grilli', () => {
  it('di notte suonano la musica e i grilli', async () => {
    await sounds.startMusic('inquietante');
    expect(heard()).toEqual(['notte-inquietante.m4a', 'grilli.m4a']);
  });

  it('senza i grilli, o con il loro file rovinato, la musica suona lo stesso', async () => {
    for (const how of [null, 'rotto'] as const) {
      files = { 'grilli.m4a': how };
      sources = [];
      await sounds.startMusic('orrore');
      expect(heard()).toEqual(['notte-orrore.m4a']);
      expect(sounds.isMusicPlaying('orrore')).toBe(true);
      sounds.stopMusic();
    }
  });

  it('senza il brano si gioca in silenzio, e la volta dopo si riprova', async () => {
    files = { 'notte-insistente.m4a': null };
    await sounds.startMusic('insistente');
    expect(heard()).toEqual([]);
    expect(sounds.isMusicPlaying('insistente')).toBe(false);
    files = {};
    await sounds.startMusic('insistente');
    expect(heard()).toEqual(['notte-insistente.m4a', 'grilli.m4a']);
  });

  it('i grilli lenti non fanno aspettare la musica, e non partono se intanto è arrivato il giorno', async () => {
    let arrive = () => undefined as void;
    files = { 'grilli.m4a': new Promise<void>((r) => (arrive = r)) };
    const night = sounds.startMusic('inquietante');
    await settle();
    expect(heard()).toEqual(['notte-inquietante.m4a']);
    await sounds.startMusic('giorno');
    arrive();
    await night;
    expect(heard()).toEqual(['giorno.m4a']);
  });

  it('un caricamento lento non parte dopo aver spento la musica o cambiato brano', async () => {
    let arrive = () => undefined as void;
    files = { 'notte-inquietante.m4a': new Promise<void>((r) => (arrive = r)) };
    const slow = sounds.startMusic('inquietante');
    sounds.stopMusic();
    arrive();
    await slow;
    expect(sources).toEqual([]);

    files = { 'onepiece-notte.m4a': new Promise<void>((r) => (arrive = r)) };
    const pirates = sounds.startMusic('onepiece-notte');
    await sounds.startMusic('harrypotter-notte');
    arrive();
    await pirates;
    expect(heard()).toEqual(['harrypotter-notte.m4a']);
  });

  it('cambi di fase velocissimi lasciano un brano solo', async () => {
    const tracks = ['inquietante', 'giorno', 'inquietante', 'attesa', 'inquietante', 'giorno'] as const;
    await Promise.all(tracks.map((t) => sounds.startMusic(t)));
    expect(heard()).toEqual(['giorno.m4a']);
    // Fermata, tace in poco più di due secondi, grilli compresi.
    sounds.stopMusic();
    expect(heard(2.1)).toEqual([]);
  });

  it('con l’audio bloccato dal telefono non ci sono errori, e parte quando si sblocca', async () => {
    const failed = vi.fn();
    process.on('unhandledRejection', failed);
    sounds.audioContext();
    contexts[0].state = 'bloccato';
    await sounds.startMusic('inquietante');
    await sounds.playSound('gufo');
    await new Promise((r) => setTimeout(r, 5));
    process.off('unhandledRejection', failed);
    expect(failed).not.toHaveBeenCalled();
    expect(contexts[0].resumed).toBeGreaterThan(0);
    expect(heard()).toContain('notte-inquietante.m4a');
  });

  it('i versi spenti mentre si caricano non partono; accesi di nuovo sì', async () => {
    let arrive = () => undefined as void;
    files = { 'gallo.m4a': new Promise<void>((r) => (arrive = r)) };
    const late = sounds.playSound('gallo');
    sounds.enableSounds(false);
    arrive();
    await late;
    expect(sources).toEqual([]);
    sounds.enableSounds(true);
    await sounds.playSound('gallo');
    expect(heard()).toEqual(['gallo.m4a']);
    sounds.enableSounds(false);
    expect(heard(0)).toEqual([]);
  });

  it('versi, campana e scene passano dal volume scelto, anche mentre suonano', () => {
    sounds.setSoundsVolume(0.4);
    const a = sounds.audioContext()!;
    const out = sounds.soundsOut(a) as unknown as { gain: { value: number }; to: unknown };
    expect(out.gain.value).toBe(0.4);
    expect(out.to).toBe(a.destination);
    sounds.setSoundsVolume(0.1);
    expect(out.gain.value).toBe(0.1);
    // Una sola uscita per tutti, rifatta solo se il telefono ha richiesto un audio nuovo.
    expect(sounds.soundsOut(a)).toBe(out);
    const other = new FakeContext();
    expect((sounds.soundsOut(other as unknown as AudioContext) as unknown as typeof out).gain.value).toBe(0.1);
  });
});

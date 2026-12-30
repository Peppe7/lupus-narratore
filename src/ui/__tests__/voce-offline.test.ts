import { existsSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { voiceCache } from '../../../vite.voice';
import DURATIONS from '../../online/durations.json';
import VOICE from '../../online/voce-versione.json';
import { dropOldVoices, fetchVoices, keepVoiceOffline, VOICE_CACHE, voiceUrl } from '../offlineVoice';

const HERE = 'https://lupus.test/narratore';
let stores: Map<string, Map<string, unknown>>;
/** Risposta della rete per un indirizzo. */
let answer: (url: string) => { status: number; type: string };
let asked: string[];

beforeEach(() => {
  stores = new Map();
  asked = [];
  answer = () => ({ status: 200, type: 'audio/mp4' });
  vi.stubGlobal('location', { href: HERE });
  vi.stubGlobal('caches', {
    keys: async () => [...stores.keys()],
    delete: async (k: string) => stores.delete(k),
    open: async (k: string) => {
      const store = stores.get(k) ?? stores.set(k, new Map()).get(k)!;
      return { keys: async () => [...store.keys()].map((url) => ({ url })), put: async (url: string, r: unknown) => void store.set(url, r) };
    },
  });
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url);
    const { status, type } = answer(url);
    return { status, headers: new Headers({ 'content-type': type }) };
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('voce senza rete', () => {
  it('scarica tutte le registrazioni una volta sola, dove le cerca il service worker', async () => {
    expect(await fetchVoices()).toBe(true);
    const saved = [...stores.get(VOICE_CACHE)!.keys()];
    expect(saved).toHaveLength(Object.keys(DURATIONS).length);
    const [route] = voiceCache!.runtimeCaching!;
    expect((route.options as { cacheName: string }).cacheName).toBe(VOICE_CACHE);
    for (const url of saved) expect(url).toMatch(route.urlPattern as RegExp);
    asked = [];
    expect(await fetchVoices()).toBe(true);
    expect(asked).toEqual([]);
  });

  it('se la rete cade riprende da dove era, e una pagina d’errore non prende il posto di una registrazione', async () => {
    const ids = Object.keys(DURATIONS).slice(0, 20);
    answer = () => (asked.length > 8 ? { status: 503, type: 'text/plain' } : { status: 200, type: 'audio/mp4' });
    expect(await fetchVoices(ids)).toBe(false);
    const kept = stores.get(VOICE_CACHE)!.size;
    expect(kept).toBeGreaterThan(0);
    expect(asked.length).toBeLessThan(ids.length);
    answer = () => ({ status: 200, type: 'text/html' });
    expect(await fetchVoices(ids)).toBe(false);
    expect(stores.get(VOICE_CACHE)!.size).toBe(kept);
    answer = () => ({ status: 200, type: 'audio/mp4' });
    expect(await fetchVoices(ids)).toBe(true);
    expect(stores.get(VOICE_CACHE)!.size).toBe(ids.length);
  });

  it('toglie le versioni precedenti e niente altro', async () => {
    for (const k of ['voce', 'voce-2', `voce-${VOICE.versione - 1}`, VOICE_CACHE, 'workbox-precache-v2', 'musiche-2']) stores.set(k, new Map());
    await dropOldVoices();
    expect([...stores.keys()]).toEqual([VOICE_CACHE, 'workbox-precache-v2', 'musiche-2']);
  });

  it('aspetta che la pagina sia in uso e rispetta il risparmio dati', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('window', { setTimeout, addEventListener: () => undefined });
    vi.stubGlobal('navigator', { serviceWorker: {}, onLine: true, connection: { saveData: true } });
    keepVoiceOffline();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(asked).toEqual([]);
    vi.stubGlobal('navigator', { serviceWorker: {}, onLine: true });
    keepVoiceOffline();
    expect(asked).toEqual([]);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(asked).toHaveLength(Object.keys(DURATIONS).length);
  });

  it('la versione è scritta in un posto solo', () => {
    expect(voiceUrl('0038d56d')).toBe(`${import.meta.env.BASE_URL}voce/0038d56d.m4a?v=${VOICE.versione}`);
    for (const f of ['vite.voice.ts', 'src/online/client/voice.ts', 'src/main.tsx', 'src/site/main.tsx']) expect(readFileSync(f, 'utf8'), f).not.toMatch(/voce-\d|\?v=\d/);
  });

  it('nessuna chiave di ElevenLabs né indirizzo del servizio finisce nell’app', () => {
    for (const f of ['src/ui/offlineVoice.ts', 'src/online/client/voice.ts', 'worker/index.ts']) expect(readFileSync(f, 'utf8'), f).not.toMatch(/elevenlabs|xi-api-key/i);
    expect(readFileSync('.gitignore', 'utf8')).toContain('.voce-elevenlabs');
    expect(existsSync('scripts/voce-pronunce-elevenlabs.json')).toBe(true);
  });
});

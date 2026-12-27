import { webcrypto } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'lupus.manutenzione';
let saved: Map<string, string>;

/** Ogni prova riapre l'app da capo, con quello che c'è già sul dispositivo. */
async function open() {
  vi.resetModules();
  return import('../client/maintenance');
}
const answer = (maintenance: boolean) => new Response(JSON.stringify({ maintenance }));

beforeEach(() => {
  saved = new Map();
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
    removeItem: (k: string) => void saved.delete(k),
  });
});

describe('manutenzione', () => {
  it('segue lo stato del server', async () => {
    const m = await open();
    vi.stubGlobal('fetch', vi.fn(async () => answer(true)));
    await m.checkMaintenance();
    expect(saved.get(KEY)).toBe('1');
    vi.stubGlobal('fetch', vi.fn(async () => answer(false)));
    await m.checkMaintenance();
    expect(saved.has(KEY)).toBe(false);
  });

  it('senza rete, o se il server non risponde, resta l’ultimo stato conosciuto', async () => {
    for (const known of [null, '1']) {
      if (known) saved.set(KEY, known);
      const m = await open();
      vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('rete assente'))));
      await m.checkMaintenance();
      vi.stubGlobal('fetch', vi.fn(async () => new Response('Errore', { status: 500 })));
      await m.checkMaintenance();
      expect(saved.get(KEY) ?? null).toBe(known);
    }
  });

  it('cambia solo se il server accetta il codice', async () => {
    const m = await open();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Codice non valido.', { status: 403 })));
    await expect(m.switchMaintenance(true)).rejects.toThrow('non è valido');
    expect(saved.has(KEY)).toBe(false);
    vi.stubGlobal('fetch', vi.fn(async () => answer(true)));
    await m.switchMaintenance(true);
    expect(saved.get(KEY)).toBe('1');
  });

  it('una risposta partita prima del cambio non lo annulla', async () => {
    const m = await open();
    let reply!: (r: Response) => void;
    vi.stubGlobal('fetch', vi.fn((_: string, init: RequestInit) => (init.method === 'POST' ? Promise.resolve(answer(true)) : new Promise<Response>((ok) => (reply = ok)))));
    const old = m.checkMaintenance();
    await m.switchMaintenance(true);
    reply(answer(false));
    await old;
    expect(saved.get(KEY)).toBe('1');
  });

  it('un codice capo inventato non si salva', async () => {
    vi.resetModules();
    const { activateOwner, ownerKey } = await import('../client/owner');
    expect(await activateOwner('CAPO-AAAA-AAAA-AAAA-AAAA')).toBe(false);
    expect(ownerKey()).toBe(null);
  });
});

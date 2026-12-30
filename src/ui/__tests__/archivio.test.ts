import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EXTRA_ROLES, historyReducer, initHistory } from '../../logic';
import { bigGame, nextMove } from '../../logic/__tests__/helpers';

/** Memoria del telefono come nei casi reali: funziona, è negata, è piena, si può solo leggere. */
function phone(kind: 'ok' | 'negata' | 'piena', data = new Map<string, string>()) {
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    removeItem: (k: string) => void data.delete(k),
    setItem: (k: string, v: string) => {
      if (kind === 'piena') throw new DOMException('pieno', 'QuotaExceededError');
      data.set(k, v);
    },
  };
  for (const area of ['localStorage', 'sessionStorage'])
    Object.defineProperty(globalThis, area, {
      configurable: true,
      get: () => {
        if (kind === 'negata') throw new DOMException('negato', 'SecurityError');
        return storage;
      },
    });
  return data;
}

const load = async () => ({ ...(await import('../safeStorage')), ...(await import('../storage')) });
const online = () => import('../../online/client/connection');

const before = (['localStorage', 'sessionStorage'] as const).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const);
beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('location', { search: '', pathname: '/', origin: 'http://x' });
  vi.stubGlobal('window', globalThis);
});
afterEach(() => {
  vi.unstubAllGlobals();
  for (const [k, d] of before) {
    if (d) Object.defineProperty(globalThis, k, d);
    else delete (globalThis as Record<string, unknown>)[k];
  }
});

describe('due schede sulla stessa partita', () => {
  it('ognuna si accorge se l’altra è andata avanti, non delle proprie mosse', async () => {
    phone('ok');
    const a = await load();
    vi.resetModules();
    const b = await load();
    const first = initHistory(bigGame(8, []));
    expect(a.gameChangedElsewhere()).toBe(false);
    a.saveGame(first);
    expect(a.gameChangedElsewhere()).toBe(false);
    expect(b.gameChangedElsewhere()).toBe(true);
    expect(b.loadPlayable()!.present).toEqual(first.present);
    expect(b.gameChangedElsewhere()).toBe(false);

    const second = historyReducer(first, { type: 'NEXT' });
    a.saveGame(second);
    expect(b.gameChangedElsewhere()).toBe(true);
    expect(b.loadPlayable()).toMatchObject({ present: second.present, past: second.past });
    // Chi segue non riscrive niente: l'altra scheda non deve credere a una mossa in più.
    expect(a.gameChangedElsewhere()).toBe(false);
    a.saveGame(null);
    expect(b.gameChangedElsewhere()).toBe(true);
    expect(b.loadPlayable()).toBeNull();
  });
});

describe('telefono che non lascia salvare', () => {
  for (const kind of ['negata', 'piena'] as const)
    it(`memoria ${kind}: i valori restano finché la pagina è aperta`, async () => {
      phone(kind);
      const { local, session, saveSettings, loadSettings, DEFAULT_SETTINGS, saveGame, loadPlayable } = await load();
      expect(local.set('a', '1')).toBe(false);
      expect(local.get('a')).toBe('1');
      expect(session.set('a', '2')).toBe(false);
      expect(session.get('a')).toBe('2');
      expect(local.get('a')).toBe('1');
      local.remove('a');
      expect(local.get('a')).toBeNull();
      expect(saveSettings({ ...DEFAULT_SETTINGS, timerMinutes: 7 })).toBe(false);
      expect(loadSettings().timerMinutes).toBe(7);
      const h = initHistory(bigGame(8, []));
      // Lo si dice a chi narra, ma la partita c'è ancora.
      expect(saveGame(h)).toBe(false);
      expect(loadPlayable()!.present).toEqual(h.present);
    });

  it('piena: quello che c’era prima si legge ancora', async () => {
    phone('piena', new Map([['a', 'vecchio']]));
    const { local } = await load();
    expect(local.get('a')).toBe('vecchio');
    local.set('a', 'nuovo');
    expect(local.get('a')).toBe('nuovo');
  });

  it('quando torna lo spazio si salva di nuovo, e vale quello che scrive un’altra scheda', async () => {
    const data = phone('piena');
    const { local } = await load();
    local.set('a', 'mio');
    phone('ok', data);
    data.set('a', 'altra scheda');
    expect(local.get('a')).toBe('altra scheda');
    expect(local.set('a', 'mio 2')).toBe(true);
    expect(data.get('a')).toBe('mio 2');
  });

  it('gioco online: il codice del dispositivo non cambia mai a pagina aperta', async () => {
    for (const kind of ['negata', 'piena'] as const) {
      vi.resetModules();
      phone(kind);
      const c = await online();
      const token = c.deviceToken();
      expect(token).toMatch(/^[0-9a-f-]{36}$/);
      expect(c.deviceToken()).toBe(token);
      c.saveName('Ada');
      expect(c.savedName()).toBe('Ada');
      c.rememberRoom('ABCDE');
      expect(c.lastRoom()).toBe('ABCDE');
      c.forgetRoom();
      expect(c.lastRoom()).toBeNull();
    }
  });

  it('memoria svuotata durante la partita: resta la stessa persona, e il codice si risalva', async () => {
    const data = phone('ok');
    const c = await online();
    const token = c.deviceToken();
    data.clear();
    expect(c.deviceToken()).toBe(token);
    expect(data.get('lupus.online.token')).toBe(token);
    // Ricaricando la pagina lo ritrova.
    vi.resetModules();
    expect((await online()).deviceToken()).toBe(token);
  });

  it('nessun permesso in più: senza memoria non si è il Superadmin, e non si chiede niente al server', async () => {
    phone('negata');
    const { fetch } = globalThis;
    const asked = vi.fn();
    globalThis.fetch = asked;
    await (await import('../../online/client/superadmin')).checkSuperadmin();
    globalThis.fetch = fetch;
    expect(asked).not.toHaveBeenCalled();
  });
});

describe('dati rovinati', () => {
  const KEYS = ['lupus.partita.v1', 'lupus.rubrica.v1', 'lupus.impostazioni.v1', 'lupus.preparazione.v1', 'lupus.archiviate.v1', 'lupus.voti.v1', 'lupus.online.ultima', 'lupus.timer.v1'];
  const BROKEN = ['', '{', 'null', '7', '"testo"', '[]', '[null,{"a":1},3]', '{}', '{"present":null}', '{"present":{"version":2}}',
    '{"present":{"version":2},"steps":[]}', '{"present":{"version":2,"players":[null]},"past":[{}]}', '{"extras":3,"timerMinutes":"x","musicVolume":null,"universe":7,"musicTrack":"__proto__"}',
    '{"code":{},"at":"x"}', '{"key":"g","votes":null,"next":0}'];

  it('si caricano i valori di partenza, con la forma giusta', async () => {
    for (const raw of BROKEN) {
      vi.resetModules();
      phone('ok', new Map(KEYS.map((k) => [k, raw])));
      const s = await load();
      expect(s.loadPlayable(), raw).toBeNull();
      expect(s.loadRoster().every((x) => typeof x === 'string'), raw).toBe(true);
      expect(s.loadSetup().every((p) => typeof p.name === 'string'), raw).toBe(true);
      expect(s.loadVotes('g'), raw).toBeNull();
      expect((await online()).lastRoom(), raw).toBeNull();
      const set = s.loadSettings();
      expect(Object.keys(set).sort()).toEqual(Object.keys(s.DEFAULT_SETTINGS).sort());
      for (const k of Object.keys(set) as (keyof typeof set)[]) expect(typeof set[k], `${raw} ${k}`).toBe(typeof s.DEFAULT_SETTINGS[k]);
    }
  });

  it('una scelta valida resta anche se quelle accanto sono rovinate', async () => {
    phone('ok', new Map([['lupus.impostazioni.v1', JSON.stringify({ wolves: 3, voice: true, sounds: 'sì', extras: ['gufo', 'nessuno'], timerMinutes: 900 })]]));
    const { loadSettings } = await load();
    expect(loadSettings()).toMatchObject({ wolves: 3, voice: true, sounds: false, extras: ['gufo'], timerMinutes: 20 });
  });

  it('in ogni momento di una partita vera il salvataggio si riapre, e tolto un pezzo essenziale no', async () => {
    phone('ok');
    const { saveGame, loadPlayable, local } = await load();
    let s = 11;
    const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
    let h = initHistory(bigGame(20, EXTRA_ROLES));
    for (let i = 0; i < 1500; i++) {
      saveGame(h);
      expect(loadPlayable()?.present).toEqual(h.present);
      if (h.present.phase === 'fine') break;
      h = historyReducer(h, nextMove(h.present, rand));
    }
    expect(h.present.phase).toBe('fine');
    for (const k of ['id', 'players', 'draft', 'log', 'settings', 'used', 'powers', 'night', 'phase', 'nightStep', 'coins', 'winner']) {
      const { [k as 'id']: _, ...rest } = h.present;
      local.set('lupus.partita.v1', JSON.stringify({ steps: [], present: rest }));
      expect(loadPlayable(), k).toBeNull();
    }
  }, 30_000);
});

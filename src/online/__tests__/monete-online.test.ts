import { describe, expect, it } from 'vitest';
import { EXTRA_ROLES, type ExtraRole } from '../../logic';
import type { ClientMsg, NarratorMode, RoomConfig } from '../protocol';
import { sayLines } from '../narration';
import { handle, newRoom, nextWake, tick, upgradeRoom, viewFor, type Room } from '../room';

function lobby(mode: NarratorMode, extras: ExtraRole[] = [], seed = 3) {
  let s = seed;
  const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const t = {
    room: newRoom('MONETE') as Room,
    now: 1000,
    ids: [] as string[],
    send(id: string | null, msg: ClientMsg) {
      const out = handle(t.room, id, msg, t.now, rand);
      t.room = out.room;
      return out;
    },
    /** Senza `id` lo fa chi gestisce la stanza. */
    config(config: Partial<RoomConfig>, id?: string): string | undefined {
      return t.send(id ?? t.ids[0], { t: 'config', config }).error;
    },
    /** Fino alla fine con i bot, o finché `until` non è vero. */
    run(until: (r: Room) => boolean = () => false) {
      for (let i = 0; i < 4000 && t.room.game!.phase !== 'fine' && !until(t.room); i++) {
        const wake = nextWake(t.room);
        if (wake == null) break;
        t.now = Math.max(t.now, wake);
        t.room = tick(t.room, t.now, rand);
      }
    },
    view: (id: string) => viewFor(t.room, id, t.now),
  };
  for (let i = 0; i < 2; i++) t.ids.push(t.send(null, { t: 'join', name: `Nome ${i}`, token: `token-${i}-xxxx` }).memberId!);
  t.config({ mode, extras });
  if (mode !== 'auto') t.send(t.ids[0], { t: 'narrator', id: t.ids[0] });
  t.send(t.ids[0], { t: 'bots', fill: true });
  return t;
}

describe('stanza senza monete', () => {
  it('le monete partono accese; le cambia solo chi gestisce, e solo in sala', () => {
    const t = lobby('auto');
    expect(t.room.config.coins).not.toBe(false);
    expect(t.config({ coins: false }, t.ids[1])).toBeTruthy();
    expect(t.config({ coins: false })).toBeUndefined();
    // Le altre impostazioni non le riaccendono.
    t.config({ minutes: 5 });
    t.config({ extras: ['gufo'] });
    expect(t.view(t.ids[1]).config.coins).toBe(false);
    t.send(t.ids[0], { t: 'start' });
    expect(t.room.game!.settings.coins).toBe(false);
    expect(t.config({ coins: true })).toBeTruthy();
  });

  it('le stanze salvate prima dell’interruttore restano con le monete', () => {
    const t = lobby('auto');
    const old = structuredClone(t.room);
    delete old.config.coins;
    t.room = upgradeRoom(old);
    t.send(t.ids[0], { t: 'start' });
    expect(t.room.game!.settings).not.toHaveProperty('coins');
    expect(t.view(t.ids[0]).game!.steps).toContain('sospetti');
  });

  it('Narratore Automatico: partite intere, dalla notte ai lupi, senza una parola sulle monete', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const t = lobby('auto', seed % 2 ? [] : EXTRA_ROLES, seed);
      t.config({ coins: false });
      t.room.members.forEach((m) => (m.bot = true));
      t.send(t.ids[0], { t: 'start' });
      const said = new Set<string>();
      t.run((r) => {
        sayLines(r.game!).forEach((l) => said.add(l));
        expect(r.game!.nightStep).not.toBe('sospetti');
        return false;
      });
      expect(t.room.game!.winner).toBeTruthy();
      const lines = [...said].join(' ');
      expect(lines).toContain('Buongiorno lupi, chi volete uccidere?');
      expect(lines).not.toMatch(/monete|fiutato|è diviso|indichi un sospettato|Bene così/);
    }
  });

  it('ai lupi non si offrono le braccia incrociate e nessuno ha sospetti da indicare', () => {
    for (const mode of ['remoto', 'auto'] as const) {
      const t = lobby(mode);
      t.config({ coins: false });
      t.send(t.ids[0], { t: 'start' });
      if (mode === 'remoto') expect(t.send(t.ids[0], { t: 'next' }).error).toBeUndefined();
      else t.run((r) => r.game!.nightStep === 'lupi');
      t.now = Math.max(t.now, t.room.pending.openAt ?? 0);
      expect(t.room.game!.nightStep).toBe('lupi');
      const wolves = t.room.game!.players.filter((p) => p.role === 'lupo').map((p) => p.id);
      const pack = Object.keys(t.room.seat).filter((m) => wolves.includes(t.room.seat[m]));
      expect(t.view(pack[0]).task).toMatchObject({ k: 'wolves', braccia: { ok: false } });
      expect(t.send(pack[0], { t: 'suspect', target: null }).error).toBeTruthy();
      // Un messaggio forzato si ferma alla conferma del branco, con il motivo.
      for (const m of pack) t.send(m, { t: 'wolfPick', pick: { kind: 'braccia' } });
      for (const m of pack) t.send(m, { t: 'wolfReady', ready: true });
      expect(t.room.game!.nightStep).toBe('lupi');
      expect(t.room.pending.wolfError).toMatch(/senza monete/);
    }
  });

  it('Narratore al Tavolo: chi narra passa dalla notte ai lupi', () => {
    const t = lobby('tavolo');
    t.config({ coins: false });
    t.send(t.ids[0], { t: 'start' });
    const { seq } = t.view(t.ids[0]).table!;
    expect(t.send(t.ids[0], { t: 'table', action: { type: 'NEXT' }, seq }).error).toBeUndefined();
    expect(t.view(t.ids[0]).full!.nightStep).toBe('lupi');
  });
});

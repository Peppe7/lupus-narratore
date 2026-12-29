import { describe, expect, it } from 'vitest';
import { awakeWolves, type GameState } from '../../logic';
import type { ClientMsg } from '../protocol';
import { handle, newRoom, sync, tick, viewFor, type Room } from '../room';

/** Una stanza di dieci persone vere, ferma al turno dei lupi della prima notte. */
function pack() {
  let s = 11;
  const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  let room: Room = newRoom('CHATT');
  let now = 1000;
  const send = (id: string | null, msg: ClientMsg) => {
    const out = handle(room, id, msg, now, rand);
    room = out.room;
    return out;
  };
  const ids = Array.from({ length: 11 }, (_, i) => send(null, { t: 'join', name: `Nome ${i}`, token: `token-${i}-xxxx` }).memberId!);
  send(ids[0], { t: 'config', config: { mode: 'remoto', wolves: 3, coins: false } });
  send(ids[0], { t: 'narrator', id: ids[0] });
  expect(send(ids[0], { t: 'start' }).error).toBeUndefined();
  send(ids[0], { t: 'next' });
  expect(room.game!.nightStep).toBe('lupi');
  now = Math.max(now, room.pending.openAt ?? 0);
  room = tick(room, now, rand);
  const wolves = awakeWolves(room.game!).map((p) => ids.find((id) => room.seat[id] === p.id)!);
  return {
    ids, wolves, send,
    get room() { return room; },
    view: (id: string) => viewFor(room, id, now),
    set(patch: Partial<GameState>) { room = sync({ ...structuredClone(room), game: { ...room.game!, ...patch } }, now, rand); },
    chat(id: string) {
      const { task } = viewFor(room, id, now);
      return task?.k === 'wolves' ? task.chat : null;
    },
  };
}

describe('chat del branco', () => {
  it('oltre i 60 messaggi l’ultimo resta riconoscibile e quelli rimasti tengono il loro numero', () => {
    const t = pack();
    const [a, b] = t.wolves;
    for (let i = 1; i <= 60; i++) expect(t.send(i % 2 ? a : b, { t: 'wolfChat', text: `Messaggio ${i}` }).error).toBeUndefined();
    const before = t.chat(b)!;
    expect(before).toHaveLength(60);
    t.send(a, { t: 'wolfChat', text: 'Messaggio 61' });
    const after = t.chat(b)!;
    expect(after).toHaveLength(60);
    expect(after.at(-1)).toMatchObject({ text: 'Messaggio 61', n: 61 });
    expect(after.slice(0, -1)).toEqual(before.slice(1));
    expect(new Set(after.map((m) => m.n)).size).toBe(60);
  });

  it('un turno iniziato prima, con messaggi senza numero, continua', () => {
    const t = pack();
    t.room.pending.wolfChat = [{ from: 'x', name: 'X', text: 'uno' }, { from: 'x', name: 'X', text: 'due' }];
    t.send(t.wolves[0], { t: 'wolfChat', text: 'tre' });
    expect(t.chat(t.wolves[0])!.map((m) => m.n)).toEqual([undefined, undefined, 3]);
  });

  it('la leggono solo i lupi svegli: né gli altri giocatori né il narratore ne ricevono una parola', () => {
    const t = pack();
    expect(t.wolves).toHaveLength(3);
    t.send(t.wolves[0], { t: 'wolfChat', text: 'SEGRETISSIMO' });
    for (const id of t.ids) expect(JSON.stringify(t.view(id)).includes('SEGRETISSIMO'), id).toBe(t.wolves.includes(id));
    for (const id of t.ids.filter((x) => !t.wolves.includes(x))) {
      const { room } = t;
      expect(t.send(id, { t: 'wolfChat', text: 'intruso' }).error).toBeTruthy();
      expect(t.room).toBe(room);
    }
  });

  it('sparisce appena finisce il turno, anche dalla stanza salvata', () => {
    const t = pack();
    t.send(t.wolves[0], { t: 'wolfChat', text: 'SEGRETISSIMO' });
    t.set({ nightStep: 'tenente', draft: { ...t.room.game!.draft, wolves: { kind: 'uccidi', target: t.room.game!.players.find((p) => p.role === 'cittadino')!.id } } });
    expect(JSON.stringify(t.room)).not.toContain('SEGRETISSIMO');
    for (const id of t.ids) expect(JSON.stringify(t.view(id))).not.toContain('SEGRETISSIMO');
  });
});

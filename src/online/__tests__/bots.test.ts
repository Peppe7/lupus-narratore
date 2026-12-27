import { describe, expect, it } from 'vitest';
import { EXTRA_ROLES, describeEntry, reviveStillPossible, type ExtraRole } from '../../logic';
import type { ClientMsg } from '../protocol';
import { handle, newRoom, nextWake, playingMembers, sync, tick, viewFor, type Room } from '../room';

function table(seed: number) {
  let s = seed;
  const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const t = { room: newRoom('TEST') as Room, now: 1000, rand };
  const send = (id: string | null, msg: ClientMsg) => {
    const out = handle(t.room, id, msg, t.now, rand);
    t.room = out.room;
    return out;
  };
  const join = (name: string) => send(null, { t: 'join', name, token: `token-${name}-xx` }).memberId!;
  return { t, send, join };
}
const bots = (r: Room) => r.members.filter((m) => m.bot).length;

describe('giocatori di prova', () => {
  it('riempiono fino a 10 e lasciano il posto a chi entra', () => {
    const { t, send, join } = table(1);
    const a = join('Anna');
    const b = join('Bea');
    expect(send(b, { t: 'bots', fill: true }).error).toBeTruthy();
    send(a, { t: 'bots', fill: true });
    expect(playingMembers(t.room)).toHaveLength(10);
    join('Carlo');
    expect(playingMembers(t.room)).toHaveLength(10);
    expect(bots(t.room)).toBe(7);
    send(a, { t: 'narrator', id: a });
    expect(playingMembers(t.room)).toHaveLength(10);
    const bot = t.room.members.find((m) => m.bot)!;
    expect(send(a, { t: 'narrator', id: bot.id }).error).toBeTruthy();
    expect(send(null, { t: 'join', name: 'X', token: '' }).error).toBeTruthy();
    send(a, { t: 'bots', fill: false });
    expect(bots(t.room)).toBe(0);
  });

  it('con molti ruoli in più il tavolo di prova si allarga quanto serve', () => {
    const { t, send, join } = table(2);
    const a = join('Anna');
    send(a, { t: 'config', config: { mode: 'auto' } });
    send(a, { t: 'bots', fill: true });
    expect(playingMembers(t.room)).toHaveLength(10);
    send(a, { t: 'config', config: { extras: [...EXTRA_ROLES, 'fantasma', 'fantasma'] } });
    expect(playingMembers(t.room)).toHaveLength(18);
    expect(new Set(t.room.members.map((m) => m.name)).size).toBe(18);
    expect(send(a, { t: 'start' }).error).toBeUndefined();
    send(a, { t: 'restart', to: 'sala' });
  });

  const SETS: ExtraRole[][] = [
    ['gufo'],
    ['lupetto', 'criceto'],
    ['lupetto', 'medium', 'guaritrice', 'indemoniato', 'mitomane'],
    ['burattinaio', 'pettegola', 'fantasma', 'fantasma', 'cupido', 'scemo', 'truccavoti'],
  ];
  for (const [mode, extras] of (['auto', 'remoto'] as const).flatMap((m) => SETS.map((x) => [m, x] as const))) {
    it(`due persone e i bot arrivano alla fine (narratore ${mode}, ${extras.join(' ')})`, { timeout: 30_000 }, () => {
      const used = new Set<string>();
      for (let seed = 1; seed <= 40; seed++) {
        const { t, send, join } = table(seed);
        const a = join('Anna');
        const b = join('Bea');
        // Con cinque ruoli in più servono 13 giocatori: devono restare 4 cittadini.
        const more = extras.length > 2 ? ['Ciro', 'Dora', 'Elio', 'Fina', 'Gino', 'Ines', 'Lello', 'Mina', 'Nino', 'Olga', 'Pia', 'Rino'].slice(0, mode === 'remoto' ? 12 : 11).map(join) : [];
        send(a, { t: 'config', config: { mode, extras } });
        if (mode === 'remoto') send(a, { t: 'narrator', id: a });
        send(a, { t: 'bots', fill: true });
        expect(send(a, { t: 'start' }).error).toBeUndefined();
        let guard = 0;
        while (t.room.game!.phase !== 'fine') {
          expect(guard++).toBeLessThan(3000);
          for (const id of [a, b, ...more]) {
            const v = viewFor(t.room, id, t.now);
            const k = v.task;
            // Finché la guaritrice può riportare qualcuno, chi è fuori non vede i ruoli degli altri.
            if (!v.me.narrator && !v.me.wolf && v.me.alive === false && v.game!.phase !== 'fine')
              expect(v.game!.players.some((x) => x.id !== v.me.pid && x.role)).toBe(v.me.role !== 'fantasma' && !reviveStillPossible(t.room.game!));
            const pick = (c: { id: string; reason: string | null }[]) => c.find((x) => !x.reason)!.id;
            if (v.game!.canNext) send(id, { t: 'next' });
            else if (k?.k === 'suspect' && !k.done) send(id, { t: 'suspect', target: null });
            else if (k?.k === 'wolves') {
              if (!k.picks[v.me.pid!]) send(id, { t: 'wolfPick', pick: { kind: 'uccidi', target: pick(k.victims) } });
              else if (k.draft.pick && !k.ready[v.me.pid!]) send(id, { t: 'wolfReady', ready: true });
            } else if (k?.k === 'protect') send(id, { t: 'protect', target: pick(k.choices) });
            else if (k?.k === 'owl') send(id, { t: 'owl', target: null });
            else if (k?.k === 'puppet') send(id, { t: 'puppet', target: pick(k.choices) });
            else if (k?.k === 'gossip') send(id, { t: 'gossip', target: pick(k.choices) });
            else if (k?.k === 'scare') {
              if (!k.picks[v.me.pid!]) send(id, { t: 'scare', target: Object.values(k.picks)[0] ?? pick(k.choices) });
            } else if (k?.k === 'pair') {
              const [x, y] = k.choices.filter((c) => !c.reason);
              send(id, { t: 'pair', pair: t.room.game!.night > 1 ? [x.id, y.id] : null });
            } else if (k?.k === 'see') send(id, k.result ? { t: 'ack' } : { t: 'see', targets: [pick(k.choices)] });
            else if (k?.k === 'medium' && k.answer && !k.acked) send(id, { t: 'ack' });
            else if (k?.k === 'revive' && k.left && k.choices.length) send(id, { t: 'revive', target: pick(k.choices) });
            else if (k?.k === 'copy' && !(k.result && k.acked)) send(id, k.result ? { t: 'ack' } : { t: 'copy', target: pick(k.choices) });
            else if (k?.k === 'lupetto' && !k.acked) send(id, { t: 'ack' });
            else if (k?.k === 'coinPower' && !k.mine) send(id, { t: 'coinPower', power: k.runoff?.[0] ?? 'rimanda' });
            else if (k?.k === 'coinTarget' && !k.mine) send(id, { t: 'coinTarget', target: pick(k.choices) });
            else if (k?.k === 'vote' && k.mine === undefined) send(id, { t: 'vote', target: id === a ? null : k.choices.find((c) => !c.reason)?.id ?? null });
            else if (k?.k === 'discuss' && !k.ready) send(id, { t: 'readyToVote' });
          }
          const at = nextWake(t.room);
          if (at !== null) {
            t.now = Math.max(t.now, at);
            t.room = tick(t.room, t.now, t.rand);
          }
        }
        // La cronaca sa leggere ogni frase del registro.
        for (const l of t.room.game!.log) expect(describeEntry(l), l.text).not.toBeUndefined();
        for (const x of ['imita', 'interroga', 'medium scopre', 'torna in vita']) if (t.room.game!.log.some((l) => l.text.includes(x))) used.add(x);
      }
      if (extras.includes('medium')) expect([...used].sort()).toEqual(['imita', 'interroga', 'medium scopre', 'torna in vita']);
    });
  }

  it('non chiudono la discussione finché le persone vive non sono pronte', () => {
    const { t, send, join } = table(5);
    const a = join('Anna');
    send(a, { t: 'config', config: { mode: 'auto' } });
    send(a, { t: 'bots', fill: true });
    send(a, { t: 'start' });
    t.room.game = { ...t.room.game!, phase: 'giorno', day: { step: 'discussione', round: 1, candidates: null, lastTally: null, eliminated: null, finalTie: false } };
    t.room = sync(t.room, t.now, t.rand);
    expect(t.room.botMove).toBeNull();
    send(a, { t: 'readyToVote' });
    expect(t.room.botMove?.key).toContain('discussione');
    t.room = tick(t.room, t.room.botMove!.at, t.rand);
    expect(t.room.game!.day!.step).toBe('voto');
  });
});

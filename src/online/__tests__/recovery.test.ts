import { describe, expect, it } from 'vitest';
import type { ClientMsg } from '../protocol';
import { handle, newRoom, nextWake, setOnline, sync, tick, viewFor } from '../room';

function table(manual = false, relaxed = false) {
  const rand = () => 0.38;
  const t = { room: newRoom('TEST'), now: 100_000 };
  const send = (id: string | null, msg: ClientMsg) => {
    const out = handle(t.room, id, msg, t.now, rand);
    t.room = out.room;
    return out;
  };
  const ok = (id: string | null, msg: ClientMsg) => {
    const out = send(id, msg);
    expect(out.error, msg.t).toBeUndefined();
    return out.memberId!;
  };
  const enter = (i: number) => ok(null, { t: 'join', name: 'Nome ' + i, token: 'token-rec-' + i });
  const ids = Array.from({ length: manual ? 11 : 10 }, (_, i) => enter(i));
  const host = ids[0];
  const advance = () => {
    const at = nextWake(t.room);
    if (at == null) throw new Error('Partita bloccata');
    t.now = Math.max(at, t.now);
    t.room = tick(t.room, t.now, rand);
  };
  const disconnect = (id: string) => { t.room = setOnline(t.room, id, false, t.now, rand); };
  const view = (id: string) => viewFor(t.room, id, t.now);
  const resync = () => { t.room = sync(t.room, t.now, rand); };
  ok(host, { t: 'config', config: { mode: manual ? 'remoto' : 'auto', relaxed, antiStall: true, extras: ['lupetto'] } });
  if (manual) ok(host, { t: 'narrator', id: host });
  ok(host, { t: 'start' });
  return { t, ids, host, send, ok, advance, enter, disconnect, view, resync };
}

describe('Recupero della partita', () => {
  it('migra una stanza preesistente senza azzerare le scelte o perdere chi era già assente', () => {
    const { t, ids, ok, advance, enter } = table();
    advance();
    const vote = t.room.seat[ids[2]];
    ok(ids[1], { t: 'suspect', target: vote });
    const gameId = t.room.game!.id;
    delete t.room.config.antiStall;
    delete t.room.config.relaxed;
    delete t.room.pending.deadline;
    t.room.members[0].online = false;
    t.now += 3_600_000;
    enter(3);
    expect(t.room.game?.id).toBe(gameId);
    expect(t.room.members[0].offlineSince).toBe(t.now);
    expect(t.room.pending.suspects[t.room.seat[ids[1]]]).toBe(vote);
    expect(nextWake(t.room)).toBe(t.now + 30_000);
    advance();
    expect(t.room.game?.nightStep).toBe('lupi');
  });

  it('un sospetto mancante non blocca il tavolo e le scadenze notturne restano private', () => {
    const { t, ids, ok, advance, disconnect, view } = table();
    advance();
    const due = t.room.pending.deadline!.at;
    expect(due).toBe(t.room.pending.openAt! + 30_000);
    disconnect(ids[0]);
    for (const id of ids.slice(1)) ok(id, { t: 'suspect', target: null });
    expect(nextWake(t.room)).toBe(due);
    advance();
    expect(t.room.game!.nightStep).toBe('lupi');
    const wolves = ids.filter((id) => view(id).task?.k === 'wolves');
    expect(view(wolves[0]).game?.deadline).toBe(t.room.pending.openAt! + 90_000);
    expect(view(ids.find((id) => !wolves.includes(id))!).game?.deadline).toBeNull();
    const task = view(wolves[0]).task!;
    if (task.k !== 'wolves') throw new Error();
    const target = task.victims.find((x) => !x.reason)!.id;
    ok(wolves[0], { t: 'wolfPick', pick: { kind: 'uccidi', target } });
    advance();
    expect(t.room.game!.draft.wolves).toEqual({ kind: 'uccidi', target });
    expect(t.room.game!.nightStep).toBe('tenente');
    for (let i = 0; i < 10 && t.room.game!.phase === 'notte'; i++) advance();
    expect(t.room.game!.phase).toBe('mattina');
  });

  it('pausa e tempo doppio, anche quando si scollega chi ha creato la stanza', () => {
    const { t, host, ids, ok, advance, send, view, disconnect, enter } = table(false, true);
    advance();
    const due = t.room.pending.openAt! + 60_000;
    expect(nextWake(t.room)).toBe(due);
    expect(send(ids[1], { t: 'pause', paused: true }).error).toBeTruthy();
    ok(host, { t: 'pause', paused: true });
    expect(nextWake(t.room)).toBeNull();
    expect(send(host, { t: 'suspect', target: null }).error).toBeTruthy();
    disconnect(host);
    expect(view(ids[1]).me.manages).toBe(true);
    t.now += 85_000;
    ok(ids[1], { t: 'pause', paused: false });
    expect(nextWake(t.room)).toBe(due + 85_000);
    enter(0);
    expect(view(ids[1]).me.manages).toBe(false);
    for (const id of ids) disconnect(id);
    expect(nextWake(t.room)).toBeNull();
    t.now += 90_000;
    enter(0);
    expect(nextWake(t.room)).toBe(due + 175_000);
  });

  it('il bot temporaneo si ferma al rientro e non rivela i ruoli', () => {
    const { t, host, ids, ok, advance, send, disconnect, view, enter } = table();
    advance();
    const id = ids[1];
    const role = view(id).me.role;
    disconnect(id);
    expect(send(host, { t: 'substitute', id }).error).toBeTruthy();
    ok(host, { t: 'pause', paused: true });
    t.now += 60_000;
    ok(host, { t: 'substitute', id });
    ok(host, { t: 'pause', paused: false });
    expect(view(host).members[1].substitute).toBe(true);
    advance();
    expect(t.room.seat[id] in t.room.pending.suspects).toBe(true);
    expect(view(host).full).toBeNull();
    expect(enter(1)).toBe(id);
    expect(view(id).me.role).toBe(role);
    expect(view(host).members[1].substitute).toBeFalsy();
  });

  it('narratore umano assente e rientro senza cedere il suo posto', () => {
    const { t, ids, host, advance, disconnect, view, enter } = table(true);
    disconnect(host);
    expect(nextWake(t.room)).toBe(t.now + 60_000);
    advance();
    expect(view(ids[1]).game?.autoNarrating).toBe(true);
    advance();
    expect(t.room.game?.nightStep).toBe('sospetti');
    expect(view(ids[1]).full).toBeNull();
    enter(0);
    expect(view(host).me.narrator).toBe(true);
    expect(view(host).game?.autoNarrating).toBe(false);
    advance();
    expect(t.room.game?.nightStep).toBe('lupi');
  });

  it('prolungamento e discussione breve, voto e scadenza senza forzare eliminazioni', () => {
    const { t, host, ids, advance, ok, send, view, resync } = table();
    const g = t.room.game!;
    g.phase = 'giorno';
    g.day = { step: 'discussione', round: 1, candidates: null, lastTally: null, eliminated: null, finalTie: false };
    resync();
    const end = nextWake(t.room)!;
    expect(send(ids[1], { t: 'timer', action: 'add' }).error).toBeTruthy();
    ok(host, { t: 'timer', action: 'add' });
    expect(nextWake(t.room)).toBe(end + 60_000);
    advance();
    expect(t.room.game?.day?.step).toBe('voto');
    ok(host, { t: 'vote', target: null });
    expect(view(ids[1]).game?.players.filter((p) => p.voted)).toHaveLength(1);
    advance();
    expect(t.room.game?.day?.eliminated).toBeNull();
    t.room.quietCycles = 2;
    t.room.game!.day!.step = 'discussione';
    resync();
    expect(nextWake(t.room)).toBe(t.room.pending.openAt! + 60_000);
    expect(send(host, { t: 'timer', action: 'add' }).error).toBeTruthy();
  });

  it('interruzione a maggioranza assoluta, anche in pausa', () => {
    const { t, ids, host, ok, advance, send } = table();
    expect(send(ids[1], { t: 'endPoll' }).error).toBeTruthy();
    ok(host, { t: 'pause', paused: true });
    ok(host, { t: 'endPoll' });
    advance();
    expect(t.room.endPoll).toBeUndefined();
    ok(host, { t: 'endPoll' });
    for (const id of ids.slice(1, 5)) ok(id, { t: 'endVote', yes: true });
    expect(t.room.stage).toBe('gioco');
    ok(ids[5], { t: 'endVote', yes: true });
    expect(t.room.stage).toBe('lobby');
    expect(t.room.pausedAt).toBeUndefined();
  });

  it('solo le risposte entro il termine contano e i quattro scrutini delle monete hanno scadenze separate', () => {
    const { t, ids, ok, advance, send, resync } = table();
    for (let i = 0; i < 15 && t.room.game!.phase === 'notte'; i++) advance();
    const g = t.room.game!;
    expect(g.phase).toBe('mattina');
    g.coins = 2;
    resync();
    const alive = ids.filter((id) => g.players.some((p) => p.id === t.room.seat[id] && p.alive));
    const votes = Math.floor(alive.length / 2);
    for (let i = 0; i < votes; i++) ok(alive[i], { t: 'coinPower', power: 'scudo' });
    ok(alive[votes], { t: 'coinPower', power: 'doppioVoto' });
    t.now = t.room.pending.deadline!.at;
    expect(send(alive.at(-1)!, { t: 'coinPower', power: 'scudo' }).error).toMatch(/scaduto/);
    expect(t.room.pending.coinPowerRunoff).toContain('scudo');
    expect(nextWake(t.room)).toBe(t.now + 45_000);
    for (let i = 0; i <= votes; i++) ok(alive[i], { t: 'coinPower', power: 'scudo' });
    advance();
    expect(t.room.pending.coinWinner).toBe('scudo');
    expect(nextWake(t.room)).toBe(t.now + 45_000);
    ok(alive[0], { t: 'coinTarget', target: t.room.seat[alive[0]] });
    ok(alive[1], { t: 'coinTarget', target: t.room.seat[alive[1]] });
    advance();
    expect(t.room.pending.coinTargetRunoff).toHaveLength(2);
    expect(nextWake(t.room)).toBe(t.now + 45_000);
    advance();
    expect(t.room.game?.morning?.coinDecision).toMatchObject({ kind: 'rimanda', reason: 'destinatario' });
  });

  it('un narratore umano rimane al comando dopo una scelta obbligatoria scaduta', () => {
    const { t, host, ok, advance } = table(true);
    ok(host, { t: 'next' });
    advance();
    advance();
    advance();
    expect(t.room.game?.nightStep).toBe('lupetto');
    expect(nextWake(t.room)).toBeNull();
    ok(host, { t: 'next' });
    expect(t.room.game?.nightStep).toBe('veggente');
  });
});

import { describe, expect, it } from 'vitest';
import type { ClientMsg } from '../protocol';
import { dropClaim, handle, isAbandoned, newRoom, nextWake, roomLife, setOnline, tick, viewFor } from '../room';

/** Una stanza con `n` persone (più il narratore, se è umano). */
function room(n = 10, mode: 'remoto' | 'auto' = 'auto') {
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
  const enter = (name: string, token = `token-${name}`) => ok(null, { t: 'join', name, token });
  const ids = Array.from({ length: mode === 'remoto' ? n + 1 : n }, (_, i) => enter(`Nome ${i}`));
  ok(ids[0], { t: 'config', config: { mode } });
  if (mode === 'remoto') ok(ids[0], { t: 'narrator', id: ids[1] });
  const away = (id: string) => { t.room = setOnline(t.room, id, false, t.now, rand); };
  const back = (id: string) => { t.room = setOnline(t.room, id, true, t.now, rand); };
  const advance = () => {
    t.now = Math.max(nextWake(t.room)!, t.now);
    t.room = tick(t.room, t.now, rand);
  };
  const view = (id: string) => viewFor(t.room, id, t.now);
  const member = (id: string) => t.room.members.find((m) => m.id === id);
  return { t, ids, send, ok, enter, away, back, advance, view, member };
}

describe('Sala: chi esce, chi viene tolto, chi non c’è', () => {
  it('il posto di chi è stato tolto non passa mai a un’altra persona', () => {
    const { ids, ok, enter, send, member } = room(3);
    ok(ids[0], { t: 'kick', id: ids[2] });
    const next = enter('Carla');
    expect(ids).not.toContain(next);
    expect(member(ids[2])).toBeUndefined();
    expect(send(ids[2], { t: 'readyToVote' }).error).toBe('Non sei in questa stanza.');
  });

  it('se chi ha creato la stanza esce, la gestione passa a un’altra persona', () => {
    const { t, ids, ok, view } = room(10);
    ok(ids[0], { t: 'leave' });
    expect(t.room.members.map((m) => m.id)).toEqual(ids.slice(1));
    expect(view(ids[1]).me).toMatchObject({ host: true, manages: true });
    ok(ids[1], { t: 'config', config: { minutes: 5 } });
  });

  it('se chi ha creato la stanza si scollega, la gestisce un altro finché non torna', () => {
    const { ids, ok, send, away, back, view } = room(11);
    away(ids[0]);
    expect(view(ids[1]).me).toMatchObject({ host: false, manages: true });
    ok(ids[1], { t: 'config', config: { minutes: 4 } });
    back(ids[0]);
    expect(send(ids[1], { t: 'config', config: { minutes: 6 } }).error).toMatch(/gestisce/);
    ok(ids[0], { t: 'config', config: { minutes: 6 } });
  });

  it('uscita l’ultima persona la stanza resta vuota, senza giocatori di prova', () => {
    const { t, ids, ok, enter, view } = room(1);
    ok(ids[0], { t: 'bots', fill: true });
    ok(ids[0], { t: 'leave' });
    expect(t.room).toMatchObject({ members: [], hostId: null });
    expect(view(enter('Nuova')).me.host).toBe(true);
  });

  it('le carte non vanno a chi è scollegato, se non lo si decide', () => {
    const { t, ids, ok, send, away } = room(11);
    away(ids[4]);
    expect(send(ids[0], { t: 'start' }).error).toBe('Nome 4 non è in linea.');
    expect(t.room.stage).toBe('lobby');
    ok(ids[0], { t: 'start', away: 'togli' });
    expect(t.room.members).toHaveLength(10);
    expect(t.room.seat[ids[4]]).toBeUndefined();
  });

  it('se senza gli scollegati non si è abbastanza, nessuno viene tolto', () => {
    const { t, ids, ok, send, away } = room(3);
    away(ids[2]);
    expect(send(ids[0], { t: 'start', away: 'togli' }).error).toMatch(/almeno 3/);
    expect(t.room.members).toHaveLength(3);
    ok(ids[0], { t: 'start', away: 'tieni' });
    expect(t.room.seat[ids[2]]).toBeTruthy();
  });

  it('una connessione non può far entrare più persone', () => {
    const { t, ids, send } = room(2);
    expect(send(ids[1], { t: 'join', name: 'Finto', token: 'token-finto' }).error).toBeTruthy();
    expect(t.room.members).toHaveLength(2);
  });

  it('rifiuta impostazioni e nomi non validi senza rompere la stanza', () => {
    const { t, ids, send } = room(2);
    const bad = (config: unknown) => send(ids[0], { t: 'config', config } as ClientMsg).error;
    expect(bad({ wolves: 'abc' })).toBeTruthy();
    expect(bad({ minutes: 'x' })).toBeTruthy();
    expect(bad({ extras: 'x', altro: 1 })).toBeUndefined();
    expect(t.room.config).toEqual({ mode: 'auto', wolves: null, extras: [], universe: 'classico', coins: true, minutes: 3, relaxed: false, antiStall: false });
    for (const name of [7, '\u200B', '   ']) expect(send(null, { t: 'join', name, token: 'token-strano' } as ClientMsg).error).toBe('Scrivi il tuo nome.');
  });
});

describe('Al massimo 30 giocatori', () => {
  const knock = { t: 'join', name: 'Di troppo', token: 'token-di-troppo' } as const;

  it('con una persona che narra si entra in 31, e si gioca in 30', () => {
    const { t, ids, ok, send } = room(30, 'remoto');
    expect(send(null, knock).error).toMatch(/piena: si gioca al massimo in 30/);
    // Chi è già al tavolo rientra sempre.
    expect(send(null, { t: 'join', name: 'Nome 7', token: 'token-Nome 7' }).memberId).toBe(ids[7]);
    ok(ids[0], { t: 'start' });
    expect(t.room.game!.players).toHaveLength(30);
  });

  it('con il narratore automatico si entra in 30', () => {
    const { t, ids, ok, send } = room(30);
    expect(send(null, knock).error).toMatch(/piena/);
    ok(ids[0], { t: 'start' });
    expect(t.room.game!.players).toHaveLength(30);
  });

  it('se in 31 si toglie chi narra, prima di iniziare qualcuno deve uscire', () => {
    const { ids, ok, send, view } = room(30, 'remoto');
    ok(ids[0], { t: 'config', config: { mode: 'auto' } });
    expect(view(ids[0]).startBlock).toBe('Si gioca al massimo in 30 (ora 31).');
    expect(send(ids[0], { t: 'start' }).error).toMatch(/massimo in 30/);
    ok(ids[30], { t: 'leave' });
    ok(ids[0], { t: 'start' });
  });
});

describe('Uscita a partita in corso', () => {
  it('un bot gioca al posto di chi esce, che può rientrare dallo stesso telefono', () => {
    const { t, ids, ok, advance, view, member } = room(10);
    ok(ids[0], { t: 'start' });
    advance();
    ok(ids[3], { t: 'leave' });
    expect(member(ids[3])).toMatchObject({ online: false, left: true, substitute: true });
    expect(view(ids[0]).notice!.text).toMatch(/Nome 3 ha lasciato la partita: un bot gioca al suo posto/);
    // Il bot indica subito, senza far aspettare la scadenza.
    const due = t.room.pending.deadline!.at;
    advance();
    expect(t.now).toBeLessThan(due);
    expect(t.room.pending.suspects).toHaveProperty(t.room.seat[ids[3]]);
    ok(null, { t: 'join', name: 'Nome 3', token: 'token-Nome 3' });
    expect(member(ids[3])).toMatchObject({ online: true });
    expect(member(ids[3])!.left).toBeUndefined();
    expect(view(ids[3]).me.role).toBeTruthy();
  });

  it('se esce chi narra continua subito il narratore automatico', () => {
    const { t, ids, ok, view } = room(10, 'remoto');
    ok(ids[0], { t: 'start' });
    ok(ids[1], { t: 'leave' });
    expect(t.room.narratorAway).toBe(true);
    expect(view(ids[0]).game!.autoNarrating).toBe(true);
  });

  it('chi ha lasciato non conta per interrompere e non torna in sala', () => {
    const { t, ids, ok, view } = room(10);
    ok(ids[0], { t: 'start' });
    for (const id of ids.slice(0, 7)) ok(id, { t: 'leave' });
    expect(view(ids[7]).me.manages).toBe(true);
    ok(ids[7], { t: 'endPoll' });
    expect(view(ids[8]).game!.endPoll!.required).toBe(2);
    ok(ids[8], { t: 'endVote', yes: true });
    expect(t.room.stage).toBe('lobby');
    expect(t.room.members.map((m) => m.id)).toEqual(ids.slice(7));
    expect(t.room.hostId).toBe(ids[7]);
  });

  it('se escono tutti la partita resta in pausa', () => {
    const { t, ids, ok } = room(10);
    ok(ids[0], { t: 'start' });
    for (const id of ids) ok(id, { t: 'leave' });
    expect(t.room.pausedAt).toBe(t.now);
    expect(nextWake(t.room)).toBeNull();
  });
});

describe('Stanze senza nessuno', () => {
  const HOUR = 3_600_000;

  it('in sala la stanza è abbandonata quando esce l’ultima persona, anche se restano i giocatori di prova', () => {
    const { t, ids, ok } = room(2);
    ok(ids[0], { t: 'bots', fill: true });
    ok(ids[0], { t: 'leave' });
    expect(isAbandoned(t.room)).toBe(false);
    ok(ids[1], { t: 'leave' });
    expect(isAbandoned(t.room)).toBe(true);
  });

  it('a partita in corso è abbandonata solo se sono usciti tutti, narratore compreso', () => {
    const { t, ids, ok } = room(10, 'remoto');
    ok(ids[0], { t: 'start' });
    for (const id of ids.filter((x) => x !== ids[1])) ok(id, { t: 'leave' });
    expect(isAbandoned(t.room)).toBe(false);
    ok(ids[1], { t: 'leave' });
    expect(isAbandoned(t.room)).toBe(true);
  });

  it('chi si scollega senza uscire ha dodici ore per tornare', () => {
    const { t, ids, ok, away, back } = room(10);
    ok(ids[0], { t: 'start' });
    for (const id of ids.slice(1)) ok(id, { t: 'leave' });
    away(ids[0]);
    expect([isAbandoned(t.room), roomLife(t.room)]).toEqual([false, 12 * HOUR]);
    back(ids[0]);
    ok(ids[0], { t: 'leave' });
    expect([isAbandoned(t.room), roomLife(t.room)]).toEqual([true, HOUR]);
  });
});

describe('Rientro da un altro dispositivo', () => {
  const ask = { t: 'join', name: 'Nome 3', token: 'token-altro-telefono', back: true } as const;

  it('in sala non ci sono segreti: si rientra subito', () => {
    const { ids, away, send } = room(10);
    away(ids[3]);
    expect(send(null, ask).memberId).toBe(ids[3]);
  });

  it('se la richiesta è rifiutata, o torna il telefono di prima, il posto non cambia', () => {
    const { t, ids, ok, away, send, member } = room(10);
    ok(ids[0], { t: 'start' });
    away(ids[3]);
    expect(send(null, ask).waiting).toBe(true);
    ok(ids[0], { t: 'admit', id: ids[3], yes: false });
    expect(t.room.claims).toEqual([]);
    expect(member(ids[3])!.token).toBe('token-Nome 3');
    send(null, ask);
    ok(null, { t: 'join', name: 'Nome 3', token: 'token-Nome 3' });
    expect(t.room.claims).toEqual([]);
    expect(send(ids[0], { t: 'admit', id: ids[3], yes: true }).error).toMatch(/non c’è più/);
    expect(member(ids[3])!.token).toBe('token-Nome 3');
  });

  it('chi chiede e poi chiude la pagina ritira la richiesta', () => {
    const { t, ids, ok, away, send } = room(10);
    ok(ids[0], { t: 'start' });
    away(ids[3]);
    send(null, ask);
    t.room = dropClaim(t.room, ask.token);
    expect(t.room.claims).toEqual([]);
  });

  it('chi gioca da solo con i giocatori di prova rientra senza conferme', () => {
    const { ids, ok, away, send } = room(1);
    ok(ids[0], { t: 'bots', fill: true });
    ok(ids[0], { t: 'start' });
    away(ids[0]);
    expect(send(null, { ...ask, name: 'Nome 0' }).memberId).toBe(ids[0]);
  });
});

it('solo l’host può chiudere la stanza, anche durante una partita', () => {
  const { ids: [host, narrator, player], send, ok, away, view } = room(10, 'remoto');
  const close = { t: 'closeRoom' } as const;
  expect(send(host, close).closeRoom).toBe(true);
  ok(host, { t: 'start' });
  expect(send(host, close).closeRoom).toBe(true);
  away(host);
  expect(view(narrator).me.manages).toBe(true);
  for (const id of [narrator, player]) {
    expect(send(id, close).error).toMatch(/host/);
    expect(send(id, close).closeRoom).toBeUndefined();
  }
  ok(narrator, { t: 'restart', to: 'sala' });
  expect(view(player).stage).toBe('lobby');
});

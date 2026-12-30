import { describe, expect, it } from 'vitest';
import type { ClientMsg } from '../protocol';
import { validateAction } from '../../logic';
import { dropClaim, handle, newRoom, nextWake, roomLife, setOnline, tick, viewFor } from '../room';

/** Una stanza con `n` persone (più chi narra, al tavolo). */
function room(n = 10, mode: 'auto' | 'tavolo' = 'auto') {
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
  const ids = [enter('Nome 0')];
  // Il trentunesimo entra solo se una persona narra.
  ok(ids[0], { t: 'config', config: { mode } });
  while (ids.length < (mode === 'tavolo' ? n + 1 : n)) ids.push(enter(`Nome ${ids.length}`));
  if (mode === 'tavolo') ok(ids[0], { t: 'narrator', id: ids[1] });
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

  it('da soli non si esce, né in sala né in partita: il posto resta', () => {
    const { t, ids, ok, send, view } = room(10);
    const before = t.room;
    for (const id of ids) expect(send(id, { t: 'leave' }).error).toMatch(/non si esce da soli/);
    expect(t.room).toBe(before);
    ok(ids[0], { t: 'start' });
    const going = t.room;
    for (const id of ids) expect(send(id, { t: 'leave' }).error).toMatch(/non si esce da soli/);
    expect(t.room).toBe(going);
    expect(view(ids[3]).me.role).toBeTruthy();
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

  it('in sala toglie le persone chi la gestisce, o chi narrerà', () => {
    const { ids, send, ok, member } = room(4, 'tavolo');
    const [host, narrator, a, b, c] = ids;
    expect(send(a, { t: 'kick', id: b }).error).toBeTruthy();
    expect(send(narrator, { t: 'kick', id: narrator }).error).toMatch(/da solo/);
    ok(narrator, { t: 'kick', id: b });
    ok(host, { t: 'kick', id: c });
    expect([member(b), member(c)]).toEqual([undefined, undefined]);
    expect(send(host, { t: 'kick', id: c }).error).toMatch(/non è più nella stanza/);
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
    // La falsa traccia si toglie e si rimette; chi non la nomina gioca come sempre.
    expect(bad({ falseTrail: false })).toBeUndefined();
    expect(t.room.config.falseTrail).toBe(false);
    expect(bad({ minutes: 4 })).toBeUndefined();
    expect(t.room.config.falseTrail).toBe(false);
    expect(bad({ falseTrail: true })).toBeUndefined();
    expect(t.room.config.falseTrail).toBeUndefined();
    for (const name of [7, '\u200B', '   ']) expect(send(null, { t: 'join', name, token: 'token-strano' } as ClientMsg).error).toBe('Scrivi il tuo nome.');
  });
});

describe('Al massimo 30 giocatori', () => {
  const knock = { t: 'join', name: 'Di troppo', token: 'token-di-troppo' } as const;

  it('con una persona che narra si entra in 31, e si gioca in 30', () => {
    const { t, ids, ok, send } = room(30, 'tavolo');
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
    const { ids, ok, send, view } = room(30, 'tavolo');
    ok(ids[0], { t: 'config', config: { mode: 'auto' } });
    expect(view(ids[0]).startBlock).toBe('Si gioca al massimo in 30 (ora 31).');
    expect(send(ids[0], { t: 'start' }).error).toMatch(/massimo in 30/);
    ok(ids[0], { t: 'kick', id: ids[30] });
    ok(ids[0], { t: 'start' });
  });
});

describe('Espulsione con il Narratore Automatico', () => {
  it('un bot prende la carta di chi viene espulso, e la partita non si ferma', () => {
    const { t, ids, ok, send, advance, view, member } = room(10);
    ok(ids[0], { t: 'start' });
    advance();
    const pid = t.room.seat[ids[3]];
    const before = t.room.game;
    ok(ids[0], { t: 'kick', id: ids[3] });
    expect(member(ids[3])).toBeUndefined();
    expect(t.room.game).toEqual(before);
    const bot = t.room.members.find((m) => m.standIn)!;
    expect(bot).toMatchObject({ name: 'Nome 3 (bot)', bot: true, online: true });
    expect(ids).not.toContain(bot.id);
    expect(t.room.seat).toMatchObject({ [bot.id]: pid });
    expect(t.room.seat[ids[3]]).toBeUndefined();
    expect(view(ids[1]).notice!.text).toBe('Nome 3 non è più in partita: un bot gioca al suo posto.');
    // Il bot indica subito, senza far aspettare la scadenza.
    const due = t.room.pending.deadline!.at;
    advance();
    expect(t.now).toBeLessThan(due);
    expect(t.room.pending.suspects).toHaveProperty(pid);
    // Chi è stato espulso non rientra né manda più mosse, e il bot non si espelle.
    expect(send(null, { t: 'join', name: 'Nome 3', token: 'token-Nome 3' }).error).toBeTruthy();
    expect(send(ids[3], { t: 'suspect', target: null }).error).toBe('Non sei in questa stanza.');
    expect(send(ids[0], { t: 'kick', id: bot.id }).error).toMatch(/già un bot/);
  });

  it('la partita arriva in fondo da sola, e in sala i sostituti non restano', () => {
    const { t, ids, ok, advance, enter } = room(8);
    ok(ids[0], { t: 'start' });
    for (const id of ids.slice(1)) ok(ids[0], { t: 'kick', id });
    // Anche l'host tace: ai suoi turni pensa la scadenza.
    for (let i = 0; i < 4000 && t.room.game!.phase !== 'fine'; i++) advance();
    expect(t.room.game!.phase).toBe('fine');
    expect(t.room.members.filter((m) => m.standIn)).toHaveLength(7);
    ok(ids[0], { t: 'lobby' });
    expect(t.room.members.map((m) => m.id)).toEqual([ids[0]]);
    enter('Nome 3');
    expect(t.room.members).toHaveLength(2);
  });

  it('chi gestisce solo per un momento non espelle e non termina; l’host sì, anche in pausa', () => {
    const { t, ids, ok, send, away, back, view } = room(10);
    ok(ids[0], { t: 'start' });
    expect(view(ids[0]).me).toMatchObject({ canStop: true, canClose: true });
    away(ids[0]);
    expect(view(ids[1]).me).toMatchObject({ manages: true, canStop: false, canClose: false });
    for (const msg of [{ t: 'kick', id: ids[4] }, { t: 'restart', to: 'sala' }, { t: 'closeRoom' }] as const) {
      expect(send(ids[1], msg).error, msg.t).toBeTruthy();
      expect(send(ids[5], msg).error, msg.t).toBeTruthy();
    }
    back(ids[0]);
    ok(ids[0], { t: 'pause', paused: true });
    ok(ids[0], { t: 'kick', id: ids[4] });
    expect(t.room.pausedAt).toBeDefined();
    ok(ids[0], { t: 'restart', to: 'sala' });
    expect(view(ids[1])).toMatchObject({ stage: 'lobby', notice: { text: 'Nome 0 ha terminato la partita.' } });
    expect(t.room.members).toHaveLength(9);
  });

  it('se senza chi è stato espulso la maggioranza c’è già, l’interruzione passa', () => {
    const { t, ids, ok } = room(4);
    ok(ids[0], { t: 'start' });
    ok(ids[0], { t: 'endPoll' });
    ok(ids[1], { t: 'endVote', yes: true });
    expect(t.room.stage).toBe('gioco');
    ok(ids[0], { t: 'kick', id: ids[2] });
    expect(t.room.stage).toBe('lobby');
  });

  it('nuove carte a partita in corso non le dà nessuno', () => {
    const { t, ids, ok, send } = room(10);
    ok(ids[0], { t: 'start' });
    const { id } = t.room.game!;
    expect(send(ids[0], { t: 'restart', to: 'carte' } as unknown as ClientMsg).error).toMatch(/Non puoi/);
    expect(t.room.game!.id).toBe(id);
  });
});

describe('Espulsione con il Narratore al Tavolo', () => {
  const step = (r: ReturnType<typeof room>, narrator: string, action: Extract<ClientMsg, { t: 'table' }>['action']) =>
    r.send(narrator, { t: 'table', action, seq: r.view(narrator).table!.seq });

  it('la persona lascia la partita e la stanza, e non si annulla', () => {
    const r = room(8, 'tavolo');
    const { t, ids: [host, narrator, a, b], ok, send, view, member } = r;
    ok(host, { t: 'start' });
    expect(step(r, narrator, { type: 'NEXT' }).error).toBeUndefined();
    const pid = t.room.seat[a];
    // Solo chi narra, e solo dal suo comando: la mossa da sola lascerebbe la persona nella stanza.
    expect(send(host, { t: 'kick', id: a }).error).toBeTruthy();
    expect(step(r, narrator, { type: 'EXPEL', target: pid }).error).toBeTruthy();
    expect(t.room.game!.players.every((p) => p.alive)).toBe(true);
    ok(narrator, { t: 'kick', id: a });
    expect(member(a)).toBeUndefined();
    expect(t.room.members.some((m) => m.bot)).toBe(false);
    expect(t.room.game!.players.find((p) => p.id === pid)).toMatchObject({ alive: false, gone: true });
    expect(view(narrator).table!.undo).toBe(0);
    expect(step(r, narrator, { type: 'UNDO' }).error).toBeTruthy();
    // Sui telefoni si legge il nome, mai il ruolo.
    const seen = view(b);
    expect(seen.notice!.text).toBe('Nome 2 non è più in partita.');
    expect(seen.game!.choices!.at(-1)).toMatchObject({ label: 'Tolto dalla partita', text: 'Nome 2' });
    expect(seen.game!.players.find((p) => p.id === pid)!.role).toBeUndefined();
    expect(send(null, { t: 'join', name: 'Nome 2', token: 'token-Nome 2' }).error).toBeTruthy();
    expect(validateAction(t.room.game!, { type: 'EXPEL', target: pid })).toMatch(/già fuori/);
  });

  it('chi narra può espellere anche l’host: la stanza passa a chi narra', () => {
    const { t, ids: [host, narrator], ok, view } = room(8, 'tavolo');
    ok(host, { t: 'start' });
    ok(narrator, { t: 'kick', id: host });
    expect(t.room.hostId).toBe(narrator);
    expect(view(narrator).me).toMatchObject({ host: true, narrator: true, canStop: true, canClose: true });
  });
});

describe('Stanze senza nessuno', () => {
  const HOUR = 3_600_000;

  it('chi si scollega ha dodici ore per tornare; una stanza dove non è mai entrato nessuno dura un’ora', () => {
    const { t, ids, ok, away } = room(10);
    expect(roomLife(newRoom('VUOTA'))).toBe(HOUR);
    ok(ids[0], { t: 'start' });
    for (const id of ids) away(id);
    expect(t.room.pausedAt).toBe(t.now);
    expect(nextWake(t.room)).toBeNull();
    expect(roomLife(t.room)).toBe(12 * HOUR);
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

it('chiudono la stanza l’host e chi narra, anche durante una partita', () => {
  const { ids: [host, narrator, player], send, ok, away, view } = room(10, 'tavolo');
  const close = { t: 'closeRoom' } as const;
  expect(send(host, close).closeRoom).toBe(true);
  ok(host, { t: 'start' });
  for (const id of [host, narrator]) expect(send(id, close).closeRoom).toBe(true);
  away(host);
  expect(send(narrator, close).closeRoom).toBe(true);
  expect(send(player, close).error).toMatch(/host/);
  expect(send(player, close).closeRoom).toBeUndefined();
  expect(view(player).me).toMatchObject({ canStop: false, canClose: false });
  ok(narrator, { t: 'restart', to: 'sala' });
  expect(view(player).stage).toBe('lobby');
});

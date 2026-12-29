import { describe, expect, it } from 'vitest';
import { alivePlayers, dayMajority, EXTRA_ROLES, playersWithRole, type ExtraRole, type GameState, type Role } from '../../logic';
import type { Choice, ClientMsg, NarratorMode, RoomView } from '../protocol';
import { handle, isOldDuplicate, newRoom, nextWake, setOnline, sync, tick, turnOf, viewFor, type Room } from '../room';

/** Una stanza di persone vere: ognuna manda le scelte con il momento che ha davanti, come fa l'app. */
function table(mode: NarratorMode, { players = 8, extras = [] as ExtraRole[], seed = 5 } = {}) {
  let s = seed;
  const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const t = {
    room: newRoom('DOPPI') as Room,
    now: 1000,
    send(id: string | null, msg: ClientMsg) {
      const before = t.room;
      const out = handle(before, id, msg, t.now, rand);
      t.room = out.room;
      return { ...out, ignored: !out.error && out.room === before };
    },
    get g() {
      return t.room.game!;
    },
    set(patch: Partial<GameState>) {
      t.room = sync({ ...structuredClone(t.room), game: { ...t.g, ...patch } }, t.now, rand);
      t.now = Math.max(t.now, t.room.pending.openAt ?? 0);
    },
    vote(over: Partial<NonNullable<GameState['day']>> = {}) {
      t.set({ phase: 'giorno', day: { step: 'voto', round: 1, candidates: null, lastTally: null, eliminated: null, finalTie: false, ...over } });
    },
    tick() {
      t.now = Math.max(t.now, nextWake(t.room)!);
      t.room = tick(t.room, t.now, rand);
    },
    online(id: string, on: boolean) {
      t.room = setOnline(t.room, id, on, t.now, rand);
    },
    seat: (pid: string) => Object.keys(t.room.seat).find((m) => t.room.seat[m] === pid)!,
    view: (pid: string) => viewFor(t.room, t.seat(pid), t.now),
    /** Il messaggio come parte dal telefono in questo momento. */
    now_: (msg: ClientMsg): ClientMsg => ({ ...msg, turn: turnOf(t.room) }),
    as: (pid: string, msg: ClientMsg) => t.send(t.seat(pid), msg),
    who: (role: Role, n = 0) => playersWithRole(t.g, role)[n].id,
    alive: () => alivePlayers(t.g).map((p) => p.id),
  };
  const ids = Array.from({ length: players + (mode === 'auto' ? 0 : 1) }, (_, i) => t.send(null, { t: 'join', name: `Nome ${i}`, token: `token-${i}-xxxx` }).memberId!);
  t.send(ids[0], { t: 'config', config: { mode, extras } });
  if (mode !== 'auto') t.send(ids[0], { t: 'narrator', id: ids[0] });
  expect(t.send(ids[0], { t: 'start' }).error).toBeUndefined();
  return { ...t, t, ids, narrator: ids[0] };
}

describe('voti doppi e in ritardo', () => {
  it('ogni scrutinio ha un nome suo, uguale per tutti e senza segreti', () => {
    const { t, ids } = table('remoto', { extras: ['gufo'] });
    t.vote();
    const turns = new Set(ids.map((id) => viewFor(t.room, id, t.now).game!.turn));
    expect(turns).toEqual(new Set([turnOf(t.room)]));
    const seen = [turnOf(t.room)];
    const [a, b] = t.alive();
    t.vote({ round: 2, candidates: [a, b] });
    seen.push(turnOf(t.room));
    t.set({ night: 2, day: { ...t.g.day!, round: 1, candidates: null } });
    seen.push(turnOf(t.room));
    t.set({ id: 'altra-partita' });
    seen.push(turnOf(t.room));
    expect(new Set(seen).size).toBe(4);
  });

  it('l’ultimo voto, toccato due o tre volte, non vale anche al ballottaggio', () => {
    for (const mode of ['remoto', 'auto'] as const) {
      const { t } = table(mode);
      t.vote();
      const voters = t.alive();
      const [a, b] = voters;
      // Parità: metà vota a, metà b. L'ultimo a votare chiude lo scrutinio.
      const target = (i: number) => (i === 0 ? b : i === 1 ? a : i % 2 ? a : b);
      const msgs = voters.map((pid, i) => ({ pid, msg: t.now_({ t: 'vote', target: target(i) }) }));
      for (const { pid, msg } of msgs) expect(t.as(pid, msg).error).toBeUndefined();
      expect(t.g.day).toMatchObject({ step: 'voto', round: 2 });
      const last = msgs.at(-1)!;
      for (let i = 0; i < 2; i++) {
        const again = t.as(last.pid, last.msg);
        expect(again).toMatchObject({ ignored: true });
        expect(again.error).toBeUndefined();
      }
      // Anche i doppioni di tutti gli altri, arrivati in ritardo.
      for (const { pid, msg } of msgs) expect(t.as(pid, msg).ignored).toBe(true);
      expect(t.room.pending.votes).toEqual({});
      t.now = Math.max(t.now, t.room.pending.openAt ?? 0);
      expect(t.view(last.pid).task).toMatchObject({ k: 'vote', mine: undefined, votes: 0, round: 2 });
      // Al ballottaggio si vota davvero, e ognuno conta una volta.
      for (const [i, pid] of voters.entries()) expect(t.as(pid, t.now_({ t: 'vote', target: pid === a ? b : a })).error, `${i}`).toBeUndefined();
      expect(t.g.day).toMatchObject({ step: 'esito', eliminated: a });
      expect(t.g.day!.lastTally).toEqual({ [a]: voters.length - 1, [b]: 1 });
    }
  });

  it('un’astensione ripetuta non diventa un’astensione al ballottaggio', () => {
    const { t } = table('remoto');
    t.vote();
    const voters = t.alive();
    const [a, b] = voters;
    const msgs = voters.map((pid, i) => ({ pid, msg: t.now_({ t: 'vote', target: i === 0 ? b : i === 1 ? a : null }) }));
    for (const { pid, msg } of msgs) t.as(pid, msg);
    expect(t.g.day!.round).toBe(2);
    expect(t.as(msgs.at(-1)!.pid, msgs.at(-1)!.msg).ignored).toBe(true);
    expect(t.room.pending.votes).toEqual({});
  });

  it('finché lo scrutinio è aperto si può cambiare idea, e vale l’ultima scelta', () => {
    const { t } = table('remoto');
    t.vote();
    const [me, a, b] = t.alive();
    for (const target of [a, b, null, b]) expect(t.as(me, t.now_({ t: 'vote', target })).error).toBeUndefined();
    expect(t.room.pending.votes).toEqual({ [me]: b });
    expect(t.view(me).task).toMatchObject({ mine: b, votes: 1 });
    // Lo stesso voto due volte conta una volta sola.
    t.as(me, t.now_({ t: 'vote', target: b }));
    expect(t.view(me).task).toMatchObject({ votes: 1 });
  });

  it('doppio voto e truccavoti contano una volta per scrutinio, anche con i messaggi ripetuti', () => {
    const { t } = table('remoto', { players: 10, extras: ['truccavoti'] });
    const [a, b, c] = t.alive();
    t.set({ doubleVote: c, rigged: [a, b] } as Partial<GameState>);
    t.vote();
    const voters = t.alive();
    const twice = (target: (pid: string, i: number) => string | null) => {
      const sent = voters.map((pid, i) => ({ pid, msg: t.now_({ t: 'vote', target: target(pid, i) }) }));
      for (const x of [...sent.flatMap((m) => [m, m]), ...sent]) expect(t.as(x.pid, x.msg).error).toBeUndefined();
    };
    // Tre voti ad a (uno vale doppio) e due a b: nessuno ha la maggioranza assoluta.
    twice((pid, i) => (pid === a ? b : pid === b || pid === c ? a : i === 3 ? b : null));
    expect(t.g.day).toMatchObject({ step: 'voto', round: 2, lastTally: { [a]: 3, [b]: 2 } });
    expect(t.room.pending.votes).toEqual({});
    twice((pid) => (pid === a ? b : a));
    expect(t.g.day).toMatchObject({ step: 'esito', round: 2, lastTally: { [a]: voters.length, [b]: 1 }, eliminated: b });
    expect([...t.g.day!.swapped!].sort()).toEqual([a, b].sort());
  });

  it('chi si ricollega durante lo scrutinio ritrova il suo voto, e quello partito prima della caduta non rientra al ballottaggio', () => {
    const { t } = table('auto');
    t.vote();
    const voters = t.alive();
    const [a, b] = voters;
    const mine = voters.at(-1)!;
    const seat = t.seat(mine);
    const old = t.now_({ t: 'vote', target: a });
    expect(t.as(mine, old).error).toBeUndefined();
    t.online(seat, false);
    t.send(null, { t: 'join', name: 'Nome', token: t.room.members.find((m) => m.id === seat)!.token });
    expect(t.view(mine).task).toMatchObject({ k: 'vote', mine: a });
    for (const [i, pid] of voters.slice(0, -1).entries()) t.as(pid, t.now_({ t: 'vote', target: i === 0 ? b : i === 1 ? a : i % 2 ? a : b }));
    expect(t.g.day).toMatchObject({ step: 'voto', round: 2 });
    expect(t.as(mine, old).ignored).toBe(true);
    expect(t.room.pending.votes).toEqual({});
  });

  it('trenta persone votano insieme e ogni messaggio arriva tre volte: i conti tornano', () => {
    const { t } = table('remoto', { players: 30 });
    t.vote();
    const voters = t.alive();
    expect(voters).toHaveLength(30);
    const [a, b] = voters;
    const msgs = voters.map((pid, i) => ({ pid, msg: t.now_({ t: 'vote', target: i === 0 ? b : i === 1 ? a : i % 2 ? a : b }) }));
    for (const x of [...msgs, ...msgs, ...msgs]) expect(t.as(x.pid, x.msg).error).toBeUndefined();
    expect(t.g.day).toMatchObject({ step: 'voto', round: 2 });
    expect([...t.g.day!.candidates!].sort()).toEqual([a, b].sort());
    expect(t.room.pending.votes).toEqual({});
    const second = voters.map((pid, i) => ({ pid, msg: t.now_({ t: 'vote', target: pid === a ? b : pid === b ? a : i < 20 ? a : null }) }));
    for (const x of [...second, ...second, ...msgs]) expect(t.as(x.pid, x.msg).error).toBeUndefined();
    expect(t.g.day).toMatchObject({ step: 'esito', eliminated: a });
    expect(t.g.day!.lastTally).toEqual({ [a]: 19, [b]: 1 });
    expect(dayMajority(t.g)).toBeLessThanOrEqual(19);
  });

  it('le app di prima, senza il nome dello scrutinio, votano come sempre; il doppione appena comincia il ballottaggio si riconosce', () => {
    for (const mode of ['remoto', 'auto'] as const) {
      const { t } = table(mode);
      t.vote();
      const voters = t.alive();
      const [a, b] = voters;
      const msg = (i: number): ClientMsg => ({ t: 'vote', target: i === 0 ? b : i === 1 ? a : i % 2 ? a : b });
      for (const [i, pid] of voters.entries()) {
        expect(isOldDuplicate(t.room, msg(i), t.now)).toBe(false);
        expect(t.as(pid, msg(i)).error).toBeUndefined();
      }
      expect(t.g.day!.round).toBe(2);
      expect(isOldDuplicate(t.room, msg(voters.length - 1), t.now + 300)).toBe(true);
      // Chi dice lo scrutinio non passa da qui, e dopo il primo secondo si vota.
      expect(isOldDuplicate(t.room, t.now_(msg(2)), t.now + 300)).toBe(false);
      expect(isOldDuplicate(t.room, msg(2), t.now + 1000)).toBe(false);
    }
  });
});

describe('monete: scelte doppie', () => {
  function coins(mode: NarratorMode) {
    const x = table(mode, { players: 9 });
    x.t.set({ phase: 'mattina', coins: 2, morning: { ...x.t.g.morning, dead: null, coinDecision: null } } as unknown as Partial<GameState>);
    return x;
  }
  it('potere, suo ballottaggio, destinatario e suo ballottaggio sono quattro momenti diversi', () => {
    for (const mode of ['remoto', 'auto'] as const) {
      const { t } = coins(mode);
      const voters = t.alive();
      if (t.view(voters[2]).task?.k !== 'coinPower') throw new Error('Le monete non sono in gioco');
      const seen = [turnOf(t.room)];
      const all = (msg: (i: number) => ClientMsg) => {
        const sent = voters.map((pid, i) => ({ pid, msg: t.now_(msg(i)) }));
        for (const x of sent) expect(t.as(x.pid, x.msg).error).toBeUndefined();
        seen.push(turnOf(t.room));
        // Il doppione dell'ultimo, e di tutti gli altri.
        for (const x of [sent.at(-1)!, ...sent]) expect(t.as(x.pid, x.msg).ignored).toBe(true);
        t.now = Math.max(t.now, t.room.pending.openAt ?? 0);
      };
      all((i) => ({ t: 'coinPower', power: (['doppioVoto', 'scudo', 'rimanda'] as const)[i % 3] }));
      expect(t.view(voters[0]).task).toMatchObject({ k: 'coinPower', mine: null, votes: 0 });
      expect(t.room.pending.coinPowerRunoff).toBeTruthy();
      const power = t.room.pending.coinPowerRunoff!.find((p) => p !== 'rimanda')!;
      all(() => ({ t: 'coinPower', power }));
      expect(t.view(voters[0]).task).toMatchObject({ k: 'coinTarget', mine: null, votes: 0, runoff: false });
      const free = (pid: string) => (t.view(pid).task as { choices: { id: string; reason: string | null }[] }).choices.filter((c) => !c.reason);
      const [a, b, c] = free(voters[0]).map((x) => x.id);
      all((i) => ({ t: 'coinTarget', target: [a, b, c][i % 3] }));
      expect(t.view(voters[0]).task).toMatchObject({ k: 'coinTarget', mine: null, votes: 0, runoff: true });
      const winner = t.room.pending.coinTargetRunoff![0];
      all(() => ({ t: 'coinTarget', target: winner }));
      expect(t.g.coins).toBe(0);
      expect(new Set(seen).size).toBe(seen.length);
    }
  });
});

describe('avanzamenti doppi del narratore', () => {
  const day = (t: ReturnType<typeof table>['t']) => {
    t.set({ phase: 'mattina', morning: { ...t.g.morning, dead: null } } as unknown as Partial<GameState>);
    expect(viewFor(t.room, t.room.members[0].id, t.now).game!.canNext).toBe(true);
  };

  it('due, tre, dieci tocchi sulla stessa schermata fanno un passo solo: la discussione non si salta', () => {
    const { t, narrator } = table('remoto');
    day(t);
    const tap = t.now_({ t: 'next' });
    expect(t.send(narrator, tap).ignored).toBe(false);
    for (let i = 0; i < 9; i++) expect(t.send(narrator, tap)).toMatchObject({ ignored: true });
    expect(t.g).toMatchObject({ phase: 'giorno', day: { step: 'discussione' } });
    const second = t.now_({ t: 'next' });
    t.send(narrator, second);
    t.send(narrator, second);
    t.send(narrator, tap);
    expect(t.g.day!.step).toBe('voto');
  });

  it('le app di prima, senza il nome del momento, vanno avanti come sempre; il doppione nel primo secondo si riconosce', () => {
    const { t, narrator } = table('remoto');
    t.now += 5000;
    day(t);
    t.now += 5000;
    expect(isOldDuplicate(t.room, { t: 'next' }, t.now)).toBe(false);
    expect(t.send(narrator, { t: 'next' }).ignored).toBe(false);
    expect(t.g.day!.step).toBe('discussione');
    expect(isOldDuplicate(t.room, { t: 'next' }, t.now + 300)).toBe(true);
    expect(isOldDuplicate(t.room, t.now_({ t: 'next' }), t.now + 300)).toBe(false);
    expect(isOldDuplicate(t.room, { t: 'next' }, t.now + 1000)).toBe(false);
  });

  it('due schede, una ricarica o un messaggio in ritardo non mandano avanti due volte', () => {
    const { t, narrator } = table('remoto');
    day(t);
    const token = t.room.members[0].token;
    const [one, two] = [t.now_({ t: 'next' }), t.now_({ t: 'next' })];
    t.send(narrator, one);
    expect(t.send(narrator, two).ignored).toBe(true);
    t.online(narrator, false);
    expect(t.send(null, { t: 'join', name: 'Nome 0', token }).memberId).toBe(narrator);
    expect(t.send(narrator, two).ignored).toBe(true);
    // In pausa non si avanza; alla ripresa vale ancora solo la schermata di adesso.
    t.send(narrator, { t: 'pause', paused: true });
    expect(t.send(narrator, t.now_({ t: 'next' })).error).toBeTruthy();
    t.send(narrator, { t: 'pause', paused: false });
    expect(t.send(narrator, two).ignored).toBe(true);
    expect(t.g.day!.step).toBe('discussione');
  });

  it('se intanto è subentrato il narratore automatico, il tocco di prima non conta', () => {
    const { t, narrator, ids } = table('remoto');
    day(t);
    const tap = t.now_({ t: 'next' });
    t.online(narrator, false);
    for (let i = 0; i < 60 && t.g.phase === 'mattina'; i++) t.tick();
    expect(t.g).toMatchObject({ phase: 'giorno', day: { step: 'discussione' } });
    t.send(null, { t: 'join', name: 'Nome 0', token: t.room.members[0].token });
    expect(t.send(narrator, tap).ignored).toBe(true);
    // Chi non narra non va avanti, con qualunque momento.
    expect(t.send(ids[2], t.now_({ t: 'next' })).error).toBeTruthy();
    expect(t.g.day!.step).toBe('discussione');
  });

  it('«Distribuisci le carte» toccato due volte non cambia la partita e non dà errore', () => {
    const { t, narrator, ids } = table('remoto');
    const id = t.g.id;
    expect(t.send(narrator, { t: 'start' })).toMatchObject({ ignored: true });
    expect(t.g.id).toBe(id);
    expect(t.send(ids[1], { t: 'start' }).error).toBeTruthy();
  });

  it('«Sono pronto» dice sì o no: ripetuto non si annulla da solo', () => {
    const { t } = table('remoto');
    t.set({ phase: 'giorno', day: { step: 'discussione', round: 1, candidates: null, lastTally: null, eliminated: null, finalTie: false } });
    const [me] = t.alive();
    for (let i = 0; i < 3; i++) t.as(me, t.now_({ t: 'readyToVote', ready: true }));
    expect(t.room.pending.readyToVote[me]).toBe(true);
    t.as(me, t.now_({ t: 'readyToVote', ready: false }));
    expect(t.room.pending.readyToVote[me]).toBe(false);
    // Le app di prima cambiano da sì a no e viceversa.
    t.as(me, { t: 'readyToVote' });
    expect(t.room.pending.readyToVote[me]).toBe(true);
    // Un valore strano non vale come sì.
    t.as(me, t.now_({ t: 'readyToVote', ready: 'no' as unknown as boolean }));
    expect(t.room.pending.readyToVote[me]).toBe(false);
  });

  it('una scelta della notte in ritardo non vale per la notte seguente', () => {
    const { t } = table('remoto');
    t.set({ nightStep: 'tenente' });
    const me = t.who('tenente');
    const target = t.alive().find((id) => id !== me)!;
    const msg = t.now_({ t: 'protect', target });
    expect(t.as(me, msg).error).toBeUndefined();
    t.set({ night: t.g.night + 1, nightStep: 'tenente', draft: { ...t.g.draft, protect: null } } as unknown as Partial<GameState>);
    expect(t.as(me, msg).ignored).toBe(true);
    expect(t.g.nightStep).toBe('tenente');
  });
});

describe('ogni scelta ripetuta', () => {
  /** Cosa farebbe adesso questa persona. */
  function choice(view: RoomView, rand: () => number): ClientMsg | null {
    const { task, me } = view;
    if (!task) return null;
    const any = (list: Choice[]) => {
      const ok = list.filter((c) => !c.reason);
      return ok.length ? ok[Math.floor(rand() * ok.length)].id : null;
    };
    switch (task.k) {
      case 'suspect': return task.done ? null : { t: 'suspect', target: any(task.choices) };
      case 'wolves': {
        const lead = task.picks[task.pack[0].id];
        if (task.ready[me.pid!]) return null;
        if (task.agreed) return { t: 'wolfReady', ready: true };
        if (me.pid === task.pack[0].id) return lead ? null : { t: 'wolfPick', pick: { kind: 'uccidi', target: any(task.victims)! } };
        return lead ? { t: 'wolfPick', pick: lead } : null;
      }
      case 'protect': return { t: 'protect', target: any(task.choices)! };
      case 'lupetto': case 'medium': return task.acked ? null : { t: 'ack' };
      case 'see': return task.result ? (task.acked ? null : { t: 'ack' }) : { t: 'see', targets: [any(task.choices)!] };
      case 'copy': return task.result ? (task.acked ? null : { t: 'ack' }) : { t: 'copy', target: any(task.choices)! };
      case 'revive': return task.left ? { t: 'revive', target: any(task.choices) } : null;
      case 'owl': return { t: 'owl', target: any(task.choices) };
      case 'puppet': return { t: 'puppet', target: any(task.choices)! };
      case 'gossip': return { t: 'gossip', target: any(task.choices)! };
      case 'scare': {
        const lead = task.picks[task.ghosts[0].id];
        if (me.pid === task.ghosts[0].id) return lead ? null : { t: 'scare', target: any(task.choices)! };
        return lead && !task.picks[me.pid!] ? { t: 'scare', target: lead } : null;
      }
      case 'pair': return { t: 'pair', pair: null };
      case 'coinPower': return task.mine ? null : { t: 'coinPower', power: (task.runoff ?? (['doppioVoto', 'scudo', 'rimanda'] as const))[0] };
      case 'coinTarget': return task.mine ? null : { t: 'coinTarget', target: any(task.choices)! };
      case 'vote': return task.mine !== undefined ? null : { t: 'vote', target: rand() < 0.1 ? null : any(task.choices) };
      case 'discuss': return task.ready ? null : { t: 'readyToVote', ready: true };
    }
  }

  for (const mode of ['remoto', 'auto'] as const)
    it(`${mode}: partite intere con ogni messaggio arrivato due volte, senza errori e senza effetti in più`, () => {
      const seen = new Set<string>();
      for (const seed of [3, 4]) {
        const { t, ids, narrator } = table(mode, { players: 18, seed, extras: [...EXTRA_ROLES.slice(0, 12), 'fantasma'] });
        let s = seed;
        const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
        const over = () => t.g.phase === 'fine';
        for (let i = 0; i < 4000 && !over(); i++) {
          let moved = false;
          for (const id of ids) {
            if (over()) break;
            t.now = Math.max(t.now, t.room.pending.openAt ?? 0);
            const pick = choice(viewFor(t.room, id, t.now), rand);
            if (!pick) continue;
            const msg = t.now_(pick);
            const first = t.send(id, msg);
            expect(first.error, `${msg.t} ${t.g.nightStep}`).toBeUndefined();
            moved = true;
            const state = () => JSON.stringify({ ...t.room, usedAt: 0 });
            const after = state();
            const again = t.send(id, msg);
            expect(again.error, `${msg.t} ripetuto`).toBeUndefined();
            expect(state() === after, `${msg.t} ripetuto cambia la partita`).toBe(true);
            seen.add(msg.t);
          }
          if (moved || over()) continue;
          if (mode === 'remoto' && !t.send(narrator, t.now_({ t: 'next' })).error) continue;
          t.tick();
        }
        expect(t.g.phase).toBe('fine');
      }
      expect([...seen].sort()).toEqual(expect.arrayContaining(['ack', 'copy', 'gossip', 'owl', 'protect', 'puppet', 'readyToVote', 'revive', 'scare', 'see', 'suspect', 'vote', 'wolfPick', 'wolfReady']));
    }, 30_000);
});

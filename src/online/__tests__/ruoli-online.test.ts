import { describe, expect, it } from 'vitest';
import { alivePlayers, nightSteps, playersWithRole, scaredToday, type ExtraRole, type GameState, type Role } from '../../logic';
import type { ClientMsg, Task } from '../protocol';
import { handle, newRoom, nextWake, sync, tick, viewFor, type Room } from '../room';

/** Dodici persone vere. */
function table(extras: ExtraRole[], seed = 7) {
  let s = seed;
  const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const t = {
    room: newRoom('RUOLI') as Room,
    now: 1000,
    send(id: string | null, msg: ClientMsg) {
      const out = handle(t.room, id, msg, t.now, rand);
      t.room = out.room;
      return out;
    },
    get g() {
      return t.room.game!;
    },
    /** Porta la partita a un momento preciso, quando il narratore automatico ha finito di parlare. */
    set(patch: Partial<GameState>) {
      t.room = sync({ ...structuredClone(t.room), game: { ...t.g, ...patch } }, t.now, rand);
      t.now = Math.max(t.now, t.room.pending.openAt ?? 0);
    },
    /** Come `set`, ma il turno è già durato abbastanza: la scelta vale appena fatta. */
    turn(patch: Partial<GameState>) {
      t.set(patch);
      t.now += t.room.pending.floor!;
    },
    wait() {
      t.now = Math.max(t.now, nextWake(t.room)!);
      t.room = tick(t.room, t.now, rand);
    },
    who: (role: Role, n = 0) => playersWithRole(t.g, role)[n],
    seat: (pid: string) => Object.keys(t.room.seat).find((m) => t.room.seat[m] === pid)!,
    view: (pid: string) => viewFor(t.room, t.seat(pid), t.now),
    as: (pid: string, msg: ClientMsg) => t.send(t.seat(pid), msg),
  };
  const ids = Array.from({ length: 12 }, (_, i) => t.send(null, { t: 'join', name: `Nome ${i}`, token: `token-${i}-xxxx` }).memberId!);
  t.send(ids[0], { t: 'config', config: { mode: 'auto', extras } });
  expect(t.send(ids[0], { t: 'start' }).error).toBeUndefined();
  return t;
}
const dead = (g: GameState, ids: string[]) => g.players.map((p) => (ids.includes(p.id) ? { ...p, alive: false } : p));

describe('nuovi ruoli online', () => {
  it('chi è diventato fantasma sceglie da fuori, senza vedere i ruoli degli altri', () => {
    const t = table(['fantasma']);
    const ghost = t.who('cittadino').id;
    const other = t.who('cittadino', 1).id;
    // All'inizio nessuno lo è: né la carta né il passo della notte.
    expect(playersWithRole(t.g, 'fantasma')).toEqual([]);
    expect(t.view(ghost).game!.steps).not.toContain('fantasma');
    expect(t.view(ghost).me).toMatchObject({ role: 'cittadino', ghost: false });
    t.turn({ players: dead(t.g, [ghost, other]), ghosts: [ghost], nightStep: 'fantasma' });
    const v = t.view(ghost);
    expect(v).toMatchObject({ task: { k: 'scare', ghosts: [{ id: ghost }] }, full: null, log: [], me: { alive: false, role: 'cittadino', ghost: true, seesAll: false } });
    expect(v.game!.steps).toContain('fantasma');
    expect(v.game!.players.filter((p) => p.role).map((p) => p.id)).toEqual([ghost]);
    // Di essere un fantasma lo sa solo chi lo è: gli altri capirebbero chi stava con i lupi.
    const marked = (id: string) => t.view(id).game!.players.filter((p) => p.ghost).map((p) => p.id);
    expect([marked(ghost), marked(other), marked(t.who('lupo').id)]).toEqual([[ghost], [], []]);
    // Un altro morto dorme: non vede e non sceglie.
    expect(t.view(other)).toMatchObject({ task: null, full: null, log: [], game: { waiting: null }, me: { ghost: false, seesAll: false } });
    expect(t.as(other, { t: 'scare', target: t.who('lupo').id }).error).toBeTruthy();
    expect(t.as(ghost, { t: 'suspect', target: null }).error).toBeTruthy();
    expect(t.as(ghost, { t: 'scare', target: ghost }).error).toBeTruthy();
    expect(t.as(ghost, { t: 'scare', target: t.who('lupo').id }).error).toBeUndefined();
    expect(t.g.draft.scare).toBe(t.who('lupo').id);
    expect(t.g.nightStep).not.toBe('fantasma');
  });

  it('se chi è fuori stava con i lupi i fantasmi si chiamano lo stesso, e nessuno se ne accorge', () => {
    const views = (['lupo', 'cittadino'] as const).map((role) => {
      const t = table(['fantasma']);
      const [out, looker] = [t.who(role).id, t.who('veggente').id];
      t.turn({ players: dead(t.g, [out]), ghosts: role === 'lupo' ? [] : [out], nightStep: 'fantasma' });
      expect(t.view(out).me.ghost).toBe(role === 'cittadino');
      expect(t.view(out).task?.k).toBe(role === 'cittadino' ? 'scare' : undefined);
      const { game, task } = t.view(looker);
      if (role === 'lupo') {
        // Nessuno da aspettare: passato il tempo di un turno si va avanti da soli.
        t.wait();
        expect(t.g.nightStep).not.toBe('fantasma');
        expect(t.g.draft.scare).toBeNull();
      }
      return { steps: game!.steps, say: game!.say, awake: game!.awake, waiting: game!.waiting, deadline: game!.deadline, ghosts: game!.players.filter((p) => p.ghost), task };
    });
    expect(views[0]).toEqual(views[1]);
    expect(views[0].say.join(' ')).toMatch(/Buongiorno fantasma/);
  });

  it('più fantasmi devono essere d’accordo; allo scadere vale la proposta più votata', () => {
    const t = table(['fantasma']);
    const ghosts = [t.who('tenente').id, t.who('cittadino').id, t.who('cittadino', 1).id];
    const [a, b] = [t.who('lupo').id, t.who('veggente').id];
    t.set({ players: dead(t.g, ghosts), ghosts, nightStep: 'fantasma' });
    for (const [i, x] of [a, b, a].entries()) expect(t.as(ghosts[i], { t: 'scare', target: x }).error).toBeUndefined();
    expect(t.g.nightStep).toBe('fantasma');
    // Nemmeno fra loro sanno chi sono: si vedono solo i nomi proposti dagli altri, non da chi né da quanti.
    const seen = (i: number) => t.view(ghosts[i]).task as Extract<Task, { k: 'scare' }>;
    const order = (...list: string[]) => t.g.players.map((p) => p.id).filter((id) => list.includes(id));
    expect(seen(0)).toMatchObject({ picks: { [ghosts[0]]: a }, ghosts: [{ id: ghosts[0] }], proposed: order(a, b) });
    expect(seen(1)).toMatchObject({ picks: { [ghosts[1]]: b }, ghosts: [{ id: ghosts[1] }], proposed: [a] });
    for (const id of ghosts) {
      expect(t.view(id).game!.players.filter((p) => p.ghost).map((p) => p.id)).toEqual([id]);
      expect(JSON.stringify(t.view(id).task)).not.toMatch(new RegExp(ghosts.filter((x) => x !== id).map((x) => `"${x}"`).join('|')));
    }
    const before = structuredClone(t.room);
    // D'accordo: la scelta vale quando il turno è durato abbastanza.
    expect(t.as(ghosts[1], { t: 'scare', target: a }).error).toBeUndefined();
    expect(ghosts.map((id) => t.view(id).task)).toEqual([null, null, null]);
    expect(t.as(ghosts[0], { t: 'scare', target: b }).error).toBeTruthy();
    t.wait();
    expect(t.g.draft.scare).toBe(a);
    // In disaccordo fino alla fine.
    t.room = before;
    for (let i = 0; i < 5 && t.g.nightStep === 'fantasma'; i++) t.wait();
    expect(t.g.draft.scare).toBe(a);
  });

  it('una partita cominciata quando il fantasma era una carta va avanti, e la carta resta segreta', () => {
    const t = table(['gufo']);
    const old = t.who('gufo').id;
    t.turn({
      settings: { ...t.g.settings, extras: ['fantasma'] },
      players: dead(t.g, [old]).map((p) => (p.id === old ? { ...p, role: 'fantasma' as const } : p)),
      nightStep: 'fantasma',
    });
    expect(t.g.ghosts).toBeUndefined();
    expect(t.view(t.who('lupo').id).game!.players.some((p) => p.ghost)).toBe(false);
    expect(t.view(old)).toMatchObject({ task: { k: 'scare' }, me: { role: 'fantasma', ghost: true } });
    expect(t.as(old, { t: 'scare', target: t.who('lupo').id }).error).toBeUndefined();
    expect(t.g.draft.scare).toBe(t.who('lupo').id);
  });

  it('chi è spaventato non vota: gli altri non lo aspettano', () => {
    const t = table(['fantasma']);
    const target = t.who('veggente').id;
    t.set({
      phase: 'giorno',
      morning: { night: 1, dead: null, seerDead: null, victim: null, coinsBefore: 0, coinsAfter: 0, scared: target } as unknown as GameState['morning'],
      day: { step: 'voto', round: 1, candidates: null, lastTally: null, eliminated: null, finalTie: false },
    });
    expect(scaredToday(t.g)).toBe(target);
    expect(t.view(target)).toMatchObject({ task: null, game: { scared: target } });
    expect(t.as(target, { t: 'vote', target: null }).error).toMatch(/fantasma/);
    const voters = alivePlayers(t.g).filter((p) => p.id !== target);
    expect(t.view(voters[0].id).task).toMatchObject({ k: 'vote', voters: voters.length });
    for (const p of voters) expect(t.as(p.id, { t: 'vote', target: p.id === t.who('lupo').id ? null : t.who('lupo').id }).error).toBeUndefined();
    expect(t.g.day).toMatchObject({ step: 'esito', eliminated: t.who('lupo').id });
  });

  it('chi è spaventato non parla: non decide nemmeno quando si vota', () => {
    const t = table(['fantasma']);
    const target = t.who('veggente').id;
    t.set({
      phase: 'giorno',
      morning: { night: 1, dead: null, seerDead: null, victim: null, coinsBefore: 0, coinsAfter: 0, scared: target } as unknown as GameState['morning'],
      day: { step: 'discussione', round: 1, candidates: null, lastTally: null, eliminated: null, finalTie: false },
    });
    expect(t.view(target).task).toBeNull();
    expect(t.as(target, { t: 'readyToVote', ready: true }).error).toMatch(/fantasma/);
    // Dodici vivi, undici che parlano: bastano in sei.
    const others = alivePlayers(t.g).filter((p) => p.id !== target);
    expect(t.view(others[0].id).task).toMatchObject({ k: 'discuss', needed: 6 });
    for (const p of others.slice(0, 6)) {
      expect(t.g.day!.step).toBe('discussione');
      expect(t.as(p.id, { t: 'readyToVote', ready: true }).error).toBeUndefined();
    }
    expect(t.g.day!.step).toBe('voto');
  });

  it('Cupido scocca una freccia a notte, o aspetta; ai frecciati nessuno lo dice', () => {
    const t = table(['cupido']);
    const cupid = t.who('cupido').id;
    const pair = [t.who('cittadino').id, t.who('lupo').id] as [string, string];
    t.turn({ nightStep: 'cupido' });
    const secret = () => {
      for (const p of t.g.players) {
        const v = t.view(p.id);
        if (p.id !== cupid) expect(JSON.stringify([v.me, v.task, v.game, v.log])).not.toMatch(/legat|frecci|lovers|cupidFirst|colpi/i);
      }
    };
    expect(t.view(cupid).task).toMatchObject({ k: 'arrow', last: null });
    expect(t.view(pair[0]).task).toBeNull();
    for (const bad of [cupid, 'nessuno', pair, undefined]) expect(t.as(cupid, { t: 'arrow', target: bad as unknown as string }).error, String(bad)).toBeTruthy();
    expect(t.as(pair[0], { t: 'arrow', target: pair[1] }).error).toBeTruthy();
    expect(t.as(cupid, { t: 'arrow', target: pair[0] }).error).toBeUndefined();
    expect([t.g.cupidFirst, t.g.lovers ?? null]).toEqual([pair[0], null]);
    // Mai due frecce nella stessa notte.
    expect(t.g.nightStep).not.toBe('cupido');
    expect(t.as(cupid, { t: 'arrow', target: pair[1] }).error).toBeTruthy();
    secret();
    t.turn({ nightStep: 'cupido' });
    const task = t.view(cupid).task as { k: string; last: string; choices: { id: string; reason?: string }[] };
    expect(task).toMatchObject({ k: 'arrow', last: pair[0] });
    expect(task.choices.find((c) => c.id === pair[0])!.reason).toMatch(/ha già colpito/);
    expect(t.as(cupid, { t: 'arrow', target: pair[0] }).error).toMatch(/ha già colpito/);
    expect(t.as(cupid, { t: 'arrow', target: pair[1] }).error).toBeUndefined();
    expect(t.g.lovers).toEqual(pair);
    secret();
    expect(t.view(cupid).me.notes.filter((n) => n.mark === 'cupido').map((n) => n.label)).toEqual(['Prima freccia', 'Hai legato']);
    // Le frecce sono finite: la notte dopo Cupido non ha più niente da scegliere.
    t.set({ nightStep: 'cupido' });
    expect(t.view(cupid).task).toBeNull();
    expect(t.view(cupid).game!.waiting).toBeNull();
  });

  it('se il tempo scade Cupido non scocca niente, burattinaio, pettegola e truccavoti scelgono a caso', () => {
    const t = table(['burattinaio', 'pettegola', 'cupido', 'truccavoti']);
    for (const step of ['burattinaio', 'pettegola', 'cupido', 'truccavoti'] as const) {
      t.set({ nightStep: step });
      for (let i = 0; i < 5 && t.g.nightStep === step; i++) t.wait();
      expect(t.g.nightStep).not.toBe(step);
    }
    expect(t.g.draft).toMatchObject({ puppet: { id: expect.any(String), what: expect.any(String) }, gossip: expect.any(String), rig: expect.any(String) });
    expect(t.g.cupidNames).toBeUndefined();
    expect(t.g.cupidFirst ?? null).toBeNull();
  });

  it('il truccavoti sceglie un nome a notte, e nessun telefono svela il trucco prima dell’esito', () => {
    const t = table(['truccavoti']);
    const [a, b] = [t.who('cittadino').id, t.who('lupo').id];
    const me = t.who('truccavoti').id;
    t.turn({ nightStep: 'truccavoti', rigFirst: a, rigNames: [a] });
    expect(t.view(me).task).toMatchObject({ k: 'rig', last: a });
    expect(t.as(me, { t: 'arrow', target: b }).error).toBeTruthy();
    expect(t.as(b, { t: 'rig', target: a }).error).toBeTruthy();
    expect(t.as(me, { t: 'rig', target: a }).error).toMatch(/una volta sola/);
    expect(t.as(me, { t: 'rig', target: b }).error).toBeUndefined();
    expect(t.g.draft.rig).toBe(b);
    t.set({ phase: 'giorno', rigged: [a, b], day: { step: 'voto', round: 1, candidates: null, lastTally: null, eliminated: null, finalTie: false } });
    for (const p of t.g.players) {
      const v = t.view(p.id);
      expect(JSON.stringify(v)).not.toMatch(/rigged|swapped|rigFirst/);
      if (p.id !== me) expect(JSON.stringify(v)).not.toContain('Hai indicato per lo scambio');
    }
    for (const p of alivePlayers(t.g)) t.as(p.id, { t: 'vote', target: p.id === a ? b : a });
    expect(t.g.day).toMatchObject({ eliminated: b, swapped: [a, b] });
    expect(t.view(me).game!.day!.swapped).toEqual([a, b]);
  });

  it('con la coppia pronta il truccavoti viene chiamato, non sceglie, e solo lui legge perché', () => {
    const t = table(['truccavoti']);
    const [a, b] = [t.who('cittadino').id, t.who('lupo').id];
    const me = t.who('truccavoti').id;
    t.turn({ nightStep: 'truccavoti', rigged: [a, b], rigNames: [a, b] });
    expect(t.view(me)).toMatchObject({ task: null, me: { pair: [a, b] } });
    for (const p of t.g.players) if (p.id !== me) expect(t.view(p.id).me.pair).toBeUndefined();
    for (let i = 0; i < 5 && t.g.nightStep === 'truccavoti'; i++) t.wait();
    expect(t.g.nightStep).not.toBe('truccavoti');
    expect(t.g.draft.rig ?? null).toBeNull();
    expect(t.view(me).me.pair).toBeUndefined();
  });

  it('se il trucco cambia i finalisti, si dice prima del ballottaggio', () => {
    const t = table(['truccavoti']);
    const [a, b, c] = [t.who('cittadino').id, t.who('lupo').id, t.who('veggente').id];
    t.set({ phase: 'giorno', rigged: [a, b], day: { step: 'voto', round: 1, candidates: null, lastTally: null, eliminated: null, finalTie: false } });
    // A e C sono pari e B ha un voto: con lo scambio al ballottaggio ci va B al posto di A.
    const rest = alivePlayers(t.g).filter((p) => ![a, b, c].includes(p.id));
    for (const [from, target] of [[a, b], [c, a], [b, c]]) t.as(from, { t: 'vote', target });
    rest.forEach((p, i) => t.as(p.id, { t: 'vote', target: i % 2 ? a : i + 1 < rest.length ? c : null }));
    expect(t.g.day).toMatchObject({ round: 2, swapped: [a, b] });
    const { say, choices } = t.view(c).game!;
    expect(say[0]).toMatch(/^Attenzione, voti truccati!/);
    expect(say).toHaveLength(2);
    expect(choices!.map((n) => n.label)).toEqual(expect.arrayContaining(['Voti truccati', 'Vanno al ballottaggio']));
  });
});

describe('chi esce al voto', () => {
  it('nessun giocatore vivo vede che ruolo aveva', () => {
    for (const role of ['scemo', 'criceto', 'veggente', 'cittadino'] as const) {
      const t = table(['scemo', 'criceto']);
      const x = t.who(role).id;
      const day = { step: 'esito' as const, round: 1 as const, candidates: null, lastTally: null, eliminated: x, finalTie: false };
      t.set({ phase: 'giorno', day, lastVoted: x, players: t.g.players.map((p) => (p.id === x ? { ...p, alive: false, death: { phase: 'giorno' as const, n: 1, vote: true } } : p)) });
      for (const p of alivePlayers(t.g)) {
        const v = t.view(p.id);
        expect(v.game!.players.find((q) => q.id === x)!.role, `${role} visto da ${p.role}`).toBeUndefined();
        expect(v.game!.say.join(' ')).not.toMatch(/scemo|criceto|veggente|cittadin/i);
        expect([v.full, v.log, v.game!.fool]).toEqual([null, [], null]);
      }
    }
  });
});

describe('chi è fuori', () => {
  it('dorme tutta la notte e scopre le carte solo alla fine, anche senza guaritrice', () => {
    const t = table(['fantasma', 'indemoniato']);
    const [a, wolf] = [t.who('cittadino').id, t.who('lupo', 1).id];
    for (const nightStep of nightSteps(t.g)) {
      t.set({ players: dead(t.g, [a, wolf]), nightStep });
      const v = t.view(a);
      expect(v, nightStep).toMatchObject({ task: null, full: null, log: [], me: { seesAll: false } });
      expect(v.game!.players.filter((p) => p.role).map((p) => p.id), nightStep).toEqual([a]);
      // Dei sospetti si vede solo quanti mancano, come per tutti; degli altri turni niente.
      if (nightStep !== 'sospetti') expect(v.game!.waiting, nightStep).toBeNull();
      // Il lupo fuori ricorda il branco, ma non segue la caccia.
      expect(t.view(wolf), nightStep).toMatchObject({ task: null, full: null, log: [] });
    }
    t.set({ phase: 'fine', winner: 'lupi' });
    expect(t.view(a)).toMatchObject({ me: { seesAll: true } });
    expect(t.view(a).game!.players.every((p) => p.role)).toBe(true);
  });
});

describe('chi torna in vita', () => {
  it('il mitomane risorto esce dal branco e la notte dopo sceglie di nuovo', () => {
    const t = table(['mitomane', 'guaritrice']);
    const m = t.who('mitomane').id;
    t.set({ players: dead(t.g, [m]), night: 3, mythoman: 'lupo', nightStep: 'giro', draft: { ...t.g.draft, wolves: { kind: 'uccidi', target: t.who('cittadino').id }, revive: m } });
    t.wait();
    expect(t.g.morning?.revived).toBe(m);
    expect(t.view(m).me.notes.at(-1)).toMatchObject({ label: 'Di nuovo in vita', text: expect.stringContaining('scegli di nuovo') });
    expect(t.view(m).game!.players.filter((p) => p.wolf)).toHaveLength(0);
    t.set({ phase: 'notte', night: 4, nightStep: 'lupi', draft: { ...t.g.draft, revive: null, copy: null } });
    expect(t.view(m).task).toBeNull();
    t.set({ nightStep: 'mitomane' });
    expect(t.view(m).task).toMatchObject({ k: 'copy', result: null });
    expect(t.view(m).me.wolf).toBeFalsy();
    const lupo = t.who('lupo').id;
    expect(t.as(m, { t: 'copy', target: lupo }).error).toBeUndefined();
    expect(t.view(m).task).toMatchObject({ k: 'copy', result: { id: lupo, becomes: 'lupo' } });
  });
});

describe('regole della partita completa online', () => {
  it('il lupo morto vede anche i nuovi lupi ma non agisce', () => {
    const t = table(['lupetto', 'mitomane']);
    const wolf = t.who('lupo').id;
    t.set({ players: dead(t.g, [wolf]), night: 3, nightStep: 'lupi', lupettoTransformedNight: 2, mythoman: 'lupo' });
    const v = t.view(wolf);
    expect(v.task).toBeNull();
    expect(v.game!.players.filter((p) => p.wolf)).toHaveLength(4);
    expect(v.game!.players.filter((p) => p.role && !p.wolf)).toHaveLength(0);
  });

  it('lo spaventato non vota sulle monete: decidono gli altri, che possono dargli lo scudo', () => {
    const t = table(['fantasma']);
    const scared = t.who('veggente').id;
    t.set({ phase: 'mattina', coins: 2, morning: { scared, coinDecision: null } as GameState['morning'] });
    const voters = alivePlayers(t.g).filter((p) => p.id !== scared);
    expect(t.view(scared).task).toBeNull();
    expect(t.as(scared, { t: 'coinPower', power: 'scudo' }).error).toMatch(/fantasma/);
    expect(t.view(voters[0].id).task).toMatchObject({ k: 'coinPower', voters: voters.length });
    for (const p of voters) expect(t.as(p.id, { t: 'coinPower', power: 'scudo' }).error).toBeUndefined();
    expect(t.view(scared).task).toBeNull();
    expect(t.as(scared, { t: 'coinTarget', target: scared }).error).toMatch(/fantasma/);
    expect(t.view(voters[0].id).task).toMatchObject({ k: 'coinTarget', voters: voters.length });
    for (const p of voters) expect(t.as(p.id, { t: 'coinTarget', target: scared }).error).toBeUndefined();
    expect(t.g.morning!.coinDecision).toEqual({ kind: 'scudo', target: scared });
  });

  it('al ballottaggio decisivo anche due astensioni totali producono un esito', () => {
    const t = table([]);
    t.set({ phase: 'giorno', day: { step: 'voto', decisive: true, round: 1, candidates: null, lastTally: null, eliminated: null, finalTie: false } });
    for (const round of [1, 2]) {
      expect(t.g.day?.round).toBe(round);
      for (const p of alivePlayers(t.g)) expect(t.as(p.id, { t: 'vote', target: null }).error).toBeUndefined();
    }
    expect(t.g.day).toMatchObject({ drawn: true, step: 'esito' });
    expect(t.g.day?.eliminated).toBeTruthy();
  });
});

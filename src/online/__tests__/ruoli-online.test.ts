import { describe, expect, it } from 'vitest';
import { alivePlayers, nightSteps, playersWithRole, scaredToday, type ExtraRole, type GameState, type Role } from '../../logic';
import type { ClientMsg, NarratorMode } from '../protocol';
import { handle, newRoom, nextWake, sync, tick, viewFor, type Room } from '../room';

/** Dodici persone vere, più chi narra se serve. */
function table(mode: NarratorMode, extras: ExtraRole[], seed = 7) {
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
    /** Porta la partita a un momento preciso. */
    set(patch: Partial<GameState>) {
      t.room = sync({ ...structuredClone(t.room), game: { ...t.g, ...patch } }, t.now, rand);
      // Il narratore automatico ha finito di parlare.
      t.now = Math.max(t.now, t.room.pending.openAt ?? 0);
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
  const ids = Array.from({ length: mode === 'auto' ? 12 : 13 }, (_, i) => t.send(null, { t: 'join', name: `Nome ${i}`, token: `token-${i}-xxxx` }).memberId!);
  t.send(ids[0], { t: 'config', config: { mode, extras } });
  if (mode !== 'auto') t.send(ids[0], { t: 'narrator', id: ids[0] });
  expect(t.send(ids[0], { t: 'start' }).error).toBeUndefined();
  return t;
}
const dead = (g: GameState, ids: string[]) => g.players.map((p) => (ids.includes(p.id) ? { ...p, alive: false } : p));

describe('nuovi ruoli online', () => {
  it('chi è diventato fantasma sceglie da fuori, senza vedere i ruoli degli altri', () => {
    const t = table('remoto', ['fantasma']);
    const ghost = t.who('cittadino').id;
    const other = t.who('cittadino', 1).id;
    // All'inizio nessuno lo è: né la carta né il passo della notte.
    expect(playersWithRole(t.g, 'fantasma')).toEqual([]);
    expect(t.view(ghost).game!.steps).not.toContain('fantasma');
    expect(t.view(ghost).me).toMatchObject({ role: 'cittadino', ghost: false });
    t.set({ players: dead(t.g, [ghost, other]), ghosts: [ghost], nightStep: 'fantasma' });
    const v = t.view(ghost);
    expect(v).toMatchObject({ task: { k: 'scare', ghosts: [{ id: ghost }] }, full: null, log: [], me: { alive: false, role: 'cittadino', ghost: true, seesAll: false } });
    expect(v.game!.steps).toContain('fantasma');
    expect(v.game!.players.filter((p) => p.role).map((p) => p.id)).toEqual([ghost]);
    // Chi è fantasma lo sanno tutti: tocca ai primi che escono.
    expect(t.view(t.who('lupo').id).game!.players.filter((p) => p.ghost).map((p) => p.id)).toEqual([ghost]);
    // Un altro morto dorme: non vede e non sceglie.
    expect(t.view(other)).toMatchObject({ task: null, full: null, log: [], game: { waiting: null }, me: { ghost: false, seesAll: false } });
    expect(t.as(other, { t: 'scare', target: t.who('lupo').id }).error).toBeTruthy();
    expect(t.as(ghost, { t: 'suspect', target: null }).error).toBeTruthy();
    expect(t.as(ghost, { t: 'scare', target: ghost }).error).toBeTruthy();
    expect(t.as(ghost, { t: 'scare', target: t.who('lupo').id }).error).toBeUndefined();
    expect(t.g.draft.scare).toBe(t.who('lupo').id);
    expect(t.g.nightStep).not.toBe('fantasma');
  });

  it('più fantasmi devono essere d’accordo; allo scadere vale la proposta più votata', () => {
    const t = table('auto', ['fantasma']);
    // Anche di fazioni diverse: un lupo uscito resta un lupo.
    const ghosts = [t.who('lupo', 1).id, t.who('cittadino').id, t.who('cittadino', 1).id];
    const [a, b] = [t.who('lupo').id, t.who('veggente').id];
    t.set({ players: dead(t.g, ghosts), ghosts, nightStep: 'fantasma' });
    for (const [i, x] of [a, b, a].entries()) expect(t.as(ghosts[i], { t: 'scare', target: x }).error).toBeUndefined();
    expect(t.g.nightStep).toBe('fantasma');
    expect(t.view(ghosts[0]).task).toMatchObject({ k: 'scare', picks: { [ghosts[0]]: a, [ghosts[1]]: b, [ghosts[2]]: a } });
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
    const t = table('remoto', ['gufo']);
    const old = t.who('gufo').id;
    t.set({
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
    const t = table('remoto', ['fantasma']);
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

  it('Cupido sceglie due nomi, o aspetta; i frecciati lo vedono sul loro telefono', () => {
    const t = table('remoto', ['cupido']);
    const cupid = t.who('cupido').id;
    const pair = [t.who('cittadino').id, t.who('lupo').id] as [string, string];
    t.set({ nightStep: 'cupido' });
    expect(t.view(cupid).task).toMatchObject({ k: 'pair', role: 'cupido' });
    expect(t.view(pair[0]).task).toBeNull();
    for (const bad of [[pair[0]], [pair[0], pair[0]], [cupid, pair[0]], ['nessuno', pair[0]], 'p1', undefined])
      expect(t.as(cupid, { t: 'pair', pair: bad as unknown as [string, string] }).error, String(bad)).toBeTruthy();
    expect(t.as(pair[0], { t: 'pair', pair }).error).toBeTruthy();
    expect(t.as(cupid, { t: 'pair', pair }).error).toBeUndefined();
    for (const p of t.g.players) {
      const v = t.view(p.id);
      expect(v.me.struck).toBe(pair.includes(p.id));
      if (p.id !== cupid) expect(JSON.stringify(v)).not.toContain('Hai legato');
    }
    // Una volta sola: la notte dopo Cupido non ha più niente da scegliere.
    t.set({ nightStep: 'cupido' });
    expect(t.view(cupid).task).toBeNull();
    expect(t.view(t.room.seat[t.room.narratorId!] ?? cupid).game!.waiting).toBeNull();
  });

  it('se il tempo scade Cupido e truccavoti non spendono il potere, burattinaio e pettegola scelgono a caso', () => {
    const t = table('auto', ['burattinaio', 'pettegola', 'cupido', 'truccavoti']);
    for (const step of ['burattinaio', 'pettegola', 'cupido', 'truccavoti'] as const) {
      t.set({ nightStep: step });
      for (let i = 0; i < 5 && t.g.nightStep === step; i++) t.wait();
      expect(t.g.nightStep).not.toBe(step);
    }
    expect(t.g.draft).toMatchObject({ puppet: { id: expect.any(String), what: expect.any(String) }, gossip: expect.any(String) });
    expect(t.g.used).not.toMatchObject({ cupido: true });
    expect(t.g.used).not.toMatchObject({ truccavoti: true });
  });

  it('nessun telefono svela il trucco prima del ballottaggio', () => {
    const t = table('remoto', ['truccavoti']);
    const pair = [t.who('cittadino').id, t.who('lupo').id] as [string, string];
    const me = t.who('truccavoti').id;
    t.set({ nightStep: 'truccavoti' });
    expect(t.as(me, { t: 'pair', pair }).error).toBeUndefined();
    expect(t.g.rigged).toEqual(pair);
    t.set({ phase: 'giorno', day: { step: 'voto', round: 2, candidates: pair, lastTally: null, eliminated: null, finalTie: false } });
    for (const p of t.g.players) {
      const v = t.view(p.id);
      expect(JSON.stringify(v)).not.toMatch(/rigged|swapped/);
      if (p.id !== me) expect(JSON.stringify(v)).not.toContain('Voti da scambiare');
    }
    for (const p of alivePlayers(t.g)) t.as(p.id, { t: 'vote', target: p.id === pair[0] ? null : pair[0] });
    expect(t.g.day).toMatchObject({ eliminated: pair[1], swapped: pair });
    expect(t.view(me).game!.day!.swapped).toEqual(pair);
  });
});

describe('chi esce al voto', () => {
  it.each(['remoto', 'auto'] as const)('nessun giocatore vivo vede che ruolo aveva (narratore %s)', (mode) => {
    for (const role of ['scemo', 'criceto', 'veggente', 'cittadino'] as const) {
      const t = table(mode, ['scemo', 'criceto']);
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
    const t = table('auto', ['fantasma', 'indemoniato']);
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
  it('il mitomane risorto conserva il branco e non ricopia', () => {
    const t = table('remoto', ['mitomane', 'guaritrice']);
    const m = t.who('mitomane').id;
    t.set({ players: dead(t.g, [m]), night: 3, mythoman: 'lupo', nightStep: 'giro', draft: { ...t.g.draft, wolves: { kind: 'uccidi', target: t.who('cittadino').id }, revive: m } });
    expect(t.send(t.room.hostId, { t: 'next' }).error).toBeUndefined();
    expect(t.g.morning?.revived).toBe(m);
    expect(t.view(m).me.notes.at(-1)).toMatchObject({ label: 'Di nuovo in vita' });
    t.set({ phase: 'notte', night: 4, nightStep: 'mitomane', draft: { ...t.g.draft, copy: null } });
    expect(t.view(m).task).toBeNull();
    expect(t.view(m).me).toMatchObject({ wolf: true, became: 'lupo' });
    t.set({ nightStep: 'lupi' });
    expect(t.view(m).task).toMatchObject({ k: 'wolves' });
  });
});

describe('regole della partita completa online', () => {
  it.each(['remoto', 'auto'] as const)('il lupo morto vede anche i nuovi lupi ma non agisce (%s)', (mode) => {
    const t = table(mode, ['lupetto', 'mitomane']);
    const wolf = t.who('lupo').id;
    t.set({ players: dead(t.g, [wolf]), night: 3, nightStep: 'lupi', lupettoTransformedNight: 2, mythoman: 'lupo' });
    const v = t.view(wolf);
    expect(v.task).toBeNull();
    expect(v.game!.players.filter((p) => p.wolf)).toHaveLength(4);
    expect(v.game!.players.filter((p) => p.role && !p.wolf)).toHaveLength(0);
  });

  it('lo spaventato sceglie potere e destinatario delle monete', () => {
    const t = table('remoto', ['fantasma']);
    const scared = t.who('veggente').id;
    t.set({ phase: 'mattina', coins: 2, morning: { scared, coinDecision: null } as GameState['morning'] });
    expect(t.view(scared).task?.k).toBe('coinPower');
    for (const p of alivePlayers(t.g)) expect(t.as(p.id, { t: 'coinPower', power: 'scudo' }).error).toBeUndefined();
    expect(t.view(scared).task?.k).toBe('coinTarget');
    expect(t.as(scared, { t: 'coinTarget', target: scared }).error).toBeUndefined();
  });

  it('al ballottaggio decisivo anche due astensioni totali producono un esito', () => {
    const t = table('remoto', []);
    t.set({ phase: 'giorno', day: { step: 'voto', decisive: true, round: 1, candidates: null, lastTally: null, eliminated: null, finalTie: false } });
    for (const round of [1, 2]) {
      expect(t.g.day?.round).toBe(round);
      for (const p of alivePlayers(t.g)) expect(t.as(p.id, { t: 'vote', target: null }).error).toBeUndefined();
    }
    expect(t.g.day).toMatchObject({ drawn: true, step: 'esito' });
    expect(t.g.day?.eliminated).toBeTruthy();
  });
});

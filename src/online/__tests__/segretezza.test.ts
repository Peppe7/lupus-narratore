import { describe, expect, it } from 'vitest';
import { EXTRA_ROLES, isWolf, type ExtraRole, type GameState, type Pair } from '../../logic';
import { tableNotes } from '../choices';
import type { ClientMsg } from '../protocol';
import { handle, mindOf, newRoom, nextWake, tick, upgradeRoom, viewFor, type Room } from '../room';

/**
 * Se un segreto cambia e la vista di chi non lo sa resta identica, dalla vista non si può ricavare.
 * Si giocano partite intere e, a ogni passo, per ogni persona si cambia tutto ciò che non deve sapere.
 */
const lcg = (seed: number) => {
  let s = seed;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
};

/** La stessa stanza con altri segreti: `me` è il posto di chi guarda (o niente, per chi non gioca). */
function otherSecrets(room: Room, me: string | undefined, rand: () => number): Room {
  const r = structuredClone(room);
  const g = r.game!;
  const mine = g.players.find((p) => p.id === me);
  const meWolf = !!mine && isWolf(g, mine);
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];
  // Le carte degli altri si scambiano fra loro; un lupo conosce il branco, quindi solo quelle di chi non ne fa parte.
  // Il medium sa se chi è uscito al voto era un lupo.
  const free = g.players.filter((p) => p.id !== me && !(meWolf && isWolf(g, p)) && !(mine?.role === 'medium' && p.id === g.lastVoted));
  const wolves = new Set(g.players.filter((p) => isWolf(g, p)).map((p) => p.id));
  // Vivi con vivi e fuori con fuori: così gli stessi ruoli restano in gioco, come sarebbe in un'altra partita possibile.
  for (const group of [free.filter((p) => p.alive), free.filter((p) => !p.alive)]) {
    const roles = group.map((p) => p.role);
    for (let i = roles.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [roles[i], roles[j]] = [roles[j], roles[i]];
    }
    group.forEach((p, i) => (p.role = roles[i]));
  }
  // Per un lupo nessun altro deve diventare lupo con lo scambio (lupetto o mitomane trasformati sono già nel branco).
  if (meWolf && g.players.some((p) => isWolf(g, p) !== wolves.has(p.id))) free.forEach((p, i) => (p.role = room.game!.players.find((x) => x.id === free[i].id)!.role));
  // Chi altro è un fantasma non lo sa nessuno, nemmeno chi lo è: a un fantasma restano solo i nomi proposti.
  if (g.ghosts) {
    const out = g.players.filter((p) => !p.alive && p.id !== me).map((p) => p.id).sort(() => rand() - 0.5);
    const swap = new Map(g.ghosts.filter((id) => id !== me).map((id, i) => [id, out[i]]));
    g.ghosts = g.ghosts.map((id) => swap.get(id) ?? id);
    if (r.pending.scares) r.pending.scares = Object.fromEntries(Object.entries(r.pending.scares).map(([id, x]) => [swap.get(id) ?? id, x]));
  }
  const others = g.players.filter((p) => p.id !== me).map((p) => p.id);
  const someone = () => pick(others);
  const role = mine?.role;
  const step = g.nightStep;
  const d = g.draft;
  // Le scelte della notte, tranne quelle di chi guarda.
  if (!meWolf) {
    if (d.wolves) d.wolves = { kind: 'uccidi', target: d.wolves.kind === 'uccidi' && role === 'lupetto' && step === 'lupetto' ? d.wolves.target : someone() };
    if (role !== 'veggente' && !(role === 'mitomane' && g.mythoman === 'veggente')) d.falseTrail = someone();
    r.pending.wolf = { ...r.pending.wolf, trail: someone() };
    r.pending.wolfChat = [{ n: 1, from: someone(), name: 'X', text: 'SEGRETO' }];
    r.pending.wolfPicks = { [someone()]: { kind: 'uccidi', target: someone() } };
    r.pending.wolfTrails = { [someone()]: someone() };
    r.pending.wolfReady = { [someone()]: true };
    r.pending.wolfError = 'SEGRETO';
  }
  if (role !== 'tenente' && !(role === 'lupetto' && step === 'lupetto')) { d.protect = someone(); g.lastProtected = someone(); }
  if (role !== 'veggente') d.seer = { targets: [someone()], results: {} };
  if (role !== 'mitomane') { d.mythoSeer = { targets: [someone()], results: {} }; d.copy = { target: someone(), becomes: 'lupo' }; g.mythoAgain = !g.mythoAgain; }
  if (role !== 'pettegola') { d.gossip = someone(); g.lastGossip = someone(); g.gossipNames = [someone()]; }
  if (role !== 'guaritrice') { d.revive = someone(); g.revives = 1; }
  if (role !== 'truccavoti') { d.rig = someone(); g.rigFirst = someone(); g.rigNames = [someone()]; g.rigged = [others[0], others[1]] as Pair; }
  if (role !== 'cupido') { g.cupidFirst = someone(); g.cupidNames = [someone()]; }
  if (role !== 'medium') g.lastVoted = someone();
  d.owl = someone();
  d.puppet = { id: someone(), what: 'SEGRETO' };
  if (!g.ghosts?.includes(me ?? '')) { d.scare = someone(); r.pending.scares = { [someone()]: someone() }; }
  // Nemmeno i due legati lo sanno.
  if (g.lovers) g.lovers = [others[2], others[1]] as Pair;
  g.log = [{ n: 1, phase: 'notte', text: 'SEGRETO' }];
  g.powers = { ...g.powers, tracceRiuscite: 9 };
  g.rngSeed = 123;
  if (g.morning) g.morning = { ...g.morning, victim: { id: someone(), fate: 'protetto' }, dead: g.phase === 'notte' ? someone() : g.morning.dead };
  // I voti ancora aperti: si sa quanti sono, non quali.
  for (const votes of [r.pending.votes, r.pending.coinTarget] as Record<string, string | null>[])
    for (const id of Object.keys(votes)) if (id !== me) votes[id] = someone();
  for (const id of Object.keys(r.pending.suspects)) if (id !== me) r.pending.suspects[id] = someone();
  for (const id of Object.keys(r.notes)) if (id !== me) r.notes[id] = [{ k: 'notte', n: 1, mark: 'lupo', label: 'SEGRETO', text: 'SEGRETO' }];
  for (const p of g.players) if (p.id !== me && p.death) p.death = { phase: 'notte', n: 99 };
  return r;
}

/** `remote`: una partita cominciata con il Narratore Remoto, che va avanti con quello automatico mentre chi narrava guarda. */
function* rooms(extras: ExtraRole[], seed: number, coins = true, remote = false, hardBots = false): Generator<[Room, number]> {
  const rand = lcg(seed);
  let now = 1000;
  let room = newRoom('SEGRE');
  const send = (id: string | null, msg: ClientMsg) => {
    const out = handle(room, id, msg, now, rand);
    room = out.room;
    return out;
  };
  const host = send(null, { t: 'join', name: 'Anna', token: 'segretezza-1' }).memberId!;
  send(host, { t: 'config', config: { mode: remote ? 'tavolo' : 'auto', extras, coins, hardBots } });
  if (remote) send(host, { t: 'narrator', id: host });
  send(host, { t: 'bots', fill: true });
  if (!remote) room.members[0].bot = true;
  expect(send(host, { t: 'start' }).error).toBeUndefined();
  if (remote) {
    room = upgradeRoom({ ...room, config: { ...room.config, mode: 'remoto' as 'auto' } }, now);
    send(null, { t: 'join', name: 'Anna', token: 'segretezza-1' });
  }
  for (let i = 0; i < 1500 && room.game!.phase !== 'fine'; i++) {
    yield [room, now];
    const wake = nextWake(room);
    if (wake == null) return;
    now = Math.max(now, wake);
    room = tick(room, now, rand);
  }
}

const ALL: ExtraRole[] = [...EXTRA_ROLES, 'fantasma'];
const TABLES: [string, ExtraRole[], boolean, boolean][] = [
  ['tutti i ruoli, Party', ALL, true, false],
  ['tutti i ruoli, Classica', ALL, false, false],
  ['senza ruoli in più', [], true, false],
  ['cominciata in Remoto, tutti i ruoli', ALL, true, true],
  ['cominciata in Remoto, senza ruoli in più', [], true, true],
];

describe('la vista di ognuno non dipende da ciò che non deve sapere', () => {
  it.each(TABLES)('%s', (_, extras, coins, remote) => {
    const phases = new Set<string>();
    let checked = 0;
    for (const seed of [3, 8]) {
      const rand = lcg(seed + 100);
      let dealt: unknown;
      for (const [room, now] of rooms(extras, seed, coins, remote)) {
        const g: GameState = room.game!;
        phases.add(g.phase === 'notte' ? g.nightStep : g.phase);
        for (const m of room.members) {
          const pid = room.seat[m.id];
          const view = viewFor(room, m.id, now);
          expect(view.full).toBeNull();
          expect(view.log).toEqual([]);
          // I ruoli in partita restano quelli distribuiti, anche dopo che qualcuno è uscito.
          expect(view.game!.roles).toEqual((dealt ??= view.game!.roles));
          for (const r of view.game!.roles!) expect(Object.keys(r).sort()).toEqual(['n', 'role']);
          const other = viewFor(otherSecrets(room, pid, rand), m.id, now);
          expect(other, `${m.name} (${g.players.find((p) => p.id === pid)?.role}), notte ${g.night}, ${g.phase} ${g.nightStep}, seme ${seed}`).toEqual(view);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(500);
    expect(phases).toContain('lupi');
    expect(phases).toContain('giorno');
  }, 30_000);

  it('i bot difficili sanno solo quello che saprebbe una persona al loro posto', () => {
    let checked = 0;
    let lines = 0;
    for (const seed of [3, 8, 12]) {
      const rand = lcg(seed + 300);
      for (const [room, now] of rooms(ALL, seed, true, false, true)) {
        lines = Math.max(lines, room.talk?.length ?? 0);
        for (const p of room.game!.players) {
          const other = otherSecrets(room, p.id, rand);
          // Quando si esce, e se al voto, lo sanno tutti.
          other.game!.players.forEach((x, i) => (x.death = room.game!.players[i].death));
          expect(mindOf(other, other.game!.players.find((x) => x.id === p.id)!), `${p.role}, notte ${room.game!.night}`).toEqual(mindOf(room, p));
          const memberId = Object.keys(room.seat).find((id) => room.seat[id] === p.id)!;
          for (const l of viewFor(room, memberId, now).game!.talk ?? []) expect(Object.keys(l).sort()).toEqual(['from', 'id', 'n', 'text']);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(500);
    expect(lines).toBeGreaterThan(5);
  }, 30_000);

  it.each(TABLES)('le scelte del tavolo negli appunti dicono solo ciò che hanno sentito tutti: %s', (_, extras, coins, remote) => {
    const labels = new Set<string>();
    for (const seed of [3, 8, 12]) {
      const rand = lcg(seed + 200);
      let last: Room | null = null;
      for (const [room] of rooms(extras, seed, coins, remote)) {
        if (last?.game?.id === room.game!.id && last.game !== room.game) {
          const notes = tableNotes(last.game, room.game!, false);
          for (const x of notes) labels.add(x.label);
          // Con altre carte, altre mosse notturne e un'altra vittima dei lupi gli appunti restano questi.
          expect(tableNotes(otherSecrets(last, undefined, rand).game!, otherSecrets(room, undefined, rand).game!, false)).toEqual(notes);
        }
        last = room;
      }
    }
    expect([...labels]).toEqual(expect.arrayContaining(['Fuori nella notte', 'Votazione', 'Fuori al voto', ...(coins ? ['Monete'] : [])]));
    if (extras.length) expect([...labels]).toEqual(expect.arrayContaining(['Gufo', 'Pettegola', 'Fantasma', 'Burattinaio']));
  }, 30_000);
});

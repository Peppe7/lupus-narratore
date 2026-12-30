import { describe, expect, it } from 'vitest';
import { awakeWolves, chronicle, isWolf, type ExtraRole, type GameAction, type GameState } from '../../logic';
import { sayLines } from '../narration';
import type { ClientMsg, Task } from '../protocol';
import { isOwnerKey } from '../owner';
import { handle, newRoom, playingMembers, speechMs, startBlock, upgradeRoom, sync, setOwner, tick, setOnline, viewFor } from '../room';

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const NAMES = ['Anna', 'Bea', 'Carlo', 'Dario', 'Elsa', 'Fabio', 'Gina', 'Ugo', 'Ivo', 'Lia', 'Mara'];

class Table {
  room = newRoom('TEST');
  now = 1_000_000;
  rand = seeded(3);
  ids: string[] = [];

  send(member: string | null, msg: ClientMsg): string | undefined {
    const out = handle(this.room, member, msg, this.now, this.rand);
    this.room = out.room;
    if (out.memberId && msg.t === 'join') this.ids.push(out.memberId);
    return out.error;
  }
  ok(member: string | null, msg: ClientMsg) {
    const err = this.send(member, msg);
    if (err) throw new Error(`${msg.t}: ${err}`);
  }
  advance() {
    if (!this.room.scheduled) throw new Error('Il narratore non ha programmato il prossimo passo.');
    this.now = this.room.scheduled.at;
    this.room = tick(this.room, this.now, this.rand);
  }
  get g() {
    return this.room.game!;
  }
  /** Id del membro seduto al posto del giocatore. */
  member(pid: string): string {
    return Object.entries(this.room.seat).find(([, p]) => p === pid)![0];
  }
  /** Aspetta che il narratore automatico lasci questo passo della notte. */
  untilLeft(step: string) {
    if (this.g.phase === 'notte' && this.g.nightStep === step) this.advance();
  }
  /** Narratore al Tavolo: la mossa che registra chi narra. */
  move(narrator: string, action: GameAction) {
    this.ok(narrator, { t: 'table', action, seq: viewFor(this.room, narrator, this.now).table!.seq });
  }
  withRole(role: string) {
    return this.g.players.filter((p) => p.role === role);
  }
}

function setup(mode: 'auto' | 'tavolo', players = 10, extras: ExtraRole[] = ['lupetto']): Table {
  const t = new Table();
  const n = mode === 'tavolo' ? players + 1 : players;
  for (let i = 0; i < n; i++) t.ok(null, { t: 'join', name: NAMES[i] ?? `Nome ${i}`, token: `token-${i}-xxxx` });
  t.ok(t.ids[0], { t: 'config', config: { mode, extras } });
  if (mode === 'tavolo') t.ok(t.ids[0], { t: 'narrator', id: t.ids[0] });
  t.ok(t.ids[0], { t: 'start' });
  return t;
}

/** Una notte in cui i lupi uccidono `victim` e tutti gli altri fanno scelte innocue. */
function playNight(t: Table, victim: string) {
  t.untilLeft('intro');
  expect(t.g.nightStep).toBe('sospetti');
  for (const pid of t.g.draft.suspectOrder) t.ok(t.member(pid), { t: 'suspect', target: null });
  expect(t.g.nightStep).toBe('lupi');
  const pack = awakeWolves(t.g);
  for (const w of pack) t.ok(t.member(w.id), { t: 'wolfPick', pick: { kind: 'uccidi', target: victim } });
  for (const w of pack) t.ok(t.member(w.id), { t: 'wolfReady', ready: true });
  expect(t.g.nightStep).toBe('tenente');
  const ten = t.withRole('tenente')[0];
  if (ten.alive) {
    const target = t.g.players.find((p) => p.alive && p.id !== t.g.lastProtected && p.id !== victim)!.id;
    t.ok(t.member(ten.id), { t: 'protect', target });
  }
  t.untilLeft('tenente');
  const lup = t.withRole('lupetto')[0];
  if (lup) {
    expect(t.g.nightStep).toBe('lupetto');
    if (lup.alive && t.g.lupettoTransformedNight === null) t.ok(t.member(lup.id), { t: 'ack' });
    t.untilLeft('lupetto');
  }
  expect(t.g.nightStep).toBe('veggente');
  const seer = t.withRole('veggente')[0];
  if (seer.alive) {
    const target = t.g.players.find((p) => p.alive && p.id !== seer.id)!.id;
    t.ok(t.member(seer.id), { t: 'see', targets: [target] });
    t.ok(t.member(seer.id), { t: 'ack' });
  }
  t.untilLeft('veggente');
  expect(t.g.nightStep).toBe('giro');
  t.untilLeft('giro');
}

describe('stanza online', () => {
  it('sala d’attesa: il primo è l’host, nomi unici, bastano 3 giocatori', () => {
    const t = new Table();
    t.ok(null, { t: 'join', name: 'Anna', token: 'token-a-xxxx' });
    expect(t.send(null, { t: 'join', name: 'anna', token: 'token-b-xxxx' })).toMatch(/c’è già Anna/);
    expect(t.room.hostId).toBe(t.ids[0]);
    t.ok(t.ids[0], { t: 'config', config: { mode: 'auto' } });
    expect(t.send(t.ids[0], { t: 'start' })).toMatch(/almeno 3/);
    // Rientrare con lo stesso codice non crea un nuovo membro.
    t.ok(null, { t: 'join', name: 'Anna', token: 'token-a-xxxx' });
    expect(t.room.members).toHaveLength(1);
  });

  it('ognuno vede solo il proprio ruolo; i lupi vedono il branco; al tavolo chi narra vede tutto', () => {
    const t = setup('auto');
    expect(t.g.players).toHaveLength(10);
    const wolf = t.withRole('lupo')[0];
    const citizen = t.withRole('cittadino')[0];
    const vc = viewFor(t.room, t.member(citizen.id), t.now);
    expect(vc.me.role).toBe('cittadino');
    expect(vc.game!.players.filter((p) => p.role).map((p) => p.id)).toEqual([citizen.id]);
    expect(vc.full).toBeNull();
    const vw = viewFor(t.room, t.member(wolf.id), t.now);
    expect(vw.game!.players.filter((p) => p.wolf).length).toBe(2);
    // Con il narratore automatico nessuno conduce, nemmeno chi gestisce la stanza.
    expect(t.ids.map((id) => viewFor(t.room, id, t.now)).filter((v) => v.me.narrator || v.me.seesAll || v.full)).toEqual([]);
    const live = setup('tavolo');
    expect(live.g.players).toHaveLength(10);
    const vn = viewFor(live.room, live.room.narratorId!, live.now);
    expect(vn.me.narrator).toBe(true);
    expect(vn.game!.players.every((p) => p.role)).toBe(true);
  });

  it('monete: 4 su 9 non bastano, serve la maggioranza anche sul destinatario', () => {
    const t = setup('auto');
    playNight(t, t.withRole('cittadino')[0].id);
    t.g.coins = 2;
    t.room = sync(t.room, t.now, t.rand);
    const alive = t.g.players.filter((p) => p.alive);
    const ids = alive.map((p) => t.member(p.id));
    ids.forEach((id, i) => t.ok(id, { t: 'coinPower', power: i < 4 ? 'scudo' : i < 7 ? 'doppioVoto' : 'rimanda' }));
    expect(t.room.pending.coinPowerRunoff).toEqual(['scudo', 'doppioVoto']);
    expect(t.send(ids[0], { t: 'coinPower', power: 'rimanda' })).toBeTruthy();
    ids.forEach((id, i) => t.ok(id, { t: 'coinPower', power: i < 5 ? 'scudo' : 'doppioVoto' }));
    expect(t.room.pending.coinWinner).toBe('scudo');
    ids.forEach((id, i) => t.ok(id, { t: 'coinTarget', target: alive[i < 4 ? 0 : i < 7 ? 1 : 2].id }));
    expect(t.room.pending.coinTargetRunoff).toEqual([alive[0].id, alive[1].id]);
    expect(t.send(ids[0], { t: 'coinTarget', target: alive[2].id })).toBeTruthy();
    ids.forEach((id, i) => t.ok(id, { t: 'coinTarget', target: alive[i < 5 ? 1 : 0].id }));
    expect(t.g.shield).toBe(alive[1].id);
    expect(t.g.coins).toBe(0);
  });

  it.each(['scelta', 'potere', 'destinatario'] as const)('monete: distingue il motivo del rinvio (%s)', (reason) => {
    const t = setup('auto');
    playNight(t, t.withRole('cittadino')[0].id);
    t.g.coins = 2;
    t.room = sync(t.room, t.now, t.rand);
    const alive = t.g.players.filter((p) => p.alive);
    const ids = alive.map((p) => t.member(p.id));
    if (reason === 'scelta') ids.forEach((id) => t.ok(id, { t: 'coinPower', power: 'rimanda' }));
    else if (reason === 'potere') {
      for (let round = 1; round <= 2; round++)
        ids.forEach((id, i) => t.ok(id, { t: 'coinPower', power: i < 3 ? 'rimanda' : i < 6 ? 'scudo' : 'doppioVoto' }));
    } else {
      ids.forEach((id) => t.ok(id, { t: 'coinPower', power: 'scudo' }));
      for (let round = 1; round <= 2; round++)
        ids.forEach((id, i) => t.ok(id, { t: 'coinTarget', target: alive[i % 3].id }));
    }
    expect(t.g.morning!.coinDecision).toEqual({ kind: 'rimanda', reason });
    expect(t.g.coins).toBe(2);
    const log = t.g.log.at(-1)!;
    expect(log.text).toContain(reason === 'scelta' ? 'sceglie' : reason);
    expect(chronicle([log])[0].rows[0].text).toBe(log.text);
  });

  it('si gioca in quanti si vuole: finiti i ruoli, il resto sono cittadini', () => {
    for (const n of [3, 4, 9, 16, 30]) {
      const t = setup('auto', n, []);
      expect(t.g.players).toHaveLength(n);
      expect(t.withRole('lupetto')).toHaveLength(0);
      expect(t.withRole('cittadino')).toHaveLength(n - 2 - t.withRole('lupo').length);
    }
    // I ruoli si scelgono anche mentre si aspettano gli altri: i conti si fanno per iniziare.
    const t = new Table();
    for (let i = 0; i < 4; i++) t.ok(null, { t: 'join', name: NAMES[i], token: `token-${i}-xxxx` });
    t.ok(t.ids[0], { t: 'config', config: { mode: 'auto', extras: ['lupetto', 'gufo'] } });
    expect(startBlock(t.room)).toMatch(/Con 4 giocatori i ruoli facoltativi possono essere al massimo 1/);
    t.ok(t.ids[0], { t: 'config', config: { extras: ['lupetto'], wolves: 2 } });
    expect(startBlock(t.room)).toMatch(/Con 4 giocatori e questi ruoli i lupi possono essere al massimo 1/);
    t.ok(t.ids[0], { t: 'config', config: { wolves: null } });
    t.ok(t.ids[0], { t: 'start' });
    expect(playingMembers(t.room)).toHaveLength(4);
  });

  it('una partita iniziata quando il lupetto c’era sempre continua ad averlo', () => {
    const t = setup('auto');
    const old = structuredClone(t.room);
    old.game!.version = 1;
    delete old.game!.settings.extras;
    old.config.extras = [];
    t.room = upgradeRoom(old);
    expect(t.g).toMatchObject({ version: 2, settings: { extras: ['lupetto'] } });
    expect(t.room.config.extras).toEqual(['lupetto']);
    playNight(t, t.withRole('cittadino')[0].id);
    expect(t.g.phase).toBe('mattina');
    // Una partita nuova non cambia.
    const fresh = setup('auto', 10, []).room;
    expect(upgradeRoom(fresh).game!.settings.extras).toBeUndefined();
  });

  it.each<ExtraRole[][]>([[['lupetto']], [[]]])('partita completa con il narratore automatico (%s)', (extras) => {
    const t = setup('auto', 10, extras);
    expect(t.room.narratorId).toBeNull();
    for (let night = 0; night < 10 && t.g.phase !== 'fine'; night++) {
      const victim = t.g.players.find((p) => p.alive && !isWolf(t.g, p) && p.role !== 'lupetto')!;
      playNight(t, victim.id);
      if (ended(t)) break;
      expect(t.g.phase).toBe('mattina');
      t.advance();
      expect(t.g.day?.step).toBe('discussione');
      // Tutti pronti a votare: si passa al voto senza aspettare il timer.
      for (const p of t.g.players.filter((x) => x.alive)) {
        if (t.g.day?.step !== 'discussione') break;
        t.ok(t.member(p.id), { t: 'readyToVote' });
      }
      expect(t.g.day?.step).toBe('voto');
      const target = t.g.players.find((p) => p.alive && isWolf(t.g, p))!;
      for (const p of t.g.players.filter((x) => x.alive))
        t.ok(t.member(p.id), { t: 'vote', target: p.id === target.id ? null : target.id });
      if (ended(t)) break;
      expect(t.g.day?.eliminated).toBe(target.id);
      t.advance();
    }
    expect(t.g.phase).toBe('fine');
    expect(t.g.winner).toBe('villaggio');
  });

  it('dopo una notte chi è morto non scopre le carte, e la discussione dura quanto si è scelto', () => {
    const t = setup('auto');
    const victim = t.g.players.find((p) => p.alive && p.role === 'cittadino')!;
    playNight(t, victim.id);
    expect(t.g.phase).toBe('mattina');
    expect(t.g.players.find((p) => p.id === victim.id)!.alive).toBe(false);
    // Il morto non scopre le carte degli altri.
    expect(viewFor(t.room, t.member(victim.id), t.now)).toMatchObject({ full: null, log: [], me: { seesAll: false } });
    t.advance();
    expect(t.g.day?.step).toBe('discussione');
    const { openAt } = t.room.pending;
    expect(t.room.timer).toEqual({ endsAt: openAt! + 3 * 60_000, total: 3 * 60_000 });
    expect(t.send(t.ids[1], { t: 'timer', action: 'add' })).toMatch(/gestisce la stanza/);
    t.ok(t.ids[0], { t: 'timer', action: 'add' });
    expect(t.room.timer).toEqual({ endsAt: openAt! + 4 * 60_000, total: 4 * 60_000 });
    t.advance();
    expect(t.now).toBe(openAt! + 4 * 60_000);
    expect(t.g.day?.step).toBe('voto');
    expect(t.send(t.ids[0], { t: 'timer', action: 'add' })).toMatch(/non disponibile/);
  });

  it('lupi: si decide solo quando tutto il branco è pronto; cambiare scelta azzera i pronti', () => {
    const t = setup('auto');
    t.untilLeft('intro');
    for (const pid of t.g.draft.suspectOrder) t.ok(t.member(pid), { t: 'suspect', target: null });
    const [a, b] = awakeWolves(t.g).map((w) => t.member(w.id));
    const v1 = t.withRole('cittadino')[0].id;
    const v2 = t.withRole('cittadino')[1].id;
    const kill = (target: string) => ({ t: 'wolfPick', pick: { kind: 'uccidi', target } }) as const;
    const task = (id: string) => viewFor(t.room, id, t.now).task as Extract<Task, { k: 'wolves' }>;
    t.ok(a, kill(v1));
    // Il compagno vede la proposta, ma da soli non si conferma.
    expect(task(b).picks).toEqual({ [t.room.seat[a]]: { kind: 'uccidi', target: v1 } });
    expect(t.send(a, { t: 'wolfReady', ready: true })).toMatch(/stessa vittima/);
    t.ok(b, kill(v1));
    t.ok(a, { t: 'wolfReady', ready: true });
    // La chat la leggono solo i lupi.
    t.ok(a, { t: 'wolfChat', text: ' meglio lui ' });
    expect(task(b).chat.map((m) => m.text)).toEqual(['meglio lui']);
    expect(t.send(t.member(v1), { t: 'wolfChat', text: 'ciao' })).toMatch(/turno dei lupi/);
    expect(JSON.stringify(viewFor(t.room, t.member(v1), t.now))).not.toContain('meglio lui');
    t.ok(b, kill(v2));
    t.ok(a, kill(v2));
    expect(t.room.pending.wolfReady).toEqual({});
    t.ok(b, { t: 'wolfReady', ready: true });
    expect(t.g.nightStep).toBe('lupi');
    t.ok(a, { t: 'wolfReady', ready: true });
    expect(t.g.nightStep).toBe('tenente');
    expect(t.g.draft.wolves).toEqual({ kind: 'uccidi', target: v2 });
    expect(JSON.stringify(t.room)).not.toContain('meglio lui');
    expect(viewFor(t.room, b, t.now).me.notes.map((n) => n.label)).toEqual(['Sospetto', 'Vittima']);
    // Un cittadino non può fare la mossa dei lupi.
    expect(t.send(t.member(v1), { t: 'wolfReady', ready: true })).toMatch(/turno dei lupi/);
  });

  it('narratore automatico: bot e passi automatici aspettano che la frase sia finita', () => {
    const t = setup('auto');
    const open = viewFor(t.room, t.ids[0], t.now).game!.openAt!;
    expect(open - t.now).toBe(speechMs(sayLines(t.g), NAMES));
    expect(open - t.now).toBeGreaterThan(3000);
    expect(t.room.scheduled!.at).toBeGreaterThan(open);
    // Al tavolo parla chi narra: non c'è niente da aspettare.
    const h = setup('tavolo');
    expect(viewFor(h.room, h.ids[1], h.now).game!.openAt).toBeNull();
  });

  it('il turno di un ruolo dura uguale se è vivo, veloce o fuori; il timer parte a voce finita', () => {
    const t = setup('auto');
    t.untilLeft('intro');
    for (const pid of t.g.draft.suspectOrder) t.ok(t.member(pid), { t: 'suspect', target: null });
    for (const w of awakeWolves(t.g)) t.ok(t.member(w.id), { t: 'wolfPick', pick: { kind: 'uccidi', target: t.withRole('cittadino')[0].id } });
    for (const w of awakeWolves(t.g)) t.ok(t.member(w.id), { t: 'wolfReady', ready: true });
    const ten = t.member(t.withRole('tenente')[0].id);
    const { openAt, floor } = t.room.pending;
    expect(floor).toBeGreaterThanOrEqual(10000);
    t.ok(ten, { t: 'protect', target: t.withRole('veggente')[0].id });
    // Ha già scelto: niente più da fare, ma si passa oltre solo a turno finito.
    expect(viewFor(t.room, ten, t.now).task).toBeNull();
    expect(t.g.nightStep).toBe('tenente');
    expect(t.room.scheduled!.at).toBe(openAt! + floor!);
    t.untilLeft('tenente');
    expect(t.g.draft.protect).toBe(t.withRole('veggente')[0].id);
    t.room.game = { ...t.g, phase: 'giorno', day: { step: 'discussione', round: 1, candidates: null, lastTally: null, eliminated: null, finalTie: false } };
    t.room = sync(t.room, t.now, t.rand);
    expect(t.room.timer!.endsAt).toBe(t.room.pending.openAt! + t.room.timer!.total);
  });

  it('la falsa traccia sul veggente non viene rifiutata (lo rivelerebbe) ma va sprecata', () => {
    const t = setup('auto');
    t.untilLeft('intro');
    for (const pid of t.g.draft.suspectOrder) t.ok(t.member(pid), { t: 'suspect', target: null });
    const pack = awakeWolves(t.g).map((w) => t.member(w.id));
    const seer = t.withRole('veggente')[0].id;
    const victim = t.withRole('cittadino')[0].id;
    for (const w of pack) t.ok(w, { t: 'wolfPick', pick: { kind: 'uccidi', target: victim } });
    t.ok(pack[0], { t: 'wolfTrail', target: seer });
    // Anche sulla falsa traccia serve l'accordo.
    expect(t.send(pack[0], { t: 'wolfReady', ready: true })).toMatch(/falsa traccia/);
    t.ok(pack[1], { t: 'wolfTrail', target: seer });
    for (const w of pack) t.ok(w, { t: 'wolfReady', ready: true });
    expect(t.g.nightStep).toBe('tenente');
    expect(t.g.draft.falseTrail).toBeNull();
    expect(t.g.used.falsaTraccia).toBe(true);
    expect(t.g.powers).toMatchObject({ falsaTraccia: 1, tracceSprecate: 1, tracceRiuscite: 0 });
    expect(viewFor(t.room, pack[0], t.now).log).toEqual([]);
    expect(viewFor(t.room, pack[0], t.now).full).toBeNull();
  });
});

function ended(t: Table): boolean {
  return t.room.game!.phase === 'fine';
}

describe('appunti e riavvio', () => {
  it('ognuno ritrova fra i suoi appunti il sospetto dato', () => {
    const t = setup('auto');
    t.untilLeft('intro');
    const wolf = t.withRole('lupo')[0];
    const order = [...t.g.draft.suspectOrder];
    const target = (id: string) => (id === wolf.id ? null : wolf.id);
    // Cambiare idea prima che tutti abbiano indicato non lascia tracce.
    t.ok(t.member(order[0]), { t: 'suspect', target: null });
    for (const id of order) t.ok(t.member(id), { t: 'suspect', target: target(id) });
    for (const p of t.g.players) {
      const notes = viewFor(t.room, t.member(p.id), t.now).me.notes;
      expect(notes, p.role).toMatchObject([{ k: 'notte', n: 1, label: 'Sospetto', text: p.id === wolf.id ? 'nessuno' : wolf.name }]);
    }
  });

  it('ferma o ricomincia a partita in corso solo chi ha creato l’app', () => {
    const t = setup('auto');
    const [host, boss] = t.ids;
    const first = t.g.id;
    expect(t.send(host, { t: 'restart', to: 'carte' })).toMatch(/Non puoi/);
    expect(t.send(host, { t: 'lobby' })).toBeTruthy();
    expect(t.g.id).toBe(first);
    t.room = setOwner(t.room, boss);
    expect(viewFor(t.room, host, t.now).me.canRestart).toBe(false);
    expect(viewFor(t.room, boss, t.now).me.canRestart).toBe(true);
    t.untilLeft('intro');
    for (const id of t.g.draft.suspectOrder) t.ok(t.member(id), { t: 'suspect', target: null });
    t.now += 1000;
    t.ok(boss, { t: 'restart', to: 'carte' });
    expect(t.g.id).not.toBe(first);
    expect([t.g.night, t.g.nightStep, t.g.players.length]).toEqual([1, 'intro', 10]);
    expect(viewFor(t.room, host, t.now).game!.restarted).toBe(true);
    expect(Object.values(t.room.notes).flat().filter((n) => n.label === 'Sospetto')).toEqual([]);
    // La nuova partita va avanti da sola.
    t.untilLeft('intro');
    expect(t.g.nightStep).toBe('sospetti');
    // Anche in pausa.
    t.ok(host, { t: 'pause', paused: true });
    t.ok(boss, { t: 'restart', to: 'sala' });
    expect([t.room.stage, t.room.pausedAt]).toEqual(['lobby', undefined]);
    expect(viewFor(t.room, host, t.now).notice?.text).toBe('Bea ha fermato la partita.');
    t.ok(host, { t: 'start' });
    expect(viewFor(t.room, host, t.now).game!.restarted).toBe(false);
  });

  it('chi ha creato l’app ferma la partita anche con il Narratore al Tavolo', () => {
    const t = setup('tavolo');
    const [narr, boss, other] = t.ids;
    expect(t.send(boss, { t: 'restart', to: 'sala' })).toMatch(/Non puoi/);
    t.room = setOwner(t.room, boss);
    expect([narr, boss, other].map((id) => viewFor(t.room, id, t.now).me.canRestart)).toEqual([false, true, false]);
    const first = t.g.id;
    t.move(narr, { type: 'NEXT' });
    t.now += 1000;
    t.ok(boss, { t: 'restart', to: 'carte' });
    expect(t.g.id).not.toBe(first);
    expect([t.g.nightStep, t.room.narratorId, t.room.seat[narr]]).toEqual(['intro', narr, undefined]);
    const view = viewFor(t.room, narr, t.now);
    expect([view.me.narrator, view.game!.restarted]).toEqual([true, true]);
    // A condurre resta chi narra.
    t.move(narr, { type: 'NEXT' });
    expect(t.g.nightStep).toBe('sospetti');
    t.ok(boss, { t: 'restart', to: 'sala' });
    expect([t.room.stage, t.room.game, t.room.narratorId]).toEqual(['lobby', null, narr]);
    // Chi narra può anche essersene andato: per ripartire si sceglie di nuovo dalla sala.
    t.ok(narr, { t: 'start' });
    t.ok(narr, { t: 'leave' });
    const going = t.g.id;
    expect(t.send(boss, { t: 'restart', to: 'carte' })).toMatch(/narratore/i);
    expect(t.g.id).toBe(going);
    t.ok(boss, { t: 'restart', to: 'sala' });
    expect(t.room.stage).toBe('lobby');
  });

  it('chi narra al tavolo termina la partita da solo, ma non dà nuove carte', () => {
    const t = setup('tavolo');
    const [host, narr, other] = t.ids;
    // Chi narra può non essere chi gestisce la stanza.
    t.ok(host, { t: 'restart', to: 'sala' });
    expect([t.room.stage, t.room.game]).toEqual(['lobby', null]);
    t.ok(host, { t: 'narrator', id: narr });
    t.ok(host, { t: 'start' });
    const going = t.g.id;
    expect(t.send(narr, { t: 'restart', to: 'carte' })).toMatch(/Non puoi ricominciare/);
    for (const id of [host, other]) expect(t.send(id, { t: 'restart', to: 'sala' })).toMatch(/Non puoi fermare/);
    expect(t.g.id).toBe(going);
    t.move(narr, { type: 'NEXT' });
    t.ok(narr, { t: 'restart', to: 'sala' });
    expect([t.room.stage, t.room.game, t.room.narratorId]).toEqual(['lobby', null, narr]);
    expect(viewFor(t.room, other, t.now).notice?.text).toMatch(/ ha fermato la partita\.$/);
    expect(t.send(narr, { t: 'restart', to: 'sala' })).toMatch(/Non puoi/);
    // Con il narratore automatico chi era stato scelto non ha più questo potere.
    t.ok(host, { t: 'config', config: { mode: 'auto' } });
    t.ok(host, { t: 'start' });
    expect(t.send(narr, { t: 'restart', to: 'sala' })).toMatch(/Non puoi/);
  });

  it('codici sbagliati non danno i permessi di chi ha creato l’app', async () => {
    for (const k of ['', 'CAPO-AAAA-AAAA-AAAA-AAAA', null, 7, 'x'.repeat(5000)]) expect(await isOwnerKey(k)).toBe(false);
  });

  it('mentre si sceglie si rivedono i propri sospetti e i propri voti', () => {
    const t = setup('auto');
    const wolf = t.withRole('lupo')[0];
    const victim = t.withRole('cittadino')[0];
    playNight(t, victim.id);
    t.advance();
    for (const p of t.g.players.filter((x) => x.alive)) if (t.g.day?.step === 'discussione') t.ok(t.member(p.id), { t: 'readyToVote' });
    for (const p of t.g.players.filter((x) => x.alive)) t.ok(t.member(p.id), { t: 'vote', target: p.id === wolf.id ? null : wolf.id });
    const past = (role: string) => viewFor(t.room, t.member(t.withRole(role).at(-1)!.id), t.now).me.notes.map((n) => `${n.k} ${n.n} ${n.label}: ${n.text}`);
    expect(past('cittadino')).toEqual(['notte 1 Sospetto: nessuno', `giorno 1 Voto: ${wolf.name}`]);
    expect(past('lupo')).toContain(`notte 1 Vittima: ${victim.name}`);
    expect(past('tenente')[1]).toMatch(/Hai protetto/);
    const day = chronicle(t.g.log).find((s) => s.kind === 'giorno')!;
    expect(day.rows[0].votes![0]).toMatchObject({ target: wolf.name });
    expect(day.rows[0].votes![0].by).toHaveLength(8);
    expect(day.outcome[0].text).toMatch(/esce/);
  });

  it('il narratore dà la buonanotte a chi ha finito prima di chiamare il ruolo dopo', () => {
    const g = (nightStep: string) => ({ ...setup('auto').g, nightStep }) as GameState;
    const says = (step: string) => sayLines(g(step));
    expect(says('tenente')[0]).toBe('Buonanotte lupi.');
    expect(says('tenente').at(-1)).toBe('Buongiorno tenente, chi vuoi proteggere?');
    expect(says('giro')[0]).toBe('Buonanotte veggente.');
    expect(sayLines(g('giro'), false)).toEqual(['Buonanotte veggente.']);
  });

  it('da un altro dispositivo ci si riprende il posto con lo stesso nome, solo se è libero e con una conferma', () => {
    const t = setup('auto');
    const id = t.ids[3];
    const name = t.room.members.find((m) => m.id === id)!.name;
    const role = viewFor(t.room, id, t.now).me.role;
    const join = (msg: object) => handle(t.room, null, { t: 'join', name, token: 'token-nuovo-xx', ...msg }, t.now, Math.random);
    expect(join({})).toMatchObject({ back: true });
    // Risulta collegato: nessuno può prendergli il posto.
    expect(join({ back: true })).toMatchObject({ back: true, busy: id });
    t.room = setOnline(t.room, id, false);
    const asked = join({ back: true });
    expect(asked).toMatchObject({ waiting: true });
    expect(asked.memberId).toBeUndefined();
    t.room = asked.room;
    // La richiesta arriva solo a chi gestisce la stanza.
    expect(viewFor(t.room, t.ids[0], t.now).claims).toEqual([{ id, name }]);
    expect(viewFor(t.room, t.ids[1], t.now).claims).toEqual([]);
    expect(t.send(t.ids[1], { t: 'admit', id, yes: true })).toMatch(/gestisce/);
    t.ok(t.ids[0], { t: 'admit', id, yes: true });
    const out = join({});
    expect(out.memberId).toBe(id);
    expect(viewFor(out.room, id, t.now).me.role).toBe(role);
    expect(viewFor(out.room, t.ids[0], t.now)).toMatchObject({ claims: [], notice: { text: expect.stringContaining(name) } });
    // Un nome mai visto non entra a partita cominciata.
    expect(handle(t.room, null, { t: 'join', name: 'Intruso', token: 'token-intruso', back: true }, t.now, Math.random).error).toMatch(/già cominciata/);
  });
});

it('mantiene lo stesso inizio musica per tutti e lo cambia al mattino', () => {
  const t = setup('auto');
  const since = (i: number) => viewFor(t.room, t.ids[i], t.now).game!.musicSince;
  const start = t.now;
  expect(since(0)).toBe(start);
  t.advance();
  expect(since(1)).toBe(start);
  const victim = t.withRole('cittadino')[0];
  playNight(t, victim.id);
  expect(t.g.phase).toBe('mattina');
  const morning = since(0);
  expect(morning).toBeGreaterThan(start);
  t.advance();
  expect(since(2)).toBe(morning);
});

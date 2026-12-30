import { describe, expect, it } from 'vitest';
import { awakeWolves, EXTRA_ROLES, type ExtraRole, type GameState } from '../../logic';
import type { ClientMsg, RoomConfig } from '../protocol';
import { handle, newRoom, nextWake, playingMembers, setOnline, startBlock, sync, tick, upgradeRoom, viewFor, type Room } from '../room';

/**
 * Il Narratore Remoto non c'è più, ma ne restano le stanze salvate e i telefoni con l'app di prima.
 * In sala diventano stanze con il Narratore Automatico; una partita in corso va avanti da dov'era, senza perdere niente.
 */
const NOW = 1_000_000;
const MINUTE = 60_000;
const old = (mode: string) => ({ mode }) as unknown as Partial<RoomConfig>;

function table(people: number, extras: ExtraRole[] = [], seed = 5) {
  let s = seed;
  const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const t = {
    room: newRoom('REMOTO') as Room,
    now: NOW,
    ids: [] as string[],
    send(id: string | null, msg: ClientMsg) {
      const out = handle(t.room, id, msg, t.now, rand);
      t.room = out.room;
      return out;
    },
    enter: (i: number) => t.send(null, { t: 'join', name: `Nome ${i}`, token: `token-rem-${i}` }).memberId!,
    /** La stanza come la salvava il server di prima, dopo che tutti si sono scollegati per l'aggiornamento. */
    asBefore(patch: Partial<Room> = {}, mode = 'remoto') {
      const room = structuredClone(t.room);
      room.config = { ...room.config, ...old(mode) };
      return { ...room, ...patch };
    },
    /** Il server nuovo la rilegge e i telefoni si ricollegano. */
    reopen(saved: Room) {
      t.room = upgradeRoom(structuredClone(saved), t.now);
      for (const i of t.ids.keys()) expect(t.enter(i)).toBe(t.ids[i]);
    },
    sync: () => void (t.room = sync(t.room, t.now, rand)),
    tick() {
      const at = nextWake(t.room);
      if (at == null) throw new Error('Partita ferma');
      t.now = Math.max(t.now, at);
      t.room = tick(t.room, t.now, rand);
    },
    view: (id: string) => viewFor(t.room, id, t.now),
    get g() {
      return t.room.game!;
    },
  };
  for (let i = 0; i < people; i++) t.ids.push(t.enter(i));
  t.send(t.ids[0], { t: 'config', config: { extras } });
  return t;
}

/** Una partita a cui manca solo di essere salvata: conduce la prima persona, che non ha un posto. */
function running(players = 10, extras: ExtraRole[] = ['lupetto'], seed?: number) {
  const t = table(players + 1, extras, seed);
  // Il Narratore al Tavolo distribuisce le carte allo stesso modo: a tutti tranne che a chi narra.
  t.send(t.ids[0], { t: 'config', config: { mode: 'tavolo' } });
  t.send(t.ids[0], { t: 'narrator', id: t.ids[0] });
  expect(t.send(t.ids[0], { t: 'start' }).error).toBeUndefined();
  expect(t.room.seat[t.ids[0]]).toBeUndefined();
  return t;
}
/** Con chi narrava a mano non c'erano né la fine della frase né la durata del turno. */
const pending = (t: ReturnType<typeof running>, over: Partial<Room['pending']> = {}) => {
  const { openAt: _, floor: __, ...rest } = structuredClone(t.room.pending);
  const g = t.g;
  return { ...rest, key: [g.night, g.phase, g.nightStep, g.day?.step ?? '', g.day?.round ?? '', g.morning?.coinDecision ? 1 : 0].join('|'), since: NOW, ...over };
};
const DAY = { round: 1 as const, candidates: null, lastTally: null, eliminated: null, finalTie: false };

describe('il Narratore Remoto non si sceglie più', () => {
  it('una stanza nuova parte con il Narratore Automatico, senza dover indicare chi narra', () => {
    const t = table(3);
    expect(t.room.config.mode).toBe('auto');
    expect(startBlock(t.room)).toBeNull();
    expect(t.send(t.ids[0], { t: 'start' }).error).toBeUndefined();
    expect(t.g.players).toHaveLength(3);
  });

  it.each(['remoto', 'umano', 'altro'])('chi lo chiede da un’app non aggiornata («%s») ha il Narratore Automatico', (mode) => {
    const t = table(4);
    t.send(t.ids[0], { t: 'config', config: { mode: 'tavolo' } });
    t.send(t.ids[0], { t: 'narrator', id: t.ids[1] });
    expect(t.room.config.mode).toBe('tavolo');
    expect(t.send(t.ids[0], { t: 'config', config: old(mode) }).error).toBeUndefined();
    expect(t.room.config.mode).toBe('auto');
    expect(t.view(t.ids[1]).me.narrator).toBe(false);
    t.send(t.ids[0], { t: 'start' });
    expect(t.g.players).toHaveLength(4);
  });
});

describe('stanze salvate in sala', () => {
  it.each(['remoto', 'umano'])('«%s» diventa automatico e gioca anche chi narrava; le altre impostazioni restano', (mode) => {
    const t = table(5, ['gufo']);
    t.send(t.ids[0], { t: 'config', config: { minutes: 7, coins: false } });
    const saved = t.asBefore({ narratorId: t.ids[2] }, mode);
    t.reopen(saved);
    expect(t.room.config).toEqual({ ...saved.config, mode: 'auto' });
    expect(playingMembers(t.room)).toHaveLength(5);
    expect(t.view(t.ids[2]).members.some((m) => m.narrator)).toBe(false);
    expect(t.view(t.ids[0]).startBlock).toBeNull();
    // Passando al tavolo narra chi era già stato scelto.
    t.send(t.ids[0], { t: 'config', config: { mode: 'tavolo' } });
    expect(t.view(t.ids[2]).me.narrator).toBe(true);
  });

  it('i giocatori di prova lasciano il posto a chi narrava, e una stanza al tavolo o automatica non cambia', () => {
    const t = table(1);
    t.send(t.ids[0], { t: 'config', config: { mode: 'tavolo' } });
    t.send(t.ids[0], { t: 'narrator', id: t.ids[0] });
    t.send(t.ids[0], { t: 'bots', fill: true });
    expect(t.room.members).toHaveLength(11);
    expect(upgradeRoom(t.room)).toBe(t.room);
    const now = upgradeRoom(t.asBefore());
    expect(now.members).toHaveLength(10);
    expect(playingMembers(now)).toHaveLength(10);
    expect(upgradeRoom(now)).toBe(now);
  });

  it('in 31 con chi narrava si dice che uno è di troppo, senza togliere nessuno', () => {
    const t = table(30);
    t.send(t.ids[0], { t: 'config', config: { mode: 'tavolo' } });
    t.ids.push(t.enter(30));
    t.reopen(t.asBefore({ narratorId: t.ids[0] }));
    expect(t.room.members).toHaveLength(31);
    expect(t.view(t.ids[0]).startBlock).toBe('Si gioca al massimo in 30 (ora 31).');
  });
});

describe('partite in corso con il Narratore Remoto', () => {
  it('al turno dei lupi: stesse carte e scelte già fatte, e si va avanti da soli', () => {
    const t = running();
    t.send(t.ids[0], { t: 'table', action: { type: 'NEXT' }, seq: 0 });
    for (const _ of t.g.players) t.send(t.ids[0], { t: 'table', action: { type: 'SUSPECT', target: null }, seq: t.room.seq! });
    expect(t.g.nightStep).toBe('lupi');
    const [a, b] = awakeWolves(t.g).map((w) => Object.keys(t.room.seat).find((m) => t.room.seat[m] === w.id)!);
    const victim = t.g.players.find((p) => p.role === 'cittadino')!.id;
    const pick = { kind: 'uccidi' as const, target: victim };
    const saved = t.asBefore({ past: undefined, seq: undefined, pending: pending(t, { wolfPicks: { [t.room.seat[a]]: pick } }) });
    t.reopen(saved);
    expect(t.g).toEqual(saved.game);
    expect(t.room.seat).toEqual(saved.seat);
    expect(t.room.notes).toEqual(saved.notes);
    expect(t.view(t.ids[1]).notice?.text).toBe('Il Narratore Remoto non c’è più: da qui la partita la porta avanti l’app.');
    // La proposta di prima vale ancora: basta che il compagno sia d'accordo.
    expect(t.view(b).task).toMatchObject({ k: 'wolves', picks: { [t.room.seat[a]]: pick } });
    expect(t.send(b, { t: 'wolfPick', pick }).error).toBeUndefined();
    for (const w of [a, b]) expect(t.send(w, { t: 'wolfReady', ready: true }).error).toBeUndefined();
    expect(t.g.draft.wolves).toEqual(pick);
    // Da qui parla l'app, con i suoi tempi.
    expect(t.g.nightStep).toBe('tenente');
    expect(t.room.pending.openAt).toBeGreaterThan(t.now);
    expect(t.room.pending.floor).toBeGreaterThanOrEqual(10_000);
  });

  it('chi narrava resta a guardare: non vede le carte, non sceglie e non conduce più', () => {
    const t = running();
    t.reopen(t.asBefore({ pending: pending(t), narratorId: t.ids[0] }));
    const v = t.view(t.ids[0]);
    expect(v).toMatchObject({ full: null, table: null, log: [], task: null, me: { narrator: false, seesAll: false, host: true, manages: true } });
    expect(v.me.pid).toBeUndefined();
    expect(v.game!.players.some((p) => p.role || p.wolf)).toBe(false);
    // I comandi della sua app di prima non fanno niente.
    const before = t.room;
    for (const msg of [{ t: 'next' }, { t: 'timer', action: 'start' }, { t: 'timer', action: 'reset' }, { t: 'table', action: { type: 'NEXT' }, seq: 0 }, { t: 'vote', target: null }])
      expect(t.send(t.ids[0], msg as unknown as ClientMsg).error, JSON.stringify(msg)).toBeTruthy();
    expect(t.room).toBe(before);
    // Neanche chi gioca può mandare avanti la partita con un messaggio vecchio.
    expect(t.send(t.ids[1], { t: 'next' } as unknown as ClientMsg).error).toBeTruthy();
    // Chi gestisce la stanza può ancora metterla in pausa, e uscire senza fermare gli altri.
    expect(t.send(t.ids[0], { t: 'pause', paused: true }).error).toBeUndefined();
    expect(t.send(t.ids[0], { t: 'pause', paused: false }).error).toBeUndefined();
    t.send(t.ids[0], { t: 'leave' });
    expect(t.room.notice!.text).toBe('Nome 0 ha lasciato la partita.');
    expect(nextWake(t.room)).not.toBeNull();
  });

  it('in discussione il timer fermo parte intero, quello già avviato continua, e alla fine si vota', () => {
    const day: Partial<GameState> = { phase: 'giorno', day: { ...DAY, step: 'discussione' } };
    const stopped = running();
    stopped.room.game = { ...stopped.g, ...day };
    stopped.room.config.minutes = 4;
    stopped.now += 5 * MINUTE;
    stopped.reopen(stopped.asBefore({ pending: pending(stopped), timer: { endsAt: null, left: 90_000, total: 3 * MINUTE } as unknown as Room['timer'] }));
    expect(stopped.room.timer).toEqual({ endsAt: stopped.now + 4 * MINUTE, total: 4 * MINUTE });
    stopped.tick();
    expect(stopped.g.day!.step).toBe('voto');
    expect(stopped.room.timer).toBeNull();

    const going = running();
    going.room.game = { ...going.g, ...day };
    going.reopen(going.asBefore({ pending: pending(going), timer: { endsAt: NOW + 70_000, left: 70_000, total: 3 * MINUTE } as Room['timer'] }));
    expect(going.room.timer).toMatchObject({ endsAt: NOW + 70_000 });
    going.tick();
    expect([going.g.day!.step, going.now]).toEqual(['voto', NOW + 70_000]);
  });

  it('una discussione in pausa resta in pausa, e alla ripresa ha tutto il suo tempo', () => {
    const t = running();
    t.room.game = { ...t.g, phase: 'giorno', day: { ...DAY, step: 'discussione' } };
    const saved = t.asBefore({ pending: pending(t), pausedAt: NOW, timer: { endsAt: null, left: 3 * MINUTE, total: 3 * MINUTE } as unknown as Room['timer'] });
    t.now += 10 * MINUTE;
    t.reopen(saved);
    expect(t.view(t.ids[1]).game!.paused).toBe(true);
    expect(nextWake(t.room)).toBeNull();
    expect(t.send(t.ids[0], { t: 'pause', paused: false }).error).toBeUndefined();
    expect(t.room.timer!.endsAt).toBe(t.now + 3 * MINUTE);
    expect(nextWake(t.room)).toBe(t.now + 3 * MINUTE);
  });

  it('se chi narrava era già assente la partita continua lo stesso', () => {
    const t = running();
    const saved = { ...t.asBefore({ pending: pending(t) }), narratorAway: true } as Room;
    t.room = setOnline(upgradeRoom(saved, t.now), t.ids[0], false, t.now);
    t.sync();
    t.tick();
    expect(t.g.nightStep).toBe('sospetti');
  });

  it('una partita già finita mostra ancora le carte a tutti, e in sala si torna con il Narratore Automatico', () => {
    const t = running();
    t.room.game = { ...t.g, phase: 'fine', winner: 'lupi' };
    t.reopen(t.asBefore({ pending: pending(t) }));
    expect(t.room.notice).toBeUndefined();
    for (const id of t.ids) expect(t.view(id).game!.players.every((p) => p.role)).toBe(true);
    expect(t.send(t.ids[0], { t: 'lobby' }).error).toBeUndefined();
    expect(t.room).toMatchObject({ stage: 'lobby', config: { mode: 'auto' } });
    expect(t.send(t.ids[0], { t: 'start' }).error).toBeUndefined();
    expect(t.g.players).toHaveLength(11);
  });

  it('da qualunque momento la partita arriva alla fine', () => {
    const moments = new Set<string>();
    for (const [seed, extras] of [[2, []], [6, [...EXTRA_ROLES, 'fantasma']]] as [number, ExtraRole[]][]) {
      const players = extras.length ? 16 : 9;
      // Una partita automatica dà un'istantanea per ogni passo; ognuna si salva come faceva il Narratore Remoto.
      const t = running(players, extras, seed);
      t.reopen(t.asBefore({ pending: pending(t) }));
      const shots: [Room, number][] = [];
      for (let i = 0; i < 3000 && t.g.phase !== 'fine'; i++) {
        const key = `${t.g.phase}|${t.g.phase === 'notte' ? t.g.nightStep : t.g.day?.step ?? ''}|${extras.length}`;
        if (!moments.has(key)) shots.push([t.asBefore({ pending: pending(t, { held: null }), scheduled: null, timer: t.room.timer && ({ endsAt: null, left: 1, total: 1 } as unknown as Room['timer']) }), t.now]);
        moments.add(key);
        t.tick();
      }
      expect(t.g.phase).toBe('fine');
      for (const [saved, at] of shots) {
        t.now = at;
        t.reopen(saved);
        expect(t.g.id).toBe(saved.game!.id);
        for (let i = 0; i < 3000 && t.g.phase !== 'fine'; i++) t.tick();
        expect(t.g.phase, `${saved.game!.phase} ${saved.game!.nightStep} ${saved.game!.day?.step}`).toBe('fine');
        expect(t.g.winner).toBeTruthy();
      }
    }
    expect([...moments]).toEqual(expect.arrayContaining(['notte|intro|0', 'notte|lupi|0', 'mattina||0', 'giorno|discussione|0', 'giorno|voto|0', 'giorno|esito|0', 'notte|cupido|13']));
  }, 60_000);
});

import { describe, expect, it } from 'vitest';
import { ROLES, rolesInPlay, type ExtraRole, type Role, type RoleTally } from '../../logic';
import { ACCUSE, EXPLAIN, OPENERS, SAY, TALK } from '../bot-lines';
import { coinWish, nextLine, wish, type Mind, type TalkLine } from '../bots';
import type { ClientMsg } from '../protocol';
import { MAX_SAY, PHRASES, phrasesFor } from '../say';
import { handle, mindOf, newRoom, nextWake, tick, viewFor, type Room } from '../room';

const NAMES = ['Ada', 'Bea', 'Ciro', 'Dora', 'Elio'];
const ids = NAMES.map((_, i) => `p${i + 1}`);
/** L'elenco dei ruoli: una carta di tutto, due lupi e due cittadini. */
const CARDS: RoleTally[] = (Object.keys(ROLES) as Role[]).map((role) => ({ role, n: role === 'lupo' || role === 'cittadino' ? 2 : 1 }));

/** La testa di un bot al tavolo con Ada, Bea, Ciro, Dora ed Elio (p1…p5). */
function mind(me: string, over: Partial<Mind> = {}, table: Partial<Mind['table']> = {}): Mind {
  return {
    me, role: 'cittadino', evil: false, pack: [], seen: [], guarded: null, ...over,
    table: { game: 'prova', night: 1, seats: ids.map((id, i) => ({ id, name: NAMES[i], alive: true, night: false })), talk: [], rumors: [], quiet: false, wolves: 2, cards: CARDS, ...table },
  };
}
const line = (from: string, over: Partial<TalkLine>): TalkLine => ({ id: 1, n: 1, from, text: '…', k: 'rivela', ...over });
const seer = (from: string, id: string, wolf: boolean, over: Partial<TalkLine> = {}) => line(from, { role: 'veggente', facts: [{ id, wolf, how: 'visione' }], ...over });
const others = (me: string) => ids.filter((id) => id !== me);

describe('come ragionano i bot difficili', () => {
  it('chi ha visto un lupo lo dice a tutti e lo vota', () => {
    const m = mind('p1', { role: 'veggente', seen: [{ id: 'p3', wolf: true, how: 'visione' }] });
    const said = nextLine([m], false, () => 0)!;
    expect(said).toMatchObject({ from: 'p1', k: 'rivela', role: 'veggente', n: 1 });
    expect(said.text.toLowerCase()).toContain('sono il veggente');
    expect(said.text).toContain('Ho guardato Ciro: è un lupo!');
    expect(wish(m, 'voto', others('p1'))).toBe('p3');
    // Lo dice anche se le persone hanno fretta di votare, ma una volta sola.
    expect(nextLine([m], true, () => 0)).toMatchObject({ k: 'rivela' });
    expect(nextLine([{ ...m, table: { ...m.table, talk: [said] } }], true, () => 0)).toBeNull();
  });

  it('medium, mitomane e tenente raccontano quello che hanno scoperto', () => {
    const say = (m: Mind) => nextLine([m], true, () => 0)?.text;
    expect(say(mind('p1', { role: 'medium', seen: [{ id: 'p2', wolf: false, how: 'spiriti' }] }))).toContain('Bea non era un lupo');
    expect(say(mind('p1', { role: 'mitomane', seen: [{ id: 'p2', wolf: false, how: 'imitazione' }] }))).toContain('Ho imitato Bea');
    expect(say(mind('p1', { role: 'tenente', guarded: 'p2' }, { quiet: true }))).toContain('ho protetto Bea');
    expect(say(mind('p1', { role: 'tenente', guarded: 'p2' }))).toBeUndefined();
  });

  it('il villaggio crede a chi vede, e lo protegge', () => {
    const table = { talk: [seer('p2', 'p4', true)] };
    for (const me of ['p1', 'p3', 'p5']) expect(wish(mind(me, {}, table), 'voto', others(me))).toBe('p4');
    expect(wish(mind('p1', { role: 'tenente' }, table), 'guardia', ids)).toBe('p2');
    expect(coinWish(mind('p1', {}, table), ['doppioVoto', 'scudo', 'rimanda'])).toBe('scudo');
    expect(wish(mind('p1', {}, table), 'scudo', ids)).toBe('p2');
  });

  it('chi sa di essere innocente non crede a chi lo accusa, e si difende', () => {
    const m = mind('p4', {}, { talk: [seer('p2', 'p4', true)] });
    expect(nextLine([m], true, () => 0)).toMatchObject({ k: 'difesa', target: 'p2' });
    expect(wish(m, 'voto', others('p4'))).toBe('p2');
  });

  it('il medium smaschera il falso veggente, anche agli occhi degli altri', () => {
    const talk = [seer('p2', 'p4', true), line('p1', { id: 2, n: 2, role: 'medium', facts: [{ id: 'p4', wolf: false, how: 'spiriti' }] })];
    const seats = ids.map((id, i) => ({ id, name: NAMES[i], alive: id !== 'p4', night: false }));
    for (const me of ['p3', 'p5']) expect(wish(mind(me, {}, { night: 2, seats, talk }), 'voto', others(me).filter((id) => id !== 'p4'))).toBe('p2');
  });

  it('chi nomina più lupi di quanti ce ne siano mente', () => {
    const talk = [seer('p2', 'p4', true), seer('p2', 'p5', true, { id: 2, n: 2 })];
    expect(wish(mind('p1', {}, { night: 2, wolves: 1, talk }), 'voto', others('p1'))).toBe('p2');
  });

  it('i lupi cercano chi vede, e non tradiscono il branco', () => {
    const wolf = mind('p1', { role: 'lupo', evil: true, pack: ['p1', 'p3'] }, { talk: [seer('p2', 'p5', false)] });
    expect(wish(wolf, 'vittima', ['p2', 'p4', 'p5'])).toBe('p2');
    for (const game of Array.from({ length: 40 }, (_, i) => `partita ${i}`)) {
      const m = { ...wolf, table: { ...wolf.table, game } };
      expect(wish(m, 'voto', others('p1'))).not.toBe('p3');
      const said = nextLine([m], false, () => 0);
      if (said?.facts) expect(said.facts.some((f) => f.wolf && m.pack.includes(f.id))).toBe(false);
      expect(said?.text ?? '').not.toMatch(/sono (un|il) lupo/i);
    }
  });

  it('chi cambia versione si tradisce', () => {
    const talk = [line('p2', { role: 'gufo' }), line('p2', { id: 2, role: 'tenente' })];
    for (const me of ['p1', 'p3']) expect(wish(mind(me, {}, { talk }), 'voto', others(me))).toBe('p2');
    expect(nextLine([mind('p1', {}, { talk })], false, () => 0)).toMatchObject({ k: 'accusa', target: 'p2', text: expect.stringContaining('ha cambiato versione') });
  });

  it('chi ha la carta che un altro dichiara lo smentisce, se ce n’è una sola', () => {
    const talk = [line('p2', { role: 'gufo' })];
    const games = Array.from({ length: 40 }, (_, i) => `partita ${i}`);
    const said = games.map((game) => nextLine([mind('p1', { role: 'gufo' }, { game, talk })], false, () => 0)?.k);
    expect(said.filter((k) => k === 'smentita').length).toBeGreaterThan(20);
    const many = games.map((game) => nextLine([mind('p1', {}, { game, talk: [line('p2', { role: 'cittadino' })] })], false, () => 0)?.k);
    expect(many).not.toContain('smentita');
  });

  it('a una confessione credono, a chi si fida danno retta', () => {
    for (const me of ['p1', 'p3', 'p4']) expect(wish(mind(me, {}, { talk: [line('p2', { role: 'lupo' })] }), 'voto', others(me))).toBe('p2');
    const votes = (talk: TalkLine[]) => Array.from({ length: 60 }, (_, i) => wish(mind('p1', {}, { game: `partita ${i}`, talk }), 'voto', others('p1'))).filter((id) => id === 'p3').length;
    const friends = [line('p2', { k: 'fiducia', target: 'p3' }), line('p4', { id: 2, k: 'fiducia', target: 'p3' })];
    const foes = [line('p2', { k: 'accusa', target: 'p3' }), line('p4', { id: 2, k: 'accusa', target: 'p3' })];
    expect(votes(friends)).toBeLessThan(votes([]));
    expect(votes(foes)).toBeGreaterThan(votes([]));
  });

  it('rispondono a chi chiede, una volta sola, e i lupi non si tradiscono', () => {
    const ask = (q: 'ruolo' | 'voto') => [line('p2', { k: 'domanda', ask: q, target: 'p1' })];
    const plain = mind('p1', {}, { talk: ask('ruolo') });
    const said = nextLine([plain], true, () => 0)!;
    expect(said).toMatchObject({ k: 'rivela', role: 'cittadino', answers: 1 });
    expect(nextLine([{ ...plain, table: { ...plain.table, talk: [...plain.table.talk, { ...said, id: 2 }] } }], true, () => 0)).toBeNull();
    for (const game of Array.from({ length: 30 }, (_, i) => `partita ${i}`)) {
      for (const role of Object.keys(ROLES) as Role[]) for (const q of ['ruolo', 'voto'] as const) {
        const evil = ['lupo', 'indemoniato', 'truccavoti'].includes(role);
        const m = mind('p1', { role, evil, pack: role === 'lupo' ? ['p1', 'p3'] : [] }, { game, talk: ask(q) });
        const reply = nextLine([m], true, () => 0)!;
        expect(reply, `${role} ${q}`).toMatchObject({ from: 'p1', answers: 1 });
        expect(reply.text).not.toMatch(/[{}]|undefined/);
        if (role === 'lupo') expect(reply.target).not.toBe('p3');
        if (reply.role) expect(reply.role).toBe(evil ? 'cittadino' : role);
      }
    }
  });

  /** Il tavolo con Bea che è una persona vera. */
  const withBea = (me: string, over: Partial<Mind>, table: Partial<Mind['table']>) => {
    const m = mind(me, over, table);
    m.table.seats = m.table.seats.map((s) => (s.id === 'p2' ? { ...s, human: true } : s));
    return m;
  };
  const games = Array.from({ length: 30 }, (_, i) => `partita ${i}`);

  it('a ogni pulsante qualcuno risponde, che parli a un bot o a tutti', () => {
    for (const p of PHRASES) for (const game of games.slice(0, 8)) {
      const talk = [{ ...line('p2', {}), ...(p.role && { role: p.role }), ...p.means(p.who ? 'p1' : '', { quiet: false }) }];
      const minds = ['p1', 'p3', 'p4'].map((me) => withBea(me, {}, { game, talk }));
      const said = nextLine(minds, false, () => 0)!;
      expect(said.answers ?? said.target, `${p.id}, ${game}`).toBe(said.answers ? 1 : 'p2');
      if (p.who === 'vivi' && !p.role) expect(said.from, p.id).toBe('p1');
      expect(said.text, p.id).not.toMatch(/[{}]|undefined| {2}| [,.!?]/);
    }
  });

  it('chi viene accusato di continuo si arrabbia, con le scuse si calma, e la carta non c’entra', () => {
    const many = Array.from({ length: 7 }, (_, i) => line('p2', { id: i + 1, k: 'accusa', target: 'p1' }));
    const sorry = [...many.slice(0, 2), line('p2', { id: 3, k: 'scuse', target: 'p1' })];
    const reply = (game: string, talk: TalkLine[], over: Partial<Mind> = {}) => nextLine([withBea('p1', over, { game, talk })], false, () => 0)!;
    for (const game of games) {
      expect(reply(game, many), game).toMatchObject({ k: 'rabbia', target: 'p2', answers: 7 });
      expect(reply(game, many.slice(0, 1)), game).toMatchObject({ k: 'difesa', target: 'p2', answers: 1 });
      expect(reply(game, sorry), game).toMatchObject({ target: 'p2', answers: 3 });
      expect(reply(game, sorry).k, game).not.toBe('rabbia');
      const wolf = reply(game, many, { role: 'lupo', evil: true, pack: ['p1', 'p3'] });
      expect(wolf).toEqual(reply(game, many));
    }
  });

  it('chi sta con i lupi non accusa il branco nemmeno chiacchierando', () => {
    let s = 5;
    const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
    for (const game of games) {
      const talk: TalkLine[] = [];
      for (let i = 0; i < 25; i++) {
        const said = nextLine([mind('p1', { role: 'lupo', evil: true, pack: ['p1', 'p3'] }, { game, talk }), mind('p3', { role: 'lupo', evil: true, pack: ['p1', 'p3'] }, { game, talk })], false, rand)!;
        expect(said.text).not.toMatch(/[{}]|undefined| {2}/);
        if (said.k === 'accusa' || said.k === 'appoggio') expect(['p1', 'p3']).not.toContain(said.target);
        talk.push(said);
      }
    }
  });

  it('le frasi non si ripetono, e non dicono il genere di nessuno', () => {
    const lists = [ACCUSE, EXPLAIN, OPENERS, SAY, TALK].flatMap((set) => Object.values(set).flatMap((x) => (Array.isArray(x) ? [x] : Object.values(x)))) as string[][];
    const all = lists.flat();
    expect(all.length).toBeGreaterThan(800);
    expect(new Set(all).size).toBe(all.length);
    for (const text of all) {
      expect(text.replace(/\{(x|y|ruolo|Ruolo)\}/g, '')).not.toMatch(/[{}]/);
      expect(text).not.toMatch(/\b(sono|sei|sembri|ti vedo) (stanc|sicur|arrabbiat|convint|pront|nervos|tranquill|zitt|brav|pazz|matt|offes|delus|furb|sincer)[oa]\b/i);
    }
  });

  it('contro una persona sola vota solo se la sospetta', () => {
    expect(wish(mind('p1', { seen: [{ id: 'p3', wolf: false, how: 'visione' }] }), 'voto', ['p3'])).toBeNull();
    expect(wish(mind('p1', { seen: [{ id: 'p3', wolf: true, how: 'visione' }] }), 'voto', ['p3'])).toBe('p3');
  });
});

function table(seed: number, extras: ExtraRole[] = [], hardBots = true) {
  let s = seed * 7919;
  const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const t = { room: newRoom('TEST') as Room, now: 1000 };
  const send = (id: string | null, msg: ClientMsg) => {
    const out = handle(t.room, id, msg, t.now, rand);
    t.room = out.room;
    return out;
  };
  const wake = () => {
    t.now = Math.max(t.now, nextWake(t.room)!);
    t.room = tick(t.room, t.now, rand);
  };
  const anna = send(null, { t: 'join', name: 'Anna', token: 'token-Anna-xx' }).memberId!;
  send(anna, { t: 'config', config: { mode: 'auto', extras, hardBots } });
  send(anna, { t: 'bots', fill: true });
  return { t, send, wake, anna };
}
const discussing = (r: Room) => r.game!.phase === 'giorno' && r.game!.day!.step === 'discussione';

describe('i bot difficili in partita', () => {
  it('li sceglie chi gestisce la stanza, e da facili restano muti', () => {
    const { t, send } = table(1, [], false);
    expect(t.room.config.hardBots).toBeUndefined();
    const bea = send(null, { t: 'join', name: 'Bea', token: 'token-Bea-xx' }).memberId!;
    expect(send(bea, { t: 'config', config: { hardBots: true } }).error).toBeTruthy();
    expect(send(t.room.hostId, { t: 'config', config: { hardBots: 'sì' as unknown as boolean } }).room.config.hardBots).toBeUndefined();
    send(t.room.hostId, { t: 'start' });
    const wake = () => ((t.now = Math.max(t.now, nextWake(t.room)!)), (t.room = tick(t.room, t.now, () => 0.3)));
    for (let i = 0; i < 400 && t.room.game!.phase !== 'fine' && t.room.game!.night < 3; i++) wake();
    expect(t.room.talk).toBeUndefined();
    expect(viewFor(t.room, bea, t.now).game).not.toHaveProperty('talk');
  });

  it('prima del voto chi ha un’informazione l’ha detta, e si parla uno alla volta', { timeout: 30_000 }, () => {
    const told = new Set<string>();
    // Nelle ultime due il mitomane imita il veggente: capita di rado.
    for (const seed of [...Array.from({ length: 24 }, (_, i) => i + 1), 39, 60]) {
      const { t, send, wake, anna } = table(seed, ['medium', 'mitomane', 'pettegola']);
      send(anna, { t: 'start' });
      for (let i = 0; i < 3000 && t.room.game!.phase !== 'fine'; i++) {
        const before = t.room;
        wake();
        expect((t.room.talk?.length ?? 0) - (before.talk?.length ?? 0)).toBeLessThanOrEqual(1);
        if (!discussing(before) || discussing(t.room) || t.room.game!.phase !== 'giorno') continue;
        for (const m of t.room.members.filter((x) => x.bot)) {
          const p = t.room.game!.players.find((x) => x.id === t.room.seat[m.id])!;
          const mine = mindOf(t.room, p);
          if (!p.alive || mine.evil) continue;
          const facts = t.room.talk!.filter((l) => l.from === p.id).flatMap((l) => l.facts ?? []);
          for (const f of mine.seen) {
            expect(facts.some((x) => x.id === f.id && x.wolf === f.wolf), `${p.role}, seme ${seed}`).toBe(true);
            told.add(`${p.role} ${f.how}`);
          }
        }
      }
      expect(t.room.game!.phase).toBe('fine');
    }
    expect([...told]).toEqual(expect.arrayContaining(['veggente visione', 'medium spiriti', 'mitomane imitazione', 'mitomane visione']));
  });

  it('aspettano le persone; se sono pronte dicono solo ciò che sanno e poi si vota', () => {
    const { t, send, wake, anna } = table(4);
    send(anna, { t: 'start' });
    while (!discussing(t.room)) wake();
    expect(t.room.game!.players.find((p) => p.id === t.room.seat[anna])!.alive).toBe(true);
    const night = t.room.game!.night;
    send(anna, { t: 'readyToVote', ready: true });
    while (discussing(t.room) && t.room.game!.night === night) {
      expect(t.now).toBeLessThan(t.room.timer!.endsAt);
      wake();
    }
    expect(t.room.game!.day!.step).toBe('voto');
    for (const l of t.room.talk ?? []) expect(['rivela', 'smentita', 'difesa']).toContain(l.k);
  });

  it('parlano per tutta la discussione, senza lunghi silenzi e quasi senza ripetersi', () => {
    for (const seed of [4, 7, 9]) {
      const { t, send, wake, anna } = table(seed);
      send(anna, { t: 'start' });
      while (!discussing(t.room)) wake();
      const { night } = t.room.game!;
      const { openAt } = t.room.pending;
      const end = t.room.timer!.endsAt;
      const at = [openAt!];
      while (discussing(t.room)) {
        const before = t.room.talk?.length ?? 0;
        wake();
        if ((t.room.talk?.length ?? 0) > before) at.push(t.now);
      }
      for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeLessThanOrEqual(6000);
      expect(end - at.at(-1)!).toBeLessThanOrEqual(6000);
      const talk = t.room.talk!.filter((l) => l.n === night);
      expect(talk.length).toBeGreaterThan(25);
      expect(new Set(talk.map((l) => l.text)).size).toBeGreaterThan(talk.length * 0.95);
      expect(new Set(talk.map((l) => l.from)).size).toBeGreaterThan(5);
    }
  });

  it('se non resta nessuna persona in gioco parlano un po’ e votano, senza aspettare il timer', () => {
    const { t, send, wake, anna } = table(4);
    send(anna, { t: 'start' });
    while (!discussing(t.room)) wake();
    const { night } = t.room.game!;
    t.room.game!.players.find((p) => p.id === t.room.seat[anna])!.alive = false;
    const end = t.room.timer!.endsAt;
    while (discussing(t.room)) wake();
    expect(t.now).toBeLessThan(end);
    expect(t.room.talk!.filter((l) => l.n === night).length).toBeGreaterThanOrEqual(20);
  });

  it('chi sostituisce una persona fino al rientro non parla al posto suo', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { t, send, wake, anna } = table(seed);
      send(null, { t: 'join', name: 'Bea', token: 'token-Bea-xx' });
      send(anna, { t: 'start' });
      const bea = t.room.members.find((m) => m.name === 'Bea')!;
      bea.online = false;
      bea.substitute = true;
      for (let i = 0; i < 3000 && t.room.game!.phase !== 'fine'; i++) wake();
      expect(t.room.talk!.length).toBeGreaterThan(0);
      expect(t.room.talk!.some((l) => [t.room.seat[bea.id], t.room.seat[anna]].includes(l.from))).toBe(false);
    }
  });

  it('con i pulsanti si parla ai bot: frasi pronte, per ogni ruolo in partita, e loro rispondono', () => {
    const { t, send, wake, anna } = table(4, ['medium', 'gufo']);
    send(anna, { t: 'start' });
    const me = t.room.seat[anna];
    expect(send(anna, { t: 'say', phrase: 'difesa' }).error).toBeTruthy();
    while (!discussing(t.room)) wake();
    const view = () => viewFor(t.room, anna, t.now);
    const left = () => (view().task as { say?: number }).say;
    expect(left()).toBe(MAX_SAY);
    const alive = t.room.game!.players.filter((p) => p.alive && p.id !== me);
    const bot = alive[0];
    for (const msg of [
      { phrase: 'inventata' }, { phrase: 'accuso' }, { phrase: 'accuso', target: me }, { phrase: 'accuso', target: 'p99' },
      { phrase: 'pettegola-dico' }, { phrase: 'medium-lupo', target: bot.id },
    ]) expect(send(anna, { t: 'say', ...msg }).error, JSON.stringify(msg)).toBeTruthy();
    expect(left()).toBe(MAX_SAY);

    expect(send(anna, { t: 'say', phrase: 'ruolo', target: bot.id }).error).toBeUndefined();
    const asked = t.room.talk!.at(-1)!;
    expect(asked).toMatchObject({ from: me, k: 'domanda', ask: 'ruolo', target: bot.id });
    expect(view().game!.talk!.at(-1)).toEqual({ id: asked.id, n: asked.n, from: me, text: `${bot.name.replace(' (bot)', '')}, che ruolo hai?` });
    while (discussing(t.room) && !t.room.talk!.some((l) => l.answers === asked.id)) wake();
    expect(t.room.talk!.find((l) => l.answers === asked.id)).toMatchObject({ from: bot.id });
    // Si può ripetere la stessa frase, e rispondono di nuovo.
    expect(send(anna, { t: 'say', phrase: 'ruolo', target: bot.id }).error).toBeUndefined();
    const again = t.room.talk!.at(-1)!;
    expect(again).toMatchObject({ from: me, text: asked.text });
    while (discussing(t.room) && !t.room.talk!.some((l) => l.answers === again.id)) wake();
    expect(t.room.talk!.find((l) => l.answers === again.id)).toMatchObject({ from: bot.id });
    expect(left()).toBe(MAX_SAY - 2);

    const all = phrasesFor(rolesInPlay(t.room.game!));
    for (const p of [...all, ...all]) send(anna, { t: 'say', phrase: p.id, target: bot.id });
    expect(left()).toBe(0);
    expect(t.room.talk!.filter((l) => l.from === me)).toHaveLength(MAX_SAY);
  });

  it('i pulsanti ci sono solo se un bot difficile ascolta, per tutti i ruoli', () => {
    for (const hard of [true, false]) {
      const { t, send, wake, anna } = table(4, [], hard);
      send(anna, { t: 'start' });
      while (!discussing(t.room)) wake();
      expect('say' in viewFor(t.room, anna, t.now).task!).toBe(hard);
      expect(!send(anna, { t: 'say', phrase: 'difesa' }).error).toBe(hard);
      // Senza più bot in gioco non ascolta nessuno.
      for (const m of t.room.members) if (m.bot) t.room.game!.players.find((p) => p.id === t.room.seat[m.id])!.alive = false;
      expect('say' in viewFor(t.room, anna, t.now).task!).toBe(false);
    }
    for (const role of Object.keys(ROLES) as Role[]) if (role !== 'fantasma') expect(PHRASES.some((p) => p.role === role), role).toBe(true);
    expect(new Set(PHRASES.map((p) => p.id)).size).toBe(PHRASES.length);
  });

  it('a ogni partita si ricomincia da capo', () => {
    const { t, send, wake, anna } = table(2, ['pettegola']);
    send(anna, { t: 'start' });
    while (!t.room.talk) wake();
    send(anna, { t: 'restart', to: 'sala' });
    expect(t.room.talk).toBeUndefined();
    expect(t.room.rumors).toBeUndefined();
    expect(t.room.config.hardBots).toBe(true);
  });
});

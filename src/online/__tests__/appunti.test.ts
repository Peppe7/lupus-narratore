import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { alivePlayers, awakeWolves, dayVoters, isWolf, type ExtraRole, type GameAction } from '../../logic';
import { nextMove } from '../../logic/__tests__/helpers';
import { noteSections } from '../../ui/noteSections';
import { Notes } from '../../ui/Notes';
import type { ClientMsg, NarratorMode, Note, TableNote } from '../protocol';
import { handle, newRoom, nextWake, tick, viewFor, type Room } from '../room';

const seeded = (seed: number) => {
  let s = seed;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
};

/** Una stanza in cui narra il primo entrato, tranne che con il narratore automatico. */
function open(mode: NarratorMode, players = 8, seed = 4, extras: ExtraRole[] = []) {
  const rand = seeded(seed);
  const t = {
    room: newRoom('APPUNT') as Room,
    now: 1_000_000,
    ids: [] as string[],
    send(id: string | null, msg: ClientMsg) {
      const out = handle(t.room, id, msg, t.now, rand);
      if (out.error) throw new Error(`${msg.t}: ${out.error}`);
      t.room = out.room;
      return out.memberId!;
    },
    move: (action: GameAction | { type: 'UNDO' }) => t.send(t.ids[0], { t: 'table', action, seq: t.view(t.ids[0]).table!.seq }),
    view: (id: string) => viewFor(t.room, id, t.now),
    member: (pid: string) => Object.entries(t.room.seat).find(([, p]) => p === pid)![0],
    choices: () => t.view(t.ids[1]).game!.choices!.map((c) => `${c.n} ${c.label}: ${c.text}`.replaceAll('\u00a0', ' ')),
    get g() {
      return t.room.game!;
    },
    /** Il prossimo passo da solo, come farebbe il server. Falso se si aspetta qualcuno. */
    step() {
      const wake = nextWake(t.room);
      if (wake == null) return false;
      t.now = Math.max(t.now, wake);
      t.room = tick(t.room, t.now, rand);
      return true;
    },
  };
  for (let i = 0; i < players + Number(mode !== 'auto'); i++) t.ids.push(t.send(null, { t: 'join', name: `Nome ${i}`, token: `appunti-${i}-xxxx` }));
  t.send(t.ids[0], { t: 'config', config: { mode, extras, wolves: 2 } });
  if (mode !== 'auto') t.send(t.ids[0], { t: 'narrator', id: t.ids[0] });
  t.send(t.ids[0], { t: 'start' });
  return t;
}

/** Al tavolo, una notte in cui muore `victim` e tutti sospettano di `suspect`. */
function night(t: ReturnType<typeof open>, victim: string, suspect: string) {
  while (t.g.phase === 'notte') {
    const step = t.g.nightStep;
    if (step === 'sospetti') t.move({ type: 'SUSPECT', target: t.g.draft.suspectOrder[t.g.draft.suspectIndex] === suspect ? null : suspect });
    else if (step === 'lupi' && !t.g.draft.wolves) t.move({ type: 'WOLVES', choice: { kind: 'uccidi', target: victim } });
    else if (step === 'tenente' && !t.g.draft.protect && alivePlayers(t.g).some((p) => p.role === 'tenente'))
      t.move({ type: 'PROTECT', target: alivePlayers(t.g).find((p) => p.id !== victim && p.id !== t.g.lastProtected)!.id });
    else if (step === 'veggente' && !t.g.draft.seer && alivePlayers(t.g).some((p) => p.role === 'veggente')) t.move({ type: 'SEE', targets: [suspect] });
    else t.move({ type: 'NEXT' });
  }
}

describe('le scelte del tavolo negli appunti', () => {
  it('al Tavolo ogni telefono segna mattino, monete, voti e chi esce; un annullamento li riporta indietro', () => {
    const t = open('tavolo');
    const wolf = t.g.players.find((p) => p.role === 'lupo')!;
    const [victim, saved] = t.g.players.filter((p) => p.role === 'cittadino');
    expect(t.choices()).toEqual([]);
    night(t, victim.id, wolf.id);
    expect(t.choices()).toEqual([`1 Fuori nella notte: ${victim.name}`, '1 Monete: il villaggio ha fiutato qualcosa']);

    t.move({ type: 'NEXT' }); // discussione
    t.move({ type: 'NEXT' }); // voto
    const others = dayVoters(t.g).filter((p) => p.id !== wolf.id && p.id !== saved.id);
    // Pari: vanno in due al ballottaggio.
    const votes: Record<string, string | null> = { [wolf.id]: saved.id, [saved.id]: wolf.id };
    others.forEach((p, i) => (votes[p.id] = i < 2 ? wolf.id : i < 4 ? saved.id : null));
    t.move({ type: 'DAY_VOTES', votes });
    expect(t.choices()).toHaveLength(4);
    expect(t.choices()[2]).toMatch(/^1 Votazione: Nome \d 3, Nome \d 3$/);
    expect(t.choices()[2]).toContain(`${wolf.name} 3`);
    expect(t.choices()[2]).toContain(`${saved.name} 3`);
    expect(t.choices()[3]).toMatch(/^1 Vanno al ballottaggio: Nome \d e Nome \d$/);
    // Al tavolo si vota davanti a tutti: resta scritto chi ha indicato chi.
    const named = t.view(t.ids[1]).game!.choices![2].votes!;
    expect(named.find((v) => v.target === wolf.name)!.by).toEqual(t.g.players.filter((p) => votes[p.id] === wolf.id).map((p) => p.name));

    t.move({ type: 'DAY_VOTES', votes: Object.fromEntries(dayVoters(t.g).map((p) => [p.id, p.id === wolf.id ? saved.id : wolf.id])) });
    expect(t.choices().slice(4)).toEqual([expect.stringMatching(/^1 Ballottaggio: /), `1 Fuori al voto: ${wolf.name}`]);
    // Uguali per tutti, anche per chi è fuori e per chi narra.
    for (const id of t.ids) expect(t.view(id).game!.choices).toEqual(t.room.choices);

    t.move({ type: 'UNDO' });
    expect(t.choices()).toHaveLength(4);
    t.move({ type: 'UNDO' });
    expect(t.choices()).toHaveLength(2);
    // Il voto rapido segna solo chi esce.
    t.move({ type: 'DAY_ELIMINATE', target: wolf.id });
    expect(t.choices().slice(2)).toEqual([`1 Fuori al voto: ${wolf.name}`]);

    t.send(t.ids[0], { t: 'restart', to: 'sala' });
    t.send(t.ids[0], { t: 'start' });
    expect(t.choices()).toEqual([]);
  });

  it('le monete spese o tenute si segnano, con il motivo', () => {
    const t = open('tavolo', 12);
    const wolf = t.g.players.find((p) => p.role === 'lupo')!;
    const victims = t.g.players.filter((p) => p.role === 'cittadino');
    night(t, victims[0].id, wolf.id);
    while (t.g.phase !== 'notte') {
      if (t.g.phase === 'giorno' && t.g.day!.step === 'voto') t.move({ type: 'DAY_VOTES', votes: Object.fromEntries(dayVoters(t.g).map((p) => [p.id, null])) });
      else t.move({ type: 'NEXT' });
    }
    expect(t.choices().slice(-2)).toEqual(['1 Votazione: nessun voto', '1 Fuori al voto: nessuno']);
    night(t, victims[1].id, wolf.id);
    expect(t.g.coins).toBe(2);
    t.move({ type: 'COINS', decision: { kind: 'doppioVoto', target: victims[2].id } });
    expect(t.choices().at(-1)).toBe(`2 Monete: doppio voto a ${victims[2].name}`);
    t.move({ type: 'UNDO' });
    t.move({ type: 'COINS', decision: { kind: 'rimanda', reason: 'potere' } });
    expect(t.choices().at(-1)).toBe('2 Monete: tenute per domani, nessuna maggioranza sul potere');
  });

  it('con il narratore automatico gli stessi appunti, ma mai chi ha votato chi', () => {
    const t = open('auto', 9);
    // Giocano tutti da soli: conta cosa resta scritto.
    for (const m of t.room.members) if (t.room.seat[m.id]) m.bot = true;
    for (let i = 0; i < 1500 && t.g.phase !== 'fine'; i++) {
      const before = t.room.choices ?? [];
      expect(t.step()).toBe(true);
      const now = t.room.choices ?? [];
      // Si aggiunge soltanto, e mai di notte.
      expect(now.slice(0, before.length)).toEqual(before);
      if (t.g.phase === 'notte') expect(now.filter((c) => c.n === t.g.night)).toEqual([]);
    }
    expect(t.g.phase).toBe('fine');
    const all = t.view(t.ids[1]).game!.choices!;
    expect(all.filter((c) => c.label === 'Fuori nella notte').map((c) => c.n)).toEqual(Array.from({ length: t.g.night }, (_, i) => i + 1));
    expect(all.some((c) => c.label === 'Votazione')).toBe(true);
    expect(all.some((c) => c.label === 'Fuori al voto')).toBe(true);
    expect(all.some((c) => c.votes)).toBe(false);
  });

  it('una partita cominciata prima di questi appunti continua, e annullando torna com’era', () => {
    const t = open('tavolo');
    const wolf = t.g.players.find((p) => p.role === 'lupo')!;
    const victim = t.g.players.find((p) => p.role === 'cittadino')!;
    t.move({ type: 'NEXT' });
    t.move({ type: 'SUSPECT', target: null });
    delete t.room.choices;
    for (const p of t.room.past!) delete p.choices;
    expect(t.choices()).toEqual([]);
    const moves = t.view(t.ids[0]).table!.seq;
    night(t, victim.id, wolf.id);
    expect(t.choices()[0]).toBe(`1 Fuori nella notte: ${victim.name}`);
    while (t.view(t.ids[0]).table!.undo > moves - 1) t.move({ type: 'UNDO' });
    expect(t.choices()).toEqual([]);
  });
});

describe('nessuna notte si perde', () => {
  /** Automatico, tutti da soli tranne `role`, che non tocca mai «Ho capito». */
  function silent(role: 'lupetto' | 'medium', seed: number) {
    const t = open('auto', 10, seed, ['lupetto', 'medium']);
    const me = t.g.players.find((p) => p.role === role)!;
    for (const m of t.room.members) if (t.room.seat[m.id] !== me.id) m.bot = true;
    return { t, me: me.id, notes: () => t.view(t.member(me.id)).me.notes };
  }

  it('il lupetto trasformato lo ritrova negli appunti anche se non tocca «Ho capito»', () => {
    const { t, me, notes } = silent('lupetto', 4);
    while (t.g.nightStep !== 'lupi') t.step();
    for (const w of awakeWolves(t.g)) t.send(t.member(w.id), { t: 'wolfPick', pick: { kind: 'uccidi', target: me } });
    for (const w of awakeWolves(t.g)) t.send(t.member(w.id), { t: 'wolfReady', ready: true });
    while (t.g.nightStep === 'lupi' || t.g.nightStep === 'tenente') t.step();
    if (t.g.draft.protect === me) throw new Error('Scegli un altro seme: il tenente lo protegge.');
    expect(t.view(t.member(me)).task).toMatchObject({ k: 'lupetto', signal: 'si', acked: false });
    while (t.g.nightStep === 'lupetto') t.step();
    expect(notes().filter((n) => n.mark === 'lupetto')).toEqual([{ k: 'notte', n: 1, mark: 'lupetto', label: 'Risposta', text: 'SÌ, ora sei un lupo', target: undefined }]);
  });

  it('chi conferma non lo trova scritto due volte', () => {
    const { t, me, notes } = silent('lupetto', 4);
    while (t.g.nightStep !== 'lupetto') t.step();
    t.send(t.member(me), { t: 'ack' });
    t.send(t.member(me), { t: 'ack' });
    while (t.g.nightStep === 'lupetto') t.step();
    expect(notes().filter((n) => n.mark === 'lupetto')).toHaveLength(1);
  });

  it.each(['auto', 'tavolo'] as const)('%s: ogni turno di lupetto e medium lascia una riga, e fino all’uscita ogni notte ha la sua scheda', (mode) => {
    for (let seed = 1; seed <= 6; seed++) {
      const t = open(mode, 10, seed, ['lupetto', 'medium', 'guaritrice', 'cupido']);
      if (mode === 'auto') for (const m of t.room.members) m.bot = true;
      const rand = seeded(seed + 50);
      const due: string[] = [];
      while (t.g.phase !== 'fine') {
        const g = t.g;
        const p = alivePlayers(g).find((x) => g.phase === 'notte' && x.role === g.nightStep && (x.role === 'medium' || (x.role === 'lupetto' && !isWolf(g, x))));
        if (p && !due.includes(`${p.id} ${g.night}`)) due.push(`${p.id} ${g.night}`);
        if (mode === 'auto') t.step();
        else t.move(nextMove(g, rand));
      }
      expect(due.length).toBeGreaterThan(0);
      for (const key of due) {
        const [id, n] = key.split(' ');
        expect(t.room.notes[id].filter((x) => x.n === +n && x.k === 'notte' && (x.mark === 'lupetto' || x.mark === 'medium')), key).toHaveLength(1);
      }
      for (const p of t.g.players) {
        const { me, game } = t.view(t.member(p.id));
        const nights = noteSections(me.notes, game!.choices!, me.out).filter((s) => s.k === 'notte').map((s) => s.n);
        const until = p.death?.n ?? t.g.night;
        expect(nights.slice(0, until), p.role).toEqual(Array.from({ length: until }, (_, i) => i + 1));
      }
    }
  });

  it('chi è uscito sa quando, e non come se è successo di notte', () => {
    const t = open('tavolo');
    const wolf = t.g.players.find((p) => p.role === 'lupo')!;
    const victim = t.g.players.find((p) => p.role === 'cittadino')!;
    expect(t.view(t.member(victim.id)).me.out).toBeUndefined();
    night(t, victim.id, wolf.id);
    t.move({ type: 'NEXT' });
    t.move({ type: 'NEXT' });
    t.move({ type: 'DAY_ELIMINATE', target: wolf.id });
    expect(t.view(t.member(victim.id)).me.out).toEqual({ phase: 'notte', n: 1 });
    expect(t.view(t.member(wolf.id)).me.out).toEqual({ phase: 'giorno', n: 1, vote: true });
  });
});

describe('come si leggono gli appunti', () => {
  const notes: Note[] = [
    { k: 'notte', n: 1, mark: 'cittadino', label: 'Hai indicato come sospetto', text: 'Anna', target: 'p1' },
    { k: 'giorno', n: 1, mark: 'voto', label: 'Voto', text: 'Bea', target: 'p2' },
    { k: 'giorno', n: 1, mark: 'voto', label: 'Ballottaggio', text: 'Anna', target: 'p1' },
    { k: 'notte', n: 2, mark: 'cittadino', label: 'Hai indicato come sospetto', text: 'nessuno' },
  ];
  const choices: TableNote[] = [
    { n: 1, mark: 'alba', label: 'Fuori nella notte', text: 'nessuno' },
    { n: 1, mark: 'voto', label: 'Votazione', text: 'Anna 3, Bea 2', votes: [{ target: 'Anna', by: ['Bea (vale 2)', 'Carlo'] }, { target: null, by: ['Dino'] }] },
    { n: 1, mark: 'voto', label: 'Ballottaggio', text: 'Anna 4' },
    { n: 1, mark: 'esce', label: 'Fuori al voto', text: 'Anna' },
    { n: 2, mark: 'esce', label: 'Fuori nella notte', text: 'Bea' },
  ];

  it('una scheda per ogni notte e ogni giorno, con il proprio voto e senza quelli contati', () => {
    expect(noteSections(notes, choices).map((s) => [`${s.k} ${s.n}`, ...s.rows.map((r) => r.label)])).toEqual([
      ['notte 1', 'Hai indicato come sospetto'],
      // «Votazione» resta perché dice chi ha votato chi; dell'altro scrutinio ci sono solo i conti.
      ['giorno 1', 'Fuori nella notte', 'Votazione', 'Hai votato', 'Al ballottaggio hai votato', 'Fuori al voto'],
      ['notte 2', 'Hai indicato come sospetto'],
      ['giorno 2', 'Fuori nella notte'],
    ]);
    // Senza le scelte del tavolo (server o partita di prima) restano le proprie mosse.
    expect(noteSections(notes, []).map((s) => s.rows.map((r) => r.label))).toEqual([['Hai indicato come sospetto'], ['Hai votato', 'Al ballottaggio hai votato'], ['Hai indicato come sospetto']]);
  });

  it('una notte senza mosse ha comunque la sua scheda, finché si è in gioco', () => {
    const days: TableNote[] = [1, 2, 3].map((n) => ({ n, mark: 'alba', label: 'Fuori nella notte', text: 'nessuno' }));
    const shown = (out?: { phase: 'notte' | 'giorno'; n: number }) => noteSections([], days, out).map((s) => `${s.k} ${s.n}`);
    expect(shown()).toEqual(['notte 1', 'giorno 1', 'notte 2', 'giorno 2', 'notte 3', 'giorno 3']);
    expect(shown({ phase: 'giorno', n: 1 })).toEqual(['notte 1', 'giorno 1', 'giorno 2', 'giorno 3']);
    expect(noteSections([], days)[0].rows).toEqual([{ mark: 'riposo', label: 'Le tue mosse', text: 'nessuna' }]);
  });

  it('ogni fase si apre e si chiude, e parte aperta solo l’ultima; dentro la tendina dei compiti restano tutte aperte', () => {
    const html = renderToStaticMarkup(createElement(Notes, { notes, choices, isOut: () => false }));
    const folds = [...html.matchAll(/<details class="cr-card[^>]*>/g)].map((m) => / open/.test(m[0]));
    expect(folds.length).toBeGreaterThan(1);
    expect(folds).toEqual(folds.map((_, i) => i === folds.length - 1));
    expect(html.match(/<summary>/g)).toHaveLength(folds.length);
    expect(renderToStaticMarkup(createElement(Notes, { notes, choices, isOut: () => false, compact: true }))).not.toContain('<details');
  });

  it('si vede chi ha votato chi, con il doppio voto', () => {
    const html = renderToStaticMarkup(createElement(Notes, { notes, choices, isOut: (id) => id === 'p1' }));
    expect(html).toContain('<strong>Anna</strong>: Bea (vale 2), Carlo');
    expect(html).toContain('Nessun nome: Dino');
    expect(html.match(/· fuori/g)).toHaveLength(2);
  });
});

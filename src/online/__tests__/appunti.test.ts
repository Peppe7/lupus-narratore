import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { alivePlayers, dayVoters, type GameAction } from '../../logic';
import { noteSections } from '../../ui/noteSections';
import { Notes } from '../../ui/Notes';
import type { ClientMsg, NarratorMode, Note, TableNote } from '../protocol';
import { handle, newRoom, nextWake, setOwner, tick, viewFor, type Room } from '../room';

const seeded = (seed: number) => {
  let s = seed;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
};

/** Una stanza in cui narra il primo entrato, tranne che con il narratore automatico. */
function open(mode: NarratorMode, players = 8, seed = 4) {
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
    /** Il prossimo passo da solo, come farebbe il server. Falso se si aspetta chi narra. */
    step() {
      const wake = nextWake(t.room);
      if (wake == null) return false;
      t.now = Math.max(t.now, wake);
      t.room = tick(t.room, t.now, rand);
      return true;
    },
  };
  for (let i = 0; i < players + Number(mode !== 'auto'); i++) t.ids.push(t.send(null, { t: 'join', name: `Nome ${i}`, token: `appunti-${i}-xxxx` }));
  t.send(t.ids[0], { t: 'config', config: { mode, extras: [], wolves: 2 } });
  if (mode !== 'auto') t.send(t.ids[0], { t: 'narrator', id: t.ids[0] });
  t.room = setOwner(t.room, t.ids[0]);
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

    t.send(t.ids[0], { t: 'restart', to: 'carte' });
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

  it.each(['auto', 'remoto'] as const)('%s: gli stessi appunti, ma mai chi ha votato chi', (mode) => {
    const t = open(mode, 9);
    // Giocano tutti da soli: conta cosa resta scritto.
    for (const m of t.room.members) if (t.room.seat[m.id]) m.bot = true;
    for (let i = 0; i < 1500 && t.g.phase !== 'fine'; i++) {
      const before = t.room.choices ?? [];
      if (!t.step()) t.send(t.ids[0], { t: 'next' });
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

describe('come si leggono gli appunti', () => {
  const notes: Note[] = [
    { k: 'notte', n: 1, mark: 'cittadino', label: 'Sospetto', text: 'Anna', target: 'p1' },
    { k: 'giorno', n: 1, mark: 'voto', label: 'Voto', text: 'Bea', target: 'p2' },
    { k: 'giorno', n: 1, mark: 'voto', label: 'Ballottaggio', text: 'Anna', target: 'p1' },
    { k: 'notte', n: 2, mark: 'cittadino', label: 'Sospetto', text: 'nessuno' },
  ];
  const choices: TableNote[] = [
    { n: 1, mark: 'alba', label: 'Fuori nella notte', text: 'nessuno' },
    { n: 1, mark: 'voto', label: 'Votazione', text: 'Anna 3, Bea 2', votes: [{ target: 'Anna', by: ['Bea (vale 2)', 'Carlo'] }, { target: null, by: ['Dino'] }] },
    { n: 1, mark: 'voto', label: 'Ballottaggio', text: 'Anna 4' },
    { n: 1, mark: 'esce', label: 'Fuori al voto', text: 'Anna' },
    { n: 2, mark: 'esce', label: 'Fuori nella notte', text: 'Bea' },
  ];

  it('una scheda per ogni notte e ogni giorno, con il proprio voto sotto quello del tavolo', () => {
    expect(noteSections(notes, choices).map((s) => [`${s.k} ${s.n}`, ...s.rows.map((r) => r.label)])).toEqual([
      ['notte 1', 'Sospetto'],
      ['giorno 1', 'Fuori nella notte', 'Votazione', 'Il tuo voto', 'Ballottaggio', 'Il tuo voto al ballottaggio', 'Fuori al voto'],
      ['notte 2', 'Sospetto'],
      ['giorno 2', 'Fuori nella notte'],
    ]);
    // Senza le scelte del tavolo (server o partita di prima) restano le proprie mosse.
    expect(noteSections(notes, []).map((s) => s.rows.map((r) => r.label))).toEqual([['Sospetto'], ['Il tuo voto', 'Il tuo voto al ballottaggio'], ['Sospetto']]);
  });

  it('si vede chi ha votato chi, con il doppio voto', () => {
    const html = renderToStaticMarkup(createElement(Notes, { notes, choices, isOut: (id) => id === 'p1' }));
    expect(html).toContain('<strong>Anna</strong>: Bea (vale 2), Carlo');
    expect(html).toContain('Nessun nome: Dino');
    expect(html.match(/· fuori/g)).toHaveLength(2);
  });
});

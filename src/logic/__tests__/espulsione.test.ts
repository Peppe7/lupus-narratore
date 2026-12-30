import { describe, expect, it } from 'vitest';
import {
  awakeWolves, boardFacts, buildStory, chronicle, createGame, falseTrailAvailability, gameReducer, historyReducer, initHistory, lastOutcomeLines, nightSteps, playerById, reminders,
  reviveTargetError, roleInfo, ROLE_ORDER, storyText, toRecord, trailOn, validateAction, type ExtraRole, type GameAction, type GameState, type Role,
} from '..';
import { playChecked, randomTable, replayProblem } from './invarianti';

/** Un tavolo con questi ruoli, nell'ordine: p1, p2… */
function table(roles: Role[], opts: { coins?: boolean; extras?: ExtraRole[]; falseTrail?: boolean } = {}): GameState {
  const extras = [...new Set([...roles.filter((r) => !['lupo', 'veggente', 'tenente', 'cittadino'].includes(r)), ...(opts.extras ?? [])])] as ExtraRole[];
  return createGame({
    players: roles.map((role, i) => ({ name: `Nome ${i + 1}`, role })),
    wolves: roles.filter((r) => r === 'lupo').length, coins: false, seed: 7, id: 'espulsi', ...opts, extras,
  });
}
const play = (g: GameState, ...actions: GameAction[]) =>
  actions.reduce((s, a) => {
    expect(validateAction(s, a), JSON.stringify(a)).toBeNull();
    return gameReducer(s, a);
  }, g);
const next: GameAction = { type: 'NEXT' };
const out = (target: string): GameAction => ({ type: 'EXPEL', target });

describe('chi narra toglie una persona dalla partita', () => {
  it('esce senza diventare fantasma né poter tornare in vita, e il legame di Cupido si scioglie senza vittime', () => {
    let g = table(['lupo', 'veggente', 'tenente', 'cupido', 'guaritrice', 'cittadino', 'cittadino', 'cittadino'], { extras: ['fantasma'] });
    g = { ...g, lovers: ['p6', 'p7'] };
    g = play(g, out('p6'));
    expect(playerById(g, 'p6')).toMatchObject({ alive: false, gone: true, death: { phase: 'notte', n: 1 } });
    expect(playerById(g, 'p7')!.alive).toBe(true);
    expect([g.lovers, g.ghosts]).toEqual([null, []]);
    expect(reviveTargetError(g, 'p6')).toMatch(/fuori dalla partita/);
    expect(validateAction(g, out('p6'))).toMatch(/già fuori/);
    expect(validateAction(g, out('p99'))).toMatch(/sconosciuto/);
  });

  it('le scelte già fatte su di lei decadono: il morso va a vuoto', () => {
    let g = play(table(['lupo', 'veggente', 'tenente', 'cittadino', 'cittadino', 'cittadino']), next, { type: 'WOLVES', choice: { kind: 'uccidi', target: 'p4' }, falseTrail: 'p4' }, { type: 'PROTECT', target: 'p5' });
    g = play(g, out('p4'));
    expect(g.draft).toMatchObject({ wolves: null, falseTrail: null });
    g = play(g, { type: 'SEE', targets: ['p1'] }, next, next);
    expect(g).toMatchObject({ phase: 'mattina', morning: { dead: null } });
    expect(g.players.filter((p) => p.alive)).toHaveLength(5);
  });

  it('se tocca a lei indicare un sospettato si passa a chi viene dopo', () => {
    let g = play(table(['lupo', 'veggente', 'tenente', 'cittadino', 'cittadino'], { coins: true }), next);
    const order = [...g.draft.suspectOrder];
    g = play(g, { type: 'SUSPECT', target: 'p1' === order[0] ? 'p2' : 'p1' }, out(order[0]));
    expect(g.draft).toMatchObject({ suspectOrder: order.slice(1), suspectIndex: 0, suspicions: {} });
    // Tolto l'ultimo che mancava, tocca ai lupi.
    for (const id of order.slice(1, -1)) g = play(g, { type: 'SUSPECT', target: id === 'p1' ? 'p2' : 'p1' });
    const last = order.at(-1)!;
    if (last !== 'p1') expect(play(g, out(last)).nightStep).toBe('lupi');
  });

  it('la vittoria si controlla subito, senza ripetere gli annunci già letti', () => {
    const start = table(['lupo', 'veggente', 'tenente', 'cittadino', 'cittadino']);
    const won = play(start, out('p1'));
    expect(won).toMatchObject({ phase: 'fine', winner: 'villaggio' });
    expect(lastOutcomeLines(won, true)).toEqual(['Nome 1 lascia la partita.']);
    const lost = play(start, out('p2'), out('p3'), out('p4'));
    expect(lost).toMatchObject({ phase: 'fine', winner: 'lupi' });
    expect(validateAction(lost, out('p5'))).toBe('La partita è finita.');
  });

  it('al ballottaggio: se resta un candidato si vota su di lui, se non ne restano non esce nessuno', () => {
    let g = play(table(['lupo', 'veggente', 'tenente', 'cittadino', 'cittadino', 'cittadino', 'cittadino']), next, { type: 'WOLVES', choice: { kind: 'uccidi', target: 'p4' }, falseTrail: null }, { type: 'PROTECT', target: 'p4' }, { type: 'SEE', targets: ['p5'] }, next, next, next, next);
    g = play(g, { type: 'DAY_VOTES', votes: { p1: 'p6', p2: 'p6', p3: 'p7', p4: 'p7', p5: null, p6: null, p7: null } });
    expect(g.day).toMatchObject({ step: 'voto', round: 2, candidates: ['p6', 'p7'] });
    const one = play(g, out('p6'));
    expect(one.day).toMatchObject({ step: 'voto', candidates: ['p7'] });
    const none = play(one, out('p7'));
    expect(none.day).toMatchObject({ step: 'esito', eliminated: null });
    expect(none.players.filter((p) => p.alive)).toHaveLength(5);
  });

  it('finché si scoprono le carte si aspetta la prima alba', () => {
    const g = createGame({ players: Array.from({ length: 6 }, (_, i) => ({ name: `Nome ${i + 1}`, role: null })), discover: true, wolves: 1, seed: 3 });
    expect(validateAction(g, out('p1'))).toMatch(/prima alba/);
  });

  it('si annulla, resta nella cronaca e nel racconto, e non svela il ruolo', () => {
    const start = initHistory(table(['lupo', 'veggente', 'tenente', 'cittadino', 'cittadino', 'cittadino']));
    const after = historyReducer(start, out('p2'));
    const entry = after.present.log.at(-1)!;
    expect(entry.text).toBe('Nome 2 lascia la partita: tolto da chi narra.');
    expect(chronicle(after.present.log).flatMap((s) => [...s.rows, ...s.outcome])).toContainEqual(expect.objectContaining({ who: 'Nome 2', text: 'lascia la partita: tolto da chi narra' }));
    const end = gameReducer(after.present, out('p1'));
    expect(storyText(buildStory(toRecord(end, '')))).toMatch(/Nome 2 .*lasciò il paese/);
    expect(historyReducer(after, { type: 'UNDO' }).present).toBe(start.present);
  });

  it('partite intere con espulsioni in ogni momento: regole, salvataggio e annullamento reggono', () => {
    let gone = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const t = { ...randomTable(seed), expel: 0.04 };
      const { game, actions, failure } = playChecked(t);
      expect(failure && `${failure.problem} ${JSON.stringify(failure.action)}`, `seme ${seed}`).toBeNull();
      gone += game.players.filter((p) => p.gone).length;
      if (seed % 8 === 0) expect(replayProblem(t, actions, game), `seme ${seed}`).toBeNull();
    }
    expect(gone).toBeGreaterThan(200);
  }, 30_000);
});

describe('partita senza la falsa traccia', () => {
  const roles: Role[] = ['lupo', 'veggente', 'tenente', 'cittadino', 'cittadino'];

  it('i lupi non possono lasciarla, e nessun testo la nomina', () => {
    expect(trailOn(table(roles))).toBe(true);
    expect(table(roles, { falseTrail: true }).settings).not.toHaveProperty('falseTrail');
    const g = play(table(roles, { falseTrail: false }), next);
    expect(falseTrailAvailability(g)).toMatchObject({ ok: false });
    expect(awakeWolves(g)).toHaveLength(1);
    const kill = { kind: 'uccidi', target: 'p4' } as const;
    expect(validateAction(g, { type: 'WOLVES', choice: kill, falseTrail: 'p5' })).toMatch(/senza falsa traccia/);
    expect(validateAction(g, { type: 'WOLVES', choice: kill, falseTrail: null })).toBeNull();
    const cards = ROLE_ORDER.flatMap((r) => { const { limits, special, power } = roleInfo(r, true, 'classico', false); return [power, ...limits, ...special]; });
    expect([...cards, ...reminders(g), ...boardFacts(g).flatMap((f) => Object.values(f))].filter((x) => /falsa traccia/i.test(String(x)))).toEqual([]);
  });

  it('partite intere: non compare mai e tutto il resto non cambia', () => {
    for (let seed = 1; seed <= 150; seed++) {
      const { game, failure } = playChecked({ ...randomTable(seed), noTrail: true });
      expect(failure?.problem ?? null, `seme ${seed}`).toBeNull();
      expect(game.log.some((e) => /falsa traccia/i.test(e.text))).toBe(false);
      expect(nightSteps(game)).toContain('veggente');
    }
  }, 30_000);
});

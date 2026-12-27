import { describe, expect, it } from 'vitest';
import {
  EXTRA_ROLES,
  MIN_PLAYERS,
  alivePlayers,
  awakeWolves,
  buildStory,
  checkWinner,
  compositionFor,
  createGame,
  isWolf,
  maxExtras,
  maxWolves,
  mediumAnswer,
  morningLines,
  nightSteps,
  reviveStillPossible,
  revivesLeft,
  seerAnswer,
  tallySuspicions,
  toRecord,
  validateAction,
  type ExtraRole,
  type GameState,
  type Role,
} from '..';
import { act, playUntilTenente } from './helpers';

const EXTRAS: ExtraRole[] = ['lupetto', 'medium', 'guaritrice', 'indemoniato', 'mitomane'];
/** p1-p2 lupi, p3 veggente, p4 lupetto, p5 tenente, p6 medium, p7 guaritrice, p8 indemoniato, p9 mitomane, p10-p13 cittadini. */
const ROLES_IN: Role[] = [
  'lupo', 'lupo', 'veggente', 'lupetto', 'tenente', 'medium', 'guaritrice', 'indemoniato', 'mitomane', 'cittadino', 'cittadino', 'cittadino', 'cittadino',
];
const game = () => createGame({ players: ROLES_IN.map((role, i) => ({ name: `G${i + 1}`, role })), extras: EXTRAS, wolves: 2, seed: 3 });

interface Plan {
  kill: string;
  protect?: string;
  see?: string;
  revive?: string | null;
  copy?: string;
  mythoSee?: string;
}
/** Il primo vivo che non è né chi guarda né il criceto (che morirebbe). */
const firstOther = (s: GameState, r: Role) => alivePlayers(s).find((p) => p.role !== r && p.role !== 'criceto')!.id;
/** Una notte intera fino al mattino. */
function night(state: GameState, plan: Plan): GameState {
  let s = playUntilTenente(state, { wolves: { kind: 'uccidi', target: plan.kill } });
  while (s.phase === 'notte') {
    const alive = (r: Role) => s.players.some((p) => p.role === r && p.alive);
    if (s.nightStep === 'tenente' && alive('tenente')) s = act(s, { type: 'PROTECT', target: plan.protect ?? alivePlayers(s).find((p) => p.id !== s.lastProtected && p.id !== plan.kill)!.id });
    else if (s.nightStep === 'veggente' && alive('veggente') && !s.draft.seer) s = act(s, { type: 'SEE', targets: [plan.see ?? firstOther(s, 'veggente')] });
    else if (s.nightStep === 'guaritrice' && validateAction(s, { type: 'NEXT' })) s = act(s, { type: 'REVIVE', target: plan.revive ?? null });
    else if (s.nightStep === 'mitomane' && s.night === 1 && !s.draft.copy) s = act(s, { type: 'COPY', target: plan.copy ?? 'p10' });
    else if (s.nightStep === 'mitomane' && validateAction(s, { type: 'NEXT' })) s = act(s, { type: 'SEE', targets: [plan.mythoSee ?? firstOther(s, 'mitomane')] });
    else s = act(s, { type: 'NEXT' });
  }
  return s;
}
function day(state: GameState, out: string | null): GameState {
  let s = act(act(state, { type: 'NEXT' }), { type: 'NEXT' });
  s = act(s, { type: 'DAY_ELIMINATE', target: out });
  return s.phase === 'fine' ? s : act(s, { type: 'NEXT' });
}

describe('composizione con i nuovi ruoli', () => {
  it('ogni ruolo prende il posto di un cittadino, entro i limiti', () => {
    expect(compositionFor(13, 2, EXTRAS)).toMatchObject({ lupo: 2, medium: 1, guaritrice: 1, indemoniato: 1, mitomane: 1, cittadino: 4 });
    expect(maxExtras(10)).toBe(7);
    expect([10, 11, 12, 13].map((n) => maxExtras(n, 2))).toEqual([6, 7, 8, 9]);
    expect(maxExtras(15)).toBe(12);
    // Tutti i ruoli, con tre fantasmi.
    expect(maxExtras(30)).toBe(EXTRA_ROLES.length + 2);
    const six: ExtraRole[] = [...EXTRAS, 'gufo'];
    expect(maxWolves(15, six)).toBe(5);
    expect(maxWolves(10, EXTRA_ROLES)).toBe(1);
    expect(maxWolves(12, ['lupetto', 'criceto', 'indemoniato'])).toBe(4);
    // In nessuna combinazione valida ci sono più ruoli che persone.
    for (let n = MIN_PLAYERS; n <= 30; n++)
      for (let e = 0; e <= maxExtras(n); e++)
        for (let w = 1; w <= maxWolves(n, EXTRA_ROLES.slice(0, e)); w++)
          expect(compositionFor(n, w, EXTRA_ROLES.slice(0, e)).cittadino).toBeGreaterThanOrEqual(0);
    for (let n = 8; n <= 30; n++) {
      // Dopo la prima notte (una vittima, oppure lupetto e mitomane passati al branco) i lupi non hanno ancora vinto.
      const plain = maxWolves(n);
      expect(plain).toBeLessThan(n - plain - 1);
      const cub = maxWolves(n, ['lupetto']);
      expect(cub + 1).toBeLessThan(n - cub - 1);
      const mytho = maxWolves(n, ['mitomane']);
      expect(mytho + 1).toBeLessThan(n - mytho - 2);
      const both = maxWolves(n, ['lupetto', 'mitomane']);
      expect(both + 2).toBeLessThan(n - both - 2);
    }
  });
  it('passi della prima notte e delle successive', () => {
    const g = game();
    expect(nightSteps(g)).toEqual(['intro', 'sospetti', 'lupi', 'tenente', 'lupetto', 'veggente', 'mitomane', 'giro']);
    expect(nightSteps({ ...g, night: 2 })).toEqual(['intro', 'sospetti', 'lupi', 'tenente', 'lupetto', 'veggente', 'medium', 'guaritrice', 'mitomane', 'giro']);
  });
});

describe('medium', () => {
  it('sa se chi è uscito al voto era un lupo', () => {
    let s = day(night(game(), { kill: 'p10' }), 'p1');
    expect(mediumAnswer(s)).toEqual({ id: 'p1', wolf: true });
    s = day(night(s, { kill: 'p11' }), 'p8');
    // L'indemoniato non è un lupo.
    expect(mediumAnswer(s)).toEqual({ id: 'p8', wolf: false });
    s = day(night(s, { kill: 'p12' }), null);
    expect(mediumAnswer(s)).toBeNull();
  });
});

describe('guaritrice', () => {
  it('riporta in vita due persone al massimo, una per notte', () => {
    let s = day(night(game(), { kill: 'p10' }), 'p11');
    s = night(s, { kill: 'p12', revive: 'p10' });
    expect(s.players.find((p) => p.id === 'p10')).toMatchObject({ alive: true });
    expect(s.players.find((p) => p.id === 'p10')!.death).toBeUndefined();
    expect(morningLines(s)).toContain('Un miracolo: G10 è di nuovo tra noi.');
    expect(revivesLeft(s)).toBe(1);
    s = day(s, null);
    expect(s.draft.aliveAtStart).toContain('p10');
    s = night(s, { kill: 'p6', revive: 'p11' });
    expect(revivesLeft(s)).toBe(0);
    expect(reviveStillPossible(s)).toBe(false);
    s = day(s, null);
    s = playUntilTenente(s, { wolves: { kind: 'uccidi', target: 'p11' } });
    while (s.nightStep !== 'guaritrice') s = s.nightStep === 'tenente' ? act(s, { type: 'PROTECT', target: 'p5' }) : s.nightStep === 'veggente' ? act(act(s, { type: 'SEE', targets: ['p1'] }), { type: 'NEXT' }) : act(s, { type: 'NEXT' });
    expect(validateAction(s, { type: 'REVIVE', target: 'p12' })).toMatch(/tutte le risurrezioni/);
    expect(validateAction(s, { type: 'NEXT' })).toBeNull();
  });
  it('se muore la stessa notte la risurrezione vale; poi i morti possono sapere tutto', () => {
    let s = day(night(game(), { kill: 'p10' }), null);
    expect(reviveStillPossible(s)).toBe(true);
    s = night(s, { kill: 'p7', revive: 'p10' });
    expect(s.players.find((p) => p.id === 'p7')!.alive).toBe(false);
    expect(s.players.find((p) => p.id === 'p10')!.alive).toBe(true);
    expect(reviveStillPossible(s)).toBe(false);
  });
});

describe('indemoniato', () => {
  it('non è un lupo per nessuno, ma vince con loro', () => {
    const g = game();
    const p8 = g.players[7];
    expect(isWolf(g, p8)).toBe(false);
    expect(seerAnswer(g, 'p8')).toBe(false);
    // Restano 2 lupi, l'indemoniato e un cittadino: parità, vincono i lupi.
    const few = { ...g, players: g.players.map((p) => ({ ...p, alive: ['p1', 'p2', 'p8', 'p10'].includes(p.id) })) };
    expect(checkWinner(few)).toBe('lupi');
    const noWolves = { ...g, players: g.players.map((p) => ({ ...p, alive: ['p8', 'p10'].includes(p.id) })) };
    expect(checkWinner(noWolves)).toBe('villaggio');
    const rec = toRecord({ ...few, winner: 'lupi', phase: 'fine' }, '');
    expect(rec.players[7].team).toBe('lupi');
    expect(buildStory(rec).cast.join()).toContain('Indemoniato: G8');
  });
});

describe('sospetti', () => {
  it('contano cittadini, medium e guaritrice; non gli altri ruoli', () => {
    const accuse = Object.fromEntries(ROLES_IN.map((r, i) => [`p${i + 1}`, ['medium', 'guaritrice'].includes(r) ? 'p1' : r === 'cittadino' ? null : 'p10']));
    const s = playUntilTenente(game(), { suspicions: accuse, wolves: { kind: 'uccidi', target: 'p10' } });
    expect(tallySuspicions(s)).toEqual({ p1: 2 });
  });
});

describe('mitomane', () => {
  it('se imita un lupo si sveglia con il branco dalla notte dopo', () => {
    let s = night(game(), { kill: 'p10', copy: 'p1' });
    expect(s.draft.copy).toEqual({ target: 'p1', becomes: 'lupo' });
    s = day(s, null);
    expect(awakeWolves(s).map((p) => p.id)).toContain('p9');
    expect(seerAnswer(s, 'p9')).toBe(true);
    s = act(s, { type: 'NEXT' });
    while (s.nightStep === 'sospetti') s = act(s, { type: 'SUSPECT', target: null });
    expect(validateAction(s, { type: 'WOLVES', choice: { kind: 'uccidi', target: 'p9' } })).toMatch(/lupo/);
  });
  it('se imita il veggente interroga anche lui ogni notte', () => {
    let s = day(night(game(), { kill: 'p10', copy: 'p3', see: 'p11' }), null);
    s = night(s, { kill: 'p11', mythoSee: 'p2' });
    expect(s.draft.mythoSeer!.results.p2).toBe(true);
    s = night(day(s, null), { kill: 'p12', mythoSee: 'p4' });
    expect(s.draft.mythoSeer!.results.p4).toBe(false);
    expect(isWolf(s, s.players[8])).toBe(false);
  });
  it('altrimenti resta un abitante; non può imitare se stesso', () => {
    const s = night(game(), { kill: 'p10', copy: 'p4' });
    expect(s.mythoman).toBeNull();
    let t = playUntilTenente(game(), { wolves: { kind: 'uccidi', target: 'p10' } });
    while (t.nightStep !== 'mitomane') t = t.nightStep === 'tenente' ? act(t, { type: 'PROTECT', target: 'p5' }) : t.nightStep === 'veggente' ? act(act(t, { type: 'SEE', targets: ['p1'] }), { type: 'NEXT' }) : act(t, { type: 'NEXT' });
    expect(validateAction(t, { type: 'COPY', target: 'p9' })).toMatch(/se stesso/);
    expect(validateAction(t, { type: 'NEXT' })).toMatch(/mitomane/);
  });
});

describe('carte coperte', () => {
  it('i nuovi ruoli si scoprono nella prima notte, il mitomane per ultimo', () => {
    let s = createGame({ players: ROLES_IN.map((_, i) => ({ name: `G${i + 1}`, role: null })), extras: EXTRAS, wolves: 2, seed: 3, discover: true });
    s = act(s, { type: 'NEXT' });
    while (s.nightStep === 'sospetti') s = act(s, { type: 'SUSPECT', target: null });
    s = act(s, { type: 'IDENTIFY', role: 'lupo', ids: ['p1', 'p2'] });
    s = act(s, { type: 'WOLVES', choice: { kind: 'uccidi', target: 'p10' } });
    s = act(act(s, { type: 'IDENTIFY', role: 'tenente', ids: ['p5'] }), { type: 'PROTECT', target: 'p5' });
    s = act(act(s, { type: 'IDENTIFY', role: 'lupetto', ids: ['p4'] }), { type: 'NEXT' });
    s = act(act(s, { type: 'IDENTIFY', role: 'veggente', ids: ['p3'] }), { type: 'SEE', targets: ['p1'] });
    s = act(s, { type: 'NEXT' });
    for (const [role, id] of [['medium', 'p6'], ['guaritrice', 'p7'], ['indemoniato', 'p8']] as const) {
      expect(s.nightStep).toBe(role);
      s = act(s, { type: 'IDENTIFY', role, ids: [id] });
    }
    s = act(s, { type: 'IDENTIFY', role: 'mitomane', ids: ['p9'] });
    expect(s.discovering).toBe(false);
    s = act(s, { type: 'COPY', target: 'p2' });
    s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
    expect(s.phase).toBe('mattina');
    expect(s.mythoman).toBe('lupo');
  });
});

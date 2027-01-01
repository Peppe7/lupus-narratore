import { describe, expect, it } from 'vitest';
import { createGame, type GameState, type Pair, type Role } from '..';
import { rulings } from '../../ui/screens/faq';
import { matchGuide } from '../../ui/screens/matchGuide';
import { act } from './helpers';

const ROLES: Role[] = ['lupo', 'veggente', 'tenente', 'gufo', 'truccavoti', 'cittadino', 'cittadino', 'cittadino'];
/** Otto vivi al voto. A = p6, B = p7 (indicato dal gufo), C = p8. */
const [A, B, C] = ['p6', 'p7', 'p8'];
function vote({ owl = null as string | null, decisive = false, rigged = null as Pair | null, round = 1 as 1 | 2, candidates = null as string[] | null } = {}): GameState {
  const g = createGame({ players: ROLES.map((role, i) => ({ name: `G${i + 1}`, role })), wolves: 1, extras: ['gufo', 'truccavoti'], coins: false, seed: 9 });
  return { ...g, night: 4, phase: 'giorno', owlToday: owl, rigged, quietNights: decisive ? 3 : 0, day: { step: 'voto', decisive, round, candidates, lastTally: null, eliminated: null, finalTie: false } };
}
/** I voti nell'ordine del tavolo, da chi può darli; gli altri si astengono. */
function cast(g: GameState, wanted: Record<string, number>): GameState {
  const votes: Record<string, string | null> = Object.fromEntries(g.players.map((p) => [p.id, null]));
  for (const [target, n] of Object.entries(wanted)) {
    const free = g.players.filter((p) => p.id !== target && votes[p.id] === null).slice(0, n);
    expect(free).toHaveLength(n);
    for (const p of free) votes[p.id] = target;
  }
  return act(g, { type: 'DAY_VOTES', votes });
}
const outcome = (g: GameState) => (g.day!.step === 'esito' ? { out: g.day!.eliminated } : { runoff: [...g.day!.candidates!].sort() });
const ALL = ROLES.map((_, i) => `p${i + 1}`);

describe('gufo e ballottaggio decisivo: chi va al ballottaggio', () => {
  // [voti, giorno normale, normale con il gufo su B, decisivo, decisivo con il gufo su B]
  const CASES: [string, Record<string, number>, object, object, object, object][] = [
    ['nessun voto', {}, { out: null }, { runoff: [B] }, { runoff: ALL }, { runoff: [B] }],
    ['un voto solo, ad A', { [A]: 1 }, { out: A }, { runoff: [A, B] }, { out: A }, { runoff: [A, B] }],
    ['un voto solo, all’indicato B', { [B]: 1 }, { out: B }, { out: B }, { out: B }, { out: B }],
    ['A con un voto più di B', { [A]: 3, [B]: 2 }, { out: A }, { runoff: [A, B] }, { out: A }, { runoff: [A, B] }],
    ['A con un voto più di C', { [A]: 3, [C]: 2 }, { out: A }, { runoff: [A, B] }, { out: A }, { runoff: [A, B] }],
    ['l’indicato con un voto più di A', { [B]: 3, [A]: 2 }, { out: B }, { out: B }, { out: B }, { out: B }],
    ['quasi tutti contro A', { [A]: 5 }, { out: A }, { runoff: [A, B] }, { out: A }, { runoff: [A, B] }],
    ['pari merito A e C', { [A]: 3, [C]: 3 }, { runoff: [A, C] }, { runoff: [A, B, C] }, { runoff: [A, C] }, { runoff: [A, B, C] }],
    ['pari merito A e l’indicato, C dietro', { [A]: 3, [B]: 3, [C]: 1 }, { runoff: [A, B] }, { runoff: [A, B] }, { runoff: [A, B] }, { runoff: [A, B] }],
    ['pari merito a tre', { [A]: 2, [B]: 2, [C]: 2 }, { runoff: [A, B, C] }, { runoff: [A, B, C] }, { runoff: [A, B, C] }, { runoff: [A, B, C] }],
  ];
  it.each(CASES)('%s', (_, votes, normal, withOwl, decisive, both) => {
    expect(outcome(cast(vote(), votes))).toEqual(normal);
    expect(outcome(cast(vote({ owl: B }), votes))).toEqual(withOwl);
    expect(outcome(cast(vote({ decisive: true }), votes))).toEqual(decisive);
    expect(outcome(cast(vote({ decisive: true, owl: B }), votes))).toEqual(both);
  });

  it('se l’indicato è morto nella notte vale la regola di sempre', () => {
    const g = vote({ decisive: true, owl: B });
    const dead = { ...g, players: g.players.map((p) => (p.id === B ? { ...p, alive: false } : p)) };
    expect(outcome(act(dead, { type: 'DAY_VOTES', votes: Object.fromEntries(ALL.filter((id) => id !== B).map((id) => [id, null])) }))).toEqual({ runoff: ALL.filter((id) => id !== B) });
  });

  it('lo scambio vale già al primo turno, prima del gufo e della regola decisiva', () => {
    const first = (over: Parameters<typeof vote>[0], votes: Record<string, number>) => {
      const s = cast(vote(over), votes);
      return { ...outcome(s), swapped: s.day!.swapped ?? null };
    };
    expect(first({ rigged: [A, C] }, { [A]: 5, [C]: 1 })).toEqual({ out: C, swapped: [A, C] });
    expect(first({ rigged: [A, C] }, { [A]: 3, [B]: 2, [C]: 1 })).toEqual({ out: C, swapped: [A, C] });
    expect(first({ rigged: [A, C] }, { [A]: 3, [B]: 3, [C]: 1 })).toEqual({ runoff: [B, C], swapped: [A, C] });
    // L'indicato del gufo prende i voti dell'altro: esce subito, senza ballottaggio.
    expect(first({ rigged: [A, B], owl: B }, { [A]: 5, [B]: 1 })).toEqual({ out: B, swapped: [A, B] });
    expect(first({ rigged: [A, C], owl: B }, { [A]: 5, [C]: 1 })).toEqual({ runoff: [B, C], swapped: [A, C] });
    // Senza almeno un voto a testa non si scambia niente.
    expect(first({ rigged: [A, C] }, { [A]: 5 })).toEqual({ out: A, swapped: null });
    expect(first({ rigged: [A, C] }, { [A]: 3, [B]: 3 })).toEqual({ runoff: [A, B], swapped: null });
    // Dove l'esito non cambia non c'è niente da svelare.
    expect(first({ rigged: [A, C] }, { [A]: 3, [C]: 3 })).toEqual({ runoff: [A, C], swapped: null });
    expect(first({ rigged: [A, C] }, { [B]: 5 })).toEqual({ out: B, swapped: null });
    expect(first({ rigged: [A, C], decisive: true }, { [A]: 1 })).toEqual({ out: A, swapped: null });
  });

  it('al secondo turno esce il più votato dopo lo scambio; a pari voti si sorteggia fra i primi', () => {
    const second = (over: Parameters<typeof vote>[0]) => vote({ decisive: true, round: 2, candidates: [A, B], ...over });
    expect(outcome(cast(second({}), { [A]: 2, [B]: 1 }))).toEqual({ out: A });
    expect(outcome(cast(second({ rigged: [A, B] }), { [A]: 2, [B]: 1 }))).toEqual({ out: B });
    // Lo scambio con chi non è al ballottaggio non parte.
    expect(outcome(cast(second({ rigged: [A, C] }), { [A]: 2, [B]: 1 }))).toEqual({ out: A });
    const drawn = cast(second({}), {});
    expect([A, B]).toContain(drawn.day!.eliminated);
    expect(drawn.day!.drawn).toBe(true);
    // Da solo, l'indicato del gufo esce anche se si astengono tutti.
    expect(outcome(cast(second({ candidates: [B] }), {}))).toEqual({ out: B });
    // In un giorno normale basta un voto in più; in parità o senza voti non esce nessuno.
    const normal = second({ decisive: false });
    expect(outcome(cast(normal, { [A]: 2, [B]: 1 }))).toEqual({ out: A });
    expect(outcome(cast(normal, { [A]: 2, [B]: 2 }))).toEqual({ out: null });
    expect(outcome(cast(normal, {}))).toEqual({ out: null });
    // Su un nome solo si risponde sì o no: quattro voti e quattro astensioni lo salvano.
    const alone = second({ decisive: false, candidates: [B] });
    expect(outcome(cast(alone, { [B]: 4 }))).toEqual({ out: null });
    expect(outcome(cast(alone, { [B]: 5 }))).toEqual({ out: B });
    expect(outcome(cast({ ...alone, doubleVote: 'p8' }, { [B]: 5 }))).toEqual({ out: B });
    expect(outcome(cast({ ...alone, doubleVote: 'p8' }, { [B]: 4 }))).toEqual({ out: null });
  });

  it('guida e domande frequenti dicono la stessa eccezione', () => {
    const faq = rulings.find((r) => /ballottaggio decisivo/.test(r.question))!.answer;
    const guide = matchGuide(false).flatMap((c) => c.steps).find(([t]) => t === 'Ballottaggio decisivo')![1];
    for (const text of [faq, guide]) {
      expect(text).toMatch(/gufo/);
      expect(text).toMatch(/si sfidano solo/);
      expect(text).toMatch(/unico nome, ci va da solo ed esce/);
    }
  });
});

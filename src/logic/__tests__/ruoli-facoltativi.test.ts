import { describe, expect, it } from 'vitest';
import { describeEntry } from '../chronicle';
import { victoryLines } from '../flavor';
import { validateAction } from '../reducer';
import { morningLines } from '../reminders';
import { checkWinner, hamsterWinner, identifyRole, nightSteps, seerAnswer } from '../rules';
import { compositionFor, createGame, maxWolves, validateSetup } from '../setup';
import { computeStats, toRecord } from '../stats';
import { buildStory } from '../story';
import type { ExtraRole, GameState, Role, WolfChoice } from '../types';
import { NONE, act, killOff, playNight } from './helpers';

/**
 * Tavolo di prova con i ruoli facoltativi (11 giocatori):
 * p1 Lupo1, p2 Lupo2 · p3 Vera (veggente) · p4 Leo (lupetto) · p5 Tina (tenente)
 * p6 Anna, p7 Marco, p8 Luca (cittadini) · p9 Sara (gufo) · p10 Paolo (criceto mannaro) · p11 Nora (cittadina)
 */
const ROSTER: [string, Role][] = [
  ['Lupo1', 'lupo'],
  ['Lupo2', 'lupo'],
  ['Vera', 'veggente'],
  ['Leo', 'lupetto'],
  ['Tina', 'tenente'],
  ['Anna', 'cittadino'],
  ['Marco', 'cittadino'],
  ['Luca', 'cittadino'],
  ['Sara', 'gufo'],
  ['Paolo', 'criceto'],
  ['Nora', 'cittadino'],
];
const EXTRAS: ExtraRole[] = ['lupetto', 'gufo', 'criceto'];

function newGame(): GameState {
  return createGame({ players: ROSTER.map(([name, role]) => ({ name, role })), extras: EXTRAS, seed: 7 });
}

interface Plan {
  wolves: WolfChoice;
  protect?: string;
  see?: string[];
  owl?: string | null;
}

/** Notte completa con il passo del gufo. */
function night(state: GameState, plan: Plan): GameState {
  let s = act(state, { type: 'NEXT' });
  while (s.nightStep === 'sospetti') s = act(s, { type: 'SUSPECT', target: null });
  s = act(s, { type: 'WOLVES', choice: plan.wolves });
  s = act(s, { type: 'PROTECT', target: plan.protect ?? 'p5' });
  s = act(s, { type: 'NEXT' }); // lupetto
  s = act(s, { type: 'SEE', targets: plan.see ?? ['p6'] });
  s = act(s, { type: 'NEXT' }); // veggente → gufo
  expect(s.nightStep).toBe('gufo');
  s = act(s, { type: 'OWL', target: plan.owl ?? null });
  expect(s.nightStep).toBe('giro');
  return act(s, { type: 'NEXT' });
}

describe('ruoli facoltativi: composizione', () => {
  it('ogni ruolo in più prende il posto di un cittadino', () => {
    expect(compositionFor(11, 2, EXTRAS)).toEqual({ ...NONE, lupo: 2, veggente: 1, lupetto: 1, tenente: 1, gufo: 1, criceto: 1, cittadino: 4 });
    expect(compositionFor(10, null, ['gufo']).cittadino).toBe(5);
    // Senza lupetto si perde al massimo una persona a notte: ci sta un lupo in più.
    expect(maxWolves(10, EXTRAS)).toBe(3);
    // Fino alla correzione qui era 4, e i lupi potevano vincere alla prima alba: vedi prima-alba.test.ts.
    expect(maxWolves(11, EXTRAS)).toBe(3);
    expect(maxWolves(10)).toBe(4);
    const players = ROSTER.map(([name, role]) => ({ name, role }));
    expect(validateSetup(players, { extras: EXTRAS })).toEqual([]);
    expect(validateSetup(players, { extras: EXTRAS, wolves: 5 }).join(' ')).toMatch(/da 1 a [34]/);
    expect(validateSetup(players, {}).join(' ')).toMatch(/gufi/);
  });

  it('il gufo ha il suo passo; il criceto solo nella prima notte a carte coperte', () => {
    const g = newGame();
    expect(nightSteps(g)).toEqual(['intro', 'sospetti', 'lupi', 'tenente', 'lupetto', 'veggente', 'gufo', 'giro']);
    const covered = createGame({ players: ROSTER.map(([name]) => ({ name, role: null })), extras: EXTRAS, discover: true, seed: 7 });
    expect(nightSteps(covered)).toContain('criceto');
  });
});

describe('criceto mannaro', () => {
  it('il tenente lo salva dallo sguardo del veggente', () => {
    const s = night(newGame(), { wolves: { kind: 'uccidi', target: 'p6' }, see: ['p10'], protect: 'p10' });
    expect(s.players.find((p) => p.id === 'p10')!.alive).toBe(true);
    expect(s.morning!.seerDead).toBeNull();
  });
  it('i lupi non possono ucciderlo: non muore nessuno', () => {
    const s = night(newGame(), { wolves: { kind: 'uccidi', target: 'p10' } });
    expect(s.players.find((p) => p.id === 'p10')!.alive).toBe(true);
    expect(s.morning!.dead).toBeNull();
    expect(s.morning!.victim).toEqual({ id: 'p10', fate: 'criceto' });
    expect(morningLines(s)[0]).toMatch(/non ci ha lasciato nessuno/);
  });

  it('se il veggente lo interroga risulta NO ma muore a fine notte', () => {
    let s = act(newGame(), { type: 'NEXT' });
    expect(seerAnswer(s, 'p10')).toBe(false);
    s = night(newGame(), { wolves: { kind: 'uccidi', target: 'p6' }, see: ['p10'] });
    expect(s.players.find((p) => p.id === 'p10')!.alive).toBe(false);
    expect(s.players.find((p) => p.id === 'p6')!.alive).toBe(false);
    expect(s.morning!.seerDead).toBe('p10');
    // Due morti nell'ordine del tavolo: non si capisce chi è morto per cosa.
    expect(morningLines(s)[0]).toBe('Buongiorno villaggio. Stanotte ci hanno lasciato Anna e Paolo.');
  });

  /** Restano un lupo, il veggente e il criceto (o un cittadino): i lupi sbranano e raggiungono la parità. */
  const wolvesWin = (last: string) => {
    const left = ['p1', 'p3', last];
    const s = killOff(newGame(), ROSTER.map((_, i) => `p${i + 1}`).filter((id) => !left.includes(id)));
    expect(checkWinner(s)).toBeNull();
    const dawn = playNight(s, { wolves: { kind: 'uccidi', target: 'p3' }, see: ['p1'] });
    return act(dawn, { type: 'NEXT' }); // il gufo è morto: un passo in più
  };

  it('se è vivo vince insieme ai lupi', () => {
    const s = wolvesWin('p10');
    expect(s).toMatchObject({ phase: 'fine', winner: 'lupi' });
    expect(hamsterWinner(s)?.id).toBe('p10');
    expect(victoryLines(s, false).slice(1)).toEqual(['Ha vinto anche il criceto mannaro.']);
    expect(describeEntry(s.log.at(-1)!)).toMatchObject({ text: 'vincono i lupi e il criceto mannaro' });
    const record = toRecord(s, '2026-01-01T00:00:00Z');
    expect(record.players.find((p) => p.name === 'Paolo')!.team).toBe('criceto');
    expect(buildStory(record).ending).toMatch(/criceto mannaro: era ancora vivo/);
    const stats = computeStats([record]);
    expect(stats).toMatchObject({ wolfWins: 1, wolfPct: 100, hamsterWins: 0, hamsterShared: 1 });
    expect(Object.fromEntries(stats.players.map((p) => [p.name, p.won]))).toMatchObject({ Lupo1: 1, Lupo2: 1, Paolo: 1, Anna: 0 });
  });

  it('se è morto quando vincono i lupi, perde', () => {
    const s = wolvesWin('p6');
    expect(s.winner).toBe('lupi');
    expect(hamsterWinner(s)).toBeUndefined();
    expect(victoryLines(s, false)).toHaveLength(1);
  });

  it('se vince il villaggio perde, anche se è vivo', () => {
    let s = night(killOff(newGame(), ['p2']), { wolves: { kind: 'uccidi', target: 'p6' } });
    s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
    s = act(s, { type: 'DAY_ELIMINATE', target: 'p1' });
    expect(s).toMatchObject({ phase: 'fine', winner: 'villaggio' });
    expect(hamsterWinner(s)).toBeUndefined();
    expect(computeStats([toRecord(s, '2026-01-01T00:00:00Z')]).players.find((p) => p.name === 'Paolo')!.won).toBe(0);
  });

  it('le partite vecchie vinte da solo restano sue', () => {
    const r = { ...toRecord(wolvesWin('p10'), '2026-01-01T00:00:00Z'), winner: 'criceto' as const };
    expect(computeStats([r])).toMatchObject({ hamsterWins: 1, hamsterShared: 0, wolfWins: 0 });
  });
});

describe('gufo', () => {
  it('non può indicare se stesso; al mattino si annuncia chi ha indicato', () => {
    let s = act(newGame(), { type: 'NEXT' });
    while (s.nightStep === 'sospetti') s = act(s, { type: 'SUSPECT', target: null });
    s = act(s, { type: 'WOLVES', choice: { kind: 'uccidi', target: 'p6' } });
    s = act(s, { type: 'PROTECT', target: 'p5' });
    s = act(act(s, { type: 'NEXT' }), { type: 'SEE', targets: ['p1'] });
    s = act(s, { type: 'NEXT' });
    expect(validateAction(s, { type: 'NEXT' })).toMatch(/gufo/);
    expect(validateAction(s, { type: 'OWL', target: 'p9' })).toMatch(/se stesso/);
    s = act(s, { type: 'OWL', target: 'p7' });
    s = act(s, { type: 'NEXT' });
    expect(s.owlToday).toBe('p7');
    expect(morningLines(s)).toContain('Il gufo ha indicato Marco.');
  });

  it('il più votato va al ballottaggio con l’indicato dal gufo', () => {
    let s = night(newGame(), { wolves: { kind: 'uccidi', target: 'p6' }, owl: 'p7' });
    s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
    const votes: Record<string, string | null> = {};
    for (const p of s.players.filter((x) => x.alive)) votes[p.id] = p.id === 'p8' ? 'p1' : 'p8';
    s = act(s, { type: 'DAY_VOTES', votes });
    expect(s.day!.round).toBe(2);
    expect(s.day!.candidates).toEqual(['p8', 'p7']);
    // Al ballottaggio il gufo non conta più.
    const v2: Record<string, string | null> = {};
    for (const p of s.players.filter((x) => x.alive)) v2[p.id] = p.id === 'p7' ? 'p8' : 'p7';
    s = act(s, { type: 'DAY_VOTES', votes: v2 });
    expect(s.day!.eliminated).toBe('p7');
  });

  it('il gufo garantisce un voto di conferma anche se tutti si astengono', () => {
    let s = night(newGame(), { wolves: { kind: 'uccidi', target: 'p6' }, owl: 'p7' });
    s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
    const votes = Object.fromEntries(s.players.filter((p) => p.alive).map((p) => [p.id, null]));
    const runoff = act(s, { type: 'DAY_VOTES', votes });
    expect(runoff.day).toMatchObject({ round: 2, candidates: ['p7'], eliminated: null });
    expect(act(s, { type: 'DAY_ELIMINATE', target: null }).day!.candidates).toEqual(['p7']);
    expect(act(runoff, { type: 'DAY_VOTES', votes }).day).toMatchObject({ step: 'esito', eliminated: null });
  });

  it('se l’indicato dal gufo ha la maggioranza assoluta, esce subito', () => {
    let s = night(newGame(), { wolves: { kind: 'uccidi', target: 'p6' }, owl: 'p7' });
    s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
    s = act(s, { type: 'DAY_ELIMINATE', target: 'p7' });
    expect(s.day!.eliminated).toBe('p7');
  });

  it('con «solo l’eliminato» si va al ballottaggio; se l’indicato muore di notte non conta', () => {
    let s = night(newGame(), { wolves: { kind: 'uccidi', target: 'p6' }, owl: 'p7' });
    s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
    s = act(s, { type: 'DAY_ELIMINATE', target: 'p8' });
    expect(s.day!.candidates).toEqual(['p8', 'p7']);

    let t = night(newGame(), { wolves: { kind: 'uccidi', target: 'p7' }, owl: 'p7' });
    expect(t.owlToday).toBeNull();
    expect(morningLines(t).join(' ')).not.toMatch(/gufo/);
    t = act(act(t, { type: 'NEXT' }), { type: 'NEXT' });
    t = act(t, { type: 'DAY_ELIMINATE', target: 'p8' });
    expect(t.day!.eliminated).toBe('p8');
  });
});

describe('carte coperte con i ruoli facoltativi', () => {
  it('gufo e criceto si scoprono nella prima notte; dopo l’ultimo, gli altri sono cittadini', () => {
    let s = createGame({ players: ROSTER.map(([name]) => ({ name, role: null })), extras: EXTRAS, discover: true, seed: 7 });
    s = act(s, { type: 'NEXT' });
    while (s.nightStep === 'sospetti') s = act(s, { type: 'SUSPECT', target: null });
    s = act(s, { type: 'IDENTIFY', role: 'lupo', ids: ['p1', 'p2'] });
    s = act(s, { type: 'WOLVES', choice: { kind: 'uccidi', target: 'p10' } });
    s = act(s, { type: 'IDENTIFY', role: 'tenente', ids: ['p5'] });
    s = act(s, { type: 'PROTECT', target: 'p5' });
    s = act(s, { type: 'IDENTIFY', role: 'lupetto', ids: ['p4'] });
    s = act(s, { type: 'NEXT' });
    s = act(s, { type: 'IDENTIFY', role: 'veggente', ids: ['p3'] });
    expect(s.discovering).toBe(true);
    s = act(s, { type: 'SEE', targets: ['p6'] });
    s = act(s, { type: 'NEXT' });
    expect(identifyRole(s)).toBe('gufo');
    s = act(s, { type: 'IDENTIFY', role: 'gufo', ids: ['p9'] });
    s = act(s, { type: 'OWL', target: null });
    expect(identifyRole(s)).toBe('criceto');
    s = act(s, { type: 'IDENTIFY', role: 'criceto', ids: ['p10'] });
    expect(s.discovering).toBe(false);
    expect(s.nightStep).toBe('giro');
    expect(s.players.filter((p) => p.role === 'cittadino').map((p) => p.id)).toEqual(['p6', 'p7', 'p8', 'p11']);
    s = act(s, { type: 'NEXT' });
    // I lupi avevano scelto il criceto, che non muore.
    expect(s.morning!.victim).toEqual({ id: 'p10', fate: 'criceto' });
    expect(s.players.every((p) => p.alive)).toBe(true);
    // Dalla seconda notte il criceto non si sveglia più.
    expect(nightSteps(s)).not.toContain('criceto');
  });
});

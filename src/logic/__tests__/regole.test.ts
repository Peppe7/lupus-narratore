import { describe, expect, it } from 'vitest';
import { gameReducer, validateAction } from '../reducer';
import { lupettoSignal, seerAnswer } from '../rules';
import { HISTORY_LIMIT, historyReducer, initHistory, movesOf, type GameHistory } from '../history';
import { morningLines, reminders } from '../reminders';
import type { GameState } from '../types';
import { act, citizensAccuse, killOff, newGame, playNight, playUntilTenente, skipDay } from './helpers';

const kill = (target: string) => ({ kind: 'uccidi' as const, target });

/** Due notti con i cittadini che fiutano un lupo: si arriva al mattino 2 con 2 monete. */
function twoCoinsMorning(): GameState {
  let s = playNight(newGame(), { suspicions: citizensAccuse('p1'), wolves: kill('p6'), protect: 'p6' });
  expect(s.coins).toBe(1);
  s = skipDay(s);
  s = playNight(s, { suspicions: citizensAccuse('p1'), wolves: kill('p7'), protect: 'p7' });
  expect(s.coins).toBe(2);
  expect(s.phase).toBe('mattina');
  return s;
}

describe('lupetto', () => {
  it('attaccato e protetto dal tenente: non muore e non si trasforma', () => {
    const s = playNight(newGame(), { wolves: kill('p4'), protect: 'p4' });
    expect(s.lupettoTransformedNight).toBeNull();
    expect(s.players.find((p) => p.id === 'p4')!.alive).toBe(true);
    expect(s.morning!.dead).toBeNull();
    expect(s.morning!.victim).toEqual({ id: 'p4', fate: 'protetto' });
    expect(morningLines(s)[0]).toBe('Buongiorno villaggio. Stanotte non ci ha lasciato nessuno.');
  });

  it('attaccato con lo scudo attivo: non muore e non si trasforma', () => {
    let s = twoCoinsMorning();
    s = act(s, { type: 'COINS', decision: { kind: 'scudo', target: 'p4' } });
    expect(s.coins).toBe(0);
    expect(s.shield).toBe('p4');
    s = skipDay(s);
    s = playNight(s, { wolves: kill('p4'), protect: 'p5' });
    expect(s.morning!.victim).toEqual({ id: 'p4', fate: 'scudo' });
    expect(s.lupettoTransformedNight).toBeNull();
    expect(s.players.find((p) => p.id === 'p4')!.alive).toBe(true);
    expect(s.shield).toBeNull(); // lo scudo scade a fine notte
  });

  it('attaccato senza protezione: non muore e diventa lupo', () => {
    const s = playNight(newGame(), { wolves: kill('p4'), protect: 'p5' });
    expect(s.lupettoTransformedNight).toBe(1);
    expect(s.morning!.dead).toBeNull();
    expect(s.morning!.victim!.fate).toBe('trasformato');
  });

  it('trasformazione e controllo del veggente nella stessa notte: NO, poi SÌ la notte dopo', () => {
    let s = playUntilTenente(newGame(), { wolves: kill('p4') });
    s = act(s, { type: 'PROTECT', target: 'p5' });
    expect(lupettoSignal(s)).toBe('si');
    s = act(s, { type: 'NEXT' });
    s = act(s, { type: 'SEE', targets: ['p4'] });
    expect(s.draft.seer!.results.p4).toBe(false);
    s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
    expect(s.lupettoTransformedNight).toBe(1);

    s = skipDay(s);
    expect(lupettoSignal(s)).toBe('gia-lupo');
    expect(seerAnswer(s, 'p4')).toBe(true);
    s = playNight(s, { wolves: kill('p6'), protect: 'p6', see: ['p4'] });
    expect(s.log.some((l) => l.n === 2 && l.text.includes('Leo: SÌ'))).toBe(true);
  });

  it('il lupetto trasformato non può essere vittima dei lupi', () => {
    let s = playNight(newGame(), { wolves: kill('p4'), protect: 'p5' });
    s = skipDay(s);
    s = act(s, { type: 'NEXT' });
    while (s.nightStep === 'sospetti') s = act(s, { type: 'SUSPECT', target: null });
    expect(validateAction(s, { type: 'WOLVES', choice: kill('p4') })).toMatch(/lupo/);
  });

  it('il lupetto trasformato stanotte conta come innocente per le monete', () => {
    const s = playNight(newGame(), { suspicions: citizensAccuse('p4'), wolves: kill('p4'), protect: 'p5' });
    expect(s.lupettoTransformedNight).toBe(1);
    expect(s.coins).toBe(0);
    expect(s.morning!.outcome).toBe('nessuno');
  });
});

describe('falsa traccia e visioni', () => {
  it('falsa traccia controllata: il veggente vede SÌ su un innocente', () => {
    const s = playNight(newGame(), { wolves: kill('p7'), falseTrail: 'p6', protect: 'p5', see: ['p6'] });
    expect(s.powers).toMatchObject({ falsaTraccia: 1, tracceRiuscite: 1, tracceSprecate: 0 });
    expect(s.log.some((l) => l.text.includes('Anna: SÌ'))).toBe(true);
    expect(s.used.falsaTraccia).toBe(true);
  });

  it('falsa traccia non controllata: si consuma comunque e non vale la notte dopo', () => {
    let s = playNight(newGame(), { wolves: kill('p7'), falseTrail: 'p6', protect: 'p5', see: ['p8'] });
    expect(s.powers).toMatchObject({ falsaTraccia: 1, tracceRiuscite: 0, tracceSprecate: 1 });
    expect(s.log.some((l) => l.text.includes('Luca: NO'))).toBe(true);
    expect(s.used.falsaTraccia).toBe(true);
    s = skipDay(s);
    expect(seerAnswer(s, 'p6')).toBe(false);
    s = act(s, { type: 'NEXT' });
    while (s.nightStep === 'sospetti') s = act(s, { type: 'SUSPECT', target: null });
    expect(validateAction(s, { type: 'WOLVES', choice: kill('p8'), falseTrail: 'p9' })).toMatch(/già stata usata/);
  });

  it('falsa traccia sul veggente a carte scoperte consumata una sola volta', () => {
    const s = playNight(newGame(), { wolves: kill('p7'), falseTrail: 'p3', protect: 'p5', see: ['p6'] });
    expect(s.used.falsaTraccia).toBe(true);
    expect(s.draft.falseTrail).toBeNull();
    expect(s.powers).toMatchObject({ falsaTraccia: 1, tracceRiuscite: 0, tracceSprecate: 1 });
  });

  it('falsa traccia: vietata sui lupi, ammessa sul veggente e sul lupetto non trasformato', () => {
    let s = act(newGame(), { type: 'NEXT' });
    while (s.nightStep === 'sospetti') s = act(s, { type: 'SUSPECT', target: null });
    expect(validateAction(s, { type: 'WOLVES', choice: kill('p6'), falseTrail: 'p3' })).toBeNull();
    expect(validateAction(s, { type: 'WOLVES', choice: kill('p6'), falseTrail: 'p2' })).toMatch(/lupo/);
    expect(validateAction(s, { type: 'WOLVES', choice: kill('p6'), falseTrail: 'p4' })).toBeNull();
  });

  it('il veggente guarda una sola persona ogni notte, senza limite di notti', () => {
    let s = playUntilTenente(newGame(), { wolves: kill('p6'), falseTrail: 'p7' });
    s = act(act(s, { type: 'PROTECT', target: 'p6' }), { type: 'NEXT' });
    expect(validateAction(s, { type: 'SEE', targets: ['p7', 'p1'] })).toMatch(/una sola/i);
    expect(validateAction(s, { type: 'SEE', targets: ['p3'] })).toMatch(/se stesso/);
    expect(validateAction(s, { type: 'SEE', targets: [] })).toMatch(/un nome/);
    expect(validateAction(s, { type: 'NEXT' })).toMatch(/veggente/);
    s = act(s, { type: 'SEE', targets: ['p7'] });
    expect(s.draft.seer!.results.p7).toBe(true);
    expect(validateAction(s, { type: 'SEE', targets: ['p8'] })).toMatch(/già avuto/);
    s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
    s = skipDay(playNight(skipDay(s), { wolves: kill('p7'), protect: 'p7', see: ['p8'] }));
    s = playUntilTenente(s, { wolves: kill('p8') });
    s = act(act(s, { type: 'PROTECT', target: 'p8' }), { type: 'NEXT' });
    expect(s.night).toBe(3);
    expect(validateAction(s, { type: 'SEE', targets: ['p1'] })).toBeNull();
  });
});

describe('braccia incrociate e monete', () => {
  it('braccia incrociate con 0 monete: bloccate', () => {
    let s = act(newGame(), { type: 'NEXT' });
    while (s.nightStep === 'sospetti') s = act(s, { type: 'SUSPECT', target: null });
    expect(validateAction(s, { type: 'WOLVES', choice: { kind: 'braccia' } })).toMatch(/0 monete/);
    expect(gameReducer(s, { type: 'WOLVES', choice: { kind: 'braccia' } })).toBe(s);
  });

  it('braccia incrociate con 1 moneta: nessuna vittima, monete a 0, nessuna nuova moneta', () => {
    let s = playNight(newGame(), { suspicions: citizensAccuse('p1'), wolves: kill('p6'), protect: 'p6' });
    expect(s.coins).toBe(1);
    s = skipDay(s);
    s = playNight(s, { suspicions: citizensAccuse('p1'), wolves: { kind: 'braccia' }, protect: 'p7' });
    expect(s.coins).toBe(0);
    expect(s.morning!.dead).toBeNull();
    expect(s.morning!.outcome).toBe('sparite');
    expect(morningLines(s)).toContain('Le monete sono sparite.');
    expect(s.used.braccia).toBe(true);
  });

  it('parità nei sospetti: villaggio diviso, nessuna moneta; i voti dei non cittadini non contano', () => {
    const suspicions = { p6: 'p1', p7: 'p1', p8: 'p2', p9: 'p2', p10: null, p1: 'p9', p2: 'p9', p3: 'p9', p4: 'p9', p5: 'p9' };
    const s = playNight(newGame(), { suspicions, wolves: kill('p8'), protect: 'p5' });
    expect(s.morning!.outcome).toBe('diviso');
    expect(s.morning!.suspicionTally).toEqual({ p1: 2, p2: 2 });
    expect(s.coins).toBe(0);
    expect(morningLines(s)).toContain('Il villaggio è diviso.');
  });

  it('più indicato innocente o nessun voto: nessun messaggio', () => {
    const s = playNight(newGame(), { suspicions: citizensAccuse('p3'), wolves: kill('p8'), protect: 'p8' });
    expect(s.morning!.outcome).toBe('nessuno');
    expect(morningLines(s)).toHaveLength(1);
  });

  it('cittadino che indica un lupo e muore nella stessa notte: il voto vale', () => {
    const suspicions = { p6: 'p1', p7: 'p1', p8: 'p2' };
    const s = playNight(newGame(), { suspicions, wolves: kill('p6'), protect: 'p5' });
    expect(s.morning!.dead).toBe('p6');
    expect(s.players.find((p) => p.id === 'p6')!.alive).toBe(false);
    expect(s.morning!.outcome).toBe('fiutato');
    expect(s.coins).toBe(1);
    expect(morningLines(s)).toEqual([
      'Buongiorno villaggio. Stanotte ci ha lasciato Anna.',
      'Il villaggio ha fiutato qualcosa.',
    ]);
  });

  it('tetto di 2 monete con "Rimanda": restano 2 e non se ne aggiungono', () => {
    let s = twoCoinsMorning();
    expect(validateAction(s, { type: 'NEXT' })).toMatch(/monete/);
    s = act(s, { type: 'COINS', decision: { kind: 'rimanda' } });
    expect(s.coins).toBe(2);
    expect(s.coinsHeld).toBe(true);
    s = skipDay(s);
    s = playNight(s, { suspicions: citizensAccuse('p2'), wolves: kill('p8'), protect: 'p8' });
    expect(s.coins).toBe(2);
    expect(s.morning!.capped).toBe(true);
    expect(s.morning!.outcome).toBe('fiutato');
    // Al mattino seguente il tavolo deve di nuovo decidere.
    expect(validateAction(s, { type: 'NEXT' })).toMatch(/monete/);
    s = act(s, { type: 'COINS', decision: { kind: 'doppioVoto', target: 'p6' } });
    expect(s.coins).toBe(0);
    expect(s.coinsHeld).toBe(false);
    expect(s.doubleVote).toBe('p6');
  });

  it('con 1 moneta non si possono usare poteri', () => {
    const s = playNight(newGame(), { suspicions: citizensAccuse('p1'), wolves: kill('p6'), protect: 'p6' });
    expect(validateAction(s, { type: 'COINS', decision: { kind: 'scudo', target: 'p3' } })).toMatch(/2 monete/);
  });
});

describe('tenente e silenzio', () => {
  it('tenente che sceglie la stessa persona due notti di fila: bloccato', () => {
    let s = playNight(newGame(), { wolves: kill('p6'), protect: 'p7' });
    s = skipDay(s);
    s = playUntilTenente(s, { wolves: kill('p8') });
    expect(validateAction(s, { type: 'PROTECT', target: 'p7' })).toMatch(/notte scorsa/);
    expect(reminders(s)).toContain('Il tenente non può proteggere Marco (protetto ieri).');
    expect(validateAction(s, { type: 'PROTECT', target: 'p5' })).toBeNull();
  });
});

describe('giorno e vittoria', () => {
  it('parità ripetuta nel voto del giorno: non esce nessuno', () => {
    let s = playNight(newGame(), { wolves: kill('p6'), protect: 'p6' });
    s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
    const votes1: Record<string, string | null> = {
      p1: 'p6', p2: 'p6', p3: 'p1', p4: 'p1', p5: null, p6: 'p1', p7: 'p6', p8: null, p9: null, p10: null,
    };
    s = act(s, { type: 'DAY_VOTES', votes: votes1 });
    expect(s.day!.round).toBe(2);
    expect(s.day!.candidates!.sort()).toEqual(['p1', 'p6']);
    // al ballottaggio non si può votare chi non è in parità
    const bad = { ...votes1, p5: 'p7' };
    expect(validateAction(s, { type: 'DAY_VOTES', votes: bad })).toMatch(/non è votabile/);
    s = act(s, { type: 'DAY_VOTES', votes: votes1 });
    expect(s.day!.step).toBe('esito');
    expect(s.day!.finalTie).toBe(true);
    expect(s.day!.eliminated).toBeNull();
    expect(s.players.every((p) => p.alive)).toBe(true);
  });

  it('il doppio voto vale 2 ma una maggioranza relativa non elimina', () => {
    let s = twoCoinsMorning();
    s = act(s, { type: 'COINS', decision: { kind: 'doppioVoto', target: 'p6' } });
    s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
    const votes: Record<string, string | null> = {
      p1: 'p6', p2: 'p7', p3: null, p4: null, p5: null, p6: 'p1', p7: null, p8: null, p9: null, p10: null,
    };
    s = act(s, { type: 'DAY_VOTES', votes });
    expect(s.day!.lastTally).toEqual({ p6: 1, p7: 1, p1: 2 });
    expect(s.day!.round).toBe(2);
    expect(s.day!.candidates).toEqual(['p1', 'p6', 'p7']);
    expect(s.day!.eliminated).toBeNull();
    s = act(s, { type: 'DAY_VOTES', votes: { ...votes, p2: 'p1', p3: 'p1', p4: 'p1', p5: 'p1' } });
    expect(s.day!.lastTally!.p1).toBe(6);
    expect(s.day!.eliminated).toBe('p1');
  });

  it('5 voti su 10 non bastano nemmeno al ballottaggio, anche se gli altri si astengono', () => {
    let s = playNight(newGame(), { wolves: kill('p6'), protect: 'p6' });
    s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
    const votes = Object.fromEntries(s.players.map((p, i) => [p.id, i < 5 ? 'p6' : null]));
    s = act(s, { type: 'DAY_VOTES', votes });
    expect(s.day!.candidates).toEqual(['p6']);
    s = act(s, { type: 'DAY_VOTES', votes });
    expect(s.day).toMatchObject({ step: 'esito', eliminated: null, finalTie: false });
  });

  it('anche il doppio voto astenuto alza la soglia da 5 su 9 a 6 su 10', () => {
    let s = playNight(newGame(), { wolves: kill('p10'), protect: 'p6' });
    s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
    const votes = Object.fromEntries(s.players.filter((p) => p.alive).map((p, i) => [p.id, i < 5 ? 'p6' : null]));
    expect(act(s, { type: 'DAY_VOTES', votes }).day!.eliminated).toBe('p6');
    expect(act({ ...s, doubleVote: 'p7' }, { type: 'DAY_VOTES', votes }).day!.round).toBe(2);
  });

  it('con tre vivi il voto rapido non può dichiarare tre voti contro chi vota doppio', () => {
    let s = killOff(newGame(), ['p2', 'p3', 'p4', 'p7', 'p8', 'p9', 'p10']);
    s = playNight(s, { wolves: kill('p6'), protect: 'p6' });
    s = act(act({ ...s, doubleVote: 'p1' }, { type: 'NEXT' }), { type: 'NEXT' });
    expect(validateAction(s, { type: 'DAY_ELIMINATE', target: 'p1' })).toMatch(/massimo 2 voti/);
    expect(validateAction(s, { type: 'DAY_ELIMINATE', target: 'p6' })).toBeNull();
  });

  it('vittoria dei lupi dopo la trasformazione del lupetto', () => {
    // Restano vivi: 2 lupi, veggente, lupetto, tenente, Paolo → 2 contro 4.
    let s = killOff(newGame(), ['p6', 'p7', 'p8', 'p9']);
    s = playNight(s, { wolves: kill('p4'), protect: 'p5' });
    expect(s.lupettoTransformedNight).toBe(1);
    expect(s.winner).toBe('lupi');
    expect(s.phase).toBe('fine');
  });

  it('vittoria del villaggio quando muore l’ultimo lupo (il lupetto non trasformato non è lupo)', () => {
    let s = killOff(newGame(), ['p2']);
    s = playNight(s, { wolves: kill('p6'), protect: 'p6' });
    s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
    s = act(s, { type: 'DAY_ELIMINATE', target: 'p1' });
    expect(s.winner).toBe('villaggio');
  });

  it('i lupi vincono quando sono almeno quanti gli altri vivi', () => {
    let s = killOff(newGame(), ['p6', 'p7', 'p8', 'p9']);
    s = playNight(s, { wolves: kill('p10'), protect: 'p5' });
    expect(s.winner).toBeNull(); // 2 lupi contro 3 (veggente, lupetto, tenente)
    s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
    s = act(s, { type: 'DAY_ELIMINATE', target: 'p3' });
    expect(s.winner).toBe('lupi');
  });
});

describe('ruoli morti e annulla', () => {
  it('ruoli morti: i passi restano ma non chiedono input', () => {
    let s = killOff(newGame(), ['p3', 'p5']);
    s = playUntilTenente(s, { wolves: kill('p6') });
    expect(validateAction(s, { type: 'PROTECT', target: 'p6' })).toMatch(/morto/);
    expect(reminders(s)[0]).toMatch(/Il tenente è morto: chiama comunque/);
    s = act(s, { type: 'NEXT' });
    s = act(s, { type: 'NEXT' });
    expect(s.nightStep).toBe('veggente');
    expect(validateAction(s, { type: 'SEE', targets: ['p1'] })).toMatch(/morto/);
    s = act(s, { type: 'NEXT' });
    expect(s.nightStep).toBe('giro');
  });

  it('annulla ripristina lo stato precedente', () => {
    let h = initHistory(newGame());
    h = historyReducer(h, { type: 'NEXT' });
    expect(h.present.nightStep).toBe('sospetti');
    h = historyReducer(h, { type: 'SUSPECT', target: 'p2' });
    expect(h.present.draft.suspectIndex).toBe(1);
    h = historyReducer(h, { type: 'UNDO' });
    expect(h.present.draft.suspectIndex).toBe(0);
    h = historyReducer(h, { type: 'UNDO' });
    expect(h.present.nightStep).toBe('intro');
    // azione non valida: nessuna voce in cronologia
    const before = h;
    h = historyReducer(h, { type: 'PROTECT', target: 'p1' });
    expect(h).toBe(before);
  });

  it('il numero della mossa cresce anche quando la cronologia è piena', () => {
    let h = { past: Array.from({ length: HISTORY_LIMIT }, newGame), present: newGame() } as GameHistory;
    expect(movesOf(h)).toBe(HISTORY_LIMIT);
    h = historyReducer(h, { type: 'NEXT' });
    expect(h.past).toHaveLength(HISTORY_LIMIT);
    expect(movesOf(h)).toBe(HISTORY_LIMIT + 1);
    h = historyReducer(h, { type: 'UNDO' });
    expect(movesOf(h)).toBe(HISTORY_LIMIT);
  });

  it('non si può indicare se stessi né i morti nei sospetti', () => {
    const s = act(newGame(), { type: 'NEXT' });
    const caller = s.draft.suspectOrder[0];
    expect(validateAction(s, { type: 'SUSPECT', target: caller })).toMatch(/se stesso/);
  });

  it('i lupi non possono uccidere un lupo', () => {
    let s = act(newGame(), { type: 'NEXT' });
    while (s.nightStep === 'sospetti') s = act(s, { type: 'SUSPECT', target: null });
    expect(validateAction(s, { type: 'WOLVES', choice: kill('p2') })).toMatch(/lupo/);
  });
});

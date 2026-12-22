import { describe, expect, it } from 'vitest';
import { gameReducer, validateAction } from '../reducer';
import { lupettoSignal, seerAnswer, visionsLeft } from '../rules';
import { historyReducer, initHistory } from '../history';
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
    expect(s.log.some((l) => l.text.includes('Anna: SÌ'))).toBe(true);
    expect(s.used.falsaTraccia).toBe(true);
  });

  it('falsa traccia non controllata: si consuma comunque e non vale la notte dopo', () => {
    let s = playNight(newGame(), { wolves: kill('p7'), falseTrail: 'p6', protect: 'p5', see: ['p8'] });
    expect(s.log.some((l) => l.text.includes('Luca: NO'))).toBe(true);
    expect(s.used.falsaTraccia).toBe(true);
    s = skipDay(s);
    expect(seerAnswer(s, 'p6')).toBe(false);
    s = act(s, { type: 'NEXT' });
    while (s.nightStep === 'sospetti') s = act(s, { type: 'SUSPECT', target: null });
    expect(validateAction(s, { type: 'WOLVES', choice: kill('p8'), falseTrail: 'p9' })).toMatch(/già stata usata/);
  });

  it('falsa traccia: vietata sul veggente e sui lupi, ammessa sul lupetto non trasformato', () => {
    let s = act(newGame(), { type: 'NEXT' });
    while (s.nightStep === 'sospetti') s = act(s, { type: 'SUSPECT', target: null });
    expect(validateAction(s, { type: 'WOLVES', choice: kill('p6'), falseTrail: 'p3' })).toMatch(/veggente/);
    expect(validateAction(s, { type: 'WOLVES', choice: kill('p6'), falseTrail: 'p2' })).toMatch(/lupo/);
    expect(validateAction(s, { type: 'WOLVES', choice: kill('p6'), falseTrail: 'p4' })).toBeNull();
  });

  it('il veggente ha 2 visioni in tutta la partita e una sola per notte', () => {
    let s = playUntilTenente(newGame(), { wolves: kill('p6'), falseTrail: 'p7' });
    s = act(act(s, { type: 'PROTECT', target: 'p6' }), { type: 'NEXT' });
    expect(validateAction(s, { type: 'SEE', targets: ['p7', 'p1'] })).toMatch(/una sola/i);
    expect(validateAction(s, { type: 'SEE', targets: ['p3'] })).toMatch(/se stesso/);
    // Rinunciare non consuma niente.
    expect(visionsLeft(act(s, { type: 'SEE', targets: [] }))).toBe(2);
    s = act(s, { type: 'SEE', targets: ['p7'] });
    expect(s.draft.seer!.results.p7).toBe(true);
    expect(visionsLeft(s)).toBe(1);
    s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
    s = skipDay(playNight(skipDay(s), { wolves: kill('p7'), protect: 'p7', see: ['p8'] }));
    s = playUntilTenente(s, { wolves: kill('p8') });
    s = act(act(s, { type: 'PROTECT', target: 'p8' }), { type: 'NEXT' });
    expect(s.nightStep).toBe('veggente');
    expect(validateAction(s, { type: 'SEE', targets: ['p9'] })).toMatch(/tutte le sue visioni/);
    expect(validateAction(s, { type: 'NEXT' })).toBeNull();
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

  it('persona zittita due volte: bloccato', () => {
    let s = playNight(newGame(), { wolves: kill('p6'), silence: 'p7', protect: 'p5' });
    expect(s.silencedToday).toBe('p7');
    s = skipDay(s); // notte 2
    expect(s.silencedToday).toBeNull();
    s = skipDay(playNight(s, { wolves: kill('p8'), protect: 'p9' })); // notte 3
    expect(s.night).toBe(3);
    s = act(s, { type: 'NEXT' });
    while (s.nightStep === 'sospetti') s = act(s, { type: 'SUSPECT', target: null });
    expect(validateAction(s, { type: 'WOLVES', choice: kill('p9'), silence: 'p7' })).toMatch(/già stato zittito/);
    expect(validateAction(s, { type: 'WOLVES', choice: kill('p9'), silence: 'p1' })).toBeNull();
  });

  it('silenzio in una notte pari con l’impostazione predefinita: bloccato', () => {
    let s = skipDay(playNight(newGame(), { wolves: kill('p6'), protect: 'p5' }));
    expect(s.night).toBe(2);
    s = act(s, { type: 'NEXT' });
    while (s.nightStep === 'sospetti') s = act(s, { type: 'SUSPECT', target: null });
    expect(validateAction(s, { type: 'WOLVES', choice: kill('p7'), silence: 'p8' })).toMatch(/dispari/);
  });

  it('impostazione "ogni notte" ammette il silenzio nelle notti pari; "max 2" lo limita', () => {
    let s = skipDay(playNight(newGame('ogni'), { wolves: kill('p6'), protect: 'p5' }));
    s = playUntilTenente(s, { wolves: kill('p7'), silence: 'p8' });
    expect(s.draft.silence).toBe('p8');

    let m = playNight(newGame('max2'), { wolves: kill('p6'), silence: 'p7', protect: 'p5' });
    m = skipDay(m);
    m = skipDay(playNight(m, { wolves: kill('p8'), silence: 'p9', protect: 'p9' }));
    m = act(m, { type: 'NEXT' });
    while (m.nightStep === 'sospetti') m = act(m, { type: 'SUSPECT', target: null });
    expect(validateAction(m, { type: 'WOLVES', choice: kill('p10'), silence: 'p1' })).toMatch(/2 volte/);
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

  it('il doppio voto vale 2 e rompe la parità', () => {
    let s = twoCoinsMorning();
    s = act(s, { type: 'COINS', decision: { kind: 'doppioVoto', target: 'p6' } });
    s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
    const votes: Record<string, string | null> = {
      p1: 'p6', p2: 'p7', p3: null, p4: null, p5: null, p6: 'p1', p7: null, p8: null, p9: null, p10: null,
    };
    s = act(s, { type: 'DAY_VOTES', votes });
    expect(s.day!.lastTally).toEqual({ p6: 1, p7: 1, p1: 2 });
    expect(s.day!.eliminated).toBe('p1');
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

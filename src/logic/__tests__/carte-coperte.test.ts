import { describe, expect, it } from 'vitest';
import { historyReducer, initHistory } from '../history';
import { validateAction } from '../reducer';
import { identifyRole, nightSteps, roleCount, seerAnswer } from '../rules';
import { compositionFor, createGame, maxWolves, validateSetup } from '../setup';
import type { ExtraRole, GameState } from '../types';
import { ROSTER, act } from './helpers';

/** Stessi nomi del tavolo di prova, ma con le carte coperte: nessun ruolo noto all'inizio. */
function coveredGame(extras: ExtraRole[] = ['lupetto']): GameState {
  return createGame({ players: ROSTER.map(([name]) => ({ name, role: null })), extras, seed: 42, discover: true });
}

/** Tutti (anche i lupi) indicano Lupo1, tranne Lupo1 che indica Anna. */
function suspects(s: GameState): GameState {
  s = act(s, { type: 'NEXT' });
  while (s.nightStep === 'sospetti') {
    const caller = s.players.find((p) => p.id === s.draft.suspectOrder[s.draft.suspectIndex])!;
    s = act(s, { type: 'SUSPECT', target: caller.id === 'p1' ? 'p6' : 'p1' });
  }
  return s;
}

describe('carte coperte: i ruoli si scoprono nella prima notte', () => {
  it('si può iniziare solo con i nomi; nessun ruolo è noto', () => {
    expect(validateSetup(ROSTER.map(([name]) => ({ name, role: null })), { rolesLater: true })).toEqual([]);
    const s = coveredGame();
    expect(s.discovering).toBe(true);
    expect(s.players.every((p) => p.hidden)).toBe(true);
  });

  it('senza lupetto il narratore non lo chiama: dal tenente si passa al veggente', () => {
    let s = suspects(coveredGame([]));
    expect(nightSteps(s)).toEqual(['intro', 'sospetti', 'lupi', 'tenente', 'veggente', 'giro']);
    s = act(s, { type: 'IDENTIFY', role: 'lupo', ids: ['p1', 'p2'] });
    s = act(s, { type: 'WOLVES', choice: { kind: 'uccidi', target: 'p4' } });
    s = act(s, { type: 'IDENTIFY', role: 'tenente', ids: ['p5'] });
    s = act(s, { type: 'PROTECT', target: 'p5' });
    expect(s.nightStep).toBe('veggente');
    s = act(s, { type: 'IDENTIFY', role: 'veggente', ids: ['p3'] });
    expect(s.discovering).toBe(false);
    expect(s.players.filter((p) => p.role === 'cittadino')).toHaveLength(6);
    s = act(act(act(s, { type: 'SEE', targets: ['p1'] }), { type: 'NEXT' }), { type: 'NEXT' });
    // Chi viene morso muore: nessuno diventa lupo.
    expect(s.players.find((p) => p.id === 'p4')!.alive).toBe(false);
    expect(s.lupettoTransformedNight).toBeNull();
  });

  it('ogni ruolo va indicato quando si sveglia, con il numero giusto di persone', () => {
    let s = suspects(coveredGame());
    expect(s.nightStep).toBe('lupi');
    expect(identifyRole(s)).toBe('lupo');
    expect(validateAction(s, { type: 'WOLVES', choice: { kind: 'uccidi', target: 'p6' } })).toMatch(/chi sono i lupi/);
    expect(validateAction(s, { type: 'IDENTIFY', role: 'lupo', ids: ['p1'] })).toMatch(/Indica 2 persone/);
    expect(validateAction(s, { type: 'IDENTIFY', role: 'tenente', ids: ['p5'] })).toMatch(/Non è il turno/);
    s = act(s, { type: 'IDENTIFY', role: 'lupo', ids: ['p1', 'p2'] });
    expect(identifyRole(s)).toBeNull();
    s = act(s, { type: 'WOLVES', choice: { kind: 'uccidi', target: 'p6' } });

    expect(validateAction(s, { type: 'PROTECT', target: 'p5' })).toMatch(/chi è il tenente/);
    expect(validateAction(s, { type: 'IDENTIFY', role: 'tenente', ids: ['p1'] })).toMatch(/ha già un ruolo/);
    s = act(s, { type: 'IDENTIFY', role: 'tenente', ids: ['p5'] });
    s = act(s, { type: 'PROTECT', target: 'p5' });

    expect(validateAction(s, { type: 'NEXT' })).toMatch(/chi è il lupetto/);
    s = act(s, { type: 'IDENTIFY', role: 'lupetto', ids: ['p4'] });
    s = act(s, { type: 'NEXT' });

    s = act(s, { type: 'IDENTIFY', role: 'veggente', ids: ['p3'] });
    expect(s.discovering).toBe(false);
    expect(s.players.filter((p) => p.role === 'cittadino').map((p) => p.id)).toEqual(['p6', 'p7', 'p8', 'p9', 'p10']);
    expect(s.players.some((p) => p.hidden)).toBe(false);
    expect(seerAnswer(s, 'p1')).toBe(true);
    s = act(s, { type: 'SEE', targets: ['p1'] });
    s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });

    // I sospetti raccolti prima di conoscere i ruoli contano solo per i cittadini: Lupo1 fiutato.
    expect(s.phase).toBe('mattina');
    expect(s.morning!.dead).toBe('p6');
    expect(s.morning!.outcome).toBe('fiutato');
    expect(s.coins).toBe(1);
  });

  it('falsa traccia sul veggente ancora sconosciuto: si consuma senza effetto', () => {
    let s = suspects(coveredGame());
    s = act(s, { type: 'IDENTIFY', role: 'lupo', ids: ['p1', 'p2'] });
    s = act(s, { type: 'WOLVES', choice: { kind: 'uccidi', target: 'p6' }, falseTrail: 'p3' });
    s = act(s, { type: 'IDENTIFY', role: 'tenente', ids: ['p5'] });
    s = act(s, { type: 'PROTECT', target: 'p5' });
    s = act(s, { type: 'IDENTIFY', role: 'lupetto', ids: ['p4'] });
    s = act(s, { type: 'NEXT' });
    s = act(s, { type: 'IDENTIFY', role: 'veggente', ids: ['p3'] });
    expect(s.draft.falseTrail).toBeNull();
    s = act(s, { type: 'SEE', targets: ['p7'] });
    s = act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
    expect(s.used.falsaTraccia).toBe(true);
    expect(s.powers).toMatchObject({ falsaTraccia: 1, tracceSprecate: 1, tracceRiuscite: 0 });
  });

  it('annulla toglie anche l’indicazione di un ruolo', () => {
    let h = initHistory(suspects(coveredGame()));
    h = historyReducer(h, { type: 'IDENTIFY', role: 'lupo', ids: ['p1', 'p2'] });
    expect(identifyRole(h.present)).toBeNull();
    h = historyReducer(h, { type: 'UNDO' });
    expect(identifyRole(h.present)).toBe('lupo');
    expect(h.present.players.every((p) => p.hidden)).toBe(true);
  });
});

describe('numero di lupi a scelta', () => {
  const names = ROSTER.map(([name]) => ({ name, role: null }));

  it('limiti: almeno 1 lupo, e i lupi non vincono subito', () => {
    expect(maxWolves(10, ['lupetto'])).toBe(3);
    expect(maxWolves(10)).toBe(4);
    expect(maxWolves(15, ['lupetto'])).toBe(6);
    expect(compositionFor(10, 3, ['lupetto'])).toEqual({ lupo: 3, veggente: 1, lupetto: 1, tenente: 1, medium: 0, gufo: 0, guaritrice: 0, criceto: 0, indemoniato: 0, mitomane: 0, cittadino: 4 });
    expect(validateSetup(names, { rolesLater: true, wolves: 4 })).toEqual([]);
    expect(validateSetup(names, { rolesLater: true, wolves: 5 }).join(' ')).toMatch(/da 1 a 4/);
    expect(validateSetup(names, { rolesLater: true, wolves: 4, extras: ['lupetto'] }).join(' ')).toMatch(/da 1 a 3/);
    expect(validateSetup(names, { rolesLater: true, wolves: 0 }).join(' ')).toMatch(/da 1 a 4/);
  });

  it('ruoli assegnati prima: la composizione deve rispettare i lupi scelti', () => {
    const three = ROSTER.map(([name, role]) => ({ name, role: name === 'Anna' ? ('lupo' as const) : role }));
    const extras: ExtraRole[] = ['lupetto'];
    expect(validateSetup(three, { wolves: 3, extras })).toEqual([]);
    expect(validateSetup(three, { extras }).join(' ')).toMatch(/servono 2 lupi/);
    const s = createGame({ players: three, wolves: 3, extras, seed: 1 });
    expect(s.settings.wolves).toBe(3);
  });

  it('carte coperte con 3 lupi: vanno indicati 3 lupi', () => {
    let s = createGame({ players: names, seed: 42, discover: true, wolves: 3, extras: ['lupetto'] });
    expect(roleCount(s, 'lupo')).toBe(3);
    expect(roleCount(s, 'cittadino')).toBe(4);
    s = suspects(s);
    expect(validateAction(s, { type: 'IDENTIFY', role: 'lupo', ids: ['p1', 'p2'] })).toMatch(/Indica 3 persone/);
    s = act(s, { type: 'IDENTIFY', role: 'lupo', ids: ['p1', 'p2', 'p6'] });
    expect(s.players.filter((p) => p.role === 'lupo')).toHaveLength(3);
  });
});

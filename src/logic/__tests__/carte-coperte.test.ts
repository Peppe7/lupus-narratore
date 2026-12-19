import { describe, expect, it } from 'vitest';
import { historyReducer, initHistory } from '../history';
import { validateAction } from '../reducer';
import { identifyRole, seerAnswer } from '../rules';
import { createGame, validateSetup } from '../setup';
import type { GameState } from '../types';
import { ROSTER, act } from './helpers';

/** Stessi nomi del tavolo di prova, ma con le carte coperte: nessun ruolo noto all'inizio. */
function coveredGame(): GameState {
  return createGame({ players: ROSTER.map(([name]) => ({ name, role: null })), seed: 42, discover: true });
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

  it('falsa traccia sul veggente ancora sconosciuto: non vale e resta disponibile', () => {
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
    expect(s.used.falsaTraccia).toBe(false);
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

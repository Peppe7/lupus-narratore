import { describe, expect, it } from 'vitest';
import { suggestedComposition, validateSetup } from '../setup';
import { computeStats, parseBackup, toRecord } from '../stats';
import { shuffle } from '../rng';
import type { GameRecord, Role } from '../types';
import { ROSTER, act, killOff, newGame, playNight } from './helpers';

describe('preparazione', () => {
  it('composizione suggerita', () => {
    expect(suggestedComposition(10)).toEqual({ lupo: 2, veggente: 1, lupetto: 1, tenente: 1, medium: 0, gufo: 0, guaritrice: 0, criceto: 0, indemoniato: 0, mitomane: 0, cittadino: 5 });
    expect(suggestedComposition(13)).toEqual({ lupo: 2, veggente: 1, lupetto: 1, tenente: 1, medium: 0, gufo: 0, guaritrice: 0, criceto: 0, indemoniato: 0, mitomane: 0, cittadino: 8 });
    expect(suggestedComposition(14)).toEqual({ lupo: 3, veggente: 1, lupetto: 1, tenente: 1, medium: 0, gufo: 0, guaritrice: 0, criceto: 0, indemoniato: 0, mitomane: 0, cittadino: 8 });
    expect(suggestedComposition(15).cittadino).toBe(9);
  });

  it('verifica la composizione esatta', () => {
    const ok = ROSTER.map(([name, role]) => ({ name, role }));
    expect(validateSetup(ok)).toEqual([]);
    const wrong = ok.map((p) => (p.name === 'Anna' ? { ...p, role: 'lupo' as Role } : p));
    expect(validateSetup(wrong).join(' ')).toMatch(/servono 2 lupi/);
    expect(validateSetup(ok.slice(0, 9)).join(' ')).toMatch(/almeno 10/);
    const dup = ok.map((p) => (p.name === 'Anna' ? { ...p, name: 'marco' } : p));
    expect(validateSetup(dup).join(' ')).toMatch(/ripetuto/);
    const missing = ok.map((p) => (p.name === 'Anna' ? { ...p, role: null } : p));
    expect(validateSetup(missing).join(' ')).toMatch(/Ruolo da assegnare: Anna/);
  });

  it('il mescolamento con seme è deterministico e completo', () => {
    const [a] = shuffle([1, 2, 3, 4, 5], 7);
    const [b] = shuffle([1, 2, 3, 4, 5], 7);
    expect(a).toEqual(b);
    expect([...a].sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

function rec(winner: GameRecord['winner'], nights: number, wolfNames = ['Lupo1', 'Lupo2']): GameRecord {
  return {
    id: Math.random().toString(36),
    date: '2026-01-01',
    endedAt: '2026-01-01',
    players: ROSTER.map(([name, role]) => ({
      name,
      role,
      team: wolfNames.includes(name) ? 'lupi' : 'villaggio',
      alive: true,
    })),
    winner,
    nights,
    log: [],
    powers: { braccia: 1, falsaTraccia: 0, visioni: 0, risurrezioni: 0, doppioVoto: 0, scudo: 0, rimanda: 0, protezioniRiuscite: 0 },
  };
}

describe('statistiche', () => {
  it('distingue le vittorie del criceto e legge anche i vecchi contatori dei poteri', () => {
    const records = Array.from({ length: 10 }, (_, i) => rec(i < 8 ? 'criceto' : 'lupi', 2));
    records[0].powers = { ...records[0].powers, falsaTraccia: 1, tracceSprecate: 1 };
    const stats = computeStats(records);
    expect(stats).toMatchObject({ hamsterWins: 8, hamsterPct: 80, balance: { dominant: 'criceto' } });
    expect(stats.powers.tracceSprecate).toMatchObject({ games: 1, total: 1, pct: 10 });
    expect(stats.powers.tracceRiuscite.total).toBe(0);
  });

  it('conteggi e percentuali', () => {
    const st = computeStats([rec('lupi', 3), rec('villaggio', 5), rec('villaggio', 4)]);
    expect(st.games).toBe(3);
    expect(st.wolfWins).toBe(1);
    expect(st.villagePct).toBeCloseTo(66.7);
    expect(st.avgNights).toBe(4);
    const lupo1 = st.players.find((p) => p.name === 'Lupo1')!;
    expect(lupo1).toMatchObject({ played: 3, won: 1, wonAsWolf: 1, wonAsVillage: 0 });
    const anna = st.players.find((p) => p.name === 'Anna')!;
    expect(anna).toMatchObject({ played: 3, won: 2, wonAsVillage: 2 });
    expect(st.powers.braccia).toMatchObject({ games: 3, total: 3, pct: 100 });
    expect(st.balance).toBeNull();
  });

  it('indicatore di equilibrio dopo 10 partite oltre il 70%', () => {
    const lupi = Array.from({ length: 8 }, () => rec('lupi', 3));
    const vill = Array.from({ length: 2 }, () => rec('villaggio', 3));
    expect(computeStats([...lupi.slice(0, 7), ...vill]).balance).toBeNull(); // 9 partite
    const st = computeStats([...lupi, ...vill]);
    expect(st.balance).toMatchObject({ dominant: 'lupi' });
    const st2 = computeStats(Array.from({ length: 10 }, (_, i) => rec(i < 8 ? 'villaggio' : 'lupi', 3)));
    expect(st2.balance).toMatchObject({ dominant: 'villaggio' });
    const st3 = computeStats(Array.from({ length: 10 }, (_, i) => rec(i < 7 ? 'villaggio' : 'lupi', 3)));
    expect(st3.balance).toBeNull(); // esattamente 70%: non supera la soglia
  });

  it('record di una partita conclusa: il lupetto trasformato è nella squadra dei lupi', () => {
    let s = killOff(newGame(), ['p6', 'p7', 'p8', 'p9']);
    s = playNight(s, { wolves: { kind: 'uccidi', target: 'p4' }, protect: 'p5' });
    const r = toRecord(s, '2026-01-02');
    expect(r.winner).toBe('lupi');
    expect(r.players.find((p) => p.name === 'Leo')!.team).toBe('lupi');
    expect(r.nights).toBe(1);
  });

  it('import del backup: accetta il formato esportato e rifiuta file non validi', () => {
    const data = { app: 'lupus-narratore', games: [rec('lupi', 2)] };
    expect(parseBackup(JSON.parse(JSON.stringify(data)))).toHaveLength(1);
    expect(() => parseBackup({ foo: 1 })).toThrow();
    expect(() => parseBackup([{ id: 'x', winner: 'nessuno', players: [], nights: 1 }])).toThrow();
  });

  it('una partita in corso non produce record', () => {
    expect(() => toRecord(act(newGame(), { type: 'NEXT' }), 'x')).toThrow();
  });
});

import { describe, expect, it } from 'vitest';
import { renameRoles } from '../renamed';
import { upgradeRoom, type Room } from '../../online/room';

/** Nomi che contengono, o sono, il vecchio nome di un ruolo. */
const NAMES = ['Sputtanato', 'Puttanella', 'puttana', 'Puttana', 'La Puttana', 'xputtana99', 'Ada'];

const old = () => {
  const players = NAMES.map((name, i) => ({ id: `p${i + 1}`, name, role: i === 6 ? 'puttana' : 'cittadino', alive: true }));
  const log = [
    { n: 2, phase: 'notte', text: 'La puttana riporta in vita Sputtanato.', ev: { k: 'risorto', who: 'Sputtanato' } },
    { n: 1, phase: 'notte', text: 'Puttana: Ada.' },
    { n: 2, phase: 'giorno', text: 'puttana ha votato Puttana, La Puttana ha votato xputtana99.', ev: { k: 'cuore', who: 'puttana', other: 'Puttanella' } },
  ];
  return { version: 2 as const, id: 'puttana-1', nightStep: 'puttana', settings: { extras: ['gufo', 'puttana'] }, players, log, composition: { puttana: 1 } };
};

describe('partite con i vecchi nomi dei ruoli', () => {
  it('cambia ruoli, passi, chiavi e registro', () => {
    const g = renameRoles(old());
    expect(g).toMatchObject({ nightStep: 'guaritrice', settings: { extras: ['gufo', 'guaritrice'] }, composition: { guaritrice: 1 } });
    expect(g.players[6]).toMatchObject({ name: 'Ada', role: 'guaritrice' });
    expect(g.log.map((e) => e.text)).toEqual([
      'La guaritrice riporta in vita Sputtanato.',
      'Guaritrice: Ada.',
      'puttana ha votato Puttana, La Puttana ha votato xputtana99.',
    ]);
  });

  it('nomi, identificativi ed eventi con i nomi restano identici', () => {
    const g = renameRoles(old());
    expect(g.id).toBe('puttana-1');
    expect(g.players.map((p) => p.name)).toEqual(NAMES);
    expect(g.log.map((e) => e.ev)).toEqual(old().log.map((e) => e.ev));
  });

  it('una seconda volta non cambia più niente, e ciò che è già aggiornato non viene copiato', () => {
    const g = renameRoles(old());
    expect(renameRoles(g)).toBe(g);
    expect(renameRoles(NAMES)).toBe(NAMES);
  });

  it('gli oggetti condivisi restano condivisi', () => {
    const a = old();
    const b = { ...a, nightStep: 'medium' };
    const [x, y] = renameRoles([a, b]);
    expect(x.log).toBe(y.log);
    expect(x.players).toBe(y.players);
  });

  it('stanza salvata: codici, chat, posti e nomi non si toccano; promemoria e momento sì', () => {
    const game = old();
    const saved = {
      code: 'ABCDE',
      hostId: 'm1',
      narratorId: null,
      members: NAMES.map((name, i) => ({ id: `m${i + 1}`, name, token: `puttana-${i}`, online: true })),
      config: { mode: 'auto', wolves: null, extras: ['puttana'], universe: 'classico', minutes: 3 },
      stage: 'gioco',
      game,
      seat: Object.fromEntries(NAMES.map((_, i) => [`m${i + 1}`, `p${i + 1}`])),
      pending: { key: '2|notte|puttana||0', wolfChat: [{ from: 'm1', name: 'Sputtanato', text: 'puttana miseria, tocca alla Puttana' }] },
      notes: { p7: [{ k: 'notte', n: 2, mark: 'puttana', label: 'Riportato in vita', text: 'puttana' }, { k: 'notte', n: 3, mark: 'puttana', label: 'x', text: 'La puttana salva Puttanella' }] },
      notice: { text: 'Sputtanato è fuori dalla stanza.', at: 1 },
      timer: null,
      scheduled: { at: 5, key: '2|notte|puttana||0' },
      past: [{ game: { ...game, nightStep: 'medium' }, notes: {} }],
    } as unknown as Room;
    const room = upgradeRoom(saved);
    expect(room.members).toEqual(saved.members);
    expect(room.seat).toEqual(saved.seat);
    expect(room.pending.wolfChat).toEqual(saved.pending.wolfChat);
    expect(room.notice).toEqual(saved.notice);
    expect(room.config.extras).toEqual(['guaritrice']);
    expect([room.pending.key, room.scheduled!.key]).toEqual(['2|notte|guaritrice||0', '2|notte|guaritrice||0']);
    // Il primo promemoria è il nome di una persona.
    expect(room.notes.p7.map((n) => [n.mark, n.text])).toEqual([['guaritrice', 'puttana'], ['guaritrice', 'La guaritrice salva Puttanella']]);
    expect(room.past![0].game.log).toBe(room.game!.log);
    expect(room.game!.players.map((p) => p.name)).toEqual(NAMES);
  });
});

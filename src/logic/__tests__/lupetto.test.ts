import { describe, expect, it } from 'vitest';
import { UNIVERSES, inUniverse, isLupettoTransformed, lupettoSignal, reminders, roleInfo } from '..';
import { act, newGame, playNight, playUntilTenente, skipDay } from './helpers';

/** Il segnale che il narratore dà al lupetto (p4) nella notte in corso. */
const signal = (s: ReturnType<typeof newGame>) => ({ sign: lupettoSignal(s), say: reminders(s).join(' ') });

describe('la guida del lupetto dice quello che fa il gioco', () => {
  it('NO se non è attaccato, SÌ nella notte in cui si trasforma, poi solo copertura', () => {
    const at = (s: ReturnType<typeof newGame>, target: string) => act(playUntilTenente(s, { wolves: { kind: 'uccidi', target } }), { type: 'PROTECT', target: s.lastProtected === 'p5' ? 'p3' : 'p5' });
    const first = at(newGame(), 'p6');
    expect(first.nightStep).toBe('lupetto');
    expect(signal(first)).toMatchObject({ sign: 'no', say: expect.stringMatching(/fagli NO/) });

    const second = at(skipDay(playNight(newGame(), { wolves: { kind: 'uccidi', target: 'p6' }, protect: 'p5' })), 'p4');
    expect(signal(second)).toMatchObject({ sign: 'si', say: expect.stringMatching(/Fagli SÌ/) });

    const turned = skipDay(playNight(newGame(), { wolves: { kind: 'uccidi', target: 'p4' }, protect: 'p5' }));
    expect(isLupettoTransformed(turned)).toBe(true);
    const third = at(turned, 'p7');
    expect(signal(third).sign).toBe('gia-lupo');
    expect(signal(third).say).toMatch(/solo di copertura/);
    expect(signal(third).say).not.toMatch(/SÌ/);
  });

  it('la scheda non promette un segnale dopo la trasformazione, in nessun universo', () => {
    for (const { id } of Object.values(UNIVERSES)) {
      const text = roleInfo('lupetto', true, id).special.join(' ');
      expect(text).toContain('SÌ se si trasforma, altrimenti NO');
      expect(text).toContain('serve soltanto da copertura');
      expect(text).not.toMatch(/già (un )?lupo/i);
      expect(inUniverse(id, text)).toBe(text);
    }
  });
});

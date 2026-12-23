import { existsSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLASSIC, ROLE_ORDER, UNIVERSE_IDS, universeOf, wakeCall } from '../../logic';
import { newGame } from '../../logic/__tests__/helpers';
import RECORDED from '../client/voce.json';
import DURATIONS from '../durations.json';
import { speechMs } from '../room';
import { lineStarts } from '../client/voice';
import { FIXED_LINES, goodnight, sayLines } from '../narration';
import { clipId, clipsFor, SOMEONE, speechPlan, split } from '../voice-text';

/** Tutto quello che il narratore può dire, con {x} al posto dei nomi. */
function everyLine(): string[] {
  const out = [
    ...FIXED_LINES,
    ...ROLE_ORDER.filter((r) => r !== 'cittadino').flatMap((r) => [wakeCall(r), goodnight(r)]),
    'Il villaggio ha fiutato qualcosa.',
    'Il villaggio è diviso.',
    'Le monete sono sparite.',
    'Il gufo ha indicato {x}.',
    'Un miracolo: {x} è di nuovo tra noi.',
    '{x} e {x}.',
  ];
  for (const id of UNIVERSE_IDS) {
    const u = universeOf(id);
    for (const t of Object.values(u.lines ?? CLASSIC).flat())
      for (const borgo of t.includes('{borgo}') ? u.places : ['']) out.push(t.replaceAll('{borgo}', borgo));
  }
  return out;
}
const texts = [...new Set([SOMEONE, ...everyLine().flatMap((l) => split(l).flatMap((c) => ('slot' in c ? [] : [c.text])))])];

// `VOCE=file.json npx vitest run voce` scrive i testi da registrare per scripts/generate-voce.py.
if (process.env.VOCE) writeFileSync(process.env.VOCE, JSON.stringify(texts, null, 1));

describe('voce del narratore', () => {
  const ids = new Set(RECORDED as string[]);
  const has = (t: string) => ids.has(clipId(t));

  it.skipIf(!!process.env.VOCE)('ogni frase possibile è registrata', () => {
    expect(texts.filter((t) => !has(t))).toEqual([]);
    for (const id of ids) {
      expect(existsSync(`online/voce/${id}.m4a`), id).toBe(true);
      expect((DURATIONS as Record<string, number>)[id], id).toBeGreaterThan(0);
    }
  });

  it.skipIf(!!process.env.VOCE)('il timer del server somma le durate registrate e le pause, esclusa la pausa finale', () => {
    const ms = (text: string) => (DURATIONS as Record<string, number>)[clipId(text)];
    const first = 'Il villaggio è diviso.';
    const second = 'Le monete sono sparite.';
    expect(speechMs([first])).toBe(600 + ms(first));
    expect(speechMs([first, second])).toBe(600 + ms(first) + 600 + ms(second));
    const intro = sayLines(newGame());
    expect(speechMs(intro)).toBe(600 + intro.reduce((t, line) => t + ms(line), 0) + 2 * 600 + 2350);
    const prefix = 'Il gufo ha indicato…';
    const name = 'Zzqtlyx';
    expect(speechMs(['Il gufo ha indicato Ada.'], ['Ada'])).toBe(600 + ms(prefix) + 60 + ms('nome:ada'));
    expect(speechMs([`Il gufo ha indicato ${name}.`], [name])).toBeGreaterThanOrEqual(600 + ms(prefix) + 60 + 1500 + ms(SOMEONE));
    expect(Number.isFinite(speechMs(['Frase senza registrazione.']))).toBe(true);
  });

  it.skipIf(!!process.env.VOCE)('i sottotitoli rispettano le pause e i nomi della battuta precedente', () => {
    const intro = sayLines(newGame());
    const pause = 2350;
    const start = lineStarts(intro, []).at(-1)!;
    expect(Math.round(start * 1000)).toBe(speechMs(intro.slice(0, -1)) - 600 + pause);
    const line = 'Il gufo ha indicato Ada.';
    const next = lineStarts([line, 'Le monete sono sparite.'], ['Ada'])[1];
    expect(Math.round(next * 1000)).toBe(speechMs([line], ['Ada']) - 600 + 600);
  });

  it('la pausa segue la punteggiatura, anche attorno ai nomi e tra due battute', () => {
    const gaps = (lines: string[]) => speechPlan(lines, ['Ada', 'Ugo'], (t) => !/Ada|Ugo/.test(t))!.map((c) => c.gap);
    expect(gaps(['Ada, è stato un piacere. Il villaggio ti ha eliminato.'])).toEqual([0.32, 0]);
    expect(gaps(['Il villaggio ha deciso: fuori Ada. Che sia la scelta giusta?', 'Le monete sono sparite.'])).toEqual([0.06, 0.6, 0.7, 0]);
    expect(gaps(['Ballottaggio tra Ada e Ugo.'])).toEqual([0.06, 0.12, 0.06, 0]);
  });

  it('i nomi registrati si compongono, gli altri si leggono come sono scritti', () => {
    const known = new Set(['nome:ada', 'nome:maria', 'nome:rossi']);
    const has = (t: string) => (t.startsWith('nome:') ? known.has(t) : !/ada|peppins|rossi|fefe|🐺/i.test(t));
    const say = (l: string, names: string[]) => clipsFor(l, names, has)?.map((c) => c.say ?? c.text);
    expect(say('Brutte notizie: stanotte ci ha lasciato Ada (bot).', ['Ada (bot)'])).toEqual(['Brutte notizie: stanotte ci ha lasciato…', 'nome:ada']);
    expect(say('Il villaggio ha eliminato Peppins.', ['Peppins'])).toEqual(['Il villaggio ha eliminato…', 'Peppins']);
    expect(say('Il villaggio ha eliminato maria rossi.', ['maria rossi'])).toEqual(['Il villaggio ha eliminato…', 'nome:maria', 'nome:rossi']);
    // Due omonimi restano distinguibili.
    expect(say('Il villaggio ha eliminato Ada B.', ['Ada B.'])).toEqual(['Il villaggio ha eliminato…', 'Ada B']);
    expect(say('fefe, indica un sospettato.', ['fefe'])).toEqual(['fefe', 'indica un sospettato.']);
    expect(say('Il villaggio ha eliminato 🐺✨.', ['🐺✨'])).toEqual(['Il villaggio ha eliminato…', SOMEONE]);
    expect(clipsFor('Frase mai vista', [], () => false)).toBeNull();
  });
});

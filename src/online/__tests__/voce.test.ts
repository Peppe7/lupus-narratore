import { existsSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLASSIC, ROLE_ORDER, UNIVERSE_IDS, universeOf, wakeCall } from '../../logic';
import RECORDED from '../client/voce.json';
import { FIXED_LINES, goodnight } from '../narration';
import { clipId, clipsFor, SOMEONE, split } from '../voice-text';

/** Tutto quello che il narratore può dire, con {x} al posto dei nomi. */
function everyLine(): string[] {
  const out = [
    ...FIXED_LINES,
    ...ROLE_ORDER.filter((r) => r !== 'cittadino').flatMap((r) => [wakeCall(r), goodnight(r)]),
    'Il villaggio ha fiutato qualcosa.',
    'Il villaggio è diviso.',
    'Le monete sono sparite.',
    'Il gufo ha indicato {x}: oggi andrà comunque al ballottaggio.',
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
const texts = [...new Set([SOMEONE, ...everyLine().flatMap((l) => split(l).flatMap((c) => (c === 'nome' ? [] : [c.text])))])];

// `VOCE=file.json npx vitest run voce` scrive i testi da registrare per scripts/generate-voce.py.
if (process.env.VOCE) writeFileSync(process.env.VOCE, JSON.stringify(texts, null, 1));

describe('voce del narratore', () => {
  const ids = new Set(RECORDED as string[]);
  const has = (t: string) => ids.has(clipId(t));

  it.skipIf(!!process.env.VOCE)('ogni frase possibile è registrata', () => {
    expect(texts.filter((t) => !has(t))).toEqual([]);
    for (const id of ids) expect(existsSync(`online/voce/${id}.m4a`), id).toBe(true);
  });

  it('i nomi registrati si compongono, gli altri si leggono come sono scritti', () => {
    const known = new Set(['nome:ada', 'nome:maria', 'nome:rossi']);
    const has = (t: string) => (t.startsWith('nome:') ? known.has(t) : !/ada|peppins|rossi|fefe|🐺/.test(t));
    const say = (l: string, names: string[]) => clipsFor(l, names, has)?.map((c) => c.say ?? c.text);
    expect(say('Brutte notizie: stanotte ci ha lasciato Ada (bot).', ['Ada (bot)'])).toEqual(['brutte notizie:', 'stanotte ci ha lasciato…', 'nome:ada']);
    expect(say('Il villaggio ha eliminato Peppins.', ['Peppins'])).toEqual(['il villaggio ha eliminato…', 'Peppins']);
    expect(say('Il villaggio ha eliminato maria rossi.', ['maria rossi'])).toEqual(['il villaggio ha eliminato…', 'nome:maria', 'nome:rossi']);
    // Due omonimi restano distinguibili.
    expect(say('Il villaggio ha eliminato Ada B.', ['Ada B.'])).toEqual(['il villaggio ha eliminato…', 'Ada B']);
    expect(say('fefe, indica un sospettato.', ['fefe'])).toEqual(['fefe', 'indica un sospettato.']);
    expect(say('Il villaggio ha eliminato 🐺✨.', ['🐺✨'])).toEqual(['il villaggio ha eliminato…', SOMEONE]);
    expect(clipsFor('Frase mai vista', [], () => false)).toBeNull();
  });
});

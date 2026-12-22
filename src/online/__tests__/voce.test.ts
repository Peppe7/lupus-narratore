import { existsSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLASSIC, UNIVERSE_IDS, universeOf, wakeCall } from '../../logic';
import type { Role } from '../../logic';
import RECORDED from '../client/voce.json';
import { FIXED_LINES } from '../room';
import { clipId, clipsFor, nameKeys, SOMEONE, split } from '../voice-text';

/** Tutto quello che il narratore può dire, con {x} al posto dei nomi. */
function everyLine(): string[] {
  const out = [
    ...FIXED_LINES,
    ...(['lupo', 'tenente', 'lupetto', 'veggente', 'gufo', 'criceto'] as Role[]).map((r) => wakeCall(r)),
    'Il villaggio ha fiutato qualcosa.',
    'Il villaggio è diviso.',
    'Le monete sono sparite.',
    'Il gufo ha indicato {x}: oggi andrà comunque al ballottaggio.',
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

  it('i nomi si riconoscono, gli altri diventano «qualcuno»', () => {
    const all = () => true;
    const say = (l: string, names: string[], f = all as (t: string) => boolean) => clipsFor(l, names, f)?.map((c) => c.text);
    expect(nameKeys('Ada (bot)')).toEqual(['nome:ada']);
    const only = (t: string) => !t.includes('ada') && !t.includes('zorblax') || t === 'nome:ada';
    expect(say('Brutte notizie: stanotte ci ha lasciato Ada (bot).', ['Ada (bot)'], only)).toEqual([
      'brutte notizie:',
      'stanotte ci ha lasciato…',
      'nome:ada',
    ]);
    expect(say('Il villaggio ha eliminato Zorblax.', ['Zorblax'], only)).toEqual(['il villaggio ha eliminato…', SOMEONE]);
    expect(say('Frase mai vista', [], () => false)).toBeUndefined();
  });
});

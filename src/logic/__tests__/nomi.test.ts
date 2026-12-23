import { describe, expect, it } from 'vitest';
import { cleanName, NAME_MAX } from '../names';

describe('Nomi', () => {
  it('sistema gli spazi e lascia intatti i nomi normali', () => {
    expect(cleanName('  Maria   Antonietta\n')).toBe('Maria Antonietta');
    expect(cleanName('Nicolò D’Angelo')).toBe('Nicolò D’Angelo');
    expect(cleanName('Ζωή 李雷')).toBe('Ζωή 李雷');
  });
  it('toglie i caratteri invisibili e quelli che invertono il testo', () => {
    expect(cleanName('An\u200Bna\u202E')).toBe('Anna');
    for (const x of ['\u200B\u200B', '\u3164', '\u2800 \u2800', '\u202E', '\u0301\u0301', '   ', undefined, 7, null]) expect(cleanName(x)).toBe('');
  });
  it('taglia a 24 caratteri senza spezzare le emoji', () => {
    expect(cleanName('W'.repeat(40))).toHaveLength(NAME_MAX);
    const family = '👨‍👩‍👧';
    expect(cleanName(`Gio ${family}`)).toBe(`Gio ${family}`);
    const cut = cleanName(`${'a'.repeat(23)}😀`);
    expect(cut).toBe('a'.repeat(23));
  });
  it('limita gli accenti impilati', () => {
    expect(cleanName(`a${'\u0321'.repeat(50)}`).length).toBeLessThanOrEqual(4);
  });
});

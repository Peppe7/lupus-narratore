/** Lunghezza massima di un nome. */
export const NAME_MAX = 24;

const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
// Caratteri che non si vedono o che cambiano il verso della scrittura.
const HIDDEN = /[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Default_Ignorable_Code_Point}\u2800]/gu;

const graphemes = (text: string): string[] =>
  typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter('it', { granularity: 'grapheme' }).segment(text), (s) => s.segment)
    : Array.from(text);

/** Nome come va mostrato: senza caratteri invisibili, con spazi singoli e senza spezzare lettere o emoji. */
export function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const visible = graphemes(raw.slice(0, 400).normalize('NFC').replace(/\s+/gu, ' '))
    .map((c) => (EMOJI.test(c) ? c : c.replace(HIDDEN, '').replace(/(\p{M}{3})\p{M}+/gu, '$1')))
    .join('')
    .replace(/ +/g, ' ')
    .trim();
  if (!/[^\p{M}\s]/u.test(visible)) return '';
  let name = '';
  for (const c of graphemes(visible)) {
    if (name.length + c.length > NAME_MAX) break;
    name += c;
  }
  return name.trim();
}

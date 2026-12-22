import { hashString } from '../logic';

/**
 * Voce del narratore: le frasi sono registrate a pezzi (online/voce/*.m4a, generati da
 * scripts/generate-voce.py) e ricomposte al momento, perché i nomi cambiano a ogni partita.
 */

/** Un pezzo da pronunciare: `text` è la chiave della registrazione, `gap` la pausa che segue (secondi). */
export interface Clip {
  text: string;
  gap: number;
}

const SLOT = '{x}';
/** Al posto di un nome che non è stato registrato. */
export const SOMEONE = 'qualcuno.';

export const clipId = (text: string): string => hashString(text).toString(16).padStart(8, '0');

const clean = (s: string) =>
  s
    .replace(/[«»]/g, '')
    .replace(/^[\s,.:;!?…]+/, '')
    .trim()
    .toLocaleLowerCase('it');

/** Un nome come viene registrato: "Peppe R. (bot)" → "nome:peppe". */
export function nameKeys(name: string): string[] {
  const base = clean(name.replace(/\(.*?\)/g, '').replace(/[^\p{L}\p{N}' ’-]/gu, ' ')).replace(/\s+/g, ' ');
  const first = base.split(' ')[0];
  return [...new Set([base, first])].filter((k) => k && !/^\d+$/.test(k)).map((k) => `nome:${k}`);
}

/**
 * Divide una frase, con {x} al posto dei nomi, nei pezzi registrati. Si taglia solo dove chi parla
 * farebbe comunque una pausa: a fine frase, dopo i due punti e prima di un nome.
 */
export function split(template: string): (Clip | 'nome')[] {
  const out: (Clip | 'nome')[] = [];
  for (const sentence of template.match(/[^.!?:…]+[.!?:…]*/g) ?? []) {
    const parts = sentence.split(SLOT);
    parts.forEach((part, i) => {
      const before = i < parts.length - 1;
      const text = clean(part);
      if (/\p{L}/u.test(text)) {
        const end = text.at(-1)!;
        out.push(before ? { text: `${text}…`, gap: text === 'e' ? 0.08 : 0.22 } : { text, gap: end === ':' ? 0.35 : end === '…' ? 0.7 : 0.55 });
      }
      if (before) out.push('nome');
    });
  }
  return out;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** I pezzi per dire una frase, o null se manca una registrazione. */
export function clipsFor(line: string, names: string[], has: (text: string) => boolean): Clip[] | null {
  const plain = split(line);
  if (plain.every((c) => c !== 'nome' && has(c.text))) return plain as Clip[];
  const sorted = names.filter(Boolean).sort((a, b) => b.length - a.length);
  if (!sorted.length) return null;
  const found: string[] = [];
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${sorted.map(escape).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
  const template = line.replace(re, (m) => {
    found.push(m);
    return SLOT;
  });
  const out: Clip[] = [];
  for (const c of split(template)) {
    if (c !== 'nome') {
      if (!has(c.text)) return null;
      out.push(c);
      continue;
    }
    const key = nameKeys(found.shift() ?? '').find(has);
    out.push({ text: key ?? SOMEONE, gap: 0.4 });
  }
  return out;
}

import { hashString } from '../logic';

/**
 * Voce del narratore: le frasi sono registrate a pezzi (online/voce/*.m4a, generati da
 * scripts/generate-voce.py) e ricomposte al momento, perché i nomi cambiano a ogni partita.
 */

/**
 * Un pezzo da pronunciare: `text` è la chiave della registrazione, `gap` la pausa che segue (secondi).
 * Con `say` è un nome non registrato, scritto da chi gioca: lo legge la voce del telefono.
 */
export interface Clip {
  text: string;
  say?: string;
  gap: number;
}

export const DOOR_REPLY = 'Sono io. Apri.';
const SLOT = '{x}';
/** Al posto di un nome non registrato, dove il telefono non sa leggere. */
export const SOMEONE = 'Qualcuno.';

export const clipId = (text: string): string => hashString(text).toString(16).padStart(8, '0');

const clean = (s: string) =>
  s
    .replace(/[«»]/g, '')
    .replace(/^[\s,.:;!?…]+/, '')
    .trim();

/** Un nome come va letto: senza "(bot)", emoji e segni. */
export const spokenName = (name: string): string =>
  name
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^\p{L}\p{N}' ’-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** I pezzi per dire un nome: le registrazioni se ci sono tutte le parole, altrimenti si legge quello che è scritto. */
export function nameClips(name: string, has: (text: string) => boolean): Clip[] {
  const say = spokenName(name);
  const key = (s: string) => `nome:${s.toLocaleLowerCase('it')}`;
  if (!say) return [{ text: SOMEONE, gap: 0.12 }];
  if (has(key(say))) return [{ text: key(say), gap: 0.12 }];
  const words = say.split(' ').map(key);
  if (words.every(has)) return words.map((text, i) => ({ text, gap: i < words.length - 1 ? 0.02 : 0.12 }));
  return [{ text: SOMEONE, say, gap: 0.12 }];
}

/**
 * Divide una frase, con {x} al posto dei nomi, nei pezzi registrati. Si taglia solo attorno ai nomi:
 * tutto il resto è detto di fila, così l'intonazione corre da una frase all'altra.
 */
export function split(template: string): (Clip | 'nome')[] {
  const out: (Clip | 'nome')[] = [];
  const parts = template.split(SLOT);
  parts.forEach((part, i) => {
    const before = i < parts.length - 1;
    const text = clean(part);
    // Una «e» da sola non si riesce a dire bene.
    if (/\p{L}/u.test(text)) out.push(before ? { text: `${text === 'e' ? 'e poi' : text}…`, gap: 0.06 } : { text, gap: 0 });
    if (before) out.push('nome');
  });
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
    out.push(...nameClips(found.shift() ?? '', has));
  }
  return out;
}

/** Un solo montaggio per il lettore, i sottotitoli e il timer della stanza. */
export function speechPlan(lines: string[], names: string[], has: (text: string) => boolean) {
  const plan: (Clip & { line: number })[] = [];
  for (const [index, line] of lines.entries()) {
    const clips = clipsFor(line, names, has);
    if (!clips) return null;
    if (!clips.length) continue;
    if (plan.length) plan[plan.length - 1].gap = line === DOOR_REPLY ? 2.35 : 0.26;
    for (const clip of clips) plan.push({ ...clip, line: index });
  }
  if (plan.length) plan[plan.length - 1].gap = 0;
  return plan;
}

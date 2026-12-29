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

/** Il respiro che ogni segno chiede, in secondi: lo stesso di PAUSES in scripts/generate-voce.py. */
const PAUSES: Record<string, number> = { ',': 0.32, ';': 0.45, ':': 0.45, '.': 0.6, '!': 0.6, '?': 0.7, '…': 0.75 };
/** Senza punteggiatura il nome resta legato al resto della frase. */
const AFTER_NAME = 0.12;

/** Un nome da inserire, con la pausa del segno che lo segue. */
export interface Slot {
  slot: true;
  gap: number;
}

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
export function nameClips(name: string, has: (text: string) => boolean, gap = AFTER_NAME): Clip[] {
  const say = spokenName(name);
  const key = (s: string) => `nome:${s.toLocaleLowerCase('it')}`;
  if (!say) return [{ text: SOMEONE, gap }];
  if (has(key(say))) return [{ text: key(say), gap }];
  const words = say.split(' ').map(key);
  if (words.every(has)) return words.map((text, i) => ({ text, gap: i < words.length - 1 ? 0.02 : gap }));
  return [{ text: SOMEONE, say, gap }];
}

/**
 * Divide una frase, con {x} al posto dei nomi, nei pezzi registrati. Si taglia solo attorno ai nomi:
 * tutto il resto è detto di fila, così l'intonazione corre da una frase all'altra.
 */
export function split(template: string): (Clip | Slot)[] {
  const out: (Clip | Slot)[] = [];
  const parts = template.split(SLOT);
  parts.forEach((part, i) => {
    const before = i < parts.length - 1;
    const text = clean(part);
    // Una «e» da sola non si riesce a dire bene.
    if (/\p{L}/u.test(text)) out.push(before ? { text: `${text === 'e' ? 'e poi' : text}…`, gap: 0.06 } : { text, gap: 0 });
    if (before) out.push({ slot: true, gap: PAUSES[parts[i + 1].trimStart()[0]] ?? AFTER_NAME });
  });
  return out;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const UNRECORDED: readonly string[] = [
  'Vince lo scemo del villaggio.',
  'Era lo scemo del villaggio. Se resta fuori fino all’alba, vince da solo.',
  'Ha vinto anche il criceto mannaro.',
];

/** I pezzi per dire una frase, o null se manca una registrazione. */
export function clipsFor(line: string, names: string[], has: (text: string) => boolean): Clip[] | null {
  // Nuove battute senza registrazione: usa la stessa sintesi locale dei nomi.
  if (UNRECORDED.includes(line))
    return [{ text: SOMEONE, say: line, gap: 0.6 }];
  const plain = split(line);
  if (plain.every((c) => !('slot' in c) && has(c.text))) return plain as Clip[];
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
    if (!('slot' in c)) {
      if (!has(c.text)) return null;
      out.push(c);
      continue;
    }
    out.push(...nameClips(found.shift() ?? '', has, c.gap));
  }
  return out;
}

/** Un solo montaggio per il lettore, i sottotitoli e il timer della stanza. */
export function speechPlan(lines: string[], names: string[], has: (text: string) => boolean) {
  const plan: (Clip & { line: number })[] = [];
  let end = '.';
  for (const [index, line] of lines.entries()) {
    const clips = clipsFor(line, names, has);
    if (!clips) return null;
    if (!clips.length) continue;
    if (plan.length) plan[plan.length - 1].gap = line === DOOR_REPLY ? 2.35 : (PAUSES[end] ?? PAUSES['.']);
    for (const clip of clips) plan.push({ ...clip, line: index });
    end = line.trimEnd().at(-1)!;
  }
  if (plan.length) plan[plan.length - 1].gap = 0;
  return plan;
}

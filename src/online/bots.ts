import { CAST, inUniverse, type Pair, type Role, type RoleTally, type UniverseId } from '../logic';
import { ACCUSE, EXPLAIN, FACT, OPENERS, SAY, TALK, type Lines, type Tone, type Topic } from './bot-lines';
import type { CoinPower, Seen } from './protocol';

/**
 * Bot difficili: ragionano, parlano e mentono come al tavolo. Qui entra solo quello che saprebbe una persona seduta al
 * loro posto (`Mind`, costruita da room.ts): mai le carte degli altri.
 */

export type Rand = () => number;

/** Una frase detta davanti a tutti, da un bot o con i pulsanti (say.ts). Il testo è per le persone, il resto per i bot. */
export interface TalkLine {
  id: number;
  /** Giorno. */
  n: number;
  from: string;
  text: string;
  k:
    | 'rivela' | 'smentita' | 'difesa' | 'appoggio' | 'dubbio' | 'accusa' | 'battuta' | 'fiducia' | 'domanda' | 'evasiva'
    /* Come ci si tratta: non cambiano i sospetti, ma l'umore sì. */
    | 'rabbia' | 'calma' | 'scuse' | 'accordo' | 'contrario' | 'chiacchiera';
  /** La carta che dice di avere. Può non essere vero. */
  role?: Role;
  facts?: Seen[];
  /** Di chi parla: chi accusa, chi sta smentendo, a chi fa una domanda. */
  target?: string;
  /** Cosa chiede a `target`, o a tutti. */
  ask?: 'ruolo' | 'voto' | 'perche' | 'notte' | 'fiducia' | 'difesa' | 'aiuto';
  /** La frase a cui risponde. */
  answers?: number;
  /** Cosa si prova: qualcuno può raccoglierlo. */
  feel?: 'paura' | 'risata' | 'lutto' | 'fretta' | 'sfogo';
}

/** Quello che sanno tutti. */
export interface Table {
  game: string;
  universe?: UniverseId;
  night: number;
  seats: { id: string; name: string; alive: boolean; /** Uscito di notte: non era un lupo, salvo il legame di Cupido. */ night: boolean; /** Una persona vera. */ human?: boolean }[];
  talk: TalkLine[];
  /** I confronti annunciati dalla pettegola. */
  rumors: { pair: Pair; same: boolean }[];
  /** Stanotte non è morto nessuno. */
  quiet: boolean;
  /** Chi è morto stanotte, e chi è uscito ieri al voto. */
  lost?: string[];
  out?: string | null;
  /** La discussione sta per finire. */
  late?: boolean;
  /** Quanti lupi possono esserci stati finora, contando chi può esserlo diventato. */
  wolves: number;
  /** L'elenco dei ruoli in partita, quello che vedono tutti. */
  cards: RoleTally[];
}

/** Quello che sa un bot. */
export interface Mind {
  me: string;
  role: Role;
  /** Vince con i lupi: mente. */
  evil: boolean;
  /** Il branco, solo per chi ne fa parte. */
  pack: string[];
  /** Le risposte avute di notte. */
  seen: Seen[];
  /** Chi ha protetto stanotte, solo per il tenente. */
  guarded: string | null;
  table: Table;
}

type Why = { k: 'visione' | 'scagionato'; by: string } | { k: 'mia' | 'bugia' | 'versione' | 'confessa' | 'voci' | 'accuse' | 'tanti' | 'rabbia' | 'istinto' };
interface Opinion {
  score: Map<string, number>;
  why: Map<string, Why>;
  /** Quanto è credibile chi ha dichiarato una carta, da 0 a 1. */
  trust: Map<string, number>;
}

/** Un numero fra 0 e 1, sempre lo stesso per la stessa domanda: è il carattere del bot, non un tiro di dado. */
function trait(...parts: (string | number)[]): number {
  let h = 2166136261;
  for (const c of parts.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

const SURE = 9;
const today = (t: Table) => t.talk.filter((l) => l.n === t.night);
const claimants = (t: Table, role: Role) => [...new Set(t.talk.filter((l) => l.role === role).map((l) => l.from))];
const seat = (t: Table, id: string) => t.seats.find((s) => s.id === id);
/** Di questa carta ce n'è una sola. */
const unique = (t: Table, role: Role) => t.cards.some((c) => c.role === role && c.n === 1);
/** Carte che nessuno direbbe di avere, se non per scherzo o per confondere. */
const CONFESSED: Partial<Record<Role, number>> = { lupo: 3, indemoniato: 2.5, truccavoti: 2.5, criceto: 1.5 };
/** Quanto rassicura una carta dichiarata e non contestata: le altre valgono -1.5. */
const CALM: Partial<Record<Role, number>> = { cittadino: -0.2, lupetto: -0.2, mitomane: -0.6, scemo: -1 };
const top = (ids: string[], value: (id: string) => number): string | null =>
  ids.reduce<string | null>((best, id) => (best === null || value(id) > value(best) ? id : best), null);

/** Cosa pensa di ognuno: più il numero è alto, più sembra un lupo. Chi sta con i lupi ragiona come se non sapesse niente, per non tradirsi. */
function opinion(m: Mind): Opinion {
  const t = m.table;
  const seen = m.evil ? [] : m.seen;
  const known = new Map<string, boolean>(seen.map((f) => [f.id, f.wolf]));
  known.set(m.me, false);
  const score = new Map(t.seats.map((s) => [s.id, trait(t.game, m.me, s.id) * 0.8]));
  const why = new Map<string, Why>(t.seats.map((s) => [s.id, { k: 'istinto' }]));
  const best = new Map<string, number>();
  const add = (id: string, n: number, reason: Why) => {
    score.set(id, (score.get(id) ?? 0) + n);
    if (n > (best.get(id) ?? 0.3)) {
      best.set(id, n);
      why.set(id, reason);
    }
  };

  const claims = t.talk.filter((l) => l.role && l.from !== m.me);
  const trust = new Map<string, number>();
  const exposed = new Set<string>();
  for (const { from, role } of claims) {
    if (trust.has(from)) continue;
    // Chi cambia versione si è tradito.
    if (claims.some((l) => l.from === from && l.role !== role)) {
      trust.set(from, 0.05);
      exposed.add(from);
      continue;
    }
    if (CONFESSED[role!]) {
      trust.set(from, 0.3);
      continue;
    }
    const rivals = claimants(t, role!).filter((id) => id !== from);
    const facts = claims.filter((l) => l.from === from).flatMap((l) => l.facts ?? []);
    const only = unique(t, role!);
    const named = [...new Set(facts.filter((f) => f.wolf).map((f) => f.id))];
    let c = 1;
    if (known.get(from) || (only && m.role === role && !m.evil)) c = 0;
    else if (facts.some((f) => known.has(f.id) && known.get(f.id) !== f.wolf)) c = 0.15;
    // Ha nominato troppi lupi, o dovrebbero essere già fuori tutti e invece si gioca ancora.
    else if (named.length > t.wolves || named.filter((id) => !seat(t, id)?.alive).length >= t.wolves) c = 0.05;
    else if (only && rivals.length && !seat(t, from)?.night) c = rivals.some((id) => seat(t, id)?.night) ? 0.05 : 1 / (1 + rivals.length);
    trust.set(from, c);
  }
  // Una voce più credibile, per esempio il medium, smentisce chi ha mentito e dà ragione a chi era stato contestato.
  const word = new Map(claims.flatMap((l) => (l.facts ?? []).map((f) => [`${l.from}|${f.id}`, { from: l.from, ...f }] as const)));
  for (const a of [...trust.keys()]) {
    const c = trust.get(a)!;
    // A parità vale il medium: la falsa traccia non lo inganna.
    const heard = [...word.values()].filter((f) => f.from !== a && trust.get(f.from)! >= 0.7 && trust.get(f.from)! + (f.how === 'spiriti' ? 0.01 : 0) > c);
    if (heard.some((f) => f.id === a && f.wolf)) trust.set(a, 0.05);
    else if (heard.some((f) => { const said = word.get(`${a}|${f.id}`); return said && said.wolf !== f.wolf; })) trust.set(a, c * 0.3);
    else if (c > 0.3 && heard.some((f) => f.id === a)) {
      trust.set(a, 0.9);
      for (const l of claims) if (l.from === a) for (const id of claimants(t, l.role!)) if (id !== a && trust.has(id)) trust.set(id, 0.1);
    }
  }

  for (const [from, c] of trust) {
    const { role, target } = claims.find((l) => l.from === from)!;
    if (CONFESSED[role!] && !exposed.has(from)) {
      add(from, CONFESSED[role!]!, { k: 'confessa' });
      if (target) add(target, 0.5, { k: 'accuse' });
      continue;
    }
    // Una carta dichiarata e non contestata fa buona impressione, una bugia scoperta no.
    if (c >= 0.9) add(from, CALM[role!] ?? -1.5, { k: 'istinto' });
    else add(from, (1 - c) * 3, { k: exposed.has(from) ? 'versione' : 'bugia' });
    const told = new Map(claims.filter((l) => l.from === from).flatMap((l) => (l.facts ?? []).map((f) => [f.id, { ...f, role: l.role }] as const)));
    for (const f of told.values()) add(f.id, (f.wolf ? 5 : f.role === 'tenente' ? -1.5 : -4) * c, { k: 'visione', by: from });
    // Chi è stato scagionato da un bugiardo scoperto fa pensare a un compagno.
    if (c < 0.3) for (const f of told.values()) if (!f.wolf) add(f.id, 1.5, { k: 'scagionato', by: from });
  }
  // Di ognuno conta l'ultima cosa detta su ciascuno. Un bot ha un sospetto alla volta, una persona quanti ne vuole.
  const stance = new Map<string, TalkLine>();
  const latest = new Map<string, string>();
  for (const l of today(t)) {
    if (!l.target || l.from === m.me || !['accusa', 'dubbio', 'fiducia', 'scuse'].includes(l.k)) continue;
    stance.set(`${l.from}|${l.target}`, l);
    if (l.k === 'accusa' || l.k === 'dubbio') latest.set(l.from, l.target);
  }
  for (const s of t.seats) {
    const about = [...stance.values()].filter((l) => l.target === s.id);
    const against = about.filter((l) => (l.k === 'accusa' || l.k === 'dubbio') && (latest.get(l.from) === s.id || seat(t, l.from)?.human)).length;
    if (against) add(s.id, Math.min(4, against) * 0.35, { k: against > 1 ? 'tanti' : 'accuse' });
    const backed = about.filter((l) => l.k === 'fiducia').length;
    if (backed) add(s.id, Math.min(3, backed) * -0.35, { k: 'istinto' });
    // Chi perde la testa a qualcuno sembra sincero, ad altri no.
    if (today(t).some((l) => l.k === 'rabbia' && l.from === s.id)) add(s.id, trait(t.game, m.me, s.id, 'urla') < 0.4 ? 0.35 : -0.1, { k: 'rabbia' });
    if (today(t).some((l) => l.k === 'battuta' && l.from === s.id)) add(s.id, 0.4, { k: 'istinto' });
    // A chi si difende c'è chi crede e chi no.
    if (today(t).some((l) => l.k === 'difesa' && l.from === s.id)) add(s.id, trait(t.game, m.me, s.id, 'crede') < 0.6 ? -0.5 : 0.2, { k: 'istinto' });
  }
  for (const [id, wolf] of known) score.set(id, wolf ? SURE : -SURE);
  for (const { pair, same } of t.rumors)
    for (const [a, b] of [pair, [pair[1], pair[0]]]) {
      if (known.has(b)) continue;
      if (score.get(a)! <= -3) add(b, same ? -2 : 2, { k: 'voci' });
      else if (score.get(a)! >= 4) add(b, same ? 3 : -1.5, { k: 'voci' });
    }
  for (const [id, wolf] of known) if (wolf) why.set(id, { k: 'mia' });
  return { score, why, trust };
}

/** Chi vorrebbe fuori. Il branco non si tocca, a meno che un compagno sia ormai spacciato: allora qualcuno lo scarica. */
function enemy(m: Mind, ids: string[], o = opinion(m)): string | null {
  const t = m.table;
  const open = ids.filter((id) => id !== m.me && (!m.pack.includes(id) || (o.score.get(id)! > 4 && trait(t.game, m.me, id, 'scarica') < 0.35)));
  return top(open, (id) => {
    let v = o.score.get(id)!;
    if (m.evil && !m.pack.includes(id)) {
      // A chi sta con i lupi fa comodo togliere di mezzo chi vede, e salvare chi viene accusato da una voce credibile.
      if ((o.trust.get(id) ?? 0) >= 0.5) v += 2.5;
      if (!m.pack.length && o.why.get(id)?.k === 'visione') v -= 4;
    }
    return v;
  });
}

const believed = (m: Mind, ids: string[], o = opinion(m)) =>
  top(ids.filter((id) => (o.trust.get(id) ?? 0) >= 0.5 && id !== m.me), (id) => o.trust.get(id)! + (claimants(m.table, 'veggente').includes(id) ? 1 : 0));

export type Wish = 'sospetto' | 'vittima' | 'guardia' | 'visione' | 'gufo' | 'ritorno' | 'voto' | 'scudo' | 'doppioVoto';

/** Chi sceglie fra `ids` (null = nessuno, o nessuna preferenza). */
export function wish(m: Mind, what: Wish, ids: string[]): string | null {
  const t = m.table;
  const o = opinion(m);
  const value = (id: string) => o.score.get(id)!;
  switch (what) {
    case 'sospetto':
      return enemy(m, ids, o);
    case 'voto': {
      const id = enemy(m, ids, o);
      // Contro uno solo si vota se il sospetto c'è: astenersi lo salva.
      return id && value(id) > (ids.length === 1 ? 0.5 : -2) ? id : null;
    }
    case 'gufo': {
      const id = enemy(m, ids, o);
      return id && value(id) > 1 ? id : null;
    }
    case 'vittima':
      // Prima chi vede o protegge. Chi è già sospettato si lascia al voto del villaggio.
      return top(ids, (id) => (o.trust.get(id) ?? 0) * (claimants(t, 'veggente').includes(id) ? 6 : 3) - value(id) * 0.4);
    case 'guardia':
      return believed(m, ids, o) ?? (ids.includes(m.me) ? m.me : top(ids, (id) => -value(id)));
    case 'visione':
      return top(ids.filter((id) => !m.seen.some((f) => f.id === id)), value);
    case 'ritorno': {
      const safe = ids.filter((id) => seat(t, id)?.night && value(id) < 4);
      return believed(m, safe, o) ?? top(safe, (id) => -value(id));
    }
    case 'scudo':
    case 'doppioVoto':
      if (m.evil) return ids.includes(m.me) ? m.me : ids[0] ?? null;
      return believed(m, ids, o) ?? top(ids, (id) => -value(id));
  }
}

/** Come spendere le monete: lo scudo a chi vede, altrimenti si aspetta. */
export function coinWish(m: Mind, options: readonly CoinPower[]): CoinPower {
  const alive = m.table.seats.filter((s) => s.alive).map((s) => s.id);
  const want: CoinPower = !m.evil && (believed(m, alive) || claimants(m.table, 'veggente').includes(m.me)) ? 'scudo' : 'rimanda';
  return options.includes(want) ? want : options[0];
}

/* ---------------- Come si sentono ---------------- */

/** Il carattere, uguale per tutta la partita. */
type Temper = Exclude<Tone, 'furioso'>;
/** Quanto in fretta si arrabbia. */
const FUSE: Record<Temper, number> = { irritato: 1.6, ansioso: 1, ironico: 0.85, calmo: 0.65 };
function temper(t: Table, id: string): Temper {
  const x = trait(t.game, id, 'carattere');
  return x < 0.28 ? 'irritato' : x < 0.52 ? 'ansioso' : x < 0.78 ? 'ironico' : 'calmo';
}

/** Quanto scalda, o calma, una frase rivolta a qualcuno. */
const HEAT: Partial<Record<TalkLine['k'], number>> = {
  accusa: 0.9, dubbio: 0.6, rabbia: 1.1, smentita: 1.2, rivela: 1.4, contrario: 0.4, domanda: 0.1, fiducia: -0.9, accordo: -0.5, scuse: -1.5, calma: -0.5,
};
const ANGRY = 1.1;
const FURIOUS = 2.3;

const clears = (l: TalkLine, id: string) => !!l.facts?.some((f) => f.id === id && !f.wolf);
/** Questa frase riguarda `id`: gli parla, o racconta cosa ha scoperto di lui. */
const aims = (l: TalkLine, id: string) => l.target === id || !!l.facts?.some((f) => f.id === id);
const HOSTILE: TalkLine['k'][] = ['accusa', 'dubbio', 'smentita', 'rivela'];
const hostile = (l: TalkLine, id: string) => HOSTILE.includes(l.k) && aims(l, id) && !clears(l, id);

/** Come si sente e con chi ce l'ha. Viene solo da quello che hanno sentito tutti: se dipendesse dalla carta, la tradirebbe. */
function mood(m: Mind): { tone: Tone; level: number; at: string | null } {
  const t = m.table;
  const base = temper(t, m.me);
  const by = new Map<string, number>();
  let level = 0;
  // Il rancore di ieri pesa ancora un po'.
  for (const l of t.talk.filter((x) => x.n >= t.night - 1)) {
    level *= 0.96;
    if (l.from === m.me) {
      // Sfogarsi aiuta.
      if (l.k === 'rabbia') level *= 0.8;
    } else if (aims(l, m.me)) {
      const heat = (clears(l, m.me) ? -1 : HEAT[l.k] ?? 0) * (l.n === t.night ? 1 : 0.25) * FUSE[base];
      level = Math.max(0, level + heat);
      by.set(l.from, (by.get(l.from) ?? 0) + heat);
    }
  }
  // Più si discute, più sale la tensione.
  level += Math.min(0.6, today(t).length * 0.012);
  const at = top([...by.keys()].filter((id) => by.get(id)! > 0.5 && seat(t, id)?.alive), (id) => by.get(id)!);
  return { tone: level > FURIOUS ? 'furioso' : level > ANGRY ? 'irritato' : base, level, at };
}

/* ---------------- Cosa dicono ---------------- */

type Draft = Omit<TalkLine, 'id' | 'n' | 'from' | 'text'> & {
  by?: string;
  why?: Why['k'];
  /** Da quali frasi si sceglie, se non bastano le altre voci. */
  topic?: Topic;
  /** Spiega un sospetto. */
  explain?: true;
  /** Gliel'hanno già chiesto. */
  again?: boolean;
};
type Urge = { weight: number; draft: Draft };

const OPINIONS: TalkLine['k'][] = ['appoggio', 'dubbio', 'accusa', 'battuta'];
const reason = (why: Why): Pick<Draft, 'why' | 'by'> => ({ why: why.k, ...('by' in why && { by: why.by }) });

/**
 * Cosa gli preme dire adesso, e quanto. `rushed`: le persone sono pronte a votare, resta solo chi sa qualcosa o deve una
 * risposta. `voices`: chi sono i bot che possono parlare oggi.
 */
function urge(m: Mind, rushed: boolean, voices: string[]): Urge | null {
  const t = m.table;
  const mine = t.talk.filter((l) => l.from === m.me);
  const now = mine.filter((l) => l.n === t.night);
  const said = (...k: TalkLine['k'][]) => now.some((l) => k.includes(l.k));
  const alive = t.seats.filter((s) => s.alive && s.id !== m.me).map((s) => s.id);

  if (!m.evil) {
    const told = mine.flatMap((l) => l.facts ?? []);
    const news = m.seen.filter((f) => !told.some((x) => x.id === f.id && x.wolf === f.wolf));
    if (news.length) return { weight: news.some((f) => f.wolf) ? 7 : 6, draft: { k: 'rivela', role: m.role, facts: news } };
    if (t.quiet && m.guarded && m.guarded !== m.me && !said('rivela') && seat(t, m.guarded)?.alive)
      return { weight: 5, draft: { k: 'rivela', role: 'tenente', facts: [{ id: m.guarded, wolf: false, how: 'guardia' }] } };
    // Chi ha già detto la sua carta la difende; gli altri escono allo scoperto quasi sempre.
    const rival = unique(t, m.role) && (mine.some((l) => l.role) || trait(t.game, m.me, 'scoperto') < 0.75)
      && claimants(t, m.role).find((id) => id !== m.me && seat(t, id)?.alive && !mine.some((l) => l.k === 'smentita' && l.target === id));
    if (rival) return { weight: 6, draft: { k: 'smentita', role: m.role, target: rival } };
  }

  const seers = claimants(t, 'veggente');
  const fake = mine.some((l) => l.role === 'veggente');
  const free = !mine.some((l) => l.role && l.role !== 'veggente') && !seers.some((id) => id === m.me || m.pack.includes(id));
  const charge = today(t).find((l) => l.from !== m.me && l.facts?.some((f) => f.id === m.me && f.wolf));
  if (charge && !said('difesa', 'smentita', 'rabbia')) {
    const { from: target, id: answers } = charge;
    if (m.evil && free && trait(t.game, m.me, 'bluff') < 0.7)
      return { weight: 6, draft: { k: 'smentita', role: 'veggente', target, answers, facts: [{ id: target, wolf: true, how: 'visione' }] } };
    if (m.role !== 'scemo') return { weight: 6, draft: { k: 'difesa', target, answers } };
  }

  const o = opinion(m);
  const ready: (Urge | null)[] = [answer(m, mine, alive, o), react(m, now, o, rushed)];
  if (m.evil && !now.some((l) => l.role) && (fake || (free && trait(t.game, m.me, 'inganno') < 0.45 / Math.max(1, m.pack.length)))) {
    // Il falso veggente inventa una visione al giorno: accusa un innocente o scagiona un compagno.
    const told = mine.flatMap((l) => l.facts ?? []).map((f) => f.id);
    const mates = m.pack.filter((id) => alive.includes(id) && !told.includes(id));
    const clear = mates.length > 0 && trait(t.game, m.me, t.night, 'scagiona') < 0.4;
    const id = clear ? mates[0] : enemy(m, alive.filter((x) => !told.includes(x) && !m.pack.includes(x)), o);
    if (id) ready.push({ weight: 3.3, draft: { k: 'rivela', role: 'veggente', facts: [{ id, wolf: !clear, how: 'visione' }] } });
  }
  if (!rushed) {
    ready.push(comment(m, o, voices, alive), peace(m));
    if (!said(...OPINIONS)) ready.push(view(m, alive, o));
  }
  return ready.reduce<Urge | null>((best, u) => (u && (!best || u.weight > best.weight) ? u : best), null);
}

/** Cosa pensa oggi: la prima volta che lo dice. */
function view(m: Mind, alive: string[], o: Opinion): Urge | null {
  const t = m.table;
  if (m.role === 'scemo') return { weight: 1, draft: { k: 'battuta' } };
  const mate = m.evil && today(t).find((l) => l.role && l.facts?.some((f) => f.wolf && m.pack.includes(f.id) && f.id !== m.me) && !m.pack.includes(l.from));
  if (mate) return { weight: 3, draft: { k: 'dubbio', target: mate.from } };
  const foe = enemy(m, alive, o);
  if (!foe) return null;
  const why = o.why.get(foe)!;
  if (why.k === 'visione' && o.score.get(foe)! > 1.5) return { weight: 3, draft: { k: 'appoggio', target: foe, by: why.by } };
  if (why.k === 'scagionato') return { weight: 2, draft: { k: 'accusa', target: foe, ...reason(why) } };
  const rivals = claimants(t, 'veggente').filter((id) => id !== m.me && seat(t, id)?.alive);
  if (rivals.length > 1 && rivals.includes(foe)) {
    const by = top(rivals.filter((id) => id !== foe), (id) => -o.score.get(id)!)!;
    return { weight: 2, draft: { k: 'dubbio', target: foe, by } };
  }
  return o.score.get(foe)! > 0.4 ? { weight: 1, draft: { k: 'accusa', target: foe, ...reason(why) } } : null;
}

/** Risponde a chi gli ha fatto una domanda. Chi sta con i lupi, se dice una carta, dice la più comune. */
function answer(m: Mind, mine: TalkLine[], alive: string[], o: Opinion): Urge | null {
  const t = m.table;
  const lines = today(t);
  // Quello che chiede un bot si può lasciar cadere, quello che chiede una persona no.
  const asked = lines.find((l, i) => l.k === 'domanda' && l.target === m.me && (seat(t, l.from)?.human || i >= lines.length - 10) && !mine.some((x) => x.answers === l.id));
  if (!asked) return null;
  const again = lines.some((l) => l.id < asked.id && l.k === 'domanda' && l.from === asked.from && l.target === m.me && l.ask === asked.ask);
  const say = (draft: Draft): Urge => ({ weight: seat(t, asked.from)?.human ? 5.5 : 3.4, draft: { ...draft, again, answers: asked.id } });
  const target = asked.from;
  if (asked.ask === 'notte') return say({ k: 'evasiva', ask: 'notte', topic: 'notte', target });
  if (asked.ask === 'fiducia') {
    const doubt = m.pack.includes(target) ? 0 : o.score.get(target)!;
    return say(doubt < 0.3 ? { k: 'fiducia', topic: 'fidoSi', target } : doubt < 1 ? { k: 'evasiva', ask: 'fiducia', topic: 'fidoBoh', target } : { k: 'dubbio', topic: 'fidoNo', target });
  }
  if (asked.ask === 'perche') {
    const foe = lines.findLast((l) => l.from === m.me && l.target && ['accusa', 'dubbio', 'appoggio'].includes(l.k) && alive.includes(l.target))?.target;
    return say(foe ? { k: 'accusa', target: foe, explain: true, ...reason(o.why.get(foe)!) } : { k: 'evasiva', ask: 'perche', topic: 'percheNiente', target });
  }
  if (m.role === 'scemo') return say({ k: 'battuta' });
  if (asked.ask === 'difesa') return say({ k: 'difesa', topic: 'discolpa', target });
  if (asked.ask === 'voto') {
    const foe = enemy(m, alive, o);
    return say(foe ? { k: 'accusa', target: foe, ...reason(o.why.get(foe)!) } : { k: 'evasiva', ask: 'voto' });
  }
  const role = mine.find((l) => l.role)?.role ?? (m.evil ? 'cittadino' : m.role);
  const open = mine.some((l) => l.role) || (role === 'cittadino' ? t.cards.some((c) => c.role === role) : trait(t.game, m.me, 'risponde') < 0.5);
  return say(open ? { k: 'rivela', role } : { k: 'evasiva', ask: 'ruolo' });
}

/** Quanto è facile che un bot risponda a un altro che parla di lui. A una persona si risponde sempre. */
const EAGER: Partial<Record<TalkLine['k'], number>> = {
  accusa: 0.8, dubbio: 0.7, smentita: 0.9, rivela: 0.9, rabbia: 0.9, calma: 0.5, scuse: 0.9, fiducia: 0.5, accordo: 0.15, contrario: 0.5, difesa: 0.4, battuta: 0.2,
};
/** Quante frasi si sono scambiati di recente questi due. */
const clash = (t: Table, a: string, b: string) =>
  today(t).slice(-8).filter((l) => (l.from === a && l.target === b) || (l.from === b && l.target === a)).length;

/** Risponde a chi ha parlato di lui: si difende, si arrabbia, ringrazia. */
function react(m: Mind, now: TalkLine[], o: Opinion, rushed: boolean): Urge | null {
  const t = m.table;
  const lines = today(t);
  const answered = (l: TalkLine) => now.some((x) => x.answers === l.id);
  const toMe = lines.filter((l) => l.from !== m.me && l.k !== 'domanda' && aims(l, m.me));
  // Di ogni persona conta l'ultima cosa detta: a quelle di prima ormai si è risposto.
  const people = toMe.filter((l) => seat(t, l.from)?.human);
  const person = people.findLast((l) => !answered(l) && !people.some((x) => x.from === l.from && x.id > l.id));
  if (person) return { weight: 5, draft: reply(m, person, o) };
  if (rushed) return null;
  const last = Math.max(0, ...now.map((l) => l.answers ?? 0));
  const bot = toMe.findLast((l) => l.id > last && lines.indexOf(l) >= lines.length - 6 && !seat(t, l.from)?.human
    && trait(t.game, m.me, l.id, 'replica') < (EAGER[l.k] ?? 0) && clash(t, m.me, l.from) < 5);
  return bot ? { weight: 3, draft: reply(m, bot, o) } : null;
}

function reply(m: Mind, l: TalkLine, o: Opinion): Draft {
  const { tone } = mood(m);
  const t = m.table;
  const to = { target: l.from, answers: l.id };
  if (clears(l, m.me)) return { k: 'accordo', topic: 'ringrazio', ...to };
  switch (l.k) {
    case 'accusa':
    case 'dubbio':
    case 'smentita':
    case 'rivela': {
      if (m.role === 'scemo') return { k: 'battuta', answers: l.id };
      const k = tone === 'furioso' ? 'rabbia' : 'difesa';
      const times = today(t).filter((x) => x.from === l.from && x.id <= l.id && hostile(x, m.me)).length;
      return { k, topic: times > 1 && trait(t.game, m.me, l.id, 'ancora') < 0.6 ? 'ancoraTu' : 'accusato', ...to };
    }
    case 'rabbia':
      return { k: ({ calmo: 'calma', ansioso: 'scuse', ironico: 'chiacchiera', irritato: 'rabbia', furioso: 'rabbia' } as const)[tone], topic: 'insultato', ...to };
    case 'calma':
      return { k: tone === 'furioso' ? 'rabbia' : 'chiacchiera', topic: 'calmato', ...to };
    case 'scuse':
      return tone === 'furioso' || o.score.get(l.from)! > 2 ? { k: 'contrario', topic: 'scuseRifiutate', ...to } : { k: 'accordo', topic: 'scuseAccettate', ...to };
    case 'fiducia':
      return { k: 'accordo', topic: 'ringrazio', ...to };
    case 'accordo':
      return { k: 'chiacchiera', topic: 'spalleggiato', ...to };
    case 'contrario':
      return { k: tone === 'furioso' ? 'rabbia' : 'contrario', topic: 'contraddetto', ...to };
    case 'difesa':
      // A chi ha appena accusato con una visione non può credere, neanche se la visione è inventata.
      return (o.score.get(l.from)! > 1 && !m.pack.includes(l.from)) || t.talk.some((x) => x.from === m.me && x.facts?.some((f) => f.id === l.from && f.wolf)) ? { k: 'dubbio', topic: 'nonCredoDifesa', ...to } : { k: 'chiacchiera', topic: 'credoDifesa', ...to };
    default:
      return { k: 'chiacchiera', topic: l.feel === 'risata' || l.k === 'battuta' ? 'deriso' : 'annuisco', ...to };
  }
}

const ECHO: Record<NonNullable<TalkLine['feel']>, Topic> = { paura: 'ecoPaura', risata: 'ecoRisata', lutto: 'ecoLutto', fretta: 'ecoFretta', sfogo: 'ecoSfogo' };

/** Si intromette. Una persona non parla mai a vuoto: se non risponde chi è stato chiamato in causa, risponde qualcun altro. */
function comment(m: Mind, o: Opinion, voices: string[], alive: string[]): Urge | null {
  const t = m.table;
  const lines = today(t);
  for (const l of lines.slice(-12).reverse()) {
    if (!seat(t, l.from)?.human || lines.some((x) => x.from === l.from && x.id > l.id)) continue;
    const replies = lines.filter((x) => x.answers === l.id);
    const waiting = !replies.length && !(l.target && voices.includes(l.target)) && !l.facts?.some((f) => voices.includes(f.id));
    const chorus = replies.length === 1 && replies[0].from !== m.me && l.k !== 'domanda' && trait(t.game, l.id, 'coro') < 0.6;
    const draft = (waiting || chorus) && l.target !== m.me && remark(m, l, o, alive);
    if (draft) return { weight: waiting ? 3.6 : 2.5, draft: { ...draft, answers: l.id } };
  }
  const last = lines.at(-1);
  if (last?.feel && !last.answers && last.from !== m.me && trait(t.game, m.me, last.id, 'eco') < 0.08)
    return { weight: 1.5, draft: { k: 'chiacchiera', topic: ECHO[last.feel], target: last.from, answers: last.id } };
  return null;
}

/** Cosa dice di una frase che non era per lui. */
function remark(m: Mind, l: TalkLine, o: Opinion, alive: string[]): Draft | null {
  const t = m.table;
  const target = l.from;
  const doubt = (id: string) => (m.pack.includes(id) ? -1 : o.score.get(id)!);
  const about = l.target && seat(t, l.target) ? l.target : null;
  const pair = about ? { target, by: about } : null;
  if (l.role) {
    if (CONFESSED[l.role]) return { k: 'chiacchiera', topic: 'confessione', target };
    const trust = o.trust.get(target) ?? 0.5;
    return trust >= 0.7 ? { k: 'accordo', topic: 'credo', target } : trust < 0.4 && !m.pack.includes(target) ? { k: 'dubbio', topic: 'nonCredo', target } : { k: 'chiacchiera', topic: 'vedremo', target };
  }
  switch (l.k) {
    case 'accusa':
    case 'dubbio':
      if (!pair) return null;
      return doubt(pair.by) > 0.6 ? { k: 'accusa', topic: 'concordo', target: pair.by, by: target } : { k: 'contrario', topic: 'difendo', ...pair };
    case 'fiducia':
      return pair && (doubt(pair.by) > 0.6 ? { k: 'contrario', topic: 'nonMiFido', ...pair } : { k: 'accordo', topic: 'anchio', ...pair });
    case 'difesa':
      return doubt(target) > 1 ? { k: 'dubbio', topic: 'nonCredoDifesa', target } : { k: 'accordo', topic: 'credoDifesa', target };
    case 'rabbia':
      return pair && { k: 'calma', topic: 'pace', ...pair };
    case 'calma':
      return { k: 'chiacchiera', topic: 'ecoCalma', target };
    case 'battuta':
      return { k: 'chiacchiera', topic: 'ecoRisata', target };
    case 'domanda': {
      if (about) return seat(t, about)?.human ? { k: 'chiacchiera', topic: 'rispondi', target: about, by: target } : null;
      const foe = l.ask === 'voto' ? enemy(m, alive, o) : null;
      return foe ? { k: 'accusa', target: foe, ...reason(o.why.get(foe)!) } : { k: 'chiacchiera', topic: 'aiuto', target };
    }
    default:
      return { k: 'chiacchiera', topic: l.feel ? ECHO[l.feel] : 'annuisco', target };
  }
}

/** Fra due che litigano da un po' qualcuno si mette in mezzo. */
function peace(m: Mind): Urge | null {
  const t = m.table;
  const recent = today(t).slice(-8);
  const last = recent.at(-1);
  if (!last?.target || last.from === m.me || last.target === m.me || recent.some((l) => l.k === 'calma')) return null;
  return clash(t, last.from, last.target) >= 4 && trait(t.game, m.me, last.id, 'pace') < 0.5
    ? { weight: 3.2, draft: { k: 'calma', topic: 'pace', target: last.from, by: last.target } }
    : null;
}

function pick<T>(list: readonly (readonly [number, T])[], rand: Rand): T {
  let left = rand() * list.reduce((sum, [w]) => sum + w, 0);
  return (list.find(([w]) => (left -= w) < 0) ?? list[list.length - 1])[1];
}

/** Quando nessuno ha niente di urgente qualcuno parla lo stesso: insiste, chiede, si sfoga, pensa ad alta voce. */
function idle(minds: Mind[], rand: Rand): { m: Mind; draft: Draft } {
  const lines = today(minds[0].table);
  const last = lines.at(-1)?.from;
  const others = minds.filter((m) => m.me !== last);
  // Chi ha parlato meno ha più cose da dire, chi si scalda facilmente parla di più.
  const m = pick((others.length ? others : minds).map((x) => [FUSE[temper(x.table, x.me)] / (1 + lines.filter((l) => l.from === x.me).length), x] as const), rand);
  return { m, draft: pick(thoughts(m, rand), rand) };
}

function thoughts(m: Mind, rand: Rand): [number, Draft][] {
  const t = m.table;
  const lines = today(t);
  const o = opinion(m);
  const { tone, level, at } = mood(m);
  const mine = lines.filter((l) => l.from === m.me);
  const alive = t.seats.filter((s) => s.alive && s.id !== m.me).map((s) => s.id);
  const feel = ({ calmo: undefined, ansioso: 'paura', ironico: 'risata', irritato: 'sfogo', furioso: 'sfogo' } as const)[tone];
  const out: [number, Draft][] = [[3, { k: 'chiacchiera', topic: 'umore', ...(feel && { feel }) }]];
  if (t.late) out.push([8, { k: 'chiacchiera', topic: 'fretta', feel: 'fretta' }]);
  if (m.role === 'scemo') out.push([2, { k: 'battuta' }]);
  if (at && (tone === 'irritato' || tone === 'furioso')) out.push([level * 1.5, { k: 'rabbia', topic: 'sfogo', target: at }]);

  // Il suo sospetto: lo ripete, o ammette di averlo cambiato.
  const before = mine.findLast((l) => l.target && ['accusa', 'dubbio', 'appoggio'].includes(l.k));
  const foe = m.role === 'scemo' ? null : enemy(m, alive, o);
  if (foe && before && o.score.get(foe)! > 0.4 && lines.length - lines.indexOf(before) > 6)
    out.push([2.5, before.target === foe || !alive.includes(before.target!) ? { k: 'accusa', topic: 'insisto', target: foe } : { k: 'accusa', topic: 'cambio', target: foe, by: before.target }]);
  const friend = top(alive, (id) => -o.score.get(id)!);
  if (friend && o.score.get(friend)! < 0 && !mine.some((l) => l.k === 'fiducia')) out.push([0.8, { k: 'fiducia', topic: 'fiducia', target: friend }]);
  const wronged = t.talk.find((l) => l.from === m.me && l.n >= t.night - 1 && (l.k === 'accusa' || l.k === 'dubbio') && alive.includes(l.target!) && o.score.get(l.target!)! < -1)?.target;
  if (wronged && !t.talk.some((l) => l.from === m.me && l.k === 'scuse' && l.target === wronged)) out.push([4, { k: 'scuse', topic: 'scuse', target: wronged }]);

  const question = inquire(m, alive, foe, o, rand);
  if (question) out.push([2.5, question]);

  // Quello che è successo: se ne parla all'inizio.
  if (lines.length < 18) {
    const [lost] = t.lost ?? [];
    if (lost) out.push([1, { k: 'chiacchiera', topic: 'lutto', target: lost, feel: 'lutto' }]);
    if (lost && t.night > 1) out.push([1, { k: 'chiacchiera', topic: 'luttoDopo', target: lost, feel: 'lutto' }]);
    if (t.quiet) out.push([1, { k: 'chiacchiera', topic: 'quieta' }]);
    if (t.out) out.push([0.8, { k: 'chiacchiera', topic: 'ieri', target: t.out }]);
    if (t.night === 1) out.push([0.8, { k: 'chiacchiera', topic: 'primo' }]);
  }
  if (alive.length < 5) out.push([1, { k: 'chiacchiera', topic: 'pochi', feel: 'paura' }]);
  return out;
}

/** Una domanda a qualcuno, che non gli sia già stata fatta. A chi tace si dà una scossa, senza assillarlo. */
function inquire(m: Mind, alive: string[], foe: string | null, o: Opinion, rand: Rand): Draft | null {
  const t = m.table;
  const lines = today(t);
  if (!alive.length || lines.slice(-3).some((l) => l.k === 'domanda')) return null;
  const target = pick(alive.map((id) => [(id === foe ? 3 : 1) * (seat(t, id)?.human ? 1.5 : 1), id] as const), rand);
  const silent = lines.slice(lines.findLastIndex((l) => l.from === target) + 1);
  const asked = silent.filter((l) => l.k === 'domanda' && l.target === target);
  if (asked.length > 2) return null;
  if (asked.some((l) => l.from === m.me)) return lines.length - lines.findLastIndex((l) => l.k === 'domanda' && l.target === target) > 5 ? { k: 'domanda', ask: 'voto', topic: 'silenzioDopo', target } : null;
  if (silent.length === lines.length && lines.length > 10) return { k: 'domanda', ask: 'voto', topic: 'silenzio', target };
  const options: [number, NonNullable<TalkLine['ask']>, Topic][] = [[2, 'voto', 'chiediVoto'], [1, 'notte', 'chiediNotte'], [0.7, 'fiducia', 'chiediFiducia']];
  if (lines.some((l) => l.from === target && l.k === 'accusa')) options.push([2, 'perche', 'chiediPerche']);
  if (o.score.get(target)! > 1 && !m.pack.includes(target)) options.push([2, 'difesa', 'chiediDifesa']);
  // Le carte dei bot non si chiedono: finirebbero tutte scoperte, a vantaggio dei lupi.
  if (seat(t, target)?.human && !t.talk.some((l) => l.from === target && l.role)) options.push([1.5, 'ruolo', 'chiediRuolo']);
  const fresh = options.filter(([, ask]) => !lines.some((l) => l.k === 'domanda' && l.target === target && l.ask === ask && l.from === m.me));
  if (!fresh.length) return null;
  const [ask, topic] = pick(fresh.map(([w, a, p]) => [w, [a, p] as const] as const), rand);
  return { k: 'domanda', ask, topic, target };
}

function write(m: Mind, d: Draft, rand: Rand): string {
  const t = m.table;
  const { tone } = mood(m);
  const fill = (text: string, x = d.target) => {
    const the = d.role ? CAST[d.role].the : '';
    const named = inUniverse(t.universe, text.replaceAll('{ruolo}', the).replaceAll('{Ruolo}', the.charAt(0).toUpperCase() + the.slice(1)));
    return named.replaceAll('{x}', () => seat(t, x ?? '')?.name ?? '').replaceAll('{y}', () => seat(t, d.by ?? '')?.name ?? '');
  };
  const shape = (text: string) => t.seats.reduce((s, { name }) => s.replaceAll(name, '·'), text);
  const used = t.talk.map((l) => shape(l.text));
  /** Prima le frasi che in questa partita nessuno ha ancora detto, poi quelle sentite da più tempo. */
  const one = (set: Lines) => {
    const list = Array.isArray(set) ? (set as readonly string[]) : [...((set as Partial<Record<Tone, readonly string[]>>)[tone] ?? []), ...((set as { tutti?: readonly string[] }).tutti ?? [])];
    const all = list.map((line) => {
      const text = fill(line);
      const plain = shape(text);
      return { text, last: used.findLastIndex((u) => u.includes(plain)) };
    });
    const fresh = all.filter((x) => x.last < 0);
    const from = fresh.length ? fresh : all.sort((a, b) => a.last - b.last).slice(0, Math.ceil(all.length / 3));
    return from[Math.floor(rand() * from.length)].text;
  };
  const text = (): string => {
    if (d.topic) return one(TALK[d.topic]);
    switch (d.k) {
      case 'rivela': {
        const known = t.talk.some((l) => l.from === m.me && l.role === d.role);
        return [one(!known ? SAY.prima : d.facts ? SAY.poi : SAY.ripeto), ...(d.facts ?? []).map((f) => fill(FACT[f.how](f), f.id))].join(' ');
      }
      case 'evasiva':
        return one(d.ask === 'voto' ? SAY.voto : SAY.ruolo);
      case 'smentita':
        return one(d.facts ? SAY.controaccusa : SAY.smentita);
      case 'difesa':
        return one(SAY.risposta);
      case 'dubbio':
        return one(d.by ? SAY.rivali : SAY.dubbio);
      case 'accusa':
        return one((d.explain ? EXPLAIN : ACCUSE)[d.why ?? 'istinto']);
      case 'appoggio':
        return one(today(t).some((l) => l.from === d.by && l.facts?.some((f) => f.id === d.target)) ? SAY.appoggio : SAY.ricordo);
      default:
        return one(SAY.battuta);
    }
  };
  if (d.again) return `${one(TALK.giaChiesto)} ${text()}`;
  // Ogni tanto l'umore si sente già dall'attacco.
  return (d.k === 'accusa' || d.k === 'dubbio') && !d.explain && !d.answers && rand() < 0.25 ? `${one(OPENERS[tone])} ${text()}` : text();
}

/** Qualcuno ha ancora qualcosa da dire? Finché le persone discutono sì. */
export const talkative = (minds: Mind[], rushed: boolean): boolean => minds.length > 0 && (!rushed || minds.some((m) => urge(m, true, []) !== null));

/**
 * La prossima frase al tavolo: parla chi ha più da dire. Finché le persone discutono c'è sempre qualcuno che parla;
 * null = si può votare.
 */
export function nextLine(minds: Mind[], rushed: boolean, rand: Rand): TalkLine | null {
  if (!minds.length) return null;
  const voices = minds.map((m) => m.me);
  const ready = minds.flatMap((m) => {
    const u = urge(m, rushed, voices);
    return u ? [{ m, ...u }] : [];
  });
  if (!ready.length && rushed) return null;
  const weight = Math.max(0, ...ready.map((r) => r.weight));
  const last = today(minds[0].table).at(-1)?.from;
  const first = ready.filter((r) => r.weight === weight);
  const others = first.filter((r) => r.m.me !== last);
  const from = others.length ? others : first;
  // Le opinioni non escono tutte in fila: in mezzo si chiacchiera.
  const { m, draft } = !ready.length || (!rushed && weight <= 1 && rand() > 0.6) ? idle(minds, rand) : from[Math.floor(rand() * from.length)];
  const { by: _by, why: _why, topic: _topic, explain: _explain, again: _again, ...line } = draft;
  return { ...line, id: (m.table.talk.at(-1)?.id ?? 0) + 1, n: m.table.night, from: m.me, text: write(m, draft, rand) };
}

import { CAST, inUniverse, type Pair, type Role, type UniverseId } from '../logic';
import type { CoinPower, Seen } from './protocol';

/**
 * Bot difficili: ragionano, parlano e mentono come al tavolo. Qui entra solo quello che saprebbe una persona seduta al
 * loro posto (`Mind`, costruita da room.ts): mai le carte degli altri.
 */

export type Rand = () => number;

/** Una frase detta da un bot davanti a tutti. Il testo è per le persone, il resto per gli altri bot. */
export interface TalkLine {
  id: number;
  /** Giorno. */
  n: number;
  from: string;
  text: string;
  k: 'rivela' | 'smentita' | 'difesa' | 'appoggio' | 'dubbio' | 'accusa' | 'battuta';
  /** La carta che dice di avere. Può non essere vero. */
  role?: Role;
  facts?: Seen[];
  /** Di chi parla: chi accusa, o chi sta smentendo. */
  target?: string;
}

/** Quello che sanno tutti. */
export interface Table {
  game: string;
  universe?: UniverseId;
  night: number;
  seats: { id: string; name: string; alive: boolean; /** Uscito di notte: non era un lupo, salvo il legame di Cupido. */ night: boolean }[];
  talk: TalkLine[];
  /** I confronti annunciati dalla pettegola. */
  rumors: { pair: Pair; same: boolean }[];
  /** Stanotte non è morto nessuno. */
  quiet: boolean;
  /** Quanti lupi possono esserci stati finora, contando chi può esserlo diventato. */
  wolves: number;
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

type Why = { k: 'visione' | 'scagionato'; by: string } | { k: 'mia' | 'bugia' | 'voci' | 'accuse' | 'tanti' | 'istinto' };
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
  for (const { from, role } of claims) {
    if (trust.has(from)) continue;
    const rivals = claimants(t, role!).filter((id) => id !== from);
    const facts = claims.filter((l) => l.from === from).flatMap((l) => l.facts ?? []);
    const named = [...new Set(facts.filter((f) => f.wolf).map((f) => f.id))];
    let c = 1;
    if (known.get(from) || (m.role === role && !m.evil)) c = 0;
    else if (facts.some((f) => known.has(f.id) && known.get(f.id) !== f.wolf)) c = 0.15;
    // Ha nominato troppi lupi, o dovrebbero essere già fuori tutti e invece si gioca ancora.
    else if (named.length > t.wolves || named.filter((id) => !seat(t, id)?.alive).length >= t.wolves) c = 0.05;
    else if (rivals.length && !seat(t, from)?.night) c = rivals.some((id) => seat(t, id)?.night) ? 0.05 : 1 / (1 + rivals.length);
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
    // Una carta dichiarata e non contestata fa buona impressione, una bugia scoperta no.
    if (c >= 0.9) add(from, -1.5, { k: 'istinto' });
    else add(from, (1 - c) * 3, { k: 'bugia' });
    const told = new Map(claims.filter((l) => l.from === from).flatMap((l) => (l.facts ?? []).map((f) => [f.id, { ...f, role: l.role }] as const)));
    for (const f of told.values()) add(f.id, (f.wolf ? 5 : f.role === 'tenente' ? -1.5 : -4) * c, { k: 'visione', by: from });
    // Chi è stato scagionato da un bugiardo scoperto fa pensare a un compagno.
    if (c < 0.3) for (const f of told.values()) if (!f.wolf) add(f.id, 1.5, { k: 'scagionato', by: from });
  }
  for (const s of t.seats) {
    const against = new Set(today(t).filter((l) => (l.k === 'accusa' || l.k === 'dubbio') && l.target === s.id && l.from !== m.me).map((l) => l.from)).size;
    if (against) add(s.id, Math.min(4, against) * 0.35, { k: against > 1 ? 'tanti' : 'accuse' });
    if (today(t).some((l) => l.k === 'battuta' && l.from === s.id)) add(s.id, 0.4, { k: 'istinto' });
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

/* ---------------- Cosa dicono ---------------- */

type Draft = Omit<TalkLine, 'id' | 'n' | 'from' | 'text'> & { by?: string; why?: Why['k'] };

/** Le opinioni in un giorno: oltre diventa un muro di testo. Chi sa qualcosa parla comunque. */
const MAX_OPINIONS = 6;
const OPINIONS: TalkLine['k'][] = ['appoggio', 'dubbio', 'accusa', 'battuta'];

/** Cosa ha da dire adesso, e quanto gli preme. `rushed`: le persone sono pronte a votare, resta solo chi sa qualcosa. */
function urge(m: Mind, rushed: boolean): { weight: number; draft: Draft } | null {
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
    const rival = mine.some((l) => l.role) && claimants(t, m.role).find((id) => id !== m.me && seat(t, id)?.alive && !mine.some((l) => l.k === 'smentita' && l.target === id));
    if (rival) return { weight: 6, draft: { k: 'smentita', role: m.role, target: rival } };
  }

  const seers = claimants(t, 'veggente');
  const fake = mine.some((l) => l.role === 'veggente');
  const free = !seers.some((id) => id === m.me || m.pack.includes(id));
  const accuser = today(t).find((l) => l.from !== m.me && l.facts?.some((f) => f.id === m.me && f.wolf))?.from;
  if (accuser && !said('difesa', 'smentita')) {
    if (m.evil && free && trait(t.game, m.me, 'bluff') < 0.7)
      return { weight: 6, draft: { k: 'smentita', role: 'veggente', target: accuser, facts: [{ id: accuser, wolf: true, how: 'visione' }] } };
    if (m.role !== 'scemo') return { weight: 6, draft: { k: 'difesa', target: accuser } };
  }

  const o = opinion(m);
  if (m.evil && !now.some((l) => l.role) && (fake || (free && trait(t.game, m.me, 'inganno') < 0.45 / Math.max(1, m.pack.length)))) {
    // Il falso veggente inventa una visione al giorno: accusa un innocente o scagiona un compagno.
    const told = mine.flatMap((l) => l.facts ?? []).map((f) => f.id);
    const mates = m.pack.filter((id) => alive.includes(id) && !told.includes(id));
    const clear = mates.length > 0 && trait(t.game, m.me, t.night, 'scagiona') < 0.4;
    const id = clear ? mates[0] : enemy(m, alive.filter((x) => !told.includes(x) && !m.pack.includes(x)), o);
    if (id) return { weight: 4, draft: { k: 'rivela', role: 'veggente', facts: [{ id, wolf: !clear, how: 'visione' }] } };
  }
  if (rushed) return null;

  const pointing = new Set(today(t).filter((l) => l.k === 'accusa' && l.target === m.me).map((l) => l.from));
  if (pointing.size > 1 && !said('difesa', 'smentita') && m.role !== 'scemo') return { weight: 3, draft: { k: 'difesa' } };
  if (said(...OPINIONS) || today(t).filter((l) => OPINIONS.includes(l.k)).length >= MAX_OPINIONS) return null;
  if (m.role === 'scemo') return { weight: 1, draft: { k: 'battuta' } };

  const mate = m.evil && today(t).find((l) => l.role && l.facts?.some((f) => f.wolf && m.pack.includes(f.id) && f.id !== m.me) && !m.pack.includes(l.from));
  if (mate) return { weight: 3, draft: { k: 'dubbio', target: mate.from } };
  const foe = enemy(m, alive, o);
  if (!foe) return null;
  const why = o.why.get(foe)!;
  if (why.k === 'visione' && o.score.get(foe)! > 1.5) return { weight: 3, draft: { k: 'appoggio', target: foe, by: why.by } };
  if (why.k === 'scagionato') return { weight: 2, draft: { k: 'accusa', target: foe, by: why.by, why: why.k } };
  const rivals = seers.filter((id) => id !== m.me && seat(t, id)?.alive);
  if (rivals.length > 1 && rivals.includes(foe)) {
    const by = top(rivals.filter((id) => id !== foe), (id) => -o.score.get(id)!)!;
    return { weight: 2, draft: { k: 'dubbio', target: foe, by } };
  }
  return o.score.get(foe)! > 0.4 ? { weight: 1, draft: { k: 'accusa', target: foe, why: why.k } } : null;
}

const ACCUSE: Record<Exclude<Why['k'], 'visione'>, readonly string[]> = {
  istinto: ['Non ho prove, ma {x} non mi convince.', 'Se devo fare un nome, faccio {x}.', 'A pelle dico {x}.', 'Io terrei d’occhio {x}.', '{x} oggi ha una calma sospetta.', 'Mi sbaglierò, ma il mio dubbio è {x}.'],
  accuse: ['Anche a me {x} non convince.', 'Su {x} sono d’accordo con chi ha già parlato.', 'Stavo per dirlo io: {x}.'],
  tanti: ['In tanti sospettano di {x}. Forse un motivo c’è.', 'Su {x} la pensiamo quasi tutti uguale. Votiamo.', 'Mi unisco: {x}.'],
  voci: ['Ripenso ai confronti della pettegola: per me il problema è {x}.', 'Se la voce del mattino è giusta, {x} sta con i lupi.'],
  bugia: ['Quello che ha detto {x} non torna. Io voto lì.', 'Qualcuno sta mentendo, e secondo me è {x}.'],
  scagionato: ['{y} ha mentito, e difendeva {x}. Per me sono d’accordo.', 'Se {y} era dalla parte dei lupi, perché scagionava {x}?'],
  mia: ['Ve lo ripeto: {x} è un lupo.', 'Io so quello che ho visto: votiamo {x}.'],
};
const SAY = {
  appoggio: ['Mi fido di {y}: voto {x}.', 'Se {y} dice il vero, oggi si vota {x}.', '{y} mi convince. Punto su {x}.', 'Io sto con {y}: fuori {x}.'],
  ricordo: ['Non dimentichiamo le parole di {y}: {x} è un lupo.', '{y} ce l’aveva detto: il problema è {x}.', 'Ripenso a quello che ha detto {y}. Voto {x}.'],
  rivali: ['Fra {x} e {y} uno mente. Io credo a {y}.', 'Due versioni diverse: mi convince di più {y}, quindi {x} mente.'],
  dubbio: ['{x} parla con troppa sicurezza. Non mi fido.', 'E se fosse {x} a mentire? Un lupo direbbe proprio così.', 'Andiamoci piano: chi ci garantisce che {x} dica il vero?'],
  risposta: ['{x} si sbaglia o mente: non sono un lupo.', 'Io un lupo? Guardate piuttosto chi mi accusa: {x}.', 'Non sono un lupo. Se mi mandate fuori per le parole di {x}, domani ve ne pentite.'],
  difesa: ['State perdendo tempo con me: non sono un lupo.', 'Perché proprio io? Non ho fatto niente di strano.', 'Non sono un lupo. Se esco io, i lupi ringraziano.'],
  smentita: ['{x} mente: {ruolo} sono io.', 'Non credete a {x}. {Ruolo} sono io.'],
  controaccusa: ['{x} mente: {ruolo} sono io, e il lupo è {x}.', 'Non credete a {x}: {ruolo} sono io, e stanotte ho visto che il lupo è {x}.'],
  battuta: ['Stanotte ho sognato di correre nel bosco a quattro zampe. Bellissimo.', 'Se volete votarmi fate pure, io non mi offendo.', 'Strano, stamattina non ho fame: devo aver mangiato bene stanotte.', 'Non dico di essere un lupo. Ma nemmeno di non esserlo.'],
  prima: ['Sono {ruolo}.', 'Ve lo dico chiaro: sono {ruolo}.', 'È ora che lo sappiate: sono {ruolo}.'],
  poi: ['Ho una novità.', 'Ascoltate.', 'Altra notte, altra notizia.'],
};
const FACT: Record<Seen['how'], (f: Seen) => string> = {
  visione: (f) => (f.wolf ? 'Ho guardato {x}: è un lupo!' : 'Ho guardato {x}: non è un lupo.'),
  spiriti: (f) => (f.wolf ? 'Gli spiriti dicono che {x} era un lupo.' : 'Gli spiriti dicono che {x} non era un lupo.'),
  imitazione: (f) => (f.seer ? 'Ho imitato {x}, che è il veggente: ora vedo anch’io.' : 'Ho imitato {x} e non è cambiato niente: non è un lupo, e nemmeno il veggente.'),
  guardia: () => 'Stanotte ho protetto {x} e non è morto nessuno: secondo me volevano {x}, che quindi non è un lupo.',
};

function write(m: Mind, d: Draft, rand: Rand): string {
  const t = m.table;
  // Prima si sceglie fra le frasi che oggi nessuno ha ancora detto.
  const fill = (text: string, x = d.target) => {
    const the = d.role ? CAST[d.role].the : '';
    const named = inUniverse(t.universe, text.replaceAll('{ruolo}', the).replaceAll('{Ruolo}', the.charAt(0).toUpperCase() + the.slice(1)));
    return named.replaceAll('{x}', () => seat(t, x ?? '')?.name ?? '').replaceAll('{y}', () => seat(t, d.by ?? '')?.name ?? '');
  };
  const shape = (text: string) => t.seats.reduce((s, { name }) => s.replaceAll(name, '·'), text);
  const used = today(t).map((l) => shape(l.text));
  const one = (list: readonly string[]) => {
    const all = list.map((x) => fill(x));
    const fresh = all.filter((x) => !used.some((u) => u.includes(shape(x))));
    const from = fresh.length ? fresh : all;
    return from[Math.floor(rand() * from.length)];
  };
  switch (d.k) {
    case 'rivela': {
      const known = t.talk.some((l) => l.from === m.me && l.role === d.role);
      return [one(known ? SAY.poi : SAY.prima), ...d.facts!.map((f) => fill(FACT[f.how](f), f.id))].join(' ');
    }
    case 'smentita':
      return one(d.facts ? SAY.controaccusa : SAY.smentita);
    case 'difesa':
      return one(d.target ? SAY.risposta : SAY.difesa);
    case 'dubbio':
      return one(d.by ? SAY.rivali : SAY.dubbio);
    case 'accusa':
      return one(ACCUSE[d.why as keyof typeof ACCUSE] ?? ACCUSE.istinto);
    case 'appoggio':
      return one(today(t).some((l) => l.from === d.by && l.facts?.some((f) => f.id === d.target)) ? SAY.appoggio : SAY.ricordo);
    case 'battuta':
      return one(SAY.battuta);
  }
}

/** La prossima frase al tavolo: parla chi ha più da dire (null = nessuno ha altro da aggiungere). */
export function nextLine(minds: Mind[], rushed: boolean, rand: Rand): TalkLine | null {
  const ready = minds.flatMap((m) => {
    const u = urge(m, rushed);
    return u ? [{ m, ...u }] : [];
  });
  if (!ready.length) return null;
  const weight = Math.max(...ready.map((r) => r.weight));
  const first = ready.filter((r) => r.weight === weight);
  const { m, draft } = first[Math.floor(rand() * first.length)];
  const { by: _by, why: _why, ...line } = draft;
  return { ...line, id: (m.table.talk.at(-1)?.id ?? 0) + 1, n: m.table.night, from: m.me, text: write(m, draft, rand) };
}

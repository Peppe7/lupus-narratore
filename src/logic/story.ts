import { hashString, villageName } from './flavor';
import type { GameRecord, LogEntry, Role, StoryEvent } from './types';
import { universeOf } from './universes';

/**
 * Racconto della partita: trasforma il registro in una piccola cronaca da leggere o condividere.
 * Funziona sui record dello storico; le partite salvate prima degli eventi strutturati
 * usano il testo del registro.
 */

export interface StoryChapter {
  title: string;
  lines: string[];
}

export interface Story {
  title: string;
  intro: string;
  chapters: StoryChapter[];
  ending: string;
  cast: string[];
}

type Vars = Record<string, string>;

function fill(t: string, v: Vars): string {
  return t.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '');
}

const LINES: Record<string, readonly string[]> = {
  braccia: [
    'I lupi, stranamente sazi, incrociarono le braccia: nessuna vittima, ma le monete del villaggio sparirono.',
    'Quella notte il branco restò a braccia conserte. Nessun morto, ma addio monete.',
  ],
  ucciso: [
    'I lupi bussarono alla porta di {x}. Nessuno aprì mai più quella porta.',
    '{x} uscì a prendere una boccata d’aria. Pessima idea: i lupi aspettavano.',
    'Il bosco reclamò {x}: al mattino c’era solo una sedia vuota.',
  ],
  salvatoTenente: [
    'I lupi puntarono {x}, ma il tenente montava la guardia proprio lì davanti.',
    'Zanne su {x}… e invece no: il tenente aveva visto giusto.',
  ],
  salvatoScudo: [
    'I lupi puntarono {x}, ma lo scudo comprato con le monete resse.',
    'Assalto a {x}, respinto: le monete del villaggio erano state spese bene.',
  ],
  trasformato: [
    'I lupi morsero {x}, il lupetto: da quella notte ululò con il branco.',
    '{x}, il lupetto, ricevette il morso: i denti da latte diventarono zanne.',
  ],
  zittito: [
    'I lupi rubarono la voce a {x}: il giorno dopo, nemmeno una sillaba.',
    'Una zampa sulla bocca di {x}: il giorno seguente, silenzio assoluto.',
  ],
  traccia: [
    'Il branco lasciò impronte false davanti alla casa di {x}.',
    'Una falsa pista portava dritta a {x}. Opera dei lupi, ovviamente.',
  ],
  visioneLupo: ['Il veggente scrutò {x} nella sfera e vide zanne.', 'La sfera del veggente su {x} si tinse di rosso: lupo!'],
  visioneTraccia: ['Il veggente scrutò {x} e vide zanne… ma erano solo le impronte false dei lupi.'],
  visioneNo: ['Il veggente scrutò {x}: nessuna zanna in vista.', 'La sfera del veggente su {x} restò limpida.'],
  fiutato: [
    'I cittadini fiutarono {x} e il villaggio guadagnò una moneta.',
    'Tanti nasi puntati su {x}: il fiuto del villaggio non sbagliava.',
  ],
  diviso: ['I sospetti volarono in tutte le direzioni: il villaggio era diviso.'],
  doppioVoto: ['Il villaggio spese le monete: a {x} un voto che valeva doppio.'],
  scudo: ['Con le monete il villaggio comprò uno scudo per {x}.'],
  rimanda: ['Nessun accordo sulle monete: messe da parte per il giorno dopo.'],
  eliminato: [
    'Il villaggio puntò il dito contro {x}, e la sentenza fu senza appello.',
    'Forconi e torce: per {x} le porte del villaggio si aprirono, ma solo verso l’esterno.',
    'Dopo tante chiacchiere, la piazza scelse {x}.',
  ],
  salviParita: ['Voti in parità anche al ballottaggio: nessuno lasciò il villaggio.'],
  salvi: ['Quel giorno il villaggio non cacciò nessuno.'],
  gufo: ['Dal ramo più alto il gufo fissò {x}: il giorno dopo, ballottaggio assicurato.', 'Un gufo bubolò sotto la finestra di {x}. Cattivo presagio.'],
  pelliccia: [
    'I lupi azzannarono {x}… e si ruppero i denti: era il criceto mannaro.',
    'Assalto a {x}, ma la pelliccia del criceto mannaro era più dura delle zanne.',
  ],
  smascherato: ['Lo sguardo del veggente cadde su {x}: il criceto mannaro, scoperto, non vide l’alba.'],
  quieta: ['Una notte senza storia: si sentiva solo russare.', 'Notte calma. Troppo calma.'],
};

const ROLE_REVEAL: Record<Role, string> = {
  lupo: 'Sotto il mantello: un lupo!',
  lupetto: 'Era il lupetto.',
  veggente: 'Peccato: era il veggente.',
  tenente: 'Peccato: era il tenente.',
  gufo: 'Era il gufo.',
  criceto: 'Era il criceto mannaro!',
  cittadino: 'Era un semplice cittadino.',
};

export function buildStory(r: GameRecord): Story {
  const u = universeOf(r.universe);
  const borgo = villageName(r.id, r.universe);
  const reveal = (role: Role): string => {
    if (!u.story) return ROLE_REVEAL[role];
    if (role === 'lupo') return u.story.revealWolf;
    const { the } = u.cast[role];
    return role === 'veggente' || role === 'tenente' ? `Peccato: era ${the}.` : `Era ${the}${role === 'criceto' ? '!' : '.'}`;
  };
  // Le varianti dello stesso tipo si alternano, così la stessa frase non si ripete di seguito.
  const used: Record<string, number> = {};
  const say = (key: string, v: Vars = {}) => {
    const list = u.story?.lines[key] ?? LINES[key];
    const k = used[key] ?? 0;
    used[key] = k + 1;
    return fill(list[(hashString(`${r.id}|${key}`) + k) % list.length], { borgo, ...v });
  };
  const player = (name: string) => r.players.find((p) => p.name === name);
  const isWolfName = (name: string) => player(name)?.team === 'lupi';

  const describe = (ev: StoryEvent): string[] => {
    switch (ev.k) {
      case 'braccia':
        return [say('braccia')];
      case 'ucciso':
        return [say('ucciso', { x: ev.who })];
      case 'salvato':
        return [say(ev.by === 'tenente' ? 'salvatoTenente' : 'salvatoScudo', { x: ev.who })];
      case 'trasformato':
        return [say('trasformato', { x: ev.who })];
      case 'zittito':
        return [say('zittito', { x: ev.who })];
      case 'traccia':
        return [say('traccia', { x: ev.who })];
      case 'visione':
        return ev.seen.map((s) =>
          say(!s.yes ? 'visioneNo' : isWolfName(s.who) ? 'visioneLupo' : 'visioneTraccia', { x: s.who }),
        );
      case 'fiutato':
        return [say('fiutato', { x: ev.who })];
      case 'diviso':
        return [say('diviso')];
      case 'monete':
        return [say(ev.power, { x: ev.who ?? '' })];
      case 'eliminato': {
        const p = player(ev.who);
        const text = p ? (p.role === 'lupetto' && p.team === 'lupi' ? (u.story ? `Era ${u.cast.lupetto.the}, ormai passato con ${u.cast.lupo.the}.` : 'Era il lupetto, ormai diventato lupo.') : reveal(p.role)) : '';
        return [`${say('eliminato', { x: ev.who })} ${text}`.trim()];
      }
      case 'salvi':
        return [say(ev.tie ? 'salviParita' : 'salvi')];
      case 'gufo':
        return [say('gufo', { x: ev.who })];
      case 'pelliccia':
        return [say('pelliccia', { x: ev.who })];
      case 'smascherato':
        return [say('smascherato', { x: ev.who })];
      case 'vittoria':
        return [];
      default:
        return [];
    }
  };

  const structured = r.log.some((e) => e.ev);
  const chapters: StoryChapter[] = [];
  const chapterFor = (e: LogEntry): StoryChapter => {
    const title = e.phase === 'notte' ? `Notte ${e.n}` : `Giorno ${e.n}`;
    let c = chapters[chapters.length - 1];
    if (!c || c.title !== title) {
      c = { title, lines: [] };
      chapters.push(c);
    }
    return c;
  };
  for (const e of r.log) {
    if (structured) {
      const c = chapterFor(e);
      if (e.ev) c.lines.push(...describe(e.ev));
    } else if (!e.text.startsWith('Vincono')) {
      chapterFor(e).lines.push(e.text);
    }
  }
  for (const c of chapters) if (!c.lines.length && c.title.startsWith('Notte')) c.lines.push(say('quieta'));
  const shown = chapters.filter((c) => c.lines.length);

  const wolves = r.players.filter((p) => p.role === 'lupo').length;
  const vars = { borgo, n: String(r.players.length), lupi: String(wolves) };
  const intro = u.story ? fill(u.story.intro, vars) : `C’erano una volta ${r.players.length} abitanti a ${borgo}. Tranquilli, si fa per dire: tra loro si nascondevano ${wolves} lupi.`;
  const ending = u.story
    ? fill(u.story.endings[r.winner], vars)
    : r.winner === 'lupi'
      ? `Alla fine i lupi erano tanti quanti gli abitanti: ${borgo} diventò la loro tana. Vincono i lupi.`
      : r.winner === 'criceto'
        ? `Lupi e villaggio si diedero battaglia fino all’ultimo, ma a ${borgo} l’ultima risata fu del criceto mannaro. Vince il criceto.`
        : `L’ultimo lupo cadde e ${borgo} tornò a dormire sonni tranquilli. Vince il villaggio.`;

  const names = (pred: (p: GameRecord['players'][number]) => boolean) =>
    r.players
      .filter(pred)
      .map((p) => (p.alive ? p.name : `${p.name} †`))
      .join(', ');
  // Negli altri universi accanto al personaggio resta il ruolo di gioco.
  const label = (role: Role, base: string) => (u.id === 'classico' ? base : `${u.cast[role].name} (${base.toLowerCase()})`);
  const cast = (
    [
      ['lupo', 'Lupi'],
      ['lupetto', 'Lupetto'],
      ['veggente', 'Veggente'],
      ['tenente', 'Tenente'],
      ['gufo', 'Gufo'],
      ['criceto', 'Criceto mannaro'],
      ['cittadino', 'Cittadini'],
    ] as [Role, string][]
  )
    .map(([role, base]) => `${label(role, base)}: ${names((p) => p.role === role)}`)
    .filter((l) => !l.endsWith(': '));

  return { title: `La cronaca di ${borgo}`, intro, chapters: shown, ending, cast };
}

/** Testo semplice da condividere (WhatsApp, note…). */
export function storyText(s: Story): string {
  const parts = [s.title.toUpperCase(), '', s.intro, ''];
  for (const c of s.chapters) {
    parts.push(`— ${c.title} —`, ...c.lines, '');
  }
  parts.push(s.ending, '', 'Chi era chi', ...s.cast, '', '(† = eliminato)');
  return parts.join('\n');
}

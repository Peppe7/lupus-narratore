import { hashString, villageName } from './flavor';
import { hamsterWinner } from './rules';
import type { GameRecord, LogEntry, Role, StoryEvent } from './types';
import { inUniverse, universeOf } from './universes';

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
    'I lupi, stranamente sazi, incrociarono le braccia: nessuno sbranato, ma le monete del villaggio sparirono.',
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
    'Il villaggio fiutò {x} e guadagnò una moneta.',
    'Tanti nasi puntati su {x}: il fiuto del villaggio non sbagliava.',
  ],
  diviso: ['I sospetti volarono in tutte le direzioni: il villaggio era diviso.'],
  doppioVoto: ['Il villaggio spese le monete: a {x} un voto che valeva doppio.'],
  scudo: ['Con le monete il villaggio comprò uno scudo per {x}.'],
  rimanda: ['Le monete rimasero da parte per il giorno dopo.'],
  eliminato: [
    'Il villaggio puntò il dito contro {x}, e la sentenza fu senza appello.',
    'Forconi e torce: per {x} le porte del villaggio si aprirono, ma solo verso l’esterno.',
    'Dopo tante chiacchiere, la piazza scelse {x}.',
  ],
  salviParita: ['Voti in parità anche al ballottaggio: nessuno lasciò il villaggio.'],
  salvi: ['Quel giorno il villaggio non cacciò nessuno.'],
  gufo: ['Dal ramo più alto il gufo fissò {x}.', 'Un gufo bubolò sotto la finestra di {x}. Cattivo presagio.'],
  pelliccia: [
    'I lupi azzannarono {x}… e si ruppero i denti: era il criceto mannaro.',
    'Assalto a {x}, ma la pelliccia del criceto mannaro era più dura delle zanne.',
  ],
  spiritiSi: ['Il medium chiese agli spiriti di {x}, e gli spiriti ulularono.'],
  spiritiNo: ['Il medium chiese agli spiriti di {x}: nessun lupo, solo un gran rancore.'],
  risorto: ['La guaritrice bussò alla porta dell’aldilà e ne uscì {x}.', 'Contro ogni previsione, {x} tornò a respirare.'],
  imitaLupo: ['{x}, il mitomane, volle essere come {y}. E {y} era un lupo.'],
  imitaVeggente: ['{x}, il mitomane, volle essere come {y}, e cominciò ad avere visioni.'],
  imitaNiente: ['{x}, il mitomane, scelse di imitare {y}: una scelta senza conseguenze.'],
  smascherato: ['Lo sguardo del veggente cadde su {x}: il criceto mannaro, scoperto, non vide l’alba.'],
  penitenza: [
    'Qualcuno tirò i fili di {x}: per un giorno intero dovette {y}.',
    '{x} si svegliò con i fili ai polsi, e quel giorno dovette {y}.',
  ],
  pettegolezzoSi: ['La pettegola giurò che {x} e {y} stavano dalla stessa parte.'],
  pettegolezzoNo: ['La pettegola giurò che {x} e {y} non stavano dalla stessa parte.'],
  spavento: [
    '{x} vide qualcosa attraversare il muro: il giorno dopo non riuscì né a parlare né ad alzare la mano.',
    'Una voce gelida chiamò {x} per nome. Quel giorno la sua sedia restò muta e la sua mano non votò.',
  ],
  frecce: ['Due frecce partirono nel buio: da allora {x} e {y} ebbero un solo destino.'],
  cuore: ['Il cuore di {x} si fermò insieme a quello di {y}.'],
  trucco: ['Nell’ombra qualcuno segnò due nomi sulle schede: {x} e {y}.'],
  scambio: ['Ma le schede erano truccate, e i voti di {x} e {y} si scambiarono di posto.'],
  espulso: ['{x} raccolse le sue cose e lasciò il paese prima della fine della storia.'],
  scemo: ['{x} se ne andò ridendo: farsi cacciare era proprio quello che voleva.'],
  quieta: ['Una notte senza storia: si sentiva solo russare.', 'Notte calma. Troppo calma.'],
};

const ROLE_REVEAL: Record<Role, string> = {
  lupo: 'Sotto il mantello: un lupo!',
  lupetto: 'Era il lupetto.',
  veggente: 'Peccato: era il veggente.',
  tenente: 'Peccato: era il tenente.',
  medium: 'Peccato: era il medium.',
  gufo: 'Era il gufo.',
  burattinaio: 'Era il burattinaio.',
  pettegola: 'Era la pettegola.',
  fantasma: 'Era un fantasma, e non aveva ancora finito.',
  guaritrice: 'Era la guaritrice.',
  cupido: 'Era Cupido.',
  scemo: 'Era lo scemo del villaggio!',
  truccavoti: 'Era il truccavoti: barava per i lupi.',
  indemoniato: 'Era l’indemoniato: tifava per i lupi.',
  mitomane: 'Era il mitomane.',
  criceto: 'Era il criceto mannaro!',
  cittadino: 'Era un semplice cittadino.',
};

export function buildStory(r: GameRecord): Story {
  const u = universeOf(r.universe);
  const borgo = villageName(r.id, r.universe);
  const reveal = (role: Role): string => {
    // Un backup può venire da una versione con altri ruoli.
    if (!Object.hasOwn(ROLE_REVEAL, role)) return '';
    return (role === 'lupo' && u.story?.revealWolf) || inUniverse(u.id, ROLE_REVEAL[role]);
  };
  // Le varianti dello stesso tipo si alternano, così la stessa frase non si ripete di seguito.
  const used: Record<string, number> = {};
  const say = (key: string, v: Vars = {}) => {
    const list = u.story?.lines[key] ?? LINES[key];
    const k = used[key] ?? 0;
    used[key] = k + 1;
    return fill(inUniverse(u.id, list[(hashString(`${r.id}|${key}`) + k) % list.length]), { borgo, ...v });
  };
  const player = (name: string) => r.players.find((p) => p.name === name);
  const isWolfName = (name: string) => {
    const p = player(name);
    return p?.team === 'lupi' && p.role !== 'indemoniato' && p.role !== 'truccavoti';
  };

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
        if (ev.wasted) {
          const role = player(ev.who)?.role === 'mitomane' ? 'il mitomane diventato veggente' : 'il veggente';
          return [`La falsa traccia si perse. ${ev.who} era ${role}.`];
        }
        return [say('traccia', { x: ev.who })];
      case 'visione':
        return ev.seen.map((s) => {
          // Il lupetto e il mitomane possono aver cambiato squadra dopo la visione.
          const deceived = s.falseTrail ?? !isWolfName(s.who);
          return say(!s.yes ? 'visioneNo' : deceived ? 'visioneTraccia' : 'visioneLupo', { x: s.who });
        });
      case 'fiutato':
        return [say('fiutato', { x: ev.who })];
      case 'diviso':
        return [say('diviso')];
      case 'monete':
        return [say(ev.power, { x: ev.who ?? '' })];
      case 'eliminato': {
        const p = player(ev.who);
        const text = p ? ((p.role === 'lupetto' || p.role === 'mitomane') && (ev.turned ?? p.team === 'lupi') ? `Era il ${p.role}, ormai diventato lupo.` : reveal(p.role)) : '';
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
      case 'spiriti':
        return [say(ev.yes ? 'spiritiSi' : 'spiritiNo', { x: ev.who })];
      case 'risorto':
        return [say('risorto', { x: ev.who })];
      case 'imitazione':
        return [say(ev.becomes === 'lupo' ? 'imitaLupo' : ev.becomes ? 'imitaVeggente' : 'imitaNiente', { x: ev.who, y: ev.target })];
      case 'penitenza':
        return [say('penitenza', { x: ev.who, y: ev.what })];
      case 'pettegolezzo':
        return [say(ev.same ? 'pettegolezzoSi' : 'pettegolezzoNo', { x: ev.who, y: ev.other })];
      case 'frecce':
      case 'cuore':
      case 'trucco':
      case 'scambio':
        return [say(ev.k, { x: ev.who, y: ev.other })];
      case 'spavento':
      case 'scemo':
      case 'espulso':
        return [say(ev.k, { x: ev.who })];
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
  const intro = u.story ? fill(u.story.intro, vars) : `C’erano una volta ${r.players.length} abitanti a ${borgo}. Tranquilli, si fa per dire: tra loro si nascondev${wolves === 1 ? 'a un lupo' : `ano ${wolves} lupi`}.`;
  // Morti tutti nella stessa notte, lupi compresi: il villaggio ha vinto, ma non c'è nessuno che torni a dormire.
  const end = r.winner === 'villaggio' && !r.players.some((p) => p.alive)
    ? 'Alla fine non rimase nessuno, nemmeno i lupi. Vince il villaggio.'
    : u.story
    ? fill(u.story.endings[r.winner] ?? '', vars)
    : r.winner === 'scemo' ? 'All’alba lo scemo del villaggio era ancora fuori. Ha vinto lui!' : r.winner === 'lupi'
      ? `Alla fine i lupi erano tanti quanti gli abitanti: ${borgo} diventò la loro tana. Vincono i lupi.`
      : r.winner === 'criceto'
        ? `Lupi e villaggio si diedero battaglia fino all’ultimo, ma a ${borgo} l’ultima risata fu del criceto mannaro. Vince il criceto.`
        : `L’ultimo lupo cadde e ${borgo} tornò a dormire sonni tranquilli. Vince il villaggio.`;

  const hamster = hamsterWinner(r);
  const ending =
    end +
    (hamster ? ` Con loro fece festa ${hamster.name}, il criceto mannaro: era ancora vivo e aveva vinto anche lui.` : '') +
    (r.fool && r.winner !== 'scemo' ? ` E da qualche parte, fuori dal paese, rideva anche ${r.fool}, lo scemo del villaggio: aveva vinto pure lui.` : '');

  const names = (pred: (p: GameRecord['players'][number]) => boolean) =>
    r.players
      .filter(pred)
      .map((p) => (p.alive ? p.name : `${p.name} †`))
      .join(', ');
  const cast = (
    [
      ['lupo', 'Lupi'],
      ['lupetto', 'Lupetto'],
      ['veggente', 'Veggente'],
      ['tenente', 'Tenente'],
      ['medium', 'Medium'],
      ['gufo', 'Gufo'],
      ['burattinaio', 'Burattinaio'],
      ['pettegola', 'Pettegola'],
      ['fantasma', 'Fantasma'],
      ['guaritrice', 'Guaritrice'],
      ['cupido', 'Cupido'],
      ['scemo', 'Scemo del villaggio'],
      ['indemoniato', 'Indemoniato'],
      ['truccavoti', 'Truccavoti'],
      ['mitomane', 'Mitomane'],
      ['criceto', 'Criceto mannaro'],
      ['cittadino', 'Cittadini'],
    ] as [Role, string][]
  )
    .map(([role, base]) => `${inUniverse(u.id, base)}: ${names((p) => p.role === role)}`)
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

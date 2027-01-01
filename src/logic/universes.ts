import type { Role, Winner } from './types';

/**
 * Universi: cambiano luoghi, illustrazioni e frasi. Regole, poteri e frasi-segnale delle monete restano
 * identici in tutti gli universi, e così i nomi dei ruoli, salvo quelli elencati in `words`.
 */
export type UniverseId = 'classico' | 'harrypotter' | 'pirati';

export interface CastMember {
  /** Nome sulla carta. */
  name: string;
  /** Con l'articolo, dentro una frase: "Si sveglia …". Per i lupi è plurale. */
  the: string;
  /** Chi è, in una riga. */
  who: string;
}

export interface UniverseLines {
  night: readonly string[];
  death: readonly string[];
  two: readonly string[];
  none: readonly string[];
  eliminated: readonly string[];
  nobody: readonly string[];
  tie: readonly string[];
  winWolves: readonly string[];
  winVillage: readonly string[];
  winSolo: readonly string[];
}

export interface UniverseStory {
  intro: string;
  endings: Record<Winner, string>;
  lines: Record<string, readonly string[]>;
  /** Cosa si scopre quando viene eliminato un lupo. */
  revealWolf: string;
}

export interface Universe {
  id: UniverseId;
  name: string;
  chronicle: string;
  tagline: string;
  /** Nomi possibili del luogo della partita. */
  places: readonly string[];
  /**
   * Chi interpreta ogni ruolo sulle carte. Il narratore continua a chiamare i ruoli di gioco.
   * Dove manca il personaggio, o la sua frase, valgono quelli di `CAST`.
   */
  characters?: Partial<Record<Role, { name: string; who?: string }>>;
  /** I ruoli che qui hanno un altro nome: parola di gioco, con l'articolo che la precede, e parola nuova (vedi `inUniverse`). */
  words?: Readonly<Record<string, string>>;
  /** Assenti per l'universo classico, che usa quelle di flavor.ts e story.ts. */
  lines?: UniverseLines;
  story?: UniverseStory;
}

/** I nomi di gioco dei ruoli. Quello da mostrare in un universo lo dà `onCard`. */
export const CAST: Record<Role, CastMember> = {
  lupo: { name: 'Lupo', the: 'i lupi', who: 'Di giorno cittadino, di notte belva.' },
  veggente: { name: 'Veggente', the: 'il veggente', who: 'Nella sfera vede chi nasconde le zanne.' },
  lupetto: { name: 'Lupetto', the: 'il lupetto', who: 'Sta con il villaggio, finché non lo mordono.' },
  tenente: { name: 'Tenente', the: 'il tenente', who: 'Monta la guardia davanti a una porta diversa ogni notte.' },
  medium: { name: 'Medium', the: 'il medium', who: 'Parla con chi è uscito di scena, e ne conosce il segreto.' },
  gufo: { name: 'Gufo', the: 'il gufo', who: 'Quando fissa qualcuno, il villaggio se ne accorge.' },
  burattinaio: { name: 'Burattinaio', the: 'il burattinaio', who: 'Muove i fili: domani qualcuno si renderà ridicolo.' },
  pettegola: { name: 'Pettegola', the: 'la pettegola', who: 'Sa chi sta con chi, e lo racconta a tutta la piazza.' },
  fantasma: { name: 'Fantasma', the: 'il fantasma', who: 'La morte non l’ha fermato: ogni notte spaventa qualcuno.' },
  guaritrice: { name: 'Guaritrice', the: 'la guaritrice', who: 'Conosce tutti in paese, anche la strada per tornare dai morti.' },
  cupido: { name: 'Cupido', the: 'Cupido', who: 'Due frecce, un solo destino.' },
  criceto: { name: 'Criceto mannaro', the: 'il criceto mannaro', who: 'Piccolo, morbido e più duro delle zanne.' },
  scemo: { name: 'Scemo del villaggio', the: 'lo scemo del villaggio', who: 'Vuole farsi cacciare, e se ci riesce ride lui.' },
  indemoniato: { name: 'Indemoniato', the: 'l’indemoniato', who: 'Umano fuori, ma dentro ulula per i lupi.' },
  truccavoti: { name: 'Truccavoti', the: 'il truccavoti', who: 'Nell’urna entra un nome, e ne esce un altro.' },
  mitomane: { name: 'Mitomane', the: 'il mitomane', who: 'Vuole essere qualcun altro, e una volta ci riesce.' },
  cittadino: { name: 'Cittadino', the: 'un cittadino', who: 'Nessun potere, ma un ottimo fiuto.' },
};

export const FOE = 'un lupo';

export const WIN: Record<Winner, string> = {
  lupi: 'Vincono i lupi',
  villaggio: 'Vince il villaggio',
  criceto: 'Vince il criceto mannaro',
  scemo: 'Vince lo scemo del villaggio',
};

const classico: Universe = {
  id: 'classico',
  name: 'Villaggio',
  chronicle: 'Cronache di un villaggio',
  tagline: 'Lupi e contadini, il gioco di sempre',
  places: [
    'Borgo Malaluna',
    'San Lupino',
    'Castelbuio',
    'Montezanna',
    'Borgo Ululone',
    'Poggio Nero',
    'Fosso dei Corvi',
    'Borgo Lanterna',
    'Castel Mezzanotte',
    'San Fiutino',
  ],
  words: { cittadino: 'contadino', cittadini: 'contadini' },
};

const harrypotter: Universe = {
  id: 'harrypotter',
  name: 'Hogwarts',
  chronicle: 'Cronache di Hogwarts',
  tagline: 'Maghi, bacchette e lupi nel castello',
  places: ['Hogwarts', 'Hogsmeade', 'Diagon Alley', 'Godric’s Hollow', 'Little Hangleton', 'Azkaban'],
  characters: {
    lupo: { name: 'Lord Voldemort', who: 'Di giorno si confonde tra gli altri, di notte va a caccia.' },
    veggente: { name: 'Albus Silente', who: 'Nell’acqua del bacile vede chi nasconde le zanne.' },
    lupetto: { name: 'Remus Lupin', who: 'Sta con il villaggio, finché non lo mordono.' },
    tenente: { name: 'Harry Potter', who: 'Ogni notte alza uno scudo davanti a una porta diversa.' },
    medium: { name: 'Sirius Black', who: 'Parla con chi è uscito di scena, e ne conosce il segreto.' },
    gufo: { name: 'Edvige', who: 'Consegna un nome a notte, e la mattina lo leggono tutti.' },
    burattinaio: { name: 'Fred & George Weasley', who: 'Uno scherzo a notte, e domani qualcuno si renderà ridicolo.' },
    pettegola: { name: 'Severus Piton', who: 'Sa chi sta con chi, e la mattina lo sa tutto il castello.' },
    fantasma: { name: 'Mirtilla Malcontenta', who: 'Piange nei bagni del castello, e ogni notte spaventa qualcuno.' },
    guaritrice: { name: 'Hermione Granger', who: 'Un incantesimo, una pozione, e chi era perduto torna indietro.' },
    cupido: { name: 'Rubeus Hagrid', who: 'Un cuore enorme, due frecce e un solo destino.' },
    criceto: { name: 'Peter Minus', who: 'Piccolo, ben nascosto e più duro delle zanne.' },
    scemo: { name: 'Ron Weasley', who: 'Vuole farsi cacciare, e se ci riesce ride lui.' },
    indemoniato: { name: 'Draco Malfoy', who: 'Siede con gli altri, ma sta dalla parte dei lupi.' },
    truccavoti: { name: 'Bellatrix Lestrange', who: 'Un colpo di bacchetta, e nell’urna i nomi si scambiano.' },
    mitomane: { name: 'Dobby', who: 'Vuole essere qualcun altro, e una volta ci riesce.' },
    cittadino: { name: 'Dudley Dursley', who: 'Nessuna magia, ma un ottimo fiuto.' },
  },
  words: {
    cittadino: 'babbano',
    cittadini: 'babbani',
    'la pettegola': 'il pettegolo',
    'della pettegola': 'del pettegolo',
    'dalla pettegola': 'dal pettegolo',
    pettegola: 'pettegolo',
    pettegole: 'pettegoli',
  },
  lines: {
    night: [
      'Le ultime luci di {borgo} si spengono da sole. Chiudete gli occhi.',
      'Bacchette sotto il cuscino. Occhi chiusi.',
      'I ritratti alle pareti fingono di dormire. Voi fate sul serio: chiudete gli occhi.',
      'Qualcuno sale le scale del castello senza accendere la luce. Chiudete gli occhi.',
      'È suonato il coprifuoco, e un letto è già vuoto. Chiudete gli occhi.',
    ],
    death: [
      'L’alba entra dalle vetrate del castello. Stanotte ci ha lasciato {x}.',
      'Un cappello a punta dimenticato sulle scale: stanotte ci ha lasciato {x}.',
      'Una bacchetta spezzata in fondo al corridoio: stanotte ci ha lasciato {x}.',
      'Il calderone è ancora tiepido, ma non c’è nessuno a mescolare. Stanotte ci ha lasciato {x}.',
      'Una candela si è spenta senza vento: stanotte ci ha lasciato {x}.',
    ],
    two: [
      'L’alba entra dalle vetrate del castello. Stanotte ci hanno lasciato {x}.',
      'Due bacchette senza padrone: stanotte ci hanno lasciato {x}.',
    ],
    none: [
      'L’alba entra dalle vetrate del castello. Stanotte non ci ha lasciato nessuno.',
      'Gli incantesimi alle porte hanno retto: stanotte non ci ha lasciato nessuno.',
      'A colazione i mantelli ci sono tutti: stanotte non ci ha lasciato nessuno.',
      'Solo una pozione rovesciata e tanto spavento. Stanotte non ci ha lasciato nessuno.',
    ],
    eliminated: [
      'Il castello ha eliminato {x}.',
      'Le bacchette puntano tutte dalla stessa parte: fuori {x}.',
      'Baule pronto e cancello aperto: il castello ha eliminato {x}.',
      'Il consiglio dei maghi ha deciso: fuori {x}.',
      '{x} riconsegna la bacchetta. Sarà la scelta giusta?',
    ],
    nobody: ['Oggi restano tutti.', 'Le bacchette tornano nelle maniche: oggi restano tutti.'],
    tie: [
      'Parità anche al ballottaggio: oggi restano tutti.',
      'Due incantesimi si scontrano e si annullano: parità, oggi restano tutti.',
    ],
    winWolves: ['Un’ombra copre le torri: il castello è dei lupi.', 'Le candele si spengono tutte insieme. Nel castello adesso si ulula.'],
    winVillage: ['Scintille dorate sopra le torri: i lupi sono finiti.', 'L’ultimo lupo è caduto, e nel castello si riaccendono le luci.'],
    winSolo: ['Maghi e lupi si sfidano a duello, e vince chi stava nascosto: il criceto mannaro.', 'Due baffi spuntano da una crepa nel muro: il castello è del criceto mannaro.'],
  },
  story: {
    intro: 'Dal registro segreto di {borgo}: {n} mantelli appesi all’ingresso, e sotto alcuni si nascondevano i lupi ({lupi} in tutto).',
    endings: {
      scemo: 'A {borgo} è spuntata l’alba. Vince lo scemo del villaggio.',
      lupi: 'I lupi furono tanti quanti gli altri, e su {borgo} calò un buio che nessuna bacchetta seppe schiarire. Vincono i lupi.',
      villaggio: 'L’ultimo lupo cadde, e a {borgo} si tornò a dormire con la bacchetta sul comodino. Vince il villaggio.',
      criceto: 'Lupi e maghi si sfidarono fino all’ultimo incantesimo, ma a {borgo} vinse chi non aveva mai alzato la bacchetta. Vince il criceto mannaro.',
    },
    revealWolf: 'L’incantesimo si sciolse, e sotto il cappuccio c’erano zanne: un lupo!',
    lines: {
      braccia: ['I lupi non uscirono dai sotterranei: nessuno sbranato, ma le monete del castello sparirono.'],
      ucciso: [
        'Un lampo verde sotto la porta di {x}, poi il silenzio.',
        '{x} scese a cercare un libro in biblioteca. Il libro tornò al suo posto da solo.',
        'All’alba, sul letto di {x} restava soltanto il mantello.',
      ],
      salvatoTenente: ['I lupi salirono da {x}, ma sulle scale li aspettava lo scudo del tenente.', 'Il tenente vegliava su {x}: gli incantesimi rimbalzarono contro la sua luce.'],
      salvatoScudo: ['I lupi colpirono {x}, ma l’amuleto comprato con le monete assorbì il colpo.'],
      trasformato: ['La luna piena entrò dalla finestra: {x}, il lupetto, ululò con il branco.'],
      zittito: ['Un incantesimo legò la lingua di {x} per un giorno intero.', 'Il giorno dopo dalla bocca di {x} uscivano soltanto bolle di sapone.'],
      traccia: ['I lupi versarono una pozione ingannevole sulla soglia di {x}.'],
      visioneLupo: ['Il veggente si chinò sul bacile, e il volto di {x} aveva le zanne.', 'L’acqua del veggente si fece nera al nome di {x}: un lupo!'],
      visioneTraccia: ['Nel bacile del veggente {x} aveva le zanne… ma i lupi avevano intorbidito l’acqua.'],
      visioneNo: ['Il veggente cercò {x} nel bacile: acqua limpida.', 'Al nome di {x} l’acqua del veggente non si increspò nemmeno.'],
      fiutato: ['I babbani puntarono il dito su {x}, e avevano ragione: una moneta per il castello.'],
      diviso: ['Ogni babbano puntava il dito su qualcun altro: il castello era diviso.'],
      doppioVoto: ['Il castello spese le monete: la bacchetta di {x} valse il doppio.'],
      scudo: ['Con le monete il castello comprò un amuleto per {x}.'],
      rimanda: ['Le monete tornarono nella camera blindata.'],
      eliminato: ['Il cancello si chiuse alle spalle di {x}, baule compreso.', 'Tutte le bacchette della sala si illuminarono davanti a {x}.', 'Il nome di {x} sparì da solo dal registro.'],
      salviParita: ['Parità anche al ballottaggio: il cancello rimase chiuso.'],
      salvi: ['Quel giorno nessuno fece il baule.'],
      gufo: ['Il gufo lasciò cadere una busta: dentro c’era il nome di {x}.'],
      pelliccia: ['I lupi lanciarono la maledizione su {x}, e quella tornò indietro: era il criceto mannaro.'],
      smascherato: ['Nel bacile del veggente {x} aveva coda e baffi: il criceto mannaro non vide l’alba.'],
      quieta: ['Solo una porta che cambiava idea, al terzo piano.', 'Notte tranquilla: perfino le armature russavano.'],
    },
  },
};

/** L'id resta `pirati`: lo usano partite salvate, storico, backup e la cartella delle carte. */
const pirati: Universe = {
  id: 'pirati',
  name: 'Pirati',
  chronicle: 'Cronache di pirati',
  tagline: 'Una nave, un tesoro e i lupi a bordo',
  places: ['Vedova Nera', 'Santa Tempesta', 'Lama di Luna', 'Sirena Storta', 'Fortuna Maledetta', 'Stella del Kraken'],
  characters: {
    lupo: { name: 'Barbanera' },
    veggente: { name: 'Sanji' },
    lupetto: { name: 'Luffy' },
    tenente: { name: 'Zoro' },
    medium: { name: 'Brook' },
    gufo: { name: 'Mihawk' },
    burattinaio: { name: 'Doflamingo' },
    pettegola: { name: 'Nami' },
    fantasma: { name: 'Perona' },
    guaritrice: { name: 'Nico Robin' },
    cupido: { name: 'Boa Hancock' },
    criceto: { name: 'Chopper' },
    scemo: { name: 'Buggy' },
    indemoniato: { name: 'Crocodile' },
    truccavoti: { name: 'Trafalgar Law' },
    mitomane: { name: 'Mr. 2 Bon Clay' },
    cittadino: { name: 'Usopp' },
  },
  words: { cittadino: 'marinaio', cittadini: 'marinai' },
  lines: {
    night: [
      'Cala il buio sulla {borgo}. Tutti in branda: chiudete gli occhi.',
      'Spegnete le lanterne: si dorme. Occhi chiusi.',
      'Il mare è nero e qualcuno affila il coltello. Chiudete gli occhi.',
      'Contate i coltelli prima di dormire, e ricontateli domani. Chiudete gli occhi.',
      'Otto rintocchi di campana. Chiudete gli occhi.',
    ],
    death: [
      'Alba sul mare. Stanotte ci ha lasciato {x}.',
      'Un’amaca vuota sottocoperta: stanotte ci ha lasciato {x}.',
      'Un tonfo in acqua, poi più niente: stanotte ci ha lasciato {x}.',
      'Giù il cappello, marinai: stanotte ci ha lasciato {x}.',
      'Una razione di rum in più per tutti, purtroppo. Stanotte ci ha lasciato {x}.',
    ],
    two: [
      'Alba sul mare. Stanotte ci hanno lasciato {x}.',
      'Due posti vuoti a bordo: stanotte ci hanno lasciato {x}.',
    ],
    none: [
      'Alba sul mare. Stanotte non ci ha lasciato nessuno.',
      'All’appello rispondono tutti: stanotte non ci ha lasciato nessuno.',
      'Gli squali restano a digiuno: stanotte non ci ha lasciato nessuno.',
      'Nessun tonfo, nessun urlo, solo qualcuno che russa. Stanotte non ci ha lasciato nessuno.',
    ],
    eliminated: [
      'L’equipaggio ha eliminato {x}.',
      'Fuori la passerella: la ciurma ha scelto {x}.',
      'Per {x} un giro sull’asse, e buon bagno.',
      'La legge del mare è chiara: fuori bordo {x}.',
      'Il timoniere aveva altri sospetti, ma se li tiene. L’equipaggio ha eliminato {x}.',
    ],
    nobody: ['Oggi restano tutti.', 'La passerella resta asciutta: oggi restano tutti.'],
    tie: [
      'Parità anche al ballottaggio: oggi restano tutti.',
      'I marinai litigano, e la bussola gira a vuoto: parità, oggi restano tutti.',
    ],
    winWolves: ['Bandiera nuova sulla nave: comandano i lupi.', 'La nave cambia rotta, e il tesoro cambia mani.'],
    winVillage: ['L’ultimo lupo è in pasto agli squali: rum per tutti!', 'La nave torna in rotta, con tutta la ciurma fedele.'],
    winSolo: ['Nella nebbia la nave ha un nuovo capitano: il criceto mannaro.', 'Il tesoro cambia padrone: se lo tiene il criceto mannaro.'],
  },
  story: {
    intro: 'Dal diario di bordo della {borgo}: {n} anime a bordo, un tesoro nella stiva e dei lupi nascosti nella ciurma ({lupi} in tutto).',
    endings: {
      scemo: 'A {borgo} è spuntata l’alba. Vince lo scemo del villaggio.',
      lupi: 'I lupi furono tanti quanti gli altri, e la {borgo} cambiò bandiera. Vincono i lupi.',
      villaggio: 'L’ultimo lupo finì in mare e la {borgo} riprese la rotta. Vince il villaggio.',
      criceto: 'Ciurma e lupi si scannarono per l’oro, ma sulla {borgo} comandava già un altro. Vince il criceto mannaro.',
    },
    revealWolf: 'Sotto la benda, un occhio giallo: era un lupo!',
    lines: {
      braccia: ['I lupi rimasero in branda: nessuno sbranato, ma le monete della ciurma sparirono.'],
      ucciso: [
        'Una lama nel buio e un tonfo in mare: addio {x}.',
        '{x} salì in coperta a guardare le stelle. Non era l’unica anima sveglia.',
        'All’alba l’amaca di {x} dondolava vuota.',
      ],
      salvatoTenente: ['I lupi scesero da {x}, ma il tenente sedeva lì accanto con la pistola carica.', 'Il tenente vegliava sull’amaca di {x}: coltelli di nuovo nel fodero.'],
      salvatoScudo: ['La lama cercò {x}, ma trovò la corazza comprata con le monete.'],
      trasformato: ['Un patto di sangue sottocoperta: {x}, il lupetto, passò con i lupi.'],
      zittito: ['Un nodo ben stretto sulla bocca di {x}: il giorno dopo, silenzio.', 'I lupi avvertirono {x}: una parola e finisci in mare.'],
      traccia: ['I lupi nascosero un coltello insanguinato nella sacca di {x}.'],
      visioneLupo: ['Il veggente girò una carta per {x}: il Lupo.', 'Le carte del veggente su {x} non mentivano: zanne.'],
      visioneTraccia: ['Il veggente girò il Lupo per {x}… ma qualcuno aveva truccato il mazzo.'],
      visioneNo: ['Il veggente girò una carta per {x}: mare calmo.', 'Le carte del veggente su {x} parlavano di lealtà.'],
      fiutato: ['I marinai videro giusto su {x}: una moneta nella cassa della ciurma.'],
      diviso: ['Ogni marinaio accusava il vicino di branda: la ciurma era divisa.'],
      doppioVoto: ['La ciurma spese le monete: la voce di {x} valse il doppio.'],
      scudo: ['Con le monete la ciurma comprò una corazza per {x}.'],
      rimanda: ['Le monete tornarono nel forziere.'],
      eliminato: ['La passerella scricchiolò sotto i piedi di {x}. Poi, il tuffo.', 'La ciurma puntò gli uncini su {x}: fuori bordo.', 'Pollice verso per {x}, e gli squali applaudirono.'],
      salviParita: ['Parità anche al ballottaggio: la passerella rimase vuota.'],
      salvi: ['Quel giorno nessuno finì fuori bordo.'],
      gufo: ['Il gufo ripeté per tutta la notte lo stesso nome: {x}.'],
      pelliccia: ['I lupi affondarono la lama in {x}, e la lama si piegò: era il criceto mannaro.'],
      smascherato: ['Il veggente girò la carta del Teschio per {x}: il criceto mannaro finì negli abissi.'],
      quieta: ['Bonaccia. Solo lo scricchiolio del legno.', 'Notte di mare piatto: troppo piatto.'],
    },
  },
};

export const UNIVERSES: Record<UniverseId, Universe> = { classico, harrypotter, pirati };
export const UNIVERSE_IDS = Object.keys(UNIVERSES) as UniverseId[];

/** Accetta anche valori assenti o sconosciuti (partite e backup vecchi): valgono "classico". */
export function universeOf(id: unknown): Universe {
  return typeof id === 'string' && Object.hasOwn(UNIVERSES, id) ? UNIVERSES[id as UniverseId] : classico;
}

export const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Un testo con i nomi che i ruoli hanno nell'universo: in Harry Potter «La pettegola» diventa «Il pettegolo», nel villaggio il cittadino è un contadino, tra i pirati un marinaio.
 * Va usato prima di inserire i nomi di chi gioca, perché qualcuno potrebbe chiamarsi come un ruolo.
 */
export function inUniverse(id: unknown, text: string): string {
  const { words } = universeOf(id);
  if (!words) return text;
  const known = new RegExp(`(?<!\\p{L})(?:${Object.keys(words).join('|')})(?!\\p{L})`, 'giu');
  return text.replace(known, (m) => {
    const word = words[m.toLowerCase()];
    return m[0] === m[0].toLowerCase() ? word : capital(word);
  });
}

/** Il ruolo con il nome che ha nell'universo, da solo e con l'articolo. */
export const onCard = (id: unknown, role: Role): Pick<CastMember, 'name' | 'the'> => ({
  name: inUniverse(id, CAST[role].name),
  the: inUniverse(id, CAST[role].the),
});

/** Ruoli al femminile: «è morta», «chiamata per copertura». */
export const isFeminine = (id: unknown, role: Role): boolean => onCard(id, role).the.startsWith('la ');

/**
 * Come il narratore chiama ogni ruolo: con il ruolo e mai con il personaggio, in tutti gli universi,
 * così al buio nessuno deve ricordarsi chi è il suo personaggio.
 */
const CALLED: Record<Role, { the: string; call: string }> = {
  lupo: { the: 'i lupi', call: 'lupi' },
  veggente: { the: 'il veggente', call: 'veggente' },
  lupetto: { the: 'il lupetto', call: 'lupetto' },
  tenente: { the: 'il tenente', call: 'tenente' },
  medium: { the: 'il medium', call: 'medium' },
  gufo: { the: 'il gufo', call: 'gufo' },
  burattinaio: { the: 'il burattinaio', call: 'burattinaio' },
  pettegola: { the: 'la pettegola', call: 'pettegola' },
  fantasma: { the: 'il fantasma', call: 'fantasma' },
  guaritrice: { the: 'la guaritrice', call: 'guaritrice' },
  cupido: { the: 'Cupido', call: 'Cupido' },
  scemo: { the: 'lo scemo del villaggio', call: 'scemo del villaggio' },
  indemoniato: { the: 'l’indemoniato', call: 'indemoniato' },
  truccavoti: { the: 'il truccavoti', call: 'truccavoti' },
  mitomane: { the: 'il mitomane', call: 'mitomane' },
  criceto: { the: 'il criceto mannaro', call: 'criceto mannaro' },
  cittadino: { the: 'i cittadini', call: 'cittadini' },
};

/** `many`: i fantasmi in partita sono più d'uno. I lupi si chiamano sempre al plurale. */
export const roleCall = (role: Role, many = false): string => (many && role === 'fantasma' ? 'fantasmi' : CALLED[role].call);

/** "Si sveglia il veggente", "Si svegliano i lupi". */
export function wakeTitle(role: Role, many = false): string {
  if (many && role === 'fantasma') return 'Si svegliano i fantasmi';
  return `${role === 'lupo' ? 'Si svegliano' : 'Si sveglia'} ${CALLED[role].the}`;
}

const QUESTION: Partial<Record<Role, string>> = {
  lupo: ', chi volete uccidere?',
  tenente: ', chi vuoi proteggere?',
  lupetto: '.',
  veggente: ', di chi vuoi sapere?',
  gufo: ', chi vuoi mandare al ballottaggio?',
  burattinaio: ', a chi tocca la penitenza?',
  pettegola: ', di chi vuoi sparlare?',
  fantasma: ', chi vuoi spaventare?',
  guaritrice: ', chi vuoi riportare in vita?',
  cupido: ', vuoi scoccare le tue frecce?',
  truccavoti: ', vuoi scambiare i voti di qualcuno?',
};

/** La chiamata notturna del narratore per un ruolo. */
export function wakeCall(role: Role, many = false): string {
  const question = many && role === 'fantasma' ? ', chi volete spaventare?' : QUESTION[role];
  return `Buongiorno ${roleCall(role, many)}${question ?? '.'}`;
}

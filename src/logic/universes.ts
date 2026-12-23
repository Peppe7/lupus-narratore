import type { Role, Team } from './types';

/**
 * Universi: cambiano luoghi, illustrazioni e frasi. Ruoli, regole, poteri e frasi-segnale delle
 * monete restano identici in tutti gli universi.
 */
export type UniverseId = 'classico' | 'grecia' | 'harrypotter' | 'pirati' | 'giganti';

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
  endings: Record<Team, string>;
  lines: Record<string, readonly string[]>;
  /** Cosa si scopre quando viene eliminato un lupo. */
  revealWolf: string;
}

export interface Universe {
  id: UniverseId;
  name: string;
  tagline: string;
  /** Nomi possibili del luogo della partita. */
  places: readonly string[];
  /** Chi interpreta ogni ruolo sulle carte. Il narratore continua a chiamare i ruoli di gioco. */
  characters?: Record<Role, Pick<CastMember, 'name' | 'who'>>;
  /** Assenti per l'universo classico, che usa quelle di flavor.ts e story.ts. */
  lines?: UniverseLines;
  story?: UniverseStory;
}

/** I ruoli si chiamano allo stesso modo in tutti gli universi. */
export const CAST: Record<Role, CastMember> = {
  lupo: { name: 'Lupo', the: 'i lupi', who: 'Di giorno cittadino, di notte belva.' },
  veggente: { name: 'Veggente', the: 'il veggente', who: 'Nella sfera vede chi nasconde le zanne.' },
  lupetto: { name: 'Lupetto', the: 'il lupetto', who: 'Sta con il villaggio, finché non lo mordono.' },
  tenente: { name: 'Tenente', the: 'il tenente', who: 'Monta la guardia davanti a una porta diversa ogni notte.' },
  medium: { name: 'Medium', the: 'il medium', who: 'Parla con chi è uscito di scena, e ne conosce il segreto.' },
  gufo: { name: 'Gufo', the: 'il gufo', who: 'Quando fissa qualcuno, il villaggio se ne accorge.' },
  guaritrice: { name: 'Guaritrice', the: 'la guaritrice', who: 'Conosce tutti in paese, anche la strada per tornare dai morti.' },
  criceto: { name: 'Criceto mannaro', the: 'il criceto mannaro', who: 'Piccolo, morbido e più duro delle zanne.' },
  indemoniato: { name: 'Indemoniato', the: 'l’indemoniato', who: 'Umano fuori, ma dentro ulula per i lupi.' },
  mitomane: { name: 'Mitomane', the: 'il mitomane', who: 'Vuole essere qualcun altro, e una volta ci riesce.' },
  cittadino: { name: 'Cittadino', the: 'un cittadino', who: 'Nessun potere, ma un ottimo fiuto.' },
};

export const FOE = 'un lupo';

export const WIN: Record<Team, string> = {
  lupi: 'Vincono i lupi',
  villaggio: 'Vince il villaggio',
  criceto: 'Vince il criceto mannaro',
};

const classico: Universe = {
  id: 'classico',
  name: 'Villaggio',
  tagline: 'Lupi e cittadini, il gioco di sempre',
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
};

const grecia: Universe = {
  id: 'grecia',
  name: 'Mitologia greca',
  tagline: 'Templi, oracoli e lupi tra le colonne',
  places: ['Licosura', 'Argo', 'Micene', 'Tebe', 'Corinto', 'Tirinto', 'Tegea', 'Mantinea'],
  lines: {
    night: [
      'Il carro di Elio è tramontato su {borgo}. Chiudete gli occhi.',
      'La Notte stende il suo velo sulla città. Occhi chiusi.',
      'Le fiaccole del tempio si spengono. Chiudete gli occhi.',
      'Selene guarda dall’alto, e non è la sola. Chiudete gli occhi.',
      'Morfeo passa di casa in casa, e qualcuno gli chiude la porta in faccia. Chiudete gli occhi.',
    ],
    death: [
      'Aurora si alza sulla città. Stanotte ci ha lasciato {x}.',
      'Caronte ha avuto un passeggero: stanotte ci ha lasciato {x}.',
      'Le Moire hanno tagliato un filo: stanotte ci ha lasciato {x}.',
      'Una moneta per il traghettatore: stanotte ci ha lasciato {x}.',
      'Gli dèi hanno giocato a dadi, e hanno perso loro. Stanotte ci ha lasciato {x}.',
    ],
    two: [
      'Aurora si alza sulla città. Stanotte ci hanno lasciato {x}.',
      'La barca di Caronte era affollata: stanotte ci hanno lasciato {x}.',
    ],
    none: [
      'Aurora si alza sulla città. Stanotte non ci ha lasciato nessuno.',
      'Caronte ha remato a vuoto: stanotte non ci ha lasciato nessuno.',
      'Le Moire hanno riposto le forbici: stanotte non ci ha lasciato nessuno.',
      'Ade aspettava ospiti, ma non si è visto nessuno. Stanotte non ci ha lasciato nessuno.',
    ],
    eliminated: [
      'L’assemblea ha eliminato {x}.',
      'I cocci sono stati contati: ostracismo per {x}.',
      'L’agorà ha parlato: fuori {x}.',
      'L’assemblea ha parlato: fuori {x}.',
      'Che la storia vi giudichi con clemenza. L’assemblea ha eliminato {x}.',
    ],
    nobody: ['Oggi restano tutti.', 'L’agorà si svuota senza condanne: oggi restano tutti.'],
    tie: [
      'Parità anche al ballottaggio: oggi restano tutti.',
      'La bilancia di Temi resta in equilibrio: parità, oggi restano tutti.',
    ],
    winWolves: ['Il banchetto dei lupi è servito: la città è caduta.', 'Nei templi adesso si ulula.'],
    winVillage: ['Zeus sorride: i lupi sono finiti.', 'Vino e corone d’alloro: la città è salva.'],
    winSolo: ['Tra i due litiganti vince il terzo: la città è del criceto mannaro.', 'Nemmeno gli dèi ci avevano pensato: il criceto mannaro si prende la città.'],
  },
  story: {
    intro: 'Cantami, o Musa, di {n} abitanti di {borgo} e dell’inganno che li divise: tra loro, sotto forma umana, si nascondevano i lupi ({lupi} in tutto).',
    endings: {
      lupi: 'Alla fine i lupi erano tanti quanti gli altri, e {borgo} divenne la sala del loro banchetto. Vincono i lupi.',
      villaggio: 'Caduto l’ultimo lupo, {borgo} offrì sacrifici agli dèi e tornò a dormire. Vince il villaggio.',
      criceto: 'Lupi e villaggio si combatterono fino all’ultimo, ma il trionfo a {borgo} fu di un altro. Vince il criceto mannaro.',
    },
    revealWolf: 'Sotto la tunica: un lupo!',
    lines: {
      braccia: ['I lupi lasciarono vuota la tavola: nessuno sbranato, ma le monete della città sparirono.'],
      ucciso: [
        'Il banchetto dei lupi reclamò {x}: Caronte tese la mano per l’obolo.',
        'Le Moire tagliarono il filo di {x}, e i lupi fecero il resto.',
        'All’alba, della casa di {x} restava una lampada accesa e nessuno dentro.',
      ],
      salvatoTenente: ['I lupi assalirono {x}, ma trovarono lo scudo del tenente.', 'Il tenente vegliava su {x}: le zanne si spuntarono sul bronzo.'],
      salvatoScudo: ['I lupi assalirono {x}, ma lo scudo pagato dalla città resse.'],
      trasformato: ['Il morso risvegliò il sangue antico: {x}, il lupetto, ululò con il branco.'],
      zittito: ['I lupi rubarono la voce a {x}: come Eco, ma senza neppure l’eco.', 'Il giorno seguente {x} rimase in silenzio come una statua.'],
      traccia: ['I lupi sparsero ciuffi di pelo davanti alla casa di {x}.'],
      visioneLupo: ['Il veggente vide {x} in una visione, e la visione aveva zanne.', 'Apollo mostrò al veggente il vero volto di {x}: un lupo!'],
      visioneTraccia: ['Il veggente vide zanne su {x}… ma era un inganno dei lupi.'],
      visioneNo: ['Il veggente interrogò il dio su {x}: nessun lupo nella visione.', 'Il fumo dell’oracolo su {x} restò bianco.'],
      fiutato: ['I cittadini riconobbero il lupo in {x}, e la città guadagnò una moneta.'],
      diviso: ['Ogni cittadino indicava un nome diverso: la città era divisa.'],
      doppioVoto: ['La città spese le monete: a {x} due cocci invece di uno.'],
      scudo: ['Con le monete la città fece forgiare uno scudo per {x}.'],
      rimanda: ['Le monete restarono nel tesoro del tempio.'],
      eliminato: ['I cocci portavano quasi tutti lo stesso nome: {x}.', 'L’agorà si levò contro {x}, e nessun dio intervenne.', 'Per {x} fu l’ostracismo.'],
      salviParita: ['Cocci in parità anche al ballottaggio: nessuno lasciò la città.'],
      salvi: ['Quel giorno l’assemblea non condannò nessuno.'],
      gufo: ['Il gufo si posò sul tetto di {x}.'],
      pelliccia: ['I lupi si avventarono su {x} e si trovarono davanti il criceto mannaro: fuga generale.'],
      smascherato: ['Il veggente guardò {x}: il criceto mannaro, svelato, non vide l’alba.'],
      quieta: ['Solo cicale, tutta la notte.', 'Notte calma: perfino gli dèi dormivano.'],
    },
  },
};

const harrypotter: Universe = {
  id: 'harrypotter',
  name: 'Harry Potter',
  tagline: 'Maghi, bacchette e lupi nel castello',
  places: ['Hogwarts', 'Hogsmeade', 'Diagon Alley', 'Godric’s Hollow', 'Little Hangleton', 'Azkaban'],
  characters: {
    lupo: { name: 'Lord Voldemort', who: 'Di giorno si confonde tra gli altri, di notte va a caccia.' },
    veggente: { name: 'Harry Potter', who: 'Nell’acqua del bacile vede chi nasconde le zanne.' },
    lupetto: { name: 'Remus Lupin', who: 'Sta con il villaggio, finché non lo mordono.' },
    tenente: { name: 'Albus Silente', who: 'Ogni notte alza uno scudo davanti a una porta diversa.' },
    medium: { name: 'Severus Piton', who: 'Parla con chi è uscito di scena, e ne conosce il segreto.' },
    gufo: { name: 'Edvige', who: 'Consegna un nome a notte, e la mattina lo leggono tutti.' },
    guaritrice: { name: 'Hermione Granger', who: 'Gira la clessidra, e chi era perduto torna indietro.' },
    criceto: { name: 'Peter Minus (Codaliscia)', who: 'Piccolo, ben nascosto e più duro delle zanne.' },
    indemoniato: { name: 'Draco Malfoy', who: 'Siede con gli altri, ma sta dalla parte dei lupi.' },
    mitomane: { name: 'Ron Weasley', who: 'Vuole essere qualcun altro, e una volta ci riesce.' },
    cittadino: { name: 'Neville Paciock', who: 'Nessun potere, ma il coraggio di alzare la mano.' },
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
      fiutato: ['I cittadini puntarono la bacchetta su {x}, e avevano ragione: una moneta per il castello.'],
      diviso: ['Ogni cittadino puntava la bacchetta su qualcun altro: il castello era diviso.'],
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

/** L'id resta `pirati`, il nome di prima: lo usano partite salvate, storico, backup e stanze aperte. */
const pirati: Universe = {
  id: 'pirati',
  name: 'One Piece',
  tagline: 'Frutti del Diavolo e lupi nella ciurma',
  places: ['Alabasta', 'Skypiea', 'Water Seven', 'Thriller Bark', 'Dressrosa', 'Wano'],
  characters: {
    lupo: { name: 'Barbanera', who: 'Di giorno ride con la ciurma, di notte va a caccia.' },
    veggente: { name: 'Sanji', who: 'Nelle carte vede chi nasconde le zanne.' },
    lupetto: { name: 'Monkey D. Rufy', who: 'Sta con il villaggio, finché non lo mordono.' },
    tenente: { name: 'Roronoa Zoro', who: 'Tre spade, e una porta diversa da difendere ogni notte.' },
    medium: { name: 'Brook', who: 'Parla con chi è uscito di scena, e ne conosce il segreto.' },
    gufo: { name: 'Dracule Mihawk', who: 'Quando fissa qualcuno, il mattino dopo lo sanno tutti.' },
    guaritrice: { name: 'Dottoressa Kureha', who: 'Ha una cura per tutto, perfino per chi non c’è più.' },
    criceto: { name: 'Tony Tony Chopper', who: 'Piccolo, morbido e più duro delle zanne.' },
    indemoniato: { name: 'Rob Lucci', who: 'Siede con gli altri, ma sta dalla parte dei lupi.' },
    mitomane: { name: 'Buggy il Clown', who: 'Vuole essere qualcun altro, e una volta ci riesce.' },
    cittadino: { name: 'Usopp', who: 'Nessun potere, ma un gran fiuto per i guai.' },
  },
  lines: {
    night: [
      'Cala il buio su {borgo}. Tutti in branda: chiudete gli occhi.',
      'Vele ammainate, lanterne spente. Occhi chiusi.',
      'Il Log Pose punta dritto verso il buio. Chiudete gli occhi.',
      'Contate i manifesti da ricercato, e domani ricontateli. Chiudete gli occhi.',
      'Qualcuno ha mangiato un Frutto del Diavolo, e stanotte ha ancora fame. Chiudete gli occhi.',
    ],
    death: [
      'Alba sulla Rotta Maggiore. Stanotte ci ha lasciato {x}.',
      'Un’amaca vuota sottocoperta: stanotte ci ha lasciato {x}.',
      'Un manifesto strappato dall’albero maestro: stanotte ci ha lasciato {x}.',
      'Un cappello di paglia galleggia nel porto: stanotte ci ha lasciato {x}.',
      'A colazione è avanzata della carne, e non era mai successo. Stanotte ci ha lasciato {x}.',
    ],
    two: [
      'Alba sulla Rotta Maggiore. Stanotte ci hanno lasciato {x}.',
      'Due posti vuoti a bordo: stanotte ci hanno lasciato {x}.',
    ],
    none: [
      'Alba sulla Rotta Maggiore. Stanotte non ci ha lasciato nessuno.',
      'All’appello rispondono tutti: stanotte non ci ha lasciato nessuno.',
      'I mostri marini restano a digiuno: stanotte non ci ha lasciato nessuno.',
      'La dispensa è vuota, ma la ciurma è al completo. Stanotte non ci ha lasciato nessuno.',
    ],
    eliminated: [
      'La ciurma ha eliminato {x}.',
      'Taglia fissata e ciurma d’accordo: fuori {x}.',
      'Per {x} un giro sull’asse, e buon bagno.',
      'La Marina ringrazia per la consegna: fuori {x}.',
      'Una scialuppa, due remi e nessun Log Pose. La ciurma ha eliminato {x}.',
    ],
    nobody: ['Oggi restano tutti.', 'Nessuna taglia da riscuotere: oggi restano tutti.'],
    tie: [
      'Parità anche al ballottaggio: oggi restano tutti.',
      'La ciurma litiga, e il Log Pose gira a vuoto: parità, oggi restano tutti.',
    ],
    winWolves: ['Bandiera nuova sulla nave: comandano i lupi.', 'La nave cambia rotta, e il grande tesoro va ai lupi.'],
    winVillage: ['L’ultimo lupo è in mare: banchetto per tutta la ciurma!', 'La nave riprende la Rotta Maggiore, con tutta la ciurma fedele.'],
    winSolo: ['Nella nebbia la nave ha un nuovo capitano: il criceto mannaro.', 'Ciurma e lupi cercavano il grande tesoro, ma lo ha trovato il criceto mannaro.'],
  },
  story: {
    intro: 'Dal diario di bordo, scalo a {borgo}: {n} pirati sotto la stessa bandiera, e dei lupi nascosti nella ciurma ({lupi} in tutto).',
    endings: {
      lupi: 'I lupi furono tanti quanti gli altri, e da {borgo} la nave ripartì con un’altra bandiera. Vincono i lupi.',
      villaggio: 'L’ultimo lupo finì in mare, e a {borgo} si fece festa fino all’alba. Vince il villaggio.',
      criceto: 'Ciurma e lupi si batterono per il grande tesoro, ma da {borgo} qualcuno lo aveva già portato via. Vince il criceto mannaro.',
    },
    revealWolf: 'Sotto il mantello, pelo e zanne: era un lupo!',
    lines: {
      braccia: ['I lupi rimasero in branda: nessuno sbranato, ma le monete della ciurma sparirono.'],
      ucciso: [
        'Una lama nel buio e un tonfo in mare: addio {x}.',
        '{x} scese in cambusa per uno spuntino. Non era l’unica bocca affamata.',
        'All’alba l’amaca di {x} dondolava vuota.',
      ],
      salvatoTenente: ['I lupi scesero da {x}, ma davanti all’amaca c’era il tenente con tre spade sguainate.', 'Il tenente vegliava su {x}: bastò la sua Ambizione, e i lupi abbassarono le orecchie.'],
      salvatoScudo: ['La lama cercò {x}, ma trovò la corazza comprata con le monete.'],
      trasformato: ['Un morso al Frutto del Diavolo sbagliato: {x}, il lupetto, passò con i lupi.'],
      zittito: ['Un nodo ben stretto sulla bocca di {x}: il giorno dopo, silenzio.', 'Il lumacofono di {x} rimase muto per un giorno intero.'],
      traccia: ['I lupi appesero in giro un falso manifesto da ricercato con la faccia di {x}.'],
      visioneLupo: ['Il veggente girò una carta per {x}: il Lupo.', 'Le carte del veggente su {x} non mentivano: zanne.'],
      visioneTraccia: ['Il veggente girò il Lupo per {x}… ma qualcuno aveva truccato il mazzo.'],
      visioneNo: ['Il veggente girò una carta per {x}: mare calmo.', 'Le carte del veggente su {x} parlavano di lealtà.'],
      fiutato: ['I cittadini videro giusto su {x}: una moneta nella cassa della ciurma.'],
      diviso: ['Ogni cittadino accusava il vicino di branda: la ciurma era divisa.'],
      doppioVoto: ['La ciurma spese le monete: la voce di {x} valse il doppio.'],
      scudo: ['Con le monete la ciurma comprò una corazza per {x}.'],
      rimanda: ['Le monete tornarono nel forziere.'],
      eliminato: ['La passerella scricchiolò sotto i piedi di {x}. Poi, il tuffo.', 'La ciurma mise una taglia su {x}, e la Marina venne a riscuotere.', '{x} ebbe una scialuppa, due remi e nessun Log Pose.'],
      salviParita: ['Parità anche al ballottaggio: la passerella rimase vuota.'],
      salvi: ['Quel giorno nessuno finì fuori bordo.'],
      gufo: ['Il gufo fissò {x} per tutta la notte, e all’alba il nome era su tutti i giornali.'],
      pelliccia: ['I lupi affondarono la lama in {x}, e la lama si piegò: era il criceto mannaro.'],
      smascherato: ['Il veggente girò la carta del Teschio per {x}: il criceto mannaro finì negli abissi.'],
      quieta: ['Bonaccia. Solo lo scricchiolio del legno.', 'Notte tranquilla: si sentiva soltanto la ciurma russare.'],
    },
  },
};

const giganti: Universe = {
  id: 'giganti',
  name: 'Giganti',
  tagline: 'Una rocca tra le nevi e i lupi alle porte',
  places: ['Roccagelida', 'Pietraguardia', 'Forte Ventoso', 'Cimanera', 'Altogelo', 'Ponte del Tuono'],
  lines: {
    night: [
      'La bufera chiude i passi di {borgo}. Chiudete gli occhi.',
      'I fuochi della rocca si abbassano. Occhi chiusi.',
      'La montagna trema, o forse respira. Chiudete gli occhi.',
      'Tenete la spada vicina e il vicino lontano. Chiudete gli occhi.',
      'Sprangate i portoni. Chiudete gli occhi: ogni passo si sente.',
    ],
    death: [
      'Il corno suona l’alba sulla rocca. Stanotte ci ha lasciato {x}.',
      'Impronte enormi nella neve: stanotte ci ha lasciato {x}.',
      'Un tetto sfondato e nessuno dentro: stanotte ci ha lasciato {x}.',
      'Accendete una pira: stanotte ci ha lasciato {x}.',
      'Le sentinelle non hanno visto niente, e questo è il problema. Stanotte ci ha lasciato {x}.',
    ],
    two: [
      'Il corno suona l’alba sulla rocca. Stanotte ci hanno lasciato {x}.',
      'Due pire da accendere: stanotte ci hanno lasciato {x}.',
    ],
    none: [
      'Il corno suona l’alba sulla rocca. Stanotte non ci ha lasciato nessuno.',
      'Solo neve intatta davanti alle porte: stanotte non ci ha lasciato nessuno.',
      'La rocca ha retto: stanotte non ci ha lasciato nessuno.',
      'Il freddo ha tenuto a casa anche i mostri. Stanotte non ci ha lasciato nessuno.',
    ],
    eliminated: [
      'La rocca ha eliminato {x}.',
      'Il portone si apre sulla bufera: fuori {x}.',
      'Il consiglio della rocca ha deciso: fuori {x}.',
      'Fuori nevica, e non è una bella serata per camminare. La rocca ha eliminato {x}.',
      'Scudi battuti a terra, sentenza data: la rocca ha eliminato {x}.',
    ],
    nobody: ['Oggi restano tutti.', 'Il portone resta chiuso: oggi restano tutti.'],
    tie: [
      'Parità anche al ballottaggio: oggi restano tutti.',
      'Il consiglio si spezza in due come il ghiaccio: parità, oggi restano tutti.',
    ],
    winWolves: ['Della rocca resta una pietraia. E la pietraia ulula.', 'I lupi si prendono la rocca, e i corni tacciono.'],
    winVillage: ['L’ultimo lupo è sotto la neve: la rocca è salva.', 'Corni e idromele: la terra ha smesso di tremare.'],
    winSolo: ['Lupi e villaggio a terra: sotto il ponte ride il criceto mannaro.', 'Il pedaggio adesso si paga al criceto mannaro: la rocca è sua.'],
  },
  story: {
    intro: 'Così raccontano i vecchi di {borgo}: erano in {n} dietro le mura, quell’inverno, e qualcuno aveva il cuore di un lupo ({lupi} in tutto).',
    endings: {
      lupi: 'I lupi furono tanti quanti gli altri, il portone si aprì e {borgo} crollò. Vincono i lupi.',
      villaggio: 'L’ultimo lupo sparì nella bufera e su {borgo} smise di nevicare. Vince il villaggio.',
      criceto: 'Lupi e villaggio si sfinirono a vicenda, e dal ponte di {borgo} uscì qualcun altro. Vince il criceto mannaro.',
    },
    revealWolf: 'Il mantello si aprì, e sotto c’erano zanne: un lupo!',
    lines: {
      braccia: ['I lupi restarono immobili come montagne: nessuno sbranato, ma le monete della rocca sparirono.'],
      ucciso: [
        'Una zampa enorme sfondò la porta di {x}.',
        '{x} scambiò due occhi gialli per due lanterne. Fu l’ultimo errore.',
        'Al mattino, dove dormiva {x}, c’era un’impronta profonda un metro.',
      ],
      salvatoTenente: ['La zampa dei lupi calò su {x}, ma sotto c’era lo scudo del tenente.', 'Il tenente piantò i piedi davanti alla porta di {x}, e la porta resse.'],
      salvatoScudo: ['La zampa calò su {x}, ma lo scudo comprato con le monete resse.'],
      trasformato: ['Il branco chiamò, e {x}, il lupetto, rispose con un ululato.'],
      zittito: ['Il gelo dei lupi chiuse la gola a {x} per un giorno.', 'Il giorno dopo le parole di {x} erano congelate.'],
      traccia: ['I lupi lasciarono ciuffi di pelo sulla soglia di {x}.'],
      visioneLupo: ['Le rune del veggente cadute per {x} pesavano come macigni: un lupo!', 'Il veggente sentì il lupo sotto la pelle di {x}.'],
      visioneTraccia: ['Le rune del veggente gridarono «lupo» su {x}… ma quel pelo era una messinscena.'],
      visioneNo: ['Il veggente lanciò le rune per {x}: carne e ossa, nient’altro.', 'Le rune del veggente su {x} caddero leggere.'],
      fiutato: ['I cittadini misurarono le impronte di {x}: troppo grandi. Una moneta per la rocca.'],
      diviso: ['Ogni cittadino seguiva impronte diverse: la rocca era divisa.'],
      doppioVoto: ['La rocca spese le monete: il pugno di {x} sul tavolo valse doppio.'],
      scudo: ['Con le monete la rocca forgiò uno scudo per {x}.'],
      rimanda: ['Le monete restarono sotto il ghiaccio.'],
      eliminato: ['Il portone si aprì sulla bufera, e {x} dovette attraversarlo.', 'Il consiglio batté gli scudi: condanna per {x}.', 'Tutti gli sguardi della sala finirono su {x}.'],
      salviParita: ['Parità anche al ballottaggio: il portone rimase chiuso.'],
      salvi: ['Quel giorno la rocca non cacciò nessuno.'],
      gufo: ['Il gufo girò tre volte sul tetto di {x}.'],
      pelliccia: ['I lupi azzannarono {x} e si scheggiarono i denti: era il criceto mannaro.'],
      smascherato: ['Le rune del veggente svelarono {x}: il criceto mannaro non vide l’alba.'],
      quieta: ['Solo il vento, tutta la notte.', 'La montagna dormì. O fece finta.'],
    },
  },
};

export const UNIVERSES: Record<UniverseId, Universe> = { classico, grecia, harrypotter, pirati, giganti };
export const UNIVERSE_IDS = Object.keys(UNIVERSES) as UniverseId[];

/** Accetta anche valori assenti o sconosciuti (partite e backup vecchi): valgono "classico". */
export function universeOf(id: unknown): Universe {
  return typeof id === 'string' && Object.hasOwn(UNIVERSES, id) ? UNIVERSES[id as UniverseId] : classico;
}

export const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Come il narratore chiama ogni ruolo: sempre con il ruolo di gioco, in tutti gli universi,
 * così al buio nessuno deve ricordarsi chi è il suo personaggio.
 */
const CALLED: Record<Role, { the: string; call: string }> = {
  lupo: { the: 'i lupi', call: 'lupi' },
  veggente: { the: 'il veggente', call: 'veggente' },
  lupetto: { the: 'il lupetto', call: 'lupetto' },
  tenente: { the: 'il tenente', call: 'tenente' },
  medium: { the: 'il medium', call: 'medium' },
  gufo: { the: 'il gufo', call: 'gufo' },
  guaritrice: { the: 'la guaritrice', call: 'guaritrice' },
  indemoniato: { the: 'l’indemoniato', call: 'indemoniato' },
  mitomane: { the: 'il mitomane', call: 'mitomane' },
  criceto: { the: 'il criceto mannaro', call: 'criceto mannaro' },
  cittadino: { the: 'i cittadini', call: 'cittadini' },
};

export const roleCall = (role: Role): string => CALLED[role].call;

/** "Si sveglia il veggente", "Si svegliano i lupi". */
export function wakeTitle(role: Role): string {
  return `${role === 'lupo' ? 'Si svegliano' : 'Si sveglia'} ${CALLED[role].the}`;
}

const QUESTION: Partial<Record<Role, string>> = {
  lupo: ', chi volete uccidere?',
  tenente: ', chi vuoi proteggere?',
  lupetto: '.',
  veggente: ', di chi vuoi sapere?',
  gufo: ', chi vuoi mandare al ballottaggio?',
  guaritrice: ', chi vuoi riportare in vita?',
};

/** La chiamata notturna del narratore per un ruolo. */
export function wakeCall(role: Role): string {
  return `Buongiorno ${roleCall(role)}${QUESTION[role] ?? '.'}`;
}

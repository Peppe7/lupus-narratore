import type { Role, Team } from './types';

/**
 * Universi: cambiano luoghi, illustrazioni e frasi. Ruoli, regole, poteri e frasi-segnale delle
 * monete restano identici in tutti gli universi.
 */
export type UniverseId = 'classico' | 'grecia' | 'fiaba' | 'pirati' | 'giganti';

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
  puttana: { name: 'Puttana', the: 'la puttana', who: 'Conosce tutti in paese, anche la strada per tornare dai morti.' },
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
      'La Notte stende il suo velo su {borgo}. Occhi chiusi.',
      'Le fiaccole del tempio si spengono. Chiudete gli occhi.',
      'Selene guarda dall’alto, e non è la sola. Chiudete gli occhi.',
      'Morfeo passa di casa in casa, e qualcuno gli chiude la porta in faccia. Chiudete gli occhi.',
    ],
    death: [
      'Aurora si alza su {borgo}. Stanotte ci ha lasciato {x}.',
      'Caronte ha avuto un passeggero: stanotte ci ha lasciato {x}.',
      'Le Moire hanno tagliato un filo: stanotte ci ha lasciato {x}.',
      'Una moneta per il traghettatore: stanotte ci ha lasciato {x}.',
      'Gli dèi hanno giocato a dadi, e hanno perso loro. Stanotte ci ha lasciato {x}.',
    ],
    two: [
      'Aurora si alza su {borgo}. Stanotte ci hanno lasciato {x}.',
      'La barca di Caronte era affollata: stanotte ci hanno lasciato {x}.',
    ],
    none: [
      'Aurora si alza su {borgo}. Stanotte non ci ha lasciato nessuno.',
      'Caronte ha remato a vuoto: stanotte non ci ha lasciato nessuno.',
      'Le Moire hanno riposto le forbici: stanotte non ci ha lasciato nessuno.',
      'Ade aspettava ospiti, ma non si è visto nessuno. Stanotte non ci ha lasciato nessuno.',
    ],
    eliminated: [
      'L’assemblea ha eliminato {x}.',
      'I cocci sono stati contati: ostracismo per {x}.',
      'L’agorà ha parlato: fuori {x}.',
      'Gli dèi tacciono, l’assemblea no: fuori {x}.',
      'Che la storia vi giudichi con clemenza. L’assemblea ha eliminato {x}.',
    ],
    nobody: ['Oggi non esce nessuno.', 'L’agorà si svuota senza condanne: oggi non esce nessuno.'],
    tie: [
      'Parità anche al ballottaggio: oggi non esce nessuno.',
      'La bilancia di Temi resta in equilibrio: parità, oggi non esce nessuno.',
    ],
    winWolves: ['Il banchetto dei lupi è servito: {borgo} è caduta.', 'Nei templi di {borgo} adesso si ulula.'],
    winVillage: ['Zeus sorride: a {borgo} i lupi sono finiti.', 'Vino e corone d’alloro: {borgo} è salva.'],
    winSolo: ['Tra i due litiganti vince il terzo: {borgo} è del criceto mannaro.', 'Nemmeno gli dèi ci avevano pensato: il criceto mannaro si prende {borgo}.'],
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
      braccia: ['I lupi lasciarono vuota la tavola: nessuna vittima, ma le monete della città sparirono.'],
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
      rimanda: ['Nessun accordo sulle monete: restarono nel tesoro del tempio.'],
      eliminato: ['I cocci portavano quasi tutti lo stesso nome: {x}.', 'L’agorà si levò contro {x}, e nessun dio intervenne.', 'Per {x} fu l’ostracismo.'],
      salviParita: ['Cocci in parità anche al ballottaggio: nessuno lasciò la città.'],
      salvi: ['Quel giorno l’assemblea non condannò nessuno.'],
      gufo: ['Il gufo si posò sul tetto di {x}: il giorno dopo, giudizio assicurato.'],
      pelliccia: ['I lupi si avventarono su {x} e si trovarono davanti il criceto mannaro: fuga generale.'],
      smascherato: ['Il veggente guardò {x}: il criceto mannaro, svelato, non vide l’alba.'],
      quieta: ['Solo cicale, tutta la notte.', 'Notte calma: perfino gli dèi dormivano.'],
    },
  },
};

const fiaba: Universe = {
  id: 'fiaba',
  name: 'Fiaba',
  tagline: 'Un bosco incantato e i suoi lupi',
  places: ['Boscoscuro', 'Rovospino', 'Pandizenzero', 'Selvadoro', 'Mezzaluna', 'Trecciadoro', 'Vallefatata'],
  lines: {
    night: [
      'C’era una volta, a {borgo}, una notte molto buia. Chiudete gli occhi.',
      'Le lucciole si spengono su {borgo}. Occhi chiusi.',
      'Mezzanotte: ogni incantesimo si scioglie. Chiudete gli occhi.',
      'Rimboccate le coperte e non guardate sotto il letto. Chiudete gli occhi.',
      'Non lasciate il sentiero e non aprite a nessuno. Chiudete gli occhi.',
    ],
    death: [
      'Il sole torna su {borgo}. Stanotte ci ha lasciato {x}.',
      'Un cestino abbandonato sul sentiero: stanotte ci ha lasciato {x}.',
      'Niente «felici e contenti» oggi: stanotte ci ha lasciato {x}.',
      'Una pagina strappata dal libro: stanotte ci ha lasciato {x}.',
    ],
    two: [
      'Il sole torna su {borgo}. Stanotte ci hanno lasciato {x}.',
      'Due pagine strappate dal libro: stanotte ci hanno lasciato {x}.',
    ],
    none: [
      'Il sole torna su {borgo}. Stanotte non ci ha lasciato nessuno.',
      'Le briciole riportano tutti a casa: stanotte non ci ha lasciato nessuno.',
      'La fiaba continua con tutti i personaggi: stanotte non ci ha lasciato nessuno.',
      'Che nonna grande avete, e che fortuna. Stanotte non ci ha lasciato nessuno.',
    ],
    eliminated: [
      'Il bosco ha eliminato {x}.',
      'Voltiamo pagina senza {x}: il bosco ha deciso.',
      'Tutti i cestini puntano nella stessa direzione: fuori {x}.',
      '{x} esce dalla fiaba. Sarà la scelta giusta?',
      'Non tutte le fiabe finiscono bene. Il bosco ha eliminato {x}.',
    ],
    nobody: ['Oggi non esce nessuno.', 'Oggi nessuno viene cacciato dal bosco: non esce nessuno.'],
    tie: [
      'Parità anche al ballottaggio: oggi non esce nessuno.',
      'Nemmeno le fate saprebbero scegliere: parità, oggi non esce nessuno.',
    ],
    winWolves: ['E i lupi vissero sazi e contenti, a {borgo}.', 'Che pancia grande che avete… {borgo} è dei lupi.'],
    winVillage: ['E a {borgo} vissero tutti felici e contenti. Tutti tranne i lupi.', 'L’ultimo lupo è caduto nel pozzo: {borgo} fa festa.'],
    winSolo: ['Nessuno se lo aspettava: il criceto mannaro balla attorno al fuoco e si prende {borgo}.', 'Il criceto mannaro ha filato l’inganno perfetto: {borgo} è sua.'],
  },
  story: {
    intro: 'C’era una volta {borgo}, un bosco incantato con {n} abitanti. Sotto cuffie e mantelli, però, si nascondevano i lupi ({lupi} in tutto).',
    endings: {
      lupi: 'E così i lupi furono tanti quanti gli altri, e {borgo} diventò la loro tana. Vincono i lupi.',
      villaggio: 'L’ultimo lupo sparì e a {borgo} vissero tutti felici e contenti. Vince il villaggio.',
      criceto: 'Lupi e villaggio litigarono fino all’ultima pagina, ma il finale lo scrisse un altro. Vince il criceto mannaro.',
    },
    revealWolf: 'Sotto la cuffia della nonna: un lupo!',
    lines: {
      braccia: ['I lupi avevano la pancia piena di sassi: nessuna vittima, ma le monete del bosco sparirono.'],
      ucciso: [
        'Toc toc. {x} chiese «chi è?», e una voce rispose «la nonna».',
        '{x} lasciò il sentiero per raccogliere fiori. Il lupo ringraziò.',
        'Soffiarono e soffiarono, finché la casetta di {x} venne giù.',
      ],
      salvatoTenente: ['I lupi bussarono da {x}, ma aprì il tenente.', 'Il tenente sorvegliava la casetta di {x}: i lupi girarono al largo.'],
      salvatoScudo: ['Soffiarono sulla casa di {x}, ma le monete l’avevano fatta di mattoni.'],
      trasformato: ['La maledizione si compì: {x}, il lupetto, ululò alla luna con i lupi.'],
      zittito: ['Un incantesimo rubò la voce a {x} per un giorno intero.', 'Il giorno dopo {x} aveva la bocca cucita come una bambola di pezza.'],
      traccia: ['I lupi sparsero briciole false fino alla porta di {x}.'],
      visioneLupo: ['«Sfera, sfera, chi è {x}?» E la sfera del veggente mostrò un lupo.', 'Nella sfera del veggente, il riflesso di {x} aveva la coda.'],
      visioneTraccia: ['La sfera del veggente mostrò un lupo al posto di {x}… ma il vetro era stato appannato dai lupi.'],
      visioneNo: ['La sfera del veggente mostrò {x}, né più né meno.', 'Il riflesso di {x} era limpido: nessuna coda.'],
      fiutato: ['«Che orecchie grandi che hai, {x}!» I cittadini avevano ragione: una moneta per il bosco.'],
      diviso: ['Ogni cittadino indicava un sentiero diverso: il bosco era diviso.'],
      doppioVoto: ['Il bosco spese le monete: per {x} un voto che valeva doppio.'],
      scudo: ['Con le monete il bosco costruì a {x} una casa di mattoni.'],
      rimanda: ['Nessun accordo sulle monete: tornarono sotto il materasso.'],
      eliminato: ['Il bosco voltò pagina, e su quella nuova {x} non c’era.', 'Tutti i cestini puntavano verso {x}: porta chiusa, storia finita.', 'A {x} toccò lasciare la fiaba.'],
      salviParita: ['Parità anche al ballottaggio: nessuno uscì dalla fiaba.'],
      salvi: ['Quel giorno il bosco non cacciò nessuno.'],
      gufo: ['Il gufo fece un nome ad alta voce, quello di {x}: il giorno dopo, ballottaggio.'],
      pelliccia: ['I lupi azzannarono {x} e si ritrovarono in bocca un pugno di paglia: era il criceto mannaro.'],
      smascherato: ['Il veggente pronunciò il vero nome di {x}: il criceto mannaro batté il piede e sprofondò.'],
      quieta: ['Tutti dormirono come per un fuso avvelenato.', 'Una notte senza lupi alla porta.'],
    },
  },
};

const pirati: Universe = {
  id: 'pirati',
  name: 'Pirati',
  tagline: 'Una nave, un tesoro e i lupi a bordo',
  places: ['Vedova Nera', 'Santa Tempesta', 'Lama di Luna', 'Sirena Storta', 'Fortuna Maledetta', 'Stella del Kraken'],
  lines: {
    night: [
      'Cala il buio sulla {borgo}. Tutti in branda: chiudete gli occhi.',
      'Spegnete le lanterne, la {borgo} dorme. Occhi chiusi.',
      'Il mare è nero e qualcuno affila il coltello. Chiudete gli occhi.',
      'Contate i coltelli prima di dormire, e ricontateli domani. Chiudete gli occhi.',
      'Otto rintocchi di campana. Chiudete gli occhi.',
    ],
    death: [
      'Alba sulla {borgo}. Stanotte ci ha lasciato {x}.',
      'Un’amaca vuota sottocoperta: stanotte ci ha lasciato {x}.',
      'Un tonfo in acqua, poi più niente: stanotte ci ha lasciato {x}.',
      'Giù il cappello, ciurma: stanotte ci ha lasciato {x}.',
      'Una razione di rum in più per tutti, purtroppo. Stanotte ci ha lasciato {x}.',
    ],
    two: [
      'Alba sulla {borgo}. Stanotte ci hanno lasciato {x}.',
      'Due tonfi in acqua: stanotte ci hanno lasciato {x}.',
    ],
    none: [
      'Alba sulla {borgo}. Stanotte non ci ha lasciato nessuno.',
      'All’appello rispondono tutti: stanotte non ci ha lasciato nessuno.',
      'Gli squali restano a digiuno: stanotte non ci ha lasciato nessuno.',
      'Nessun tonfo, nessun urlo, solo qualcuno che russa. Stanotte non ci ha lasciato nessuno.',
    ],
    eliminated: [
      'La ciurma ha eliminato {x}.',
      'Fuori la passerella: la ciurma ha scelto {x}.',
      'Per {x} un giro sull’asse, e buon bagno.',
      'La legge del mare è chiara: fuori bordo {x}.',
      'Il timoniere aveva altri sospetti, ma se li tiene. La ciurma ha eliminato {x}.',
    ],
    nobody: ['Oggi non esce nessuno.', 'La passerella resta asciutta: oggi non esce nessuno.'],
    tie: [
      'Parità anche al ballottaggio: oggi non esce nessuno.',
      'La ciurma litiga e la bussola gira a vuoto: parità, oggi non esce nessuno.',
    ],
    winWolves: ['Bandiera nuova sulla {borgo}: comandano i lupi.', 'La {borgo} cambia rotta, e il tesoro cambia mani.'],
    winVillage: ['L’ultimo lupo è in pasto agli squali: rum per tutti sulla {borgo}!', 'La {borgo} torna in rotta, con tutta la ciurma fedele.'],
    winSolo: ['Nella nebbia la {borgo} ha un nuovo capitano: il criceto mannaro.', 'Il tesoro cambia padrone: se lo tiene il criceto mannaro.'],
  },
  story: {
    intro: 'Dal diario di bordo della {borgo}: {n} anime a bordo, un tesoro nella stiva e dei lupi nascosti nella ciurma ({lupi} in tutto).',
    endings: {
      lupi: 'I lupi furono tanti quanti gli altri, e la {borgo} cambiò bandiera. Vincono i lupi.',
      villaggio: 'L’ultimo lupo finì in mare e la {borgo} riprese la rotta. Vince il villaggio.',
      criceto: 'Ciurma e lupi si scannarono per l’oro, ma sulla {borgo} comandava già un altro. Vince il criceto mannaro.',
    },
    revealWolf: 'Sotto la benda, un occhio giallo: era un lupo!',
    lines: {
      braccia: ['I lupi rimasero in branda: nessuna vittima, ma le monete della ciurma sparirono.'],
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
      fiutato: ['I cittadini videro giusto su {x}: una moneta nella cassa della ciurma.'],
      diviso: ['Ogni cittadino accusava il vicino di branda: la ciurma era divisa.'],
      doppioVoto: ['La ciurma spese le monete: la voce di {x} valse il doppio.'],
      scudo: ['Con le monete la ciurma comprò una corazza per {x}.'],
      rimanda: ['Nessun accordo sulle monete: di nuovo nel forziere.'],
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

const giganti: Universe = {
  id: 'giganti',
  name: 'Giganti',
  tagline: 'Una rocca tra le nevi e i lupi alle porte',
  places: ['Roccagelida', 'Pietraguardia', 'Forte Ventoso', 'Cimanera', 'Altogelo', 'Ponte del Tuono'],
  lines: {
    night: [
      'La bufera chiude i passi di {borgo}. Chiudete gli occhi.',
      'I fuochi di {borgo} si abbassano. Occhi chiusi.',
      'La montagna trema, o forse respira. Chiudete gli occhi.',
      'Tenete la spada vicina e il vicino lontano. Chiudete gli occhi.',
      'Sprangate i portoni di {borgo}. Chiudete gli occhi: ogni passo si sente.',
    ],
    death: [
      'Il corno suona l’alba su {borgo}. Stanotte ci ha lasciato {x}.',
      'Impronte enormi nella neve: stanotte ci ha lasciato {x}.',
      'Un tetto sfondato e nessuno dentro: stanotte ci ha lasciato {x}.',
      'Accendete una pira: stanotte ci ha lasciato {x}.',
      'Le sentinelle non hanno visto niente, e questo è il problema. Stanotte ci ha lasciato {x}.',
    ],
    two: [
      'Il corno suona l’alba su {borgo}. Stanotte ci hanno lasciato {x}.',
      'Due pire da accendere: stanotte ci hanno lasciato {x}.',
    ],
    none: [
      'Il corno suona l’alba su {borgo}. Stanotte non ci ha lasciato nessuno.',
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
    nobody: ['Oggi non esce nessuno.', 'Il portone resta chiuso: oggi non esce nessuno.'],
    tie: [
      'Parità anche al ballottaggio: oggi non esce nessuno.',
      'Il consiglio si spezza in due come il ghiaccio: parità, oggi non esce nessuno.',
    ],
    winWolves: ['Di {borgo} resta una pietraia. E la pietraia ulula.', 'I lupi si prendono la rocca: {borgo} non c’è più.'],
    winVillage: ['L’ultimo lupo è sotto la neve: {borgo} è salva.', 'Corni e idromele: a {borgo} la terra ha smesso di tremare.'],
    winSolo: ['Lupi e villaggio a terra: sotto il ponte di {borgo} ride il criceto mannaro.', 'Il pedaggio adesso si paga al criceto mannaro: {borgo} è sua.'],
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
      braccia: ['I lupi restarono immobili come montagne: nessuna vittima, ma le monete della rocca sparirono.'],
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
      rimanda: ['Nessun accordo sulle monete: restarono sotto il ghiaccio.'],
      eliminato: ['Il portone si aprì sulla bufera, e {x} dovette attraversarlo.', 'Il consiglio batté gli scudi: condanna per {x}.', 'Tutti gli sguardi della sala finirono su {x}.'],
      salviParita: ['Parità anche al ballottaggio: il portone rimase chiuso.'],
      salvi: ['Quel giorno la rocca non cacciò nessuno.'],
      gufo: ['Il gufo girò tre volte sul tetto di {x}: il giorno dopo, ballottaggio.'],
      pelliccia: ['I lupi azzannarono {x} e si scheggiarono i denti: era il criceto mannaro.'],
      smascherato: ['Le rune del veggente svelarono {x}: il criceto mannaro non vide l’alba.'],
      quieta: ['Solo il vento, tutta la notte.', 'La montagna dormì. O fece finta.'],
    },
  },
};

export const UNIVERSES: Record<UniverseId, Universe> = { classico, grecia, fiaba, pirati, giganti };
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
  puttana: { the: 'la puttana', call: 'puttana' },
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
  puttana: ', chi vuoi riportare in vita?',
};

/** La chiamata notturna del narratore per un ruolo. */
export function wakeCall(role: Role): string {
  return `Buongiorno ${roleCall(role)}${QUESTION[role] ?? '.'}`;
}

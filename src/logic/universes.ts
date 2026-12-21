import type { Role, Team } from './types';

/**
 * Universi: cambiano nomi, luoghi e frasi. Regole, poteri e frasi-segnale delle monete
 * restano identici in tutti gli universi.
 */
export type UniverseId = 'classico' | 'grecia' | 'fiaba' | 'pirati' | 'giganti';

export interface CastMember {
  /** Nome sulla carta. */
  name: string;
  /** Con l'articolo, dentro una frase: "Si sveglia …". Per i lupi è plurale. */
  the: string;
  /** Come lo chiama il narratore: "Buongiorno …". Per i lupi è plurale. */
  call: string;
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
  /** Un nemico, al singolare: "un lupo". */
  foe: string;
  cast: Record<Role, CastMember>;
  win: Record<Team, string>;
  /** Assenti per l'universo classico, che usa quelle di flavor.ts e story.ts. */
  lines?: UniverseLines;
  story?: UniverseStory;
}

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
  foe: 'un lupo',
  cast: {
    lupo: { name: 'Lupo', the: 'i lupi', call: 'lupi', who: 'Di giorno cittadino, di notte belva.' },
    veggente: { name: 'Veggente', the: 'il veggente', call: 'veggente', who: 'Nella sfera vede chi nasconde le zanne.' },
    lupetto: { name: 'Lupetto', the: 'il lupetto', call: 'lupetto', who: 'Sta con il villaggio, finché non lo mordono.' },
    tenente: { name: 'Tenente', the: 'il tenente', call: 'tenente', who: 'Monta la guardia davanti a una porta diversa ogni notte.' },
    gufo: { name: 'Gufo', the: 'il gufo', call: 'gufo', who: 'Quando fissa qualcuno, il villaggio se ne accorge.' },
    criceto: { name: 'Criceto mannaro', the: 'il criceto mannaro', call: 'criceto mannaro', who: 'Piccolo, morbido e più duro delle zanne.' },
    cittadino: { name: 'Cittadino', the: 'un cittadino', call: 'cittadini', who: 'Nessun potere, ma un ottimo fiuto.' },
  },
  win: { lupi: 'Vincono i lupi', villaggio: 'Vince il villaggio', criceto: 'Vince il criceto mannaro' },
};

const grecia: Universe = {
  id: 'grecia',
  name: 'Mitologia greca',
  tagline: 'Licaone, Cassandra, Ettore e Medusa',
  places: ['Licosura', 'Argo', 'Micene', 'Tebe', 'Corinto', 'Tirinto', 'Tegea', 'Mantinea'],
  foe: 'un Licaone',
  cast: {
    lupo: { name: 'Licaone', the: 'i Licaoni', call: 'Licaoni', who: 'Il re che ingannò Zeus, condannato a vivere da lupo.' },
    veggente: { name: 'Cassandra', the: 'Cassandra', call: 'Cassandra', who: 'Vede la verità per dono di Apollo. Farsi credere è un’altra storia.' },
    lupetto: { name: 'Arcade', the: 'Arcade', call: 'Arcade', who: 'Nipote di Licaone: il sangue del lupo dorme nelle sue vene.' },
    tenente: { name: 'Ettore', the: 'Ettore', call: 'Ettore', who: 'Il difensore di Troia: dietro il suo scudo non passa nessuno.' },
    gufo: { name: 'Civetta di Atena', the: 'la civetta di Atena', call: 'civetta di Atena', who: 'Vede nel buio e porta i nomi al giudizio dell’assemblea.' },
    criceto: { name: 'Medusa', the: 'Medusa', call: 'Medusa', who: 'I Licaoni non la scalfiscono, ma uno sguardo che svela la perde.' },
    cittadino: { name: 'Pastore', the: 'un pastore', call: 'pastori', who: 'Gente d’Arcadia: conosce le greggi, e riconosce un lupo.' },
  },
  win: { lupi: 'Vincono i Licaoni', villaggio: 'Vince la città', criceto: 'Vince Medusa' },
  lines: {
    night: [
      'Il carro di Elio è tramontato su {borgo}. Chiudete gli occhi e tamburellate piano.',
      'Nyx stende il suo velo su {borgo}. Occhi chiusi, e tamburellate piano.',
      'Le fiaccole del tempio si spengono. Chiudete gli occhi e tamburellate piano.',
      'Selene guarda dall’alto, e non è la sola. Chiudete gli occhi e tamburellate piano.',
    ],
    death: [
      'Aurora si alza su {borgo}. Stanotte ci ha lasciato {x}.',
      'Caronte ha avuto un passeggero: stanotte ci ha lasciato {x}.',
      'Le Moire hanno tagliato un filo: stanotte ci ha lasciato {x}.',
      'Una moneta per il traghettatore: stanotte ci ha lasciato {x}.',
    ],
    two: [
      'Aurora si alza su {borgo}. Stanotte ci hanno lasciato {x}.',
      'La barca di Caronte era affollata: stanotte ci hanno lasciato {x}.',
    ],
    none: [
      'Aurora si alza su {borgo}. Stanotte non ci ha lasciato nessuno.',
      'Caronte ha remato a vuoto: stanotte non ci ha lasciato nessuno.',
      'Le Moire hanno riposto le forbici: stanotte non ci ha lasciato nessuno.',
    ],
    eliminated: [
      'L’assemblea ha eliminato {x}.',
      'I cocci sono stati contati: ostracismo per {x}.',
      'L’agorà ha parlato: fuori {x}.',
      'Gli dèi tacciono, l’assemblea no: fuori {x}.',
    ],
    nobody: ['Oggi non esce nessuno.', 'L’agorà si svuota senza condanne: oggi non esce nessuno.'],
    tie: [
      'Parità anche al ballottaggio: oggi non esce nessuno.',
      'La bilancia di Temi resta in equilibrio: parità, oggi non esce nessuno.',
    ],
    winWolves: ['Il banchetto di Licaone è servito: {borgo} è caduta.', 'Nei templi di {borgo} adesso si ulula.'],
    winVillage: ['Zeus sorride: a {borgo} la stirpe di Licaone è finita.', 'Vino e corone d’alloro: {borgo} è salva.'],
    winSolo: ['Tra lupi e pastori, restano solo statue: {borgo} è di Medusa.', 'Nessuno ha osato guardarla: Medusa si prende {borgo}.'],
  },
  story: {
    intro: 'Cantami, o Musa, di {n} abitanti di {borgo} e dell’inganno che li divise: tra loro, sotto forma umana, c’era la stirpe di Licaone ({lupi} in tutto).',
    endings: {
      lupi: 'Alla fine i Licaoni erano tanti quanti gli altri, e {borgo} divenne la sala del loro banchetto. Vincono i Licaoni.',
      villaggio: 'Caduto l’ultimo Licaone, {borgo} offrì sacrifici agli dèi e tornò a dormire. Vince la città.',
      criceto: 'Licaoni e pastori si combatterono fino all’ultimo, ma a {borgo} rimasero solo statue. Vince Medusa.',
    },
    revealWolf: 'Sotto la tunica: un Licaone!',
    lines: {
      braccia: ['I Licaoni lasciarono vuota la tavola: nessuna vittima, ma le monete della città sparirono.'],
      ucciso: [
        'Il banchetto di Licaone reclamò {x}: Caronte tese la mano per l’obolo.',
        'Le Moire tagliarono il filo di {x}, e i Licaoni fecero il resto.',
        'All’alba, della casa di {x} restava una lampada accesa e nessuno dentro.',
      ],
      salvatoTenente: ['I Licaoni assalirono {x}, ma trovarono lo scudo di Ettore.', 'Ettore vegliava su {x}: le zanne si spuntarono sul bronzo.'],
      salvatoScudo: ['I Licaoni assalirono {x}, ma lo scudo pagato dalla città resse.'],
      trasformato: ['Il morso risvegliò il sangue antico: {x}, che era Arcade, ululò con la stirpe del nonno.'],
      zittito: ['I Licaoni rubarono la voce a {x}: come Eco, ma senza neppure l’eco.', 'Il giorno seguente {x} rimase in silenzio come una statua.'],
      traccia: ['I Licaoni sparsero ciuffi di pelo davanti alla casa di {x}.'],
      visioneLupo: ['Cassandra vide {x} in una visione, e la visione aveva zanne.', 'Apollo mostrò a Cassandra il vero volto di {x}: un lupo!'],
      visioneTraccia: ['Cassandra vide zanne su {x}… ma era un inganno dei Licaoni.'],
      visioneNo: ['Cassandra interrogò il dio su {x}: nessun lupo nella visione.', 'Il fumo dell’oracolo su {x} restò bianco.'],
      fiutato: ['I pastori riconobbero il lupo in {x}, e la città guadagnò una moneta.'],
      diviso: ['Ogni pastore indicava un nome diverso: la città era divisa.'],
      doppioVoto: ['La città spese le monete: a {x} due cocci invece di uno.'],
      scudo: ['Con le monete la città fece forgiare uno scudo per {x}.'],
      rimanda: ['Nessun accordo sulle monete: restarono nel tesoro del tempio.'],
      eliminato: ['I cocci portavano quasi tutti lo stesso nome: {x}.', 'L’agorà si levò contro {x}, e nessun dio intervenne.', 'Per {x} fu l’ostracismo.'],
      salviParita: ['Cocci in parità anche al ballottaggio: nessuno lasciò la città.'],
      salvi: ['Quel giorno l’assemblea non condannò nessuno.'],
      gufo: ['La civetta di Atena si posò sul tetto di {x}: il giorno dopo, giudizio assicurato.'],
      pelliccia: ['I Licaoni si avventarono su {x} e si trovarono davanti Medusa: fuga generale.'],
      smascherato: ['Cassandra guardò {x} come in uno specchio: Medusa, svelata, non vide l’alba.'],
      quieta: ['Solo cicale, tutta la notte.', 'Notte calma: perfino gli dèi dormivano.'],
    },
  },
};

const fiaba: Universe = {
  id: 'fiaba',
  name: 'Fiaba',
  tagline: 'Il bosco incantato e i suoi lupi cattivi',
  places: ['Boscoscuro', 'Rovospino', 'Pandizenzero', 'Selvadoro', 'Mezzaluna', 'Trecciadoro', 'Vallefatata'],
  foe: 'un Lupo Cattivo',
  cast: {
    lupo: { name: 'Lupo Cattivo', the: 'i Lupi Cattivi', call: 'Lupi Cattivi', who: 'Che bocca grande che hai… e sotto la cuffia della nonna non si vede.' },
    veggente: { name: 'Specchio magico', the: 'lo Specchio magico', call: 'Specchio magico', who: 'Non sa mentire: basta fargli la domanda giusta.' },
    lupetto: { name: 'Principe stregato', the: 'il Principe stregato', call: 'Principe stregato', who: 'Un morso, e la maledizione che porta addosso si compie.' },
    tenente: { name: 'Cacciatore', the: 'il Cacciatore', call: 'Cacciatore', who: 'Ogni notte sorveglia una casetta diversa ai margini del bosco.' },
    gufo: { name: 'Grillo parlante', the: 'il Grillo parlante', call: 'Grillo parlante', who: 'Dice sempre quello che pensa, e fa un nome.' },
    criceto: { name: 'Tremotino', the: 'Tremotino', call: 'Tremotino', who: 'Nessuna zanna lo tocca, ma chi scopre chi è lo distrugge.' },
    cittadino: { name: 'Cappuccetto', the: 'un Cappuccetto', call: 'Cappuccetti', who: 'Mantello rosso, cestino in mano e gli occhi ben aperti.' },
  },
  win: { lupi: 'Vincono i Lupi Cattivi', villaggio: 'Vince il bosco incantato', criceto: 'Vince Tremotino' },
  lines: {
    night: [
      'C’era una volta, a {borgo}, una notte molto buia. Chiudete gli occhi e tamburellate piano.',
      'Le lucciole si spengono su {borgo}. Occhi chiusi, e tamburellate piano.',
      'Mezzanotte: ogni incantesimo si scioglie. Chiudete gli occhi e tamburellate piano.',
      'Non lasciate il sentiero e non aprite a nessuno. Chiudete gli occhi e tamburellate piano.',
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
    ],
    eliminated: [
      'Il bosco ha eliminato {x}.',
      'Voltiamo pagina senza {x}: il bosco ha deciso.',
      'I Cappuccetti hanno puntato il cestino: fuori {x}.',
      '{x} esce dalla fiaba. Sarà la scelta giusta?',
    ],
    nobody: ['Oggi non esce nessuno.', 'Oggi nessuno viene cacciato dal bosco: non esce nessuno.'],
    tie: [
      'Parità anche al ballottaggio: oggi non esce nessuno.',
      'Nemmeno lo Specchio saprebbe scegliere: parità, oggi non esce nessuno.',
    ],
    winWolves: ['E i lupi vissero sazi e contenti, a {borgo}.', 'Che pancia grande che avete… {borgo} è dei Lupi Cattivi.'],
    winVillage: ['E a {borgo} vissero tutti felici e contenti. Tutti tranne i lupi.', 'L’ultimo lupo è caduto nel pozzo: {borgo} fa festa.'],
    winSolo: ['Nessuno ha indovinato il suo nome: Tremotino balla attorno al fuoco e si prende {borgo}.', 'Tremotino ha filato l’inganno perfetto: {borgo} è sua.'],
  },
  story: {
    intro: 'C’era una volta {borgo}, un bosco incantato con {n} abitanti. Sotto cuffie e mantelli, però, si nascondevano i Lupi Cattivi ({lupi} in tutto).',
    endings: {
      lupi: 'E così i lupi furono tanti quanti gli altri, e {borgo} diventò la loro tana. Vincono i Lupi Cattivi.',
      villaggio: 'L’ultimo lupo sparì e a {borgo} vissero tutti felici e contenti. Vince il bosco incantato.',
      criceto: 'Lupi e Cappuccetti litigarono fino all’ultima pagina, e nessuno indovinò quel nome. Vince Tremotino.',
    },
    revealWolf: 'Sotto la cuffia della nonna: un Lupo Cattivo!',
    lines: {
      braccia: ['I lupi avevano la pancia piena di sassi: nessuna vittima, ma le monete del bosco sparirono.'],
      ucciso: [
        'Toc toc. {x} chiese «chi è?», e una voce rispose «la nonna».',
        '{x} lasciò il sentiero per raccogliere fiori. Il lupo ringraziò.',
        'Soffiarono e soffiarono, finché la casetta di {x} venne giù.',
      ],
      salvatoTenente: ['I lupi bussarono da {x}, ma aprì il Cacciatore.', 'Il Cacciatore sorvegliava la casetta di {x}: i lupi girarono al largo.'],
      salvatoScudo: ['Soffiarono sulla casa di {x}, ma le monete l’avevano fatta di mattoni.'],
      trasformato: ['La maledizione si compì: {x}, il Principe stregato, ululò alla luna con i lupi.'],
      zittito: ['Un incantesimo rubò la voce a {x} per un giorno intero.', 'Il giorno dopo {x} aveva la bocca cucita come una bambola di pezza.'],
      traccia: ['I lupi sparsero briciole false fino alla porta di {x}.'],
      visioneLupo: ['«Specchio, specchio, chi è {x}?» E lo Specchio mostrò un lupo.', 'Nello Specchio, il riflesso di {x} aveva la coda.'],
      visioneTraccia: ['Lo Specchio mostrò un lupo al posto di {x}… ma il vetro era stato appannato dai lupi.'],
      visioneNo: ['Lo Specchio mostrò {x}, né più né meno.', 'Il riflesso di {x} era limpido: nessuna coda.'],
      fiutato: ['«Che orecchie grandi che hai, {x}!» I Cappuccetti avevano ragione: una moneta per il bosco.'],
      diviso: ['Ogni Cappuccetto indicava un sentiero diverso: il bosco era diviso.'],
      doppioVoto: ['Il bosco spese le monete: per {x} un voto che valeva doppio.'],
      scudo: ['Con le monete il bosco costruì a {x} una casa di mattoni.'],
      rimanda: ['Nessun accordo sulle monete: tornarono sotto il materasso.'],
      eliminato: ['Il bosco voltò pagina, e su quella nuova {x} non c’era.', 'Tutti i cestini puntavano verso {x}: porta chiusa, storia finita.', 'A {x} toccò lasciare la fiaba.'],
      salviParita: ['Parità anche al ballottaggio: nessuno uscì dalla fiaba.'],
      salvi: ['Quel giorno il bosco non cacciò nessuno.'],
      gufo: ['Il Grillo parlante fece un nome ad alta voce, quello di {x}: il giorno dopo, ballottaggio.'],
      pelliccia: ['I lupi azzannarono {x} e si ritrovarono in bocca un pugno di paglia: era Tremotino.'],
      smascherato: ['Lo Specchio pronunciò il vero nome di {x}: Tremotino batté il piede e sprofondò.'],
      quieta: ['Tutti dormirono come per un fuso avvelenato.', 'Una notte senza lupi alla porta.'],
    },
  },
};

const pirati: Universe = {
  id: 'pirati',
  name: 'Pirati',
  tagline: 'Una nave, un tesoro e un ammutinamento',
  places: ['Vedova Nera', 'Santa Tempesta', 'Lama di Luna', 'Sirena Storta', 'Fortuna Maledetta', 'Stella del Kraken'],
  foe: 'un ammutinato',
  cast: {
    lupo: { name: 'Ammutinato', the: 'gli ammutinati', call: 'ammutinati', who: 'Di giorno tira le cime con gli altri. Di notte affila il coltello.' },
    veggente: { name: 'Cartomante', the: 'la Cartomante', call: 'Cartomante', who: 'Le sue carte unte di sale smascherano i traditori.' },
    lupetto: { name: 'Mozzo', the: 'il Mozzo', call: 'Mozzo', who: 'Fedele al capitano, finché gli ammutinati non lo arruolano.' },
    tenente: { name: 'Nostromo', the: 'il Nostromo', call: 'Nostromo', who: 'Ogni notte sta di guardia a un’amaca diversa.' },
    gufo: { name: 'Pappagallo', the: 'il Pappagallo', call: 'Pappagallo', who: 'Ripete un nome, e lo ripete a tutta la ciurma.' },
    criceto: { name: 'Capitan Fantasma', the: 'Capitan Fantasma', call: 'Capitan Fantasma', who: 'Le lame lo attraversano; le carte, invece, lo rimandano negli abissi.' },
    cittadino: { name: 'Marinaio', the: 'un marinaio', call: 'marinai', who: 'Gomene, rum e un gran naso per i traditori.' },
  },
  win: { lupi: 'Vincono gli ammutinati', villaggio: 'Vince la ciurma', criceto: 'Vince Capitan Fantasma' },
  lines: {
    night: [
      'Cala il buio sulla {borgo}. Tutti in branda: chiudete gli occhi e tamburellate piano.',
      'Spegnete le lanterne, la {borgo} dorme. Occhi chiusi, e tamburellate piano.',
      'Il mare è nero e qualcuno affila il coltello. Chiudete gli occhi e tamburellate piano.',
      'Otto rintocchi di campana. Chiudete gli occhi e tamburellate piano, come pioggia sul ponte.',
    ],
    death: [
      'Alba sulla {borgo}. Stanotte ci ha lasciato {x}.',
      'Un’amaca vuota sottocoperta: stanotte ci ha lasciato {x}.',
      'Un tonfo in acqua, poi più niente: stanotte ci ha lasciato {x}.',
      'Giù il cappello, ciurma: stanotte ci ha lasciato {x}.',
    ],
    two: [
      'Alba sulla {borgo}. Stanotte ci hanno lasciato {x}.',
      'Due tonfi in acqua: stanotte ci hanno lasciato {x}.',
    ],
    none: [
      'Alba sulla {borgo}. Stanotte non ci ha lasciato nessuno.',
      'All’appello rispondono tutti: stanotte non ci ha lasciato nessuno.',
      'Gli squali restano a digiuno: stanotte non ci ha lasciato nessuno.',
    ],
    eliminated: [
      'La ciurma ha eliminato {x}.',
      'Fuori la passerella: la ciurma ha scelto {x}.',
      'Per {x} un giro sull’asse, e buon bagno.',
      'La legge del mare è chiara: fuori bordo {x}.',
    ],
    nobody: ['Oggi non esce nessuno.', 'La passerella resta asciutta: oggi non esce nessuno.'],
    tie: [
      'Parità anche al ballottaggio: oggi non esce nessuno.',
      'La ciurma litiga e la bussola gira a vuoto: parità, oggi non esce nessuno.',
    ],
    winWolves: ['Bandiera nuova sulla {borgo}: comandano gli ammutinati.', 'La {borgo} cambia rotta, e il tesoro cambia mani.'],
    winVillage: ['L’ultimo traditore è in pasto agli squali: rum per tutti sulla {borgo}!', 'La {borgo} torna in rotta, con tutta la ciurma fedele.'],
    winSolo: ['Nella nebbia la {borgo} ha un solo capitano, ed è trasparente.', 'Il tesoro torna al suo primo padrone: Capitan Fantasma.'],
  },
  story: {
    intro: 'Dal diario di bordo della {borgo}: {n} anime a bordo, un tesoro nella stiva e un ammutinamento nell’aria (traditori: {lupi}).',
    endings: {
      lupi: 'Gli ammutinati furono tanti quanti i fedeli, e la {borgo} cambiò bandiera. Vincono gli ammutinati.',
      villaggio: 'L’ultimo traditore finì in mare e la {borgo} riprese la rotta. Vince la ciurma.',
      criceto: 'Ciurma e traditori si scannarono per l’oro, ma sulla {borgo} comandava già un altro. Vince Capitan Fantasma.',
    },
    revealWolf: 'In tasca, il segno dei traditori: era un ammutinato!',
    lines: {
      braccia: ['Gli ammutinati rimasero in branda: nessuna vittima, ma le monete della ciurma sparirono.'],
      ucciso: [
        'Una lama nel buio e un tonfo in mare: addio {x}.',
        '{x} salì in coperta a guardare le stelle. Non era l’unica anima sveglia.',
        'All’alba l’amaca di {x} dondolava vuota.',
      ],
      salvatoTenente: ['Gli ammutinati scesero da {x}, ma il Nostromo sedeva lì accanto con la pistola carica.', 'Il Nostromo vegliava sull’amaca di {x}: coltelli di nuovo nel fodero.'],
      salvatoScudo: ['La lama cercò {x}, ma trovò la corazza comprata con le monete.'],
      trasformato: ['Un patto di sangue sottocoperta: {x}, il Mozzo, passò con gli ammutinati.'],
      zittito: ['Un nodo ben stretto sulla bocca di {x}: il giorno dopo, silenzio.', 'Gli ammutinati avvertirono {x}: una parola e finisci in mare.'],
      traccia: ['Gli ammutinati nascosero un coltello insanguinato nella sacca di {x}.'],
      visioneLupo: ['La Cartomante girò una carta per {x}: il Traditore.', 'Le carte su {x} non mentivano: sangue e tradimento.'],
      visioneTraccia: ['La Cartomante girò il Traditore per {x}… ma qualcuno aveva truccato il mazzo.'],
      visioneNo: ['La Cartomante girò una carta per {x}: mare calmo.', 'Le carte su {x} parlavano di lealtà.'],
      fiutato: ['I marinai videro giusto su {x}: una moneta nella cassa della ciurma.'],
      diviso: ['Ogni marinaio accusava il vicino di branda: la ciurma era divisa.'],
      doppioVoto: ['La ciurma spese le monete: la voce di {x} valse il doppio.'],
      scudo: ['Con le monete la ciurma comprò una corazza per {x}.'],
      rimanda: ['Nessun accordo sulle monete: di nuovo nel forziere.'],
      eliminato: ['La passerella scricchiolò sotto i piedi di {x}. Poi, il tuffo.', 'La ciurma puntò gli uncini su {x}: fuori bordo.', 'Pollice verso per {x}, e gli squali applaudirono.'],
      salviParita: ['Parità anche al ballottaggio: la passerella rimase vuota.'],
      salvi: ['Quel giorno nessuno finì fuori bordo.'],
      gufo: ['Il Pappagallo gracchiò per tutta la notte lo stesso nome: {x}.'],
      pelliccia: ['Gli ammutinati affondarono la lama in {x}, e la lama passò attraverso: era Capitan Fantasma.'],
      smascherato: ['La Cartomante girò la carta del Teschio per {x}: Capitan Fantasma tornò negli abissi.'],
      quieta: ['Bonaccia. Solo lo scricchiolio del legno.', 'Notte di mare piatto: troppo piatto.'],
    },
  },
};

const giganti: Universe = {
  id: 'giganti',
  name: 'Giganti',
  tagline: 'Montagne vive nascoste tra la gente',
  places: ['Roccagelida', 'Pietraguardia', 'Forte Ventoso', 'Cimanera', 'Altogelo', 'Ponte del Tuono'],
  foe: 'un gigante',
  cast: {
    lupo: { name: 'Gigante', the: 'i giganti', call: 'giganti', who: 'Granito e muschio: di giorno si rimpicciolisce fino a sembrare uno di voi.' },
    veggente: { name: 'Runista', the: 'la Runista', call: 'Runista', who: 'Lancia le rune e sente la pietra sotto la pelle.' },
    lupetto: { name: 'Mezzosangue', the: 'il Mezzosangue', call: 'Mezzosangue', who: 'Metà montanaro e metà montagna: basta poco per scegliere.' },
    tenente: { name: 'Portascudo', the: 'il Portascudo', call: 'Portascudo', who: 'Uno scudo di quercia e ferro, una porta diversa ogni notte.' },
    gufo: { name: 'Corvo', the: 'il Corvo', call: 'Corvo', who: 'Gira tre volte su un tetto, e tutti sanno di chi è.' },
    criceto: { name: 'Troll', the: 'il Troll', call: 'Troll', who: 'Troppo duro anche per i giganti, ma se lo si svela diventa pietra.' },
    cittadino: { name: 'Montanaro', the: 'un montanaro', call: 'montanari', who: 'Sa leggere la neve, e le impronte troppo grandi.' },
  },
  win: { lupi: 'Vincono i giganti', villaggio: 'Vince la rocca', criceto: 'Vince il Troll' },
  lines: {
    night: [
      'La bufera chiude i passi di {borgo}. Chiudete gli occhi e tamburellate piano.',
      'I fuochi di {borgo} si abbassano. Occhi chiusi, e tamburellate piano.',
      'La montagna trema, o forse respira. Chiudete gli occhi e tamburellate piano.',
      'Sprangate i portoni di {borgo}. Chiudete gli occhi e tamburellate piano: ogni passo si sente.',
    ],
    death: [
      'Il corno suona l’alba su {borgo}. Stanotte ci ha lasciato {x}.',
      'Impronte enormi nella neve: stanotte ci ha lasciato {x}.',
      'Un tetto sfondato e nessuno dentro: stanotte ci ha lasciato {x}.',
      'Accendete una pira: stanotte ci ha lasciato {x}.',
    ],
    two: [
      'Il corno suona l’alba su {borgo}. Stanotte ci hanno lasciato {x}.',
      'Due pire da accendere: stanotte ci hanno lasciato {x}.',
    ],
    none: [
      'Il corno suona l’alba su {borgo}. Stanotte non ci ha lasciato nessuno.',
      'Solo neve intatta davanti alle porte: stanotte non ci ha lasciato nessuno.',
      'La rocca ha retto: stanotte non ci ha lasciato nessuno.',
    ],
    eliminated: [
      'La rocca ha eliminato {x}.',
      'Il portone si apre sulla bufera: fuori {x}.',
      'Il consiglio dei montanari ha deciso: fuori {x}.',
      'Scudi battuti a terra, sentenza data: la rocca ha eliminato {x}.',
    ],
    nobody: ['Oggi non esce nessuno.', 'Il portone resta chiuso: oggi non esce nessuno.'],
    tie: [
      'Parità anche al ballottaggio: oggi non esce nessuno.',
      'Il consiglio si spezza in due come il ghiaccio: parità, oggi non esce nessuno.',
    ],
    winWolves: ['Di {borgo} resta una pietraia. E la pietraia respira.', 'I giganti si siedono sulla rocca: {borgo} non c’è più.'],
    winVillage: ['L’ultimo gigante è una montagna come le altre: {borgo} è salva.', 'Corni e idromele: a {borgo} la terra ha smesso di tremare.'],
    winSolo: ['Giganti e montanari a terra: sotto il ponte di {borgo} ride il Troll.', 'Il pedaggio adesso si paga al Troll: {borgo} è sua.'],
  },
  story: {
    intro: 'Così raccontano i vecchi di {borgo}: erano in {n} dietro le mura, quell’inverno, e qualcuno aveva il cuore di granito (giganti travestiti: {lupi}).',
    endings: {
      lupi: 'I giganti furono tanti quanti gli altri, si alzarono in piedi e {borgo} crollò. Vincono i giganti.',
      villaggio: 'L’ultimo gigante tornò pietra e su {borgo} smise di nevicare. Vince la rocca.',
      criceto: 'Giganti e montanari si sfinirono a vicenda, e dal ponte di {borgo} uscì il Troll. Vince il Troll.',
    },
    revealWolf: 'La pelle si crepò, e sotto c’era granito: un gigante!',
    lines: {
      braccia: ['I giganti restarono immobili come montagne: nessuna vittima, ma le monete della rocca sparirono.'],
      ucciso: [
        'Una mano di pietra scoperchiò il tetto di {x}.',
        '{x} scambiò un piede per una collina. Fu l’ultimo errore.',
        'Al mattino, dove dormiva {x}, c’era un’impronta profonda un metro.',
      ],
      salvatoTenente: ['Il pugno dei giganti calò su {x}, ma sotto c’era lo scudo del Portascudo.', 'Il Portascudo piantò i piedi davanti alla porta di {x}, e la porta resse.'],
      salvatoScudo: ['Il pugno calò su {x}, ma lo scudo comprato con le monete resse.'],
      trasformato: ['La montagna chiamò, e {x}, il Mezzosangue, rispose: la sua pelle si fece pietra.'],
      zittito: ['Il gelo dei giganti chiuse la gola a {x} per un giorno.', 'Il giorno dopo le parole di {x} erano congelate.'],
      traccia: ['I giganti lasciarono schegge di granito sulla soglia di {x}.'],
      visioneLupo: ['Le rune cadute per {x} pesavano come macigni: un gigante!', 'La Runista sentì la pietra sotto la pelle di {x}.'],
      visioneTraccia: ['Le rune gridarono «gigante» su {x}… ma le schegge erano una messinscena.'],
      visioneNo: ['La Runista lanciò le rune per {x}: carne e ossa, nient’altro.', 'Le rune su {x} caddero leggere.'],
      fiutato: ['I montanari misurarono le impronte di {x}: troppo grandi. Una moneta per la rocca.'],
      diviso: ['Ogni montanaro seguiva impronte diverse: la rocca era divisa.'],
      doppioVoto: ['La rocca spese le monete: il pugno di {x} sul tavolo valse doppio.'],
      scudo: ['Con le monete la rocca forgiò uno scudo per {x}.'],
      rimanda: ['Nessun accordo sulle monete: restarono sotto il ghiaccio.'],
      eliminato: ['Il portone si aprì sulla bufera, e {x} dovette attraversarlo.', 'Il consiglio batté gli scudi: condanna per {x}.', 'Tutti gli sguardi della sala finirono su {x}.'],
      salviParita: ['Parità anche al ballottaggio: il portone rimase chiuso.'],
      salvi: ['Quel giorno la rocca non cacciò nessuno.'],
      gufo: ['Il Corvo girò tre volte sul tetto di {x}: il giorno dopo, ballottaggio.'],
      pelliccia: ['I giganti colpirono {x} e si scheggiarono le nocche: era il Troll.'],
      smascherato: ['Le rune svelarono {x}: il Troll diventò pietra prima dell’alba.'],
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

/** "Si sveglia Cassandra", "Si svegliano i lupi". */
export function wakeTitle(role: Role, u: Universe): string {
  return `${role === 'lupo' ? 'Si svegliano' : 'Si sveglia'} ${u.cast[role].the}`;
}

const QUESTION: Partial<Record<Role, string>> = {
  lupo: ', chi volete uccidere?',
  tenente: ', chi vuoi proteggere?',
  lupetto: '.',
  veggente: ', di chi vuoi sapere?',
  gufo: ', chi vuoi mandare al ballottaggio?',
};

/** La chiamata notturna del narratore per un ruolo. */
export function wakeCall(role: Role, u: Universe): string {
  return `Buongiorno ${u.cast[role].call}${QUESTION[role] ?? '.'}`;
}

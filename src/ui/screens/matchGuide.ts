import { CAST, EXTRA_ROLES, MAX_GHOSTS, MAX_PLAYERS, MIN_PLAYERS, SUSPECT_ROLES, listNames, type Role } from '../../logic';

export interface Chapter {
  title: string;
  role: Role | 'monete';
  /** L'essenziale, da leggere a colpo d'occhio. */
  brief: string[];
  /** Le stesse cose per intero, con i casi particolari. */
  steps: [string, string][];
  example: string;
}

/** `trail`: i lupi possono lasciare la falsa traccia. */
export function matchGuide(coins: boolean, trail = true): Chapter[] {
  const chapters: Chapter[] = [
    {
      title: 'Preparazione', role: 'cittadino',
      brief: [
        `Giocate in ${MIN_PLAYERS}–${MAX_PLAYERS}, più chi narra: una persona o l’app.`,
        'Nel mazzo ci sono sempre un veggente, un tenente e almeno un lupo. Gli altri sono cittadini o ruoli a scelta.',
        'Ognuno guarda la propria carta e la tiene segreta.',
      ],
      steps: [
        ['Scegliete chi narra', `Giocate in ${MIN_PLAYERS}–${MAX_PLAYERS}, oltre a chi narra. Al tavolo, affidate il telefono a chi guida la partita. Online condividete il codice della stanza e scegliete se narra l’app o una persona al tavolo. Se siete lontani narra l’app, e per parlare usate una chiamata.`],
        ['Componete il mazzo', 'Inserite un veggente, un tenente e almeno un lupo. L’app suggerisce un lupo fino a 7 giocatori, due da 8, tre da 14 e poi uno in più ogni sei, se c’è posto. Completate il mazzo con i cittadini.'],
        ['Scegliete le varianti', `Ogni ruolo facoltativo sostituisce un cittadino. Per inserire tutti i ${EXTRA_ROLES.length} ruoli facoltativi con un solo lupo servono ${EXTRA_ROLES.length + 3} giocatori. I fantasmi non sono carte: se li attivate, lo diventano i primi ${MAX_GHOSTS} che escono dal gioco e non stanno con i lupi.`],
        ['Guardate la vostra carta', 'Tenetela segreta. Chi narra può segnare subito le assegnazioni oppure scoprire i ruoli alla prima chiamata notturna. Online ciascuno legge la propria carta sul telefono. Con il Narratore Automatico i lupi vedono il branco aggiornato anche da morti.'],
      ],
      example: 'Giocano in sette. Marco è il lupo, Anna è il veggente e Sara è il tenente. Luca, Eva, Nico e Lia sono cittadini. Solo chi narra conosce tutte le carte.',
    },
    {
      title: 'La prima notte', role: 'lupo',
      brief: [
        'Tutti chiudono gli occhi. Chi narra chiama un ruolo alla volta.',
        'I lupi scelgono insieme una vittima.',
        'Il tenente protegge una persona.',
        'Il veggente chiede se una persona è un lupo.',
        'Poi tocca agli altri ruoli in gioco.',
      ],
      steps: [
        ['«Chiudete gli occhi»', 'Il narratore chiama un ruolo alla volta. Al tavolo, aprite gli occhi solo alla vostra chiamata, indicate la scelta in silenzio e richiudeteli alla buonanotte. Online seguite le richieste sullo schermo.'],
        ['I lupi attaccano', `Il branco concorda una vittima viva che non sia un lupo.${trail ? ' Una volta a partita può lasciare una falsa traccia su un non lupo vivo, che quella notte apparirà come lupo al veggente. Sul veggente e sul mitomane già veggente la traccia si spreca.' : ''}`],
        ['Il tenente protegge', 'Sceglie una persona, anche se stesso. Non può proteggere la stessa persona due notti di fila. Se c’è il lupetto, ora riceve il segnale della trasformazione.'],
        ['Il veggente indaga', 'Indica un’altra persona viva. Il narratore risponde in segreto con un sì o un no alla domanda «È un lupo?». La risposta rimane privata.'],
        ['Prima di svegliare il villaggio', 'Seguite le altre chiamate indicate dall’app. Il mitomane sceglie chi imitare la prima notte, e di nuovo solo se torna in vita. Le trasformazioni e i cambi di potere valgono dall’alba. Per i confronti della pettegola conta la fazione di inizio notte.'],
      ],
      example: 'Marco attacca Luca. Senza conoscere la scelta del lupo, Sara protegge proprio Luca. Anna interroga Eva e riceve un no. Nessuno parla.',
    },
    {
      title: 'Il risveglio', role: 'tenente',
      brief: [
        'Chi narra dice chi è uscito nella notte, mai il suo ruolo né la causa.',
        'Chi esce non parla, non vota e tiene la carta segreta.',
        'Se nessuno ha ancora vinto, comincia il giorno.',
      ],
      steps: [
        ['Prima di annunciare i nomi', 'L’app risolve attacco e protezioni, poi lo sguardo del veggente. Se muore una persona legata da Cupido, muore anche l’altra. Infine si applica l’eventuale risurrezione.'],
        ['«Buongiorno villaggio»', 'Chi narra annuncia i morti e chi torna in gioco, senza svelare ruoli o cause. Legge gli eventuali avvisi del gufo, della pettegola, del fantasma e del burattinaio.'],
        ['Chi esce', 'Non parla, non vota e tiene la carta segreta. Di notte dorme come gli altri e scopre i ruoli solo a fine partita. Se giocate con i fantasmi, i primi tre che escono lo diventano, tranne chi sta con i lupi: dalla notte seguente aprono gli occhi quando vengono chiamati e scelgono insieme chi spaventare. Controllate se qualcuno ha vinto. Se la partita continua, passate al giorno.'],
      ],
      example: '«Stanotte non è morto nessuno». Il narratore non dice che Sara ha salvato Luca. Tutti e sette possono discutere e votare.',
    },
  ];
  chapters.push(
    {
      title: 'Discussione e voto', role: 'truccavoti',
      brief: [
        'Discutete: chi è vivo può accusare, difendersi o bluffare.',
        'Votate una persona, oppure astenetevi.',
        'Esce chi ha più voti di tutti: ne basta uno in più degli altri.',
        'Se in testa c’è parità, si rivota una volta solo tra i pari. Se resta la parità, di solito non esce nessuno.',
      ],
      steps: [
        ['Confrontate i sospetti', 'Chi è vivo può accusare, difendersi o bluffare. Il veggente può raccontare ciò che ha scoperto, ma rischia di attirare l’attenzione dei lupi.'],
        ['Votate', 'Scegliete un’altra persona viva oppure astenetevi. Con tre vivi o meno all’alba lo spavento si annulla e votano tutti. Chi è spaventato non parla e non vota: può essere votato. Esce chi ha più voti di tutti: ne basta uno in più degli altri, anche se sono pochi. Chi si astiene lascia decidere gli altri.'],
        ['Se in testa c’è parità', 'Si rivota una volta, solo tra i più votati alla pari. Se resta la parità, o nessuno vota, non esce nessuno, salvo l’intervento del gufo o il ballottaggio decisivo.'],
        ['Se interviene il gufo', 'Se il suo indicato è vivo e non è in testa, sfida al ballottaggio chi ha più voti, che quindi non esce subito. Se tutti si astengono, si vota solo sull’indicato: esce se i voti sono più delle astensioni.'],
        ['Ballottaggio decisivo', 'Al terzo giorno consecutivo senza morti né risurrezioni, oggi esce qualcuno. Se al ballottaggio resta la parità si sorteggia tra i primi, anche a zero voti. Se al primo turno nessuno vota, vanno al ballottaggio tutti i vivi. Se però il gufo ha indicato una persona viva, vale la sua regola: con chi ha più voti si sfidano solo in due. Se l’indicato è l’unico nome, ci va da solo ed esce.'],
        ['Chi esce?', 'A ogni conta, ballottaggio compreso, applicate lo scambio del truccavoti prima di decidere chi esce. Se al ballottaggio resta la parità nessuno è eliminato, salvo in quello decisivo. Chi narra annuncia solo il nome: il ruolo di chi esce resta segreto fino alla fine, qualunque sia. Dopo il voto controllate di nuovo la vittoria.'],
      ],
      example: 'Si vota in sette. Luca riceve tre voti, Marco due, Eva uno e Lia uno. Esce Luca, che ne ha uno più di Marco. Con due voti a testa avrebbero rivotato solo su loro due. Il lupo è ancora vivo e restano sei persone.',
    },
    {
      title: 'La notte successiva', role: 'medium',
      brief: [
        'Si ricomincia: notte, risveglio, voto, finché qualcuno vince.',
        'Dalla seconda notte agiscono anche il medium e la guaritrice, e la pettegola può confrontare due persone.',
      ],
      steps: [
        ['Il ciclo ricomincia', 'Se nessuno ha vinto, richiudete gli occhi. Ripetete la notte, il risveglio e il voto. Chi narra continua a chiamare anche i ruoli morti o con poteri già usati, lasciando qualche secondo di silenzio.'],
        ['Dalla seconda notte', 'Il medium scopre se chi è uscito al voto era un lupo. Ogni due nomi indicati dalla pettegola si annuncia un confronto, poi si ricomincia con altri due. La guaritrice può riportare in vita una persona già morta prima di questa notte, al massimo due volte a partita. Chi risorge mantiene il ruolo che aveva alla morte, anche se era un lupetto trasformato; solo il mitomane torna quello dell’inizio e sceglie di nuovo. I poteri usati non si ricaricano. Se era un fantasma smette di esserlo, e il suo posto va a chi esce dopo.'],
      ],
      example: 'Marco attacca Nico. Sara protegge Anna. Anna interroga Marco e riceve un sì. All’alba esce Nico. Restano cinque giocatori.',
    },
    {
      title: 'La fine della partita', role: 'criceto',
      brief: [
        'Il villaggio vince quando non resta vivo nessun lupo.',
        'I lupi vincono quando sono almeno tanti quanti tutti gli altri vivi.',
        'Il criceto mannaro e lo scemo del villaggio vincono a modo loro: lo spiegano le loro carte.',
      ],
      steps: [
        ['Le due fazioni', 'Il villaggio vince quando non restano lupi vivi. I lupi vincono quando sono almeno tanti quanti tutti gli altri vivi. Indemoniato e truccavoti vincono col branco ma nel conteggio sono non lupi. Se nessuna condizione è soddisfatta, continuate a giocare.'],
        ['Il criceto mannaro', 'Se vincono i lupi e il criceto è ancora vivo, vince insieme a loro. Se vince il villaggio perde, anche da vivo.'],
        ['Lo scemo del villaggio', 'Se vince il villaggio e lo scemo è fuori perché eliminato al voto, anche per uno scambio, vince insieme al villaggio. Se torna in vita deve farsi eliminare di nuovo. Se è vivo, è morto in un altro modo o vincono i lupi, perde.'],
        ['Per la prossima partita', 'Dopo almeno dieci partite, se i lupi vincono più del 70% delle volte provate a toglierne uno. Se domina il villaggio, provate ad aggiungerne uno.'],
      ],
      example: 'Anna accusa Marco. Su cinque voti, tre bastano per eliminarlo. Era l’unico lupo. Vince il villaggio, compresi Luca e Nico.',
    },
  );
  if (coins) chapters.push({
    title: 'Party · le monete del villaggio', role: 'monete',
    brief: [
      'Di notte ogni persona viva indica in segreto un sospettato.',
      'Se il più indicato era un lupo, il villaggio guadagna una moneta. Se ne tengono al massimo due.',
      'Con due monete, di giorno, il villaggio può comprare un doppio voto o uno scudo.',
      'Una volta a partita, se c’è almeno una moneta, i lupi possono rinunciare all’attacco e farle sparire.',
    ],
    steps: [
      ['Cosa cambia', 'In modalità Party seguite le regole della Classica e aggiungete questi passaggi a ogni turno. Ruoli e condizioni di vittoria restano uguali.'],
      ['Di notte, prima dei lupi', 'Ogni persona viva indica in segreto un sospettato o si astiene. Nessuno viene eliminato dai sospetti.'],
      ['Braccia incrociate', 'Se c’è almeno una moneta, una volta a partita i lupi possono rinunciare all’attacco. Le monete spariscono e quella notte non se ne guadagnano.'],
      ['All’alba, contate i sospetti', `Valgono le scelte di chi era vivo a inizio notte con questi ruoli: ${listNames(SUSPECT_ROLES.map(r => CAST[r].name))}. Se un solo nome è in testa ed era già un lupo, guadagnate una moneta, fino a due. In parità non guadagnate nulla.`],
      ['Di giorno, con due monete', 'Prima del voto di eliminazione scegliete il potere e poi chi lo riceve. Chi è spaventato non vota. Serve la maggioranza assoluta di chi può votare. Se rimandate o manca la maggioranza dopo il ballottaggio, conservate le monete. Dopo la spesa tornate a zero.'],
      ['Doppio voto o scudo?', 'Il doppio voto vale in entrambi i turni di eliminazione e aumenta anche il peso totale. Lo scudo ferma il morso e la trasformazione la notte seguente, ma non lo sguardo del veggente sul criceto né la morte per il legame di Cupido.'],
    ],
    example: 'Tre cittadini hanno sospettato Marco e uno ha indicato Eva. Il villaggio guadagna una moneta. Il narratore non rivela il nome di Marco. Per spendere bisogna aspettare la seconda moneta.',
  });
  return chapters;
}

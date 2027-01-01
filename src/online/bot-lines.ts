import type { Seen } from './protocol';

/**
 * Le frasi dei bot difficili. Chi le dice e quando lo decide bots.ts.
 * {x} e {y} sono persone, {ruolo} e {Ruolo} una carta con l'articolo. Dei giocatori non si conosce il genere: niente
 * «sono stanco» o «sei bravo». Nelle chiacchiere niente che sembri una carta dichiarata: quello si dice solo di proposito.
 */

/** Come si sente chi parla: il carattere, finché non si arrabbia. */
export type Tone = 'calmo' | 'ansioso' | 'ironico' | 'irritato' | 'furioso';
/** Uguali per tutti, o secondo l'umore: `tutti` vale sempre. */
export type Lines = readonly string[] | Partial<Record<Tone | 'tutti', readonly string[]>>;

/** Perché si sospetta di {x}; {y} è chi l'ha fatto capire. */
export const ACCUSE = {
  visione: ['{y} dice che è {x}, e io ci credo.', 'Dopo quello che ha detto {y}, per me è {x}.', 'Mi basta la parola di {y}: {x}.', 'Le parole di {y} pesano. Io voto {x}.', 'Se {y} ha ragione, {x} non vede l’alba di domani.'],
  versione: [
    '{x} ha cambiato versione. Chi dice la verità non ne ha bisogno.', 'Prima una carta, poi un’altra: {x} non me la racconta giusta.', 'La storia di {x} non sta in piedi. Io voto lì.',
    'Due carte in una partita sola? {x}, deciditi.', 'Ho buona memoria: {x} prima diceva altro.', 'Chi mente deve ricordarsi cosa ha detto. {x} se l’è scordato.',
  ],
  confessa: [
    'L’ha detto da sé: {x} sta con i lupi.', 'Se {x} scherzava, ha scelto il giorno sbagliato.', 'Una confessione così non la ignoro: voto {x}.', 'Forse {x} ci prende in giro, ma io non rischio.', 'Grazie della sincerità, {x}. Il mio voto è tuo.',
    'Cosa aspettiamo? {x} ce l’ha detto in faccia.', 'Io le confessioni le prendo sul serio, {x}.',
  ],
  istinto: [
    'Non ho prove, ma {x} non mi convince.', 'Se devo fare un nome, faccio {x}.', 'A pelle dico {x}.', 'Io terrei d’occhio {x}.', '{x} oggi ha una calma sospetta.', 'Mi sbaglierò, ma il mio dubbio è {x}.',
    'C’è qualcosa in {x} che non mi torna.', '{x} pesa troppo le parole.', 'Il mio istinto dice {x}, e di solito ci prende.', 'Quando parla {x} mi si drizzano i capelli.', '{x}, hai un modo di guardare la gente che non mi piace.',
    'Da stamattina continuo a pensare a {x}.', 'Ho un tarlo in testa, e si chiama {x}.', 'Chiamatela fissazione, ma io vedo solo {x}.', 'Mettiamola così: accanto a {x} stanotte non dormirei.',
  ],
  accuse: ['Anche a me {x} non convince.', 'Su {x} sono d’accordo con chi ha già parlato.', 'Stavo per dirlo io: {x}.', 'Allora non me lo sono immaginato: {x} puzza anche a voi.', 'Mi togliete le parole di bocca: {x}.', 'Ecco, {x}. Ci pensavo anch’io.'],
  tanti: [
    'In tanti sospettano di {x}. Forse un motivo c’è.', 'Su {x} la pensiamo quasi tutti uguale. Votiamo.', 'Mi unisco: {x}.', 'Troppi dubbi su {x} per far finta di niente.', 'Se lo dicono tutti, qualcosa vorrà dire: {x}.', '{x}, hai mezzo tavolo contro. Fatti una domanda.',
  ],
  voci: ['Ripenso ai confronti della pettegola: per me il problema è {x}.', 'Se la voce del mattino è giusta, {x} sta con i lupi.', 'Le voci girano per un motivo, e portano a {x}.', 'Mettete insieme i confronti della pettegola: esce {x}.'],
  bugia: ['Quello che ha detto {x} non torna. Io voto lì.', 'Qualcuno sta mentendo, e secondo me è {x}.', 'La versione di {x} fa acqua da tutte le parti.', '{x} ha detto una bugia, e si vede.', 'Non mi bevo la storia di {x}.'],
  scagionato: ['{y} ha mentito, e difendeva {x}. Per me sono d’accordo.', 'Se {y} era dalla parte dei lupi, perché scagionava {x}?', 'Chi proteggeva {y}? {x}. Fate due conti.', '{y} copriva {x}: uno più uno fa due.'],
  mia: ['Ve lo ripeto: {x} è un lupo.', 'Io so quello che ho visto: votiamo {x}.', 'Non è un’opinione: {x} è un lupo.', 'Ci metto la faccia: {x} è un lupo.', 'Cos’altro vi serve? {x} è un lupo!'],
  rabbia: ['{x} si scalda troppo. Chi si arrabbia così nasconde qualcosa.', 'Tutta questa rabbia, {x}, mi fa pensare male.', 'Chi ha la coscienza a posto non urla come {x}.', 'Ho toccato un nervo scoperto? {x} ha perso la testa in un attimo.'],
} as const;

/** Come spiega i suoi sospetti a chi glielo chiede. {x} è la persona sospettata, {y} chi l'ha fatto capire. */
export const EXPLAIN: Record<keyof typeof ACCUSE, readonly string[]> = {
  visione: ['Perché {y} ha parlato chiaro su {x}, e io ci credo.', 'Semplice: {y} ha fatto il nome di {x}, e finora la sua storia regge.'],
  versione: ['Perché {x} ha detto due cose diverse. Ti sembra normale?', 'Perché una storia vera non cambia, e quella di {x} è cambiata.'],
  confessa: ['Perché {x} l’ha ammesso davanti a tutti. Che altro serve?', 'Hai sentito {x}? Ha fatto tutto da sé.'],
  istinto: ['Te lo dico sinceramente: è una sensazione, ma su {x} è forte.', 'Prove non ne ho. Ma {x} mi dà i brividi.', 'Perché {x} parla tanto per non dire niente.', 'Guarda come reagisce {x} quando si fa il suo nome.'],
  accuse: ['Perché non sono l’unica persona a dubitare di {x}.', 'Ho ascoltato gli altri, e su {x} hanno ragione.'],
  tanti: ['Perché quando tanti indicano {x}, io ascolto.', 'Siamo in tanti a pensarlo di {x}. Coincidenza?'],
  voci: ['Per i confronti del mattino: portano tutti a {x}.', 'Perché la pettegola non parla a vuoto, e il conto torna su {x}.'],
  bugia: ['Perché {x} ha detto una cosa che non può essere vera.', 'Perché ho confrontato le versioni, e quella di {x} non regge.'],
  scagionato: ['Perché {y} mentiva, e difendeva proprio {x}.', 'Chiediti perché {y} proteggeva {x}.'],
  mia: ['Perché lo so. {x} è un lupo, e ve l’ho già detto.', 'Non è un sospetto: su {x} ho la certezza.'],
  rabbia: ['Perché {x} ha perso la calma troppo in fretta.', 'Hai visto come urlava {x}?'],
};

/** Con una carta, una scoperta o un'accusa precisa. */
export const SAY = {
  appoggio: ['Mi fido di {y}: voto {x}.', 'Se {y} dice il vero, oggi si vota {x}.', '{y} mi convince. Punto su {x}.', 'Io sto con {y}: fuori {x}.', 'Avete sentito {y}? Allora {x}, senza discutere.', 'Finalmente una certezza. Grazie {y}: io voto {x}.', '{y} ha rischiato per noi. Il minimo è votare {x}.'],
  ricordo: ['Non dimentichiamo le parole di {y}: {x} è un lupo.', '{y} ce l’aveva detto: il problema è {x}.', 'Ripenso a quello che ha detto {y}. Voto {x}.', 'Perché nessuno parla più di quello che ha detto {y}? Il nome era {x}.'],
  rivali: ['Fra {x} e {y} uno mente. Io credo a {y}.', 'Due versioni diverse: mi convince di più {y}, quindi {x} mente.', 'O {x} o {y}, non si scappa. E io dico {x}.', 'Uno dei due ci prende in giro. Secondo me è {x}, non {y}.'],
  dubbio: [
    '{x} parla con troppa sicurezza. Non mi fido.', 'E se fosse {x} a mentire? Un lupo direbbe proprio così.', 'Andiamoci piano: chi ci garantisce che {x} dica il vero?',
    'Comodo, {x}. Troppo comodo.', 'Vi bevete tutto quello che dice {x}? Io no.', 'Anche i lupi sanno raccontare belle storie, vero {x}?', 'Prima di seguire {x}, pensiamoci due volte.',
  ],
  risposta: [
    '{x} si sbaglia o mente: non sono un lupo.', 'Io un lupo? Guardate piuttosto chi mi accusa: {x}.', 'Non sono un lupo. Se mi mandate fuori per le parole di {x}, domani ve ne pentite.',
    '{x}, questa è una bugia, e lo sai benissimo.', 'Ma cosa stai dicendo, {x}? Non è vero!', '{x} si inventa tutto. Domani, quando sarà tardi, ve ne accorgerete.', 'Un’accusa così grave, {x}, e nemmeno ti trema la voce.',
  ],
  smentita: ['{x} mente: {ruolo} sono io.', 'Non credete a {x}. {Ruolo} sono io.', 'Ah sì, {x}? Strano, perché {ruolo} sono io.', 'Questa è bella: {x} mi ruba la carta. {Ruolo} sono io!', 'Fermi tutti: {ruolo} sono io, non {x}.'],
  controaccusa: ['{x} mente: {ruolo} sono io, e il lupo è {x}.', 'Non credete a {x}: {ruolo} sono io, e stanotte ho visto che il lupo è {x}.', 'Bel tentativo, {x}. Ma {ruolo} sono io, e il lupo sei tu.'],
  battuta: [
    'Stanotte ho sognato di correre nel bosco a quattro zampe. Bellissimo.', 'Se volete votarmi fate pure, io non mi offendo.', 'Strano, stamattina non ho fame: devo aver mangiato bene stanotte.', 'Non dico di essere un lupo. Ma nemmeno di non esserlo.',
    'Votate me, dai, che oggi non avevo programmi.', 'Ho un certo prurito dietro l’orecchio. Sarà la luna.', 'Scusate il pelo sul divano, non so di chi sia.', 'Qualcuno ha visto il mio osso? Cioè, il mio pranzo.', 'Io al vostro posto mi voterei.',
    'Auuu. Scusate, mi è scappato.', 'Che denti grandi che ho, oggi.', 'Un voto a me e passa la paura. Forse.', 'Sono l’unica persona interessante qui: votatemi.', 'Mi alleno a ululare da una settimana. Volete sentire?',
  ],
  prima: ['Sono {ruolo}.', 'Ve lo dico chiaro: sono {ruolo}.', 'È ora che lo sappiate: sono {ruolo}.', 'Basta segreti: sono {ruolo}.', 'Rischio grosso a dirlo, ma sono {ruolo}.', 'Fate silenzio un attimo: sono {ruolo}.'],
  ripeto: ['Ve l’ho già detto: sono {ruolo}.', 'Non cambio versione: sono {ruolo}.', 'Sempre la stessa risposta: sono {ruolo}.', 'Quante volte devo ripeterlo? Sono {ruolo}.'],
  ruolo: [
    'Il mio ruolo me lo tengo: i lupi ascoltano.', 'Preferisco non dirlo adesso. Capirete perché.', 'Perché lo vuoi sapere proprio tu?', 'E farmi trovare dai lupi stanotte? No, grazie.', 'Se te lo dico, domani non ci sono più.',
    'Ogni cosa a suo tempo.', 'Prima dimmi il tuo.', 'Domanda interessante. Chi te l’ha suggerita, un lupo?', 'Su questo sto in silenzio, e fidati che conviene a tutti.', 'Non qui, non adesso.',
  ],
  voto: [
    'Non ho ancora deciso.', 'Aspetto di sentire gli altri.', 'Per ora non ho un nome.', 'Ci sto pensando, non mettermi fretta.', 'Bella domanda. Ho tre nomi e nessuna prova.', 'Se voto adesso, voto a caso.', 'Dammi un minuto: voglio vedere chi suda.',
  ],
  poi: ['Ho una novità.', 'Ascoltate.', 'Altra notte, altra notizia.', 'Questa la dovete sentire.', 'Silenzio un attimo, è importante.', 'Non vi piacerà, ma ve lo devo dire.'],
} as const;

export const FACT: Record<Seen['how'], (f: Seen) => string> = {
  visione: (f) => (f.wolf ? 'Ho guardato {x}: è un lupo!' : 'Ho guardato {x}: non è un lupo.'),
  spiriti: (f) => (f.wolf ? 'Gli spiriti dicono che {x} era un lupo.' : 'Gli spiriti dicono che {x} non era un lupo.'),
  imitazione: (f) => (f.seer ? 'Ho imitato {x}, che è il veggente: ora vedo anch’io.' : 'Ho imitato {x} e non è cambiato niente: non è un lupo, e nemmeno il veggente.'),
  guardia: () => 'Stanotte ho protetto {x} e non è morto nessuno: secondo me volevano {x}, che quindi non è un lupo.',
};

/** Come si comincia una frase quando l'umore si fa sentire. Devono stare davanti a qualsiasi frase. */
export const OPENERS: Record<Tone, readonly string[]> = {
  calmo: ['Ci ho pensato bene.', 'Ragioniamo.', 'Con calma.', 'Dico la mia.', 'Un attimo.'],
  ansioso: ['Oddio.', 'Mi trema la voce, ma lo dico.', 'Aiuto.', 'Non uccidetemi per questo.', 'Ho il cuore in gola.'],
  ironico: ['Che spettacolo.', 'Allora, vediamo.', 'Sorpresa sorpresa.', 'Ma che bella giornata.', 'Popcorn alla mano.'],
  irritato: ['Uffa.', 'Adesso basta.', 'Ora parlo io.', 'Sentite.', 'Mi sto innervosendo.'],
  furioso: ['BASTA!', 'Ma state scherzando?!', 'Ora mi sentite!', 'Non ne posso più!', 'Ma siamo seri?!'],
};

/** Tutto il resto della discussione: risposte, litigi, domande e sfoghi. */
export const TALK = {
  /* ---- A chi si rivolge a lui: {x} è chi ha parlato ---- */
  accusato: {
    calmo: [
      '{x}, ti sbagli. Guarda meglio.', 'Capisco il dubbio, {x}, ma stai perdendo tempo con me.', 'Non sono un lupo, {x}. Se vuoi ti spiego come ragiono.', '{x}, portami una prova e ne parliamo.', 'Accetto l’accusa, {x}, ma non la condivido.',
      'Se voti me, {x}, domani il villaggio ha un alleato in meno.', 'Va bene sospettare, {x}. Ma hai guardato anche gli altri?', 'Ti rispondo con calma, {x}: no.', 'Pensaci, {x}: un lupo starebbe qui a discutere con te?',
      'Sei fuori strada, {x}, e intanto i lupi sorridono.',
    ],
    ansioso: [
      'No, no, no! {x}, ti giuro che non c’entro!', '{x}, ti prego, non farmi questo.', 'Io?! Ma perché io? {x}, cosa ho fatto?', 'Oddio, lo sapevo che prima o poi toccava a me. {x}, non è vero!', 'Mi batte il cuore a mille. {x}, sbagli persona!',
      'Non votatemi, vi prego! {x} si sbaglia!', '{x}, così mi fai stare male. Non sono un lupo!', 'Aspettate, aspettate, fatemi parlare! {x} ha capito male!', 'Perché tutti guardano me adesso? {x}, guarda cosa hai combinato!',
      'Non so come convincerti, {x}, ma è la verità!',
    ],
    ironico: [
      'Ah, {x}, quindi sono un lupo. E la coda dove la tengo?', 'Complimenti {x}, indagine lampo.', '{x}, il tuo fiuto è leggendario. Peccato che non funzioni.', 'Certo, {x}. E di notte volo anche, se ti interessa.', 'Mi hai preso, {x}. Anzi no.',
      'Che fantasia, {x}. Hai mai pensato di scrivere romanzi?', 'Grande teoria, {x}. Manca solo un pezzetto: la verità.', 'Ahah, {x}, questa la racconto ai nipoti.', 'Segnatevi la data: oggi {x} ha sbagliato tutto.', 'Votami pure, {x}. Domani rido io.',
    ],
    irritato: [
      'Senti {x}, comincio a stancarmi.', '{x}, hai una prova o parli tanto per parlare?', 'Ma che problema hai con me, {x}?', 'Un’altra accusa senza senso. Grazie, {x}.', '{x}, prima di puntare il dito guardati allo specchio.', 'Non mi piace il tuo tono, {x}.',
      'Mi dai sui nervi, {x}, sai?', 'Ti rispondo una volta sola, {x}: non sono io.', 'Facile accusare me, vero {x}?', 'Se continui così, {x}, il mio voto sai già dove va.', '{x}, stai tirando troppo la corda.',
    ],
    furioso: [
      '{x}, ORA BASTA! Non sono un lupo!', 'Ma come ti permetti, {x}?!', 'Sei una vergogna, {x}! Accusi la gente a caso!', 'Ho finito la pazienza, {x}! FINITA!', 'Ancora con questa storia?! {x}, mi hai stancato!', '{x}, se esco io te la faccio pagare anche da fantasma!',
      'Urlo quanto mi pare, {x}! Mi stai rovinando la partita!', 'Dillo guardandomi in faccia, {x}! Dillo!', 'Sai che ti dico, {x}? Il lupo sei TU!', 'Non ci vedo più dalla rabbia! {x}, chiudi quella bocca!', 'È INCREDIBILE! {x} spara nomi a caso e voi ascoltate!',
    ],
  },
  ancoraTu: {
    tutti: ['Ancora tu, {x}?', 'E due, {x}. Hai altro da dire o è un disco rotto?', '{x}, l’hai già detto. Ripeterlo non lo rende vero.', 'Ma ce l’hai con me, {x}?', '{x}, trovati un altro bersaglio.', 'Di nuovo? {x}, sembra una questione personale.'],
    irritato: ['{x}, hai deciso di perseguitarmi?', 'Sempre la stessa musica, {x}. Che noia.', 'Insisti, {x}? Allora insisto anch’io: guardate {x}.'],
    furioso: ['ANCORA?! {x}, lasciami in pace!', '{x}, un’altra parola e giuro che perdo la testa!', 'Basta, {x}, BASTA! Cambia disco!', 'Mi perseguiti da stamattina, {x}! Cosa vuoi da me?!', 'Lo vedete? {x} non ha altro da dire! Solo il mio nome!'],
  },
  insultato: {
    calmo: ['{x}, urlare non ti dà ragione.', 'Respira, {x}. Parliamone.', 'Non ti rispondo a tono, {x}.', 'Capisco la rabbia, {x}, ma non aiuta nessuno.', '{x}, quando hai finito di gridare ragioniamo.', 'Non è una gara a chi urla di più, {x}.', 'Ti ascolto, {x}. Ma a voce bassa.', 'Con la rabbia non si trovano i lupi, {x}.', 'Lascio perdere, {x}. Non voglio litigare.'],
    ansioso: ['Non urlare, {x}, mi metti paura!', 'Scusa, {x}, non volevo farti arrabbiare.', 'Ok ok, {x}, hai ragione tu, ma non gridare!', 'Mi fai tremare, {x}. Possiamo parlare piano?', 'Mi dispiace, {x}. Davvero.', 'Non ce la faccio quando si urla così, {x}…', 'Va bene, {x}, va bene! Ritiro tutto, basta che smetti!', '{x}, così mi fai venire un infarto!'],
    ironico: ['Uh, {x} si scalda. Qualcuno apra una finestra.', 'Che paura, {x}. Guarda come tremo.', '{x}, occhio alla pressione.', 'Bello spettacolo, {x}. Il bis quando?', 'Tranquilli, {x} abbaia ma non morde. O forse morde?', 'Respira col naso, {x}. Anzi, col muso.', 'Ti si è gonfiata una vena, {x}. Ti dona.', '{x}, urla più forte: là fuori non hanno sentito.'],
    irritato: ['Abbassa la voce, {x}.', 'Non parlarmi così, {x}.', 'Ah, adesso fai anche la voce grossa, {x}?', '{x}, con me questo tono non funziona.', 'Arrabbiati pure, {x}: io non cambio idea.', 'Chi urla ha torto, {x}. Di solito.',
      'Ti sembra il modo, {x}?', 'Attacchi perché non hai argomenti, {x}.', 'Se alzi la voce tu, {x}, la alzo anch’io.', 'Non mi faccio mettere i piedi in testa, {x}.', '{x}, risparmiami la scenata.', 'Ho capito, {x}: quando non sai cosa dire, gridi.', 'Guarda che ti sento benissimo, {x}. Ed è questo il problema.',
      'Continua pure, {x}. Stai facendo tutto da te.', 'E questo cosa dimostra, {x}? Niente.'],
    furioso: ['Urli a ME, {x}?! A ME?!', 'Vuoi litigare, {x}? E litighiamo!', 'Non osare, {x}! Non osare proprio!', 'Io almeno la faccia ce la metto, {x}! Tu?!', 'Chiudi la bocca TU, {x}!', 'Ma chi ti credi di essere, {x}?!', 'Benissimo, {x}! Da oggi con te ho chiuso!',
      'Ripetilo, {x}! Ripetilo se hai coraggio!', 'Tu a me non dici cosa fare, {x}! CHIARO?!', 'Ho sopportato abbastanza, {x}!', 'Ma senti chi parla! {x}, da quale pulpito!', 'Vai a urlare da un’altra parte, {x}!', 'Ma ti senti quando parli, {x}?! È RIDICOLO!', 'Io non mi calmo finché non esci da qui, {x}!',
      'Le tue minacce non mi fanno paura, {x}! Nemmeno un po’!', 'Hai acceso un incendio, {x}, e ora bruci!', 'Ma quanta cattiveria, {x}! QUANTA!', 'Stasera mi sogno la tua faccia, {x}, e sarà un incubo!', 'Bravi tutti, lasciate parlare {x}! Poi piangete!'],
  },
  calmato: {
    calmo: ['Io calma ne ho, {x}. È il tavolo che bolle.', 'Hai ragione, {x}. Andiamo avanti.', 'Certo, {x}. Una cosa alla volta.'],
    ansioso: ['Ci provo, {x}. Mi tremano le mani.', 'Facile a dirsi, {x}! Qui si muore!', 'Ok… respiro… ok. Grazie, {x}.'],
    ironico: ['Sono un laghetto di montagna, {x}.', 'Mai avuto il battito così basso, {x}.', 'Calma? {x}, sto solo scaldando la voce.'],
    irritato: ['Va bene, {x}. Ma che non si ripeta.', 'Mi calmo quando smettono di accusarmi, {x}.', 'D’accordo, {x}, conto fino a dieci. Uno…'],
    furioso: ['Calma un corno, {x}!', 'NON dirmi di calmarmi, {x}!', 'Io SONO la calma, {x}! LA CALMA!', 'Mi calmo quando mi chiedono scusa, {x}!'],
  },
  scuseAccettate: ['Scuse accettate, {x}.', 'Va bene, {x}. Mettiamoci una pietra sopra.', 'Apprezzo, {x}. Non è da tutti.', 'Acqua passata, {x}. Ora troviamo i lupi.', 'Dai, {x}, può capitare. Siamo tutti sotto pressione.', 'Mi fa piacere, {x}. Ci tenevo.', 'Ti perdono, {x}. Ma mi devi un favore.'],
  scuseRifiutate: ['Troppo tardi, {x}.', 'Delle tue scuse non so che farmene, {x}!', 'Prima mi accusi e poi chiedi scusa, {x}? Comodo!', 'Ci vuole altro, {x}. Molto altro.', 'Le scuse dei lupi non valgono, {x}.'],
  ringrazio: {
    calmo: ['Grazie, {x}. La fiducia la ricambio con i fatti.', 'Lo apprezzo, {x}.', 'Grazie {x}. Almeno qualcuno ascolta.'],
    ansioso: ['Grazie, {x}! Pensavo di non avere più nessuno!', '{x}, mi togli un peso enorme. Grazie!', 'Oh, {x}, finalmente una parola gentile.'],
    ironico: ['Finalmente qualcuno con buon gusto: {x}.', 'Grazie {x}, l’assegno arriva domani.', '{x}, così mi fai arrossire.'],
    irritato: ['Grazie, {x}. Almeno tu ragioni.', 'Visto? {x} ha capito. Gli altri no.', 'Meno male che c’è {x}, altrimenti me ne andavo.'],
    furioso: ['Lo sentite {x}?! LO SENTITE?! Io dico la verità!', 'Grazie, {x}! Gli altri dovrebbero vergognarsi!', '{x} è l’unica persona sana di mente qui!'],
  },
  spalleggiato: ['Visto? Non lo dico solo io. Grazie, {x}.', 'Bene, {x}, siamo in due.', '{x} ha capito al volo.', 'Con {x} ci si intende.', 'Menomale, {x}, cominciavo a parlare da me.', 'E con {x} siamo una squadra.'],
  contraddetto: {
    calmo: ['Rispetto il tuo parere, {x}, ma resto del mio.', 'Può darsi, {x}. Vedremo chi aveva ragione.', 'Spiegami dove sbaglio, {x}. Ti ascolto.'],
    ansioso: ['Dici, {x}? Ora mi fai venire il dubbio…', 'Non so, {x}, forse hai ragione… o forse no!', 'Mi confondi, {x}. Ero a un passo dal capire!'],
    ironico: ['{x}, la tua opinione è stata archiviata.', 'Ci mancava il parere di {x}.', 'Prendo nota, {x}. Fatto. Cancellato.'],
    irritato: ['Ah no, {x}? E allora sentiamo la tua.', '{x}, bravi tutti a dire di no. Un nome?', 'Strano, {x}, sei sempre dall’altra parte.', 'Chissà perché difendi proprio quel nome, {x}.'],
    furioso: ['E ALLORA DIMMELO TU, {x}!', 'Sempre contro di me, {x}! Sempre!', 'Non capisci niente, {x}! Niente!', 'Lo fai apposta, {x}, vero?!'],
  },
  credoDifesa: ['Va bene, {x}. Per ora ti credo.', 'D’accordo {x}, metto il tuo nome in fondo alla lista.', 'Quasi quasi mi convinci, {x}. Quasi.', 'Ok, {x}, sospendo il giudizio.', 'Lo dici bene, {x}. Ti do un giorno di fiducia.', 'Forse ho esagerato, {x}. Vediamo.'],
  nonCredoDifesa: ['Non mi basta, {x}.', 'Belle parole, {x}. Ma sono solo parole.', 'Un lupo direbbe la stessa identica cosa, {x}.', 'Più ti difendi, {x}, meno ci credo.', 'Non hai risposto, {x}. Hai solo parlato.', 'Hai finito, {x}? Perché io resto della mia idea.', 'Suona preparata, questa difesa, {x}.', 'Mi guardi negli occhi e menti, {x}.'],
  deriso: {
    tutti: ['Ridi, ridi, {x}. Ride bene chi ride ultimo.', 'Cosa c’è da ridere, {x}?', 'Se ti diverte così, {x}.', 'Almeno qualcuno si diverte. Buon per te, {x}.'],
    ironico: ['Lo so, {x}, sono uno spasso.', 'Applausi, grazie, {x}. Torno domani, se sopravvivo.', 'Ridiamo insieme, {x}, che tra poco si piange.'],
    irritato: ['Ti sembra il momento di ridere, {x}?', 'Non vedo il lato comico, {x}.'],
    furioso: ['C’È GENTE CHE MUORE E TU RIDI, {x}?!', 'Ridi ancora, {x}, e vedi dove finisce il mio voto!'],
  },

  /* ---- Risposte alle domande: {x} è chi chiede ---- */
  giaChiesto: ['Me l’hai già chiesto.', 'Ancora?', 'Di nuovo questa domanda?', 'Ma mi ascolti quando parlo?', 'Te lo ripeto, poi basta.'],
  percheNiente: ['Perché dico cosa? Non ho ancora accusato nessuno.', 'Io per ora ascolto, {x}. Non ho puntato il dito.', 'Spiegare cosa, {x}? Sto ancora osservando.', 'Non ho fatto nomi, {x}. Ma se insisti comincio dal tuo.'],
  notte: {
    tutti: [
      'Stanotte? Ho dormito male, come tutti.', 'Mi rigiravo nel letto contando i rumori.', 'Porta chiusa, sedia davanti e coperta fino al naso.', 'Ho fissato il soffitto fino all’alba.', 'Quello che faccio di notte lo dico quando serve, {x}.', 'Dormivo, {x}. Tu invece eri in giro?',
      'Ho sentito dei passi, ma non ho aperto. E chi apriva?', 'Domanda curiosa, {x}. E tu, cosa facevi?', 'Ho sentito un cane abbaiare e poi più niente. Mette i brividi.',
    ],
    ansioso: ['Non ho chiuso occhio! Ogni scricchiolio pensavo fosse finita!', 'Ero sotto il letto, {x}. Sì, sotto. Non ridere.'],
    ironico: ['Cena leggera, libro, nanna. Niente paesani, se è questo che chiedi.', 'Un giro di valzer e a letto presto. Basta così?'],
    irritato: ['Cos’è, un interrogatorio?', 'Ho dormito, {x}. O serve il tuo permesso?'],
    furioso: ['COSA VUOI CHE ABBIA FATTO, {x}?! HO DORMITO!'],
  },
  fidoSi: ['Sì, {x}. Di te mi fido, per ora.', 'Mi fido, {x}. Non farmene pentire.', 'Se devo scegliere una persona, {x}, scelgo te.', 'Sei fra i pochi su cui non ho dubbi, {x}.'],
  fidoBoh: ['Ni, {x}. Convincimi.', 'Non lo so, {x}. Sto ancora decidendo.', 'Mi fido al cinquanta per cento, {x}. Di quale metà, decidi tu.', 'Di questi tempi non mi fido nemmeno della mia ombra, {x}.', 'Chiedimelo domani, {x}. Se ci siamo ancora.'],
  fidoNo: ['No, {x}. Mi spiace.', 'Sinceramente, {x}? No.', 'Di te, {x}? Nemmeno un po’.', 'Se me lo chiedi, {x}, è perché sai già la risposta.', 'Stanotte non ti vorrei davanti alla mia porta, {x}.'],
  discolpa: {
    calmo: ['Va bene, {x}. Ho sempre detto quello che pensavo: rileggi le mie parole.', 'Non posso provarlo, {x}. Ma nessuno qui può farlo.', 'Ti rispondo, {x}: cerco i lupi dal primo giorno, come te.', 'Guarda chi voto, {x}, non come parlo.'],
    ansioso: ['Ti giuro, {x}, su quello che vuoi: non sono un lupo!', 'Cosa devo dire, {x}? Ho paura anch’io, come tutti!', 'Non sono capace di mentire, {x}! Divento di tutti i colori!'],
    ironico: ['Se fossi un lupo, {x}, avrei un alibi migliore.', 'La mia difesa, {x}? Il mio fascino.', '{x}, ti sembro il tipo che si alza di notte? Io a stento mi sveglio di giorno.'],
    irritato: ['Non devo giustificarmi con te, {x}.', 'Difendermi da cosa, {x}? Dalle tue fantasie?', 'E tu, {x}? Quando tocca a te difenderti?'],
    furioso: ['NON HO NIENTE DA DIMOSTRARE, {x}!', 'Io mi difendo da stamattina! Adesso difenditi TU, {x}!'],
  },

  /* ---- A chi parla di altri ---- */
  concordo: ['Ha ragione {y}: {x} non convince nemmeno me.', 'Sto con {y}. {x} deve spiegarci qualcosa.', '{y}, l’ho pensato anch’io di {x}.', 'Finalmente qualcuno lo dice! Sì, {y}: {x}.', 'Concordo con {y}. Occhi su {x}.', '{y} ha fiuto: {x} non mi piace.', 'Appoggio {y}. E {x} che dice?'],
  difendo: ['{x}, su {y} ti sbagli.', 'Lascia stare {y}, {x}. Cerca altrove.', 'Io {y} non l’attaccherei, {x}.', 'Perché proprio {y}, {x}? Non ha fatto niente.', 'Andiamoci piano con {y}, {x}. Un errore e domani siamo di meno.', 'No, {x}, {y} no. Ho altri nomi in testa.', '{x}, mi sembra che {y} ti serva da capro espiatorio.'],
  anchio: ['Anch’io mi fido di {y}, {x}.', 'D’accordo con {x}: su {y} niente da dire.', 'Sì, {x}. Per ora {y} mi sembra a posto.', '{y} non è il mio primo pensiero. Ha ragione {x}.'],
  nonMiFido: ['Ti fidi di {y}, {x}? Auguri.', '{x}, io su {y} non metterei la mano sul fuoco.', 'Che strano, {x}. Proprio {y} vai a difendere?', '{y}? No, {x}, non scherziamo.', 'Se {y} è un lupo, {x}, mi ricorderò di chi garantiva.'],
  credo: ['Io a {x} ci credo.', 'Mi sembra sincera la storia di {x}.', 'Ha senso quello che dice {x}.', 'Ok, {x}. La tua parola per me vale.', 'Finché nessuno smentisce, {x} dice il vero.', 'Grazie del coraggio, {x}.'],
  nonCredo: ['Mah, {x}. Non me la bevo.', '{x}, questa storia puzza.', 'Comodo dirlo adesso, {x}.', 'Facile parlare, {x}. Dimostralo.', 'Scusa {x}, ma non ci casco.', 'Sento odore di bluff. Vero, {x}?'],
  vedremo: ['Interessante, {x}. Vediamo se qualcuno smentisce.', 'Prendo nota, {x}. Domani vediamo se torna.', 'Potrebbe essere, {x}. Oppure no.', 'Hmm. {x}, ti tengo d’occhio, nel bene e nel male.'],
  confessione: ['Aspetta, {x}, lo hai detto davvero?!', 'Silenzio. Avete sentito {x}?', '{x}, o è uno scherzo o ti scavi la fossa.', 'Non so se ridere o scappare, {x}.', '{x}! Ma ti sembrano cose da dire?!'],
  pace: {
    tutti: [
      'Basta voi due! {x}, {y}, così vincono i lupi!', '{x}, {y}, avete finito?', 'Mentre {x} e {y} litigano, i lupi prendono appunti.', 'Qualcuno separi {x} e {y}.', '{x} e {y}, datevi la mano e andiamo avanti.', 'Uno fra {x} e {y} recita. Mi chiedo chi.',
    ],
    ansioso: ['Vi prego, {x}, {y}, non litigate! Mi viene da piangere!', 'Smettetela, {x} e {y}! Ho già abbastanza paura così!'],
    ironico: ['{x} contro {y}: accetto scommesse.', 'Che bella coppia, {x} e {y}. Quando le nozze?'],
    irritato: ['{x}, {y}, mi fate venire il mal di testa.', 'Io voglio trovare i lupi, non sentire {x} e {y} che si scannano.', '{x}, {y}, non siete soli a questo tavolo.', 'Possiamo parlare d’altro o {x} e {y} ne hanno ancora per molto?'],
    furioso: ['{x}! {y}! SILENZIO!', 'O la smettete, {x} e {y}, o voto tutti e due!', 'BASTA, {x}! E BASTA ANCHE TU, {y}!'],
    calmo: ['{x}, {y}, un respiro. Poi ognuno dice la sua.', 'Capisco tutti e due, {x} e {y}. Ma così non arriviamo da nessuna parte.', '{y}, lascia finire {x}. Poi tocca a te.'],
  },
  ecoCalma: ['Giusto, {x}. Calma, che la fretta aiuta i lupi.', 'Ha ragione {x}: uno alla volta.', 'Sì, abbassiamo i toni. Grazie, {x}.', 'Respiriamo tutti, come dice {x}.', 'Ci provo, {x}. Ma qualcuno qui mente, e mi dà fastidio.'],
  aiuto: ['Se qualcuno sa qualcosa, questo è il momento.', 'Chi ha visto qualcosa parli, {x} ha ragione.', 'Chi tace aiuta i lupi, {x}.', 'Magari chi sa ha paura, {x}. Anch’io ne avrei.', 'Vediamo chi risponde, {x}. E soprattutto chi no.'],
  rispondi: ['Sì, {x}, rispondi a {y}.', 'Bella domanda, {y}. {x}?', '{x}, adesso vogliamo sentirti.', 'Il silenzio di {x} dice già molto.', 'Ho le orecchie dritte, {x}.'],
  annuisco: ['Ecco, {x}, così si parla.', 'Bene così, {x}. Andiamo avanti.', 'Sento, {x}, sento.', 'Hmm. Continua, {x}.', '{x}, questo me lo segno.'],
  ecoPaura: ['Ho paura anch’io, {x}.', 'Coraggio, {x}. Siamo ancora in tanti.', '{x}, se ti consola, stanotte non dormo nemmeno io.', 'Paura di chi, {x}? Fai un nome.', 'Non sei l’unica persona a tremare, {x}.', 'Su, {x}, la paura è quello che vogliono i lupi.'],
  ecoRisata: ['Ahah, {x}, mi fai morire. Cioè, no.', 'Almeno {x} ci tiene allegri.', '{x}, c’è poco da scherzare.', 'Bella, {x}. Ora torniamo seri.', 'Ride chi non ha niente da perdere, {x}. O chi ha le zanne.', 'Ammetto che questa faceva ridere, {x}.'],
  ecoLutto: ['Già, {x}. Ci penso anch’io.', 'Lo so, {x}. Facciamolo per chi non c’è più.', 'Non me lo ricordare, {x}, che mi si stringe il cuore.', 'Piangiamo dopo, {x}. Adesso troviamo chi è stato.'],
  ecoFretta: ['Sì, {x}, decidiamo.', 'Con la fretta si sbaglia, {x}.', '{x} ha ragione: fuori i nomi.', 'Perché tutta questa fretta, {x}?', 'D’accordo, {x}. Ma a caso non voto.'],
  ecoSfogo: ['Ti capisco, {x}.', 'Sfogati, {x}, che fa bene.', '{x}, così però non si ragiona.', 'Hai ragione a prendertela, {x}.', 'Anche a me saltano i nervi, {x}.', 'Su, {x}, non fare così.'],

  /* ---- Da sé ---- */
  umore: {
    calmo: [
      'Mettiamo in fila i fatti, poi votiamo.', 'Chi parla troppo e chi non parla affatto: io guardo lì.', 'Un errore oggi lo paghiamo stanotte.', 'Ascolto tutti, poi decido.', 'Non facciamoci prendere dal panico.', 'Un nome buttato a caso vale meno di un silenzio.',
      'Ricordatevi chi vota chi. Le parole volano.', 'I lupi sono pochi, ma si coprono a vicenda.', 'Provate a pensare come un lupo: chi vorreste fuori oggi?', 'Ho l’impressione che la verità sia già stata detta, e nessuno l’abbia notata.', 'Se sbagliamo insieme, almeno impariamo qualcosa.',
      'Io preferisco un dubbio sincero a una certezza sospetta.', 'Chi ha cambiato idea più volte da stamattina? Pensateci.', 'Facciamo così: ognuno un nome e un motivo.', 'La notte è lunga. Usiamo bene il giorno.', 'Le accuse vanno bene, gli insulti no.',
      'C’è chi segue la corrente. A me interessa chi la spinge.', 'Guardate chi sta in silenzio quando si fa un nome.', 'Anche il silenzio è una risposta.', 'Chi difende chi? Di solito si capisce tutto da lì.', 'Non ho fretta. Ho memoria.', 'Una cosa è certa: qualcuno qui recita molto bene.',
      'Se tutti la pensano uguale, c’è da preoccuparsi.', 'Io il mio voto lo do a mente fredda.',
    ],
    ansioso: [
      'Ho un brutto presentimento.', 'E se stanotte tocca a me?', 'Mi tremano le gambe, scusate.', 'Non riesco a guardarvi in faccia senza pensare al peggio.', 'Ogni volta che qualcuno tace mi viene l’ansia.', 'Sento il fiato sul collo.', 'Vi prego, non sbagliamo.',
      'Ho contato i passi fuori dalla mia porta. Erano troppi.', 'Perché mi guardate così?', 'Mi sento male. È normale sentirsi male?', 'Non voglio che scenda di nuovo la notte.', 'Ho paura di votare la persona sbagliata.', 'Qualcuno di voi mi sorride, e mi fa più paura di tutti.',
      'Il cuore mi scoppia. Troviamoli, vi prego!', 'Stanotte mi chiudo in cantina, ve lo dico.', 'Non so più di chi fidarmi.', 'Ditemi che andrà tutto bene. Anche se non è vero.', 'Ho le mani gelate.', 'Continuo a pensare a quel rumore di stanotte. L’avete sentito?',
      'Se domani manco io, ricordatevi che ve l’avevo detto.', 'Non ce la faccio a restare qui ad aspettare.', 'E se i lupi fossero più vicini di quanto pensiamo?', 'Parlate, per favore. Il silenzio è peggio.', 'Mi viene da piangere, giuro.',
    ],
    ironico: [
      'Che bel gruppo. Peccato per gli assassini.', 'Tranquilli, statisticamente qualcuno sopravvive.', 'Io punto sul più simpatico: i lupi sono sempre simpatici.', 'Altro che villaggio, questo è un teatro.', 'Se sopravvivo scrivo un libro. Finale tragico, ovvio.', 'Qualcuno ha portato da mangiare? No, lupi, non voi.',
      'Mi mancava proprio un’altra giornata di accuse a caso.', 'Chi vota a caso, alzi la zampa.', 'Siamo messi benissimo, davvero.', 'Ho visto detective migliori nei cartoni animati.', 'Bella atmosfera. Da funerale, ma bella.', 'Dai, un ultimo applauso a chi non arriva a domani.',
      'Ho preparato il discorso d’addio. È anche commovente.', 'Il lupo fra noi merita un premio. Poi fuori.', 'Io voto chi ha l’alito peggiore. Indagate.', 'Discussione di altissimo livello.', 'Se i lupi si presentassero, ci risparmieremmo un sacco di chiacchiere.',
      'Facciamo testa o croce? Mi sembra il nostro metodo.', 'Che cast. Manca solo il colpevole. Anzi, no: c’è.', 'Complimenti a tutti per la sicurezza con cui sbagliamo.', 'Io sto benissimo. È solo un tic all’occhio.', 'Il primo che dice «fidatevi di me» prende il mio voto.', 'Vi voglio bene. A quasi tutti.',
      'Quanto dramma. E non è nemmeno ora di cena.',
    ],
    irritato: [
      'Possibile che nessuno dica una cosa utile?', 'Giriamo in tondo da stamattina.', 'Parlate tutti e non dite niente.', 'Sto perdendo la pazienza.', 'Mi innervosisce chi fa il vago.', 'Non mi piace come sta andando questa discussione.', 'Ma ragionate prima di aprire bocca?', 'Stiamo regalando la partita ai lupi, complimenti.',
      'Chi non ha niente da dire, almeno ascolti.', 'Sempre io a dover spiegare tutto.', 'Io ci metto impegno, e voi?', 'Che commedia, questa discussione.', 'Basta mezze frasi. Fuori i nomi.', 'Qui c’è gente che dorme in piedi.', 'Vi rendete conto che stanotte qualcuno muore?', 'Comincio a pensare che vi faccia comodo perdere tempo.',
      'Mi prudono le mani.', 'Lasciatemi finire una frase, una volta tanto.', 'Ho sentito scuse migliori dai bambini.', 'Non fatemi alzare la voce.',
    ],
    furioso: [
      'NON MI ASCOLTA NESSUNO!', 'Siete tutti ciechi! CIECHI!', 'Ma vi sentite quando parlate?!', 'Basta, non ci sto più! Mi avete fatto perdere la testa!', 'Ho la mano che trema dalla rabbia!', 'Vi mangeranno tutti, e avrete anche il coraggio di stupirvi!', 'Qualcuno qui mente e io lo TROVO!', 'Batto i pugni sul tavolo finché non mi ascoltate!',
      'Che nervi! CHE NERVI!', 'Da domani non dico più una parola! Arrangiatevi!', 'Mi fate vedere rosso!', 'Io vi salvo la pelle e voi mi trattate così?!', 'Andate avanti così, bravissimi! I lupi ringraziano!', 'Non urlo! È IL MIO TONO NORMALE!', 'Se perdiamo è colpa vostra! VOSTRA!', 'Ne ho fin sopra i capelli di tutti voi!',
    ],
  },
  sfogo: {
    irritato: ['{x}, con te ho un conto aperto.', 'Non ho dimenticato quello che hai detto, {x}.', '{x}, da quando hai aperto bocca mi si è chiuso lo stomaco.', 'Ogni volta che parla {x} mi sale il nervoso.', '{x}, smettila di fare il mio nome.', 'Che delusione, {x}.', 'Ci tenevo alla tua opinione, {x}. Prima.', '{x}, un po’ di rispetto non guasterebbe.'],
    furioso: [
      '{x}, TI VOTO! E lo faccio con piacere!', 'Guardate {x}! Guardate che faccia tosta!', 'Me la sono legata al dito, {x}!', '{x}, hai passato il segno!', 'Io con {x} non parlo più! Anzi sì: VERGOGNATI!', 'Tutta colpa di {x} se siamo ridotti così!', 'Sputa il rospo, {x}! Per chi lavori?!', 'Mi hai rovinato la reputazione, {x}!', 'O {x} o me! Scegliete!',
      '{x}, mi fai ribollire il sangue!',
    ],
  },
  insisto: {
    tutti: [
      'Resto della mia idea: {x}.', 'Possiamo parlarne fino a stasera, ma per me è {x}.', 'Torno su {x}: nessuno mi ha fatto cambiare idea.', 'Più ci penso, più dico {x}.', '{x} non ha ancora spiegato niente.', 'State tutti evitando il nome di {x}. Io no.', 'Lo ridico per chi era distratto: {x}.', 'Allora, {x}? Ancora niente da dire?',
      'Il mio voto è pronto, e sopra c’è scritto {x}.', 'Se domani scopriamo che era {x}, ricordatevi chi lo diceva.', 'Osservate {x} mentre parlo.', 'Sto ancora aspettando una risposta vera da {x}.',
    ],
    ansioso: ['Non riesco a togliermi dalla testa {x}.', 'Se non votiamo {x} oggi, io stanotte non dormo.', 'Vi supplico, guardate {x}!'],
    ironico: ['Non vorrei insistere, ma insisto: {x}.', 'Il premio faccia di bronzo va a {x}.', 'Ho tirato i dadi tre volte: esce sempre {x}.'],
    irritato: ['Quante volte devo dirlo? {x}!', 'Fate finta di non sentire? Ho detto {x}.', '{x} la sta facendo franca, e voi lì a guardare.'],
    furioso: ['{x}! {x}! {x}! In che lingua devo dirlo?!', 'VOTATE {x} E FACCIAMOLA FINITA!', 'Se {x} resta in gioco, io esco di testa!'],
  },
  cambio: ['Ho cambiato idea: adesso mi preoccupa di più {x}.', 'Mi concentravo su {y}, ma forse il problema è {x}.', 'Lascio perdere {y}. Guardiamo {x}.', 'Più ascolto e più sposto i sospetti: da {y} a {x}.', 'Su {y} avevo torto, forse. Su {x} no.', 'Cancello {y} dalla lista e scrivo {x}.', 'E se ci stessimo sbagliando su {y}? Io ora dico {x}.'],
  fiducia: ['Di {x} mi fido.', 'Per me {x} è a posto.', 'Se devo togliere un nome dalla lista, tolgo {x}.', '{x} ragiona come me. Lasciamo stare.', 'Su {x} metto la mano sul fuoco. Be’, un dito.', '{x}, tu mi sembri dalla parte giusta.', 'Una buona parola per {x} la voglio spendere.', 'Non toccatemi {x}.'],
  chiediVoto: ['{x}, tu chi voti?', 'E tu, {x}? Un nome.', '{x}, da che parte stai?', '{x}, chi manderesti fuori oggi?', 'Sentiamo {x}: di chi sospetti?', 'Mi interessa il parere di {x}. Chi è, secondo te?', '{x}, se dovessi scegliere adesso?'],
  chiediRuolo: ['{x}, che ruolo hai?', '{x}, non ci hai ancora detto chi sei.', 'Carte in tavola, {x}: che ruolo hai?', '{x}, perché non ci dici il tuo ruolo?', 'Una domanda semplice, {x}: chi sei?'],
  chiediPerche: ['{x}, perché dici così? Spiegati.', 'Aspetta, {x}. Su cosa ti basi?', '{x}, hai fatto un nome. E il motivo?', 'Mi spieghi il tuo ragionamento, {x}?', '{x}, da dove ti viene questo sospetto?'],
  chiediNotte: ['{x}, cosa hai fatto stanotte?', '{x}, dov’eri stanotte?', 'Stanotte ho sentito dei passi vicino a casa tua, {x}.', '{x}, hai delle occhiaie tremende. Nottata lunga?', '{x}, hai sentito qualcosa stanotte?'],
  chiediFiducia: ['{x}, tu ti fidi di me?', '{x}, io e te siamo dalla stessa parte?', 'Dimmi la verità, {x}: pensi che sia io?', '{x}, posso contare su di te?'],
  chiediDifesa: ['{x}, difenditi. Ti ascolto.', 'Convincimi, {x}. Hai un minuto.', '{x}, guardami negli occhi e dimmi che non sei un lupo.', 'Perché non dovrei votarti, {x}?', '{x}, è il momento di dire qualcosa in tua difesa.'],
  silenzio: ['{x} non ha ancora detto una parola. Strano, no?', '{x}, ci sei? Ti vedo in silenzio.', 'Qualcuno svegli {x}.', 'Il silenzio di {x} comincia a fare rumore.', '{x}, chi tace acconsente. A cosa, decidi tu.', 'Mi piacerebbe sentire anche {x}.', 'Notate chi non parla: {x}.', 'Ehi, {x}, la lingua te l’hanno mangiata i lupi?'],
  silenzioDopo: ['{x}, ti ho fatto una domanda.', '{x} non mi risponde. Interessante.', 'Aspetto ancora, {x}.', 'Ignorarmi non ti aiuta, {x}.', '{x}, fai finta di non sentire?'],
  scuse: ['{x}, ti devo delle scuse. Ho esagerato.', 'Scusami, {x}: su di te avevo torto.', 'Devo ammetterlo: su {x} ho sbagliato.', '{x}, ritiro quello che ho detto.', 'Ho puntato il dito su {x} troppo in fretta. Scusa.', 'Pace, {x}? Ero sotto pressione.'],
  lutto: [
    'Non riesco a credere che {x} non ci sia più.', 'Povera anima, {x}. Non se lo meritava.', '{x} era qui ieri, e oggi c’è un posto vuoto.', 'Chi aveva interesse a togliere di mezzo {x}? Partiamo da lì.', 'Per {x}. Troviamo chi è stato.', 'Pensare a {x} mi fa venire il magone.',
    'Mi manca già {x}.', 'Hanno scelto {x}. Perché proprio {x}?', 'Giuro su {x} che li troviamo.',
  ],
  luttoDopo: ['Ieri {x} parlava con noi. Oggi c’è silenzio.', 'Pensate a cosa diceva {x} ieri: forse dava fastidio a qualcuno.', 'Di chi sospettava {x}? Io partirei da lì.', 'Chi ce l’aveva con {x}, ieri? Ricordiamocelo.'],
  quieta: ['Stanotte nessun morto. Troppo bello per essere vero.', 'Stanotte non manca nessuno! Qualcuno ci ha protetto, o i lupi hanno sbagliato.', 'Nessuna vittima. I lupi saranno furiosi, guardate chi ha il muso lungo.', 'Una notte tranquilla. Godiamocela, non durerà.', 'Nessuno è morto, e qualcuno non sembra contento.'],
  ieri: ['Ieri abbiamo mandato fuori {x}. Speriamo di non aver sbagliato.', 'Ripenso a {x}, ieri. Chi ha spinto di più per quel voto?', 'Ieri tutti contro {x}. E oggi, chi è il prossimo?', 'Il voto su {x} ancora non mi fa dormire.', 'Chi ieri difendeva {x}? E chi aveva tutta quella fretta?'],
  primo: ['È il primo giorno: nessuno sa niente, ma qualcuno fa finta.', 'Primo giorno, prime bugie.', 'Cominciamo bene: ci conosciamo appena e già qualcuno vuole mangiarci.', 'Il primo voto è sempre un salto nel buio.', 'Oggi si va a naso. Il mio pizzica.'],
  pochi: ['Siamo in pochi. Un altro errore ed è finita.', 'Contiamoci: non possiamo più sbagliare.', 'A questo punto i lupi sono a un passo da noi. Letteralmente.', 'Oggi si decide tutto.', 'Guardatevi intorno: uno di noi sta già festeggiando.', 'Restiamo in pochi, e qualcuno mi sorride troppo.'],
  fretta: ['Manca poco! Un nome, subito!', 'Il tempo sta finendo, decidiamo!', 'Ultimi secondi: chi votiamo?', 'Presto, che si vota!', 'Non c’è più tempo. Io ho deciso, e voi?', 'Ragazzi, tra poco si vota. Ultime parole?', 'Chi ha qualcosa da dire lo dica ADESSO!', 'Ci siamo. Respiro profondo e voto.'],
} as const satisfies Record<string, Lines>;

export type Topic = keyof typeof TALK;

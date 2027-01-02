import { MAX_PLAYERS, MIN_PLAYERS, withoutTrail, type Role } from '../../logic';

export interface Ruling {
  roles: Role[];
  question: string;
  answer: string;
  /** Vale solo in Party. */
  coins?: true;
  /** Parla della falsa traccia: senza non serve. */
  trail?: true;
  /** Fra le domande che fanno tutti: va in cima. */
  common?: true;
}

/** Le risposte adatte alla partita. */
export const rulingsFor = (coins: boolean, trail: boolean): Ruling[] =>
  rulings.filter((r) => (coins || !r.coins) && (trail || !r.trail)).map((r) => (trail ? r : { ...r, answer: withoutTrail(r.answer) }));

export const rulings: Ruling[] = [
  {
    roles: [], common: true,
    question: 'In quanti si gioca?',
    answer: `Da ${MIN_PLAYERS} a ${MAX_PLAYERS} giocatori, oltre a chi narra. Online può narrare l’app: in quel caso giocate tutti.`,
  },
  {
    roles: ['lupo'], common: true,
    question: 'Quanti lupi mettiamo?',
    answer: 'L’app ne suggerisce uno fino a 7 giocatori, due da 8, tre da 14 e poi uno in più ogni sei. Il numero si può cambiare prima di distribuire le carte.',
  },
  {
    roles: [], common: true,
    question: 'È la prima volta: quali ruoli usiamo?',
    answer: 'Bastano quelli che ci sono sempre: lupo, veggente, tenente e cittadini. I ruoli facoltativi si aggiungono poco alla volta, quando conoscete il gioco.',
  },
  {
    roles: ['lupo', 'veggente'], common: true, trail: true,
    question: 'Che cos’è la falsa traccia? Si può togliere?',
    answer: 'Una volta a partita i lupi possono far sembrare un lupo chi non lo è, solo per quella notte: se il veggente lo guarda, riceve un SÌ. Con pochi giocatori o pochi ruoli pesa molto, perciò chi prepara la partita può disattivarla.',
  },
  {
    roles: ['lupo'], common: true,
    question: 'Quando vincono i lupi?',
    answer: 'Appena sono almeno tanti quanti tutti gli altri vivi. Per esempio, con due lupi e altre due persone vive la partita è finita.',
  },
  {
    roles: ['veggente'], common: true,
    question: 'Si può dire il proprio ruolo?',
    answer: 'Sì, a voce e di giorno, dicendo la verità o mentendo. La carta però non si mostra mai. Il veggente che racconta ciò che ha visto aiuta il villaggio, ma i lupi sapranno chi attaccare.',
  },
  {
    roles: [], common: true,
    question: 'Ci si può astenere dal voto?',
    answer: 'Sì, ma astenersi non salva nessuno: esce chi ha più voti di tutti, anche se sono pochi. Conta solo quando si vota su un nome solo, indicato dal gufo: lì servono più voti che astensioni.',
  },
  {
    roles: [], common: true,
    question: 'Che cosa succede se i voti sono in parità?',
    answer: 'Si rivota una volta, solo tra i più votati alla pari. Se resta la parità, quel giorno non esce nessuno. Fa eccezione il ballottaggio decisivo, al terzo giorno di fila senza morti né risurrezioni: lì qualcuno esce sempre.',
  },
  {
    roles: ['tenente'], common: true,
    question: 'Il tenente può proteggere se stesso?',
    answer: 'Sì. Non può però proteggere la stessa persona per due notti di fila, nemmeno se stesso.',
  },
  {
    roles: ['lupo'], common: true, coins: true,
    question: 'I lupi possono non attaccare nessuno?',
    answer: 'Sì, una volta a partita e solo se il villaggio ha almeno una moneta. Le monete spariscono.',
  },
  {
    roles: [], common: true,
    question: 'Online: se chiudo l’app perdo il posto?',
    answer: 'No. Riapri la stanza dallo stesso dispositivo e ritrovi il tuo posto e la tua carta. Con il Narratore Automatico, se manchi per più di un minuto chi gestisce la stanza può far giocare un bot finché non torni.',
  },
  {
    roles: [], common: true,
    question: 'Online: devo andare via. Come lascio la partita?',
    answer: 'Dillo a chi gestisce la partita. Con il Narratore Automatico l’host ti espelle e un bot prende il tuo posto. Con il Narratore al Tavolo ti toglie chi narra, e la partita continua senza di te.',
  },
  {
    roles: [], common: true,
    question: 'Online: chi può terminare la partita o chiudere la stanza?',
    answer: 'Con il Narratore Automatico l’host. Con il Narratore al Tavolo termina la partita chi narra, e la stanza la può chiudere anche l’host. Terminando si torna in sala d’attesa, senza un vincitore.',
  },
  {
    roles: ['lupo', 'veggente', 'mitomane'], trail: true,
    question: 'La falsa traccia funziona sul mitomane diventato veggente?',
    answer: 'No. Come sul veggente originale si consuma senza effetto. Una traccia su un altro bersaglio può ingannare entrambi.',
  },
  {
    roles: ['lupo', 'cittadino'],
    question: 'Quando scatta il ballottaggio decisivo?',
    answer: 'Al terzo giorno consecutivo senza morti né risurrezioni. Le trasformazioni non interrompono il conto, altrimenti si scoprirebbero. Il primo turno è quello di sempre: esce chi ha più voti di tutti, e in parità si rivota tra i pari. Se nessuno vota, vanno al ballottaggio tutti i vivi. Con il gufo no: se l’indicato non è in testa, si sfidano solo lui e chi ha più voti; se l’indicato è l’unico nome, ci va da solo ed esce. Al ballottaggio esce il più votato dopo gli eventuali scambi. In parità si sorteggia tra i primi, anche se tutti hanno zero voti.',
  },
  {
    roles: ['cittadino', 'lupo', 'scemo'], common: true,
    question: 'Quando qualcuno esce si dice che ruolo aveva?',
    answer: 'No, mai: né al voto né di notte, qualunque sia il ruolo. Il narratore annuncia solo il nome e chi esce tiene la carta segreta. I ruoli si scoprono a fine partita. Solo il medium viene a sapere, in segreto, se chi è uscito al voto era un lupo. L’elenco «Ruoli in partita» sui telefoni mostra i ruoli distribuiti e non cambia quando qualcuno esce.',
  },
  {
    roles: ['cittadino', 'guaritrice', 'fantasma'], common: true,
    question: 'Chi è fuori può restare sveglio di notte o guardare le carte degli altri?',
    answer: 'No. Dorme tutte le notti e scopre i ruoli solo a fine partita, al tavolo e online, anche se nessuno può più riportarlo in vita. Solo chi è diventato fantasma apre gli occhi quando viene chiamato. Online, con il Narratore Automatico, i lupi morti continuano a vedere i nomi di tutto il branco, inclusi i nuovi lupi.',
  },
  {
    roles: ['tenente', 'lupetto', 'lupo'],
    question: 'Il lupetto protetto si trasforma se viene morso?',
    answer: 'No. Il tenente blocca il morso. Il lupetto sopravvive e resta con il villaggio.',
  },
  {
    roles: ['lupetto', 'lupo'], coins: true,
    question: 'E se il lupetto ha lo scudo?',
    answer: 'Lo scudo ferma il morso e impedisce la trasformazione per quella notte.',
  },
  {
    roles: ['cupido', 'tenente', 'lupo'],
    question: 'Il tenente può salvare chi è legato da Cupido?',
    answer: 'Marco e Anna sono legati. Il tenente protegge Marco. Se i lupi attaccano Marco, vivono entrambi. Se uccidono Anna, muore anche Marco per il legame.',
  },
  {
    roles: ['tenente', 'criceto', 'veggente', 'mitomane'],
    question: 'Il tenente salva il criceto mannaro dallo sguardo del veggente?',
    answer: 'Sì, anche se a guardarlo è il mitomane diventato veggente. La protezione deve essere sul criceto stesso.',
  },
  {
    roles: ['veggente', 'lupetto', 'lupo'],
    question: 'Cosa vede il veggente nella notte in cui il lupetto si trasforma?',
    answer: 'Riceve NO, salvo falsa traccia. Il lupetto diventa lupo all’alba e si sveglia con il branco dalla notte successiva.',
  },
  {
    roles: ['veggente', 'medium', 'indemoniato', 'truccavoti', 'pettegola'],
    question: 'Perché l’indemoniato e il truccavoti risultano innocenti?',
    answer: 'Vincono con i lupi ma non sono lupi. Il medium riceve NO e il veggente riceve NO salvo falsa traccia. Se la pettegola confronta uno di loro con un lupo, annuncia «stessa fazione».',
  },
  {
    roles: ['criceto', 'veggente', 'lupo', 'tenente'], trail: true,
    question: 'La falsa traccia salva il criceto mannaro?',
    answer: 'No. Il veggente riceve SÌ, ma il criceto muore comunque all’alba se il tenente non lo protegge.',
  },
  {
    roles: ['mitomane', 'criceto', 'veggente'],
    question: 'Anche il mitomane può uccidere il criceto mannaro?',
    answer: 'Sì, se ha copiato il veggente. Può interrogarlo dalla seconda notte. Senza protezione del tenente, il criceto muore.',
  },
  {
    roles: ['medium', 'cupido'],
    question: 'Se Cupido causa due morti al voto, su chi risponde il medium?',
    answer: 'Marco esce al voto e Anna muore per il legame. Il medium scopre soltanto se Marco era un lupo.',
  },
  {
    roles: ['pettegola', 'lupetto', 'lupo'],
    question: 'La pettegola confronta un lupo e un lupetto che si trasforma stanotte. Che cosa dice?',
    answer: '«Fazioni diverse». Contano le fazioni all’inizio della notte. Dal confronto della notte seguente il lupetto trasformato appartiene ai lupi.',
  },
  {
    roles: ['fantasma'], coins: true,
    question: 'Chi è spaventato può ricevere il doppio voto?',
    answer: 'No. Per tutto il giorno non parla e non vota, né per eliminare né sulle monete. Può ricevere lo scudo.',
  },
  {
    roles: ['fantasma', 'gufo'],
    question: 'Il gufo può mandare al ballottaggio chi è spaventato?',
    answer: 'Sì. Marco può ricevere voti ed essere eliminato anche se il fantasma gli ha tolto la parola e il voto.',
  },
  {
    roles: ['cupido', 'scemo'],
    question: 'Lo scemo del villaggio vince se muore per il legame?',
    answer: 'No. Se il villaggio elimina Anna e lo scemo muore perché legato a lei, non ha ottenuto il suo obiettivo.',
  },
  {
    roles: ['guaritrice', 'lupo'],
    question: 'La risurrezione vale se i lupi uccidono la guaritrice?',
    answer: 'Sì. Se ha scelto Marco prima di morire, Marco torna in vita all’alba. Doveva essere già morto prima di quella notte.',
  },
  {
    roles: ['burattinaio', 'veggente'],
    question: 'Una penitenza blocca il voto o un potere?',
    answer: 'No. Il veggente costretto a parlare in rima può votare e interrogare normalmente.',
  },
  {
    roles: ['guaritrice', 'truccavoti'],
    question: 'Una delle due persone indicate dal truccavoti è fuori. Lo scambio vale?',
    answer: 'No: servono due persone in gioco. Chi resta aspetta, e la notte dopo il truccavoti gli abbina una persona nuova. Chi è uscito non rientra nella coppia, nemmeno se torna in vita la notte dopo.',
  },
  {
    roles: ['cupido'],
    question: 'Cupido ha scoccato una freccia sola. Cosa succede se quella persona muore?',
    answer: 'Niente: il legame parte con la seconda freccia. La notte dopo Cupido ricomincia con una persona nuova. Se invece è Cupido a uscire dal gioco, non si forma nessun legame.',
  },
  {
    roles: ['cupido'],
    question: 'Cupido può legare più di una coppia?',
    answer: 'Sì, una alla volta. Quando il legame finisce, dalla notte dopo può colpire altre due persone, una a notte. Chi è già stato colpito non si può scegliere di nuovo.',
  },
  {
    roles: ['pettegola'],
    question: 'Una delle due persone indicate dalla pettegola muore prima del confronto. Che cosa succede?',
    answer: 'Quella mattina non si annuncia niente. L’altra aspetta, e la notte dopo la pettegola le abbina una persona nuova. Dopo ogni confronto si ricomincia con due nomi mai usati.',
  },
  {
    roles: ['guaritrice', 'cupido'],
    question: 'Se torna in vita una persona legata da Cupido, torna anche l’altra?',
    answer: 'No. La guaritrice riporta in vita solo la persona scelta. Il vecchio legame è sciolto, e Cupido non può colpire di nuovo nessuno dei due.',
  },
  {
    roles: ['scemo', 'guaritrice', 'lupo'],
    question: 'Lo scemo del villaggio esce al voto. La partita finisce subito?',
    answer: 'No, continua come dopo ogni voto e il narratore non dice che era lo scemo. Se alla fine vince il villaggio e lui è ancora fuori, vince anche lui. Se vincono i lupi, perde.',
  },
  {
    roles: ['guaritrice', 'scemo'],
    question: 'Lo scemo del villaggio uscito al voto torna in vita. Vince lo stesso?',
    answer: 'Solo se si fa eliminare di nuovo. Se resta vivo fino alla fine, o se poi muore di notte, perde anche se vince il villaggio.',
  },
  {
    roles: ['guaritrice', 'criceto', 'veggente'],
    question: 'Può risorgere il criceto mannaro ucciso dal veggente?',
    answer: 'Sì. La guaritrice può sceglierlo dalla notte seguente, qualunque sia stata la causa della morte.',
  },
  {
    roles: ['guaritrice', 'lupetto', 'mitomane'],
    question: 'Che cosa diventa il lupetto trasformato se torna in vita? E il mitomane?',
    answer: 'Il lupetto trasformato resta lupo. Il mitomane invece torna quello dell’inizio, qualunque cosa fosse diventato: il giorno della risurrezione non ha poteri, e la notte dopo sceglie di nuovo chi imitare. Se era un lupo ricorda chi è nel branco, ma non ne fa più parte.',
  },
  {
    roles: ['mitomane', 'lupetto', 'cittadino'],
    question: 'Che cosa diventa il mitomane se copia il lupetto durante la trasformazione?',
    answer: 'Resta un cittadino senza poteri. Quando lo copia, il lupetto non è ancora un lupo.',
  },
  {
    roles: ['gufo', 'truccavoti', 'scemo'],
    question: 'Lo scambio dei voti può far vincere lo scemo del villaggio?',
    answer: 'Sì, al primo turno come al ballottaggio. Il truccavoti ha abbinato Marco e lo scemo, e il gufo indica Marco. Al ballottaggio Marco riceve 8 voti e lo scemo 2. I voti si scambiano ed esce lo scemo. Se poi vince il villaggio, vince anche lui.',
  },
  {
    roles: ['criceto', 'lupo', 'cittadino'],
    question: 'Quando vince il criceto mannaro?',
    answer: 'Insieme ai lupi, se è vivo quando vincono loro. Se vince il villaggio perde, anche se è ancora vivo.',
  },
  {
    roles: ['fantasma', 'guaritrice'],
    question: 'Tre fantasmi possono togliere tre voti?',
    answer: 'No. Scelgono insieme una sola persona. Se all’alba restano tre vivi o meno lo spavento si annulla per tutti.',
  },
  {
    roles: ['fantasma', 'guaritrice'],
    question: 'Un fantasma torna in vita. Chi prende il suo posto?',
    answer: 'La prossima persona che esce, anche se muore nella stessa notte della risurrezione. Chi era già fuori quando i posti erano pieni non subentra. Se la persona tornata in vita esce di nuovo, ridiventa fantasma solo se c’è un posto libero.',
  },
  {
    roles: ['fantasma', 'lupo', 'indemoniato', 'truccavoti', 'lupetto', 'mitomane'],
    question: 'Un lupo che esce può diventare fantasma?',
    answer: 'No, e nemmeno chi vince con i lupi: indemoniato, truccavoti, lupetto e mitomane diventati lupi. Non occupano un posto. Il narratore chiama lo stesso i fantasmi e non dice chi lo è, così nessuno capisce da che parte stava chi è fuori. Con il Narratore Automatico non lo sanno nemmeno i fantasmi fra loro: vedono solo quali nomi sono stati proposti, e devono proporre tutti lo stesso.',
  },
  {
    roles: ['fantasma', 'scemo', 'criceto'],
    question: 'Chi diventa fantasma con chi vince?',
    answer: 'Con la sua fazione. Chi diventa fantasma conserva la carta: cambia solo che di notte può spaventare qualcuno. Vale anche per il criceto mannaro e per lo scemo del villaggio uscito al voto.',
  },
  {
    roles: ['fantasma', 'cupido', 'lupo'],
    question: 'Due persone escono insieme ma resta un solo posto da fantasma. A chi tocca?',
    answer: 'Alla prima annunciata. Di notte l’app segue l’ordine del tavolo, così non si capisce chi è morto per mano dei lupi. Di giorno viene prima chi è uscito al voto.',
  },
];

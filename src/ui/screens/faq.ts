import type { Role } from '../../logic';

export interface Ruling {
  roles: Role[];
  question: string;
  answer: string;
  coins?: boolean;
}

export const rulings: Ruling[] = [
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
    roles: ['criceto', 'veggente', 'lupo', 'tenente'],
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
    answer: 'No. Non vota in nessuno dei due turni di eliminazione e non conta per la loro maggioranza.',
  },
  {
    roles: ['fantasma', 'gufo'],
    question: 'Il gufo può mandare al ballottaggio chi è spaventato?',
    answer: 'Sì. Marco può ricevere voti ed essere eliminato anche se il fantasma gli ha tolto il voto.',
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
    question: 'Il trucco sopravvive alla morte di un bersaglio?',
    answer: 'Sì. Se torna in vita, lo scambio ancora inutilizzato scatta al primo ballottaggio in cui entrambi sono candidati.',
  },
  {
    roles: ['guaritrice', 'cupido'],
    question: 'Se torna in vita una persona legata da Cupido, torna anche l’altra?',
    answer: 'No. La guaritrice riporta in vita solo la persona scelta. Il vecchio legame è sciolto.',
  },
  {
    roles: ['guaritrice', 'scemo', 'criceto'],
    question: 'Lo scemo del villaggio esce al voto. La partita finisce subito?',
    answer: 'No. Si gioca la notte anche se i lupi hanno raggiunto la parità. Se all’alba è ancora morto, vince da solo anche con il criceto vivo. Se risorge, si verificano le normali condizioni di vittoria.',
  },
  {
    roles: ['scemo', 'lupo', 'pettegola'],
    question: 'Nella notte dopo l’uscita dello scemo un ruolo non ha nessuno da indicare. Che cosa succede?',
    answer: 'Il ruolo si chiama lo stesso, ma il turno passa senza una scelta. Capita solo quando restano pochissimi vivi.',
  },
  {
    roles: ['guaritrice', 'criceto', 'veggente'],
    question: 'Può risorgere il criceto mannaro ucciso dal veggente?',
    answer: 'Sì. La guaritrice può sceglierlo dalla notte seguente, qualunque sia stata la causa della morte.',
  },
  {
    roles: ['guaritrice', 'lupetto', 'mitomane'],
    question: 'Che cosa diventa il lupetto trasformato se torna in vita? E il mitomane?',
    answer: 'Tornano al ruolo della loro carta. Il lupetto sta di nuovo con il villaggio e può essere trasformato ancora. Il mitomane, la notte dopo, sceglie di nuovo chi imitare.',
  },
  {
    roles: ['mitomane', 'lupetto', 'cittadino'],
    question: 'Che cosa diventa il mitomane se copia il lupetto durante la trasformazione?',
    answer: 'Resta un cittadino senza poteri. Quando lo copia, il lupetto non è ancora un lupo.',
  },
  {
    roles: ['gufo', 'truccavoti', 'scemo'],
    question: 'Lo scambio al ballottaggio può far vincere lo scemo del villaggio?',
    answer: 'Sì. Il gufo indica Marco. Al ballottaggio Marco riceve 8 voti e lo scemo 2. Il truccavoti li scambia ed esce lo scemo. Per vincere deve restare morto fino all’alba.',
  },
  {
    roles: ['criceto', 'lupo', 'cittadino'],
    question: 'Quando vince il criceto mannaro?',
    answer: 'Insieme ai lupi, se è vivo quando vincono loro. Se vince il villaggio perde, anche se è ancora vivo.',
  },
  {
    roles: ['fantasma', 'guaritrice'],
    question: 'Tre fantasmi possono togliere tre voti?',
    answer: 'No. Anche da morti scelgono insieme una sola persona. Se uno risorge, il gruppo continua a spaventare una sola persona.',
  },
];

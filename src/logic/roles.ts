import type { Role, Team } from './types';
import { inUniverse, universeOf, type UniverseId } from './universes';

export interface RoleInfo {
  role: Role;
  name: string;
  plural: string;
  team: Team;
  power: string;
  limits: string[];
  special: string[];
  /** Ruolo facoltativo: si mette in partita solo se scelto. */
  optional?: boolean;
}

export const ROLE_ORDER: Role[] = [
  'lupo',
  'veggente',
  'lupetto',
  'tenente',
  'medium',
  'gufo',
  'burattinaio',
  'pettegola',
  'fantasma',
  'guaritrice',
  'cupido',
  'criceto',
  'scemo',
  'indemoniato',
  'truccavoti',
  'mitomane',
  'cittadino',
];

/** Ruoli del villaggio il cui sospetto vale per le monete: nessuno di loro sa chi sono i lupi vivi. */
export const SUSPECT_ROLES: readonly Role[] = [
  'cittadino',
  'medium',
  'gufo',
  'guaritrice',
  'burattinaio',
  'pettegola',
  'cupido',
];

export const ROLES: Record<Role, RoleInfo> = {
  lupo: {
    role: 'lupo',
    name: 'Lupo',
    plural: 'Lupi',
    team: 'lupi',
    power:
      'Ogni notte i lupi si svegliano insieme e scelgono una vittima da sbranare, oppure incrociano le braccia.',
    limits: [
      'Non possono scegliere come vittima un altro lupo (nemmeno il lupetto già trasformato).',
      'Braccia incrociate: una volta a partita e solo se il villaggio ha almeno 1 moneta. Nessuno sbranato, monete azzerate.',
      'Una volta a partita puoi lasciare una falsa traccia su un non lupo vivo. Se il veggente lo guarda quella notte, vedrà un lupo. Sul veggente o sul mitomane già diventato veggente la traccia si consuma senza effetto.',
    ],
    special: [
      'Il lupetto trasformato si sveglia con i lupi dalla notte successiva alla trasformazione.',
      'Online, con il Narratore Automatico, i lupi morti vedono ancora il branco aggiornato. Non partecipano alla caccia.',
    ],
  },
  veggente: {
    role: 'veggente',
    name: 'Veggente',
    plural: 'Veggenti',
    team: 'villaggio',
    power: 'Ogni notte indica un giocatore e il narratore risponde SÌ (lupo) o NO.',
    limits: [
      'Una sola persona per notte.',
      'Non può interrogare se stesso.',
    ],
    special: [
      'La falsa traccia posata dai lupi quella notte fa risultare SÌ un innocente.',
      'Salvo falsa traccia, il lupetto risulta NO fino alla notte in cui si trasforma, inclusa.',
    ],
  },
  lupetto: {
    role: 'lupetto',
    name: 'Lupetto',
    plural: 'Lupetti',
    team: 'villaggio',
    optional: true,
    power:
      'Gioca con il villaggio finché i lupi non lo attaccano: allora non muore e diventa un lupo a tutti gli effetti.',
    limits: [
      'Se il tenente lo protegge o ha lo scudo, l’attacco non ha effetto e resta lupetto.',
      'Finché non è trasformato non conta come lupo, né per la vittoria né per le monete.',
    ],
    special: [
      'Finché non è un lupo, ogni notte il narratore lo chiama e gli fa SÌ se si trasforma, altrimenti NO.',
      'Dalla notte seguente alla trasformazione agisce con il branco, senza più segnali: la sua chiamata serve soltanto da copertura.',
      'Nella notte in cui si trasforma conta ancora come innocente (veggente e monete).',
      'Se torna in vita conserva il ruolo che aveva alla morte. Se era diventato lupo, resta lupo.',
    ],
  },
  tenente: {
    role: 'tenente',
    name: 'Tenente',
    plural: 'Tenenti',
    team: 'villaggio',
    power: 'Ogni notte protegge un giocatore dall’attacco dei lupi.',
    limits: ['Può proteggere anche se stesso.', 'Mai la stessa persona per due notti di fila.'],
    special: ['Salva il criceto mannaro dallo sguardo del veggente o del mitomane veggente.', 'Se protegge il lupetto attaccato, il lupetto non si trasforma.'],
  },
  medium: {
    role: 'medium',
    name: 'Medium',
    plural: 'Medium',
    team: 'villaggio',
    optional: true,
    power: 'Ogni notte scopre se la persona eliminata al voto il giorno prima era un lupo.',
    limits: ['Comincia dalla seconda notte.', 'Vale solo per chi esce al voto, non per chi muore di notte.'],
    special: [
      'Il lupetto trasformato e il mitomane diventato lupo risultano lupi; l’indemoniato no.',
      'Il suo voto nei sospetti conta per le monete, come quello dei cittadini.',
    ],
  },
  gufo: {
    role: 'gufo',
    name: 'Gufo',
    plural: 'Gufi',
    team: 'villaggio',
    optional: true,
    power: 'Ogni notte indica un giocatore: se sopravvive e non esce al primo voto, quella persona va al ballottaggio.',
    limits: [
      'Non può indicare se stesso; può anche non indicare nessuno.',
      'Se l’indicato muore nella notte, l’effetto si perde.',
    ],
    special: [
      'Al mattino il narratore annuncia chi ha indicato il gufo, senza dire chi è il gufo.',
      'L’indicato esce subito solo se ha più voti di tutti. Se è in testa alla pari, si rivota tra i pari. Se non è in testa, sfida chi ha più voti, che quindi non esce subito. Se tutti si astengono, va al ballottaggio da solo: esce se i voti sono più delle astensioni.',
      'Il suo voto nei sospetti conta per le monete, come quello dei cittadini.',
    ],
  },
  burattinaio: {
    role: 'burattinaio',
    name: 'Burattinaio',
    plural: 'Burattinai',
    team: 'villaggio',
    optional: true,
    power: 'Ogni notte sceglie un giocatore: il giorno dopo, finché dura la discussione, quella persona deve fare una penitenza.',
    limits: [
      'La penitenza la estrae l’app: parlare in rima, solo sottovoce, in terza persona…',
      'Non può scegliere se stesso.',
      'Se nella notte la persona scelta muore o viene spaventata da un fantasma, la penitenza si perde.',
    ],
    special: [
      'Al mattino il narratore annuncia chi fa la penitenza e quale, senza dire chi è il burattinaio.',
      'La penitenza vale solo per quel giorno e non cambia il voto.',
      'Il suo voto nei sospetti conta per le monete, come quello dei cittadini.',
    ],
  },
  pettegola: {
    role: 'pettegola',
    name: 'Pettegola',
    plural: 'Pettegole',
    team: 'villaggio',
    optional: true,
    power:
      'Indica una persona a notte. Quando sono due il narratore le confronta, e al mattino dice a tutti se stanno nella stessa fazione. Poi si ricomincia con altre due.',
    limits: [
      'La prima notte indica soltanto: per il confronto servono due nomi.',
      'Indica sempre un’altra persona, mai la stessa più di una volta in tutta la partita.',
      'Se una delle due persone esce dal gioco prima del confronto, l’altra resta e la notte dopo la si abbina a una persona nuova.',
    ],
    special: [
      'Le fazioni sono lupi, villaggio, criceto mannaro e scemo del villaggio: questi ultimi due stanno ognuno per conto suo.',
      'Indemoniato e truccavoti stanno con i lupi. Lupetto e mitomane contano per la fazione di inizio notte.',
      'Esempio: la prima notte indica Anna, la seconda Bruno, e al mattino si annuncia il confronto. La terza e la quarta indica Carla e Dario. Se invece Bruno muore la notte in cui viene indicato, la terza notte indica Carla e il confronto è tra Anna e Carla.',
      'Se muore la pettegola nella notte in cui indica la seconda persona, il confronto vale lo stesso.',
      'Il suo voto nei sospetti conta per le monete, come quello dei cittadini.',
    ],
  },
  fantasma: {
    role: 'fantasma',
    name: 'Fantasma',
    plural: 'Fantasmi',
    team: 'villaggio',
    optional: true,
    power: 'Nessuno lo è all’inizio: lo diventano i primi tre che escono dal gioco e non stanno con i lupi. Ogni notte scelgono insieme una persona: il giorno dopo non parla e non vota.',
    limits: [
      'Lupi, indemoniato, truccavoti, lupetto e mitomane diventati lupi non diventano fantasmi e non occupano un posto.',
      'I fantasmi sono al massimo 3. Se uno torna in vita il posto si libera: lo prende chi esce dopo, non chi era già fuori.',
      'Agiscono dalla prima notte dopo la loro uscita. Si svegliano insieme e spaventano una persona sola.',
      'Lo spavento si annulla se la persona muore o se all’alba restano al massimo tre vivi, dopo le risurrezioni.',
    ],
    special: [
      'Il fantasma conserva la sua carta e la sua fazione: vince o perde con quella. Non usa più gli altri suoi poteri.',
      'Se due persone escono insieme e resta un posto solo, diventa fantasma la prima annunciata.',
      'Al mattino il narratore annuncia chi è spaventato. Fino a sera non parla e non vota, nemmeno al ballottaggio, ma può essere votato.',
      'Chi è spaventato non vota nemmeno sulle monete e non può ricevere il doppio voto. Lo scudo sì.',
      'Per le monete la maggioranza si calcola solo su chi può votare.',
      'Agisce di notte, ma non parla, non vota e non scopre i ruoli degli altri.',
      'Chi è fantasma non si annuncia. Finché c’è qualcuno fuori si chiama ogni notte, anche se nessuno lo è diventato.',
    ],
  },
  guaritrice: {
    role: 'guaritrice',
    name: 'Guaritrice',
    plural: 'Guaritrici',
    team: 'villaggio',
    optional: true,
    power: 'Due volte a partita, di notte, riporta in vita una persona morta.',
    limits: [
      'Una sola persona per notte; può anche non usare il potere.',
      'Comincia dalla seconda notte e sceglie tra chi era già fuori la sera.',
      'Non può riportare in vita se stessa.',
    ],
    special: [
      'Al mattino il narratore annuncia solo il nome di chi torna in vita.',
      'Chi risorge conserva il ruolo che aveva alla morte, anche se è un lupetto trasformato. Solo il mitomane torna quello dell’inizio e sceglie di nuovo chi imitare. I poteri già usati non si ricaricano.',
      'Se muore la stessa notte, la risurrezione vale lo stesso.',
      'I morti dormono tutte le notti e non scoprono i ruoli degli altri fino alla fine, anche quando lei non può più agire.',
      'Il suo voto nei sospetti conta per le monete, come quello dei cittadini.',
    ],
  },
  cupido: {
    role: 'cupido',
    name: 'Cupido',
    plural: 'Cupido',
    team: 'villaggio',
    optional: true,
    power:
      'Scocca una freccia a notte, nelle notti che preferisce. Con la seconda lega le due persone colpite: se muore una, muore anche l’altra. Finito un legame può formarne un altro.',
    limits: [
      'Mai due frecce nella stessa notte. Ogni notte può anche aspettare.',
      'Colpisce persone vive e diverse: mai se stesso, né la stessa più di una volta in tutta la partita.',
      'Lega una coppia alla volta. Quando il legame finisce, dalla notte dopo può colpire altre due persone.',
      'Il legame parte con la seconda freccia, già da quella notte. La prima da sola non ha effetto.',
      'Vale per ogni morte: lupi, voto del villaggio, sguardo del veggente sul criceto.',
    ],
    special: [
      'I due non sanno di essere stati frecciati. Se uno esce al voto, il narratore annuncia che il legame si porta via anche l’altro; di notte si dicono solo i nomi di chi è morto.',
      'Se la prima persona esce dal gioco prima della seconda freccia, Cupido ne sceglie un’altra. Se una delle due già legate viene tolta dalla partita da chi narra, l’altra resta con la prima freccia.',
      'Se Cupido muore prima della seconda freccia non si forma nessun legame, a meno che torni in vita e la scocchi.',
      'Né il tenente né lo scudo impediscono la morte per il legame.',
      'Con la morte dei due il legame finisce: chi torna in vita è libero.',
      'Il legame non cambia fazione: ognuno vince con la sua squadra.',
      'Il suo voto nei sospetti conta per le monete, come quello dei cittadini.',
    ],
  },
  criceto: {
    role: 'criceto',
    name: 'Criceto mannaro',
    plural: 'Criceti mannari',
    team: 'criceto',
    optional: true,
    power: 'Se è vivo quando vincono i lupi, vince insieme a loro.',
    limits: [
      'I lupi non possono ucciderlo: se lo attaccano, nessuno viene sbranato.',
      'Se il veggente lo interroga, risulta NO salvo falsa traccia. Muore a fine notte salvo protezione del tenente, anche se lo guarda il mitomane veggente.',
      'Al voto del giorno muore come tutti.',
      'Se vince il villaggio perde, anche se è vivo.',
    ],
    special: [
      'Non è un lupo: non conosce il branco e il branco non conosce lui.',
      'Di notte non si sveglia; con le carte coperte apre gli occhi solo nella prima notte, per farsi riconoscere.',
      'Per lupi e villaggio conta come un non lupo.',
      'Il suo voto nei sospetti non conta per le monete.',
    ],
  },
  scemo: {
    role: 'scemo',
    name: 'Scemo del villaggio',
    plural: 'Scemi del villaggio',
    team: 'scemo',
    optional: true,
    power: 'Se esce al voto e poi vince il villaggio, vince anche lui.',
    limits: [
      'Deve essere lui a uscire al voto: se muore di notte, o per il legame di Cupido, perde.',
      'Perde anche se è vivo alla fine, o se vincono i lupi.',
      'Di notte non ha poteri e i lupi possono sbranarlo.',
    ],
    special: [
      'Quando esce la partita continua come sempre. Il narratore non annuncia il suo ruolo, come per chiunque altro.',
      'Vale anche se esce per lo scambio del truccavoti.',
      'Se la guaritrice lo riporta in vita, deve farsi eliminare di nuovo al voto, altrimenti perde.',
      'Per veggente e medium non è un lupo, e nel conto dei vivi vale come un non lupo.',
      'Con le carte coperte apre gli occhi solo nella prima notte, per farsi riconoscere.',
      'Il suo voto nei sospetti non conta per le monete.',
    ],
  },
  indemoniato: {
    role: 'indemoniato',
    name: 'Indemoniato',
    plural: 'Indemoniati',
    team: 'lupi',
    optional: true,
    power: 'È un umano, ma vince se vincono i lupi.',
    limits: ['Non sa chi sono i lupi, e loro non sanno chi è.', 'Di notte non ha poteri e i lupi possono sbranarlo.'],
    special: [
      'Per veggente e medium non è un lupo.',
      'Nel conto dei vivi vale come un non lupo: se cadono tutti i lupi, perde.',
      'Con le carte coperte apre gli occhi solo nella prima notte, per farsi riconoscere.',
      'Il suo voto nei sospetti non conta per le monete.',
    ],
  },
  truccavoti: {
    role: 'truccavoti',
    name: 'Truccavoti',
    plural: 'Truccavoti',
    team: 'lupi',
    optional: true,
    power:
      'Indica una persona a notte. Quando sono due formano una coppia: se ricevono almeno un voto a testa, i loro voti si scambiano, alla votazione e al ballottaggio.',
    limits: [
      'La prima notte indica soltanto: lo scambio può avvenire dal secondo giorno.',
      'Non può indicare se stesso, né la stessa persona più di una volta in tutta la partita.',
      'La coppia resta la stessa finché lo scambio non viene annunciato. Dalla notte dopo l’annuncio ne forma un’altra, di nuovo una persona a notte.',
      'Se uno dei due esce dal gioco, l’altro resta e la notte dopo il truccavoti gli abbina una persona nuova.',
      'Se uno dei due non riceve voti non si scambia niente. Al ballottaggio devono esserci entrambi.',
    ],
    special: [
      'Esempio: la prima notte indica Anna, la seconda Bruno. Il secondo giorno Anna ha più voti di tutti e Bruno ne ha uno: esce Bruno. Se invece Anna muore il primo giorno, la terza notte indica Carla e la coppia è Bruno e Carla.',
      'Il narratore svela lo scambio solo dopo il voto e solo se ha cambiato l’esito, senza dire chi è il truccavoti. Se l’esito non cambia la coppia resta segreta e continua a valere.',
      'Se il truccavoti muore, la coppia già formata vale lo stesso, finché lo scambio non viene annunciato.',
      'Vince con i lupi ma non è un lupo: non li conosce, loro non conoscono lui e possono sbranarlo.',
      'Per veggente e medium non è un lupo, e nel conto dei vivi vale come un non lupo.',
      'Il suo voto nei sospetti non conta per le monete.',
    ],
  },
  mitomane: {
    role: 'mitomane',
    name: 'Mitomane',
    plural: 'Mitomani',
    team: 'villaggio',
    optional: true,
    power: 'La prima notte sceglie chi imitare: se è un lupo diventa lupo, se è il veggente diventa veggente.',
    limits: ['Sceglie nella prima notte, e non può cambiare idea.', 'Se torna in vita è di nuovo il mitomane dell’inizio, qualunque cosa fosse diventato: la notte dopo sceglie ancora chi imitare.', 'Se imita chiunque altro resta un abitante senza poteri.'],
    special: [
      'Diventato lupo, dalla notte dopo si sveglia con il branco.',
      'Diventato veggente, dalla notte dopo interroga una persona a notte. Ha gli stessi privilegi del veggente, compresa l’immunità alla falsa traccia. Il veggente non lo sa.',
      'Il narratore lo chiama tutte le notti, qualunque cosa sia diventato.',
      'Il suo voto nei sospetti non conta per le monete.',
    ],
  },
  cittadino: {
    role: 'cittadino',
    name: 'Cittadino',
    plural: 'Cittadini',
    team: 'villaggio',
    power:
      'Ogni notte indica un sospettato. Se il più indicato è un lupo, il villaggio guadagna una moneta.',
    limits: [
      'Contano solo i voti di cittadini, medium, gufo, guaritrice, burattinaio, pettegola e Cupido vivi all’inizio della notte.',
      'Le monete sono al massimo 2.',
    ],
    special: [
      'Il voto vale anche se il cittadino muore quella stessa notte.',
      'Con la parità al primo posto il villaggio è "diviso" e non guadagna nulla.',
    ],
  },
};

/** Righe delle schede che senza monete cambiano; le altre che ne parlano spariscono. */
const WITHOUT_COINS: Record<string, string> = {
  [ROLES.lupo.power]: 'Ogni notte i lupi si svegliano insieme e scelgono una vittima da sbranare.',
  [ROLES.lupetto.limits[0]]: 'Se il tenente lo protegge, l’attacco non ha effetto e resta lupetto.',
  [ROLES.lupetto.limits[1]]: 'Finché non è trasformato non conta come lupo per la vittoria.',
  [ROLES.lupetto.special[2]]: 'Nella notte in cui si trasforma il veggente lo vede ancora innocente.',
  'Né il tenente né lo scudo impediscono la morte per il legame.': 'Il tenente non impedisce la morte per il legame.',
};

/** Lo stesso testo per chi gioca senza la falsa traccia dei lupi. */
export const withoutTrail = (text: string): string =>
  text
    .replace(/^Salvo falsa traccia, (.)/, (_, first: string) => first.toUpperCase())
    .replace(/,? salvo falsa traccia|, compresa l’immunità alla falsa traccia/g, '');

/** Scheda di un ruolo, adatta alla partita: con i nomi dell'universo, con o senza le monete del villaggio e la falsa traccia. */
export function roleInfo(role: Role, coins = true, universe?: UniverseId, trail = true): RoleInfo {
  const info = trail ? rulesOf(role, coins) : trailless(rulesOf(role, coins));
  if (!universeOf(universe).words) return info;
  const w = (t: string) => inUniverse(universe, t);
  return { ...info, name: w(info.name), plural: w(info.plural), power: w(info.power), limits: info.limits.map(w), special: info.special.map(w) };
}

function trailless(info: RoleInfo): RoleInfo {
  const adapt = (lines: string[]) => lines.map(withoutTrail).filter((l) => !/falsa traccia/.test(l));
  return { ...info, limits: adapt(info.limits), special: adapt(info.special) };
}

function rulesOf(role: Role, coins: boolean): RoleInfo {
  const info = ROLES[role];
  if (coins) return info;
  if (role === 'cittadino')
    return {
      ...info,
      power: 'Di notte dorme. Di giorno discute e vota per trovare i lupi.',
      limits: ['Non ha poteri: la sua forza è il voto.'],
      special: [],
    };
  const adapt = (lines: string[]) => lines.map((l) => WITHOUT_COINS[l] ?? l).filter((l) => !/monet/.test(l));
  return { ...info, power: WITHOUT_COINS[info.power] ?? info.power, limits: adapt(info.limits), special: adapt(info.special) };
}

import type { Role, Team } from './types';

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
  'puttana',
  'criceto',
  'indemoniato',
  'mitomane',
  'cittadino',
];

/** Ruoli del villaggio il cui sospetto vale per le monete: nessuno di loro sa chi sono i lupi vivi. */
export const SUSPECT_ROLES: readonly Role[] = ['cittadino', 'medium', 'gufo', 'puttana'];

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
      'Braccia incrociate: una volta a partita e solo se il villaggio ha almeno 1 moneta. Nessuna vittima, monete azzerate.',
      'Silenzio: nelle notti dispari (impostazione predefinita) possono zittire un vivo qualsiasi, anche un lupo, ma mai chi è già stato zittito.',
      'Falsa traccia: una volta a partita, su un non lupo vivo che non sia il veggente. Il veggente lo vedrà come lupo solo quella notte.',
    ],
    special: [
      'Il silenzio si aggiunge all’uccisione o alle braccia incrociate.',
      'Il lupetto trasformato si sveglia con i lupi dalla notte successiva alla trasformazione.',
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
      'Il lupetto risulta NO se non è trasformato, o se è stato trasformato nella stessa notte.',
    ],
  },
  lupetto: {
    role: 'lupetto',
    name: 'Lupetto',
    plural: 'Lupetti',
    team: 'villaggio',
    power:
      'Gioca con il villaggio finché i lupi non lo attaccano: allora non muore e diventa un lupo a tutti gli effetti.',
    limits: [
      'Se il tenente lo protegge o ha lo scudo, l’attacco non ha effetto e resta lupetto.',
      'Finché non è trasformato non conta come lupo, né per la vittoria né per le monete.',
    ],
    special: [
      'Ogni notte il narratore lo chiama e gli fa SÌ (trasformato o già lupo) o NO.',
      'Dalla notte dopo la trasformazione si sveglia con i lupi; il suo passo diventa solo di copertura.',
      'Nella notte in cui si trasforma conta ancora come innocente (veggente e monete).',
    ],
  },
  tenente: {
    role: 'tenente',
    name: 'Tenente',
    plural: 'Tenenti',
    team: 'villaggio',
    power: 'Ogni notte protegge un giocatore dall’attacco dei lupi.',
    limits: ['Può proteggere anche se stesso.', 'Mai la stessa persona per due notti di fila.'],
    special: ['Se protegge il lupetto attaccato, il lupetto non si trasforma.'],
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
    power: 'Ogni notte indica un giocatore: il giorno dopo quella persona va comunque al ballottaggio.',
    limits: [
      'Non può indicare se stesso; può anche non indicare nessuno.',
      'Se l’indicato muore nella notte, l’effetto si perde.',
    ],
    special: [
      'Al mattino il narratore annuncia chi ha indicato il gufo, senza dire chi è il gufo.',
      'Dopo il primo voto vanno al ballottaggio il più votato e l’indicato dal gufo. Se il più votato è proprio lui, esce subito.',
      'Il suo voto nei sospetti conta per le monete, come quello dei cittadini.',
    ],
  },
  puttana: {
    role: 'puttana',
    name: 'Puttana',
    plural: 'Puttane',
    team: 'villaggio',
    optional: true,
    power: 'Due volte a partita, di notte, riporta in vita una persona morta.',
    limits: [
      'Una sola persona per notte; può anche non usare il potere.',
      'Comincia dalla seconda notte e sceglie tra chi era già fuori la sera.',
      'Non può riportare in vita se stessa.',
    ],
    special: [
      'Chi torna in vita riprende il suo ruolo; al mattino il narratore annuncia solo il nome.',
      'Se muore la stessa notte, la risurrezione vale lo stesso.',
      'Finché può ancora usare il potere, i morti non devono scoprire i ruoli degli altri.',
      'Il suo voto nei sospetti conta per le monete, come quello dei cittadini.',
    ],
  },
  criceto: {
    role: 'criceto',
    name: 'Criceto mannaro',
    plural: 'Criceti mannari',
    team: 'criceto',
    optional: true,
    power: 'Gioca da solo: se è ancora vivo quando la partita finisce, vince lui al posto di lupi o villaggio.',
    limits: [
      'I lupi non possono ucciderlo: se lo attaccano, quella notte non muore nessuno.',
      'Se il veggente lo interroga, risulta NO ma muore a fine notte.',
      'Al voto del giorno muore come tutti.',
    ],
    special: [
      'Di notte non si sveglia; con le carte coperte apre gli occhi solo nella prima notte, per farsi riconoscere.',
      'Per lupi e villaggio conta come un non lupo.',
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
  mitomane: {
    role: 'mitomane',
    name: 'Mitomane',
    plural: 'Mitomani',
    team: 'villaggio',
    optional: true,
    power: 'La prima notte sceglie chi imitare: se è un lupo diventa lupo, se è il veggente diventa veggente.',
    limits: ['Sceglie una volta sola, nella prima notte.', 'Se imita chiunque altro resta un abitante senza poteri.'],
    special: [
      'Diventato lupo, dalla seconda notte si sveglia con il branco.',
      'Diventato veggente, dalla seconda notte interroga una persona a notte. Il veggente non lo sa.',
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
      'Contano solo i voti di cittadini, medium, gufo e puttana vivi all’inizio della notte.',
      'Le monete sono al massimo 2.',
    ],
    special: [
      'Il voto vale anche se il cittadino muore quella stessa notte.',
      'Con la parità al primo posto il villaggio è "diviso" e non guadagna nulla.',
    ],
  },
};

export function roleName(role: Role): string {
  return ROLES[role].name;
}

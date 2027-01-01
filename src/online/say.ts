import { inUniverse, type Role, type RoleTally, type UniverseId } from '../logic';
import type { TalkLine } from './bots';

/**
 * Quello che una persona può dire ai bot difficili con i pulsanti: frasi già pronte, vere o false, per ogni ruolo.
 * Il telefono manda solo quale frase e su chi; il testo lo scrive il server, e i bot ne leggono il significato.
 */
export interface Phrase {
  id: string;
  /** La carta che si dichiara. Senza, è una frase che può dire chiunque. */
  role?: Role;
  /** Uno sfogo: sta con le emozioni, non con i ragionamenti. */
  mood?: true;
  /** Sul pulsante. I puntini dicono che si sceglie una persona. */
  label: string;
  /** {x} è la persona scelta. */
  text: string;
  /** Fra chi si sceglie: gli altri vivi, o chi è già fuori. */
  who?: 'vivi' | 'fuori';
  means: (x: string, table: { quiet: boolean }) => Pick<TalkLine, 'k' | 'ask' | 'facts' | 'feel'> & { target?: string };
}

const claim = (role: Role, rest: Omit<Phrase, 'role' | 'means' | 'id'> & { id: string; means?: Phrase['means'] }): Phrase => ({
  means: () => ({ k: 'rivela' }),
  ...rest,
  id: `${role}-${rest.id}`,
  role,
});

export const PHRASES: readonly Phrase[] = [
  { id: 'accuso', label: 'Accuso…', text: 'Per me {x} è un lupo.', who: 'vivi', means: (target) => ({ k: 'accusa', target }) },
  { id: 'voto', label: 'Votiamo…', text: 'Io oggi voto {x}. Chi viene con me?', who: 'vivi', means: (target) => ({ k: 'accusa', target }) },
  { id: 'dubito', label: 'Dubito di…', text: '{x} non mi convince.', who: 'vivi', means: (target) => ({ k: 'dubbio', target }) },
  { id: 'fido', label: 'Mi fido di…', text: 'Di {x} mi fido: lasciamo stare.', who: 'vivi', means: (target) => ({ k: 'fiducia', target }) },
  { id: 'ruolo', label: 'Chiedo il ruolo a…', text: '{x}, che ruolo hai?', who: 'vivi', means: (target) => ({ k: 'domanda', ask: 'ruolo', target }) },
  { id: 'chi', label: 'Chiedo chi vota a…', text: '{x}, tu chi voteresti?', who: 'vivi', means: (target) => ({ k: 'domanda', ask: 'voto', target }) },
  { id: 'difesa', label: 'Mi difendo', text: 'Non sono un lupo. Se esco io, i lupi ringraziano.', means: () => ({ k: 'difesa' }) },
  { id: 'scherzo', label: 'Provoco', text: 'Votatemi pure: non mi offendo.', means: () => ({ k: 'battuta' }) },
  { id: 'menti', label: 'Stai mentendo…', text: '{x}, stai mentendo. Si vede da qui.', who: 'vivi', means: (target) => ({ k: 'dubbio', target }) },
  { id: 'difenditi', label: 'Difenditi…', text: '{x}, convincimi che non sei un lupo.', who: 'vivi', means: (target) => ({ k: 'domanda', ask: 'difesa', target }) },
  { id: 'perche', label: 'Chiedo perché a…', text: '{x}, perché dici così? Spiegati.', who: 'vivi', means: (target) => ({ k: 'domanda', ask: 'perche', target }) },
  { id: 'notte', label: 'Chiedo della notte a…', text: '{x}, cosa hai fatto stanotte?', who: 'vivi', means: (target) => ({ k: 'domanda', ask: 'notte', target }) },
  { id: 'fidi', label: 'Ti fidi di me…', text: '{x}, tu ti fidi di me?', who: 'vivi', means: (target) => ({ k: 'domanda', ask: 'fiducia', target }) },
  { id: 'accordo', label: 'Do ragione a…', text: 'Ha ragione {x}: la penso allo stesso modo.', who: 'vivi', means: (target) => ({ k: 'accordo', target }) },
  { id: 'contrario', label: 'Do torto a…', text: 'No, {x}, su questo ti sbagli.', who: 'vivi', means: (target) => ({ k: 'contrario', target }) },
  { id: 'aiuto', label: 'Chi sa qualcosa?', text: 'Chi sa qualcosa parli adesso: domani può essere tardi.', means: () => ({ k: 'domanda', ask: 'aiuto' }) },
  { id: 'indeciso', label: 'Non so chi votare', text: 'Non so chi votare. Ditemi un nome e perché.', means: () => ({ k: 'domanda', ask: 'voto' }) },
  { id: 'fretta', label: 'Decidiamo', text: 'Basta girare in tondo: scegliamo un nome.', means: () => ({ k: 'chiacchiera', feel: 'fretta' }) },

  { id: 'rabbia', mood: true, label: 'Mi arrabbio con…', text: '{x}, adesso mi hai proprio stancato!', who: 'vivi', means: (target) => ({ k: 'rabbia', target }) },
  { id: 'smettila', mood: true, label: 'Smettila…', text: '{x}, smettila di puntare il dito a caso!', who: 'vivi', means: (target) => ({ k: 'rabbia', target }) },
  { id: 'vergogna', mood: true, label: 'Vergognati…', text: 'Vergognati, {x}! Ci stai facendo perdere!', who: 'vivi', means: (target) => ({ k: 'rabbia', target }) },
  { id: 'delusione', mood: true, label: 'Che delusione…', text: '{x}, da te non me l’aspettavo.', who: 'vivi', means: (target) => ({ k: 'rabbia', target }) },
  { id: 'calma', mood: true, label: 'Calmati…', text: '{x}, respira. Ne parliamo con calma.', who: 'vivi', means: (target) => ({ k: 'calma', target }) },
  { id: 'silenzio', mood: true, label: 'Calma tutti', text: 'Basta urlare! Parliamo uno alla volta.', means: () => ({ k: 'calma' }) },
  { id: 'scusa', mood: true, label: 'Chiedo scusa a…', text: 'Scusa, {x}: su di te ho esagerato.', who: 'vivi', means: (target) => ({ k: 'scuse', target }) },
  { id: 'grazie', mood: true, label: 'Ringrazio…', text: 'Grazie, {x}: almeno tu mi ascolti.', who: 'vivi', means: (target) => ({ k: 'accordo', target }) },
  { id: 'risata', mood: true, label: 'Rido di…', text: 'Ahah, {x}, questa è la più bella di oggi!', who: 'vivi', means: (target) => ({ k: 'chiacchiera', feel: 'risata', target }) },
  { id: 'paura', mood: true, label: 'Ho paura', text: 'Ho paura: stanotte potrebbe toccare a me.', means: () => ({ k: 'chiacchiera', feel: 'paura' }) },
  { id: 'lutto', mood: true, label: 'Che tristezza', text: 'Mi manca chi non c’è più. Troviamo chi è stato.', means: () => ({ k: 'chiacchiera', feel: 'lutto' }) },
  { id: 'sfogo', mood: true, label: 'Non ne posso più', text: 'Non ne posso più di bugie e mezze frasi!', means: () => ({ k: 'chiacchiera', feel: 'sfogo' }) },
  { id: 'giuro', mood: true, label: 'Lo giuro', text: 'Ve lo giuro su quello che volete: sto dalla vostra parte.', means: () => ({ k: 'difesa' }) },

  claim('lupo', { id: 'confesso', label: 'Confesso', text: 'Sì, sono un lupo. E adesso che fate?' }),
  claim('lupo', { id: 'branco', label: 'Il mio branco è…', text: 'Sono un lupo, e nel branco con me c’è {x}.', who: 'vivi', means: (target) => ({ k: 'rivela', target }) }),
  claim('veggente', { id: 'lupo', label: 'Ho visto un lupo…', text: 'Sono il veggente. Ho guardato {x}: è un lupo!', who: 'vivi', means: (id) => ({ k: 'rivela', facts: [{ id, wolf: true, how: 'visione' }] }) }),
  claim('veggente', { id: 'innocente', label: 'Ho visto un innocente…', text: 'Sono il veggente. Ho guardato {x}: non è un lupo.', who: 'vivi', means: (id) => ({ k: 'rivela', facts: [{ id, wolf: false, how: 'visione' }] }) }),
  claim('veggente', { id: 'tace', label: 'Mi dichiaro e basta', text: 'Sono il veggente, ma quello che ho visto lo dico domani.' }),
  claim('lupetto', { id: 'buono', label: 'Sto ancora con voi', text: 'Sono il lupetto: finché i lupi non mi mordono sto con voi.' }),
  claim('lupetto', { id: 'esca', label: 'Attenti ai lupi', text: 'Sono il lupetto. Se i lupi mi cercano, da domani siete uno in meno.' }),
  claim('tenente', { id: 'protetto', label: 'Ho protetto…', text: 'Sono il tenente. Stanotte ho protetto {x}.', who: 'vivi', means: (id, { quiet }) => ({ k: 'rivela', ...(quiet && { facts: [{ id, wolf: false, how: 'guardia' }] }) }) }),
  claim('tenente', { id: 'proteggo', label: 'Proteggerò…', text: 'Sono il tenente. La prossima notte sto davanti alla porta di {x}.', who: 'vivi' }),
  claim('medium', { id: 'lupo', label: 'Era un lupo…', text: 'Sono il medium. Gli spiriti dicono che {x} era un lupo.', who: 'fuori', means: (id) => ({ k: 'rivela', facts: [{ id, wolf: true, how: 'spiriti' }] }) }),
  claim('medium', { id: 'innocente', label: 'Non era un lupo…', text: 'Sono il medium. Gli spiriti dicono che {x} non era un lupo.', who: 'fuori', means: (id) => ({ k: 'rivela', facts: [{ id, wolf: false, how: 'spiriti' }] }) }),
  claim('medium', { id: 'ascolto', label: 'Ascolto gli spiriti', text: 'Sono il medium: votate pure, e domani vi dico se era un lupo.' }),
  claim('gufo', { id: 'indico', label: 'Indicherò…', text: 'Sono il gufo. La prossima notte indico {x}, e domani si va al ballottaggio.', who: 'vivi' }),
  claim('gufo', { id: 'dico', label: 'Mi dichiaro', text: 'Sono il gufo: al ballottaggio ci mando io chi non mi convince.' }),
  claim('burattinaio', { id: 'penitenza', label: 'Penitenza a…', text: 'Sono il burattinaio. La prossima penitenza tocca a {x}.', who: 'vivi' }),
  claim('burattinaio', { id: 'dico', label: 'Mi dichiaro', text: 'Sono il burattinaio: le penitenze del mattino sono opera mia.' }),
  claim('pettegola', { id: 'ascolto', label: 'Ascolterò…', text: 'Sono la pettegola. Stanotte vado a sentire cosa si dice di {x}.', who: 'vivi' }),
  claim('pettegola', { id: 'dico', label: 'Mi dichiaro', text: 'Sono la pettegola: i confronti del mattino vengono da me.' }),
  claim('guaritrice', { id: 'riporto', label: 'Riporterò tra noi…', text: 'Sono la guaritrice. La prossima notte provo a riportare tra noi {x}.', who: 'fuori' }),
  claim('guaritrice', { id: 'dico', label: 'Mi dichiaro', text: 'Sono la guaritrice: se esco io, non torna più nessuno.' }),
  claim('cupido', { id: 'freccia', label: 'Una freccia a…', text: 'Sono Cupido. Una delle mie frecce è per {x}.', who: 'vivi' }),
  claim('cupido', { id: 'dico', label: 'Attenti al legame', text: 'Sono Cupido: pensateci bene, chi votate può portarsi via un altro.' }),
  claim('criceto', { id: 'dico', label: 'Mi dichiaro', text: 'Sono il criceto mannaro: i lupi con me si spezzano i denti.' }),
  claim('scemo', { id: 'votatemi', label: 'Votatemi!', text: 'Sono lo scemo del villaggio: votatemi, non aspetto altro.' }),
  claim('scemo', { id: 'risparmio', label: 'Non sprecate il voto', text: 'Sono lo scemo del villaggio. Votare me è un voto buttato.' }),
  claim('indemoniato', { id: 'dico', label: 'Mi dichiaro', text: 'Sono l’indemoniato: tifo per i lupi, ma non so chi sono.' }),
  claim('truccavoti', { id: 'dico', label: 'Mi dichiaro', text: 'Sono il truccavoti: contate bene, perché i voti li sposto io.' }),
  claim('mitomane', { id: 'niente', label: 'Ho imitato… (niente)', text: 'Sono il mitomane. Ho imitato {x} e non è cambiato niente: non è un lupo, e nemmeno il veggente.', who: 'vivi', means: (id) => ({ k: 'rivela', facts: [{ id, wolf: false, how: 'imitazione' }] }) }),
  claim('mitomane', { id: 'veggente', label: 'Ho imitato… (il veggente)', text: 'Sono il mitomane. Ho imitato {x}, che è il veggente: ora vedo anch’io.', who: 'vivi', means: (id) => ({ k: 'rivela', facts: [{ id, wolf: false, how: 'imitazione', seer: true }] }) }),
  claim('mitomane', { id: 'visto', label: 'Ora vedo: è un lupo…', text: 'Sono il mitomane e ho preso gli occhi del veggente. Ho guardato {x}: è un lupo!', who: 'vivi', means: (id) => ({ k: 'rivela', facts: [{ id, wolf: true, how: 'visione' }] }) }),
  claim('mitomane', { id: 'innocente', label: 'Ora vedo: non è un lupo…', text: 'Sono il mitomane e ho preso gli occhi del veggente. Ho guardato {x}: non è un lupo.', who: 'vivi', means: (id) => ({ k: 'rivela', facts: [{ id, wolf: false, how: 'visione' }] }) }),
  claim('cittadino', { id: 'dico', label: 'Mi dichiaro', text: 'Sono un cittadino qualunque: nessun segreto, solo il mio voto.' }),
  claim('cittadino', { id: 'sospetto', label: 'Sospetto di…', text: 'Sono un cittadino qualunque, ma {x} non me la racconta giusta.', who: 'vivi', means: (target) => ({ k: 'accusa', target }) }),
];

/** Le frasi che hanno senso in questa partita: solo sui ruoli che ci sono davvero. */
export const phrasesFor = (roles: readonly RoleTally[]): Phrase[] => PHRASES.filter((p) => !p.role || roles.some((r) => r.role === p.role && r.n));

/** Con i nomi dell'universo, prima di inserire quello di chi gioca. */
export const phraseText = (p: Phrase, universe: UniverseId | undefined, x = ''): string => inUniverse(universe, p.text).replaceAll('{x}', () => x);

/** Quante frasi al giorno può dire ognuno: oltre coprirebbe quelle degli altri. */
export const MAX_SAY = 30;

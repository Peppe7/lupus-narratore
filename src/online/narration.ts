import {
  dayCandidates,
  dayOutcomeLine,
  morningLinesFlavored,
  nightIntroLine,
  nightSteps,
  pick,
  roleCall,
  currentSuspectCaller,
  victoryLine,
  wakeCall,
  type GameState,
  type NightStep,
  type Role,
} from '../logic';

/** Le frasi del narratore, uguali per il gioco online e per la voce dell'assistente. */

const SUSPECTS = 'Aprite gli occhi, in silenzio: ognuno indichi un sospettato.';
const SUSPECTS_END = 'Bene così. Richiudete gli occhi.';

/** Una frase d'atmosfera prima di ogni chiamata: dice la stessa cosa che il ruolo sia vivo o no. */
const MOOD: Partial<Record<NightStep, readonly string[]>> = {
  sospetti: [
    'Qualcuno tra voi mente, e dorme benissimo.',
    'Guardatevi bene: chi vi sorride di giorno, di notte potrebbe avere fame.',
    'Un sospetto non costa niente. Sbagliarlo, invece, costa caro.',
  ],
  lupi: [
    'Un ramo si spezza nel bosco. Qualcuno ha fame.',
    'La luna è piena, e dal bosco arriva un ringhio.',
    'Se sentite dei passi, non è il vicino.',
    'Qualcuno si alza dal letto, e non per un bicchiere d’acqua.',
  ],
  tenente: [
    'Una lanterna attraversa la piazza.',
    'Qualcuno dorme, qualcuno monta la guardia.',
    'Passi pesanti sulla strada: qualcuno veglia su di voi.',
  ],
  lupetto: ['Qualcuno, stanotte, fa sogni molto strani.', 'Qualcuno evita di guardare la luna.', 'Un cucciolo si gira e si rigira nel letto.'],
  veggente: ['Una candela si accende dietro una tenda.', 'La nebbia si apre, dentro una sfera di vetro.', 'C’è chi vede meglio a occhi chiusi.'],
  medium: ['Un soffio freddo, e la fiamma trema.', 'I morti parlano poco, ma non dimenticano niente.'],
  gufo: ['Un battito d’ali sopra i tetti.', 'Due occhi gialli vi guardano dall’alto.'],
  puttana: ['Qualcuno conosce tutte le porte, anche quella dell’aldilà.', 'Qualcuno sa la strada per tornare indietro.'],
  criceto: ['Qualcosa di piccolo rosicchia nel buio.'],
  indemoniato: ['Una risata nel buio, e poi più niente.'],
  mitomane: ['Davanti allo specchio, qualcuno vede sempre un’altra persona.', 'Stanotte qualcuno vorrebbe una vita diversa.'],
  giro: ['Il buio comincia a schiarire.', 'Manca poco all’alba. Chissà chi la vedrà.', 'Le ultime ombre rientrano a casa.'],
};
const DISCUSS = [
  'Il villaggio discute: chi sono i lupi? Poi si vota.',
  'La piazza è vostra. Accuse, alibi e bugie: tutto è permesso. Poi si vota.',
  'Qualcuno qui ha dormito poco e mangiato molto. Chi sono i lupi? Parlatene, poi si vota.',
  'Guardatevi negli occhi, se ne avete il coraggio. Chi sono i lupi? Poi si vota.',
  'Chi parla troppo è sospetto, e chi tace pure. Discutete, poi si vota.',
];
const VOTE = [
  'È il momento di votare: ognuno sceglie chi eliminare.',
  'Basta parole. Ognuno scelga chi eliminare.',
  'Nella piazza cala il silenzio. È il momento di votare.',
  'Un nome a testa, e che la coscienza vi assista. Si vota.',
];

export const ASK_TRAIL = 'Volete lasciare una falsa traccia su qualcuno?';
export const goodnight = (role: Role) => `Buonanotte ${roleCall(role)}.`;

/** Ruolo chiamato in un passo della notte (null per i passi di tutti). */
export function calledRole(step: NightStep): Role | null {
  if (step === 'intro' || step === 'sospetti' || step === 'giro') return null;
  return step === 'lupi' ? 'lupo' : step;
}

/** Frasi fisse ({x} = un nome): servono a registrare la voce. */
export const FIXED_LINES: readonly string[] = [
  SUSPECTS,
  SUSPECTS_END,
  ...Object.values(MOOD).flat(),
  ...DISCUSS,
  ...VOTE,
  'Ballottaggio tra {x} e {x}.',
  ASK_TRAIL,
  '{x}, indica un sospettato.',
];

const choose = (g: GameState, key: string, list: readonly string[], flavor: boolean) =>
  flavor ? pick(`${key}|${g.id}|${g.night}`, list) : list[0];

/** Buonanotte a chi ha appena finito, un po' d'atmosfera, poi buongiorno al ruolo seguente. */
function nightCall(g: GameState, flavor: boolean): string[] {
  const steps = nightSteps(g);
  const before = calledRole(steps[steps.indexOf(g.nightStep) - 1] ?? 'intro');
  const now = calledRole(g.nightStep);
  const mood = MOOD[g.nightStep];
  return [
    ...(before ? [goodnight(before)] : []),
    ...(flavor && mood ? [choose(g, `umore-${g.nightStep}`, mood, true)] : []),
    ...(now ? [wakeCall(now)] : []),
  ];
}

export function sayLines(g: GameState, flavor = true): string[] {
  if (g.phase === 'fine') return [victoryLine(g, flavor)];
  if (g.phase === 'notte') {
    if (g.nightStep === 'intro') return [nightIntroLine(g, flavor)];
    if (g.nightStep === 'sospetti') return [...nightCall(g, flavor), SUSPECTS];
    return [...(g.nightStep === 'lupi' ? [SUSPECTS_END] : []), ...nightCall(g, flavor)];
  }
  if (g.phase === 'mattina') return morningLinesFlavored(g, flavor);
  const day = g.day!;
  if (day.step === 'discussione') return [choose(g, 'discussione', DISCUSS, flavor)];
  if (day.step === 'voto')
    return [
      day.round === 2 && day.candidates?.length !== 1
        ? `Ballottaggio tra ${dayCandidates(g)
            .map((p) => p.name)
            .join(', ')
            .replace(/, ([^,]*)$/, ' e $1')}.`
        : choose(g, 'voto', VOTE, flavor),
    ];
  return [dayOutcomeLine(g, flavor)];
}

/** Al tavolo, con l'assistente: per i sospetti ci si chiama uno alla volta. */
export function tableLines(g: GameState, flavor = true): string[] {
  if (g.phase !== 'notte' || g.nightStep === 'intro') return sayLines(g, flavor);
  const caller = g.nightStep === 'sospetti' ? currentSuspectCaller(g) : null;
  return caller ? [`${caller.name}, indica un sospettato.`] : nightCall(g, flavor);
}

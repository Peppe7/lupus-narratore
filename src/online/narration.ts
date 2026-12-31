import {
  dayCandidates,
  dayOutcomeLines,
  manyGhosts,
  listNames,
  rotatingLine,
  morningLinesFlavored,
  nightIntroLine,
  nightSteps,
  roleCall,
  coinsOn,
  currentSuspectCaller,
  inUniverse,
  swapLines,
  victoryLines,
  wakeCall,
  type GameState,
  type NightStep,
  type Role,
} from '../logic';
import { DOOR_REPLY } from './voice-text';

/** Le frasi del narratore, uguali per il gioco online e per la voce dell'assistente. */

const SUSPECTS = 'Aprite gli occhi, in silenzio: ognuno indichi un sospettato.';
const SUSPECTS_END = 'Bene così. Richiudete gli occhi.';

export const LA_PORTA = [
  'Chiudete gli occhi. In questo villaggio c’è una regola che nessuno osa infrangere.',
  'Se qualcuno bussa alla vostra porta dopo il tramonto, non chiedete mai chi è.',
  'Perché a un lupo basta sentirvi parlare una volta sola, per rubarvi la voce.',
  DOOR_REPLY,
];

/** Una frase d'atmosfera prima di ogni chiamata: dice la stessa cosa che il ruolo sia vivo o no. */
const MOOD: Partial<Record<NightStep, readonly string[]>> = {
  sospetti: [
    'C’era qualcosa di strano in quella voce. A chi somigliava?',
    'Ripensate all’ultima bugia che avete sentito oggi.',
    'Qualcuno ha trattenuto il fiato. Proprio accanto a voi.',
  ],
  lupi: [
    'Tre colpi alla porta. Poi il rumore di un’unghia sul legno.',
    'I cani hanno smesso di abbaiare. Tutti insieme.',
    'Dal bosco arrivano impronte di lupo. Sulla soglia diventano piedi nudi.',
    'La chiave gira piano nella serratura. Da fuori.',
  ],
  tenente: [
    'La lanterna oscilla. Per un istante sul muro ci sono due ombre.',
    'Il chiavistello è ancora al suo posto. Il legno intorno è tutto graffiato.',
    'A ogni passo della ronda, un altro passo risponde.',
  ],
  lupetto: [
    'Dal fondo della gola sale un suono sconosciuto.',
    'Nel sonno, una mano si chiude sul lenzuolo. La stoffa si strappa.',
    'Una voce nella testa sussurra piano. Vieni con noi.',
  ],
  veggente: [
    'Una goccia di cera cade sul vetro. Sotto affiora un volto.',
    'Nella bacinella l’acqua è ferma. Il riflesso si muove.',
    'Dietro le palpebre chiuse, due occhi si aprono.',
  ],
  medium: [
    'Dal fondo del pozzo risale un bisbiglio.',
    'La sedia vuota si avvicina al tavolo.',
  ],
  gufo: [
    'Qualcosa sfiora il tetto. Una piuma scivola sotto la porta.',
    'Due occhi gialli passano da una finestra all’altra.',
  ],
  burattinaio: [
    'Un filo pende dal soffitto. All’altro capo, qualcosa si muove.',
    'In soffitta una marionetta gira la testa. Nessuno tiene i fili.',
  ],
  pettegola: [
    'Una tenda si scosta di un dito. Qualcuno prende nota.',
    'Due finestre bisbigliano tra loro, da un lato all’altro della strada.',
  ],
  fantasma: [
    'Una candela si spegne. Poi si riaccende da sola.',
    'Nel corridoio vuoto, un passo trascina una catena.',
  ],
  guaritrice: [
    'Sotto la terra fredda si sente battere un cuore.',
    'Al cancello del cimitero qualcuno aspetta una mano.',
  ],
  cupido: [
    'Una corda si tende nel buio. Il fischio arriva dopo.',
    'Due cuori saltano un battito, nello stesso istante.',
  ],
  criceto: [
    'Piccoli denti rosicchiano il bordo di una trappola.',
    'Sotto il pavimento, minuscole zampe corrono verso il buio.',
  ],
  scemo: [
    'In piazza qualcuno ride da solo, e saluta il pozzo.',
    'Un sonaglio tintinna per strada. A quest’ora non c’è nessuno.',
  ],
  indemoniato: [
    'Dalla cappella arriva una risata. La porta è murata da anni.',
    'La campana suona da sola. La corda giace a terra.',
  ],
  truccavoti: [
    'Nell’urna vuota si sente frusciare la carta.',
    'Una mano cancella un nome. Un’altra lo riscrive.',
  ],
  mitomane: [
    'Allo specchio il sorriso arriva un istante in ritardo.',
    'Una voce si esercita a pronunciare il vostro nome.',
  ],
  giro: [
    'Filtra la prima luce. Sulla porta, i graffi sono dalla parte di dentro.',
    'Il cielo schiarisce. Da dietro la porta arriva un ultimo colpo.',
    'Si avvicina l’alba. Per strada, le impronte finiscono nel nulla.',
  ],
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
export const goodnight = (role: Role, many = false) => `Buonanotte ${roleCall(role, many)}.`;

/** Ruolo chiamato in un passo della notte (null per i passi di tutti). */
export function calledRole(step: NightStep): Role | null {
  if (step === 'intro' || step === 'sospetti' || step === 'giro') return null;
  return step === 'lupi' ? 'lupo' : step;
}

/** Oltre questo numero i nomi non si leggono più uno per uno: ci vorrebbero minuti prima di poter votare. */
const SPOKEN_NAMES = 5;
/** Un ballottaggio con tanti nomi: ognuno li trova da scegliere sul proprio schermo. */
export const CROWDED_RUNOFF = 'Ballottaggio: i nomi sono sullo schermo.';

/** Frasi fisse ({x} = un nome): servono a registrare la voce. */
export const FIXED_LINES: readonly string[] = [
  SUSPECTS,
  SUSPECTS_END,
  ...LA_PORTA,
  ...Object.values(MOOD).flat(),
  ...DISCUSS,
  ...VOTE,
  'Ballottaggio tra {x} e {x}.',
  CROWDED_RUNOFF,
  ASK_TRAIL,
  '{x}, indica un sospettato.',
];

export function nightMood(g: GameState, flavor: boolean): string | null {
  const lines = MOOD[g.nightStep];
  return flavor && lines ? rotatingLine(g, `umore-${g.nightStep}`, lines, true) : null;
}

/** Con il narratore automatico l'atmosfera si sente solo qui: a ogni chiamata la notte diventava troppo lunga. */
const AUTO_MOOD: readonly NightStep[] = ['lupi', 'giro'];

/** Buonanotte a chi ha appena finito, un po' d'atmosfera, poi buongiorno al ruolo seguente, con i nomi dell'universo. */
function nightCall(g: GameState, flavor: boolean): string[] {
  const steps = nightSteps(g);
  const before = calledRole(steps[steps.indexOf(g.nightStep) - 1] ?? 'intro');
  const now = calledRole(g.nightStep);
  const mood = nightMood(g, flavor);
  const ghosts = manyGhosts(g);
  return [
    ...(before ? [goodnight(before, ghosts)] : []),
    ...(mood ? [mood] : []),
    ...(now ? [wakeCall(now, ghosts)] : []),
  ].map((line) => inUniverse(g.settings.universe, line));
}

export function sayLines(g: GameState, flavor = true): string[] {
  // Solo chi ha vinto: chi è uscito per ultimo, e come, si legge nel resoconto.
  if (g.phase === 'fine') return victoryLines(g, flavor);
  if (g.phase === 'notte') {
    if (g.nightStep === 'intro' && flavor && g.night === 1 && (g.settings.universe ?? 'classico') === 'classico')
      return [...LA_PORTA];
    if (g.nightStep === 'intro') return [nightIntroLine(g, flavor)];
    const call = nightCall(g, flavor && AUTO_MOOD.includes(g.nightStep));
    if (g.nightStep === 'sospetti') return [...call, SUSPECTS];
    return [...(g.nightStep === 'lupi' && coinsOn(g) ? [SUSPECTS_END] : []), ...call];
  }
  if (g.phase === 'mattina') return morningLinesFlavored(g, flavor);
  const day = g.day!;
  if (day.step === 'discussione') return [rotatingLine(g, 'discussione', DISCUSS, flavor)];
  if (day.step === 'voto') {
    // Se il primo turno era truccato si dice prima del ballottaggio: i finalisti non tornano con i voti visti.
    if (day.round === 1 || day.candidates?.length === 1) return [...swapLines(g), rotatingLine(g, 'voto', VOTE, flavor)];
    const names = dayCandidates(g).map((p) => p.name);
    return [...swapLines(g), names.length > SPOKEN_NAMES ? CROWDED_RUNOFF : `Ballottaggio tra ${listNames(names)}.`];
  }
  return dayOutcomeLines(g, flavor);
}

/** Al tavolo, con l'assistente: per i sospetti ci si chiama uno alla volta. */
export function tableLines(g: GameState, flavor = true): string[] {
  if (g.phase !== 'notte' || g.nightStep === 'intro') return sayLines(g, flavor);
  const caller = g.nightStep === 'sospetti' ? currentSuspectCaller(g) : null;
  if (!caller) return nightCall(g, flavor);
  const mood = g.draft.suspectIndex === 0 && nightMood(g, flavor);
  return [...(mood ? [mood] : []), `${caller.name}, indica un sospettato.`];
}

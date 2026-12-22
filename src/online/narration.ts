import {
  dayCandidates,
  dayOutcomeLine,
  morningLinesFlavored,
  nightIntroLine,
  nightSteps,
  roleCall,
  currentSuspectCaller,
  victoryLine,
  wakeCall,
  type GameState,
  type NightStep,
  type Role,
} from '../logic';

/** Le frasi del narratore, uguali per il gioco online e per la voce dell'assistente. */

const SAY: Partial<Record<NightStep, string>> = {
  sospetti: 'Aprite gli occhi, in silenzio: ognuno indichi un sospettato.',
  giro: 'Il narratore passa dietro a tutti, in silenzio.',
};
const DISCUSS = 'Il villaggio discute: chi sono i lupi? Poi si vota.';
const VOTE = 'È il momento di votare: ognuno sceglie chi eliminare.';

export const ASK_SILENCE = 'Volete zittire qualcuno?';
export const ASK_TRAIL = 'Volete lasciare una falsa traccia su qualcuno?';
export const goodnight = (role: Role) => `Buonanotte ${roleCall(role)}.`;

/** Ruolo chiamato in un passo della notte (null per i passi di tutti). */
export function calledRole(step: NightStep): Role | null {
  if (step === 'intro' || step === 'sospetti' || step === 'giro') return null;
  return step === 'lupi' ? 'lupo' : step;
}

/** Frasi fisse ({x} = un nome): servono a registrare la voce. */
export const FIXED_LINES: readonly string[] = [
  ...Object.values(SAY),
  DISCUSS,
  VOTE,
  'Ballottaggio tra {x} e {x}.',
  ASK_SILENCE,
  ASK_TRAIL,
  '{x}, indica un sospettato.',
];

export function sayLines(g: GameState, flavor = true): string[] {
  if (g.phase === 'fine') return [victoryLine(g, flavor)];
  if (g.phase === 'notte') {
    if (g.nightStep === 'intro') return [nightIntroLine(g, flavor)];
    const role = calledRole(g.nightStep);
    return [role ? wakeCall(role) : SAY[g.nightStep] ?? ''];
  }
  if (g.phase === 'mattina') return morningLinesFlavored(g, flavor);
  const day = g.day!;
  if (day.step === 'discussione') return [DISCUSS];
  if (day.step === 'voto')
    return [
      day.round === 2
        ? `Ballottaggio tra ${dayCandidates(g)
            .map((p) => p.name)
            .join(' e ')}.`
        : VOTE,
    ];
  return [dayOutcomeLine(g, flavor)];
}

/**
 * Al tavolo, con l'assistente: ci si chiama uno alla volta e chi ha finito va rimandato a dormire,
 * perché gli occhi sono aperti davvero.
 */
export function tableLines(g: GameState, flavor = true): string[] {
  if (g.phase !== 'notte' || g.nightStep === 'intro') return sayLines(g, flavor);
  const caller = g.nightStep === 'sospetti' ? currentSuspectCaller(g) : null;
  if (caller) return [`${caller.name}, indica un sospettato.`];
  const steps = nightSteps(g);
  const before = calledRole(steps[steps.indexOf(g.nightStep) - 1] ?? 'intro');
  const now = calledRole(g.nightStep);
  return [...(before ? [goodnight(before)] : []), ...(now ? [wakeCall(now)] : [])];
}

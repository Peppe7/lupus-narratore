/** La plancia di chi narra (Narratore al Tavolo): cosa pesa adesso su ogni giocatore e quali poteri restano. */
import {
  awakeWolves,
  calledPlayers,
  coinsOn,
  currentSuspectCaller,
  ghostsOf,
  hamsterWinner,
  cupidLeft,
  nameOf,
  revivesLeft,
  roleAlive,
  roleInGame,
  scaredToday,
  tallySuspicions,
  trailOn,
} from './rules';
import type { GameState, Player } from './types';
import { CAST, onCard } from './universes';

export interface BoardTag {
  text: string;
  tone: 'male' | 'bene' | 'nota';
}

/** A chi tocca adesso di notte, anche se è già fuori dal gioco. */
export function onStage(g: GameState): Player[] {
  if (g.phase !== 'notte') return [];
  switch (g.nightStep) {
    case 'intro':
    case 'giro':
      return [];
    case 'sospetti': {
      const caller = currentSuspectCaller(g);
      return caller ? [caller] : [];
    }
    case 'lupi':
      return awakeWolves(g);
    default:
      return calledPlayers(g, g.nightStep);
  }
}

/** Le scelte di stanotte, gli effetti di oggi e quelli che durano, giocatore per giocatore. */
export function boardTags(g: GameState): Record<string, BoardTag[]> {
  const tags: Record<string, BoardTag[]> = {};
  const add = (id: string | null | undefined, text: string, tone: BoardTag['tone'] = 'nota') => {
    if (id) (tags[id] ??= []).push({ text, tone });
  };

  if (g.phase === 'notte') {
    const d = g.draft;
    if (d.wolves?.kind === 'uccidi') add(d.wolves.target, 'vittima di stanotte', 'male');
    add(d.protect, 'protetto', 'bene');
    add(g.shield, 'scudo', 'bene');
    add(d.falseTrail, 'falsa traccia', 'male');
    for (const [seer, role] of [[d.seer, 'veggente'], [d.mythoSeer, 'mitomane']] as const)
      for (const id of seer?.targets ?? []) add(id, `${CAST[role].name}: ${seer!.results[id] ? 'SÌ' : 'NO'}`);
    add(d.revive, 'torna in vita', 'bene');
    add(d.owl, 'domani al ballottaggio');
    add(d.puppet?.id, 'domani fa penitenza');
    add(d.scare, 'domani non parla e non vota', 'male');
    const gossip = onCard(g.settings.universe, 'pettegola').name;
    add(d.gossip, `${gossip}: stanotte`);
    if (roleAlive(g, 'pettegola')) add(g.lastGossip, `${gossip}: aspetta il confronto`);
    add(d.rig, `${CAST.truccavoti.name}: stanotte`);
    if (roleAlive(g, 'truccavoti')) add(g.rigFirst, `${CAST.truccavoti.name}: aspetta la coppia`);
    if (roleAlive(g, 'tenente') && !d.protect) add(g.lastProtected, 'protetto ieri');
    if (coinsOn(g)) for (const [id, n] of Object.entries(tallySuspicions(g))) add(id, `sospetti: ${n}`);
  } else {
    const m = g.morning;
    if (m?.victim && m.victim.fate !== 'morto')
      add(m.victim.id, m.victim.fate === 'trasformato' ? `morso: ora è ${CAST.lupo.name.toLowerCase()}` : 'morso, ma è vivo', 'bene');
    add(m?.revived, 'tornato in vita', 'bene');
    if (m?.penance) add(m.penance.id, `penitenza: ${m.penance.what}`);
    add(scaredToday(g), 'oggi non parla e non vota', 'male');
    if (g.day?.round === 2) for (const id of g.day.candidates ?? []) add(id, 'al ballottaggio', 'male');
    else add(g.owlToday, 'indicato per il ballottaggio');
    add(g.doubleVote, 'vale 2 voti', 'bene');
    add(g.shield, 'scudo per stanotte', 'bene');
  }
  if (g.rigged) for (const [id, other] of [g.rigged, [...g.rigged].reverse()]) add(id, `scambia i voti con ${nameOf(g, other)}`);

  for (const p of ghostsOf(g)) if (!p.alive) add(p.id, 'fantasma');
  for (const id of g.lovers ?? []) add(id, 'frecciato');
  if (roleAlive(g, 'cupido')) add(g.cupidFirst, 'prima freccia');
  add(g.fool, 'ha vinto', 'bene');
  add(hamsterWinner(g)?.id, 'ha vinto', 'bene');
  return tags;
}

/** Monete e poteri che si possono ancora usare. */
export function boardFacts(g: GameState): string[] {
  const facts: string[] = [];
  if (coinsOn(g)) {
    facts.push(`Monete: ${g.coins}${g.coinsHeld ? ' (rimandate)' : ''}`);
    facts.push(`Braccia incrociate: ${g.used.braccia ? 'usate' : 'disponibili'}`);
  }
  if (trailOn(g)) facts.push(`Falsa traccia: ${g.used.falsaTraccia ? 'usata' : 'disponibile'}`);
  if (roleInGame(g, 'guaritrice')) facts.push(`Risurrezioni rimaste: ${revivesLeft(g)}`);
  if (roleInGame(g, 'cupido')) facts.push(`${CAST.cupido.name}: ${g.lovers ? 'ha già una coppia' : !cupidLeft(g) ? 'nessuno da colpire' : g.cupidFirst ? 'gli resta una freccia' : 'ha due frecce'}`);
  return facts;
}

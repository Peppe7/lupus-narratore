import { alivePlayers, capital, listNames, morningDeaths, nameOf, onCard, type CoinOutcome, type GameState } from '../logic';
import type { TableNote } from './protocol';

const NEWS: Partial<Record<CoinOutcome, string>> = {
  fiutato: 'il villaggio ha fiutato qualcosa',
  diviso: 'il villaggio è diviso',
  sparite: 'sono sparite',
};

const COINS_KEPT = {
  scelta: 'tenute per domani',
  potere: 'tenute per domani, nessuna maggioranza sul potere',
  destinatario: 'tenute per domani, nessuna maggioranza sul destinatario',
};

/**
 * Cosa finisce negli appunti di tutti con l'ultima mossa: gli annunci del mattino, le monete, i voti contati, chi esce.
 * Solo ciò che la stanza ha già detto o mostrato a chiunque, mai una scelta della notte né la causa di una morte.
 * `open`: al tavolo si indica davanti a tutti, quindi si segna anche chi ha votato chi. Dai telefoni i nomi restano nascosti.
 */
export function tableNotes(before: GameState, now: GameState, open: boolean): TableNote[] {
  const notes: TableNote[] = [];
  const add = (mark: TableNote['mark'], label: string, text: string, votes?: TableNote['votes']) =>
    notes.push({ n: now.night, mark, label, text, ...(votes && { votes }) });
  const name = (id: string) => nameOf(now, id);
  const names = (ids: readonly string[]) => listNames(ids.map(name));

  const gone = now.players.filter((p, i) => p.gone && !before.players[i].gone);
  if (gone.length) add('esce', 'Tolto dalla partita', listNames(gone.map((p) => p.name)));

  if (before.phase === 'notte' && now.phase !== 'notte' && now.morning) {
    const m = now.morning;
    const role = (r: 'gufo' | 'pettegola' | 'fantasma' | 'burattinaio') => capital(onCard(now.settings.universe, r).name);
    const deaths = morningDeaths(now);
    add(deaths.length ? 'esce' : 'alba', 'Fuori nella notte', deaths.length ? names(deaths) : 'nessuno');
    if (m.revived) add('alba', 'Di nuovo in gioco', name(m.revived));
    if (NEWS[m.outcome]) add('monete', 'Monete', NEWS[m.outcome]!);
    // A partita finita il resto non si annuncia più.
    if (now.phase !== 'fine') {
      if (m.owl) add('gufo', role('gufo'), `ha indicato ${name(m.owl)}`);
      if (m.gossip) add('pettegola', role('pettegola'), `${names(m.gossip.pair)}, ${m.gossip.same ? 'stessa fazione' : 'fazioni diverse'}`);
      if (m.scared) add('fantasma', role('fantasma'), `${name(m.scared)} oggi non parla e non vota`);
      if (m.penance) add('burattinaio', role('burattinaio'), `${name(m.penance.id)} oggi deve ${m.penance.what}`);
    }
  }

  const coins = before.phase === 'mattina' && !before.morning?.coinDecision ? now.morning?.coinDecision : null;
  if (coins)
    add('monete', 'Monete', coins.kind === 'rimanda'
      ? COINS_KEPT[coins.reason ?? 'scelta']
      : `${coins.kind === 'scudo' ? 'scudo' : 'doppio voto'} a ${name(coins.target)}`);

  const day = now.day;
  if (before.phase === 'giorno' && before.day?.step === 'voto' && day && day !== before.day) {
    // Il voto rapido registra solo com'è finita.
    if (day.lastTally && day.lastTally !== before.day.lastTally) {
      const counts = Object.entries(day.lastTally).sort((a, b) => b[1] - a[1]);
      add('voto', before.day.round === 2 ? 'Ballottaggio' : 'Votazione', counts.map(([id, n]) => `${name(id)}\u00a0${n}`).join(', ') || 'nessun voto',
        open ? now.log.slice(before.log.length).find((e) => e.votes)?.votes : undefined);
    }
    if (day.swapped) add('truccavoti', 'Voti truccati', `si scambiano quelli di ${names(day.swapped)}`);
    if (day.step === 'voto' && gone.length) return notes;
    if (day.step === 'voto') {
      const all = day.candidates!.length === alivePlayers(now).length;
      add('voto', 'Vanno al ballottaggio', all ? 'tutti i vivi' : names(day.candidates!));
    } else if (day.eliminated) {
      add('esce', 'Fuori al voto', `${name(day.eliminated)}${day.drawn ? ', per sorteggio' : ''}`);
      if (day.heartbroken) add('cupido', 'Legame di Cupido', `si porta via anche ${name(day.heartbroken)}`);
    } else add('alba', 'Fuori al voto', day.finalTie ? 'nessuno, parità' : 'nessuno');
  }
  return notes;
}

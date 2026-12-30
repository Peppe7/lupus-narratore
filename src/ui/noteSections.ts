import type { Me, Note, TableNote } from '../online/protocol';

export type NoteRow = Omit<TableNote, 'n' | 'mark'> & Pick<Note, 'target'> & { mark: TableNote['mark'] | 'riposo' };
export interface NoteSection {
  k: Note['k'];
  n: number;
  rows: NoteRow[];
}

/** Il proprio voto sta dov'era quello contato del tavolo, e con un nome che non si confonde. */
const OWN_VOTE: Partial<Record<string, { label: string; under: string }>> = {
  Voto: { label: 'Hai votato', under: 'Votazione' },
  Ballottaggio: { label: 'Al ballottaggio hai votato', under: 'Ballottaggio' },
};

/**
 * Mosse proprie e scelte del tavolo insieme: una sezione per ogni notte e ogni giorno, in ordine.
 * Di un voto restano il proprio e com'è finita: quanti ne ha presi ognuno si segna solo se si sa anche chi li ha dati (al tavolo).
 * `out`: quando si è usciti. Fino ad allora ogni notte ha la sua scheda, anche se non si è fatto niente: un salto sembrerebbe un errore.
 */
export function noteSections(notes: readonly Note[], choices: readonly TableNote[], out?: Me['out']): NoteSection[] {
  const sections: NoteSection[] = [];
  const at = (k: Note['k'], n: number) => {
    let s = sections.find((x) => x.k === k && x.n === n);
    if (!s) sections.push((s = { k, n, rows: [] }));
    return s;
  };
  for (const { n, ...row } of choices) at('giorno', n).rows.push(row);
  const own = new Set<NoteRow>();
  for (const { k, n, ...note } of notes) {
    const { rows } = at(k, n);
    const vote = note.mark === 'voto' ? OWN_VOTE[note.label] : undefined;
    const under = vote ? rows.findIndex((r) => r.mark === 'voto' && r.label === vote.under) : -1;
    const row: NoteRow = vote ? { ...note, label: vote.label } : note;
    own.add(row);
    rows.splice(under < 0 ? rows.length : under + 1, 0, row);
  }
  for (const s of sections) s.rows = s.rows.filter((r) => r.mark !== 'voto' || r.votes || own.has(r));
  const last = Math.max(0, ...sections.filter((s) => s.k === 'giorno').map((s) => s.n));
  for (let n = 1; n <= Math.min(last, out?.n ?? last); n++) {
    const { rows } = at('notte', n);
    if (!rows.length) rows.push({ mark: 'riposo', label: 'Le tue mosse', text: 'nessuna' });
  }
  return sections.filter((s) => s.rows.length).sort((a, b) => a.n - b.n || Number(a.k === 'giorno') - Number(b.k === 'giorno'));
}

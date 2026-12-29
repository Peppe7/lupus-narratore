import type { Note, TableNote } from '../online/protocol';

export type NoteRow = Omit<TableNote, 'n'> & Pick<Note, 'target'>;
export interface NoteSection {
  k: Note['k'];
  n: number;
  rows: NoteRow[];
}

/** Il proprio voto sta sotto quello contato del tavolo, e con un nome che non si confonde. */
const OWN_VOTE: Partial<Record<string, { label: string; under: string }>> = {
  Voto: { label: 'Il tuo voto', under: 'Votazione' },
  Ballottaggio: { label: 'Il tuo voto al ballottaggio', under: 'Ballottaggio' },
};

/** Mosse proprie e scelte del tavolo insieme: una sezione per ogni notte e ogni giorno, in ordine. */
export function noteSections(notes: readonly Note[], choices: readonly TableNote[]): NoteSection[] {
  const sections: NoteSection[] = [];
  const at = (k: Note['k'], n: number) => {
    let s = sections.find((x) => x.k === k && x.n === n);
    if (!s) sections.push((s = { k, n, rows: [] }));
    return s;
  };
  for (const { n, ...row } of choices) at('giorno', n).rows.push(row);
  for (const { k, n, ...row } of notes) {
    const { rows } = at(k, n);
    const own = row.mark === 'voto' ? OWN_VOTE[row.label] : undefined;
    const under = own ? rows.findIndex((r) => r.mark === 'voto' && r.label === own.under) : -1;
    rows.splice(under < 0 ? rows.length : under + 1, 0, own ? { ...row, label: own.label } : row);
  }
  return sections.sort((a, b) => a.n - b.n || Number(a.k === 'giorno') - Number(b.k === 'giorno'));
}

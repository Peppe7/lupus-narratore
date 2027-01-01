import { useState } from 'react';
import { onCard, type Role } from '../../logic';
import { RoleIcon } from '../../ui/art/icons';
import { useUniverse } from '../../ui/art/universe';
import type { ClientMsg, Note, RoomView } from '../protocol';
import { PHRASES, phrasesFor, phraseText, type Phrase } from '../say';

const TABS = [['tutti', 'Frasi'], ['serio', 'La tua carta'], ['bluff', 'Bluff']] as const;
type Tab = (typeof TABS)[number][0];

const plain = (name: string) => name.replace(/ \(bot\)$/, '');

/** La frase vera per una cosa che si è scoperta davvero, se c'è. */
function truth({ n, seen, mark, target }: Note, role: Role, night: number): { phrase: Phrase; target: string } | null {
  const id = seen
    ? { visione: seen.wolf ? (role === 'mitomane' ? 'visto' : 'lupo') : 'innocente', spiriti: seen.wolf ? 'lupo' : 'innocente', imitazione: seen.seer ? 'veggente' : 'niente', guardia: '' }[seen.how]
    : mark === 'tenente' && n === night ? 'protetto' : '';
  const phrase = PHRASES.find((p) => p.role === role && p.id === `${role}-${id}`);
  const who = seen?.id ?? target;
  return phrase && who ? { phrase, target: who } : null;
}

/** I pulsanti per parlare ai bot difficili: frasi pronte, vere o false. La frase si legge per intero prima di dirla. */
export function SayPanel({ view, left, send }: { view: RoomView; left: number; send: (msg: ClientMsg) => boolean }) {
  const { id: universe } = useUniverse();
  const { players, roles = [], talk = [], night } = view.game!;
  const { pid, role: mine, notes } = view.me;
  const [tab, setTab] = useState<Tab>('tutti');
  const [mask, setMask] = useState<Role | null>(null);
  const [phrase, setPhrase] = useState<Phrase | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const pick = (p: Phrase | null, x: string | null = null) => {
    setPhrase(p);
    setTarget(x);
  };
  const name = (id: string) => plain(players.find((p) => p.id === id)?.name ?? '');
  const all = phrasesFor(roles);
  const masks = roles.filter((r) => r.n && r.role !== mine).map((r) => r.role);
  const shown = tab === 'tutti' ? all.filter((p) => !p.role) : all.filter((p) => p.role === (tab === 'serio' ? mine : mask));
  // Di chi si può parlare: un vivo per chi si guarda o si protegge, chi è fuori per gli spiriti.
  const people = (p: Phrase) => players.filter((x) => x.id !== pid && x.alive === (p.who === 'vivi'));
  const usable = (p: Phrase) => !p.who || people(p).length > 0;
  const facts = tab === 'serio' && mine
    ? notes.flatMap((n) => truth(n, mine, night) ?? []).filter((t, i, list) => people(t.phrase).some((x) => x.id === t.target) && list.findLastIndex((x) => x.phrase === t.phrase && x.target === t.target) === i).slice(-4)
    : [];
  const text = phrase && (!phrase.who || target) ? phraseText(phrase, universe, target ? name(target) : '') : null;
  const said = !!text && talk.some((l) => l.from === pid && l.n === night && l.text === text);
  return (
    <section className="say-panel card-panel" aria-label="Parla ai bot">
      <h3>Parla ai bot</h3>
      <div className="seg wide-seg" role="group" aria-label="Che cosa vuoi dire">
        {TABS.map(([t, label]) => (
          <button key={t} className={`seg-btn${tab === t ? ' sel' : ''}`} aria-pressed={tab === t} onClick={() => { setTab(t); pick(null); }}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'bluff' && (
        <div className="say-chips" role="group" aria-label="Fingi di essere">
          {masks.map((r) => (
            <button key={r} className={mask === r ? 'on' : ''} aria-pressed={mask === r} onClick={() => { setMask(r); pick(null); }}>
              <RoleIcon role={r} size={18} /> {onCard(universe, r).name}
            </button>
          ))}
        </div>
      )}
      {tab === 'bluff' && !mask && <p className="muted small">Scegli chi fingere di essere. I bot controllano se la storia regge.</p>}
      {facts.length > 0 && (
        <div className="say-chips say-true" role="group" aria-label="Quello che sai davvero">
          {facts.map((f) => (
            <button key={f.phrase.id + f.target} className={phrase === f.phrase && target === f.target ? 'on' : ''} onClick={() => pick(f.phrase, f.target)}>
              {f.phrase.label.replace('…', '')} {name(f.target)} ✓
            </button>
          ))}
        </div>
      )}
      <div className="say-chips" role="group" aria-label="Frasi">
        {shown.filter(usable).map((p) => (
          <button key={p.id} className={phrase === p ? 'on' : ''} aria-pressed={phrase === p} onClick={() => pick(phrase === p ? null : p)}>
            {p.label}
          </button>
        ))}
      </div>
      {phrase?.who && (
        <div className="say-chips say-people" role="group" aria-label="Di chi parli">
          {people(phrase).map((p) => (
            <button key={p.id} className={target === p.id ? 'on' : ''} aria-pressed={target === p.id} onClick={() => setTarget(p.id)}>
              {plain(p.name)}
            </button>
          ))}
        </div>
      )}
      {text && <p className="say-preview">«{text}»</p>}
      <button
        className="btn wide"
        disabled={!text || said || !left}
        onClick={() => phrase && send({ t: 'say', phrase: phrase.id, ...(target && { target }) }) && pick(null)}
      >
        {!left ? 'Per oggi hai detto abbastanza' : said ? 'Oggi l’hai già detto' : text ? 'Dillo a tutti' : phrase ? 'Scegli di chi parli' : 'Scegli una frase'}
      </button>
      {left > 0 && left <= 3 && <p className="muted small">{left === 1 ? 'Ti resta una frase' : `Ti restano ${left} frasi`} per oggi.</p>}
    </section>
  );
}

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { WIN } from '../logic';
import { Shell } from '../online/client/Shell';
import { erase, list, signIn, signOut, useSuperadmin, type Lists } from '../online/client/superadmin';
import { MATCH_STATES, PAGE, ROOM_STATES, type MatchRow, type MatchState, type RoomRow, type RoomState } from '../online/registry';
import { MoonIcon } from '../ui/art/icons';
import { Sheet } from '../ui/Sheet';
import { Forest } from './Forest';
import { MaintenanceSwitch } from './Maintenance';
import './superadmin.css';

type What = keyof Lists;
type Row = RoomRow | MatchRow;

const MODE = { auto: 'Narratore Automatico', tavolo: 'Narratore al Tavolo' } as const;
const ROOM_LABEL: Record<RoomState, string> = { sala: 'In attesa', gioco: 'In gioco', finita: 'Partita finita', chiusa: 'Chiusa' };
const MATCH_LABEL: Record<MatchState, string> = { corso: 'In corso', pausa: 'Sospesa', interrotta: 'Mai conclusa', finita: 'Finita' };
const FILTERS: Record<What, readonly [string, string][]> = {
  stanze: ROOM_STATES.map((s) => [s, ROOM_LABEL[s]]),
  partite: MATCH_STATES.map((s) => [s, MATCH_LABEL[s]]),
};

const when = (t: number) => new Date(t).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const message = (e: unknown) => (e as Error).message;

export function Superadmin() {
  const inside = useSuperadmin();
  useEffect(() => {
    document.title = 'LUPUS! – Superadmin';
  }, [inside]);
  return inside ? <Panel /> : <Login />;
}

function Login() {
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signIn(user.trim(), password);
    } catch (e) {
      setError(message(e));
      setPassword('');
      setBusy(false);
    }
  };
  return (
    <Forest>
      <form className="admin-login" onSubmit={submit}>
        <h2>Superadmin</h2>
        <label className="field">
          <span>Nome utente</span>
          <input value={user} onChange={(e) => setUser(e.target.value)} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={200} />
        </label>
        <label className="field">
          <span>Password</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" maxLength={200} />
        </label>
        {error && <p className="blocked-inline" role="alert">{error}</p>}
        <button className="btn primary big wide" disabled={busy || !user.trim() || !password}>
          {busy ? 'Verifico…' : 'Entra'}
        </button>
      </form>
    </Forest>
  );
}

function Panel() {
  const [what, setWhat] = useState<What>('stanze');
  const [error, setError] = useState<string | null>(null);
  return (
    <Shell
      sky="notte"
      className="superadmin"
      top={
        <header className="topbar">
          <span className="topbar-title">
            <MoonIcon size={20} /> Superadmin
          </span>
          <span className="spacer" />
          <a className="btn ghost small" href="/">Vai all’app</a>
          <button className="btn ghost small" onClick={() => void signOut().catch((e) => setError(message(e)))}>Esci</button>
        </header>
      }
    >
      <div className="screen">
        <h1 className="title">Stanze e partite</h1>
        {error && <p className="blocked-inline" role="alert">{error}</p>}
        <MaintenanceSwitch />
        <div className="seg wide-seg" role="group" aria-label="Cosa mostrare">
          {(['stanze', 'partite'] as const).map((x) => (
            <button key={x} className={`seg-btn${what === x ? ' sel' : ''}`} aria-pressed={what === x} onClick={() => setWhat(x)}>
              {x === 'stanze' ? 'Stanze' : 'Partite'}
            </button>
          ))}
        </div>
        <Listing key={what} what={what} />
      </div>
    </Shell>
  );
}

function Listing({ what }: { what: What }) {
  const [state, setState] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  /** Pagine già lette; 0 = la prima è in arrivo. */
  const [pages, setPages] = useState(0);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(true);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [doomed, setDoomed] = useState<Row[] | null>(null);
  const rooms = what === 'stanze';
  /** Vale solo l'ultima richiesta: cambiando filtro in fretta, le risposte di prima si scartano. */
  const asked = useRef(0);

  const load = useCallback(async (page: number) => {
    const mine = ++asked.current;
    setBusy(true);
    try {
      const out = await list(what, state, page);
      if (mine !== asked.current) return;
      const next: Row[] = out.rows;
      // Fra una pagina e l'altra l'elenco può scorrere: chi c'è già non si ripete.
      setRows((old) => (page ? [...old, ...next.filter((r) => !old.some((o) => o.id === r.id))] : next));
      setCounts(out.counts as Record<string, number>);
      setMore(out.more);
      setPages(page + 1);
    } catch (e) {
      if (mine !== asked.current) return;
      setNote({ text: message(e), bad: true });
    }
    setBusy(false);
  }, [what, state]);
  useEffect(() => void load(0), [load]);

  const remove = async (gone: Row[]) => {
    setDoomed(null);
    setBusy(true);
    let [deleted, failed] = [0, 0];
    let result: typeof note;
    try {
      for (let i = 0; i < gone.length; i += PAGE) {
        const out = await erase(what, gone.slice(i, i + PAGE).map((r) => r.id));
        deleted += out.deleted;
        failed += out.failed;
      }
      const text = rooms ? count(deleted, 'stanza eliminata', 'stanze eliminate') : count(deleted, 'partita eliminata', 'partite eliminate');
      result = failed ? { text: `${text}. ${failed === 1 ? 'Una non risponde' : `${failed} non rispondono`}: riprova.`, bad: true } : { text: `${text}.` };
    } catch (e) {
      result = { text: message(e), bad: true };
    }
    // L'esito si legge insieme all'elenco aggiornato.
    setNote(null);
    await load(0);
    setNote((problem) => problem ?? result);
  };

  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const alive = doomed?.filter((r) => (rooms ? (r as RoomRow).state === 'gioco' : ['corso', 'pausa'].includes(r.state))).length ?? 0;
  return (
    <>
      <div className="chips" role="group" aria-label="Filtra per stato">
        {[[null, 'Tutte'] as const, ...FILTERS[what]].map(([s, label]) => (
          <button key={label} className={`chip${state === s ? ' sel' : ''}`} aria-pressed={state === s} onClick={() => { setNote(null); setState(s); }}>
            {label} · {s ? counts[s] ?? 0 : total}
          </button>
        ))}
      </div>
      <div className="admin-tools">
        <button className="btn small" disabled={busy} onClick={() => { setNote(null); void load(0); }}>Aggiorna</button>
        {rows.length > 1 && (
          <button className="btn ghost small danger" disabled={busy} onClick={() => setDoomed(rows)}>
            Elimina le {rows.length} elencate
          </button>
        )}
      </div>
      {note && <p className={note.bad ? 'blocked-inline' : 'notice'} role="status">{note.text}</p>}
      {!rows.length && <p className="muted">{busy ? 'Carico l’elenco…' : pages ? (rooms ? 'Nessuna stanza.' : 'Nessuna partita.') : 'Elenco non disponibile.'}</p>}
      <ul className="admin-list" aria-busy={busy}>
        {rows.map((r) => (
          <li key={r.id} className="card-panel">
            {rooms ? <RoomInfo r={r as RoomRow} /> : <MatchInfo m={r as MatchRow} />}
            <button className="btn ghost small danger" disabled={busy} aria-label={`Elimina ${rooms ? 'la stanza' : 'la partita della stanza'} ${r.code}`} onClick={() => setDoomed([r])}>
              Elimina
            </button>
          </li>
        ))}
      </ul>
      {more && <button className="btn wide" disabled={busy} onClick={() => void load(pages)}>Mostra altre</button>}
      {doomed && (
        <Sheet title={title(doomed, rooms)} onClose={() => setDoomed(null)}>
          <p className="muted">
            {rooms
              ? 'Con la stanza spariscono anche le sue partite. Chi è collegato esce subito e il codice non vale più.'
              : 'Se si sta ancora giocando, tutti tornano in sala d’attesa.'}{' '}
            Non si può annullare.
          </p>
          {alive > 0 && <p><strong>{doomed.length === 1 ? 'È ancora in gioco.' : alive === 1 ? 'Una è ancora in gioco.' : `${alive} sono ancora in gioco.`}</strong></p>}
          <button className="btn primary wide" onClick={() => void remove(doomed)}>Elimina definitivamente</button>
          <button className="btn ghost wide" autoFocus onClick={() => setDoomed(null)}>Annulla</button>
        </Sheet>
      )}
    </>
  );
}

function title(gone: Row[], rooms: boolean): string {
  if (gone.length === 1) return rooms ? `Eliminare la stanza ${gone[0].code}?` : `Eliminare la partita della stanza ${gone[0].code}?`;
  return `Eliminare ${gone.length} ${rooms ? 'stanze' : 'partite'}?`;
}

function Info({ code, state, label, children }: { code: string; state: string; label: string; children: ReactNode }) {
  return (
    <div className="admin-info">
      <strong className="admin-code">{code}</strong> <span className={`badge st-${state}`}>{label}</span>
      {children}
    </div>
  );
}

function RoomInfo({ r }: { r: RoomRow }) {
  return (
    <Info code={r.code} state={r.state} label={ROOM_LABEL[r.state]}>
      <p>{MODE[r.mode]}{r.host && ` · la gestisce ${r.host}`}</p>
      <p className="muted small">
        {r.closed ? count(r.people, 'persona', 'persone') : `${count(r.people, 'persona', 'persone')}, ${count(r.online, 'collegata', 'collegate')}`} · creata {when(r.created)} ·{' '}
        {r.closed ? `chiusa ${when(r.closed)}` : `ultimo uso ${when(r.used)}`}
      </p>
    </Info>
  );
}

function MatchInfo({ m }: { m: MatchRow }) {
  return (
    <Info code={m.code} state={m.state} label={MATCH_LABEL[m.state]}>
      <p>
        {MODE[m.mode]} · {count(m.players, 'giocatore', 'giocatori')}{m.bots > 0 && ` (${m.bots} bot)`} · notte {m.night}
      </p>
      <p className="muted small">
        Iniziata {when(m.started)} · {m.ended ? `${m.state === 'finita' ? 'finita' : 'interrotta'} ${when(m.ended)}` : `ultima mossa ${when(m.updated)}`}
        {m.winner && ` · ${WIN[m.winner as keyof typeof WIN]}`}
      </p>
    </Info>
  );
}

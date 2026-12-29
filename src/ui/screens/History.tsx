import { Chronicle } from '../Chronicle';
import { NightRecap } from '../NightRecap';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { GameRecord } from '../../logic';
import { CAST, WIN, POWER_LABELS, cleanName, computeStats, hamsterWinner, onCard, parseBackup, type PowerKey } from '../../logic';
import { ScrollIcon } from '../art/icons';
import { clearRecords, deleteRecord, listRecords, loadRoster, putRecords } from '../storage';
import { StorySheet } from './Story';

export function HistoryScreen({
  onRoster,
}: {
  /** Nomi della rubrica trovati nel backup importato. */
  onRoster: (names: string[]) => void;
}) {
  const [records, setRecords] = useState<GameRecord[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [story, setStory] = useState<GameRecord | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const reload = () =>
    listRecords()
      .then(setRecords)
      .catch(() => {
        setRecords([]);
        setMsg('Impossibile leggere lo storico su questo dispositivo.');
      });
  useEffect(() => {
    void reload();
  }, []);

  const stats = useMemo(() => computeStats(records ?? []), [records]);

  /** Vittorie del criceto mannaro e dello scemo del villaggio. */
  const others = stats.hamsterWins > 0 || stats.hamsterShared > 0 || stats.foolWins > 0;

  const exportJSON = async () => {
    const data = { app: 'lupus-narratore', version: 1, exportedAt: new Date().toISOString(), games: records ?? [], roster: loadRoster() };
    const text = JSON.stringify(data, null, 2);
    const name = `lupus-storico-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([text], name, { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Storico partite LUPUS!' });
        setMsg('Backup condiviso.');
        return;
      }
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return;
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setMsg('Backup scaricato.');
  };

  const importJSON = async (f: File) => {
    try {
      const json = JSON.parse(await f.text()) as { roster?: unknown };
      const parsed = parseBackup(json);
      if (Array.isArray(json.roster)) onRoster(json.roster.map(cleanName).filter(Boolean));
      await putRecords(parsed);
      await reload();
      setMsg(`${parsed.length === 1 ? 'Importata 1 partita' : `Importate ${parsed.length} partite`} (quelle già presenti vengono aggiornate).`);
    } catch (e) {
      // L'errore di lettura del browser è tecnico e in inglese.
      setMsg(`Import non riuscito: ${e instanceof SyntaxError ? 'il file non è un backup di LUPUS!' : (e as Error).message}`);
    }
  };

  if (!records) return <div className="screen"><p className="muted">Caricamento…</p></div>;

  return (
    <div className="screen">
      <h1 className="title">Storico e statistiche</h1>
      {msg && (
        <p className="note" role="status">
          {msg}
        </p>
      )}

      <section className="card-panel stats-head">
        <div className="duel">
          <div className="duel-side d-wolves">
            <strong>{stats.wolfWins}</strong>
            <span>Lupi · {stats.wolfPct}%</span>
          </div>
          {stats.hamsterWins > 0 && (
            <div className="duel-side" style={{ textAlign: 'center', color: 'var(--ok)' }}>
              <strong>{stats.hamsterWins}</strong>
              <span>Criceto · {stats.hamsterPct}%</span>
            </div>
          )}
          <div className="duel-side d-village">
            <strong>{stats.villageWins}</strong>
            <span>Villaggio · {stats.villagePct}%</span>
          </div>
        </div>
        <div className="duel-bar" aria-hidden="true" style={{ display: 'flex' }}>
          <span style={{ width: `${stats.games ? stats.wolfPct : 50}%` }} />
          <span style={{ width: `${stats.foolSoloPct}%`, background: 'var(--r-scemo)' }} />
          <span style={{ width: `${stats.hamsterPct}%`, background: 'var(--ok)' }} />
        </div>
        <p className="muted">
          {stats.games === 1 ? '1 partita' : `${stats.games} partite`} · durata media {stats.avgNights.toLocaleString('it-IT')} {stats.avgNights === 1 ? 'notte' : 'notti'}
          {stats.foolWins > 0 && ` · lo scemo del villaggio ha vinto ${stats.foolWins === 1 ? '1 volta' : `${stats.foolWins} volte`}`}
          {stats.hamsterShared > 0 && ` · il criceto mannaro ha vinto con i lupi ${stats.hamsterShared === 1 ? '1 volta' : `${stats.hamsterShared} volte`}`}
        </p>
      </section>

      <section className="card-panel">
        <h2>Equilibrio</h2>
        {stats.balance ? (
          <>
            <p>
              {stats.balance.text} ({stats.balance.dominant} al {stats.balance.pct}%)
            </p>
          </>
        ) : stats.games < 10 ? (
          <p className="muted">Servono almeno 10 partite per valutare l’equilibrio (ora {stats.games}).</p>
        ) : (
          <p>Le squadre sono in equilibrio: nessuna supera il 70% di vittorie.</p>
        )}
      </section>

      {stats.players.length > 0 && (
        <section className="card-panel" style={{ overflowX: 'auto' }}>
          <h2>Giocatori</h2>
          <table className="table">
            <thead>
              <tr>
                <th>Nome</th>
                <th>Giocate</th>
                <th>Vinte</th>
                <th>da lupo</th>
                <th>da villaggio</th>
                {others && <th>scemo o criceto</th>}
              </tr>
            </thead>
            <tbody>
              {stats.players.map((p) => (
                <tr key={p.name}>
                  <td>{p.name}</td>
                  <td>{p.played}</td>
                  <td>{p.won}</td>
                  <td>{p.wonAsWolf}</td>
                  <td>{p.wonAsVillage}</td>
                  {others && <td>{p.won - p.wonAsWolf - p.wonAsVillage}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {stats.games > 0 && (
        <section className="card-panel">
          <h2>Uso dei poteri</h2>
          <ul className="powers">
            {(Object.keys(stats.powers) as PowerKey[]).map((k) => (
              <li key={k}>
                <span>{POWER_LABELS[k]}</span>
                <span className="bar" style={{ width: `${stats.powers[k].pct}%` }} />
                <span className="muted">
                  {stats.powers[k].pct.toLocaleString('it-IT')}% delle partite · {stats.powers[k].total} {stats.powers[k].total === 1 ? 'volta' : 'volte'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card-panel">
        <h2>Backup</h2>
        <div className="row">
          <button className="btn" onClick={exportJSON} disabled={!records.length}>
            Esporta / condividi
          </button>
          <button className="btn ghost" onClick={() => fileRef.current?.click()}>
            Importa JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importJSON(f);
              e.target.value = '';
            }}
          />
        </div>
      </section>

      <h2>Partite</h2>
      {!records.length && <p className="muted">Ancora nessuna partita conclusa.</p>}
      <ul className="games">
        {records.map((r) => (
          <li key={r.id} className={`card-panel game-row ${r.winner === 'lupi' ? 'w-wolves' : r.winner === 'criceto' || r.winner === 'scemo' ? 'w-hamster' : 'w-village'}`}>
            <button className="game-row-head" onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>
              <strong>
                {WIN[r.winner]}
                {hamsterWinner(r) && ' (e il criceto)'}
                {r.fool && r.winner !== 'scemo' && ' (e lo scemo)'}
              </strong>
              <span>{formatDate(r.endedAt || r.date)}</span>
              <span className="muted">
                {r.players.length} giocatori · {r.nights} {r.nights === 1 ? 'notte' : 'notti'}
              </span>
            </button>
            {open === r.id && (
              <div className="game-detail">
                <p>
                  {r.players.map((p) => `${p.name} (${Object.hasOwn(CAST, p.role) ? onCard(r.universe, p.role).name : p.role}${p.alive ? '' : ', †'})`).join(', ')}
                </p>
                <NightRecap record={r} />
                <details>
                  <summary>Cronaca segreta</summary>
                  <Chronicle log={r.log} universe={r.universe} />
                </details>
                <div className="row">
                  <button className="btn small" onClick={() => setStory(r)}>
                    <ScrollIcon size={18} /> Racconto
                  </button>
                  <button
                    className="btn ghost small danger"
                    onClick={async () => {
                      if (!confirm('Eliminare questa partita dallo storico?')) return;
                      await deleteRecord(r.id);
                      await reload();
                    }}
                  >
                    Elimina
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      {records.length > 0 && (
        <button
          className="btn ghost small danger wide"
          onClick={async () => {
            if (!confirm('Cancellare tutto lo storico? Esporta prima un backup se vuoi conservarlo.')) return;
            await clearRecords();
            await reload();
          }}
        >
          Cancella tutto lo storico
        </button>
      )}
      {story && <StorySheet record={story} onClose={() => setStory(null)} />}
    </div>
  );
}

function formatDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
}

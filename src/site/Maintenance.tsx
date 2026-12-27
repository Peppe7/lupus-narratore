import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { checkMaintenance, switchMaintenance, useMaintenance } from '../online/client/maintenance';
import { activateOwner, useOwner } from '../online/client/owner';
import { stopMusic } from '../ui/sounds';
import { Forest } from './Forest';

/** In manutenzione l'app si apre solo a chi l'ha creata; gli altri rientrano da soli alla riapertura. */
export function Gate({ children }: { children: ReactNode }) {
  const closed = useMaintenance();
  const owner = useOwner();
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible') void checkMaintenance();
    };
    check();
    const timer = window.setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('online', check);
    };
  }, []);
  if (!closed || owner) return children;
  return owner === null ? null : <Closed />;
}

function Closed() {
  const [key, setKey] = useState('');
  const [wrong, setWrong] = useState(false);
  // La pagina di prima può aver lasciato la musica accesa.
  useEffect(() => stopMusic(0.5), []);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setWrong(!(await activateOwner(key)));
  };
  return (
    <Forest>
      <div className="closed">
        <h2>App in manutenzione</h2>
        <p>Torna più tardi: alla riapertura questa pagina si aggiorna da sola. Se stavi giocando, la partita è ferma e la ritrovi.</p>
        <details>
          <summary>Ho il codice capo</summary>
          <form className="add-row" onSubmit={submit}>
            <input value={key} onChange={(e) => setKey(e.target.value)} placeholder="Codice capo" autoCapitalize="characters" autoComplete="off" maxLength={24} aria-label="Codice capo" />
            <button className="btn" disabled={!key.trim()}>
              Entra
            </button>
          </form>
          {wrong && <p className="blocked-inline" role="alert">Codice non valido.</p>}
        </details>
      </div>
    </Forest>
  );
}

/** L'interruttore, sulla pagina iniziale di chi ha creato l'app. */
export function MaintenanceSwitch() {
  const on = useMaintenance();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const change = async (next: boolean) => {
    if (next && !confirm('Mettere l’app in manutenzione? Entro un minuto si chiude per tutti tranne te, anche per chi sta giocando.')) return;
    setBusy(true);
    setError(null);
    await switchMaintenance(next).catch((e: Error) => setError(e.message));
    setBusy(false);
  };
  return (
    <>
      <label className={`switch-row${on ? ' on' : ''}`}>
        <span>
          <strong>App in manutenzione</strong>
          <span className="muted small">{on ? 'Accesa: gli altri vedono un avviso. Tu usi l’app come sempre.' : 'Spenta: l’app è aperta a tutti.'}</span>
        </span>
        <input type="checkbox" role="switch" checked={on} disabled={busy} onChange={(e) => void change(e.target.checked)} />
      </label>
      {error && <p className="blocked-inline" role="alert">{error}</p>}
    </>
  );
}

import { useEffect, useState } from 'react';

/** Il primo download può richiedere qualche secondo anche dopo l'apertura della pagina. */
export function OfflineStatus() {
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const network = () => setOffline(!navigator.onLine);
    const sw = navigator.serviceWorker;
    let active = true;
    const check = () => {
      if (sw) void sw.ready.then(r => { if (active) setReady(!!r.active && !!sw.controller); });
    };
    check();
    sw?.addEventListener('controllerchange', check);
    window.addEventListener('online', network);
    window.addEventListener('offline', network);
    return () => {
      active = false;
      sw?.removeEventListener('controllerchange', check);
      window.removeEventListener('online', network);
      window.removeEventListener('offline', network);
    };
  }, []);
  return (
    <div className="offline-status" role="status">
      {offline ? 'Sei offline. Puoi giocare al tavolo.' : ready ? '✓ Modalità al tavolo pronta anche offline' : '10–15 giocatori · 5 universi'}
    </div>
  );
}

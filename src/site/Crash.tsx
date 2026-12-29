import { Component, type ReactNode } from 'react';
import { session } from '../ui/safeStorage';

/** Ultima rete: se una schermata si rompe resta una spiegazione e una via d'uscita, mai una pagina bianca. */
export class Crash extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });

  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <div className="app theme-notte">
        <main className="main">
          <div className="screen" role="alert">
            <h1 className="title">Qualcosa si è rotto</h1>
            <p>Ricarica la pagina: la partita salvata riprende da dove era. Se succede di nuovo, torna all’inizio.</p>
            <button className="btn primary wide" onClick={() => location.reload()}>
              Ricarica
            </button>
            <button
              className="btn wide"
              onClick={() => {
                // Si torna fuori dalla partita, che resta salvata: riaprirla subito ripeterebbe l'errore.
                session.set('lupus.inGame', '0');
                location.href = import.meta.env.BASE_URL;
              }}
            >
              Torna all’inizio
            </button>
          </div>
        </main>
      </div>
    );
  }
}

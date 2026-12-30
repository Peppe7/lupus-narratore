import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/cinzel/latin-400.css';
import '@fontsource/cinzel/latin-700.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import './styles.css';
import './online/client/online.css';
import './atmosphere.css';
import App from './App';
import { registerServiceWorker } from './pwa';
import { Crash } from './site/Crash';
import { Gate } from './site/Maintenance';
import { keepVoiceOffline } from './ui/offlineVoice';
import { installViewportFix } from './ui/viewport';

installViewportFix();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Crash>
      <Gate>
        <App />
      </Gate>
    </Crash>
  </StrictMode>,
);

registerServiceWorker();
keepVoiceOffline();

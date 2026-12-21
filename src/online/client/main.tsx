import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/cinzel/latin-400.css';
import '@fontsource/cinzel/latin-700.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '../../styles.css';
import './online.css';
import { OnlineApp } from './OnlineApp';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <OnlineApp />
  </StrictMode>,
);

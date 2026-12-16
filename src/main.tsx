import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/barlow-condensed/latin-600-italic.css';
import '@fontsource/barlow-condensed/latin-700-italic.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/jetbrains-mono/wght.css';
import './index.css';

import App from './App';
import { isEmbedded } from '@/lib/misc';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Fade out the inline boot screen once React has painted
requestAnimationFrame(() => {
  const boot = document.getElementById('boot');
  if (!boot) return;
  boot.style.transition = 'opacity .45s ease';
  boot.style.opacity = '0';
  window.setTimeout(() => boot.remove(), 500);
});

// Offline support (service workers are not available inside sandboxed preview frames)
if (import.meta.env.PROD && !isEmbedded && 'serviceWorker' in navigator) {
  import('virtual:pwa-register')
    .then(({ registerSW }) => registerSW({ immediate: true }))
    .catch(() => {
      /* offline mode unavailable – the app works without it */
    });
}

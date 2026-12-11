import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import './index.css';

// Installierte App wird oft nur aus dem Hintergrund geholt, ohne neu zu laden.
// Dann beim Zurückkehren nach Updates schauen – höchstens einmal pro Stunde, kein Polling.
let lastCheck = Date.now();
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine || Date.now() - lastCheck < 3_600_000) return;
      lastCheck = Date.now();
      reg.update().catch(() => undefined);
    });
  },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);

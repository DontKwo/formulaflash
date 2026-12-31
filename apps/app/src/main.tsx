import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import 'katex/dist/katex.min.css';
import './index.css';
import App from './App.tsx';

function registerOfflineServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (Capacitor.isNativePlatform()) return;
  const isWebOrigin =
    window.location.protocol === 'https:' || window.location.hostname === 'localhost';
  if (!isWebOrigin) return;

  window.addEventListener('load', (): void => {
    navigator.serviceWorker.register('./sw.js').catch((): void => {
      // Ignore registration failure in restricted webview contexts.
    });
  });
}

registerOfflineServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

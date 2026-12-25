import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/cairo/500.css';
import '@fontsource/cairo/700.css';
import '@fontsource/cairo/800.css';
import '@fontsource/cairo/900.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import '@fontsource/inter/900.css';
import './index.css';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import { offerWebPushIfNeeded } from './services/webPush';
import { initMotion } from './utils/motion';
import { installKeyboardSupport } from './utils/keyboard';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

initMotion();
installKeyboardSupport();

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);

// Installable web app: register the service worker (it only handles push, never caching)
// and, when the site is running from the home screen, offer to turn notifications on.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then(() => {
        setTimeout(() => {
          try {
            offerWebPushIfNeeded();
          } catch {
            /* ignore */
          }
        }, 1500);
      })
      .catch(() => {
        /* ignore */
      });
  });
}
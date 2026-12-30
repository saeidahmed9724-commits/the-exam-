import React, { Suspense, useEffect, useState } from 'react';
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

const MostMissedView = React.lazy(() => import('./components/MostMissedView'));
const RatingPrompt = React.lazy(() => import('./components/RatingPrompt'));

const readHashPath = (): string =>
  typeof window === 'undefined' ? '' : window.location.hash.replace(/^#/, '').split('?')[0];

/**
 * Public hash routes that live outside the exam flow. Everything else is the
 * normal app, so exam behaviour is untouched.
 */
const Root: React.FC = () => {
  const [hashPath, setHashPath] = useState<string>(() => readHashPath());

  useEffect(() => {
    const onHashChange = () => setHashPath(readHashPath());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  if (hashPath === 'most-missed') {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center text-sm font-black text-white">
            جاري التحميل...
          </div>
        }
      >
        <MostMissedView
          onExit={() => {
            if (typeof window !== 'undefined') {
              window.history.replaceState({}, '', window.location.pathname + window.location.search);
            }
            setHashPath('');
          }}
        />
      </Suspense>
    );
  }

  const adminEntry = typeof window !== 'undefined' && /[?&]admin=1/.test(window.location.search);

  return (
    <>
      <App />
      {!adminEntry && (
        <Suspense fallback={null}>
          <RatingPrompt />
        </Suspense>
      )}
    </>
  );
};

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
      <Root />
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

import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Automatically keep installed PWAs and browser sessions on the newest deployed version
// without asking users to uninstall, clear cache, or re-download the app.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let refreshing = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      const checkForUpdate = () => {
        if (!navigator.onLine) return;
        registration.update().catch(() => {
          // Ignore transient offline update check errors
        });
      };
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkForUpdate();
        }
      });
      window.addEventListener('online', checkForUpdate);
      window.setInterval(checkForUpdate, 5 * 60 * 1000);
    },
    onRegisterError() {
      // Non-fatal: app still works normally without SW in restricted iframes
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);

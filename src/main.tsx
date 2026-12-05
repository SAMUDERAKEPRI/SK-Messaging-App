import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (import.meta.env.DEV) {
    void navigator.serviceWorker.getRegistrations().then((registrations) => {
      for (const reg of registrations) {
        void reg.unregister();
      }
    });
  } else {
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        void updateSW(true);
      },
      onRegisteredSW(_swUrl, registration) {
        if (registration) {
          window.setInterval(() => {
            void registration.update();
          }, 5 * 60 * 1000);
        }
      },
    });
  }
}

if (typeof window !== 'undefined') {
  const host = window.location.hostname;
  const targetPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (host === 'smessaging-info.web.app' || host === 'smessaging-info.firebaseapp.com') {
    window.location.replace(`https://smessaging.web.id${targetPath}`);
  } else if (host === 'com-samuderakepri.web.app' || host === 'com-samuderakepri.firebaseapp.com') {
    window.location.replace(`https://app.smessaging.web.id${targetPath}`);
  }
}

createRoot(document.getElementById('root')!).render(<App />);

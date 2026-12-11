import { Capacitor } from '@capacitor/core';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { resolveCanonicalBrowserRedirectUrl } from './config/hostRouting.ts';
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
  const isNativeRuntime =
    Capacitor.isNativePlatform() ||
    typeof (window as Window & { SKAndroidAudio?: unknown }).SKAndroidAudio !== 'undefined';
  const redirectTarget = resolveCanonicalBrowserRedirectUrl({
    hostname: window.location.hostname,
    pathname: window.location.pathname,
    search: window.location.search,
    hash: window.location.hash,
    isNativePlatform: isNativeRuntime,
  });
  if (redirectTarget) {
    window.location.replace(redirectTarget);
  }
}

createRoot(document.getElementById('root')!).render(<App />);


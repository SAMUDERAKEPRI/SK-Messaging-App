import { Capacitor } from '@capacitor/core';
import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { resolveCanonicalBrowserRedirectUrl } from './config/hostRouting.ts';
import './index.css';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
}

class AppErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('SMessaging Uncaught Runtime Error:', error, errorInfo);
  }

  private handleClearCacheAndReload = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        for (const reg of registrations) {
          await reg.unregister();
        }
      }
      if (typeof caches !== 'undefined') {
        const cacheNames = await caches.keys();
        for (const name of cacheNames) {
          await caches.delete(name);
        }
      }
    } catch {
      // Ignore
    }
    window.location.href = '/';
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          background: '#F4FAFF',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          color: '#0A2540',
          textAlign: 'center'
        }}>
          <div style={{
            maxWidth: '480px',
            width: '100%',
            background: 'white',
            borderRadius: '24px',
            padding: '32px',
            boxShadow: '0 20px 50px -12px rgba(10,37,64,0.12)',
            border: '1px solid #BAE6FD'
          }}>
            <h2 style={{ fontSize: '20px', fontWeight: 'bold', marginBottom: '12px', color: '#0A2540' }}>
              SMessaging Memuat Ulang Sistem
            </h2>
            <p style={{ fontSize: '14px', color: '#52667A', lineHeight: '1.5', marginBottom: '24px' }}>
              Terjadi kendala saat memuat antarmuka atau cache aplikasi Anda. Klik tombol di bawah untuk membersihkan cache lama dan memuat ulang aplikasi dengan lancar.
            </p>
            <button
              onClick={() => void this.handleClearCacheAndReload()}
              style={{
                background: 'linear-gradient(135deg, #00B4F0, #0077B6)',
                color: 'white',
                border: 'none',
                borderRadius: '9999px',
                padding: '12px 28px',
                fontSize: '14px',
                fontWeight: '600',
                cursor: 'pointer',
                boxShadow: '0 10px 25px -5px rgba(0,180,240,0.4)',
                width: '100%'
              }}
            >
              Bersihkan Cache & Muat Ulang
            </button>
            {this.state.error && (
              <details style={{ marginTop: '20px', textAlign: 'left', fontSize: '11px', color: '#64748B' }}>
                <summary style={{ cursor: 'pointer', fontWeight: '600' }}>Detail Teknis</summary>
                <pre style={{ marginTop: '8px', padding: '8px', background: '#F8FAFC', borderRadius: '8px', overflowX: 'auto' }}>
                  {this.state.error.message}
                </pre>
              </details>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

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

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>
);

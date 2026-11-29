import { useEffect } from 'react';
import { AnimatedSplashLogo, BrandWordmark } from './BrandLogo';

interface SplashScreenProps {
  onComplete: () => void;
}

/**
 * Layar pembuka aplikasi SMessaging — Global Connection pada latar biru tua #071D36.
 */
export function SplashScreen({ onComplete }: SplashScreenProps) {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      onComplete();
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [onComplete]);

  return (
    <div
      role="status"
      aria-label="Memuat aplikasi SMessaging — Global Connection"
      className="flex min-h-[100dvh] w-full flex-col items-center justify-between overflow-x-hidden bg-[#071D36] px-6 py-10 text-white"
    >
      <div className="h-6" aria-hidden="true" />

      <div className="flex flex-col items-center text-center">
        <AnimatedSplashLogo />

        <div className="sk-splash-wordmark mt-6 flex flex-col items-center">
          <h1 className="leading-none">
            <BrandWordmark size="xl" inverted showTagline />
          </h1>
          <p className="mt-3 text-sm font-medium text-sky-200/85">
            Aplikasi komunikasi real-time
          </p>

          <button
            type="button"
            onClick={onComplete}
            className="mt-8 min-h-[42px] rounded-full border border-[#00D2FF]/40 bg-white/10 px-6 py-2 text-xs font-semibold text-white shadow-sm backdrop-blur-xs transition-colors hover:bg-white/20"
          >
            Lanjutkan
          </button>
        </div>
      </div>

      <footer className="sk-splash-wordmark text-center">
        <p className="text-xs font-semibold text-sky-100">SMessaging</p>
        <p className="mt-0.5 text-[11px] text-sky-300/80">Global Connection</p>
      </footer>
    </div>
  );
}

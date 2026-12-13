import { useEffect } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { AnimatedSplashLogo, BrandWordmark } from './BrandLogo';

interface SplashScreenProps {
  onComplete: () => void;
  durationMs?: number;
}

/**
 * Layar pembuka singkat SMessaging — Global Connection pada latar biru tua #071D36.
 * Otomatis berlanjut tanpa tombol sambutan setelah durasi singkat atau saat sesi siap.
 */
export function SplashScreen({ onComplete, durationMs = 750 }: SplashScreenProps) {
  const { t } = useLanguage();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onComplete();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [onComplete, durationMs]);

  return (
    <div
      role="status"
      aria-label={t.splash.ariaLabel}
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
            {t.splash.tagline}
          </p>

          <div
            aria-hidden="true"
            className="mt-7 flex items-center gap-1.5"
          >
            <span className="typing-dot h-2 w-2 rounded-full bg-[#00D2FF]" />
            <span className="typing-dot h-2 w-2 rounded-full bg-[#00D2FF]" />
            <span className="typing-dot h-2 w-2 rounded-full bg-[#00D2FF]" />
          </div>
        </div>
      </div>

      <footer className="sk-splash-wordmark text-center">
        <p className="text-xs font-semibold text-sky-100">SMessaging</p>
        <p className="mt-0.5 text-[11px] text-sky-300/80">Global Connection</p>
      </footer>
    </div>
  );
}

import { useEffect } from 'react';
import { AnimatedSplashLogo, BrandWordmark } from './BrandLogo';

interface SplashScreenProps {
  onComplete: () => void;
}

/**
 * Layar pembuka aplikasi samuderakepri dengan animasi logo huruf "S" maritim
 * saat aplikasi pertama kali dibuka, lalu masuk mulus ke halaman login atau obrolan.
 */
export function SplashScreen({ onComplete }: SplashScreenProps) {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      onComplete();
    }, 1700);
    return () => window.clearTimeout(timer);
  }, [onComplete]);

  return (
    <div
      role="status"
      aria-label="Memuat aplikasi samuderakepri oleh PT Media Samudera Kepri"
      className="flex min-h-[100dvh] w-full flex-col items-center justify-between overflow-x-hidden bg-gradient-to-b from-[#F4F8FC] via-white to-[#EAF2FA] px-6 py-10 text-slate-900"
    >
      <div className="h-6" aria-hidden="true" />

      <div className="flex flex-col items-center text-center">
        <AnimatedSplashLogo />

        <div className="sk-splash-wordmark mt-6 flex flex-col items-center">
          <h1 className="leading-none">
            <BrandWordmark size="xl" />
          </h1>
          <p className="mt-2 text-sm font-medium text-slate-500">
            Aplikasi komunikasi real-time
          </p>

          <button
            type="button"
            onClick={onComplete}
            className="mt-8 min-h-[40px] rounded-full border border-[#0B4F8A]/20 bg-white px-5 py-2 text-xs font-semibold text-[#0B4F8A] shadow-2xs transition-colors hover:bg-[#E0F2FE]/60"
          >
            Lanjutkan
          </button>
        </div>
      </div>

      <footer className="sk-splash-wordmark text-center">
        <p className="text-xs font-medium text-slate-500">
          Oleh PT Media Samudera Kepri
        </p>
        <p className="mt-0.5 text-[11px] text-slate-400">
          Aplikasi komunikasi real-time
        </p>
      </footer>
    </div>
  );
}

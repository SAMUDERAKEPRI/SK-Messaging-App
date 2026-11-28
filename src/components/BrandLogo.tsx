interface BrandWordmarkProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  inverted?: boolean;
}

const WORDMARK_CLASSES: Record<'sm' | 'md' | 'lg' | 'xl', string> = {
  sm: 'text-lg',
  md: 'text-xl',
  lg: 'text-2xl',
  xl: 'text-3xl sm:text-4xl',
};

/**
 * Identitas teks resmi samuderakepri tanpa kotak logo di header maupun halaman dalam.
 */
export function BrandWordmark({
  size = 'md',
  inverted = false,
}: BrandWordmarkProps) {
  return (
    <span
      className={`${WORDMARK_CLASSES[size]} inline-flex items-baseline font-extrabold tracking-tight whitespace-nowrap select-none`}
    >
      <span className={inverted ? 'text-white' : 'text-[#083B6B]'}>samudera</span>
      <span className={inverted ? 'text-[#7DD3FC]' : 'text-[#0B4F8A]'}>kepri</span>
    </span>
  );
}

/**
 * Logo animasi huruf "S" bernuansa gelombang samudera khusus untuk layar pembuka (Splash).
 */
export function AnimatedSplashLogo() {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-28 w-28 items-center justify-center"
    >
      <span className="sk-splash-ripple absolute inset-2 rounded-full border-2 border-[#0D9488]/30" />
      <span className="sk-splash-ripple-delay absolute inset-0 rounded-full border border-[#0B4F8A]/25" />

      <div className="sk-splash-emblem relative flex h-22 w-22 items-center justify-center rounded-3xl bg-gradient-to-br from-[#0D9488] via-[#0B4F8A] to-[#083B6B] shadow-xl shadow-[#083B6B]/25 ring-1 ring-inset ring-white/25">
        <svg
          viewBox="0 0 80 80"
          className="h-14 w-14"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M54 22C54 15.8 47.6 12 39.5 12C31.2 12 25 16.4 25 23.2C25 30.8 32.8 34.4 41.2 37.2C50.4 40.3 56 44.1 56 52.2C56 60.4 48.8 66 39.2 66C30.4 66 24 61.5 23.2 54.5"
            stroke="#FFFFFF"
            strokeWidth="8.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="sk-splash-s-path"
          />
        </svg>
      </div>
    </div>
  );
}

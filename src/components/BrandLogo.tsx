interface BrandMarkProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  alt?: string;
}

const MARK_SIZES: Record<'xs' | 'sm' | 'md' | 'lg' | 'xl', string> = {
  xs: 'h-7 w-7 rounded-lg',
  sm: 'h-9 w-9 rounded-xl',
  md: 'h-10 w-10 rounded-xl',
  lg: 'h-12 w-12 rounded-2xl',
  xl: 'h-20 w-20 rounded-3xl',
};

/**
 * Ikon maskot resmi SMessaging (berkas aset resmi di public/icon-192.png).
 */
export function BrandMark({ size = 'md', className = '', alt = '' }: BrandMarkProps) {
  return (
    <span
      className={`${MARK_SIZES[size]} inline-flex shrink-0 items-center justify-center overflow-hidden bg-[#F4FAFF] shadow-xs ring-1 ring-sky-200/70 ${className}`}
    >
      <img
        src="/icon-192.png"
        alt={alt}
        loading="eager"
        decoding="async"
        onError={(e) => {
          const img = e.currentTarget;
          if (img.dataset.fallbackApplied === '1') return;
          img.dataset.fallbackApplied = '1';
          img.src = '/icon-512.png';
        }}
        className="h-full w-full scale-[1.46] object-cover"
      />
    </span>
  );
}

interface BrandWordmarkProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  inverted?: boolean;
  showTagline?: boolean;
  showMark?: boolean;
}

const WORDMARK_CLASSES: Record<'sm' | 'md' | 'lg' | 'xl', string> = {
  sm: 'text-base sm:text-lg',
  md: 'text-lg sm:text-xl',
  lg: 'text-xl sm:text-2xl',
  xl: 'text-3xl sm:text-4xl',
};

/**
 * Identitas resmi SMessaging — Global Connection.
 */
export function BrandWordmark({
  size = 'md',
  inverted = false,
  showTagline = false,
  showMark = false,
}: BrandWordmarkProps) {
  const taglineClass =
    size === 'xl'
      ? 'text-xs sm:text-sm'
      : size === 'lg'
        ? 'text-[11px] sm:text-xs'
        : 'text-[10px] sm:text-[11px]';

  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-2 select-none overflow-visible sm:gap-2.5">
      {showMark && (
        <BrandMark
          size={size === 'xl' ? 'lg' : size === 'lg' ? 'md' : 'sm'}
          className={inverted ? 'ring-white/25' : ''}
        />
      )}
      <span className="inline-flex min-w-0 flex-col leading-none overflow-visible">
        <span className="inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap overflow-visible">
          <span
            className={`${WORDMARK_CLASSES[size]} font-display inline-flex items-baseline font-extrabold tracking-tight whitespace-nowrap overflow-visible pr-1 sm:pr-1.5`}
          >
            <span className={inverted ? 'text-[#00D2FF]' : 'text-[#006B9E]'}>S</span>
            <span className={inverted ? 'text-white' : 'text-[#0A2540]'}>Messaging</span>
          </span>
        </span>
        {showTagline && (
          <span
            className={`${taglineClass} mt-1 truncate font-medium tracking-wide ${
              inverted ? 'text-sky-300' : 'text-[#52667A]'
            }`}
          >
            Global Connection
          </span>
        )}
      </span>
    </span>
  );
}

/**
 * Logo animasi layar pembuka SMessaging pada latar biru tua (#071D36).
 */
export function AnimatedSplashLogo() {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-28 w-28 items-center justify-center"
    >
      <span className="sk-splash-ripple absolute inset-2 rounded-full border-2 border-[#00D2FF]/35" />
      <span className="sk-splash-ripple-delay absolute inset-0 rounded-full border border-[#00BFFF]/25" />

      <div className="sk-splash-emblem relative flex h-22 w-22 items-center justify-center overflow-hidden rounded-3xl bg-[#F4FAFF] shadow-2xl shadow-[#00BFFF]/35 ring-2 ring-[#00D2FF]/50">
        <img
          src="/icon-192.png"
          alt=""
          className="h-full w-full scale-[1.46] object-cover"
        />
      </div>
    </div>
  );
}

import { ExternalLink, Newspaper, Tv, X } from 'lucide-react';
import { useEffect } from 'react';
import {
  SAMUDERA_KEPRI_NEWS_URL,
  SAMUDERA_KEPRI_TV_URL,
} from '../config/appLinks';
import { useLanguage } from '../i18n/LanguageContext';

interface SamuderaMediaModalProps {
  open: boolean;
  onClose: () => void;
}

export function SamuderaMediaModal({ open, onClose }: SamuderaMediaModalProps) {
  const { t } = useLanguage();

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="samudera-media-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#071D36]/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl"
      >
        <header className="flex items-center justify-between bg-[#0A2540] px-4 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Tv
              className="h-4.5 w-4.5 text-[#00D2FF]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <h3
              id="samudera-media-modal-title"
              className="font-display text-base font-bold text-white"
            >
              {t.features.mediaModal.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.features.mediaModal.closeAria}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-sky-200 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </header>

        <div className="p-4">
          <p className="mb-3 text-xs leading-relaxed text-[#52667A]">
            {t.features.mediaModal.subtitle}
          </p>

          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/90 bg-white">
            <a
              href={SAMUDERA_KEPRI_NEWS_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="flex min-h-[64px] items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[#0A2540]">
                  <Newspaper className="h-4.5 w-4.5" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold text-[#0A2540]">
                    {t.features.mediaModal.portalTitle}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[#52667A]">
                    {t.features.mediaModal.portalDesc}
                  </p>
                </div>
              </div>
              <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </a>

            <a
              href={SAMUDERA_KEPRI_TV_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="flex min-h-[64px] items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[#0A2540]">
                  <Tv className="h-4.5 w-4.5" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold text-[#0A2540]">
                    {t.features.mediaModal.tvTitle}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[#52667A]">
                    {t.features.mediaModal.tvDesc}
                  </p>
                </div>
              </div>
              <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

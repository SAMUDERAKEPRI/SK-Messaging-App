import { ExternalLink, Lock, ShieldCheck, Sparkles, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import type { SponsorConfig } from '../types/messaging';
import { useRegisterBackOverlay } from '../utils/androidBackHandler';
import { resolveSponsorDisplay } from '../utils/sponsorConfig';

interface SponsorInfoModalProps {
  open: boolean;
  sponsorConfig?: SponsorConfig;
  onOpenPolicy?: () => void;
  onClose: () => void;
}

export function SponsorInfoModal({
  open,
  sponsorConfig,
  onOpenPolicy,
  onClose,
}: SponsorInfoModalProps) {
  const { t } = useLanguage();
  useRegisterBackOverlay(open, onClose);

  if (!open) return null;

  const resolved = resolveSponsorDisplay(sponsorConfig, t);
  const hasCustomTitle = Boolean(sponsorConfig?.title?.trim());
  const hasCustomDesc = Boolean(sponsorConfig?.description?.trim());

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sponsor-info-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0A2540]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-sky-100 bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-3 border-b border-sky-100 px-5 pt-4 pb-3.5">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-[#0077B6] uppercase">
              <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{t.sponsor.modalBadge}</span>
            </div>
            <h2
              id="sponsor-info-modal-title"
              className="font-display mt-1.5 text-base font-bold text-[#0A2540]"
            >
              {t.sponsor.modalTitle}
            </h2>
            <p className="text-xs text-[#52667A]">{t.sponsor.modalSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-sky-50 hover:text-[#0A2540]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="rounded-2xl border border-[#0096C7]/20 bg-[#F4FAFF] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold tracking-wide text-[#0077B6] uppercase">
                {t.sponsor.adBadge}
              </span>
              <span className="text-[10px] font-semibold text-[#52667A]">
                {t.sponsor.verifiedPartner}
              </span>
            </div>
            <h3 className="mt-1.5 text-sm font-bold text-[#0A2540]">
              {hasCustomTitle ? resolved.title : t.sponsor.modalHeadline}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#52667A]">
              {hasCustomDesc ? resolved.description : t.sponsor.modalBody1}
            </p>
            <p className="mt-2 text-[11px] font-medium text-[#0A2540]">
              {t.sponsor.modalPublisherLabel}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0A2540]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#0099E5]" aria-hidden="true" />
              <span>{t.sponsor.modalTransparencyTitle}</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#52667A]">
              {t.sponsor.modalTransparencyBody}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#52667A]">
              {t.sponsor.modalBody2}
            </p>
          </div>
        </div>

        <footer className="flex flex-col gap-2 border-t border-sky-100 bg-[#F4FAFF]/60 px-5 py-3.5">
          {resolved.ctaUrl && (
            <a
              href={resolved.ctaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-sk-primary inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white"
            >
              <span>{resolved.ctaLabel}</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </a>
          )}

          {onOpenPolicy && (
            <button
              type="button"
              onClick={onOpenPolicy}
              className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full border border-sky-200 bg-white px-4 py-2 text-xs font-semibold text-[#0A2540] transition-colors hover:bg-sky-50"
            >
              <Lock className="h-3.5 w-3.5 shrink-0 text-[#0099E5]" aria-hidden="true" />
              <span>{t.sponsor.modalOpenPolicy}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[38px] w-full items-center justify-center rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#52667A] transition-colors hover:bg-slate-50"
          >
            {t.common.close}
          </button>
        </footer>
      </div>
    </div>
  );
}

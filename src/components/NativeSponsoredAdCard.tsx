import { ExternalLink, Megaphone, Sparkles } from 'lucide-react';
import {
  ADMOB_NATIVE_UNIT_ID,
  ADMOB_NATIVE_UNIT_NAME,
} from '../config/admobConfig';
import { useLanguage } from '../i18n/LanguageContext';
import type { SponsorConfig } from '../types/messaging';

interface NativeSponsoredAdCardProps {
  sponsorConfig?: SponsorConfig;
  onOpenAboutSponsor?: () => void;
}

export function NativeSponsoredAdCard({
  sponsorConfig,
  onOpenAboutSponsor,
}: NativeSponsoredAdCardProps) {
  const { t } = useLanguage();

  if (sponsorConfig && sponsorConfig.enabled === false) {
    return null;
  }

  const resolvedTitle = sponsorConfig?.title?.trim() || t.sponsor.title;
  const resolvedDescription =
    sponsorConfig?.description?.trim() || t.sponsor.description;
  const resolvedCtaLabel =
    sponsorConfig?.ctaLabel?.trim() || t.sponsor.infoButton;
  const rawCtaUrl = sponsorConfig?.ctaUrl?.trim() || '';
  const safeCtaUrl = /^https?:\/\//i.test(rawCtaUrl) ? rawCtaUrl : '';

  return (
    <aside
      data-admob-unit-id={ADMOB_NATIVE_UNIT_ID}
      data-admob-unit-name={ADMOB_NATIVE_UNIT_NAME}
      aria-label={t.sponsor.infoButtonAria}
      className="mx-3 my-2.5 overflow-hidden rounded-2xl border border-sky-200/80 bg-gradient-to-br from-[#F4FAFF] via-white to-[#ECFEFF]/70 p-3.5 shadow-2xs transition-colors hover:border-sky-300"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0077B6] to-[#005F99] text-white shadow-xs">
          <Megaphone className="h-5 w-5" aria-hidden="true" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-white px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#0369A1]">
              <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
              <span>{t.sponsor.adBadge}</span>
            </span>
            <span className="text-[10px] font-semibold text-slate-600">
              {t.sponsor.partnerPromotion}
            </span>
          </div>

          <p className="mt-1.5 truncate text-xs font-bold text-[#0A2540]">
            {resolvedTitle}
          </p>
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#475569]">
            {resolvedDescription}
          </p>

          {(onOpenAboutSponsor || safeCtaUrl) && (
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="truncate text-[10px] font-medium text-slate-600">
                {t.sponsor.verifiedPartner}
              </span>
              <div className="flex shrink-0 items-center gap-1.5">
                {safeCtaUrl ? (
                  <>
                    <a
                      href={safeCtaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0369A1] transition-colors hover:bg-sky-50"
                    >
                      <span>{resolvedCtaLabel}</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                    {onOpenAboutSponsor && (
                      <button
                        type="button"
                        onClick={onOpenAboutSponsor}
                        aria-label={t.sponsor.infoButtonAria}
                        className="rounded-full border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-600 transition-colors hover:bg-slate-50"
                      >
                        Info
                      </button>
                    )}
                  </>
                ) : (
                  onOpenAboutSponsor && (
                    <button
                      type="button"
                      onClick={onOpenAboutSponsor}
                      aria-label={t.sponsor.infoButtonAria}
                      className="shrink-0 rounded-full border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0369A1] transition-colors hover:bg-sky-50"
                    >
                      {resolvedCtaLabel}
                    </button>
                  )
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

import type { AppTranslations } from '../i18n/translations';
import type { SponsorConfig } from '../types/messaging';

export interface ResolvedSponsorDisplay {
  enabled: boolean;
  pillLabel: string;
  title: string;
  description: string;
  ctaLabel: string;
  ctaUrl: string;
}

export function sanitizeSponsorUrl(rawUrl?: string): string {
  const trimmed = (rawUrl ?? '').trim().slice(0, 500);
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : '';
}

export function resolveSponsorDisplay(
  sponsorConfig: SponsorConfig | undefined,
  t: Pick<AppTranslations, 'chats' | 'sponsor'>
): ResolvedSponsorDisplay {
  const enabled = sponsorConfig ? sponsorConfig.enabled !== false : true;
  const pillLabel = sponsorConfig?.pillLabel?.trim() || t.chats.sponsorPillLabel;
  const title = sponsorConfig?.title?.trim() || t.sponsor.title;
  const description = sponsorConfig?.description?.trim() || t.sponsor.description;
  const ctaLabel = sponsorConfig?.ctaLabel?.trim() || t.sponsor.infoButton;
  const ctaUrl = sanitizeSponsorUrl(sponsorConfig?.ctaUrl);

  return {
    enabled,
    pillLabel,
    title,
    description,
    ctaLabel,
    ctaUrl,
  };
}

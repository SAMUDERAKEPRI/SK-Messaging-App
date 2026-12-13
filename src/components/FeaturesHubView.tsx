import {
  Check,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Share2,
  Smartphone,
  UserPlus,
} from 'lucide-react';
import { useState } from 'react';
import {
  SMESSAGING_ANDROID_APK_FILENAME,
  SMESSAGING_ANDROID_APK_URL,
} from '../config/appLinks';
import { useLanguage } from '../i18n/LanguageContext';
import type { UserProfile } from '../types/messaging';
import { AdMobSlot } from './AdMobSlot';
import { Avatar } from './Avatar';

interface FeaturesHubViewProps {
  profile: UserProfile;
  apkVersionLabel?: string;
  apkDownloadUrl?: string;
  adEligible?: boolean;
  onOpenNewChat: () => void;
  onOpenSettings: () => void;
}

async function copyTextSafe(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback ke execCommand.
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function FeaturesHubView({
  profile,
  apkVersionLabel,
  apkDownloadUrl,
  adEligible = false,
  onOpenNewChat,
  onOpenSettings,
}: FeaturesHubViewProps) {
  const { isEnglish, t } = useLanguage();
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const trimmedApkUrl = apkDownloadUrl?.trim() || '';
  const resolvedApkUrl = /^https:\/\//i.test(trimmedApkUrl)
    ? trimmedApkUrl
    : SMESSAGING_ANDROID_APK_URL;
  const resolvedVersionLabel = apkVersionLabel?.trim() || '';
  const apkDisplayTitle =
    resolvedVersionLabel &&
    resolvedVersionLabel !== 'v1.0.0 (Build 1)' &&
    resolvedVersionLabel !== 'v1.1 (Build 2)'
      ? isEnglish
        ? `Download Android APK (${resolvedVersionLabel})`
        : `Unduh APK Android (${resolvedVersionLabel})`
      : t.features.downloadApkTitle;
  const apkDisplayFilename =
    resolvedApkUrl === SMESSAGING_ANDROID_APK_URL
      ? SMESSAGING_ANDROID_APK_FILENAME
      : resolvedApkUrl.split('/').pop()?.split('?')[0] ||
        SMESSAGING_ANDROID_APK_FILENAME;
  const isDirectApkFile = /\.apk($|\?)/i.test(resolvedApkUrl);

  const handleCopyOfficialUrl = async (url: string) => {
    const ok = await copyTextSafe(url);
    if (ok) {
      setCopiedUrl(url);
      window.setTimeout(() => {
        setCopiedUrl((prev) => (prev === url ? null : prev));
      }, 2000);
    }
  };

  const handleShareSMessaging = async () => {
    const shareText = `${t.features.shareInviteText}\n${t.features.officialPortalTitle}: https://smessaging.web.id\n${t.features.webAppTitle}: https://app.smessaging.web.id`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: t.features.shareInviteTitle,
          text: shareText,
          url: 'https://smessaging.web.id',
        });
        setShareFeedback(t.features.shareCopiedToast);
        window.setTimeout(() => setShareFeedback(null), 2200);
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    const copied = await copyTextSafe(shareText);
    setShareFeedback(copied ? t.features.shareCopiedToast : t.common.noResults);
    window.setTimeout(() => setShareFeedback(null), 2400);
  };

  const accountSubtitle =
    profile.email ||
    profile.phoneNormalized ||
    profile.phoneNumber ||
    profile.bio ||
    t.features.profileFallbackBio;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-white">
      {/* Header Fitur */}
      <header className="shrink-0 border-b border-sky-100 bg-white px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <h1 className="font-display text-lg font-extrabold text-[#0A2540]">
          {t.features.title}
        </h1>
        <p className="text-[11px] text-[#52667A]">
          {t.features.subtitle}
        </p>
      </header>

      <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-4 pb-8">
        {/* Kartu Tunggal Profil & Pengaturan */}
        <div className="flex flex-col gap-3 rounded-2xl border border-sky-100 bg-[#F4FAFF]/85 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar
              name={profile.displayName}
              colorClass={profile.avatarColor}
              photoUrl={profile.photoURL}
              size="md"
              isOnline={profile.isOnline}
              showPresence
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[#0A2540]">
                {profile.displayName}
              </p>
              <p className="truncate text-xs text-[#52667A]">
                {accountSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex min-h-[36px] shrink-0 items-center justify-center rounded-full border border-sky-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0099E5] shadow-2xs transition-colors hover:bg-sky-50"
          >
            {t.settings.headerTitle}
          </button>
        </div>

        {/* Bagian 1: Komunikasi */}
        <section aria-label={t.features.sectionCommunication}>
          <h2 className="mb-2 text-[11px] font-bold tracking-wider text-[#52667A] uppercase">
            {t.features.sectionCommunication}
          </h2>
          <div className="overflow-hidden rounded-2xl border border-sky-100 bg-white">
            <button
              type="button"
              onClick={onOpenNewChat}
              className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-sky-50/50"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0099E5]">
                  <UserPlus className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0A2540]">
                    {t.features.newChatTitle}
                  </p>
                  <p className="text-xs text-[#52667A]">
                    {t.features.newChatSubtitle}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* Bagian 2: Tautan Resmi & Bagikan */}
        <section aria-label={t.features.sectionOfficialLinks}>
          <h2 className="mb-2 text-[11px] font-bold tracking-wider text-[#52667A] uppercase">
            {t.features.sectionOfficialLinks}
          </h2>
          <div className="space-y-2 rounded-2xl border border-sky-100 bg-[#F4FAFF]/60 p-3">
            {[
              {
                label: t.features.officialPortalTitle,
                displayHost: 'smessaging.web.id',
                url: 'https://smessaging.web.id',
              },
              {
                label: t.features.webAppTitle,
                displayHost: 'app.smessaging.web.id',
                url: 'https://app.smessaging.web.id',
              },
            ].map((item) => (
              <div
                key={item.url}
                className="flex items-center justify-between gap-2 rounded-xl border border-sky-100 bg-white px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Globe className="h-4 w-4 shrink-0 text-[#0099E5]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-[#52667A]">
                      {item.label}
                    </p>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block font-mono text-xs font-bold break-all text-[#0A2540] hover:text-[#0099E5] hover:underline"
                    >
                      {item.displayHost}
                    </a>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleCopyOfficialUrl(item.url)}
                    aria-label={t.features.copyLinkAria(item.displayHost)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-100 text-[#52667A] hover:bg-sky-50 hover:text-[#0099E5]"
                  >
                    {copiedUrl === item.url ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t.features.openLinkAria(item.displayHost)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-100 text-[#0099E5] hover:bg-sky-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            ))}

            <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-100 bg-white px-3 py-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <Smartphone className="h-4 w-4 shrink-0 text-[#0099E5]" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[#52667A]">
                    {apkDisplayTitle}
                  </p>
                  <a
                    href={resolvedApkUrl}
                    download={isDirectApkFile ? apkDisplayFilename : undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block font-mono text-[11.5px] font-bold break-all text-[#0A2540] hover:text-[#0099E5] hover:underline"
                  >
                    {apkDisplayFilename}
                  </a>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleCopyOfficialUrl(resolvedApkUrl)}
                  aria-label={t.features.copyLinkAria(apkDisplayTitle)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-100 text-[#52667A] hover:bg-sky-50 hover:text-[#0099E5]"
                >
                  {copiedUrl === resolvedApkUrl ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
                <a
                  href={resolvedApkUrl}
                  download={isDirectApkFile ? apkDisplayFilename : undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t.features.openLinkAria(apkDisplayTitle)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-100 text-[#0099E5] hover:bg-sky-50"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleShareSMessaging()}
              className="btn-sk-primary flex min-h-[40px] w-full items-center justify-center gap-2 rounded-full px-4 text-xs font-semibold text-white"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.features.shareTitle}</span>
            </button>

            {shareFeedback && (
              <p className="text-center text-[11px] font-medium text-emerald-700">
                {shareFeedback}
              </p>
            )}
          </div>
        </section>

        <AdMobSlot
          slotKey="global_banner"
          page="features"
          eligible={adEligible}
        />
      </div>
    </div>
  );
}

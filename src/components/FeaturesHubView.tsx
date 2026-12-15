import {
  ChevronRight,
  Globe,
  Settings,
  Share2,
} from 'lucide-react';
import { SMESSAGING_WEB_APP_URL } from '../config/appLinks';
import { useLanguage } from '../i18n/LanguageContext';
import type { UserAppPreferences, UserProfile } from '../types/messaging';
import { Avatar } from './Avatar';
import { CompactBrandFooter } from './SiteFooter';

interface FeaturesHubViewProps {
  profile: UserProfile;
  preferences?: UserAppPreferences;
  onOpenProfile?: () => void;
  onOpenSettings: () => void;
  onShareApp?: () => void;
}

export function FeaturesHubView({
  profile,
  preferences,
  onOpenProfile,
  onOpenSettings,
  onShareApp,
}: FeaturesHubViewProps) {
  const { isEnglish, t } = useLanguage();

  const showOnlineStatus = preferences?.showOnlineStatus ?? true;

  const accountSubtitle =
    profile.email ||
    profile.phoneNormalized ||
    profile.phoneNumber ||
    profile.bio ||
    t.features.profileFallbackBio;

  const handleShare = () => {
    if (onShareApp) {
      onShareApp();
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.share) {
      void navigator.share({
        title: 'SMessaging — Global Connection',
        text: isEnglish
          ? 'Join us on SMessaging, the official real-time messaging app by PT Media Samudera Kepri.'
          : 'Gabung bersama kami di SMessaging, aplikasi percakapan real-time resmi PT Media Samudera Kepri.',
        url: SMESSAGING_WEB_APP_URL,
      }).catch(() => {
        // Abaikan pembatalan share
      });
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(SMESSAGING_WEB_APP_URL).catch(() => {});
    }
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-[#F6FAFE]">
      {/* Header Fitur */}
      <header className="shrink-0 border-b border-sky-100 bg-white px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <h1 className="font-display text-lg font-extrabold text-[#0A2540]">
          {t.features.title}
        </h1>
        <p className="text-[11px] text-[#52667A]">
          {t.features.subtitle}
        </p>
      </header>

      <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-3.5 pb-8 sm:p-4">
        {/* 1. Kartu Profil */}
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-sky-100/90 bg-white p-3.5 shadow-2xs">
          <button
            type="button"
            onClick={() => (onOpenProfile ? onOpenProfile() : onOpenSettings())}
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
          >
            <Avatar
              name={profile.displayName}
              colorClass={profile.avatarColor}
              photoUrl={profile.photoURL}
              size="md"
              isOnline={showOnlineStatus}
              showPresence={showOnlineStatus}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[#0A2540]">
                {profile.displayName}
              </p>
              <p className="truncate text-xs text-[#52667A]">
                {accountSubtitle}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => (onOpenProfile ? onOpenProfile() : onOpenSettings())}
            className="inline-flex min-h-[34px] shrink-0 items-center justify-center rounded-full border border-sky-200 bg-[#F4FAFF] px-3.5 py-1 text-[11.5px] font-semibold text-[#0088CC] transition-colors hover:bg-sky-100/70"
          >
            {isEnglish ? 'Profile' : 'Profil'}
          </button>
        </div>

        {/* 2. Kartu Pengaturan Aplikasi */}
        <div className="overflow-hidden rounded-2xl border border-sky-100/90 bg-white shadow-2xs">
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex min-h-[58px] w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-sky-50/50"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0088CC]">
                <Settings className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13.5px] font-bold text-[#0A2540]">
                  {isEnglish ? 'App Settings' : 'Pengaturan Aplikasi'}
                </p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-[#52667A]">
                  {isEnglish
                    ? 'Notifications, privacy, language, Google Drive backup, help & account'
                    : 'Notifikasi, privasi, bahasa, cadangan Google Drive, bantuan & akun'}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4.5 w-4.5 shrink-0 text-slate-400" aria-hidden="true" />
          </button>
        </div>

        {/* 3. Bagian: Tautan Resmi & Bagikan */}
        <section aria-label={isEnglish ? 'Official Links & Share' : 'Tautan Resmi & Bagikan'}>
          <h2 className="mb-2 px-1 text-[11px] font-bold tracking-wider text-[#52667A] uppercase">
            {isEnglish ? 'Official Portal & Share' : 'Tautan Resmi & Bagikan'}
          </h2>
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-sky-100/90 bg-white shadow-2xs">
            <a
              href={SMESSAGING_WEB_APP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[52px] w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-sky-50/50"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0088CC]">
                  <Globe className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#0A2540]">
                    {isEnglish ? 'Official Web App Portal' : 'Portal Aplikasi Web Resmi'}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#52667A]">
                    {SMESSAGING_WEB_APP_URL}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </a>

            <button
              type="button"
              onClick={handleShare}
              className="flex min-h-[52px] w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-sky-50/50"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl bg-sky-100/80 text-[#0088CC]">
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#0A2540]">
                    {isEnglish ? 'Share SMessaging' : 'Bagikan Aplikasi SMessaging'}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#52667A]">
                    {isEnglish
                      ? 'Invite friends and team members to SMessaging'
                      : 'Ajak teman & kolega bergabung di SMessaging'}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* Footer resmi dengan logo */}
        <CompactBrandFooter />
      </div>
    </div>
  );
}

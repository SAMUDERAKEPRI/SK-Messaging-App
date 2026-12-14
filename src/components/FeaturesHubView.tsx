import { ChevronRight, UserPlus } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import type { NotificationPermissionState } from '../services/notificationService';
import type { UserAppPreferences, UserProfile } from '../types/messaging';
import { Avatar } from './Avatar';
import type { HelpAboutModalTopic } from './HelpAndAboutModals';
import { SettingsGroupedSections } from './SettingsGroupedSections';

interface FeaturesHubViewProps {
  profile: UserProfile;
  preferences?: UserAppPreferences;
  onUpdatePreferences?: (next: UserAppPreferences) => void;
  onNotificationPermissionSynced?: (state: NotificationPermissionState) => void;
  onOpenHelpTopic?: (topic: Exclude<HelpAboutModalTopic, null>) => void;
  onRequestResetData?: () => void;
  onRequestLogout?: () => void;
  onOpenNewChat: () => void;
  onOpenSettings: () => void;
}

export function FeaturesHubView({
  profile,
  preferences,
  onUpdatePreferences,
  onNotificationPermissionSynced,
  onOpenHelpTopic,
  onRequestResetData,
  onRequestLogout,
  onOpenNewChat,
  onOpenSettings,
}: FeaturesHubViewProps) {
  const { language, isEnglish, t } = useLanguage();

  const resolvedPreferences: UserAppPreferences = preferences ?? {
    notificationsAndSound: true,
    showOnlineStatus: true,
    dataSaverMode: false,
    language,
  };

  const accountSubtitle =
    profile.email ||
    profile.phoneNormalized ||
    profile.phoneNumber ||
    profile.bio ||
    t.features.profileFallbackBio;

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
        {/* Kartu Profil di Bagian Atas */}
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-sky-100/90 bg-white p-3.5 shadow-2xs">
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
          >
            <Avatar
              name={profile.displayName}
              colorClass={profile.avatarColor}
              photoUrl={profile.photoURL}
              size="md"
              isOnline={resolvedPreferences.showOnlineStatus}
              showPresence={resolvedPreferences.showOnlineStatus}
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
            onClick={onOpenSettings}
            className="inline-flex min-h-[34px] shrink-0 items-center justify-center rounded-full border border-sky-200 bg-[#F4FAFF] px-3 py-1 text-[11.5px] font-semibold text-[#0088CC] transition-colors hover:bg-sky-100/70"
          >
            {isEnglish ? 'Edit Profile' : 'Ubah Profil'}
          </button>
        </div>

        {/* Bagian: Komunikasi */}
        <section aria-label={t.features.sectionCommunication}>
          <h2 className="mb-2 px-1 text-[11px] font-bold tracking-wider text-[#52667A] uppercase">
            {t.features.sectionCommunication}
          </h2>
          <div className="overflow-hidden rounded-2xl border border-sky-100/90 bg-white shadow-2xs">
            <button
              type="button"
              onClick={onOpenNewChat}
              className="flex min-h-[54px] w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-sky-50/50"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0088CC]">
                  <UserPlus className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold text-[#0A2540]">
                    {t.features.newChatTitle}
                  </p>
                  <p className="mt-0.5 text-[11.5px] leading-snug text-[#52667A]">
                    {t.features.newChatSubtitle}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* Kelompok Pengaturan Modern */}
        <SettingsGroupedSections
          preferences={resolvedPreferences}
          isEnglish={isEnglish}
          onUpdatePreferences={(next) => onUpdatePreferences?.(next)}
          onNotificationPermissionSynced={onNotificationPermissionSynced}
          onOpenTopic={(topic) => {
            if (onOpenHelpTopic) {
              onOpenHelpTopic(topic);
            } else {
              onOpenSettings();
            }
          }}
          onRequestResetData={() => onRequestResetData?.()}
          onRequestLogout={() => onRequestLogout?.()}
        />
      </div>
    </div>
  );
}

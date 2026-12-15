import { ArrowLeft, Check, Save, User, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { NotificationPermissionState } from '../services/notificationService';
import type {
  ChatMessage,
  ChatThread,
  ConnectionMode,
  UserAppPreferences,
  UserProfile,
} from '../types/messaging';
import { admobService } from '../services/admobService';
import { useRegisterBackOverlay } from '../utils/androidBackHandler';
import { AdMobSlot } from './AdMobSlot';
import { Avatar } from './Avatar';
import { BrandMark } from './BrandLogo';
import { HelpAndAboutModals, type HelpAboutModalTopic } from './HelpAndAboutModals';
import { SettingsGroupedSections } from './SettingsGroupedSections';

export type DrawerMode = 'profile' | 'settings';

interface ProfileSettingsDrawerProps {
  open: boolean;
  mode?: DrawerMode;
  profile: UserProfile;
  connectionMode?: ConnectionMode;
  preferences: UserAppPreferences;
  userEmail?: string | null;
  threads?: ChatThread[];
  messages?: ChatMessage[];
  onClose: () => void;
  onUpdateProfile: (displayName: string, bio: string) => void;
  onUpdatePreferences: (next: UserAppPreferences) => void;
  onRequestResetData: () => void;
  onRequestLogout: () => void;
  onNotificationPermissionSynced?: (state: NotificationPermissionState) => void;
  adEligible?: boolean;
}

export function ProfileSettingsDrawer({
  open,
  mode = 'settings',
  profile,
  connectionMode = 'simulasi_lokal',
  preferences,
  userEmail,
  threads = [],
  messages = [],
  onClose,
  onUpdateProfile,
  onUpdatePreferences,
  onRequestResetData,
  onRequestLogout,
  onNotificationPermissionSynced,
  adEligible = false,
}: ProfileSettingsDrawerProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [profileSaved, setProfileSaved] = useState(false);
  const [modalTopic, setModalTopic] = useState<HelpAboutModalTopic>(null);

  const profileTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setDisplayName(profile.displayName);
    setBio(profile.bio);
    setProfileSaved(false);
    setModalTopic(null);
  }, [open, profile]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (modalTopic) {
          setModalTopic(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      if (profileTimerRef.current !== null) {
        window.clearTimeout(profileTimerRef.current);
        profileTimerRef.current = null;
      }
    };
  }, [open, modalTopic, onClose]);

  useRegisterBackOverlay(open && modalTopic !== null, () => setModalTopic(null));

  useEffect(() => {
    admobService.setOverlaySuppression(
      'settings_modal',
      Boolean(open && modalTopic !== null)
    );
    return () => {
      admobService.setOverlaySuppression('settings_modal', false);
    };
  }, [open, modalTopic]);

  if (!open) return null;

  const currentLanguage = preferences.language ?? 'id';
  const isEnglish = currentLanguage === 'en';
  const isProfileMode = mode === 'profile';

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = displayName.trim();
    if (!cleanedName) return;
    onUpdateProfile(cleanedName.slice(0, 60), bio.trim().slice(0, 160));
    setProfileSaved(true);
    if (profileTimerRef.current !== null) {
      window.clearTimeout(profileTimerRef.current);
    }
    profileTimerRef.current = window.setTimeout(() => {
      setProfileSaved(false);
      profileTimerRef.current = null;
    }, 2500);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-drawer-title"
      className="fixed inset-0 z-40 flex justify-end bg-[#071D36]/55 backdrop-blur-[1px]"
    >
      <div className="sk-screen-enter relative flex h-full w-full flex-col overflow-x-hidden bg-[#F6FAFE] shadow-2xl md:max-w-md md:border-l md:border-sky-200/80">
        <header className="flex shrink-0 items-center justify-between bg-[#0A2540] px-4 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3.5 text-white sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              aria-label={isEnglish ? 'Back' : 'Kembali'}
              className="flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/10"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <h2
              id="settings-drawer-title"
              className="font-display text-base font-bold text-white"
            >
              {isProfileMode
                ? isEnglish
                  ? 'Profile'
                  : 'Profil'
                : isEnglish
                  ? 'Settings'
                  : 'Pengaturan'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isEnglish ? 'Close' : 'Tutup'}
            className="hidden h-9 w-9 items-center justify-center rounded-full text-sky-200 hover:bg-white/10 hover:text-white md:flex"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-3.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-5 sm:pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {isProfileMode ? (
            /* Halaman Profil Khusus Identitas */
            <section className="rounded-2xl border border-sky-100/90 bg-white p-4 shadow-2xs sm:p-5">
              <div className="flex items-center gap-3.5 border-b border-slate-100 pb-4">
                <Avatar
                  name={profile.displayName}
                  colorClass={profile.avatarColor}
                  photoUrl={profile.photoURL}
                  size="lg"
                  isOnline={preferences.showOnlineStatus}
                  showPresence={preferences.showOnlineStatus}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-bold text-[#0A2540]">
                    {profile.displayName}
                  </p>
                  <p className="mt-0.5 truncate text-xs font-medium text-[#0099E5]">
                    {userEmail ??
                      profile.email ??
                      profile.phoneNormalized ??
                      profile.phoneNumber ??
                      (isEnglish ? 'Verified Member' : 'Anggota Terverifikasi')}
                  </p>
                  {profile.email && (profile.phoneNormalized || profile.phoneNumber) && (
                    <p className="mt-0.5 truncate text-xs text-[#52667A]">
                      {profile.phoneNormalized ?? profile.phoneNumber}
                    </p>
                  )}
                  <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[#52667A]">
                    {profile.bio ||
                      (isEnglish
                        ? 'Active on SMessaging · PT Media Samudera Kepri'
                        : 'Aktif di SMessaging · PT Media Samudera Kepri')}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveProfile} className="mt-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0A2540]">
                  <User className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                  <span>{isEnglish ? 'Account & Identity' : 'Identitas Akun & Profil'}</span>
                </div>

                <div>
                  <label
                    htmlFor="settings-display-name"
                    className="block text-xs font-semibold text-[#52667A]"
                  >
                    {isEnglish ? 'Display Name' : 'Nama Tampilan'}
                  </label>
                  <input
                    id="settings-display-name"
                    type="text"
                    maxLength={60}
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-sky-200 bg-[#F4FAFF]/60 px-3 text-sm text-[#0A2540] focus:border-[#00B4F0] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-bio"
                    className="block text-xs font-semibold text-[#52667A]"
                  >
                    {isEnglish ? 'Short Bio' : 'Bio Singkat'}
                  </label>
                  <textarea
                    id="settings-bio"
                    rows={3}
                    maxLength={160}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder={
                      isEnglish
                        ? 'Active on SMessaging · PT Media Samudera Kepri'
                        : 'Aktif di SMessaging · PT Media Samudera Kepri'
                    }
                    className="mt-1 w-full resize-none rounded-xl border border-sky-200 bg-[#F4FAFF]/60 px-3 py-2 text-sm text-[#0A2540] placeholder:text-[#52667A]/70 focus:border-[#00B4F0] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={!displayName.trim()}
                    className="btn-sk-primary inline-flex min-h-[40px] items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold text-white shadow-xs disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isEnglish ? 'Save Profile' : 'Simpan Profil'}</span>
                  </button>

                  {profileSaved && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0088CC]">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      {isEnglish ? 'Saved' : 'Tersimpan'}
                    </span>
                  )}
                </div>
              </form>

              {/* Footer dengan logo di Halaman Profil */}
              <footer className="mt-8 flex flex-col items-center justify-center gap-1.5 border-t border-slate-100 pt-4 text-center">
                <BrandMark size="xs" className="ring-sky-200/50" />
                <p className="text-[11px] font-medium text-[#52667A]/80 tabular-nums">
                  SMessaging · PT Media Samudera Kepri · v1.1 (Build 2)
                </p>
              </footer>
            </section>
          ) : (
            /* Halaman Pengaturan Komponen Berkelompok */
            <SettingsGroupedSections
              preferences={preferences}
              isEnglish={isEnglish}
              refreshTrigger={open}
              userEmail={userEmail ?? profile.email}
              threads={threads}
              messages={messages}
              onUpdatePreferences={onUpdatePreferences}
              onNotificationPermissionSynced={onNotificationPermissionSynced}
              onOpenTopic={(topic) => setModalTopic(topic)}
              onRequestResetData={onRequestResetData}
              onRequestLogout={onRequestLogout}
              includeBrandMarkInFooter
            />
          )}
        </div>

        <AdMobSlot
          slotKey="global_banner"
          page="settings"
          eligible={open && adEligible && modalTopic === null}
          className="shrink-0 border-t border-sky-100 bg-white pb-[env(safe-area-inset-bottom)]"
        />

        <HelpAndAboutModals
          topic={modalTopic}
          profile={profile}
          connectionMode={connectionMode}
          isEnglish={isEnglish}
          onSelectTopic={setModalTopic}
          onClose={() => setModalTopic(null)}
        />
      </div>
    </div>
  );
}

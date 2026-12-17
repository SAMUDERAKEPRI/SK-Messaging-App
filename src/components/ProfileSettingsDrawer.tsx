import { ArrowLeft, Camera, Check, Lock, Save, Trash2, User, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { findCountryByDialCode, getCountryDisplayName } from '../data/countryCodes';
import { admobService } from '../services/admobService';
import type { UpdateProfilePayload } from '../services/authService';
import type { NotificationPermissionState } from '../services/notificationService';
import type {
  AppGlobalConfig,
  ChatMessage,
  ChatThread,
  ConnectionMode,
  UserAppPreferences,
  UserProfile,
} from '../types/messaging';
import { useRegisterBackOverlay } from '../utils/androidBackHandler';
import { prepareProfileAvatar } from '../utils/imageAttachment';
import { isValidNormalizedPhone, normalizePhoneNumber } from '../utils/phoneUtils';
import { detectCountryCodeForPhoneInput } from '../utils/validation';
import { AdMobSlot } from './AdMobSlot';
import { Avatar } from './Avatar';
import { HelpAndAboutModals, type HelpAboutModalTopic } from './HelpAndAboutModals';
import { InternationalPhoneField } from './InternationalPhoneField';
import { SettingsGroupedSections } from './SettingsGroupedSections';
import { CompactBrandFooter } from './SiteFooter';

export type DrawerMode = 'profile' | 'settings';

interface ProfileSettingsDrawerProps {
  open: boolean;
  mode?: DrawerMode;
  profile: UserProfile;
  connectionMode?: ConnectionMode;
  appConfig?: AppGlobalConfig;
  preferences: UserAppPreferences;
  userEmail?: string | null;
  threads?: ChatThread[];
  messages?: ChatMessage[];
  onClose: () => void;
  onUpdateProfile: (payload: UpdateProfilePayload) => Promise<void> | void;
  onUpdatePreferences: (next: UserAppPreferences) => void;
  onRequestResetData: () => void;
  onRequestLogout: () => void;
  onNotificationPermissionSynced?: (state: NotificationPermissionState) => void;
  adEligible?: boolean;
}

function extractLocalPhoneInput(rawPhone: string, dialCode: string): string {
  const cleanPhone = rawPhone.trim();
  if (!cleanPhone) return '';
  if (dialCode && cleanPhone.startsWith(dialCode)) {
    return cleanPhone.slice(dialCode.length);
  }
  return cleanPhone;
}

export function ProfileSettingsDrawer({
  open,
  mode = 'settings',
  profile,
  connectionMode = 'simulasi_lokal',
  appConfig,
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
  const [countryCode, setCountryCode] = useState(() => {
    const raw = profile.phoneNormalized || profile.phoneNumber || '';
    return profile.countryCode || detectCountryCodeForPhoneInput('+62', raw);
  });
  const [phoneInput, setPhoneInput] = useState(() => {
    const raw = profile.phoneNormalized || profile.phoneNumber || '';
    const dial = profile.countryCode || detectCountryCodeForPhoneInput('+62', raw);
    return extractLocalPhoneInput(raw, dial);
  });
  const [photoDraft, setPhotoDraft] = useState(profile.photoURL ?? '');
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);
  const [modalTopic, setModalTopic] = useState<HelpAboutModalTopic>(null);

  const profileTimerRef = useRef<number | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const rawPhone = profile.phoneNormalized || profile.phoneNumber || '';
    const dial = profile.countryCode || detectCountryCodeForPhoneInput('+62', rawPhone);
    setDisplayName(profile.displayName);
    setBio(profile.bio);
    setCountryCode(dial);
    setPhoneInput(extractLocalPhoneInput(rawPhone, dial));
    setPhotoDraft(profile.photoURL ?? '');
    setAvatarBusy(false);
    setSavingProfile(false);
    setProfileError(null);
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
  const lockedEmail = userEmail ?? profile.email ?? '';

  const handleAvatarFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProfileError(null);
    setProfileSaved(false);
    setAvatarBusy(true);
    try {
      const compressedDataUrl = await prepareProfileAvatar(file);
      setPhotoDraft(compressedDataUrl);
    } catch (err) {
      setProfileError(
        err instanceof Error
          ? err.message
          : isEnglish
            ? 'Failed to process profile photo.'
            : 'Gagal memproses foto profil.'
      );
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = () => {
    setProfileError(null);
    setProfileSaved(false);
    setPhotoDraft('');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = displayName.trim();
    if (cleanedName.length < 2) {
      setProfileError(
        isEnglish
          ? 'Display name must be at least 2 characters.'
          : 'Nama tampilan minimal 2 karakter.'
      );
      return;
    }

    const trimmedPhone = phoneInput.trim();
    let normalizedPhone = '';
    let resolvedCountryCode: string | undefined;
    let resolvedCountryName: string | undefined;

    if (trimmedPhone.length > 0) {
      normalizedPhone = normalizePhoneNumber(trimmedPhone, countryCode).slice(0, 24);
      if (!isValidNormalizedPhone(normalizedPhone)) {
        setProfileError(
          isEnglish
            ? 'Please enter a valid international phone number (7–15 digits).'
            : 'Masukkan nomor telepon internasional yang valid (7–15 digit).'
        );
        return;
      }
      resolvedCountryCode = countryCode;
      resolvedCountryName =
        getCountryDisplayName(countryCode, currentLanguage) ||
        findCountryByDialCode(countryCode)?.nameId ||
        countryCode;
    }

    setProfileError(null);
    setProfileSaved(false);
    setSavingProfile(true);
    try {
      await onUpdateProfile({
        displayName: cleanedName.slice(0, 80),
        bio: bio.trim().slice(0, 160),
        phoneNumber: normalizedPhone,
        ...(resolvedCountryCode ? { countryCode: resolvedCountryCode } : {}),
        ...(resolvedCountryName ? { countryName: resolvedCountryName } : {}),
        photoURL: photoDraft.trim(),
      });
      setProfileSaved(true);
      if (profileTimerRef.current !== null) {
        window.clearTimeout(profileTimerRef.current);
      }
      profileTimerRef.current = window.setTimeout(() => {
        setProfileSaved(false);
        profileTimerRef.current = null;
      }, 2500);
    } catch (err) {
      setProfileError(
        err instanceof Error
          ? err.message
          : isEnglish
            ? 'Failed to save profile changes. Try again.'
            : 'Gagal menyimpan perubahan profil. Silakan coba lagi.'
      );
    } finally {
      setSavingProfile(false);
    }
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
                  name={displayName.trim() || profile.displayName}
                  colorClass={profile.avatarColor}
                  photoUrl={photoDraft || undefined}
                  size="lg"
                  isOnline={preferences.showOnlineStatus}
                  showPresence={preferences.showOnlineStatus}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-bold text-[#0A2540]">
                    {displayName.trim() || profile.displayName}
                  </p>
                  <p className="mt-0.5 truncate text-xs font-medium text-[#0099E5]">
                    {lockedEmail ||
                      profile.phoneNormalized ||
                      profile.phoneNumber ||
                      (isEnglish ? 'Verified Member' : 'Anggota Terverifikasi')}
                  </p>
                  {lockedEmail && (profile.phoneNormalized || profile.phoneNumber) && (
                    <p className="mt-0.5 truncate text-xs text-[#52667A]">
                      {profile.phoneNormalized ?? profile.phoneNumber}
                    </p>
                  )}
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarFileSelected}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={avatarBusy || savingProfile}
                      onClick={() => avatarInputRef.current?.click()}
                      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-xl border border-sky-200 bg-[#F4FAFF] px-2.5 py-1 text-xs font-semibold text-[#0369A1] transition-colors hover:bg-sky-100 disabled:opacity-60"
                    >
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {avatarBusy
                          ? isEnglish
                            ? 'Compressing...'
                            : 'Memproses...'
                          : isEnglish
                            ? 'Change Photo'
                            : 'Ubah Foto'}
                      </span>
                    </button>
                    {photoDraft && (
                      <button
                        type="button"
                        disabled={avatarBusy || savingProfile}
                        onClick={handleRemoveAvatar}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isEnglish ? 'Remove Photo' : 'Hapus Foto'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <form onSubmit={handleSaveProfile} className="mt-4 space-y-3.5">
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
                    maxLength={80}
                    minLength={2}
                    required
                    disabled={savingProfile}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-sky-200 bg-[#F4FAFF]/60 px-3 text-sm text-[#0A2540] focus:border-[#00B4F0] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20 disabled:opacity-60"
                  />
                </div>

                {lockedEmail && (
                  <div>
                    <label
                      htmlFor="settings-locked-email"
                      className="flex items-center gap-1.5 text-xs font-semibold text-[#52667A]"
                    >
                      <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <span>{isEnglish ? 'Registered Email' : 'Email Terdaftar'}</span>
                    </label>
                    <input
                      id="settings-locked-email"
                      type="email"
                      readOnly
                      disabled
                      value={lockedEmail}
                      className="mt-1 min-h-[42px] w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3 text-sm text-slate-500"
                    />
                    <p className="mt-1 text-[11px] text-[#52667A]">
                      {isEnglish
                        ? 'Email cannot be changed for account security.'
                        : 'Email tidak dapat diubah demi keamanan identitas akun.'}
                    </p>
                  </div>
                )}

                <InternationalPhoneField
                  id="settings-phone"
                  label={isEnglish ? 'Phone Number' : 'Nomor Telepon'}
                  countryCode={countryCode}
                  phoneInput={phoneInput}
                  disabled={savingProfile}
                  required={false}
                  onChangeCountryCode={setCountryCode}
                  onChangePhoneInput={setPhoneInput}
                />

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
                    disabled={savingProfile}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder={
                      isEnglish
                        ? 'Active on SMessaging · PT Media Samudera Kepri'
                        : 'Aktif di SMessaging · PT Media Samudera Kepri'
                    }
                    className="mt-1 w-full resize-none rounded-xl border border-sky-200 bg-[#F4FAFF]/60 px-3 py-2 text-sm text-[#0A2540] placeholder:text-[#52667A]/70 focus:border-[#00B4F0] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20 disabled:opacity-60"
                  />
                </div>

                {profileError && (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                  >
                    {profileError}
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={savingProfile || avatarBusy || displayName.trim().length < 2}
                    className="btn-sk-primary inline-flex min-h-[40px] items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold text-white shadow-xs disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {savingProfile
                        ? isEnglish
                          ? 'Saving...'
                          : 'Menyimpan...'
                        : isEnglish
                          ? 'Save Profile'
                          : 'Simpan Profil'}
                    </span>
                  </button>

                  {profileSaved && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0088CC]">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      {isEnglish ? 'Saved' : 'Tersimpan'}
                    </span>
                  )}
                </div>
              </form>

              {/* Footer resmi dengan logo di Halaman Profil */}
              <CompactBrandFooter className="mt-8 border-t border-slate-100" />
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
          appConfig={appConfig}
          isEnglish={isEnglish}
          onSelectTopic={setModalTopic}
          onClose={() => setModalTopic(null)}
        />
      </div>
    </div>
  );
}

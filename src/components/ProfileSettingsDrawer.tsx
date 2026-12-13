import {
  ArrowLeft,
  BatteryCharging,
  Bell,
  BellRing,
  Check,
  ChevronRight,
  Download,
  Eye,
  Gauge,
  Globe,
  HelpCircle,
  Info,
  Lock,
  LogOut,
  MessageSquarePlus,
  RotateCcw,
  Save,
  User,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  isAndroidBatteryOptimizationIgnored,
  isAndroidCallAudioSupported,
  requestAndroidBatteryOptimizationExemption,
} from '../services/androidAudioBridge';
import {
  getNotificationPermissionState,
  requestNotificationAndSoundPermission,
  sendTestNotificationAndSound,
  type NotificationPermissionState,
} from '../services/notificationService';
import type {
  ConnectionMode,
  UserAppPreferences,
  UserProfile,
} from '../types/messaging';
import { admobService } from '../services/admobService';
import { useRegisterBackOverlay } from '../utils/androidBackHandler';
import { AdMobSlot } from './AdMobSlot';
import { Avatar } from './Avatar';
import { BrandWordmark } from './BrandLogo';
import { HelpAndAboutModals, type HelpAboutModalTopic } from './HelpAndAboutModals';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface ProfileSettingsDrawerProps {
  open: boolean;
  profile: UserProfile;
  connectionMode?: ConnectionMode;
  preferences: UserAppPreferences;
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
  profile,
  connectionMode = 'simulasi_lokal',
  preferences,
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
  const [notifPerm, setNotifPerm] = useState<NotificationPermissionState>('default');
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const [isTestingNotif, setIsTestingNotif] = useState(false);
  const [batteryExempt, setBatteryExempt] = useState<boolean | null>(null);
  const [installPromptEvent, setInstallPromptEvent] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalledPwa, setIsInstalledPwa] = useState(false);

  const profileTimerRef = useRef<number | null>(null);
  const isAndroidNative = isAndroidCallAudioSupported();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const checkStandalone = () =>
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
    setIsInstalledPwa(checkStandalone());

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsInstalledPwa(true);
      setInstallPromptEvent(null);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setDisplayName(profile.displayName);
    setBio(profile.bio);
    setProfileSaved(false);
    setModalTopic(null);
    setNotifFeedback(null);
    void getNotificationPermissionState().then((perm) => {
      setNotifPerm(perm);
      onNotificationPermissionSynced?.(perm);
    });
    if (isAndroidNative) {
      setBatteryExempt(isAndroidBatteryOptimizationIgnored());
    }
  }, [open, profile, isAndroidNative, onNotificationPermissionSynced]);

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

  const togglePreference = (
    key: 'notificationsAndSound' | 'showOnlineStatus' | 'dataSaverMode'
  ) => {
    onUpdatePreferences({
      ...preferences,
      [key]: !preferences[key],
    });
  };

  const handleChangeLanguage = (language: 'id' | 'en') => {
    if (currentLanguage === language) return;
    onUpdatePreferences({
      ...preferences,
      language,
    });
  };

  const handleRequestNotifPermission = async () => {
    const next = await requestNotificationAndSoundPermission();
    setNotifPerm(next);
    onNotificationPermissionSynced?.(next);
    if (next === 'granted') {
      setNotifFeedback(
        isEnglish
          ? 'Notifications & sound enabled.'
          : 'Izin notifikasi dan suara berhasil diaktifkan.'
      );
    } else if (next === 'denied') {
      setNotifFeedback(
        isEnglish
          ? 'Blocked by browser/system settings. Enable notifications in site or app settings.'
          : 'Diblokir oleh pengaturan peramban/HP. Buka pengaturan situs atau aplikasi untuk mengizinkan.'
      );
    }
  };

  const handleTestNotification = async () => {
    setIsTestingNotif(true);
    setNotifFeedback(null);
    try {
      const result = await sendTestNotificationAndSound();
      setNotifPerm(result.permission);
      onNotificationPermissionSynced?.(result.permission);
      if (result.shownBanner) {
        setNotifFeedback(
          isEnglish
            ? 'Test sound and system notification triggered.'
            : 'Suara nada pesan diputar dan notifikasi uji dikirim ke layar.'
        );
      } else if (result.permission === 'denied') {
        setNotifFeedback(
          isEnglish
            ? 'Sound played, but system notification is blocked by device settings.'
            : 'Suara diputar, tetapi banner notifikasi masih diblokir di pengaturan peramban/HP.'
        );
      } else {
        setNotifFeedback(
          isEnglish
            ? 'Notification sound tested.'
            : 'Nada notifikasi pesan berhasil diuji.'
        );
      }
    } finally {
      setIsTestingNotif(false);
    }
  };

  const handleBatteryExemption = () => {
    requestAndroidBatteryOptimizationExemption();
    window.setTimeout(() => {
      setBatteryExempt(isAndroidBatteryOptimizationIgnored());
    }, 1200);
  };

  const handleInstallPwa = async () => {
    if (!installPromptEvent) return;
    try {
      await installPromptEvent.prompt();
      const choice = await installPromptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        setIsInstalledPwa(true);
        setInstallPromptEvent(null);
      }
    } catch {
      // Abaikan jika pengguna membatalkan prompt instalasi.
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-drawer-title"
      className="fixed inset-0 z-40 flex justify-end bg-[#071D36]/55 backdrop-blur-[1px]"
    >
      <div className="sk-screen-enter relative flex h-full w-full flex-col overflow-x-hidden bg-[#F4FAFF] shadow-2xl md:max-w-md md:border-l md:border-sky-200/80">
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
              {isEnglish ? 'Profile & Settings' : 'Profil & Pengaturan'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isEnglish ? 'Close settings' : 'Tutup pengaturan'}
            className="hidden h-9 w-9 items-center justify-center rounded-full text-sky-200 hover:bg-white/10 hover:text-white md:flex"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-5 sm:pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {/* Kartu 1: Akun & Identitas Profil */}
          <section className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs sm:p-5">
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
                  {profile.email ??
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
                <span>{isEnglish ? 'Account & Profile' : 'Akun & Identitas Profil'}</span>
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
                  rows={2}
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

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                  type="submit"
                  disabled={!displayName.trim()}
                  className="btn-sk-primary inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white shadow-xs disabled:opacity-60"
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
          </section>

          {/* Kartu 2: Notifikasi, Suara & Kehadiran */}
          <section
            aria-label={isEnglish ? 'Notifications and preferences' : 'Notifikasi, Suara dan Kehadiran'}
            className="space-y-3 rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs sm:p-5"
          >
            <h3 className="text-sm font-bold text-[#0A2540]">
              {isEnglish ? 'Messages & Calls' : 'Notifikasi, Suara & Kehadiran'}
            </h3>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-sky-100 bg-[#F4FAFF]/70 px-3.5 py-3">
                <div className="flex min-w-0 items-start gap-3">
                  <Bell className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#0099E5]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#0A2540]">
                      {isEnglish ? 'Notifications & Sound' : 'Notifikasi & Suara'}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#52667A]">
                      {isEnglish
                        ? 'Play ringtones for incoming calls and new messages'
                        : 'Putar nada dering panggilan masuk dan suara pesan baru'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.notificationsAndSound}
                  aria-label={
                    isEnglish
                      ? 'Notifications and sound for messages or calls'
                      : 'Notifikasi dan suara pesan atau panggilan'
                  }
                  onClick={() => togglePreference('notificationsAndSound')}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/30 ${
                    preferences.notificationsAndSound ? 'bg-[#00B4F0]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                      preferences.notificationsAndSound ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-sky-100 bg-[#F4FAFF]/70 px-3.5 py-3">
                <div className="flex min-w-0 items-start gap-3">
                  <Eye className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#0099E5]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#0A2540]">
                      {isEnglish ? 'Online Presence' : 'Privasi & Kehadiran'}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#52667A]">
                      {isEnglish
                        ? 'Show online status and last seen time to other members'
                        : 'Tampilkan status online dan waktu terakhir dilihat ke anggota lain'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.showOnlineStatus}
                  aria-label={
                    isEnglish
                      ? 'Show online status and last seen time'
                      : 'Tampilkan status online dan terakhir dilihat'
                  }
                  onClick={() => togglePreference('showOnlineStatus')}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/30 ${
                    preferences.showOnlineStatus ? 'bg-[#00B4F0]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                      preferences.showOnlineStatus ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-sky-100 bg-[#F4FAFF]/70 px-3.5 py-3">
                <div className="flex min-w-0 items-start gap-3">
                  <Gauge className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#0099E5]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#0A2540]">
                      {isEnglish ? 'Media Quality & Data Saver' : 'Kualitas Media & Hemat Data'}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#52667A]">
                      {isEnglish
                        ? 'Use data-saving resolution for video calls and photo attachments'
                        : 'Gunakan resolusi hemat data untuk panggilan video dan lampiran foto'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.dataSaverMode}
                  aria-label={
                    isEnglish
                      ? 'Data saver mode for video calls and attachments'
                      : 'Mode hemat data untuk panggilan video dan lampiran'
                  }
                  onClick={() => togglePreference('dataSaverMode')}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/30 ${
                    preferences.dataSaverMode ? 'bg-[#00B4F0]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                      preferences.dataSaverMode ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              {/* Status Izin, Uji Suara/Banner & Optimasi Latar Belakang */}
              <div className="space-y-2.5 rounded-xl border border-sky-100 bg-sky-50/45 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BellRing className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                    <span className="text-xs font-semibold text-[#0A2540]">
                      {isEnglish ? 'Device Lockscreen Permission' : 'Izin Layar Kunci & Suara'}
                    </span>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      notifPerm === 'granted'
                        ? 'bg-emerald-100 text-emerald-800'
                        : notifPerm === 'denied'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {notifPerm === 'granted'
                      ? isEnglish
                        ? 'Allowed'
                        : 'Aktif'
                      : notifPerm === 'denied'
                        ? isEnglish
                          ? 'Blocked'
                          : 'Diblokir'
                        : notifPerm === 'unsupported'
                          ? isEnglish
                            ? 'Unsupported'
                            : 'Terbatas'
                          : isEnglish
                            ? 'Needs Permission'
                            : 'Perlu Izin'}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
                    <button
                      type="button"
                      onClick={() => void handleRequestNotifPermission()}
                      className="btn-sk-primary inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs"
                    >
                      <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {isEnglish ? 'Enable Notifications' : 'Aktifkan Izin Notifikasi'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isTestingNotif}
                    onClick={() => void handleTestNotification()}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-sky-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0A2540] transition-colors hover:bg-sky-50 disabled:opacity-60"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                    <span>
                      {isEnglish ? 'Test Notification & Sound' : 'Uji Notifikasi & Bunyi'}
                    </span>
                  </button>
                </div>

                {isAndroidNative && (
                  <div className="mt-1 flex flex-col items-stretch gap-3 border-t border-sky-100 pt-3">
                    <div className="w-full">
                      <p className="text-[11px] font-semibold text-[#0A2540]">
                        {isEnglish ? 'Background Battery Mode' : 'Penerimaan Saat Layar Mati (Android)'}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#52667A]">
                        {batteryExempt
                          ? isEnglish
                            ? 'Unrestricted background delivery active'
                            : 'Bebas penghemat baterai — notifikasi & telepon latar belakang siap.'
                          : isEnglish
                            ? 'Allow background activity so incoming calls ring when locked'
                            : 'Izinkan tanpa batas baterai agar pesan & telepon berbunyi saat layar mati.'}
                      </p>
                    </div>
                    {batteryExempt === false && (
                      <button
                        type="button"
                        onClick={handleBatteryExemption}
                        className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full bg-[#0A2540] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#11365c]"
                      >
                        <BatteryCharging className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isEnglish ? 'Allow Background' : 'Izinkan Latar Belakang'}</span>
                      </button>
                    )}
                  </div>
                )}

                {!isAndroidNative && !isInstalledPwa && installPromptEvent && (
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-sky-100 pt-2.5">
                    <p className="min-w-0 flex-1 text-[11px] text-[#52667A]">
                      {isEnglish
                        ? 'Install SMessaging to your home screen for more reliable alerts.'
                        : 'Pasang SMessaging ke layar utama HP agar notifikasi pesan & panggilan lebih stabil.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleInstallPwa()}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[#0099E5] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#0082C8]"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isEnglish ? 'Install App' : 'Pasang Aplikasi'}</span>
                    </button>
                  </div>
                )}

                {notifFeedback && (
                  <p className="text-[11px] font-medium text-[#0077B6]" role="status">
                    {notifFeedback}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Kartu 3: Tampilan & Bahasa */}
          <section
            aria-label={isEnglish ? 'Display and Language' : 'Tampilan & Bahasa'}
            className="space-y-3 rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs sm:p-5"
          >
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#0A2540]">
                {isEnglish ? 'Display & Language' : 'Tampilan & Bahasa'}
              </h3>
            </div>
            <p className="text-xs text-[#52667A]">
              {isEnglish
                ? 'Choose your preferred language for the SMessaging interface.'
                : 'Pilih bahasa antarmuka aplikasi SMessaging yang paling nyaman untuk Anda.'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleChangeLanguage('id')}
                aria-pressed={currentLanguage === 'id'}
                className={`min-h-[40px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  currentLanguage === 'id'
                    ? 'border-[#00B4F0] bg-[#E0F2FE] text-[#0A2540]'
                    : 'border-sky-100 bg-[#F4FAFF]/60 text-[#52667A] hover:bg-sky-50'
                }`}
              >
                Bahasa Indonesia
              </button>
              <button
                type="button"
                onClick={() => handleChangeLanguage('en')}
                aria-pressed={currentLanguage === 'en'}
                className={`min-h-[40px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  currentLanguage === 'en'
                    ? 'border-[#00B4F0] bg-[#E0F2FE] text-[#0A2540]'
                    : 'border-sky-100 bg-[#F4FAFF]/60 text-[#52667A] hover:bg-sky-50'
                }`}
              >
                English
              </button>
            </div>
          </section>

          {/* Kartu 4: Bantuan, Info & Legal */}
          <section
            aria-label={isEnglish ? 'Help, Info and Legal' : 'Bantuan, Info & Legal'}
            className="overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-2xs"
          >
            <div className="border-b border-slate-100 px-4 py-3 sm:px-5">
              <h3 className="text-sm font-bold text-[#0A2540]">
                {isEnglish ? 'Help, Info & Legal' : 'Bantuan, Info & Legal'}
              </h3>
            </div>

            <div className="divide-y divide-slate-100">
              <button
                type="button"
                onClick={() => setModalTopic('help')}
                className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-sky-50/50 sm:px-5"
              >
                <span className="flex items-center gap-3.5">
                  <HelpCircle className="h-4.5 w-4.5 shrink-0 text-[#0099E5]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-[#0A2540]">
                      {isEnglish ? 'Help Center' : 'Pusat Bantuan'}
                    </p>
                    <p className="text-xs text-[#52667A]">
                      {isEnglish
                        ? 'Guides for messaging, calls, groups, & account approval'
                        : 'Panduan penggunaan pesan, panggilan, grup, & persetujuan akun'}
                    </p>
                  </div>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setModalTopic('feedback')}
                className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-sky-50/50 sm:px-5"
              >
                <span className="flex items-center gap-3.5">
                  <MessageSquarePlus className="h-4.5 w-4.5 shrink-0 text-[#0099E5]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-[#0A2540]">
                      {isEnglish ? 'Send Feedback' : 'Kirim Masukan'}
                    </p>
                    <p className="text-xs text-[#52667A]">
                      {isEnglish
                        ? 'Report a bug or suggest a feature improvement'
                        : 'Laporkan bug atau kirim saran fitur baru'}
                    </p>
                  </div>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setModalTopic('policy')}
                className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-sky-50/50 sm:px-5"
              >
                <span className="flex items-center gap-3.5">
                  <Lock className="h-4.5 w-4.5 shrink-0 text-[#0099E5]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-[#0A2540]">
                      {isEnglish
                        ? 'Privacy Policy & Terms of Service'
                        : 'Kebijakan Privasi & Ketentuan Layanan'}
                    </p>
                    <p className="text-xs text-[#52667A]">
                      {isEnglish
                        ? 'Data protection & SMessaging service guidelines'
                        : 'Perlindungan data & aturan penggunaan layanan SMessaging'}
                    </p>
                  </div>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setModalTopic('about')}
                className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-sky-50/50 sm:px-5"
              >
                <span className="flex items-center gap-3.5">
                  <Info className="h-4.5 w-4.5 shrink-0 text-[#0099E5]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-[#0A2540]">
                      {isEnglish ? 'App Info & Licenses' : 'Info Aplikasi & Lisensi'}
                    </p>
                    <p className="text-xs text-[#52667A]">
                      {isEnglish
                        ? 'Version 1.1 (Build 2), app profile, & open-source licenses'
                        : 'Versi 1.1 (Build 2), profil aplikasi, & lisensi open-source'}
                    </p>
                  </div>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              </button>
            </div>
          </section>

          {/* Kartu 5: Penyimpanan & Akun */}
          <section className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-2xs">

            <button
              type="button"
              onClick={onRequestResetData}
              className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-slate-50 sm:px-5"
            >
              <span className="flex items-center gap-3.5">
                <RotateCcw className="h-4.5 w-4.5 text-[#52667A]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-[#0A2540]">
                    {isEnglish ? 'Refresh Local Cache' : 'Segarkan Penyimpanan Lokal'}
                  </p>
                  <p className="text-xs text-[#52667A]">
                    {isEnglish
                      ? 'Reset local cache without signing out'
                      : 'Segarkan data percakapan perangkat tanpa keluar akun'}
                  </p>
                </div>
              </span>
              <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onRequestLogout}
              className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-rose-50/70 sm:px-5"
            >
              <span className="flex items-center gap-3.5">
                <LogOut className="h-4.5 w-4.5 text-rose-600" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-rose-700">
                    {isEnglish ? 'Sign Out' : 'Keluar Akun'}
                  </p>
                  <p className="text-xs text-rose-500">
                    {isEnglish
                      ? 'End your active session on this device'
                      : 'Keluar dari sesi Anda di perangkat ini'}
                  </p>
                </div>
              </span>
              <ChevronRight className="h-4 w-4 text-rose-400" aria-hidden="true" />
            </button>
          </section>

          <button
            type="button"
            onClick={() => setModalTopic('about')}
            aria-label={isEnglish ? 'Open App Info and Licenses' : 'Buka Info Aplikasi & Lisensi SMessaging'}
            className="w-full rounded-2xl border border-sky-100 bg-white px-5 py-5 text-center shadow-2xs transition-colors hover:bg-sky-50/40"
          >
            <BrandWordmark size="md" showMark showTagline />
            <p className="mt-2.5 text-xs leading-relaxed text-[#52667A] tabular-nums">
              SMessaging · PT Media Samudera Kepri · v1.1 (Build 2)
            </p>
          </button>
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

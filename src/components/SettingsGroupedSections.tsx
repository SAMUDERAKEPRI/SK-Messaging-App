import {
  BatteryCharging,
  Bell,
  BellRing,
  ChevronRight,
  Cloud,
  CloudDownload,
  CloudUpload,
  Download,
  Eye,
  Gauge,
  Globe,
  HelpCircle,
  Info,
  Lock,
  LogOut,
  MessageSquarePlus,
  RefreshCw,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  isAndroidBatteryOptimizationIgnored,
  isAndroidCallAudioSupported,
  requestAndroidBatteryOptimizationExemption,
} from '../services/androidAudioBridge';
import {
  getDriveBackupStatus,
  performDriveBackupNow,
  pruneStaleCache,
  setDriveBackupFrequency,
  type BackupFrequency,
  type DriveBackupStatus,
} from '../services/driveBackupService';
import {
  getNotificationPermissionState,
  requestNotificationAndSoundPermission,
  sendTestNotificationAndSound,
  type NotificationPermissionState,
} from '../services/notificationService';
import type { ChatMessage, ChatThread, UserAppPreferences } from '../types/messaging';
import { BrandMark } from './BrandLogo';
import type { HelpAboutModalTopic } from './HelpAndAboutModals';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface SettingsGroupedSectionsProps {
  preferences: UserAppPreferences;
  isEnglish: boolean;
  refreshTrigger?: boolean | number;
  userEmail?: string | null;
  threads?: ChatThread[];
  messages?: ChatMessage[];
  onUpdatePreferences: (next: UserAppPreferences) => void;
  onNotificationPermissionSynced?: (state: NotificationPermissionState) => void;
  onOpenTopic: (topic: Exclude<HelpAboutModalTopic, null>) => void;
  onRequestResetData: () => void;
  onRequestLogout: () => void;
  includeBrandMarkInFooter?: boolean;
}

export function SettingsGroupedSections({
  preferences,
  isEnglish,
  refreshTrigger,
  userEmail,
  threads = [],
  messages = [],
  onUpdatePreferences,
  onNotificationPermissionSynced,
  onOpenTopic,
  onRequestResetData,
  onRequestLogout,
  includeBrandMarkInFooter = true,
}: SettingsGroupedSectionsProps) {
  const [notifPerm, setNotifPerm] = useState<NotificationPermissionState>('default');
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const [isTestingNotif, setIsTestingNotif] = useState(false);
  const [batteryExempt, setBatteryExempt] = useState<boolean | null>(null);
  const [installPromptEvent, setInstallPromptEvent] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalledPwa, setIsInstalledPwa] = useState(false);

  // Status Google Drive Backup
  const [driveStatus, setDriveStatus] = useState<DriveBackupStatus>(() =>
    getDriveBackupStatus(userEmail)
  );
  const [isBackingUpDrive, setIsBackingUpDrive] = useState(false);
  const [driveFeedback, setDriveFeedback] = useState<string | null>(null);
  const [cacheFeedback, setCacheFeedback] = useState<string | null>(null);

  const isAndroidNative = isAndroidCallAudioSupported();
  const currentLanguage = preferences.language ?? 'id';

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
    setNotifFeedback(null);
    setDriveFeedback(null);
    setCacheFeedback(null);
    setDriveStatus(getDriveBackupStatus(userEmail));

    void getNotificationPermissionState().then((perm) => {
      setNotifPerm(perm);
      onNotificationPermissionSynced?.(perm);
    });
    if (isAndroidNative) {
      setBatteryExempt(isAndroidBatteryOptimizationIgnored());
    }
  }, [refreshTrigger, isAndroidNative, onNotificationPermissionSynced, userEmail]);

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
      // Abaikan
    }
  };

  const handleBackupNow = async () => {
    setIsBackingUpDrive(true);
    setDriveFeedback(null);
    try {
      const res = await performDriveBackupNow(threads, messages, userEmail);
      setDriveStatus(res.status);
      setDriveFeedback(res.message);
    } catch (err) {
      setDriveFeedback(err instanceof Error ? err.message : 'Gagal membuat cadangan pesan.');
    } finally {
      setIsBackingUpDrive(false);
    }
  };

  const handleChangeBackupFrequency = (freq: BackupFrequency) => {
    const next = setDriveBackupFrequency(freq, userEmail);
    setDriveStatus(next);
  };

  const handlePruneCache = () => {
    const res = pruneStaleCache();
    setCacheFeedback(
      isEnglish
        ? `Cleaned ${res.cleanedKeys} temporary items (${res.freedKb} KB freed).`
        : `Berhasil membersihkan ${res.cleanedKeys} file temporer (${res.freedKb} KB dibebaskan).`
    );
    onRequestResetData();
  };

  const formatLastBackupTime = (ts: number | null) => {
    if (!ts) return isEnglish ? 'Never backed up' : 'Belum pernah dicadangkan';
    const d = new Date(ts);
    return d.toLocaleString(isEnglish ? 'en-US' : 'id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="space-y-4">
      {/* a. Notifikasi, Suara & Kehadiran */}
      <section
        aria-label={
          isEnglish
            ? 'Notifications, Sound & Presence'
            : 'Notifikasi, Suara & Kehadiran'
        }
      >
        <h2 className="mb-2 px-1 text-[11px] font-bold tracking-wider text-[#52667A] uppercase">
          {isEnglish
            ? 'Notifications, Sound & Presence'
            : 'Notifikasi, Suara & Kehadiran'}
        </h2>
        <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-sky-100/90 bg-white shadow-2xs">
          {/* Notifikasi & Suara */}
          <div className="flex items-center justify-between gap-3 px-3.5 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0088CC]">
                <Bell className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-[#0A2540]">
                  {isEnglish ? 'Notifications & Sound' : 'Notifikasi & Suara'}
                </p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-[#52667A]">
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
                  ? 'Notifications and sound'
                  : 'Notifikasi dan suara'
              }
              onClick={() => togglePreference('notificationsAndSound')}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/30 ${
                preferences.notificationsAndSound ? 'bg-[#00B4F0]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                  preferences.notificationsAndSound
                    ? 'translate-x-5'
                    : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {/* Privasi & Kehadiran */}
          <div className="flex items-center justify-between gap-3 px-3.5 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100/80 text-emerald-700">
                <Eye className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-[#0A2540]">
                  {isEnglish ? 'Privacy & Presence' : 'Privasi & Kehadiran'}
                </p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-[#52667A]">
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
                isEnglish ? 'Privacy and presence' : 'Privasi dan kehadiran'
              }
              onClick={() => togglePreference('showOnlineStatus')}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/30 ${
                preferences.showOnlineStatus ? 'bg-[#00B4F0]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                  preferences.showOnlineStatus
                    ? 'translate-x-5'
                    : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {/* Kualitas Media & Hemat Data */}
          <div className="flex items-center justify-between gap-3 px-3.5 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-100/80 text-indigo-700">
                <Gauge className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-[#0A2540]">
                  {isEnglish
                    ? 'Media Quality & Data Saver'
                    : 'Kualitas Media & Hemat Data'}
                </p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-[#52667A]">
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
                  ? 'Media quality and data saver'
                  : 'Kualitas media dan hemat data'
              }
              onClick={() => togglePreference('dataSaverMode')}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/30 ${
                preferences.dataSaverMode ? 'bg-[#00B4F0]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                  preferences.dataSaverMode
                    ? 'translate-x-5'
                    : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {/* Izin Layar Kunci & Suara */}
          <div className="space-y-2.5 px-3.5 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100/80 text-amber-700">
                  <BellRing className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <p className="truncate text-[13.5px] font-semibold text-[#0A2540]">
                  {isEnglish
                    ? 'Lockscreen & Sound Permission'
                    : 'Izin Layar Kunci & Suara'}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  notifPerm === 'granted'
                    ? 'bg-emerald-100 text-emerald-800'
                    : notifPerm === 'denied'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-amber-100 text-amber-800'
                }`}
              >
                {notifPerm === 'granted'
                  ? isEnglish
                    ? 'Active'
                    : 'Aktif'
                  : notifPerm === 'denied'
                    ? isEnglish
                      ? 'Blocked'
                      : 'Diblokir'
                    : notifPerm === 'unsupported'
                      ? isEnglish
                        ? 'Limited'
                        : 'Terbatas'
                      : isEnglish
                        ? 'Needs Permission'
                        : 'Perlu Izin'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pl-12">
              {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
                <button
                  type="button"
                  onClick={() => void handleRequestNotifPermission()}
                  className="btn-sk-primary inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold text-white shadow-2xs"
                >
                  <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isEnglish ? 'Allow Notifications' : 'Aktifkan Izin'}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={isTestingNotif}
                onClick={() => void handleTestNotification()}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-sky-200 bg-[#F4FAFF] px-3 py-1 text-[11.5px] font-semibold text-[#0A2540] transition-colors hover:bg-sky-100/70 disabled:opacity-60"
              >
                <Volume2 className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                <span>
                  {isEnglish
                    ? 'Test Notification & Sound'
                    : 'Uji Notifikasi & Bunyi'}
                </span>
              </button>
            </div>

            {isAndroidNative && (
              <div className="ml-12 flex flex-col gap-2 border-t border-slate-100 pt-2.5">
                <div>
                  <p className="text-[11.5px] font-semibold text-[#0A2540]">
                    {isEnglish
                      ? 'Background Battery Mode'
                      : 'Penerimaan Saat Layar Mati (Android)'}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#52667A]">
                    {batteryExempt
                      ? isEnglish
                        ? 'Unrestricted background delivery active.'
                        : 'Bebas penghemat baterai — notifikasi & telepon latar belakang siap.'
                      : isEnglish
                        ? 'Allow background activity so incoming calls ring when locked.'
                        : 'Izinkan tanpa batas baterai agar pesan & telepon berbunyi saat layar mati.'}
                  </p>
                </div>
                {batteryExempt === false && (
                  <button
                    type="button"
                    onClick={handleBatteryExemption}
                    className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-full bg-[#0A2540] px-3.5 py-1 text-[11.5px] font-semibold text-white hover:bg-[#11365c]"
                  >
                    <BatteryCharging className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {isEnglish ? 'Allow Background' : 'Izinkan Latar Belakang'}
                    </span>
                  </button>
                )}
              </div>
            )}

            {!isAndroidNative && !isInstalledPwa && installPromptEvent && (
              <div className="ml-12 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                <p className="min-w-0 flex-1 text-[11px] text-[#52667A]">
                  {isEnglish
                    ? 'Install SMessaging on your home screen for reliable alerts.'
                    : 'Pasang SMessaging ke layar utama agar notifikasi lebih stabil.'}
                </p>
                <button
                  type="button"
                  onClick={() => void handleInstallPwa()}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-[#0099E5] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#0082C8]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isEnglish ? 'Install App' : 'Pasang Aplikasi'}</span>
                </button>
              </div>
            )}

            {notifFeedback && (
              <p className="pl-12 text-[11px] font-medium text-[#0077B6]" role="status">
                {notifFeedback}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* b. Tampilan & Bahasa */}
      <section aria-label={isEnglish ? 'Display & Language' : 'Tampilan & Bahasa'}>
        <h2 className="mb-2 px-1 text-[11px] font-bold tracking-wider text-[#52667A] uppercase">
          {isEnglish ? 'Display & Language' : 'Tampilan & Bahasa'}
        </h2>
        <div className="space-y-3 rounded-2xl border border-sky-100/90 bg-white p-3.5 shadow-2xs">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0088CC]">
              <Globe className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[13.5px] font-semibold text-[#0A2540]">
                {isEnglish ? 'App Language' : 'Bahasa Aplikasi'}
              </p>
              <p className="mt-0.5 text-[11.5px] leading-snug text-[#52667A]">
                {isEnglish
                  ? 'Select the preferred interface language'
                  : 'Pilih bahasa antarmuka aplikasi SMessaging'}
              </p>
            </div>
          </div>

          <div
            role="group"
            aria-label={isEnglish ? 'Language selector' : 'Pemilih bahasa'}
            className="grid grid-cols-2 gap-1 rounded-full bg-[#EFF6FF] p-1 ring-1 ring-sky-100"
          >
            <button
              type="button"
              onClick={() => handleChangeLanguage('id')}
              aria-pressed={currentLanguage === 'id'}
              className={`min-h-[38px] rounded-full px-3 text-xs font-semibold transition-all ${
                currentLanguage === 'id'
                  ? 'bg-white text-[#0A2540] shadow-xs ring-1 ring-sky-200/70'
                  : 'text-[#52667A] hover:text-[#0A2540]'
              }`}
            >
              Bahasa Indonesia
            </button>
            <button
              type="button"
              onClick={() => handleChangeLanguage('en')}
              aria-pressed={currentLanguage === 'en'}
              className={`min-h-[38px] rounded-full px-3 text-xs font-semibold transition-all ${
                currentLanguage === 'en'
                  ? 'bg-white text-[#0A2540] shadow-xs ring-1 ring-sky-200/70'
                  : 'text-[#52667A] hover:text-[#0A2540]'
              }`}
            >
              English
            </button>
          </div>
        </div>
      </section>

      {/* c. Cadangan & Penyimpanan (Google Drive) */}
      <section aria-label={isEnglish ? 'Backup & Storage' : 'Cadangan & Penyimpanan'}>
        <h2 className="mb-2 px-1 text-[11px] font-bold tracking-wider text-[#52667A] uppercase">
          {isEnglish ? 'Backup & Storage (Google Drive)' : 'Cadangan & Penyimpanan'}
        </h2>
        <div className="space-y-3.5 rounded-2xl border border-sky-100/90 bg-white p-3.5 shadow-2xs">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-[#0088CC]">
              <Cloud className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13.5px] font-semibold text-[#0A2540]">
                  {isEnglish ? 'Backup Messages (Google Drive)' : 'Cadangan Pesan (Google Drive)'}
                </p>
                <span className="inline-flex shrink-0 items-center rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-[#0088CC] ring-1 ring-sky-200/60">
                  {isEnglish ? 'Ready' : 'Siap'}
                </span>
              </div>
              <p className="mt-0.5 text-[11.5px] leading-snug text-[#52667A]">
                {isEnglish
                  ? 'Backup your chat history and attachments securely'
                  : 'Simpan riwayat obrolan & lampiran secara aman ke Google Drive / lokal'}
              </p>

              <div className="mt-2 space-y-1 rounded-xl bg-[#F4FAFF] p-2.5 text-xs text-[#0A2540] ring-1 ring-sky-100">
                <p className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#52667A]">
                    {isEnglish ? 'Last Backup:' : 'Cadangan Terakhir:'}
                  </span>
                  <span className="font-semibold text-[#0A2540]">
                    {formatLastBackupTime(driveStatus.lastBackupTimestamp)}
                  </span>
                </p>
                {driveStatus.backupSizeLabel && (
                  <p className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#52667A]">
                      {isEnglish ? 'Backup Size:' : 'Ukuran Data:'}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[#0088CC]">
                      {driveStatus.backupSizeLabel}
                    </span>
                  </p>
                )}
                {userEmail && (
                  <p className="truncate text-[11px] text-[#52667A]">
                    {isEnglish ? 'Account:' : 'Akun:'} <span className="font-medium text-[#0A2540]">{userEmail}</span>
                  </p>
                )}
              </div>

              {/* Tombol Cadangkan Sekarang & Frekuensi */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={isBackingUpDrive}
                  onClick={() => void handleBackupNow()}
                  className="btn-sk-primary inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 py-1 text-[11.5px] font-semibold text-white shadow-2xs disabled:opacity-60"
                >
                  <CloudUpload className={`h-3.5 w-3.5 ${isBackingUpDrive ? 'animate-bounce' : ''}`} aria-hidden="true" />
                  <span>
                    {isBackingUpDrive
                      ? isEnglish
                        ? 'Backing Up...'
                        : 'Mencadangkan...'
                      : isEnglish
                        ? 'Backup Now'
                        : 'Cadangkan Sekarang'}
                  </span>
                </button>

                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-semibold text-[#52667A]">
                    {isEnglish ? 'Frequency:' : 'Frekuensi:'}
                  </span>
                  <select
                    value={driveStatus.frequency}
                    onChange={(e) => handleChangeBackupFrequency(e.target.value as BackupFrequency)}
                    className="rounded-lg border border-sky-200 bg-[#F4FAFF] px-2 py-1 text-[11px] font-semibold text-[#0A2540] focus:border-[#00B4F0] focus:outline-none"
                  >
                    <option value="manual">{isEnglish ? 'Manual' : 'Manual'}</option>
                    <option value="daily">{isEnglish ? 'Daily' : 'Harian'}</option>
                    <option value="weekly">{isEnglish ? 'Weekly' : 'Mingguan'}</option>
                  </select>
                </div>
              </div>

              {driveFeedback && (
                <p className="mt-2 text-[11px] font-medium text-[#0088CC]" role="status">
                  {driveFeedback}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* d. Bantuan, Info & Legal */}
      <section aria-label={isEnglish ? 'Help, Info & Legal' : 'Bantuan, Info & Legal'}>
        <h2 className="mb-2 px-1 text-[11px] font-bold tracking-wider text-[#52667A] uppercase">
          {isEnglish ? 'Help, Info & Legal' : 'Bantuan, Info & Legal'}
        </h2>
        <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-sky-100/90 bg-white shadow-2xs">
          <button
            type="button"
            onClick={() => onOpenTopic('help')}
            className="flex min-h-[54px] w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-sky-50/50"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0088CC]">
                <HelpCircle className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-[#0A2540]">
                  {isEnglish ? 'Help Center' : 'Pusat Bantuan'}
                </p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-[#52667A]">
                  {isEnglish
                    ? 'Guides for messaging, calls, groups, & account approval'
                    : 'Panduan penggunaan pesan, panggilan, grup, & persetujuan akun'}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onOpenTopic('feedback')}
            className="flex min-h-[54px] w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-sky-50/50"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-100/80 text-violet-700">
                <MessageSquarePlus className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-[#0A2540]">
                  {isEnglish ? 'Send Feedback' : 'Kirim Masukan'}
                </p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-[#52667A]">
                  {isEnglish
                    ? 'Report a bug or suggest a new feature'
                    : 'Laporkan bug atau kirim saran fitur baru'}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onOpenTopic('policy')}
            className="flex min-h-[54px] w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-sky-50/50"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100/80 text-emerald-700">
                <Lock className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-[#0A2540]">
                  {isEnglish
                    ? 'Privacy Policy & Terms of Service'
                    : 'Kebijakan Privasi & Ketentuan Layanan'}
                </p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-[#52667A]">
                  {isEnglish
                    ? 'Data protection & SMessaging service guidelines'
                    : 'Perlindungan data & aturan penggunaan layanan SMessaging'}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onOpenTopic('about')}
            className="flex min-h-[54px] w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-sky-50/50"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-[#0A2540]">
                <Info className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-[#0A2540]">
                  {isEnglish ? 'App Info & Licenses' : 'Info Aplikasi & Lisensi'}
                </p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-[#52667A]">
                  {isEnglish
                    ? 'Version 1.1 (Build 2), app profile, & open-source licenses'
                    : 'Versi 1.1 (Build 2), profil aplikasi, & lisensi open-source'}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* e. Akun & Data */}
      <section aria-label={isEnglish ? 'Account & Data' : 'Akun & Data'}>
        <h2 className="mb-2 px-1 text-[11px] font-bold tracking-wider text-[#52667A] uppercase">
          {isEnglish ? 'Account & Data' : 'Akun & Data'}
        </h2>
        <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-sky-100/90 bg-white shadow-2xs">
          <button
            type="button"
            onClick={handlePruneCache}
            className="flex min-h-[54px] w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-slate-50"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-[#52667A]">
                <RotateCcw className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-[#0A2540]">
                  {isEnglish ? 'Refresh Local Storage' : 'Segarkan Penyimpanan Lokal'}
                </p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-[#52667A]">
                  {isEnglish
                    ? 'Refresh device conversation data & prune temporary cache'
                    : 'Segarkan data percakapan & bersihkan cache temporer'}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          </button>

          {cacheFeedback && (
            <div className="bg-sky-50 px-4 py-2 text-xs font-medium text-[#0088CC]">
              {cacheFeedback}
            </div>
          )}

          <button
            type="button"
            onClick={onRequestLogout}
            className="flex min-h-[54px] w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-rose-50/70"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100/80 text-rose-600">
                <LogOut className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-rose-700">
                  {isEnglish ? 'Sign Out' : 'Keluar Akun'}
                </p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-rose-500">
                  {isEnglish
                    ? 'Sign out of your session on this device'
                    : 'Keluar dari sesi Anda di perangkat ini'}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Footer resmi dengan logo */}
      <footer className="flex flex-col items-center justify-center gap-1.5 pt-3 pb-1 text-center">
        {includeBrandMarkInFooter && (
          <BrandMark size="xs" className="ring-sky-200/50" />
        )}
        <p className="text-[11px] font-medium text-[#52667A]/80 tabular-nums">
          SMessaging · PT Media Samudera Kepri · v1.1 (Build 2)
        </p>
      </footer>
    </div>
  );
}

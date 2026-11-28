import {
  ArrowLeft,
  Bell,
  Check,
  ChevronRight,
  Eye,
  Gauge,
  LogOut,
  RotateCcw,
  Save,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { UserAppPreferences, UserProfile } from '../types/messaging';
import { Avatar } from './Avatar';
import { BrandWordmark } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileSettingsDrawerProps {
  open: boolean;
  profile: UserProfile;
  preferences: UserAppPreferences;
  onClose: () => void;
  onUpdateProfile: (displayName: string, bio: string) => void;
  onUpdatePreferences: (next: UserAppPreferences) => void;
  onOpenAdmin?: () => void;
  onRequestResetData: () => void;
  onRequestLogout: () => void;
}

export function ProfileSettingsDrawer({
  open,
  profile,
  preferences,
  onClose,
  onUpdateProfile,
  onUpdatePreferences,
  onOpenAdmin,
  onRequestResetData,
  onRequestLogout,
}: ProfileSettingsDrawerProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [profileSaved, setProfileSaved] = useState(false);

  const profileTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setDisplayName(profile.displayName);
    setBio(profile.bio);
    setProfileSaved(false);
  }, [open, profile]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      if (profileTimerRef.current !== null) {
        window.clearTimeout(profileTimerRef.current);
        profileTimerRef.current = null;
      }
    };
  }, [open, onClose]);

  if (!open) return null;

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

  const togglePreference = (key: keyof UserAppPreferences) => {
    onUpdatePreferences({
      ...preferences,
      [key]: !preferences[key],
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-drawer-title"
      className="fixed inset-0 z-40 flex justify-end bg-slate-900/45 backdrop-blur-[1px]"
    >
      <div className="sk-screen-enter flex h-full w-full flex-col overflow-x-hidden bg-white shadow-2xl md:max-w-md md:border-l md:border-slate-200">
        <header className="flex items-center justify-between bg-[#083B6B] px-4 py-3.5 text-white sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              aria-label="Kembali"
              className="flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/10"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <h2
              id="settings-drawer-title"
              className="text-base font-bold text-white"
            >
              Profil & Pengaturan
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan"
            className="hidden h-9 w-9 items-center justify-center rounded-full text-sky-100 hover:bg-white/10 hover:text-white md:flex"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="custom-scrollbar flex-1 divide-y divide-slate-100 overflow-y-auto bg-white">
          <section className="flex items-center gap-3.5 px-5 py-4 sm:px-6">
            <Avatar
              name={profile.displayName}
              colorClass={profile.avatarColor}
              photoUrl={profile.photoURL}
              size="lg"
              isOnline={preferences.showOnlineStatus}
              showPresence={preferences.showOnlineStatus}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-bold text-slate-900">
                {profile.displayName}
              </p>
              <p className="mt-0.5 truncate text-xs font-medium text-[#0B4F8A]">
                {profile.email ?? profile.phoneNumber ?? 'Anggota Terverifikasi'}
              </p>
              {profile.email && profile.phoneNumber && (
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {profile.phoneNumber}
                </p>
              )}
              <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-500">
                {profile.bio || 'Belum ada bio singkat'}
              </p>
            </div>
          </section>

          <PWAInstallButton variant="card" />

          <form onSubmit={handleSaveProfile} className="space-y-3.5 px-5 py-5 sm:px-6">
            <div className="flex items-center gap-2.5 text-sm font-bold text-[#083B6B]">
              <User className="h-4.5 w-4.5 text-[#0B4F8A]" aria-hidden="true" />
              <span>Identitas Profil</span>
            </div>

            <div>
              <label
                htmlFor="settings-display-name"
                className="block text-xs font-semibold text-slate-600"
              >
                Nama Tampilan
              </label>
              <input
                id="settings-display-name"
                type="text"
                maxLength={60}
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#0B4F8A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B4F8A]/15"
              />
            </div>

            <div>
              <label
                htmlFor="settings-bio"
                className="block text-xs font-semibold text-slate-600"
              >
                Bio Singkat
              </label>
              <textarea
                id="settings-bio"
                rows={2}
                maxLength={160}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="mt-1 w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-[#0B4F8A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B4F8A]/15"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <button
                type="submit"
                disabled={!displayName.trim()}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#0B4F8A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#083B6B] disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Simpan Profil</span>
              </button>

              {profileSaved && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488]">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Tersimpan
                </span>
              )}
            </div>
          </form>

          <section aria-label="Pengaturan aplikasi pesan" className="space-y-3 px-5 py-5 sm:px-6">
            <h3 className="text-sm font-bold text-[#083B6B]">
              Preferensi Pesan & Panggilan
            </h3>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3">
                <div className="flex min-w-0 items-start gap-3">
                  <Bell className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#0B4F8A]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      Notifikasi & Suara
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                      Putar nada dering panggilan masuk dan suara pesan baru
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.notificationsAndSound}
                  aria-label="Notifikasi dan suara pesan atau panggilan"
                  onClick={() => togglePreference('notificationsAndSound')}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#0B4F8A]/30 ${
                    preferences.notificationsAndSound ? 'bg-[#0D9488]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                      preferences.notificationsAndSound ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3">
                <div className="flex min-w-0 items-start gap-3">
                  <Eye className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#0B4F8A]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      Privasi & Kehadiran
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                      Tampilkan status online dan waktu terakhir dilihat ke anggota lain
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.showOnlineStatus}
                  aria-label="Tampilkan status online dan terakhir dilihat"
                  onClick={() => togglePreference('showOnlineStatus')}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#0B4F8A]/30 ${
                    preferences.showOnlineStatus ? 'bg-[#0D9488]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                      preferences.showOnlineStatus ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3">
                <div className="flex min-w-0 items-start gap-3">
                  <Gauge className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#0B4F8A]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      Kualitas Media & Hemat Data
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                      Gunakan resolusi hemat data untuk panggilan video dan lampiran foto
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.dataSaverMode}
                  aria-label="Mode hemat data untuk panggilan video dan lampiran"
                  onClick={() => togglePreference('dataSaverMode')}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#0B4F8A]/30 ${
                    preferences.dataSaverMode ? 'bg-[#0D9488]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                      preferences.dataSaverMode ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            </div>
          </section>

          <section className="divide-y divide-slate-100">
            {profile.role === 'admin' && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="flex min-h-[56px] w-full items-center justify-between px-5 py-3 text-left transition-colors hover:bg-sky-50/60 sm:px-6"
              >
                <span className="flex items-center gap-3.5">
                  <ShieldCheck className="h-4.5 w-4.5 text-[#083B6B]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-[#083B6B]">
                      Panel Admin Redaksi
                    </p>
                    <p className="text-xs text-slate-500">
                      Persetujuan anggota baru, pengaturan sistem, & diagnostik
                    </p>
                  </div>
                </span>
                <ChevronRight className="h-4 w-4 text-[#083B6B]" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={onRequestResetData}
              className="flex min-h-[56px] w-full items-center justify-between px-5 py-3 text-left transition-colors hover:bg-slate-50 sm:px-6"
            >
              <span className="flex items-center gap-3.5">
                <RotateCcw className="h-4.5 w-4.5 text-slate-500" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    Reset Cache Lokal
                  </p>
                  <p className="text-xs text-slate-500">
                    Segarkan data percakapan lokal tanpa keluar akun
                  </p>
                </div>
              </span>
              <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onRequestLogout}
              className="flex min-h-[56px] w-full items-center justify-between px-5 py-3 text-left transition-colors hover:bg-rose-50/70 sm:px-6"
            >
              <span className="flex items-center gap-3.5">
                <LogOut className="h-4.5 w-4.5 text-rose-600" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-rose-700">Keluar Akun</p>
                  <p className="text-xs text-rose-500">
                    Keluar dari sesi Anda di perangkat ini
                  </p>
                </div>
              </span>
              <ChevronRight className="h-4 w-4 text-rose-400" aria-hidden="true" />
            </button>
          </section>

          <section
            aria-label="Tentang Aplikasi samuderakepri"
            className="bg-slate-50/80 px-5 py-5 text-center sm:px-6"
          >
            <BrandWordmark size="md" />
            <p className="mt-1 text-xs font-medium text-slate-600">
              Oleh PT Media Samudera Kepri
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Aplikasi komunikasi real-time
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

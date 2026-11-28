import {
  ArrowLeft,
  Check,
  ChevronRight,
  Flame,
  LogOut,
  Map,
  RotateCcw,
  Save,
  ShieldCheck,
  User,
  Wifi,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  auth,
  firebaseConfig,
  isFirebaseConfigured,
  missingFirebaseEnvVars,
} from '../lib/firebase';
import type { NetworkState, ServerConfig, UserProfile } from '../types/messaging';
import { Avatar } from './Avatar';
import { BrandWordmark } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileSettingsDrawerProps {
  open: boolean;
  profile: UserProfile;
  networkState: NetworkState;
  serverConfig: ServerConfig;
  onClose: () => void;
  onUpdateProfile: (displayName: string, bio: string) => void;
  onUpdateServerConfig: (next: ServerConfig) => void;
  onChangeNetworkState: (next: NetworkState) => void;
  onOpenRoadmap: () => void;
  onOpenAdmin?: () => void;
  onRequestResetData: () => void;
  onRequestLogout: () => void;
}

export function ProfileSettingsDrawer({
  open,
  profile,
  networkState,
  serverConfig,
  onClose,
  onUpdateProfile,
  onUpdateServerConfig,
  onChangeNetworkState,
  onOpenRoadmap,
  onOpenAdmin,
  onRequestResetData,
  onRequestLogout,
}: ProfileSettingsDrawerProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [mode, setMode] = useState<ServerConfig['mode']>(serverConfig.mode);

  const [profileSaved, setProfileSaved] = useState(false);
  const [configNotice, setConfigNotice] = useState<string | null>(null);

  const profileTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setDisplayName(profile.displayName);
    setBio(profile.bio);
    setMode(serverConfig.mode);
    setProfileSaved(false);
    setConfigNotice(null);
  }, [open, profile, serverConfig]);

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

  const handleSwitchMode = (nextMode: ServerConfig['mode']) => {
    setConfigNotice(null);
    if (nextMode === 'firebase' && !isFirebaseConfigured) {
      setConfigNotice(
        `Isi variabel ${missingFirebaseEnvVars.join(', ')} di .env.local terlebih dahulu untuk mengaktifkan Cloud Firestore.`
      );
      return;
    }
    if (nextMode === 'firebase' && !auth?.currentUser) {
      setConfigNotice(
        'Anda sedang berada di sesi Pratinjau Lokal tanpa token Firebase Auth. Klik "Keluar Akun" di bawah lalu masuk menggunakan Email dan Kata Sandi.'
      );
      return;
    }
    setMode(nextMode);
    onUpdateServerConfig({
      mode: nextMode,
      firebaseProjectId: firebaseConfig.projectId || serverConfig.firebaseProjectId,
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
              isOnline
              showPresence
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-bold text-slate-900">
                {profile.displayName}
              </p>
              <p className="mt-0.5 truncate text-xs font-medium text-[#0B4F8A]">
                {profile.email ?? profile.phoneNumber ?? `UID: ${profile.id}`}
              </p>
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

          <section className="space-y-3 px-5 py-5 sm:px-6">
            <div className="flex items-center gap-2.5 text-sm font-bold text-[#083B6B]">
              <Wifi className="h-4.5 w-4.5 text-[#0D9488]" aria-hidden="true" />
              <div>
                <span>Uji Coba Kondisi Jaringan</span>
                <p className="text-xs font-normal text-slate-500">
                  Simulasikan kondisi offline untuk menguji antrean keluar pesan
                </p>
              </div>
            </div>

            <div
              role="group"
              aria-label="Pilih status jaringan uji coba"
              className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1"
            >
              {(
                [
                  { value: 'online', label: 'Terhubung' },
                  { value: 'reconnecting', label: 'Ulang' },
                  { value: 'offline', label: 'Offline' },
                ] as const
              ).map((item) => {
                const active = networkState === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => onChangeNetworkState(item.value)}
                    aria-pressed={active}
                    className={`min-h-[38px] rounded-lg px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#0B4F8A] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-3.5 px-5 py-5 sm:px-6">
            <div className="flex items-center gap-2.5 text-sm font-bold text-[#083B6B]">
              <Flame className="h-4.5 w-4.5 text-amber-600" aria-hidden="true" />
              <span>Integrasi Firebase</span>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => handleSwitchMode('firebase')}
                aria-pressed={mode === 'firebase'}
                className={`min-h-[38px] rounded-lg px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'firebase'
                    ? 'bg-[#0B4F8A] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cloud Firestore
              </button>
              <button
                type="button"
                onClick={() => handleSwitchMode('simulasi_lokal')}
                aria-pressed={mode === 'simulasi_lokal'}
                className={`min-h-[38px] rounded-lg px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'simulasi_lokal'
                    ? 'bg-[#0B4F8A] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Simulasi Lokal
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 space-y-1">
              <p>
                <span className="font-semibold text-slate-800">Project ID:</span>{' '}
                <code className="font-mono">
                  {isFirebaseConfigured ? firebaseConfig.projectId : 'Belum dikonfigurasi (.env.local)'}
                </code>
              </p>
              <p>
                <span className="font-semibold text-slate-800">UID Pengirim:</span>{' '}
                <code className="font-mono">{profile.id}</code>
              </p>
            </div>

            {configNotice && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                {configNotice}
              </p>
            )}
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
                      Persetujuan anggota baru, kelola role, & pengaturan lanjutan
                    </p>
                  </div>
                </span>
                <ChevronRight className="h-4 w-4 text-[#083B6B]" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onOpenRoadmap}
              className="flex min-h-[56px] w-full items-center justify-between px-5 py-3 text-left transition-colors hover:bg-slate-50 sm:px-6"
            >
              <span className="flex items-center gap-3.5">
                <Map className="h-4.5 w-4.5 text-[#0B4F8A]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    Panduan Deploy Firebase
                  </p>
                  <p className="text-xs text-slate-500">
                    firebase.json, firestore.rules, dan skema Cloud Firestore
                  </p>
                </div>
              </span>
              <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </button>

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
                    Akhiri sesi Firebase Auth di perangkat ini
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
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              Aplikasi komunikasi real-time berbasis Firebase Authentication, Cloud Firestore, dan Firebase Hosting.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

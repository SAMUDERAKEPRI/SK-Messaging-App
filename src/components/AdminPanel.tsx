import {
  CheckCircle2,
  Clock,
  Flame,
  Lock,
  Mail,
  Map,
  Phone,
  RefreshCw,
  Search,
  Server,
  Settings2,
  ShieldCheck,
  ShieldOff,
  UserCheck,
  UserX,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  auth,
  firebaseConfig,
  isFirebaseConfigured,
  missingFirebaseEnvVars,
} from '../lib/firebase';
import {
  subscribeAllUsersForAdmin,
  updateAppGlobalConfig,
  updateUserRoleAndStatus,
  type AdminUserRecord,
} from '../services/adminService';
import type {
  AppGlobalConfig,
  ConnectionMode,
  NetworkState,
  ServerConfig,
  UserAccountStatus,
  UserProfile,
  UserRole,
} from '../types/messaging';
import { Avatar } from './Avatar';

interface AdminPanelProps {
  open: boolean;
  profile: UserProfile;
  connectionMode: ConnectionMode;
  networkState: NetworkState;
  serverConfig: ServerConfig;
  appConfig: AppGlobalConfig;
  demoUsers?: AdminUserRecord[];
  onDemoUpdateUser?: (
    uid: string,
    updates: { role: UserRole; status: UserAccountStatus }
  ) => void;
  onDemoUpdateConfig?: (next: AppGlobalConfig) => void;
  onUpdateServerConfig: (next: ServerConfig) => void;
  onChangeNetworkState: (next: NetworkState) => void;
  onOpenRoadmap: () => void;
  onClose: () => void;
}

type AdminTab = 'members' | 'settings' | 'diagnostics';

export function AdminPanel({
  open,
  profile,
  connectionMode,
  networkState,
  serverConfig,
  appConfig,
  demoUsers,
  onDemoUpdateUser,
  onDemoUpdateConfig,
  onUpdateServerConfig,
  onChangeNetworkState,
  onOpenRoadmap,
  onClose,
}: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('members');
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [savingConfig, setSavingConfig] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!open || profile.role !== 'admin' || profile.status !== 'active') return;
    setFeedback(null);

    if (connectionMode !== 'firebase') {
      if (isFirebaseConfigured) {
        setUsers([]);
        return;
      }
      setUsers(demoUsers ?? []);
      return;
    }

    const currentFbUser = auth?.currentUser;
    if (!currentFbUser || currentFbUser.uid !== profile.id) return;

    let cancelled = false;
    let unsubscribe: (() => void) | null = null;

    void (async () => {
      try {
        const tokenResult = await currentFbUser.getIdTokenResult();
        if (currentFbUser.emailVerified && tokenResult.claims?.email_verified !== true) {
          await currentFbUser.getIdToken(true);
        }
      } catch {
        // Lanjutkan dengan token aktif bila offline/error sementara.
      }
      if (cancelled) return;
      unsubscribe = subscribeAllUsersForAdmin(
        (list) => setUsers(list),
        (err) => setFeedback({ type: 'error', message: err.message })
      );
    })();

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [open, profile.id, profile.role, profile.status, connectionMode, demoUsers]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const pendingUsers = useMemo(
    () => users.filter((u) => u.status === 'pending'),
    [users]
  );

  const managedUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return users
      .filter((u) => u.status !== 'pending')
      .filter((u) => {
        if (!q) return true;
        return (
          u.displayName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.phoneNumber.toLowerCase().includes(q)
        );
      });
  }, [users, searchTerm]);

  const activeCount = useMemo(
    () => users.filter((u) => u.status === 'active').length,
    [users]
  );
  const suspendedCount = useMemo(
    () => users.filter((u) => u.status === 'suspended').length,
    [users]
  );

  if (!open || profile.role !== 'admin' || profile.status !== 'active') return null;

  const handleUpdateUser = async (
    target: AdminUserRecord,
    updates: { role: UserRole; status: UserAccountStatus },
    successText: string
  ) => {
    setFeedback(null);
    setBusyUid(target.uid);
    try {
      if (connectionMode === 'firebase') {
        await updateUserRoleAndStatus(target.uid, updates);
      } else {
        onDemoUpdateUser?.(target.uid, updates);
      }
      setFeedback({ type: 'success', message: successText });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Gagal memperbarui status anggota.',
      });
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleConfig = async (
    field: 'allowRegistration' | 'maintenanceMode',
    nextValue: boolean
  ) => {
    setFeedback(null);
    setSavingConfig(true);
    const nextAllowRegistration =
      field === 'allowRegistration' ? nextValue : appConfig.allowRegistration;
    const nextConfig: AppGlobalConfig = {
      ...appConfig,
      allowRegistration: nextAllowRegistration,
      registrationMode:
        field === 'allowRegistration'
          ? nextValue
            ? 'manual_verified'
            : 'closed'
          : appConfig.registrationMode,
      maintenanceMode:
        field === 'maintenanceMode' ? nextValue : appConfig.maintenanceMode,
      updatedAt: new Date().toISOString(),
    };

    try {
      if (connectionMode === 'firebase') {
        await updateAppGlobalConfig({
          allowRegistration: nextConfig.allowRegistration,
          registrationMode: nextConfig.registrationMode,
          maintenanceMode: nextConfig.maintenanceMode,
        });
      } else {
        onDemoUpdateConfig?.(nextConfig);
      }
      setFeedback({
        type: 'success',
        message: 'Pengaturan global berhasil disimpan ke settings/app_config.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan pengaturan aplikasi.',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-panel-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-0 backdrop-blur-[2px] sm:p-4"
    >
      <div className="flex h-full w-full flex-col overflow-hidden bg-white shadow-2xl sm:max-h-[90vh] sm:max-w-3xl sm:rounded-3xl sm:border sm:border-sky-100">
        <header className="flex items-center justify-between gap-3 bg-[#0A2540] px-5 py-4 text-white sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-[#38BDF8]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="admin-panel-title"
                className="truncate text-base font-bold text-white"
              >
                Panel Admin Pengelola
              </h2>
              <p className="truncate text-xs text-sky-100/90">
                Persetujuan anggota, hak akses, dan pengaturan global SMessaging
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel admin"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sky-100 transition-colors hover:bg-white/15 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="border-b border-sky-100 bg-[#F4FAFF] px-5 pt-3 pb-0 sm:px-6">
          <div
            role="tablist"
            aria-label="Menu Panel Admin"
            className="flex flex-wrap gap-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'members'}
              onClick={() => {
                setActiveTab('members');
                setFeedback(null);
              }}
              className={`inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors ${
                activeTab === 'members'
                  ? 'border-[#0099E5] text-[#0A2540]'
                  : 'border-transparent text-slate-600 hover:text-[#0A2540]'
              }`}
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              <span>Moderasi &amp; Anggota</span>
              {pendingUsers.length > 0 && (
                <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-amber-500 px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
                  {pendingUsers.length}
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'settings'}
              onClick={() => {
                setActiveTab('settings');
                setFeedback(null);
              }}
              className={`inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors ${
                activeTab === 'settings'
                  ? 'border-[#0099E5] text-[#0A2540]'
                  : 'border-transparent text-slate-600 hover:text-[#0A2540]'
              }`}
            >
              <Settings2 className="h-4 w-4" aria-hidden="true" />
              <span>Pengaturan Lanjutan</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'diagnostics'}
              onClick={() => {
                setActiveTab('diagnostics');
                setFeedback(null);
              }}
              className={`inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors ${
                activeTab === 'diagnostics'
                  ? 'border-[#0099E5] text-[#0A2540]'
                  : 'border-transparent text-slate-600 hover:text-[#0A2540]'
              }`}
            >
              <Server className="h-4 w-4" aria-hidden="true" />
              <span>Diagnostik & Deploy</span>
            </button>
          </div>
        </div>

        <div className="custom-scrollbar flex-1 overflow-y-auto p-5 sm:p-6">
          {feedback && (
            <div
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`mb-4 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                feedback.type === 'error'
                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{feedback.message}</span>
            </div>
          )}

          {activeTab === 'members' ? (
            <div className="space-y-6">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                  <p className="text-[11px] font-semibold text-emerald-800">
                    Anggota Aktif
                  </p>
                  <p className="mt-1 text-xl font-bold text-emerald-950 tabular-nums">
                    {activeCount}
                  </p>
                </div>
                <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3">
                  <p className="text-[11px] font-semibold text-[#0369A1]">
                    Siap E2EE
                  </p>
                  <p className="mt-1 text-xl font-bold text-[#0A2540] tabular-nums">
                    {users.filter((u) => Boolean(u.e2eePublicKey)).length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] font-semibold text-slate-600">
                    Ditangguhkan / Legacy
                  </p>
                  <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                    {suspendedCount + pendingUsers.length}
                  </p>
                </div>
              </div>

              <section aria-label="Akun Legacy Menunggu Aktivasi">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
                    <span>Akun Legacy Pending ({pendingUsers.length})</span>
                  </h3>
                </div>

                {pendingUsers.length === 0 ? (
                  <div className="mt-2.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/80 p-4 text-center text-xs text-slate-500">
                    Semua pendaftar baru aktif instan. Tidak ada akun legacy berstatus pending.
                  </div>
                ) : (
                  <ul className="mt-3 space-y-2.5">
                    {pendingUsers.map((applicant) => {
                      const isBusy = busyUid === applicant.uid;
                      return (
                        <li
                          key={applicant.uid}
                          className="flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/35 p-3.5 sm:flex-row sm:items-center"
                        >
                          <div className="flex min-w-0 items-start gap-3">
                            <Avatar
                              name={applicant.displayName}
                              colorClass={applicant.avatarColor}
                              size="sm"
                            />
                            <div className="min-w-0 space-y-0.5">
                              <p className="truncate text-sm font-bold text-slate-900">
                                {applicant.displayName}
                              </p>
                              <p className="flex items-center gap-1.5 truncate text-xs text-slate-600">
                                <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                                <span className="truncate">{applicant.email}</span>
                              </p>
                              <p className="flex items-center gap-1.5 truncate text-xs text-slate-600">
                                <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                                <span className="truncate">{applicant.phoneNumber}</span>
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleUpdateUser(
                                  applicant,
                                  { role: 'member', status: 'active' },
                                  `${applicant.displayName} disetujui sebagai anggota aktif.`
                                )
                              }
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0D9488] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0F766E] disabled:opacity-50"
                            >
                              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Setujui</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleUpdateUser(
                                  applicant,
                                  { role: 'member', status: 'suspended' },
                                  `Pendaftaran ${applicant.displayName} ditolak / dinonaktifkan.`
                                )
                              }
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50"
                            >
                              <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Tolak / Nonaktifkan</span>
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section aria-label="Daftar Seluruh Anggota">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <h3 className="text-sm font-bold text-slate-900">
                    Seluruh Anggota ({managedUsers.length})
                  </h3>

                  <div className="relative w-full sm:w-64">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <label htmlFor="admin-member-search" className="sr-only">
                      Cari anggota berdasarkan nama, email, atau nomor telepon
                    </label>
                    <input
                      id="admin-member-search"
                      type="search"
                      placeholder="Cari nama, email, telepon..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="min-h-[36px] w-full rounded-xl border border-slate-200 bg-slate-50 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0099E5] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {managedUsers.length === 0 ? (
                  <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                    Tidak ada anggota aktif atau nonaktif yang cocok dengan pencarian.
                  </div>
                ) : (
                  <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                    {managedUsers.map((member) => {
                      const isSelf = member.uid === profile.id;
                      const isBusy = busyUid === member.uid;
                      const isActive = member.status === 'active';
                      return (
                        <li
                          key={member.uid}
                          className="flex flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-center"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <Avatar
                              name={member.displayName}
                              colorClass={member.avatarColor}
                              size="sm"
                              isOnline={member.isOnline}
                              showPresence={isActive}
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-sm font-semibold text-slate-900">
                                  {member.displayName}
                                </span>
                                <span
                                  className={`inline-flex rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                    member.role === 'admin'
                                      ? 'bg-[#0099E5]/10 text-[#0A2540]'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {member.role}
                                </span>
                                <span
                                  className={`inline-flex rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                    isActive
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-rose-100 text-rose-800'
                                  }`}
                                >
                                  {isActive ? 'Aktif' : 'Nonaktif'}
                                </span>
                                {isSelf && (
                                  <span className="inline-flex rounded-md bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#0A2540]">
                                    Anda
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 flex flex-wrap items-center gap-1.5 truncate text-xs text-slate-500">
                                <span>{member.email} · {member.phoneNumber}</span>
                                {member.e2eePublicKey && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.2 text-[10px] font-semibold text-emerald-700">
                                    <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                                    <span>E2EE</span>
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            <label htmlFor={`role-select-${member.uid}`} className="sr-only">
                              Ubah role {member.displayName}
                            </label>
                            <select
                              id={`role-select-${member.uid}`}
                              disabled={isSelf || isBusy}
                              value={member.role}
                              onChange={(e) => {
                                const nextRole =
                                  e.target.value === 'admin' ? 'admin' : 'member';
                                void handleUpdateUser(
                                  member,
                                  { role: nextRole, status: member.status },
                                  `Role ${member.displayName} diubah menjadi ${nextRole}.`
                                );
                              }}
                              className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 focus:border-[#0099E5] focus:outline-none disabled:opacity-50"
                            >
                              <option value="member">Member</option>
                              <option value="admin">Admin</option>
                            </select>

                            <button
                              type="button"
                              disabled={isSelf || isBusy}
                              onClick={() => {
                                const nextStatus: UserAccountStatus = isActive
                                  ? 'suspended'
                                  : 'active';
                                void handleUpdateUser(
                                  member,
                                  { role: member.role, status: nextStatus },
                                  isActive
                                    ? `Akses ${member.displayName} dinonaktifkan.`
                                    : `Akses ${member.displayName} diaktifkan kembali.`
                                );
                              }}
                              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                                isActive
                                  ? 'border-rose-200 bg-white text-rose-700 hover:bg-rose-50'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              }`}
                            >
                              {isActive ? (
                                <>
                                  <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Nonaktifkan</span>
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Aktifkan</span>
                                </>
                              )}
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          ) : activeTab === 'settings' ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      Pendaftaran Instan Anggota Baru
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Jika dibuka, pengguna baru dapat langsung mendaftar dan aktif menggunakan obrolan serta panggilan terenkripsi. Tutup sementara untuk menghentikan spam pendaftaran baru.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={appConfig.allowRegistration}
                    aria-label="Izinkan pendaftaran anggota baru"
                    disabled={savingConfig}
                    onClick={() =>
                      void handleToggleConfig(
                        'allowRegistration',
                        !appConfig.allowRegistration
                      )
                    }
                    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#0099E5]/30 disabled:opacity-60 ${
                      appConfig.allowRegistration ? 'bg-[#0099E5]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                        appConfig.allowRegistration ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
                <p className="mt-2.5 text-xs font-semibold text-slate-700">
                  Status saat ini:{' '}
                  <span
                    className={
                      appConfig.allowRegistration ? 'text-[#0099E5]' : 'text-rose-700'
                    }
                  >
                    {appConfig.allowRegistration ? 'Pendaftaran Dibuka' : 'Pendaftaran Ditutup'}
                  </span>
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      Mode Pemeliharaan (Maintenance Mode)
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Jika diaktifkan, hanya anggota dengan role Admin yang dapat masuk dan membaca/mengirim obrolan. Anggota biasa akan melihat pemberitahuan pemeliharaan.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={appConfig.maintenanceMode}
                    aria-label="Aktifkan mode pemeliharaan"
                    disabled={savingConfig}
                    onClick={() =>
                      void handleToggleConfig(
                        'maintenanceMode',
                        !appConfig.maintenanceMode
                      )
                    }
                    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[#0099E5]/30 disabled:opacity-60 ${
                      appConfig.maintenanceMode ? 'bg-amber-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                        appConfig.maintenanceMode ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
                <p className="mt-2.5 text-xs font-semibold text-slate-700">
                  Status saat ini:{' '}
                  <span
                    className={
                      appConfig.maintenanceMode ? 'text-amber-700' : 'text-[#0D9488]'
                    }
                  >
                    {appConfig.maintenanceMode
                      ? 'Pemeliharaan Aktif (Khusus Admin)'
                      : 'Normal (Semua Anggota Aktif)'}
                  </span>
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <section className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Flame className="h-4 w-4 text-amber-500" aria-hidden="true" />
                    <h3 className="text-sm font-bold text-slate-900">
                      Integrasi Firebase & Identitas Sistem
                    </h3>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      serverConfig.mode === 'firebase'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-sky-100 text-[#0A2540]'
                    }`}
                  >
                    {serverConfig.mode === 'firebase'
                      ? 'Cloud Firestore'
                      : 'Simulasi Lokal'}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!isFirebaseConfigured}
                    onClick={() =>
                      onUpdateServerConfig({
                        ...serverConfig,
                        mode: 'firebase',
                      })
                    }
                    className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      serverConfig.mode === 'firebase'
                        ? 'border-[#0099E5] bg-[#0099E5] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Cloud Firestore
                  </button>
                  <button
                    type="button"
                    disabled={isFirebaseConfigured}
                    title={
                      isFirebaseConfigured
                        ? 'Dinonaktifkan saat Firebase produksi terhubung untuk keamanan akses'
                        : 'Gunakan simulasi lokal'
                    }
                    onClick={() => {
                      if (isFirebaseConfigured) return;
                      onUpdateServerConfig({
                        ...serverConfig,
                        mode: 'simulasi_lokal',
                      });
                    }}
                    className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      serverConfig.mode === 'simulasi_lokal'
                        ? 'border-[#0099E5] bg-[#0099E5] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {isFirebaseConfigured ? 'Simulasi Lokal (Terkunci)' : 'Simulasi Lokal'}
                  </button>
                </div>

                <dl className="mt-3.5 space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500">Project ID</dt>
                    <dd className="font-mono font-semibold text-slate-800">
                      {firebaseConfig.projectId || '(belum diisi)'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500">Database ID</dt>
                    <dd className="max-w-[60%] truncate font-mono text-[11px] text-slate-700">
                      {firebaseConfig.firestoreDatabaseId || '(default)'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500">UID Admin</dt>
                    <dd className="max-w-[60%] truncate font-mono text-[11px] text-slate-700">
                      {profile.id}
                    </dd>
                  </div>
                </dl>

                {!isFirebaseConfigured && (
                  <p className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                    Variabel wajib belum lengkap:{' '}
                    <span className="font-mono">{missingFirebaseEnvVars.join(', ')}</span>
                  </p>
                )}
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-4">
                <h3 className="text-sm font-bold text-slate-900">
                  Uji Coba Kondisi Jaringan
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Simulasikan kondisi jaringan untuk menguji antrean pengiriman pesan offline dan penyambungan ulang.
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'online', label: 'Terhubung', icon: Wifi },
                      { id: 'reconnecting', label: 'Ulang', icon: RefreshCw },
                      { id: 'offline', label: 'Offline', icon: WifiOff },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const active = networkState === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onChangeNetworkState(item.id)}
                        className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[#0099E5] bg-[#0099E5] text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Panduan Deploy & Skema Firestore
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Lihat konfigurasi <code className="font-mono">firebase.json</code>,{' '}
                      <code className="font-mono">firestore.rules</code>, dan struktur koleksi.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenRoadmap();
                    }}
                    className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-2 rounded-lg border border-[#0099E5]/25 bg-[#F4FAFF] px-3.5 py-2 text-xs font-semibold text-[#0A2540] transition-colors hover:bg-[#E0F2FE]/60"
                  >
                    <Map className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                    <span>Buka Panduan Deploy</span>
                  </button>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

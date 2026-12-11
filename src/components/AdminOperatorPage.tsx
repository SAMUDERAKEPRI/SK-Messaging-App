import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Lock,
  LogOut,
  Mail,
  MessageSquareOff,
  Phone,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { auth, firebaseConfig, isFirebaseConfigured } from '../lib/firebase';
import {
  deleteGroupAsAdmin,
  deleteUserAccountAsAdmin,
  recordAdminAuditLog,
  subscribeAdminAuditLogs,
  subscribeAllGroupsForAdmin,
  subscribeAllUsersForAdmin,
  updateAppGlobalConfig,
  updateUserRoleAndStatus,
  type AdminAuditAction,
  type AdminAuditLogRecord,
  type AdminGroupRecord,
  type AdminUserRecord,
} from '../services/adminService';
import { authService } from '../services/authService';
import type {
  AppGlobalConfig,
  AuthSession,
  UserAccountStatus,
  UserProfile,
  UserRole,
} from '../types/messaging';
import { formatFullDateTime } from '../utils/validation';
import { Avatar } from './Avatar';
import { BrandMark } from './BrandLogo';
import { ConfirmDialog } from './ConfirmDialog';

interface AdminOperatorPageProps {
  session: AuthSession | null;
  profile: UserProfile | null;
  appConfig: AppGlobalConfig;
  onAuthenticated: (session: AuthSession, profile: UserProfile) => void;
  onLogout: () => void;
  onExitAdmin: () => void;
}

type OperatorTab = 'queue' | 'accounts' | 'groups' | 'audit';
type AccountFilter = 'all' | 'active' | 'pending' | 'suspended';

const AUDIT_ACTION_LABELS: Record<
  AdminAuditAction,
  { label: string; toneClass: string }
> = {
  approve_user: {
    label: 'Setujui Akun',
    toneClass: 'bg-emerald-100 text-emerald-800',
  },
  activate_user: {
    label: 'Aktifkan Akun',
    toneClass: 'bg-emerald-100 text-emerald-800',
  },
  suspend_user: {
    label: 'Tangguhkan Akun',
    toneClass: 'bg-amber-100 text-amber-800',
  },
  change_role: {
    label: 'Ubah Peran',
    toneClass: 'bg-sky-100 text-[#0A2540]',
  },
  delete_user: {
    label: 'Hapus Akun',
    toneClass: 'bg-rose-100 text-rose-800',
  },
  delete_group: {
    label: 'Tutup Grup (PSE)',
    toneClass: 'bg-rose-100 text-rose-800',
  },
  update_config: {
    label: 'Ubah Konfigurasi',
    toneClass: 'bg-slate-100 text-slate-700',
  },
};

function isBootstrappedOperatorEmail(
  email?: string | null,
  emailVerified?: boolean
): boolean {
  if (!email || !emailVerified) return false;
  const normalized = email.trim().toLowerCase();
  return (
    normalized === 'admin@smessaging.web.id' ||
    normalized === 'ronnypaslan@gmail.com'
  );
}

export function AdminOperatorPage({
  session,
  profile,
  appConfig,
  onAuthenticated,
  onLogout,
  onExitAdmin,
}: AdminOperatorPageProps) {
  const [loginEmail, setLoginEmail] = useState('admin@smessaging.web.id');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<OperatorTab>('queue');
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [groups, setGroups] = useState<AdminGroupRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRecord[]>([]);
  const [accountSearch, setAccountSearch] = useState('');
  const [accountFilter, setAccountFilter] = useState<AccountFilter>('all');
  const [groupSearch, setGroupSearch] = useState('');

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<
    | { kind: 'delete_user'; user: AdminUserRecord }
    | { kind: 'delete_group'; group: AdminGroupRecord }
    | null
  >(null);

  const fbUser = auth?.currentUser ?? null;
  const isSignedIn = Boolean(session && profile);
  const isOperatorAuthorized = Boolean(
    isSignedIn &&
      ((profile?.role === 'admin' && profile?.status === 'active') ||
        isBootstrappedOperatorEmail(fbUser?.email, fbUser?.emailVerified))
  );

  useEffect(() => {
    if (!isOperatorAuthorized || !isFirebaseConfigured) return;

    const unsubUsers = subscribeAllUsersForAdmin(
      (list) => setUsers(list),
      (err) => setFeedback({ type: 'error', message: err.message })
    );
    const unsubGroups = subscribeAllGroupsForAdmin(
      (list) => setGroups(list),
      (err) => setFeedback({ type: 'error', message: err.message })
    );
    const unsubLogs = subscribeAdminAuditLogs(
      (list) => setAuditLogs(list),
      () => {
        // Jika indeks/koleksi log belum memiliki entri, tetap tampilkan dashboard tanpa crash.
      }
    );

    return () => {
      unsubUsers();
      unsubGroups();
      unsubLogs();
    };
  }, [isOperatorAuthorized]);

  const pendingUsers = useMemo(
    () => users.filter((u) => u.status === 'pending'),
    [users]
  );
  const activeUsersCount = useMemo(
    () => users.filter((u) => u.status === 'active').length,
    [users]
  );
  const suspendedUsersCount = useMemo(
    () => users.filter((u) => u.status === 'suspended').length,
    [users]
  );
  const onlineUsersCount = useMemo(
    () => users.filter((u) => u.status === 'active' && u.isOnline).length,
    [users]
  );

  const filteredAccounts = useMemo(() => {
    const q = accountSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (accountFilter !== 'all' && u.status !== accountFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phoneNumber.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, accountSearch, accountFilter]);

  const filteredGroups = useMemo(() => {
    const q = groupSearch.trim().toLowerCase();
    return groups.filter((g) => {
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        (g.subtitle?.toLowerCase().includes(q) ?? false) ||
        g.id.toLowerCase().includes(q)
      );
    });
  }, [groups, groupSearch]);

  const handleOperatorLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const cleanedEmail = loginEmail.trim().toLowerCase();
    if (!cleanedEmail || !loginPassword) {
      setLoginError('Masukkan email dan kata sandi akun Administrator.');
      return;
    }

    if (!isFirebaseConfigured) {
      setLoginError(
        'Konfigurasi Firebase belum aktif. Panel Operator memerlukan koneksi Cloud Firestore produksi.'
      );
      return;
    }

    setIsLoggingIn(true);
    try {
      const result = await authService.signInWithEmail(
        cleanedEmail,
        loginPassword
      );
      const currentFbUser = auth?.currentUser;
      const allowed =
        (result.profile.role === 'admin' &&
          result.profile.status === 'active') ||
        isBootstrappedOperatorEmail(
          currentFbUser?.email ?? result.profile.email,
          currentFbUser?.emailVerified
        );

      if (!allowed) {
        await authService.signOutUser(result.session);
        setLoginError(
          'Akses ditolak: akun ini tidak memiliki peran Admin aktif.'
        );
        return;
      }

      onAuthenticated(result.session, result.profile);
      setLoginPassword('');
    } catch (err) {
      setLoginError(
        err instanceof Error
          ? err.message
          : 'Gagal masuk ke Panel Operator SMessaging.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const actorUid = session?.userId || fbUser?.uid || 'admin';
  const actorName =
    profile?.displayName || fbUser?.displayName || 'Admin Operator';
  const actorEmail = profile?.email || fbUser?.email || undefined;

  const handleUpdateUser = async (
    target: AdminUserRecord,
    updates: { role: UserRole; status: UserAccountStatus },
    action: AdminAuditAction,
    successMessage: string,
    details: string
  ) => {
    setFeedback(null);
    setBusyKey(`user:${target.uid}`);
    try {
      await updateUserRoleAndStatus(target.uid, updates);
      await recordAdminAuditLog({
        actorUid,
        actorEmail,
        actorName,
        action,
        targetType: 'user',
        targetId: target.uid,
        targetLabel: target.displayName || target.email || target.uid,
        details,
      });
      setFeedback({ type: 'success', message: successMessage });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal memperbarui akun pengguna.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleConfig = async (
    field: 'allowRegistration' | 'maintenanceMode',
    nextValue: boolean
  ) => {
    setFeedback(null);
    setSavingConfig(true);
    const nextConfig = {
      allowRegistration:
        field === 'allowRegistration' ? nextValue : appConfig.allowRegistration,
      maintenanceMode:
        field === 'maintenanceMode' ? nextValue : appConfig.maintenanceMode,
    };

    try {
      await updateAppGlobalConfig(nextConfig);
      await recordAdminAuditLog({
        actorUid,
        actorEmail,
        actorName,
        action: 'update_config',
        targetType: 'config',
        targetId: 'app_config',
        targetLabel:
          field === 'allowRegistration'
            ? 'Pendaftaran Anggota Baru'
            : 'Mode Pemeliharaan',
        details: `${field} diatur ke ${nextValue ? 'AKTIF' : 'NONAKTIF'}`,
      });
      setFeedback({
        type: 'success',
        message: 'Konfigurasi global berhasil diperbarui.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan konfigurasi global.',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleConfirmDestructiveAction = async () => {
    const target = confirmTarget;
    if (!target) return;
    setConfirmTarget(null);
    setFeedback(null);

    if (target.kind === 'delete_user') {
      setBusyKey(`user:${target.user.uid}`);
      try {
        await deleteUserAccountAsAdmin(target.user.uid);
        await recordAdminAuditLog({
          actorUid,
          actorEmail,
          actorName,
          action: 'delete_user',
          targetType: 'user',
          targetId: target.user.uid,
          targetLabel:
            target.user.displayName ||
            target.user.phoneNumber ||
            target.user.uid,
          details: `Menghapus akun bermasalah (${target.user.email || target.user.phoneNumber})`,
        });
        setFeedback({
          type: 'success',
          message: `Akun ${target.user.displayName} berhasil dihapus dari direktori SMessaging.`,
        });
      } catch (err) {
        setFeedback({
          type: 'error',
          message:
            err instanceof Error ? err.message : 'Gagal menghapus akun pengguna.',
        });
      } finally {
        setBusyKey(null);
      }
      return;
    }

    setBusyKey(`group:${target.group.id}`);
    try {
      await deleteGroupAsAdmin(target.group.id);
      await recordAdminAuditLog({
        actorUid,
        actorEmail,
        actorName,
        action: 'delete_group',
        targetType: 'group',
        targetId: target.group.id,
        targetLabel: target.group.title,
        details: `Menutup dan menghapus grup (${target.group.participantCount} anggota) untuk penegakan aturan PSE.`,
      });
      setFeedback({
        type: 'success',
        message: `Grup "${target.group.title}" beserta seluruh riwayat pesannya berhasil ditutup dan dihapus.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menutup atau menghapus grup.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  if (!isSignedIn) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#F4FAFF] px-4 py-8 text-[#0A2540]">
        <div className="w-full max-w-md rounded-3xl border border-sky-100 bg-white p-6 shadow-xl sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <BrandMark size="md" />
              <div>
                <h1 className="font-display text-lg font-extrabold text-[#0A2540]">
                  Operator SMessaging
                </h1>
                <p className="text-xs text-[#52667A]">
                  Portal Administrasi &amp; Kepatuhan PSE
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-lg bg-[#0A2540] px-2.5 py-1 text-[10px] font-bold tracking-wider text-[#38BDF8] uppercase">
              <Lock className="h-3 w-3" aria-hidden="true" />
              <span>/admin</span>
            </span>
          </div>

          <div className="mt-5 rounded-2xl border border-sky-100 bg-[#F4FAFF] p-3.5 text-xs leading-relaxed text-[#52667A]">
            Halaman ini khusus operator internal PT Media Samudera Kepri. Masuk menggunakan akun administrator resmi (seperti{' '}
            <span className="font-mono font-semibold text-[#0A2540]">
              admin@smessaging.web.id
            </span>{' '}
            atau akun berstatus Admin).
          </div>

          {loginError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleOperatorLogin(e)} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="admin-login-email"
                className="block text-xs font-bold text-[#0A2540]"
              >
                Email Administrator
              </label>
              <input
                id="admin-login-email"
                type="email"
                required
                autoComplete="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="admin@smessaging.web.id"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-sky-200 bg-[#F4FAFF]/60 px-3.5 text-sm text-[#0A2540] focus:border-[#0099E5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0099E5]/20"
              />
            </div>

            <div>
              <label
                htmlFor="admin-login-password"
                className="block text-xs font-bold text-[#0A2540]"
              >
                Kata Sandi
              </label>
              <div className="relative mt-1.5">
                <input
                  id="admin-login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Masukkan kata sandi administrator"
                  className="min-h-[44px] w-full rounded-xl border border-sky-200 bg-[#F4FAFF]/60 pr-11 pl-3.5 text-sm text-[#0A2540] focus:border-[#0099E5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0099E5]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-sky-50"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoggingIn}
              className="btn-sk-primary flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white shadow-sm disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>
                {isLoggingIn ? 'Memverifikasi Akses...' : 'Masuk Dashboard Operator'}
              </span>
            </button>
          </form>

          <div className="mt-5 border-t border-slate-100 pt-4 text-center">
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0088CC] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kembali ke Aplikasi Utama SMessaging</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isOperatorAuthorized) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#F4FAFF] px-4 py-8 text-[#0A2540]">
        <div className="w-full max-w-md rounded-3xl border border-rose-200 bg-white p-6 text-center shadow-xl sm:p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
            <ShieldAlert className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-lg font-extrabold text-[#0A2540]">
            Akses Terbatas Khusus Operator
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#52667A]">
            Akun yang sedang aktif (
            <span className="font-semibold text-[#0A2540]">
              {profile?.email || profile?.displayName}
            </span>
            ) tidak memiliki hak akses Administrator aktif.
          </p>

          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onLogout}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#0A2540] px-4 text-xs font-bold text-white hover:bg-[#11365c]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Keluar &amp; Masuk dengan Akun Admin</span>
            </button>
            <button
              type="button"
              onClick={onExitAdmin}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-sky-200 bg-white px-4 text-xs font-semibold text-[#0A2540] hover:bg-sky-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Kembali ke Aplikasi SMessaging</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#F4FAFF] text-[#0A2540]">
      {/* Header Operator */}
      <header className="sticky top-0 z-30 border-b border-sky-900/20 bg-[#0A2540] text-white shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#38BDF8]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate font-display text-base font-extrabold text-white sm:text-lg">
                  Panel Admin Operator SMessaging
                </h1>
                <span className="hidden rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300 sm:inline-flex">
                  {firebaseConfig.projectId || 'Live'}
                </span>
              </div>
              <p className="truncate text-xs text-sky-200/90">
                Operator: {actorName} {actorEmail ? `(${actorEmail})` : ''}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Aplikasi Chat</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-rose-500/90 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-600"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6 sm:py-6">
        {/* Ringkasan Statistik */}
        <section
          aria-label="Ringkasan statistik platform"
          className="grid grid-cols-2 gap-3 sm:grid-cols-4"
        >
          <div className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs">
            <p className="text-[11px] font-bold tracking-wide text-[#52667A] uppercase">
              Total Pengguna
            </p>
            <p className="mt-1 text-2xl font-extrabold text-[#0A2540] tabular-nums">
              {users.length}
            </p>
            <p className="mt-0.5 text-[11px] text-emerald-700">
              {activeUsersCount} aktif · {onlineUsersCount} online
            </p>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-2xs">
            <p className="text-[11px] font-bold tracking-wide text-amber-800 uppercase">
              Antrean Persetujuan
            </p>
            <p className="mt-1 text-2xl font-extrabold text-amber-950 tabular-nums">
              {pendingUsers.length}
            </p>
            <p className="mt-0.5 text-[11px] text-amber-800">
              Menunggu verifikasi operator
            </p>
          </div>

          <div className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs">
            <p className="text-[11px] font-bold tracking-wide text-[#52667A] uppercase">
              Grup Aktif
            </p>
            <p className="mt-1 text-2xl font-extrabold text-[#0A2540] tabular-nums">
              {groups.length}
            </p>
            <p className="mt-0.5 text-[11px] text-[#52667A]">
              Pemantauan kepatuhan PSE
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-[11px] font-bold tracking-wide text-[#52667A] uppercase">
              Ditangguhkan
            </p>
            <p className="mt-1 text-2xl font-extrabold text-rose-700 tabular-nums">
              {suspendedUsersCount}
            </p>
            <p className="mt-0.5 text-[11px] text-[#52667A]">
              {auditLogs.length} catatan audit terbaru
            </p>
          </div>
        </section>

        {/* Tab Navigasi Operator */}
        <div
          role="tablist"
          aria-label="Navigasi Panel Operator"
          className="flex gap-1.5 overflow-x-auto rounded-2xl border border-sky-100 bg-white p-1.5 shadow-2xs"
        >
          {(
            [
              {
                id: 'queue' as const,
                label: 'Antrean Persetujuan',
                icon: Clock,
                badge: pendingUsers.length,
              },
              {
                id: 'accounts' as const,
                label: 'Semua Akun',
                icon: Users,
                badge: users.length,
              },
              {
                id: 'groups' as const,
                label: 'Grup & Aktivitas',
                icon: Activity,
                badge: groups.length,
              },
              {
                id: 'audit' as const,
                label: 'Audit Log & Sistem',
                icon: FileText,
                badge: auditLogs.length,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveTab(tab.id);
                  setFeedback(null);
                }}
                className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-[#0A2540] text-white shadow-xs'
                    : 'text-[#52667A] hover:bg-sky-50 hover:text-[#0A2540]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{tab.label}</span>
                {tab.badge > 0 && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      tab.id === 'queue'
                        ? 'bg-amber-500 text-white'
                        : active
                          ? 'bg-white/20 text-white'
                          : 'bg-sky-100 text-[#0A2540]'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-semibold ${
              feedback.type === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{feedback.message}</span>
          </div>
        )}

        {/* TAB 1: ANTREAN PERSETUJUAN */}
        {activeTab === 'queue' && (
          <section className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="font-display text-base font-extrabold text-[#0A2540]">
                  Antrean Persetujuan Akun Baru ({pendingUsers.length})
                </h2>
                <p className="mt-0.5 text-xs text-[#52667A]">
                  Setujui pendaftar yang tervalidasi atau tangguhkan / hapus pendaftar yang mencurigakan.
                </p>
              </div>
            </div>

            {pendingUsers.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-dashed border-sky-200 bg-[#F4FAFF]/60 p-8 text-center">
                <UserCheck className="mx-auto h-8 w-8 text-[#0099E5]" aria-hidden="true" />
                <p className="mt-2.5 text-sm font-bold text-[#0A2540]">
                  Semua Antrean Bersih
                </p>
                <p className="mt-1 text-xs text-[#52667A]">
                  Tidak ada pendaftaran pengguna baru yang menunggu persetujuan saat ini.
                </p>
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {pendingUsers.map((applicant) => {
                  const isBusy = busyKey === `user:${applicant.uid}`;
                  return (
                    <li
                      key={applicant.uid}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/40 p-4 sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <Avatar
                          name={applicant.displayName}
                          colorClass={applicant.avatarColor}
                          size="md"
                        />
                        <div className="min-w-0 space-y-1">
                          <p className="truncate text-sm font-bold text-[#0A2540]">
                            {applicant.displayName}
                          </p>
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#52667A]">
                            <span className="flex items-center gap-1 truncate">
                              <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{applicant.phoneNumber || '-'}</span>
                            </span>
                            <span className="flex items-center gap-1 truncate">
                              <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">{applicant.email || '-'}</span>
                            </span>
                          </div>
                          {applicant.createdAt && (
                            <p className="text-[11px] text-slate-500">
                              Daftar: {formatFullDateTime(Date.parse(applicant.createdAt) || Date.now())}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleUpdateUser(
                              applicant,
                              { role: 'member', status: 'active' },
                              'approve_user',
                              `${applicant.displayName} disetujui sebagai anggota aktif.`,
                              `Menyetujui pendaftar baru (${applicant.phoneNumber})`
                            )
                          }
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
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
                              'suspend_user',
                              `${applicant.displayName} ditangguhkan.`,
                              `Menolak/menangguhkan pendaftar (${applicant.phoneNumber})`
                            )
                          }
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 text-xs font-bold text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                        >
                          <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Tangguhkan</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            setConfirmTarget({ kind: 'delete_user', user: applicant })
                          }
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {/* TAB 2: PANTAU SEMUA AKUN */}
        {activeTab === 'accounts' && (
          <section className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs sm:p-6">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display text-base font-extrabold text-[#0A2540]">
                  Direktori Seluruh Akun ({filteredAccounts.length})
                </h2>
                <p className="mt-0.5 text-xs text-[#52667A]">
                  Cari berdasarkan nama, nomor telepon, email, atau UID pengguna.
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <select
                  aria-label="Filter status akun"
                  value={accountFilter}
                  onChange={(e) => setAccountFilter(e.target.value as AccountFilter)}
                  className="min-h-[38px] rounded-xl border border-sky-200 bg-[#F4FAFF] px-3 text-xs font-semibold text-[#0A2540] focus:border-[#0099E5] focus:outline-none"
                >
                  <option value="all">Semua Status ({users.length})</option>
                  <option value="active">Aktif ({activeUsersCount})</option>
                  <option value="pending">Pending ({pendingUsers.length})</option>
                  <option value="suspended">Ditangguhkan ({suspendedUsersCount})</option>
                </select>

                <div className="relative w-full sm:w-64">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={accountSearch}
                    onChange={(e) => setAccountSearch(e.target.value)}
                    placeholder="Cari nama / telepon / email..."
                    className="min-h-[38px] w-full rounded-xl border border-sky-200 bg-[#F4FAFF] pr-3 pl-9 text-xs text-[#0A2540] placeholder:text-slate-400 focus:border-[#0099E5] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {filteredAccounts.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                Tidak ada akun yang cocok dengan filter pencarian.
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-200">
                {filteredAccounts.map((member) => {
                  const isSelf = member.uid === actorUid;
                  const isBusy = busyKey === `user:${member.uid}`;
                  const isActive = member.status === 'active';
                  return (
                    <li
                      key={member.uid}
                      className="flex flex-col justify-between gap-3 p-4 lg:flex-row lg:items-center"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <Avatar
                          name={member.displayName}
                          colorClass={member.avatarColor}
                          size="sm"
                          isOnline={member.isOnline}
                          showPresence={isActive}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-[#0A2540]">
                              {member.displayName}
                            </span>
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                member.role === 'admin'
                                  ? 'bg-[#0A2540] text-[#38BDF8]'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {member.role}
                            </span>
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                member.status === 'active'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : member.status === 'pending'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {member.status === 'active'
                                ? 'Aktif'
                                : member.status === 'pending'
                                  ? 'Menunggu'
                                  : 'Ditangguhkan'}
                            </span>
                            {member.isOnline && isActive && (
                              <span className="rounded-md bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#0088CC]">
                                Online
                              </span>
                            )}
                            {isSelf && (
                              <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#0A2540]">
                                Sesi Anda
                              </span>
                            )}
                          </div>
                          <p className="mt-1 truncate text-xs text-[#52667A]">
                            {member.phoneNumber || '-'} · {member.email || '-'}
                          </p>
                          <p className="mt-0.5 truncate font-mono text-[10px] text-slate-400">
                            UID: {member.uid}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Ubah peran ${member.displayName}`}
                          disabled={isSelf || isBusy}
                          value={member.role}
                          onChange={(e) => {
                            const nextRole: UserRole =
                              e.target.value === 'admin' ? 'admin' : 'member';
                            void handleUpdateUser(
                              member,
                              { role: nextRole, status: member.status },
                              'change_role',
                              `Peran ${member.displayName} diubah menjadi ${nextRole}.`,
                              `Peran diubah menjadi ${nextRole}`
                            );
                          }}
                          className="min-h-[36px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-[#0A2540] disabled:opacity-50"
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
                              isActive ? 'suspend_user' : 'activate_user',
                              isActive
                                ? `Akun ${member.displayName} ditangguhkan.`
                                : `Akun ${member.displayName} diaktifkan kembali.`,
                              isActive
                                ? 'Menangguhkan akses akun'
                                : 'Mengaktifkan kembali akses akun'
                            );
                          }}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors disabled:opacity-50 ${
                            isActive
                              ? 'border-amber-200 bg-white text-amber-800 hover:bg-amber-50'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          }`}
                        >
                          {isActive ? (
                            <>
                              <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Tangguhkan</span>
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Aktifkan</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={isSelf || isBusy}
                          onClick={() =>
                            setConfirmTarget({ kind: 'delete_user', user: member })
                          }
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Hapus Akun</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {/* TAB 3: PANTAU GRUP & AKTIVITAS */}
        {activeTab === 'groups' && (
          <section className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs sm:p-6">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display text-base font-extrabold text-[#0A2540]">
                  Pemantauan Grup Obrolan ({filteredGroups.length})
                </h2>
                <p className="mt-0.5 text-xs text-[#52667A]">
                  Pantau grup aktif dan tutup grup yang melanggar ketentuan layanan maupun kepatuhan PSE.
                </p>
              </div>

              <div className="relative w-full sm:w-64">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={groupSearch}
                  onChange={(e) => setGroupSearch(e.target.value)}
                  placeholder="Cari nama atau ID grup..."
                  className="min-h-[38px] w-full rounded-xl border border-sky-200 bg-[#F4FAFF] pr-3 pl-9 text-xs text-[#0A2540] placeholder:text-slate-400 focus:border-[#0099E5] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {filteredGroups.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                Belum ada grup aktif yang cocok dengan pencarian.
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-200">
                {filteredGroups.map((group) => {
                  const isBusy = busyKey === `group:${group.id}`;
                  return (
                    <li
                      key={group.id}
                      className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0099E5]">
                          <Users className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-bold text-[#0A2540]">
                              {group.title}
                            </p>
                            <span className="rounded-md bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-[#0A2540] tabular-nums">
                              {group.participantCount} anggota
                            </span>
                          </div>
                          {group.lastMessageText && (
                            <p className="mt-1 line-clamp-1 text-xs text-[#52667A]">
                              Aktivitas terakhir: {group.lastMessageText}
                            </p>
                          )}
                          <p className="mt-0.5 truncate font-mono text-[10px] text-slate-400">
                            ID: {group.id}
                            {group.lastMessageAt
                              ? ` · Diperbarui ${formatFullDateTime(Date.parse(group.lastMessageAt) || Date.now())}`
                              : ''}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          setConfirmTarget({ kind: 'delete_group', group })
                        }
                        className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                      >
                        <MessageSquareOff className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Tutup &amp; Hapus Grup</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {/* TAB 4: AUDIT LOG & SISTEM */}
        {activeTab === 'audit' && (
          <div className="grid gap-5 lg:grid-cols-12">
            <section className="space-y-4 rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs sm:p-6 lg:col-span-5">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Settings2 className="h-4.5 w-4.5 text-[#0099E5]" aria-hidden="true" />
                <h2 className="font-display text-base font-extrabold text-[#0A2540]">
                  Kontrol Operasional Global
                </h2>
              </div>

              <div className="rounded-xl border border-sky-100 bg-[#F4FAFF]/70 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[#0A2540]">
                      Pendaftaran Anggota Baru
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#52667A]">
                      Membuka atau menutup formulir pendaftaran pengguna baru dari aplikasi.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={appConfig.allowRegistration}
                    disabled={savingConfig}
                    onClick={() =>
                      void handleToggleConfig(
                        'allowRegistration',
                        !appConfig.allowRegistration
                      )
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors disabled:opacity-60 ${
                      appConfig.allowRegistration ? 'bg-[#0099E5]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                        appConfig.allowRegistration ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-sky-100 bg-[#F4FAFF]/70 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[#0A2540]">
                      Mode Pemeliharaan (Maintenance)
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#52667A]">
                      Saat aktif, hanya Administrator yang dapat mengakses ruang obrolan dan panggilan.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={appConfig.maintenanceMode}
                    disabled={savingConfig}
                    onClick={() =>
                      void handleToggleConfig(
                        'maintenanceMode',
                        !appConfig.maintenanceMode
                      )
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors disabled:opacity-60 ${
                      appConfig.maintenanceMode ? 'bg-amber-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                        appConfig.maintenanceMode ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs sm:p-6 lg:col-span-7">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <FileText className="h-4.5 w-4.5 text-[#0099E5]" aria-hidden="true" />
                  <h2 className="font-display text-base font-extrabold text-[#0A2540]">
                    Riwayat Audit Log Operator ({auditLogs.length})
                  </h2>
                </div>
              </div>

              {auditLogs.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  Belum ada catatan audit tindakan operator yang terekam.
                </div>
              ) : (
                <ul className="mt-4 max-h-[460px] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                  {auditLogs.map((entry) => {
                    const badge = AUDIT_ACTION_LABELS[entry.action];
                    return (
                      <li key={entry.id} className="space-y-1 p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${badge.toneClass}`}
                          >
                            {badge.label}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {entry.createdAt
                              ? formatFullDateTime(Date.parse(entry.createdAt) || Date.now())
                              : 'Baru saja'}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-[#0A2540]">
                          Target: {entry.targetLabel}
                        </p>
                        {entry.details && (
                          <p className="text-xs text-[#52667A]">{entry.details}</p>
                        )}
                        <p className="text-[11px] text-slate-400">
                          Oleh: {entry.actorName}
                          {entry.actorEmail ? ` (${entry.actorEmail})` : ''}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        )}
      </main>

      <ConfirmDialog
        open={confirmTarget !== null}
        title={
          confirmTarget?.kind === 'delete_group'
            ? `Tutup & Hapus Grup "${confirmTarget.group.title}"?`
            : `Hapus Akun "${confirmTarget?.user.displayName ?? ''}"?`
        }
        description={
          confirmTarget?.kind === 'delete_group'
            ? 'Grup ini beserta seluruh pesan dan indikator di dalamnya akan dihapus permanen untuk kepatuhan aturan platform.'
            : 'Dokumen profil dan subkoleksi data akun ini akan dihapus dari direktori SMessaging.'
        }
        confirmLabel={
          confirmTarget?.kind === 'delete_group'
            ? 'Ya, Hapus Grup'
            : 'Ya, Hapus Akun'
        }
        tone="danger"
        onConfirm={() => void handleConfirmDestructiveAction()}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}

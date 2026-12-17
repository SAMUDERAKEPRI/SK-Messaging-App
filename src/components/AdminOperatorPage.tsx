import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Bell,
  Bug,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Inbox,
  LayoutDashboard,
  Lightbulb,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageCircle,
  MessageSquareOff,
  Phone,
  Plus,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SMESSAGING_ANDROID_APK_URL } from '../config/appLinks';
import { findCountryByDialCode } from '../data/countryCodes';
import { auth, firebaseConfig, isFirebaseConfigured } from '../lib/firebase';
import {
  buildAdminCsv,
  createGlobalAnnouncement,
  DEFAULT_APP_CONFIG,
  DEFAULT_SPONSOR_CONFIG,
  deleteFeedbackAsAdmin,
  deleteGlobalAnnouncement,
  deleteGroupAsAdmin,
  deleteUserAccountAsAdmin,
  recordAdminAuditLog,
  subscribeAdminAuditLogs,
  subscribeAllAnnouncementsForAdmin,
  subscribeAllGroupsForAdmin,
  subscribeAllUsersForAdmin,
  subscribeFeedbackForAdmin,
  toggleGlobalAnnouncement,
  updateAppGlobalConfig,
  updateUserRoleAndStatus,
  type AdminAuditAction,
  type AdminAuditLogRecord,
  type AdminFeedbackRecord,
  type AdminGroupRecord,
  type AdminUserRecord,
} from '../services/adminService';
import { authService } from '../services/authService';
import { playMessageNotificationSound } from '../services/notificationSound';
import type {
  AppGlobalConfig,
  AuthSession,
  GlobalAnnouncement,
  RegistrationMode,
  SponsorConfig,
  UserAccountStatus,
  UserProfile,
  UserRole,
} from '../types/messaging';
import { useRegisterBackOverlay } from '../utils/androidBackHandler';
import { toTelUri } from '../utils/phoneUtils';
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

type OperatorSection =
  | 'overview'
  | 'queue'
  | 'accounts'
  | 'groups'
  | 'reports'
  | 'sponsor'
  | 'settings'
  | 'audit';

type AccountFilter = 'all' | 'active' | 'pending' | 'suspended';
type RoleFilter = 'all' | 'member' | 'admin';
type ReportFilter = 'all' | 'bug' | 'suggestion';
type AuditFilter = 'all' | AdminAuditAction;

const SECTION_META: Record<
  OperatorSection,
  { title: string; subtitle: string }
> = {
  overview: {
    title: 'Pusat Keamanan & Moderasi',
    subtitle: 'Pantau pendaftar baru, adopsi kunci E2EE, kontrol anti-spam registrasi, dan moderasi ekosistem.',
  },
  queue: {
    title: 'Akun Legacy (Pending)',
    subtitle: 'Kelola atau aktifkan sisa akun lama berstatus pending. Pendaftar baru saat ini aktif instan.',
  },
  accounts: {
    title: 'Direktori & Moderasi Pengguna',
    subtitle: 'Kelola peran, status akses, penangguhan anti-spam, serta status kunci publik E2EE pengguna.',
  },
  groups: {
    title: 'Pemantauan Grup',
    subtitle: 'Awasi ruang obrolan grup aktif serta tindak pelanggaran ketentuan layanan dan PSE.',
  },
  reports: {
    title: 'Laporan & Masukan Pengguna',
    subtitle: 'Tindak lanjuti laporan kendala teknis dan saran produk dari pengguna aplikasi.',
  },
  sponsor: {
    title: 'Manajemen Sponsor',
    subtitle: 'Atur teks, status tayang, dan tautan banner sponsor resmi di header Chat dan tab Kontak.',
  },
  settings: {
    title: 'Pengaturan Keamanan & Platform',
    subtitle: 'Kontrol mode registrasi instan / anti-spam, pengumuman global, rilis APK Android, dan mode pemeliharaan.',
  },
  audit: {
    title: 'Log Audit Operator',
    subtitle: 'Jejak tindakan administratif yang tercatat permanen untuk akuntabilitas operasional.',
  },
};

const AUDIT_ACTION_LABELS: Record<
  AdminAuditAction,
  { label: string; textClass: string; bgClass: string }
> = {
  approve_user: {
    label: 'Setujui Akun',
    textClass: 'text-emerald-700',
    bgClass: 'bg-emerald-50 border-emerald-200',
  },
  activate_user: {
    label: 'Aktifkan Akun',
    textClass: 'text-emerald-700',
    bgClass: 'bg-emerald-50 border-emerald-200',
  },
  suspend_user: {
    label: 'Tangguhkan Akun',
    textClass: 'text-amber-700',
    bgClass: 'bg-amber-50 border-amber-200',
  },
  change_role: {
    label: 'Ubah Peran',
    textClass: 'text-[#0077B6]',
    bgClass: 'bg-sky-50 border-sky-200',
  },
  delete_user: {
    label: 'Hapus Akun',
    textClass: 'text-rose-700',
    bgClass: 'bg-rose-50 border-rose-200',
  },
  delete_group: {
    label: 'Tutup Grup (PSE)',
    textClass: 'text-rose-700',
    bgClass: 'bg-rose-50 border-rose-200',
  },
  update_config: {
    label: 'Ubah Konfigurasi',
    textClass: 'text-slate-700',
    bgClass: 'bg-slate-50 border-slate-200',
  },
  manage_announcement: {
    label: 'Kelola Pengumuman',
    textClass: 'text-indigo-700',
    bgClass: 'bg-indigo-50 border-indigo-200',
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

function formatDateSafe(iso?: string): string {
  if (!iso) return '-';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '-';
  return formatFullDateTime(ms);
}

function triggerCsvDownload(fileName: string, csvContent: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyToClipboardSafe(value: string): Promise<boolean> {
  if (!value) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Gunakan fallback textarea bila clipboard API diblokir.
  }
  try {
    const el = document.createElement('textarea');
    el.value = value;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

function renderAccountStatusLabel(status: UserAccountStatus) {
  if (status === 'active') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
        <span>Aktif</span>
      </span>
    );
  }
  if (status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-600" aria-hidden="true" />
        <span>Menunggu</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
      <span className="h-1.5 w-1.5 rounded-full bg-rose-600" aria-hidden="true" />
      <span>Ditangguhkan</span>
    </span>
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

  const [activeSection, setActiveSection] = useState<OperatorSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [groups, setGroups] = useState<AdminGroupRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRecord[]>([]);
  const [feedbackEntries, setFeedbackEntries] = useState<AdminFeedbackRecord[]>([]);
  const [announcements, setAnnouncements] = useState<GlobalAnnouncement[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [loadingGroups, setLoadingGroups] = useState(true);
  const [loadingFeedback, setLoadingFeedback] = useState(true);
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(true);

  const [accountSearch, setAccountSearch] = useState('');
  const [accountFilter, setAccountFilter] = useState<AccountFilter>('all');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [selectedPendingUids, setSelectedPendingUids] = useState<string[]>([]);

  const [groupSearch, setGroupSearch] = useState('');
  const [reportFilter, setReportFilter] = useState<ReportFilter>('all');
  const [reportSearch, setReportSearch] = useState('');
  const [auditFilter, setAuditFilter] = useState<AuditFilter>('all');
  const [auditSearch, setAuditSearch] = useState('');

  const [inspectedUserId, setInspectedUserId] = useState<string | null>(null);
  const [inspectedGroupId, setInspectedGroupId] = useState<string | null>(null);
  const [inspectedFeedbackId, setInspectedFeedbackId] = useState<string | null>(null);
  const [copiedIdValue, setCopiedIdValue] = useState<string | null>(null);

  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() =>
    typeof window !== 'undefined' && typeof Notification !== 'undefined'
      ? Notification.permission
      : 'unsupported'
  );
  const notifBellRef = useRef<HTMLDivElement | null>(null);
  const prevPendingUidsRef = useRef<Set<string>>(new Set());
  const initialPendingLoadedRef = useRef(false);

  const [sponsorDraft, setSponsorDraft] = useState<SponsorConfig>(
    () => appConfig.sponsorConfig ?? DEFAULT_SPONSOR_CONFIG
  );
  const [apkVersionDraft, setApkVersionDraft] = useState(
    () => appConfig.apkVersionLabel ?? DEFAULT_APP_CONFIG.apkVersionLabel ?? 'v1.1 (Build 2)'
  );
  const [apkUrlDraft, setApkUrlDraft] = useState(
    () => appConfig.apkDownloadUrl ?? SMESSAGING_ANDROID_APK_URL
  );
  const [annTitle, setAnnTitle] = useState('');
  const [annType, setAnnType] = useState<'info' | 'warning' | 'release'>('info');
  const [annBody, setAnnBody] = useState('');
  const [creatingAnnouncement, setCreatingAnnouncement] = useState(false);

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<
    | { kind: 'delete_user'; user: AdminUserRecord }
    | { kind: 'delete_group'; group: AdminGroupRecord }
    | { kind: 'delete_feedback'; entry: AdminFeedbackRecord }
    | { kind: 'delete_announcement'; announcement: GlobalAnnouncement }
    | { kind: 'approve_unverified_user'; user: AdminUserRecord }
    | { kind: 'batch_approve_unverified'; count: number }
    | { kind: 'enable_maintenance' }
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
    setSponsorDraft(appConfig.sponsorConfig ?? DEFAULT_SPONSOR_CONFIG);
    setApkVersionDraft(
      appConfig.apkVersionLabel ?? DEFAULT_APP_CONFIG.apkVersionLabel ?? 'v1.1 (Build 2)'
    );
    setApkUrlDraft(appConfig.apkDownloadUrl ?? SMESSAGING_ANDROID_APK_URL);
  }, [appConfig]);

  useRegisterBackOverlay(mobileNavOpen, () => setMobileNavOpen(false));
  useRegisterBackOverlay(notifDropdownOpen, () => setNotifDropdownOpen(false));
  useRegisterBackOverlay(Boolean(inspectedUserId), () => setInspectedUserId(null));
  useRegisterBackOverlay(Boolean(inspectedGroupId), () => setInspectedGroupId(null));
  useRegisterBackOverlay(Boolean(inspectedFeedbackId), () => setInspectedFeedbackId(null));

  useEffect(() => {
    if (!notifDropdownOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (notifBellRef.current && !notifBellRef.current.contains(e.target as Node)) {
        setNotifDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [notifDropdownOpen]);

  useEffect(() => {
    if (
      !inspectedUserId &&
      !inspectedGroupId &&
      !inspectedFeedbackId &&
      !mobileNavOpen &&
      !notifDropdownOpen
    ) {
      return;
    }
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (inspectedUserId) {
        setInspectedUserId(null);
      } else if (inspectedGroupId) {
        setInspectedGroupId(null);
      } else if (inspectedFeedbackId) {
        setInspectedFeedbackId(null);
      } else if (notifDropdownOpen) {
        setNotifDropdownOpen(false);
      } else if (mobileNavOpen) {
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [
    inspectedUserId,
    inspectedGroupId,
    inspectedFeedbackId,
    mobileNavOpen,
    notifDropdownOpen,
  ]);

  useEffect(() => {
    if (!isOperatorAuthorized || !isFirebaseConfigured) return;
    const currentFbUser = auth?.currentUser;
    if (!currentFbUser || currentFbUser.uid !== session?.userId) return;

    let cancelled = false;
    const unsubs: Array<() => void> = [];

    setLoadingUsers(true);
    setLoadingGroups(true);
    setLoadingFeedback(true);
    setLoadingAnnouncements(true);
    initialPendingLoadedRef.current = false;
    prevPendingUidsRef.current = new Set();

    const startSubscriptions = async () => {
      try {
        const tokenResult = await currentFbUser.getIdTokenResult();
        if (currentFbUser.emailVerified && tokenResult.claims?.email_verified !== true) {
          await currentFbUser.getIdToken(true);
        }
      } catch {
        // Lanjutkan berlangganan meski refresh token gagal sementara.
      }

      if (cancelled) return;

      unsubs.push(
        subscribeAllUsersForAdmin(
          (list) => {
            setUsers(list);
            setLoadingUsers(false);
          },
          (err) => {
            setLoadingUsers(false);
            setFeedback({ type: 'error', message: err.message });
          }
        )
      );
      unsubs.push(
        subscribeAllGroupsForAdmin(
          (list) => {
            setGroups(list);
            setLoadingGroups(false);
          },
          (err) => {
            setLoadingGroups(false);
            setFeedback({ type: 'error', message: err.message });
          }
        )
      );
      unsubs.push(
        subscribeFeedbackForAdmin(
          (list) => {
            setFeedbackEntries(list);
            setLoadingFeedback(false);
          },
          () => {
            setLoadingFeedback(false);
          }
        )
      );
      unsubs.push(
        subscribeAdminAuditLogs(
          (list) => setAuditLogs(list),
          () => {
            // Tetap tampilkan dashboard apabila koleksi log audit belum memiliki indeks atau entri.
          }
        )
      );
      unsubs.push(
        subscribeAllAnnouncementsForAdmin(
          (list) => {
            setAnnouncements(list);
            setLoadingAnnouncements(false);
          },
          () => {
            setLoadingAnnouncements(false);
          }
        )
      );
    };

    void startSubscriptions();

    return () => {
      cancelled = true;
      for (const unsub of unsubs) {
        unsub();
      }
    };
  }, [isOperatorAuthorized, session?.userId, fbUser?.uid, fbUser?.emailVerified]);

  const usersById = useMemo(() => {
    const map = new Map<string, AdminUserRecord>();
    for (const u of users) {
      map.set(u.uid, u);
    }
    return map;
  }, [users]);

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
  const adminUsersCount = useMemo(
    () => users.filter((u) => u.role === 'admin').length,
    [users]
  );
  const onlineUsersCount = useMemo(
    () => users.filter((u) => u.status === 'active' && u.isOnline).length,
    [users]
  );
  const e2eeReadyUsersCount = useMemo(
    () => users.filter((u) => Boolean(u.e2eePublicKey)).length,
    [users]
  );
  const e2eeAdoptionPercent = useMemo(
    () => (users.length > 0 ? Math.round((e2eeReadyUsersCount / users.length) * 100) : 0),
    [e2eeReadyUsersCount, users.length]
  );
  const { newUsers24hCount, newUsers7dCount } = useMemo(() => {
    const nowMs = Date.now();
    const dayMs = 86_400_000;
    const weekMs = 7 * dayMs;
    let count24h = 0;
    let count7d = 0;
    for (const u of users) {
      if (!u.createdAt) continue;
      const createdMs = Date.parse(u.createdAt);
      if (Number.isNaN(createdMs)) continue;
      const age = nowMs - createdMs;
      if (age >= 0 && age <= weekMs) {
        count7d += 1;
        if (age <= dayMs) {
          count24h += 1;
        }
      }
    }
    return { newUsers24hCount: count24h, newUsers7dCount: count7d };
  }, [users]);
  const bugReportsCount = useMemo(
    () => feedbackEntries.filter((f) => f.kind === 'bug').length,
    [feedbackEntries]
  );

  useEffect(() => {
    const pendingSet = new Set(pendingUsers.map((u) => u.uid));
    setSelectedPendingUids((prev) => prev.filter((id) => pendingSet.has(id)));

    if (!isOperatorAuthorized || loadingUsers) return;
    if (!initialPendingLoadedRef.current) {
      prevPendingUidsRef.current = pendingSet;
      initialPendingLoadedRef.current = true;
      return;
    }

    const newlyArrived = pendingUsers.filter(
      (u) => !prevPendingUidsRef.current.has(u.uid)
    );
    prevPendingUidsRef.current = pendingSet;

    if (newlyArrived.length > 0) {
      playMessageNotificationSound();
      if (
        typeof window !== 'undefined' &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        const first = newlyArrived[0];
        const title =
          newlyArrived.length === 1
            ? `Pendaftar Baru: ${first.displayName}`
            : `${newlyArrived.length} Pendaftar Baru Menunggu Verifikasi`;
        try {
          new Notification(title, {
            body: `${first.email || '-'} · ${first.phoneNumber || '-'}`,
            tag: 'smessaging-admin-pending',
          });
        } catch {
          // Abaikan pembatasan notifikasi browser.
        }
      }
    }
  }, [pendingUsers, isOperatorAuthorized, loadingUsers]);

  const filteredAccounts = useMemo(() => {
    const q = accountSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (accountFilter !== 'all' && u.status !== accountFilter) return false;
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phoneNumber.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, accountSearch, accountFilter, roleFilter]);

  const filteredGroups = useMemo(() => {
    const q = groupSearch.trim().toLowerCase();
    return groups.filter((g) => {
      if (!q) return true;
      const creatorName = g.createdBy
        ? usersById.get(g.createdBy)?.displayName?.toLowerCase() ?? ''
        : '';
      return (
        g.title.toLowerCase().includes(q) ||
        (g.subtitle?.toLowerCase().includes(q) ?? false) ||
        g.id.toLowerCase().includes(q) ||
        creatorName.includes(q)
      );
    });
  }, [groups, groupSearch, usersById]);

  const filteredReports = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return feedbackEntries.filter((entry) => {
      if (reportFilter !== 'all' && entry.kind !== reportFilter) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q) ||
        entry.reporterName.toLowerCase().includes(q) ||
        entry.platform.toLowerCase().includes(q)
      );
    });
  }, [feedbackEntries, reportFilter, reportSearch]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((entry) => {
      if (auditFilter !== 'all' && entry.action !== auditFilter) return false;
      if (!q) return true;
      return (
        entry.targetLabel.toLowerCase().includes(q) ||
        entry.actorName.toLowerCase().includes(q) ||
        (entry.actorEmail?.toLowerCase().includes(q) ?? false) ||
        (entry.details?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [auditLogs, auditFilter, auditSearch]);

  const inspectedUser = useMemo(
    () => (inspectedUserId ? usersById.get(inspectedUserId) ?? null : null),
    [inspectedUserId, usersById]
  );

  const inspectedGroup = useMemo(
    () => (inspectedGroupId ? groups.find((g) => g.id === inspectedGroupId) ?? null : null),
    [inspectedGroupId, groups]
  );

  const inspectedFeedback = useMemo(
    () =>
      inspectedFeedbackId
        ? feedbackEntries.find((f) => f.id === inspectedFeedbackId) ?? null
        : null,
    [inspectedFeedbackId, feedbackEntries]
  );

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
        'Konfigurasi Firebase belum aktif. Konsol Admin memerlukan koneksi Cloud Firestore produksi.'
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
          : 'Gagal masuk ke Konsol Admin SMessaging.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const actorUid = session?.userId || fbUser?.uid || 'admin';
  const actorName =
    profile?.displayName || fbUser?.displayName || 'Admin Operator';
  const actorEmail = profile?.email || fbUser?.email || undefined;

  const handleCopyValue = (value: string) => {
    void copyToClipboardSafe(value).then((ok) => {
      if (!ok) return;
      setCopiedIdValue(value);
      window.setTimeout(() => {
        setCopiedIdValue((prev) => (prev === value ? null : prev));
      }, 1800);
    });
  };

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

  const handleApproveApplicant = (applicant: AdminUserRecord) => {
    if (applicant.emailVerified === false) {
      setConfirmTarget({ kind: 'approve_unverified_user', user: applicant });
      return;
    }
    void handleUpdateUser(
      applicant,
      { role: 'member', status: 'active' },
      'approve_user',
      `${applicant.displayName} disetujui sebagai anggota aktif.`,
      `Menyetujui pendaftar baru (${applicant.phoneNumber})`
    );
  };

  const executeBatchApproveSelected = async () => {
    if (selectedPendingUids.length === 0) return;
    setFeedback(null);
    setBusyKey('batch:approve');
    const targets = pendingUsers.filter((u) => selectedPendingUids.includes(u.uid));
    let approvedCount = 0;

    try {
      for (const applicant of targets) {
        await updateUserRoleAndStatus(applicant.uid, {
          role: 'member',
          status: 'active',
        });
        await recordAdminAuditLog({
          actorUid,
          actorEmail,
          actorName,
          action: 'approve_user',
          targetType: 'user',
          targetId: applicant.uid,
          targetLabel: applicant.displayName || applicant.email || applicant.uid,
          details: `Persetujuan massal pendaftar baru (${applicant.phoneNumber})`,
        });
        approvedCount += 1;
      }
      setSelectedPendingUids([]);
      setFeedback({
        type: 'success',
        message: `${approvedCount} akun pendaftar berhasil disetujui menjadi anggota aktif.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Sebagian akun gagal diproses saat persetujuan massal.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleBatchApproveSelected = () => {
    if (selectedPendingUids.length === 0) return;
    const targets = pendingUsers.filter((u) => selectedPendingUids.includes(u.uid));
    const unverifiedCount = targets.filter((u) => u.emailVerified === false).length;
    if (unverifiedCount > 0) {
      setConfirmTarget({ kind: 'batch_approve_unverified', count: unverifiedCount });
      return;
    }
    void executeBatchApproveSelected();
  };

  const handleRequestBrowserNotifications = async () => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);
    } catch {
      // Abaikan jika browser menolak prompt.
    }
  };

  const handleToggleConfig = async (
    field: 'allowRegistration' | 'maintenanceMode',
    nextValue: boolean
  ) => {
    setFeedback(null);
    setSavingConfig(true);
    const nextMode: RegistrationMode =
      field === 'allowRegistration'
        ? nextValue
          ? appConfig.registrationMode === 'closed'
            ? 'auto_after_email_verification'
            : appConfig.registrationMode
          : 'closed'
        : appConfig.registrationMode;

    try {
      await updateAppGlobalConfig({
        allowRegistration: nextMode !== 'closed',
        registrationMode: nextMode,
        maintenanceMode:
          field === 'maintenanceMode' ? nextValue : appConfig.maintenanceMode,
      });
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
        message: 'Konfigurasi platform berhasil diperbarui.',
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

  const handleChangeRegistrationMode = async (mode: RegistrationMode) => {
    setFeedback(null);
    setSavingConfig(true);
    try {
      await updateAppGlobalConfig({
        allowRegistration: mode !== 'closed',
        registrationMode: mode,
        maintenanceMode: appConfig.maintenanceMode,
      });
      await recordAdminAuditLog({
        actorUid,
        actorEmail,
        actorName,
        action: 'update_config',
        targetType: 'config',
        targetId: 'app_config',
        targetLabel: 'Mode Registrasi Global',
        details: `Mode registrasi diubah ke "${mode}"`,
      });
      setFeedback({
        type: 'success',
        message: 'Mode registrasi global berhasil diperbarui.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal memperbarui mode registrasi.',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveSponsorConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const trimmedUrl = (sponsorDraft.ctaUrl ?? '').trim();
    if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      setFeedback({
        type: 'error',
        message: 'Tautan CTA Sponsor harus diawali dengan https:// atau http://.',
      });
      return;
    }

    setSavingConfig(true);
    try {
      await updateAppGlobalConfig({
        maintenanceMode: appConfig.maintenanceMode,
        sponsorConfig: {
          ...sponsorDraft,
          ctaUrl: trimmedUrl,
        },
      });
      await recordAdminAuditLog({
        actorUid,
        actorEmail,
        actorName,
        action: 'update_config',
        targetType: 'config',
        targetId: 'sponsor_config',
        targetLabel: 'Manajemen Sponsor',
        details: `Sponsor ${sponsorDraft.enabled ? 'AKTIF' : 'NONAKTIF'}: ${sponsorDraft.title.trim() || '(Default i18n)'}`,
      });
      setFeedback({
        type: 'success',
        message: 'Pengaturan slot sponsor berhasil disimpan dan disinkronkan real-time.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan konfigurasi sponsor.',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleResetSponsorConfig = async () => {
    setFeedback(null);
    setSavingConfig(true);
    try {
      setSponsorDraft(DEFAULT_SPONSOR_CONFIG);
      await updateAppGlobalConfig({
        maintenanceMode: appConfig.maintenanceMode,
        sponsorConfig: DEFAULT_SPONSOR_CONFIG,
      });
      await recordAdminAuditLog({
        actorUid,
        actorEmail,
        actorName,
        action: 'update_config',
        targetType: 'config',
        targetId: 'sponsor_config',
        targetLabel: 'Manajemen Sponsor',
        details: 'Mengembalikan pengaturan sponsor ke default multibahasa (id/en)',
      });
      setFeedback({
        type: 'success',
        message: 'Konfigurasi sponsor dikembalikan ke pengaturan default.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Gagal mereset konfigurasi sponsor.',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveApkConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const trimmedUrl = apkUrlDraft.trim();
    if (!trimmedUrl || !/^https:\/\//i.test(trimmedUrl)) {
      setFeedback({
        type: 'error',
        message: 'Tautan unduh APK resmi wajib menggunakan URL https:// yang valid.',
      });
      return;
    }
    const trimmedVersion = apkVersionDraft.trim();
    if (!trimmedVersion) {
      setFeedback({
        type: 'error',
        message: 'Label versi rilis APK tidak boleh kosong.',
      });
      return;
    }

    setSavingConfig(true);
    try {
      await updateAppGlobalConfig({
        maintenanceMode: appConfig.maintenanceMode,
        apkVersionLabel: trimmedVersion,
        apkDownloadUrl: trimmedUrl,
      });
      await recordAdminAuditLog({
        actorUid,
        actorEmail,
        actorName,
        action: 'update_config',
        targetType: 'config',
        targetId: 'apk_release',
        targetLabel: 'Versi & Tautan APK Android',
        details: `${trimmedVersion} (${trimmedUrl})`,
      });
      setFeedback({
        type: 'success',
        message: 'Versi rilis dan tautan APK Android berhasil diperbarui.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Gagal menyimpan pengaturan APK.',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleResetApkConfig = async () => {
    setFeedback(null);
    setSavingConfig(true);
    const defaultLabel = DEFAULT_APP_CONFIG.apkVersionLabel || 'v1.1 (Build 2)';
    setApkVersionDraft(defaultLabel);
    setApkUrlDraft(SMESSAGING_ANDROID_APK_URL);
    try {
      await updateAppGlobalConfig({
        maintenanceMode: appConfig.maintenanceMode,
        apkVersionLabel: defaultLabel,
        apkDownloadUrl: SMESSAGING_ANDROID_APK_URL,
      });
      await recordAdminAuditLog({
        actorUid,
        actorEmail,
        actorName,
        action: 'update_config',
        targetType: 'config',
        targetId: 'apk_release',
        targetLabel: 'Versi & Tautan APK Android',
        details: 'Mengembalikan tautan & versi APK ke bawaan rilis resmi',
      });
      setFeedback({
        type: 'success',
        message: 'Versi dan tautan APK dikembalikan ke bawaan resmi.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal mereset konfigurasi APK.',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const title = annTitle.trim();
    const body = annBody.trim();
    if (title.length < 2 || body.length < 2) {
      setFeedback({
        type: 'error',
        message: 'Judul dan isi pengumuman global minimal 2 karakter.',
      });
      return;
    }

    setCreatingAnnouncement(true);
    try {
      const id = await createGlobalAnnouncement({
        title,
        body,
        type: annType,
        createdBy: actorUid,
      });
      await recordAdminAuditLog({
        actorUid,
        actorEmail,
        actorName,
        action: 'manage_announcement',
        targetType: 'announcement',
        targetId: id,
        targetLabel: title,
        details: `Menerbitkan pengumuman global (${annType})`,
      });
      setAnnTitle('');
      setAnnBody('');
      setAnnType('info');
      setFeedback({
        type: 'success',
        message: `Pengumuman "${title}" berhasil diterbitkan ke seluruh pengguna aktif.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Gagal menerbitkan pengumuman global.',
      });
    } finally {
      setCreatingAnnouncement(false);
    }
  };

  const handleToggleAnnouncement = async (item: GlobalAnnouncement) => {
    setFeedback(null);
    setBusyKey(`ann:${item.id}`);
    try {
      await toggleGlobalAnnouncement(item.id, !item.active);
      await recordAdminAuditLog({
        actorUid,
        actorEmail,
        actorName,
        action: 'manage_announcement',
        targetType: 'announcement',
        targetId: item.id,
        targetLabel: item.title,
        details: `Pengumuman ${!item.active ? 'diaktifkan' : 'dinonaktifkan'}`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Gagal memperbarui status pengumuman.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmAction = async () => {
    const target = confirmTarget;
    if (!target) return;
    setConfirmTarget(null);
    setFeedback(null);

    if (target.kind === 'enable_maintenance') {
      await handleToggleConfig('maintenanceMode', true);
      return;
    }

    if (target.kind === 'approve_unverified_user') {
      await handleUpdateUser(
        target.user,
        { role: 'member', status: 'active' },
        'approve_user',
        `${target.user.displayName} disetujui sebagai anggota aktif (email belum terverifikasi).`,
        `Menyetujui pendaftar dengan email belum terverifikasi (${target.user.phoneNumber})`
      );
      return;
    }

    if (target.kind === 'batch_approve_unverified') {
      await executeBatchApproveSelected();
      return;
    }

    if (target.kind === 'delete_announcement') {
      setBusyKey(`ann:${target.announcement.id}`);
      try {
        await deleteGlobalAnnouncement(target.announcement.id);
        await recordAdminAuditLog({
          actorUid,
          actorEmail,
          actorName,
          action: 'manage_announcement',
          targetType: 'announcement',
          targetId: target.announcement.id,
          targetLabel: target.announcement.title,
          details: 'Menghapus pengumuman global',
        });
        setFeedback({
          type: 'success',
          message: `Pengumuman "${target.announcement.title}" berhasil dihapus.`,
        });
      } catch (err) {
        setFeedback({
          type: 'error',
          message:
            err instanceof Error ? err.message : 'Gagal menghapus pengumuman global.',
        });
      } finally {
        setBusyKey(null);
      }
      return;
    }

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
        if (inspectedUserId === target.user.uid) {
          setInspectedUserId(null);
        }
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

    if (target.kind === 'delete_feedback') {
      setBusyKey(`feedback:${target.entry.id}`);
      try {
        await deleteFeedbackAsAdmin(target.entry.id);
        if (inspectedFeedbackId === target.entry.id) {
          setInspectedFeedbackId(null);
        }
        setFeedback({
          type: 'success',
          message: `Laporan "${target.entry.title}" ditandai selesai dan dihapus dari antrean.`,
        });
      } catch (err) {
        setFeedback({
          type: 'error',
          message:
            err instanceof Error ? err.message : 'Gagal menghapus laporan masukan.',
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
      if (inspectedGroupId === target.group.id) {
        setInspectedGroupId(null);
      }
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

  const handleExportAccountsCsv = () => {
    const csv = buildAdminCsv(
      ['UID', 'Nama', 'Telepon', 'Email', 'Peran', 'Status', 'Online', 'Dibuat'],
      filteredAccounts.map((u) => [
        u.uid,
        u.displayName,
        u.phoneNumber,
        u.email,
        u.role,
        u.status,
        u.isOnline ? 'online' : 'offline',
        u.createdAt ?? '',
      ])
    );
    triggerCsvDownload(
      `smessaging-pengguna-${new Date().toISOString().slice(0, 10)}.csv`,
      csv
    );
  };

  const handleExportAuditCsv = () => {
    const csv = buildAdminCsv(
      ['Waktu', 'Aksi', 'Target', 'Tipe', 'Detail', 'Operator', 'Email Operator'],
      filteredAuditLogs.map((log) => [
        log.createdAt ?? '',
        AUDIT_ACTION_LABELS[log.action]?.label ?? log.action,
        log.targetLabel,
        log.targetType,
        log.details ?? '',
        log.actorName,
        log.actorEmail ?? '',
      ])
    );
    triggerCsvDownload(
      `smessaging-audit-log-${new Date().toISOString().slice(0, 10)}.csv`,
      csv
    );
  };

  const navigateSection = (section: OperatorSection) => {
    setActiveSection(section);
    setMobileNavOpen(false);
    setFeedback(null);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  // =========================================================================
  // 1. PORTAL MASUK ADMIN (BELUM LOGIN)
  // =========================================================================
  if (!isSignedIn) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#F4FAFF] px-4 py-8 text-[#0A2540]">
        <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:grid-cols-12">
          <div className="flex flex-col justify-between bg-[#0A2540] p-7 text-white lg:col-span-5 lg:p-9">
            <div>
              <div className="flex items-center gap-3">
                <BrandMark size="md" className="ring-white/20" />
                <div>
                  <p className="font-display text-lg font-extrabold tracking-tight text-white">
                    SMessaging
                  </p>
                  <p className="text-xs font-medium text-sky-200">
                    Konsol Admin &amp; Kepatuhan
                  </p>
                </div>
              </div>

              <h1 className="mt-8 font-display text-2xl font-extrabold leading-tight tracking-tight text-white">
                Pusat Kendali Operasional SMessaging
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Kelola verifikasi akun anggota, moderasi grup, laporan pengguna, dan konfigurasi layanan resmi PT Media Samudera Kepri.
              </p>

              <ul className="mt-7 space-y-3 border-t border-white/10 pt-6 text-xs text-slate-200">
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" aria-hidden="true" />
                  <span>Otorisasi khusus operator terverifikasi dan role Admin aktif</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Users className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" aria-hidden="true" />
                  <span>Persetujuan akun terpusat, penangguhan, dan penegakan aturan grup PSE</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" aria-hidden="true" />
                  <span>Audit log permanen untuk setiap perubahan tata kelola sistem</span>
                </li>
              </ul>
            </div>

            <div className="mt-8 border-t border-white/10 pt-4 text-[11px] text-slate-300">
              <span>PT Media Samudera Kepri</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="font-mono text-sky-200">/admin</span>
            </div>
          </div>

          <div className="flex flex-col justify-center p-7 sm:p-9 lg:col-span-7">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-extrabold text-[#0A2540]">
                Masuk Operator
              </h2>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <Lock className="h-3.5 w-3.5 text-[#0077B6]" aria-hidden="true" />
                <span>Akses Terbatas</span>
              </span>
            </div>
            <p className="mt-1.5 text-sm text-slate-600">
              Gunakan akun administrator resmi seperti{' '}
              <span className="font-mono text-xs font-semibold text-[#0A2540]">
                admin@smessaging.web.id
              </span>{' '}
              untuk membuka konsol operator.
            </p>

            {loginError && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-medium text-rose-800"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleOperatorLogin(e)} className="mt-6 space-y-4">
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
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-[#0A2540] transition-colors focus:border-[#0077B6] focus:outline-none focus:ring-2 focus:ring-[#0077B6]/20"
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
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pr-11 pl-3.5 text-sm text-[#0A2540] transition-colors focus:border-[#0077B6] focus:outline-none focus:ring-2 focus:ring-[#0077B6]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                    className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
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
                className="btn-sk-primary flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isLoggingIn ? 'Memverifikasi Akses...' : 'Masuk Konsol Admin'}
                </span>
              </button>
            </form>

            <div className="mt-6 flex items-center justify-between border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={onExitAdmin}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0077B6] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Kembali ke Aplikasi SMessaging</span>
              </button>
              <span className="text-[11px] text-slate-500">
                smessaging.web.id
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. GERBANG PENOLAKAN AKSES NON-ADMIN
  // =========================================================================
  if (!isOperatorAuthorized) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#F4FAFF] px-4 py-8 text-[#0A2540]">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-7 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-lg font-extrabold text-[#0A2540]">
            Akses Terbatas Khusus Operator
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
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
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-[#0A2540] hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Kembali ke Aplikasi SMessaging</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navGroups: Array<{
    groupLabel: string;
    items: Array<{
      id: OperatorSection;
      label: string;
      icon: typeof LayoutDashboard;
      count?: number;
      highlight?: 'red' | 'neutral';
    }>;
  }> = [
    {
      groupLabel: 'Ikhtisar',
      items: [
        {
          id: 'overview',
          label: 'Ringkasan',
          icon: LayoutDashboard,
        },
      ],
    },
    {
      groupLabel: 'Keamanan & Moderasi',
      items: [
        {
          id: 'queue',
          label: 'Akun Legacy (Pending)',
          icon: Clock,
          count: pendingUsers.length,
          highlight: pendingUsers.length > 0 ? 'red' : 'neutral',
        },
        {
          id: 'accounts',
          label: 'Direktori Pengguna',
          icon: Users,
          count: users.length,
        },
        {
          id: 'groups',
          label: 'Pemantauan Grup',
          icon: Activity,
          count: groups.length,
        },
        {
          id: 'reports',
          label: 'Laporan & Masukan',
          icon: Inbox,
          count: feedbackEntries.length,
        },
      ],
    },
    {
      groupLabel: 'Monetisasi & Platform',
      items: [
        {
          id: 'sponsor',
          label: 'Manajemen Sponsor',
          icon: Megaphone,
        },
        {
          id: 'settings',
          label: 'Keamanan & Platform',
          icon: SlidersHorizontal,
        },
        {
          id: 'audit',
          label: 'Log Audit Operator',
          icon: FileText,
          count: auditLogs.length,
        },
      ],
    },
  ];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-[#0A2540] text-white">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <BrandMark size="sm" className="ring-white/20" />
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-extrabold tracking-tight text-white">
              SMessaging
            </p>
            <p className="truncate text-[11px] font-medium text-sky-200/90">
              Keamanan &amp; Moderasi
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Tutup menu navigasi admin"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <nav
        aria-label="Menu utama konsol admin"
        className="custom-scrollbar flex-1 space-y-6 overflow-y-auto px-3 py-5"
      >
        {navGroups.map((group) => (
          <div key={group.groupLabel}>
            <p className="px-3 text-[11px] font-semibold tracking-wide text-slate-400">
              {group.groupLabel}
            </p>
            <ul className="mt-2 space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => navigateSection(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#0077B6] text-white'
                          : 'text-slate-200 hover:bg-white/8 hover:text-white'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active ? 'text-white' : 'text-sky-300/90'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.count === 'number' && item.count > 0 && (
                        <span
                          className={`shrink-0 font-mono text-[11px] tabular-nums ${
                            item.highlight === 'red'
                              ? 'rounded-md bg-rose-500 px-1.5 py-0.5 font-bold text-white shadow-2xs'
                              : active
                                ? 'text-sky-100'
                                : 'text-slate-400'
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="flex items-center gap-2.5">
          <Avatar
            name={actorName}
            colorClass={profile?.avatarColor || 'bg-[#0077B6] text-white'}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-white">{actorName}</p>
            <p className="truncate text-[11px] text-slate-300">
              {actorEmail || 'Operator Aktif'}
            </p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onExitAdmin}
            className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/15 whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Chat App</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-rose-700 whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Keluar</span>
          </button>
        </div>
      </div>
    </div>
  );

  // =========================================================================
  // 3. WORKSPACE KONSOL ADMIN UTAMA
  // =========================================================================
  const currentMeta = SECTION_META[activeSection];

  return (
    <div className="flex min-h-[100dvh] w-full bg-[#F8FAFC] text-[#0A2540]">
      <aside className="hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-[100dvh]">
        {renderSidebarContent()}
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] shadow-xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Buka menu navigasi admin"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-[#0A2540] hover:bg-slate-50 lg:hidden"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </button>
              <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-xs">
                <span className="hidden font-semibold text-slate-500 sm:inline whitespace-nowrap">
                  SMessaging Admin
                </span>
                <ChevronRight
                  className="hidden h-3.5 w-3.5 shrink-0 text-slate-400 sm:inline"
                  aria-hidden="true"
                />
                <span className="truncate font-display text-sm font-bold text-[#0A2540]">
                  {currentMeta.title}
                </span>
              </nav>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <div className="hidden items-center gap-2 text-xs text-slate-600 md:flex">
                <span
                  className={`font-semibold ${
                    appConfig.maintenanceMode ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {appConfig.maintenanceMode ? 'Mode Pemeliharaan' : 'Operasional Normal'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[11px] text-slate-500">
                  {firebaseConfig.projectId || 'cloud-firestore'}
                </span>
              </div>

              <div ref={notifBellRef} className="relative">
                <button
                  type="button"
                  onClick={() => setNotifDropdownOpen((prev) => !prev)}
                  aria-label="Notifikasi antrean & laporan operator"
                  aria-expanded={notifDropdownOpen}
                  className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#0A2540] transition-colors hover:bg-slate-50"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {pendingUsers.length + feedbackEntries.length > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 flex min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 py-0.2 text-[10px] font-bold text-white tabular-nums shadow-2xs">
                      {pendingUsers.length + feedbackEntries.length > 99
                        ? '99+'
                        : pendingUsers.length + feedbackEntries.length}
                    </span>
                  )}
                </button>

                {notifDropdownOpen && (
                  <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:w-96">
                    <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
                      <div>
                        <p className="text-xs font-extrabold text-[#0A2540]">
                          Notifikasi Operator
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {pendingUsers.length} menunggu verifikasi · {feedbackEntries.length} laporan
                        </p>
                      </div>
                      {notificationPermission === 'default' && (
                        <button
                          type="button"
                          onClick={() => void handleRequestBrowserNotifications()}
                          className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-[#0077B6] hover:bg-sky-100"
                        >
                          Aktifkan Notif
                        </button>
                      )}
                    </div>

                    <div className="custom-scrollbar max-h-80 divide-y divide-slate-100 overflow-y-auto">
                      {pendingUsers.length === 0 && feedbackEntries.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-slate-500">
                          Tidak ada pendaftar baru atau laporan yang perlu ditinjau.
                        </div>
                      ) : (
                        <>
                          {pendingUsers.slice(0, 5).map((applicant) => (
                            <button
                              key={`notif-pending-${applicant.uid}`}
                              type="button"
                              onClick={() => {
                                setNotifDropdownOpen(false);
                                navigateSection('queue');
                                setInspectedUserId(applicant.uid);
                              }}
                              className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50"
                            >
                              <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-bold text-[#0A2540]">
                                  Pendaftar Baru: {applicant.displayName}
                                </p>
                                <p className="truncate font-mono text-[11px] text-slate-600 tabular-nums">
                                  {applicant.phoneNumber} · {applicant.email || '-'}
                                </p>
                              </div>
                            </button>
                          ))}

                          {feedbackEntries.slice(0, 3).map((entry) => (
                            <button
                              key={`notif-fb-${entry.id}`}
                              type="button"
                              onClick={() => {
                                setNotifDropdownOpen(false);
                                navigateSection('reports');
                                setInspectedFeedbackId(entry.id);
                              }}
                              className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50"
                            >
                              <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-[#0077B6]">
                                <Inbox className="h-3.5 w-3.5" aria-hidden="true" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-bold text-[#0A2540]">
                                  {entry.kind === 'bug' ? 'Kendala: ' : 'Saran: '}
                                  {entry.title}
                                </p>
                                <p className="truncate text-[11px] text-slate-600">
                                  Oleh {entry.reporterName}
                                </p>
                              </div>
                            </button>
                          ))}
                        </>
                      )}
                    </div>

                    {pendingUsers.length > 0 && (
                      <div className="border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setNotifDropdownOpen(false);
                            navigateSection('queue');
                          }}
                          className="text-xs font-bold text-[#0077B6] hover:underline"
                        >
                          Buka Semua Antrean Verifikasi ({pendingUsers.length})
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-6 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="font-display text-xl font-extrabold tracking-tight text-[#0A2540] sm:text-2xl">
                {currentMeta.title}
              </h1>
              <p className="mt-1 text-sm text-slate-600">{currentMeta.subtitle}</p>
            </div>
          </div>

          {feedback && (
            <div
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold ${
                feedback.type === 'error'
                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              <div className="flex items-center gap-2">
                {feedback.type === 'error' ? (
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>{feedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="Tutup pemberitahuan"
                className="rounded-md p-1 hover:bg-black/5"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {activeSection === 'overview' && (
            <div className="space-y-6">
              <section
                aria-label="Ringkasan metrik keamanan dan pengguna"
                className="grid grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4"
              >
                <button
                  type="button"
                  onClick={() => navigateSection('accounts')}
                  className="p-5 text-left transition-colors hover:bg-slate-50"
                >
                  <p className="text-xs font-semibold text-slate-600">Anggota Aktif</p>
                  <p className="mt-2 font-display text-3xl font-extrabold text-[#0A2540] tabular-nums">
                    {loadingUsers ? '—' : activeUsersCount}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
                    <span className="font-semibold text-emerald-700">{onlineUsersCount} online</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>dari {users.length} akun</span>
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => navigateSection('accounts')}
                  className="p-5 text-left transition-colors hover:bg-slate-50"
                >
                  <p className="text-xs font-semibold text-slate-600">Pendaftar Baru (24j / 7h)</p>
                  <p className="mt-2 font-display text-3xl font-extrabold text-[#0A2540] tabular-nums">
                    {loadingUsers ? '—' : newUsers24hCount}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
                    {newUsers7dCount} akun baru dalam 7 hari
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => navigateSection('accounts')}
                  className="p-5 text-left transition-colors hover:bg-slate-50"
                >
                  <p className="text-xs font-semibold text-slate-600">Adopsi Kunci E2EE</p>
                  <p className="mt-2 font-display text-3xl font-extrabold text-emerald-700 tabular-nums">
                    {loadingUsers ? '—' : `${e2eeAdoptionPercent}%`}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
                    {e2eeReadyUsersCount} dari {users.length} perangkat siap
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => navigateSection('groups')}
                  className="p-5 text-left transition-colors hover:bg-slate-50"
                >
                  <p className="text-xs font-semibold text-slate-600">Moderasi &amp; Grup</p>
                  <p className="mt-2 font-display text-3xl font-extrabold text-[#0A2540] tabular-nums">
                    {loadingGroups ? '—' : groups.length}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
                    {suspendedUsersCount} ditangguhkan · {bugReportsCount} laporan bug
                  </p>
                </button>
              </section>

              <div className="grid gap-6 lg:grid-cols-12">
                <div className="space-y-6 lg:col-span-7">
                  <section className="rounded-xl border border-slate-200 bg-white p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="font-display text-base font-bold text-[#0A2540]">
                          Kontrol Anti-Spam &amp; Darurat
                        </h2>
                        <p className="text-xs text-slate-600">
                          Hentikan pendaftaran spam seketika atau aktifkan pemeliharaan sistem tanpa mengganggu akun aktif.
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        <span>Konten E2EE Privat</span>
                      </span>
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <button
                        type="button"
                        disabled={savingConfig}
                        onClick={() =>
                          void handleToggleConfig(
                            'allowRegistration',
                            appConfig.registrationMode === 'closed'
                          )
                        }
                        className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition-colors disabled:opacity-60 ${
                          appConfig.registrationMode === 'closed'
                            ? 'border-amber-300 bg-amber-50/70'
                            : 'border-emerald-200 bg-emerald-50/50'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <p className="text-xs font-bold text-[#0A2540]">
                            Pendaftaran Instan
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-600">
                            {appConfig.registrationMode === 'closed'
                              ? 'Ditutup sementara (Anti-Spam)'
                              : 'Dibuka · Aktivasi otomatis'}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold text-white ${
                            appConfig.registrationMode === 'closed'
                              ? 'bg-emerald-600'
                              : 'bg-amber-600'
                          }`}
                        >
                          {appConfig.registrationMode === 'closed' ? 'Buka' : 'Tutup'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={savingConfig}
                        onClick={() => {
                          if (!appConfig.maintenanceMode) {
                            setConfirmTarget({ kind: 'enable_maintenance' });
                          } else {
                            void handleToggleConfig('maintenanceMode', false);
                          }
                        }}
                        className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition-colors disabled:opacity-60 ${
                          appConfig.maintenanceMode
                            ? 'border-amber-300 bg-amber-50/70'
                            : 'border-slate-200 bg-slate-50/70'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <p className="text-xs font-bold text-[#0A2540]">
                            Mode Pemeliharaan
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-600">
                            {appConfig.maintenanceMode
                              ? 'Aktif (Khusus Admin)'
                              : 'Nonaktif (Normal)'}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold text-white ${
                            appConfig.maintenanceMode ? 'bg-emerald-600' : 'bg-[#0A2540]'
                          }`}
                        >
                          {appConfig.maintenanceMode ? 'Matikan' : 'Aktifkan'}
                        </span>
                      </button>
                    </div>
                  </section>

                  <section className="rounded-xl border border-slate-200 bg-white">
                    <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                      <div>
                        <h2 className="font-display text-base font-bold text-[#0A2540]">
                          Akun Legacy Pending
                        </h2>
                        <p className="text-xs text-slate-600">
                          Sisa akun lama berstatus pending (pendaftar baru kini langsung aktif).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigateSection('queue')}
                        className="text-xs font-semibold text-[#0077B6] hover:underline whitespace-nowrap"
                      >
                        Lihat Semua ({pendingUsers.length})
                      </button>
                    </div>

                    {loadingUsers ? (
                      <div className="divide-y divide-slate-100 p-5">
                        {[1, 2].map((idx) => (
                          <div key={idx} className="flex items-center justify-between py-3">
                            <div className="h-4 w-44 rounded bg-slate-100" />
                            <div className="h-8 w-24 rounded bg-slate-100" />
                          </div>
                        ))}
                      </div>
                    ) : pendingUsers.length === 0 ? (
                      <div className="px-5 py-8 text-center">
                        <UserCheck className="mx-auto h-7 w-7 text-[#0077B6]" aria-hidden="true" />
                        <p className="mt-2.5 text-sm font-bold text-[#0A2540]">
                          Aktivasi Instan Berjalan Lancar
                        </p>
                        <p className="mt-1 text-xs text-slate-600">
                          Tidak ada akun legacy berstatus pending yang perlu diaktifkan manual.
                        </p>
                      </div>
                    ) : (
                      <ul className="divide-y divide-slate-100">
                        {pendingUsers.slice(0, 5).map((applicant) => {
                          const isBusy = busyKey === `user:${applicant.uid}`;
                          return (
                            <li
                              key={applicant.uid}
                              className="flex flex-col justify-between gap-3 px-5 py-3.5 sm:flex-row sm:items-center"
                            >
                              <button
                                type="button"
                                onClick={() => setInspectedUserId(applicant.uid)}
                                className="flex min-w-0 items-center gap-3 text-left hover:opacity-85"
                              >
                                <Avatar
                                  name={applicant.displayName}
                                  colorClass={applicant.avatarColor}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-bold text-[#0A2540]">
                                    {applicant.displayName}
                                  </p>
                                  <p className="truncate font-mono text-xs text-slate-600 tabular-nums">
                                    {applicant.phoneNumber || '-'}
                                    <span className="mx-1.5 font-sans" aria-hidden="true">·</span>
                                    <span className="font-sans">{applicant.email || '-'}</span>
                                  </p>
                                </div>
                              </button>

                              <div className="flex shrink-0 items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleApproveApplicant(applicant)}
                                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#0077B6] px-3 text-xs font-semibold text-white hover:bg-[#005f99] disabled:opacity-50 whitespace-nowrap"
                                >
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Aktifkan</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setInspectedUserId(applicant.uid)}
                                  className="inline-flex min-h-[34px] items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                                >
                                  Tinjau
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                </div>

                <div className="space-y-6 lg:col-span-5">
                  <section className="rounded-xl border border-slate-200 bg-white p-5">
                    <div className="flex items-center justify-between">
                      <h2 className="font-display text-base font-bold text-[#0A2540]">
                        Status Keamanan &amp; Operasional
                      </h2>
                      <button
                        type="button"
                        onClick={() => navigateSection('settings')}
                        className="text-xs font-semibold text-[#0077B6] hover:underline whitespace-nowrap"
                      >
                        Kelola
                      </button>
                    </div>
                    <dl className="mt-4 divide-y divide-slate-100 text-xs">
                      <div className="flex items-center justify-between py-2.5">
                        <dt className="text-slate-600">Mode Registrasi</dt>
                        <dd
                          className={`font-bold ${
                            appConfig.registrationMode === 'closed'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {appConfig.registrationMode === 'closed'
                            ? 'Ditutup (Anti-Spam)'
                            : 'Aktivasi Instan Aktif'}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between py-2.5">
                        <dt className="text-slate-600">Enkripsi 1-ke-1</dt>
                        <dd className="font-bold text-emerald-700">
                          ECDH P-256 + AES-256-GCM
                        </dd>
                      </div>
                      <div className="flex items-center justify-between py-2.5">
                        <dt className="text-slate-600">Mode Pemeliharaan</dt>
                        <dd
                          className={`font-bold ${
                            appConfig.maintenanceMode ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {appConfig.maintenanceMode ? 'Aktif (Admin Saja)' : 'Nonaktif'}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between py-2.5">
                        <dt className="text-slate-600">Operator Admin Aktif</dt>
                        <dd className="font-mono font-bold text-[#0A2540] tabular-nums">
                          {adminUsersCount} akun
                        </dd>
                      </div>
                    </dl>
                  </section>

                  <section className="rounded-xl border border-slate-200 bg-white">
                    <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                      <h2 className="font-display text-base font-bold text-[#0A2540]">
                        Aktivitas Audit Terbaru
                      </h2>
                      <button
                        type="button"
                        onClick={() => navigateSection('audit')}
                        className="text-xs font-semibold text-[#0077B6] hover:underline whitespace-nowrap"
                      >
                        Semua Log
                      </button>
                    </div>
                    {auditLogs.length === 0 ? (
                      <p className="px-5 py-6 text-center text-xs text-slate-500">
                        Belum ada aktivitas audit tercatat.
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-100">
                        {auditLogs.slice(0, 4).map((entry) => {
                          const meta = AUDIT_ACTION_LABELS[entry.action];
                          return (
                            <li key={entry.id} className="px-5 py-3">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className={`font-bold ${meta.textClass}`}>
                                  {meta.label}
                                </span>
                                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                  {formatDateSafe(entry.createdAt)}
                                </span>
                              </div>
                              <p className="mt-1 truncate text-xs font-medium text-[#0A2540]">
                                {entry.targetLabel}
                              </p>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'queue' && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                <div className="flex items-center gap-3">
                  {pendingUsers.length > 0 && (
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#0A2540]">
                      <input
                        type="checkbox"
                        checked={
                          pendingUsers.length > 0 &&
                          selectedPendingUids.length === pendingUsers.length
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedPendingUids(pendingUsers.map((u) => u.uid));
                          } else {
                            setSelectedPendingUids([]);
                          }
                        }}
                        className="h-4 w-4 rounded border-slate-300 text-[#0077B6] focus:ring-[#0077B6]"
                      />
                      <span>
                        Pilih Semua ({pendingUsers.length})
                      </span>
                    </label>
                  )}
                  {pendingUsers.length === 0 && (
                    <span className="text-sm font-bold text-[#0A2540]">
                      Daftar Pendaftar Baru (0)
                    </span>
                  )}
                </div>

                {selectedPendingUids.length > 0 && (
                  <button
                    type="button"
                    disabled={busyKey === 'batch:approve'}
                    onClick={() => void handleBatchApproveSelected()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0077B6] px-4 text-xs font-bold text-white hover:bg-[#005f99] disabled:opacity-50 whitespace-nowrap"
                  >
                    <UserCheck className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {busyKey === 'batch:approve'
                        ? 'Memproses...'
                        : `Setujui Terpilih (${selectedPendingUids.length})`}
                    </span>
                  </button>
                )}
              </div>

              {loadingUsers ? (
                <div className="divide-y divide-slate-100 p-5">
                  {[1, 2, 3].map((idx) => (
                    <div key={idx} className="py-4">
                      <div className="h-4 w-56 rounded bg-slate-100" />
                    </div>
                  ))}
                </div>
              ) : pendingUsers.length === 0 ? (
                <div className="px-6 py-14 text-center">
                  <UserCheck className="mx-auto h-9 w-9 text-[#0077B6]" aria-hidden="true" />
                  <p className="mt-3 text-base font-bold text-[#0A2540]">
                    Semua Antrean Bersih
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    Tidak ada pendaftaran pengguna baru yang menunggu persetujuan saat ini.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {pendingUsers.map((applicant) => {
                    const isBusy =
                      busyKey === `user:${applicant.uid}` ||
                      busyKey === 'batch:approve';
                    const isChecked = selectedPendingUids.includes(applicant.uid);
                    const telUrl = toTelUri(applicant.phoneNumber);
                    const resolvedCountry =
                      applicant.countryName ||
                      findCountryByDialCode(applicant.countryCode || applicant.phoneNumber)
                        ?.nameId ||
                      null;
                    return (
                      <li
                        key={applicant.uid}
                        className={`flex flex-col justify-between gap-4 px-5 py-4 transition-colors sm:flex-row sm:items-center ${
                          isChecked ? 'bg-sky-50/60' : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            aria-label={`Pilih ${applicant.displayName}`}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedPendingUids((prev) =>
                                  prev.includes(applicant.uid) ? prev : [...prev, applicant.uid]
                                );
                              } else {
                                setSelectedPendingUids((prev) =>
                                  prev.filter((id) => id !== applicant.uid)
                                );
                              }
                            }}
                            className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-[#0077B6] focus:ring-[#0077B6]"
                          />
                          <Avatar
                            name={applicant.displayName}
                            colorClass={applicant.avatarColor}
                            size="md"
                          />
                          <div className="min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setInspectedUserId(applicant.uid)}
                                className="truncate text-left text-sm font-bold text-[#0A2540] hover:text-[#0077B6] hover:underline"
                              >
                                {applicant.displayName}
                              </button>
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
                                  applicant.authProvider === 'google'
                                    ? 'border-sky-200 bg-sky-50 text-sky-800'
                                    : 'border-slate-200 bg-slate-100 text-slate-700'
                                }`}
                              >
                                {applicant.authProvider === 'google' ? 'Google' : 'Email'}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
                                  applicant.emailVerified !== false
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                    : 'border-amber-200 bg-amber-50 text-amber-800'
                                }`}
                              >
                                {applicant.emailVerified !== false ? (
                                  <>
                                    <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                                    <span>Email Terverifikasi</span>
                                  </>
                                ) : (
                                  <>
                                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                    <span>Belum Verifikasi</span>
                                  </>
                                )}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                <Phone className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                                <span>{applicant.phoneNumber || '-'}</span>
                              </span>
                              {resolvedCountry && (
                                <span className="inline-flex items-center gap-1 text-slate-600">
                                  <Globe className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                                  <span>{resolvedCountry}</span>
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1 truncate">
                                <Mail className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                                <span className="truncate">{applicant.email || '-'}</span>
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                              <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                                Daftar: {formatDateSafe(applicant.createdAt)}
                              </p>
                              {telUrl && (
                                <a
                                  href={telUrl}
                                  className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-[#0077B6] hover:bg-sky-100"
                                >
                                  <Phone className="h-3 w-3" aria-hidden="true" />
                                  <span>Hubungi</span>
                                </a>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pl-7 sm:pl-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleApproveApplicant(applicant)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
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
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 text-xs font-bold text-amber-800 hover:bg-amber-50 disabled:opacity-50 whitespace-nowrap"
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
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50 whitespace-nowrap"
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

          {activeSection === 'accounts' && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-col justify-between gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center">
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      { id: 'all' as const, label: `Semua (${users.length})` },
                      { id: 'active' as const, label: `Aktif (${activeUsersCount})` },
                      { id: 'pending' as const, label: `Menunggu (${pendingUsers.length})` },
                      { id: 'suspended' as const, label: `Ditangguhkan (${suspendedUsersCount})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setAccountFilter(tab.id)}
                      className={`min-h-[32px] rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                        accountFilter === tab.id
                          ? 'bg-white text-[#0A2540] shadow-2xs'
                          : 'text-slate-600 hover:text-[#0A2540]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter peran akun"
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}
                    className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0A2540] focus:border-[#0077B6] focus:outline-none"
                  >
                    <option value="all">Semua Peran</option>
                    <option value="member">Member</option>
                    <option value="admin">Admin ({adminUsersCount})</option>
                  </select>

                  <div className="relative min-w-[220px] flex-1 sm:flex-initial">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={accountSearch}
                      onChange={(e) => setAccountSearch(e.target.value)}
                      placeholder="Cari nama, telepon, email, UID..."
                      className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-xs text-[#0A2540] placeholder:text-slate-400 focus:border-[#0077B6] focus:outline-none sm:w-64"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleExportAccountsCsv}
                    disabled={filteredAccounts.length === 0}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0A2540] hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Ekspor CSV</span>
                  </button>
                </div>
              </div>

              {loadingUsers ? (
                <div className="divide-y divide-slate-100 p-5">
                  {[1, 2, 3, 4].map((idx) => (
                    <div key={idx} className="py-3.5">
                      <div className="h-4 w-full max-w-lg rounded bg-slate-100" />
                    </div>
                  ))}
                </div>
              ) : filteredAccounts.length === 0 ? (
                <div className="px-6 py-12 text-center text-sm text-slate-600">
                  Tidak ada akun yang cocok dengan filter atau kata kunci pencarian.
                </div>
              ) : (
                <>
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                          <th scope="col" className="px-5 py-3">Pengguna</th>
                          <th scope="col" className="px-4 py-3">Kontak</th>
                          <th scope="col" className="px-4 py-3">Peran</th>
                          <th scope="col" className="px-4 py-3">Status</th>
                          <th scope="col" className="px-4 py-3">Terakhir Aktif</th>
                          <th scope="col" className="px-5 py-3 text-right">Tindakan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredAccounts.map((member) => {
                          const isSelf = member.uid === actorUid;
                          const isBusy = busyKey === `user:${member.uid}`;
                          const isActive = member.status === 'active';
                          return (
                            <tr
                              key={member.uid}
                              className="transition-colors hover:bg-slate-50/80"
                            >
                              <td className="px-5 py-3">
                                <button
                                  type="button"
                                  onClick={() => setInspectedUserId(member.uid)}
                                  className="flex items-center gap-3 text-left"
                                >
                                  <Avatar
                                    name={member.displayName}
                                    colorClass={member.avatarColor}
                                    size="sm"
                                    isOnline={member.isOnline}
                                    showPresence={isActive}
                                  />
                                  <div className="min-w-0">
                                    <p className="max-w-[180px] truncate text-sm font-bold text-[#0A2540] hover:text-[#0077B6]">
                                      {member.displayName}
                                      {isSelf ? ' (Anda)' : ''}
                                    </p>
                                    <p className="max-w-[180px] truncate font-mono text-[11px] text-slate-500">
                                      {member.uid}
                                    </p>
                                  </div>
                                </button>
                              </td>
                              <td className="px-4 py-3">
                                <p className="font-mono font-medium text-[#0A2540] tabular-nums">
                                  {member.phoneNumber || '-'}
                                </p>
                                <p className="max-w-[200px] truncate text-slate-600">
                                  {member.email || '-'}
                                </p>
                              </td>
                              <td className="px-4 py-3">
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
                                  className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#0A2540] disabled:opacity-50"
                                >
                                  <option value="member">Member</option>
                                  <option value="admin">Admin</option>
                                </select>
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {renderAccountStatusLabel(member.status)}
                                  {member.e2eePublicKey && (
                                    <span
                                      title="Kunci publik ECDH P-256 aktif"
                                      className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200/80"
                                    >
                                      <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                                      <span>E2EE</span>
                                    </span>
                                  )}
                                </div>
                                {member.isOnline && isActive && (
                                  <span className="mt-0.5 block text-[11px] text-[#0077B6]">
                                    Sedang online
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                                {formatDateSafe(member.lastSeenAt || member.createdAt)}
                              </td>
                              <td className="px-5 py-3 text-right">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setInspectedUserId(member.uid)}
                                    className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                                  >
                                    Detail
                                  </button>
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
                                    className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap ${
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
                                    aria-label={`Hapus akun ${member.displayName}`}
                                    onClick={() =>
                                      setConfirmTarget({ kind: 'delete_user', user: member })
                                    }
                                    className="flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <ul className="divide-y divide-slate-200 md:hidden">
                    {filteredAccounts.map((member) => {
                      const isSelf = member.uid === actorUid;
                      const isBusy = busyKey === `user:${member.uid}`;
                      const isActive = member.status === 'active';
                      return (
                        <li key={member.uid} className="space-y-3 px-4 py-4">
                          <div className="flex items-start justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => setInspectedUserId(member.uid)}
                              className="flex min-w-0 items-center gap-3 text-left"
                            >
                              <Avatar
                                name={member.displayName}
                                colorClass={member.avatarColor}
                                size="sm"
                                isOnline={member.isOnline}
                                showPresence={isActive}
                              />
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold text-[#0A2540]">
                                  {member.displayName}
                                  {isSelf ? ' (Anda)' : ''}
                                </p>
                                <p className="truncate font-mono text-xs text-slate-600 tabular-nums">
                                  {member.phoneNumber || '-'}
                                </p>
                              </div>
                            </button>
                            {renderAccountStatusLabel(member.status)}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setInspectedUserId(member.uid)}
                              className="min-h-[36px] rounded-lg border border-slate-200 px-3 text-xs font-semibold text-[#0A2540]"
                            >
                              Detail &amp; Peran
                            </button>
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
                              className={`min-h-[36px] rounded-lg border px-3 text-xs font-semibold disabled:opacity-50 ${
                                isActive
                                  ? 'border-amber-200 text-amber-800'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              }`}
                            >
                              {isActive ? 'Tangguhkan' : 'Aktifkan'}
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </section>
          )}

          {activeSection === 'groups' && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-col justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center">
                <p className="text-sm font-bold text-[#0A2540] tabular-nums">
                  Total Grup Terdaftar: {filteredGroups.length}
                </p>

                <div className="relative w-full sm:w-72">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={groupSearch}
                    onChange={(e) => setGroupSearch(e.target.value)}
                    placeholder="Cari nama grup, pembuat, atau ID..."
                    className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-xs text-[#0A2540] placeholder:text-slate-400 focus:border-[#0077B6] focus:outline-none"
                  />
                </div>
              </div>

              {loadingGroups ? (
                <div className="divide-y divide-slate-100 p-5">
                  {[1, 2, 3].map((idx) => (
                    <div key={idx} className="py-3.5">
                      <div className="h-4 w-64 rounded bg-slate-100" />
                    </div>
                  ))}
                </div>
              ) : filteredGroups.length === 0 ? (
                <div className="px-6 py-12 text-center text-sm text-slate-600">
                  Belum ada grup aktif yang cocok dengan pencarian.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                        <th scope="col" className="px-5 py-3">Nama Grup</th>
                        <th scope="col" className="px-4 py-3 text-right">Anggota</th>
                        <th scope="col" className="px-4 py-3">Pembuat</th>
                        <th scope="col" className="px-4 py-3">Aktivitas Terakhir</th>
                        <th scope="col" className="px-5 py-3 text-right">Tindakan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredGroups.map((group) => {
                        const isBusy = busyKey === `group:${group.id}`;
                        const creator = group.createdBy
                          ? usersById.get(group.createdBy)
                          : undefined;
                        return (
                          <tr key={group.id} className="transition-colors hover:bg-slate-50/80">
                            <td className="px-5 py-3.5">
                              <button
                                type="button"
                                onClick={() => setInspectedGroupId(group.id)}
                                className="flex items-start gap-3 text-left"
                              >
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-[#0077B6]">
                                  <Users className="h-4 w-4" aria-hidden="true" />
                                </div>
                                <div className="min-w-0">
                                  <p className="max-w-[240px] truncate text-sm font-bold text-[#0A2540] hover:text-[#0077B6]">
                                    {group.title}
                                  </p>
                                  <p className="max-w-[260px] truncate text-slate-600">
                                    {group.lastMessageText || 'Belum ada pesan teks'}
                                  </p>
                                </div>
                              </button>
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono font-bold text-[#0A2540] tabular-nums whitespace-nowrap">
                              {group.participantCount}
                            </td>
                            <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                              {creator?.displayName || group.createdBy || '-'}
                            </td>
                            <td className="px-4 py-3.5 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                              {formatDateSafe(group.lastMessageAt || group.createdAt)}
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <div className="inline-flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setInspectedGroupId(group.id)}
                                  className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-[#0A2540] hover:bg-slate-50 whitespace-nowrap"
                                >
                                  Inspeksi Anggota
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    setConfirmTarget({ kind: 'delete_group', group })
                                  }
                                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50 whitespace-nowrap"
                                >
                                  <MessageSquareOff className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Tutup Grup</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {activeSection === 'reports' && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-col justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center">
                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      { id: 'all' as const, label: `Semua (${feedbackEntries.length})` },
                      { id: 'bug' as const, label: `Kendala Teknis (${bugReportsCount})` },
                      {
                        id: 'suggestion' as const,
                        label: `Saran (${feedbackEntries.length - bugReportsCount})`,
                      },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setReportFilter(item.id)}
                      className={`min-h-[32px] rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                        reportFilter === item.id
                          ? 'bg-white text-[#0A2540] shadow-2xs'
                          : 'text-slate-600 hover:text-[#0A2540]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={reportSearch}
                    onChange={(e) => setReportSearch(e.target.value)}
                    placeholder="Cari laporan atau pelapor..."
                    className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-xs text-[#0A2540] placeholder:text-slate-400 focus:border-[#0077B6] focus:outline-none"
                  />
                </div>
              </div>

              {loadingFeedback ? (
                <div className="divide-y divide-slate-100 p-5">
                  {[1, 2, 3].map((idx) => (
                    <div key={idx} className="py-3.5">
                      <div className="h-4 w-72 rounded bg-slate-100" />
                    </div>
                  ))}
                </div>
              ) : filteredReports.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <Inbox className="mx-auto h-8 w-8 text-[#0077B6]" aria-hidden="true" />
                  <p className="mt-2.5 text-sm font-bold text-[#0A2540]">
                    Tidak Ada Laporan Masuk
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    Laporan kendala dan masukan dari menu Bantuan &amp; Masukan pengguna akan tampil di sini.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {filteredReports.map((entry) => {
                    const isBusy = busyKey === `feedback:${entry.id}`;
                    const isBug = entry.kind === 'bug';
                    return (
                      <li
                        key={entry.id}
                        className="flex flex-col justify-between gap-3 px-5 py-4 hover:bg-slate-50/70 sm:flex-row sm:items-start"
                      >
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span
                              className={`inline-flex items-center gap-1 font-bold ${
                                isBug ? 'text-rose-700' : 'text-[#0077B6]'
                              }`}
                            >
                              {isBug ? (
                                <Bug className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>{isBug ? 'Kendala Teknis' : 'Saran Fitur'}</span>
                            </span>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="font-semibold text-[#0A2540]">
                              {entry.reporterName}
                            </span>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="text-slate-600">
                              {entry.platform} ({entry.appVersion})
                            </span>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                              {formatDateSafe(entry.createdAt)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setInspectedFeedbackId(entry.id)}
                            className="block text-left text-sm font-bold text-[#0A2540] hover:text-[#0077B6] hover:underline"
                          >
                            {entry.title}
                          </button>
                          <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                            {entry.details}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setInspectedFeedbackId(entry.id)}
                            className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-[#0A2540] hover:bg-slate-50 whitespace-nowrap"
                          >
                            Baca Lengkap
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              setConfirmTarget({ kind: 'delete_feedback', entry })
                            }
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 whitespace-nowrap"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Selesai</span>
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {activeSection === 'sponsor' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <section className="rounded-xl border border-slate-200 bg-white lg:col-span-7">
                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                  <div className="flex items-center gap-2">
                    <Megaphone className="h-4 w-4 text-[#0077B6]" aria-hidden="true" />
                    <h2 className="font-display text-base font-bold text-[#0A2540]">
                      Konfigurasi Slot Sponsor Resmi
                    </h2>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#0A2540]">
                    <input
                      type="checkbox"
                      checked={sponsorDraft.enabled}
                      onChange={(e) =>
                        setSponsorDraft((prev) => ({
                          ...prev,
                          enabled: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-[#0077B6] focus:ring-[#0077B6]"
                    />
                    <span>{sponsorDraft.enabled ? 'Aktif' : 'Nonaktif'}</span>
                  </label>
                </div>

                <form
                  onSubmit={(e) => void handleSaveSponsorConfig(e)}
                  className="space-y-4 p-5"
                >
                  <p className="rounded-lg border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-[#0A2540]">
                    Kosongkan kolom teks jika ingin memakai terjemahan otomatis Indonesia &amp; English bawaan aplikasi. Isi teks kustom untuk mengganti konten secara langsung di seluruh pengguna.
                  </p>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="sponsor-pill-label"
                        className="block text-xs font-bold text-[#0A2540]"
                      >
                        Label Pill Header Chat
                      </label>
                      <input
                        id="sponsor-pill-label"
                        type="text"
                        maxLength={40}
                        value={sponsorDraft.pillLabel}
                        onChange={(e) =>
                          setSponsorDraft((prev) => ({
                            ...prev,
                            pillLabel: e.target.value,
                          }))
                        }
                        placeholder="Info Sponsor"
                        className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-[#0A2540] focus:border-[#0077B6] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="sponsor-cta-label"
                        className="block text-xs font-bold text-[#0A2540]"
                      >
                        Label Tombol CTA
                      </label>
                      <input
                        id="sponsor-cta-label"
                        type="text"
                        maxLength={40}
                        value={sponsorDraft.ctaLabel}
                        onChange={(e) =>
                          setSponsorDraft((prev) => ({
                            ...prev,
                            ctaLabel: e.target.value,
                          }))
                        }
                        placeholder="Info Sponsor"
                        className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-[#0A2540] focus:border-[#0077B6] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="sponsor-title"
                      className="block text-xs font-bold text-[#0A2540]"
                    >
                      Judul Kartu Sponsor (Tab Kontak)
                    </label>
                    <input
                      id="sponsor-title"
                      type="text"
                      maxLength={100}
                      value={sponsorDraft.title}
                      onChange={(e) =>
                        setSponsorDraft((prev) => ({ ...prev, title: e.target.value }))
                      }
                      placeholder="Promosi Resmi Mitra SMessaging"
                      className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-[#0A2540] focus:border-[#0077B6] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="sponsor-desc"
                      className="block text-xs font-bold text-[#0A2540]"
                    >
                      Deskripsi Singkat (Maks. 2 Baris)
                    </label>
                    <textarea
                      id="sponsor-desc"
                      rows={3}
                      maxLength={240}
                      value={sponsorDraft.description}
                      onChange={(e) =>
                        setSponsorDraft((prev) => ({
                          ...prev,
                          description: e.target.value,
                        }))
                      }
                      placeholder="Slot sponsor resmi untuk menjaga layanan pesan & panggilan tetap gratis."
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0A2540] focus:border-[#0077B6] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="sponsor-url"
                      className="block text-xs font-bold text-[#0A2540]"
                    >
                      Tautan Tujuan Mitra (Opsional, https://...)
                    </label>
                    <input
                      id="sponsor-url"
                      type="url"
                      maxLength={500}
                      value={sponsorDraft.ctaUrl}
                      onChange={(e) =>
                        setSponsorDraft((prev) => ({ ...prev, ctaUrl: e.target.value }))
                      }
                      placeholder="https://mitra-resmi.example.com"
                      className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-[#0A2540] focus:border-[#0077B6] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
                    <button
                      type="button"
                      disabled={savingConfig}
                      onClick={() => void handleResetSponsorConfig()}
                      className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-[#0A2540] hover:bg-slate-50 disabled:opacity-50"
                    >
                      Reset ke Default
                    </button>
                    <button
                      type="submit"
                      disabled={savingConfig}
                      className="btn-sk-primary min-h-[38px] rounded-lg px-5 text-xs font-bold text-white disabled:opacity-50"
                    >
                      {savingConfig ? 'Menyimpan...' : 'Simpan Perubahan'}
                    </button>
                  </div>
                </form>
              </section>

              <section className="space-y-4 lg:col-span-5">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <h3 className="font-display text-sm font-bold text-[#0A2540]">
                    Pratinjau Tampilan Live
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Simulasi tampilan banner pada header Tab Chat dan kartu di Tab Kontak.
                  </p>

                  {!sponsorDraft.enabled ? (
                    <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
                      Slot sponsor sedang dinonaktifkan dan tidak tampil di aplikasi pengguna.
                    </div>
                  ) : (
                    <div className="mt-4 space-y-4">
                      <div>
                        <p className="mb-1.5 text-[11px] font-semibold text-slate-500">
                          Header Tab Chat (Compact Pill)
                        </p>
                        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                          <span className="font-display text-sm font-extrabold text-[#0A2540]">
                            SMessaging
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#0096C7]/25 bg-[#F4FAFF] px-2.5 py-1 text-[11px] font-semibold text-[#0A2540]">
                            <Sparkles className="h-3 w-3 text-[#0077B6]" aria-hidden="true" />
                            <span className="max-w-[120px] truncate">
                              {sponsorDraft.pillLabel.trim() || 'Info Sponsor'}
                            </span>
                          </span>
                        </div>
                      </div>

                      <div>
                        <p className="mb-1.5 text-[11px] font-semibold text-slate-500">
                          Kartu Tab Kontak
                        </p>
                        <div className="rounded-xl border border-[#0096C7]/20 bg-white p-3.5 shadow-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold text-[#0077B6]">
                              Bersponsor
                            </span>
                            <span className="text-[10px] font-semibold text-slate-500">
                              Partner Terverifikasi
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs font-bold text-[#0A2540]">
                            {sponsorDraft.title.trim() || 'Promosi Resmi Mitra SMessaging'}
                          </p>
                          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-600">
                            {sponsorDraft.description.trim() ||
                              'Slot sponsor resmi untuk menjaga layanan pesan & panggilan tetap gratis.'}
                          </p>
                          <div className="mt-2.5 inline-flex items-center gap-1 rounded-lg bg-[#0096C7] px-2.5 py-1 text-[11px] font-semibold text-white">
                            <span>{(sponsorDraft.ctaLabel ?? '').trim() || 'Info Sponsor'}</span>
                            {(sponsorDraft.ctaUrl ?? '').trim() && (
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {activeSection === 'settings' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-7">
                <section className="rounded-xl border border-slate-200 bg-white">
                  <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
                    <Settings2 className="h-4 w-4 text-[#0077B6]" aria-hidden="true" />
                    <h2 className="font-display text-base font-bold text-[#0A2540]">
                      Mode Registrasi &amp; Pemeliharaan Global
                    </h2>
                  </div>

                  <div className="divide-y divide-slate-200">
                    <div className="px-5 py-5">
                      <p className="text-sm font-bold text-[#0A2540]">
                        Mode Pendaftaran Pengguna Baru
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        Atur bagaimana akun baru diterima di Web dan APK Android. Akun aktif lama tidak pernah terblokir oleh pilihan ini.
                      </p>

                      <div className="mt-3.5 space-y-2.5">
                        {(
                          [
                            {
                              id: 'auto_after_email_verification' as const,
                              title: 'Aktivasi Instan (Standar Aplikasi Global)',
                              desc: 'Pengguna baru langsung aktif setelah mendaftar dengan email dan nomor telepon internasional, lengkap dengan kunci E2EE perangkat.',
                            },
                            {
                              id: 'closed' as const,
                              title: 'Pendaftaran Ditutup Sementara (Kontrol Anti-Spam)',
                              desc: 'Formulir daftar & pembuatan akun baru ditutup sementara untuk mencegah spam; akun aktif tetap login normal.',
                            },
                            {
                              id: 'manual_verified' as const,
                              title: 'Mode Warisan (Kompatibilitas Akun Legacy)',
                              desc: 'Dipertahankan untuk kompatibilitas konfigurasi lama. Pendaftar baru memakai aktivasi instan kecuali pendaftaran ditutup.',
                            },
                          ] as const
                        ).map((opt) => {
                          const selected = appConfig.registrationMode === opt.id;
                          return (
                            <label
                              key={opt.id}
                              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                                selected
                                  ? 'border-[#0077B6] bg-sky-50/70'
                                  : 'border-slate-200 bg-white hover:bg-slate-50'
                              }`}
                            >
                              <input
                                type="radio"
                                name="registration-mode"
                                checked={selected}
                                disabled={savingConfig}
                                onChange={() => void handleChangeRegistrationMode(opt.id)}
                                className="mt-0.5 h-4 w-4 border-slate-300 text-[#0077B6] focus:ring-[#0077B6]"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[#0A2540]">{opt.title}</p>
                                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                                  {opt.desc}
                                </p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-start justify-between gap-4 px-5 py-5">
                      <div>
                        <p className="text-sm font-bold text-[#0A2540]">
                          Mode Pemeliharaan (Maintenance)
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          Saat diaktifkan, hanya akun dengan peran Administrator yang dapat mengakses ruang obrolan dan panggilan WebRTC. Pengguna biasa akan melihat layar pemberitahuan pemeliharaan.
                        </p>
                        <p className="mt-2 text-xs font-semibold text-slate-700">
                          Status saat ini:{' '}
                          <span
                            className={
                              appConfig.maintenanceMode ? 'text-amber-700' : 'text-emerald-700'
                            }
                          >
                            {appConfig.maintenanceMode
                              ? 'Aktif (Akses pengguna dibatasi)'
                              : 'Nonaktif (Layanan berjalan normal)'}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-label="Aktifkan mode pemeliharaan"
                        aria-checked={appConfig.maintenanceMode}
                        disabled={savingConfig}
                        onClick={() => {
                          if (!appConfig.maintenanceMode) {
                            setConfirmTarget({ kind: 'enable_maintenance' });
                          } else {
                            void handleToggleConfig('maintenanceMode', false);
                          }
                        }}
                        className={`relative mt-1 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors disabled:opacity-60 ${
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

                <section className="rounded-xl border border-slate-200 bg-white">
                  <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
                    <Megaphone className="h-4 w-4 text-[#0077B6]" aria-hidden="true" />
                    <h2 className="font-display text-base font-bold text-[#0A2540]">
                      Pengumuman Global (Tab Pembaruan)
                    </h2>
                  </div>

                  <form
                    onSubmit={(e) => void handleCreateAnnouncement(e)}
                    className="space-y-3 border-b border-slate-200 p-5"
                  >
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label
                          htmlFor="ann-title"
                          className="block text-xs font-bold text-[#0A2540]"
                        >
                          Judul Pengumuman
                        </label>
                        <input
                          id="ann-title"
                          type="text"
                          required
                          maxLength={120}
                          value={annTitle}
                          onChange={(e) => setAnnTitle(e.target.value)}
                          placeholder="Contoh: Pemeliharaan Server Minggu Pagi"
                          className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-[#0A2540] focus:border-[#0077B6] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="ann-type"
                          className="block text-xs font-bold text-[#0A2540]"
                        >
                          Kategori
                        </label>
                        <select
                          id="ann-type"
                          value={annType}
                          onChange={(e) =>
                            setAnnType(e.target.value as 'info' | 'warning' | 'release')
                          }
                          className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-[#0A2540] focus:border-[#0077B6] focus:outline-none"
                        >
                          <option value="info">Informasi</option>
                          <option value="warning">Peringatan</option>
                          <option value="release">Rilis Baru</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="ann-body"
                        className="block text-xs font-bold text-[#0A2540]"
                      >
                        Isi Pengumuman
                      </label>
                      <textarea
                        id="ann-body"
                        rows={2}
                        required
                        maxLength={1000}
                        value={annBody}
                        onChange={(e) => setAnnBody(e.target.value)}
                        placeholder="Tulis informasi resmi yang akan tampil di tab Pembaruan seluruh pengguna aktif..."
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0A2540] focus:border-[#0077B6] focus:outline-none"
                      />
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={creatingAnnouncement}
                        className="btn-sk-primary inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-4 text-xs font-bold text-white disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {creatingAnnouncement
                            ? 'Menerbitkan...'
                            : 'Terbitkan Pengumuman'}
                        </span>
                      </button>
                    </div>
                  </form>

                  {loadingAnnouncements ? (
                    <div className="p-5 text-xs text-slate-500">Memuat daftar pengumuman...</div>
                  ) : announcements.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      Belum ada pengumuman global yang diterbitkan.
                    </div>
                  ) : (
                    <ul className="divide-y divide-slate-200">
                      {announcements.map((item) => {
                        const isBusy = busyKey === `ann:${item.id}`;
                        return (
                          <li
                            key={item.id}
                            className="flex flex-col justify-between gap-3 px-5 py-3.5 sm:flex-row sm:items-start"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                    item.type === 'warning'
                                      ? 'bg-amber-100 text-amber-800'
                                      : item.type === 'release'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-sky-100 text-[#0077B6]'
                                  }`}
                                >
                                  {item.type}
                                </span>
                                <span
                                  className={`text-[11px] font-bold ${
                                    item.active ? 'text-emerald-700' : 'text-slate-400'
                                  }`}
                                >
                                  {item.active ? 'Aktif' : 'Nonaktif'}
                                </span>
                                <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                                  {formatDateSafe(item.createdAt)}
                                </span>
                              </div>
                              <p className="text-xs font-bold text-[#0A2540]">{item.title}</p>
                              <p className="text-xs leading-relaxed text-slate-600">{item.body}</p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleToggleAnnouncement(item)}
                                className="min-h-[32px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#0A2540] hover:bg-slate-50 disabled:opacity-50"
                              >
                                {item.active ? 'Nonaktifkan' : 'Aktifkan'}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                aria-label={`Hapus pengumuman ${item.title}`}
                                onClick={() =>
                                  setConfirmTarget({
                                    kind: 'delete_announcement',
                                    announcement: item,
                                  })
                                }
                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>

              <div className="space-y-6 lg:col-span-5">
                <section className="rounded-xl border border-slate-200 bg-white">
                  <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
                    <Smartphone className="h-4 w-4 text-[#0077B6]" aria-hidden="true" />
                    <h2 className="font-display text-base font-bold text-[#0A2540]">
                      Versi &amp; Tautan Unduh APK Android
                    </h2>
                  </div>
                  <form
                    onSubmit={(e) => void handleSaveApkConfig(e)}
                    className="space-y-3.5 p-5"
                  >
                    <div>
                      <label
                        htmlFor="apk-version-label"
                        className="block text-xs font-bold text-[#0A2540]"
                      >
                        Label Versi Rilis
                      </label>
                      <input
                        id="apk-version-label"
                        type="text"
                        required
                        maxLength={80}
                        value={apkVersionDraft}
                        onChange={(e) => setApkVersionDraft(e.target.value)}
                        placeholder="v1.1 (Build 2)"
                        className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-[#0A2540] focus:border-[#0077B6] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="apk-download-url"
                        className="block text-xs font-bold text-[#0A2540]"
                      >
                        Tautan Unduh Resmi (https://...)
                      </label>
                      <input
                        id="apk-download-url"
                        type="url"
                        required
                        maxLength={500}
                        value={apkUrlDraft}
                        onChange={(e) => setApkUrlDraft(e.target.value)}
                        placeholder="https://github.com/.../SMessaging.apk"
                        className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-[#0A2540] focus:border-[#0077B6] focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        disabled={savingConfig}
                        onClick={() => void handleResetApkConfig()}
                        className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0A2540] hover:bg-slate-50 disabled:opacity-50"
                      >
                        Reset
                      </button>
                      <button
                        type="submit"
                        disabled={savingConfig}
                        className="btn-sk-primary min-h-[36px] rounded-lg px-4 text-xs font-bold text-white disabled:opacity-50"
                      >
                        Simpan APK
                      </button>
                    </div>
                  </form>
                </section>

                <section className="rounded-xl border border-slate-200 bg-white">
                  <div className="border-b border-slate-200 px-5 py-4">
                    <h2 className="font-display text-base font-bold text-[#0A2540]">
                      Identitas &amp; Kepatuhan Sistem
                    </h2>
                  </div>
                  <dl className="divide-y divide-slate-100 px-5 text-xs">
                    <div className="flex items-center justify-between gap-3 py-3.5">
                      <dt className="text-slate-600">Penyelenggara</dt>
                      <dd className="font-semibold text-[#0A2540]">PT Media Samudera Kepri</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-3.5">
                      <dt className="text-slate-600">Proyek Firebase</dt>
                      <dd className="font-mono font-semibold text-[#0A2540]">
                        {firebaseConfig.projectId || '-'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-3.5">
                      <dt className="text-slate-600">Database Firestore</dt>
                      <dd className="truncate font-mono text-[11px] text-slate-700">
                        {firebaseConfig.firestoreDatabaseId || '(default)'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-3.5">
                      <dt className="text-slate-600">Pembaruan Konfigurasi</dt>
                      <dd className="font-mono text-[11px] text-slate-600 tabular-nums">
                        {formatDateSafe(appConfig.updatedAt)}
                      </dd>
                    </div>
                  </dl>
                </section>
              </div>
            </div>
          )}

          {activeSection === 'audit' && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-col justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter jenis aksi audit"
                    value={auditFilter}
                    onChange={(e) => setAuditFilter(e.target.value as AuditFilter)}
                    className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0A2540] focus:border-[#0077B6] focus:outline-none"
                  >
                    <option value="all">Semua Tindakan ({auditLogs.length})</option>
                    <option value="approve_user">Setujui Akun</option>
                    <option value="activate_user">Aktifkan Akun</option>
                    <option value="suspend_user">Tangguhkan Akun</option>
                    <option value="change_role">Ubah Peran</option>
                    <option value="delete_user">Hapus Akun</option>
                    <option value="delete_group">Tutup Grup (PSE)</option>
                    <option value="update_config">Ubah Konfigurasi</option>
                    <option value="manage_announcement">Kelola Pengumuman</option>
                  </select>

                  <div className="relative w-full sm:w-64">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="Cari target, operator, atau detail..."
                      className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-xs text-[#0A2540] placeholder:text-slate-400 focus:border-[#0077B6] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleExportAuditCsv}
                  disabled={filteredAuditLogs.length === 0}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0A2540] hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ekspor CSV</span>
                </button>
              </div>

              {filteredAuditLogs.length === 0 ? (
                <div className="px-6 py-12 text-center text-sm text-slate-600">
                  Belum ada catatan audit tindakan operator yang cocok dengan filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                        <th scope="col" className="px-5 py-3">Waktu</th>
                        <th scope="col" className="px-4 py-3">Tindakan</th>
                        <th scope="col" className="px-4 py-3">Target</th>
                        <th scope="col" className="px-4 py-3">Keterangan</th>
                        <th scope="col" className="px-5 py-3">Operator</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredAuditLogs.map((entry) => {
                        const badge = AUDIT_ACTION_LABELS[entry.action];
                        return (
                          <tr key={entry.id} className="hover:bg-slate-50/70">
                            <td className="px-5 py-3 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                              {formatDateSafe(entry.createdAt)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className={`font-bold ${badge.textClass}`}>
                                {badge.label}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-semibold text-[#0A2540]">
                              {entry.targetLabel}
                            </td>
                            <td className="max-w-xs px-4 py-3 text-slate-600">
                              {entry.details || '-'}
                            </td>
                            <td className="px-5 py-3 text-slate-700 whitespace-nowrap">
                              {entry.actorName}
                              {entry.actorEmail ? (
                                <span className="block text-[11px] text-slate-500">
                                  {entry.actorEmail}
                                </span>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </main>
      </div>

      {inspectedUser && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setInspectedUserId(null)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={`Detail pengguna ${inspectedUser.displayName}`}
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="font-display text-base font-bold text-[#0A2540]">
                Detail Akun Pengguna
              </h2>
              <button
                type="button"
                onClick={() => setInspectedUserId(null)}
                aria-label="Tutup panel detail pengguna"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#0A2540]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="custom-scrollbar flex-1 space-y-6 overflow-y-auto p-5">
              <div className="flex items-center gap-3.5">
                <Avatar
                  name={inspectedUser.displayName}
                  colorClass={inspectedUser.avatarColor}
                  size="lg"
                  isOnline={inspectedUser.isOnline}
                  showPresence={inspectedUser.status === 'active'}
                />
                <div className="min-w-0">
                  <p className="truncate font-display text-lg font-extrabold text-[#0A2540]">
                    {inspectedUser.displayName}
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    {renderAccountStatusLabel(inspectedUser.status)}
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-xs font-semibold text-slate-600 uppercase">
                      {inspectedUser.role}
                    </span>
                  </div>
                </div>
              </div>

              <dl className="divide-y divide-slate-100 border-y border-slate-200 text-xs">
                <div className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-slate-600">Nomor Telepon</dt>
                  <dd className="flex items-center gap-2 font-mono font-semibold text-[#0A2540] tabular-nums">
                    <span>{inspectedUser.phoneNumber || '-'}</span>
                    {toTelUri(inspectedUser.phoneNumber) && (
                      <a
                        href={toTelUri(inspectedUser.phoneNumber) || '#'}
                        className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 font-sans text-[11px] font-bold text-[#0077B6] hover:bg-sky-100"
                      >
                        <Phone className="h-3 w-3" aria-hidden="true" />
                        <span>Hubungi</span>
                      </a>
                    )}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-slate-600">Negara / Kode</dt>
                  <dd className="font-medium text-[#0A2540]">
                    {inspectedUser.countryName ||
                      findCountryByDialCode(
                        inspectedUser.countryCode || inspectedUser.phoneNumber
                      )?.nameId ||
                      '-'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-slate-600">Email</dt>
                  <dd className="truncate font-medium text-[#0A2540]">
                    {inspectedUser.email || '-'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-slate-600">Metode &amp; Verifikasi</dt>
                  <dd className="flex items-center gap-1.5">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {inspectedUser.authProvider === 'google' ? 'Google' : 'Email'}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${
                        inspectedUser.emailVerified !== false
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {inspectedUser.emailVerified !== false
                        ? 'Email Terverifikasi'
                        : 'Belum Verifikasi'}
                    </span>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-slate-600">Enkripsi Perangkat (E2EE)</dt>
                  <dd>
                    {inspectedUser.e2eePublicKey ? (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        <span>Kunci E2EE Aktif</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        Belum ada kunci E2EE
                      </span>
                    )}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-slate-600">UID Akun</dt>
                  <dd className="flex items-center gap-1.5">
                    <span className="max-w-[190px] truncate font-mono text-[11px] text-slate-700">
                      {inspectedUser.uid}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyValue(inspectedUser.uid)}
                      aria-label="Salin UID pengguna"
                      className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-[#0A2540]"
                    >
                      {copiedIdValue === inspectedUser.uid ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-slate-600">Tanggal Daftar</dt>
                  <dd className="font-mono text-[11px] text-slate-700 tabular-nums">
                    {formatDateSafe(inspectedUser.createdAt)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-slate-600">Terakhir Aktif</dt>
                  <dd className="font-mono text-[11px] text-slate-700 tabular-nums">
                    {formatDateSafe(inspectedUser.lastSeenAt)}
                  </dd>
                </div>
                {inspectedUser.bio && (
                  <div className="py-3">
                    <dt className="text-slate-600">Bio / Keterangan</dt>
                    <dd className="mt-1 text-xs leading-relaxed text-[#0A2540]">
                      {inspectedUser.bio}
                    </dd>
                  </div>
                )}
              </dl>

              {inspectedUser.uid === actorUid ? (
                <p className="rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-medium text-[#0A2540]">
                  Ini adalah akun operator yang sedang Anda gunakan. Perubahan peran atau penghapusan diri sendiri dinonaktifkan untuk keamanan sesi.
                </p>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="drawer-user-role"
                      className="block text-xs font-bold text-[#0A2540]"
                    >
                      Peran Akses
                    </label>
                    <select
                      id="drawer-user-role"
                      disabled={busyKey === `user:${inspectedUser.uid}`}
                      value={inspectedUser.role}
                      onChange={(e) => {
                        const nextRole: UserRole =
                          e.target.value === 'admin' ? 'admin' : 'member';
                        void handleUpdateUser(
                          inspectedUser,
                          { role: nextRole, status: inspectedUser.status },
                          'change_role',
                          `Peran ${inspectedUser.displayName} diubah menjadi ${nextRole}.`,
                          `Peran diubah menjadi ${nextRole}`
                        );
                      }}
                      className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0A2540]"
                    >
                      <option value="member">Member (Pengguna Standar)</option>
                      <option value="admin">Admin (Operator Konsol)</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {inspectedUser.status !== 'active' ? (
                      <button
                        type="button"
                        disabled={busyKey === `user:${inspectedUser.uid}`}
                        onClick={() => {
                          if (inspectedUser.status === 'pending') {
                            handleApproveApplicant(inspectedUser);
                          } else {
                            void handleUpdateUser(
                              inspectedUser,
                              { role: inspectedUser.role, status: 'active' },
                              'activate_user',
                              `Akun ${inspectedUser.displayName} diaktifkan.`,
                              `Mengaktifkan akun (${inspectedUser.phoneNumber})`
                            );
                          }
                        }}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <UserCheck className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {inspectedUser.status === 'pending' ? 'Setujui Akun' : 'Aktifkan'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyKey === `user:${inspectedUser.uid}`}
                        onClick={() =>
                          void handleUpdateUser(
                            inspectedUser,
                            { role: inspectedUser.role, status: 'suspended' },
                            'suspend_user',
                            `Akun ${inspectedUser.displayName} ditangguhkan.`,
                            `Menangguhkan akun (${inspectedUser.phoneNumber})`
                          )
                        }
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 text-xs font-bold text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                      >
                        <ShieldOff className="h-4 w-4" aria-hidden="true" />
                        <span>Tangguhkan</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busyKey === `user:${inspectedUser.uid}`}
                      onClick={() =>
                        setConfirmTarget({ kind: 'delete_user', user: inspectedUser })
                      }
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>Hapus Akun</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {inspectedGroup && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setInspectedGroupId(null)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={`Inspeksi grup ${inspectedGroup.title}`}
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="font-display text-base font-bold text-[#0A2540]">
                Inspeksi Grup Obrolan
              </h2>
              <button
                type="button"
                onClick={() => setInspectedGroupId(null)}
                aria-label="Tutup panel inspeksi grup"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#0A2540]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="custom-scrollbar flex-1 space-y-6 overflow-y-auto p-5">
              <div>
                <h3 className="font-display text-lg font-extrabold text-[#0A2540]">
                  {inspectedGroup.title}
                </h3>
                {inspectedGroup.subtitle && (
                  <p className="mt-1 text-xs text-slate-600">{inspectedGroup.subtitle}</p>
                )}
              </div>

              <dl className="divide-y divide-slate-100 border-y border-slate-200 text-xs">
                <div className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-slate-600">ID Grup</dt>
                  <dd className="flex items-center gap-1.5">
                    <span className="max-w-[190px] truncate font-mono text-[11px] text-slate-700">
                      {inspectedGroup.id}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyValue(inspectedGroup.id)}
                      aria-label="Salin ID grup"
                      className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-[#0A2540]"
                    >
                      {copiedIdValue === inspectedGroup.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-slate-600">Pembuat Grup</dt>
                  <dd className="font-semibold text-[#0A2540]">
                    {(inspectedGroup.createdBy &&
                      usersById.get(inspectedGroup.createdBy)?.displayName) ||
                      inspectedGroup.createdBy ||
                      '-'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-slate-600">Jumlah Anggota</dt>
                  <dd className="font-mono font-bold text-[#0A2540] tabular-nums">
                    {inspectedGroup.participantCount}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-slate-600">Aktivitas Terakhir</dt>
                  <dd className="font-mono text-[11px] text-slate-700 tabular-nums">
                    {formatDateSafe(inspectedGroup.lastMessageAt || inspectedGroup.createdAt)}
                  </dd>
                </div>
              </dl>

              <div>
                <h4 className="text-xs font-bold text-[#0A2540]">
                  Daftar Anggota ({inspectedGroup.participantIds.length})
                </h4>
                <ul className="mt-2.5 divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {inspectedGroup.participantIds.map((pid) => {
                    const member = usersById.get(pid);
                    return (
                      <li key={pid}>
                        {member ? (
                          <button
                            type="button"
                            onClick={() => {
                              setInspectedGroupId(null);
                              setInspectedUserId(member.uid);
                            }}
                            className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-slate-50"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <Avatar
                                name={member.displayName}
                                colorClass={member.avatarColor}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-[#0A2540]">
                                  {member.displayName}
                                </p>
                                <p className="truncate font-mono text-[11px] text-slate-500 tabular-nums">
                                  {member.phoneNumber || member.email}
                                </p>
                              </div>
                            </div>
                            {renderAccountStatusLabel(member.status)}
                          </button>
                        ) : (
                          <div className="px-3.5 py-2.5 font-mono text-[11px] text-slate-500">
                            {pid}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="border-t border-slate-200 pt-4">
                <button
                  type="button"
                  disabled={busyKey === `group:${inspectedGroup.id}`}
                  onClick={() =>
                    setConfirmTarget({ kind: 'delete_group', group: inspectedGroup })
                  }
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  <MessageSquareOff className="h-4 w-4" aria-hidden="true" />
                  <span>Tutup &amp; Hapus Grup (Penegakan PSE)</span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {inspectedFeedback && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setInspectedFeedbackId(null)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={`Detail laporan ${inspectedFeedback.title}`}
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="font-display text-base font-bold text-[#0A2540]">
                Detail Laporan Pengguna
              </h2>
              <button
                type="button"
                onClick={() => setInspectedFeedbackId(null)}
                aria-label="Tutup panel detail laporan"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#0A2540]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="custom-scrollbar flex-1 space-y-5 overflow-y-auto p-5">
              <div>
                <p
                  className={`text-xs font-bold ${
                    inspectedFeedback.kind === 'bug' ? 'text-rose-700' : 'text-[#0077B6]'
                  }`}
                >
                  {inspectedFeedback.kind === 'bug' ? 'Laporan Kendala Teknis' : 'Saran Pengembangan'}
                </p>
                <h3 className="mt-1 font-display text-lg font-extrabold text-[#0A2540]">
                  {inspectedFeedback.title}
                </h3>
              </div>

              <dl className="divide-y divide-slate-100 border-y border-slate-200 text-xs">
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-slate-600">Pelapor</dt>
                  <dd className="font-semibold text-[#0A2540]">
                    {inspectedFeedback.reporterName}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-slate-600">Perangkat / Versi</dt>
                  <dd className="text-slate-700">
                    {inspectedFeedback.platform} · {inspectedFeedback.appVersion}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-slate-600">Waktu Kirim</dt>
                  <dd className="font-mono text-[11px] text-slate-700 tabular-nums">
                    {formatDateSafe(inspectedFeedback.createdAt)}
                  </dd>
                </div>
              </dl>

              <div>
                <p className="text-xs font-bold text-[#0A2540]">Uraian Lengkap</p>
                <p className="mt-2 whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-[#0A2540]">
                  {inspectedFeedback.details}
                </p>
              </div>

              <div className="flex items-center gap-2.5 border-t border-slate-200 pt-4">
                {inspectedFeedback.reporterUid && usersById.has(inspectedFeedback.reporterUid) && (
                  <button
                    type="button"
                    onClick={() => {
                      const uid = inspectedFeedback.reporterUid;
                      setInspectedFeedbackId(null);
                      setInspectedUserId(uid);
                    }}
                    className="min-h-[40px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0A2540] hover:bg-slate-50"
                  >
                    Lihat Profil Pelapor
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyKey === `feedback:${inspectedFeedback.id}`}
                  onClick={() =>
                    setConfirmTarget({ kind: 'delete_feedback', entry: inspectedFeedback })
                  }
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Tandai Selesai</span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      <ConfirmDialog
        open={confirmTarget !== null}
        title={
          confirmTarget?.kind === 'delete_group'
            ? `Tutup & Hapus Grup "${confirmTarget.group.title}"?`
            : confirmTarget?.kind === 'delete_feedback'
              ? `Tandai Laporan "${confirmTarget.entry.title}" Selesai?`
              : confirmTarget?.kind === 'delete_announcement'
                ? `Hapus Pengumuman "${confirmTarget.announcement.title}"?`
                : confirmTarget?.kind === 'approve_unverified_user'
                  ? `Setujui "${confirmTarget.user.displayName}" Tanpa Verifikasi Email?`
                  : confirmTarget?.kind === 'batch_approve_unverified'
                    ? `Setujui ${selectedPendingUids.length} Pendaftar (${confirmTarget.count} Belum Verifikasi Email)?`
                    : confirmTarget?.kind === 'enable_maintenance'
                      ? 'Aktifkan Mode Pemeliharaan Global?'
                      : `Hapus Akun "${confirmTarget?.user.displayName ?? ''}"?`
        }
        description={
          confirmTarget?.kind === 'delete_group'
            ? 'Grup ini beserta seluruh pesan dan indikator di dalamnya akan dihapus permanen untuk kepatuhan aturan platform.'
            : confirmTarget?.kind === 'delete_feedback'
              ? 'Laporan ini akan dihapus dari antrean masukan pengguna setelah ditindaklanjuti.'
              : confirmTarget?.kind === 'delete_announcement'
                ? 'Pengumuman ini akan dihapus permanen dan tidak lagi tampil di aplikasi pengguna.'
                : confirmTarget?.kind === 'approve_unverified_user'
                  ? 'Email pendaftar ini belum diverifikasi. Tetap setujui dan aktifkan akun ini?'
                  : confirmTarget?.kind === 'batch_approve_unverified'
                    ? `Terdapat ${confirmTarget.count} akun terpilih yang emailnya belum terverifikasi. Tetap lanjutkan persetujuan massal?`
                    : confirmTarget?.kind === 'enable_maintenance'
                      ? 'Seluruh pengguna non-admin tidak akan dapat mengakses ruang obrolan maupun panggilan hingga mode pemeliharaan dimatikan kembali.'
                      : 'Dokumen profil dan subkoleksi data akun ini akan dihapus dari direktori SMessaging.'
        }
        confirmLabel={
          confirmTarget?.kind === 'delete_group'
            ? 'Ya, Hapus Grup'
            : confirmTarget?.kind === 'delete_feedback'
              ? 'Ya, Tandai Selesai'
              : confirmTarget?.kind === 'delete_announcement'
                ? 'Ya, Hapus Pengumuman'
                : confirmTarget?.kind === 'approve_unverified_user' ||
                    confirmTarget?.kind === 'batch_approve_unverified'
                  ? 'Ya, Tetap Setujui'
                  : confirmTarget?.kind === 'enable_maintenance'
                    ? 'Ya, Aktifkan Pemeliharaan'
                    : 'Ya, Hapus Akun'
        }
        tone={
          confirmTarget?.kind === 'delete_feedback' ||
          confirmTarget?.kind === 'approve_unverified_user' ||
          confirmTarget?.kind === 'batch_approve_unverified'
            ? 'primary'
            : 'danger'
        }
        onConfirm={() => void handleConfirmAction()}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}

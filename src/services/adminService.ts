import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { SMESSAGING_ANDROID_APK_URL } from '../config/appLinks';
import {
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  requireFirebaseServices,
} from '../lib/firebase';
import type {
  AppGlobalConfig,
  GlobalAnnouncement,
  RegistrationMode,
  SponsorConfig,
  UserAccountStatus,
  UserRole,
} from '../types/messaging';
import { pickAvatarColor } from '../utils/validation';
import { syncUserDirectoryRecord } from './authService';
import { deleteFirestoreChatThread } from './firestoreChatService';

export interface AdminUserRecord {
  uid: string;
  displayName: string;
  email: string;
  phoneNumber: string;
  bio: string;
  avatarColor: string;
  role: UserRole;
  status: UserAccountStatus;
  isOnline: boolean;
  authProvider?: 'email' | 'google' | 'anonymous';
  emailVerified?: boolean;
  countryCode?: string;
  countryName?: string;
  e2eePublicKey?: string;
  lastSeenAt?: string;
  createdAt?: string;
}

export interface AdminGroupRecord {
  id: string;
  title: string;
  subtitle?: string;
  participantCount: number;
  participantIds: string[];
  createdBy?: string;
  lastMessageText?: string;
  lastMessageAt?: string;
  createdAt?: string;
}

export type AdminAuditAction =
  | 'approve_user'
  | 'suspend_user'
  | 'activate_user'
  | 'change_role'
  | 'delete_user'
  | 'delete_group'
  | 'update_config'
  | 'manage_announcement';

export interface AdminAuditLogRecord {
  id: string;
  actorUid: string;
  actorEmail?: string;
  actorName: string;
  action: AdminAuditAction;
  targetType: 'user' | 'group' | 'config' | 'announcement';
  targetId: string;
  targetLabel: string;
  details?: string;
  createdAt?: string;
}

export interface AdminFeedbackRecord {
  id: string;
  reporterUid: string;
  reporterName: string;
  kind: 'bug' | 'suggestion';
  title: string;
  details: string;
  appVersion: string;
  platform: string;
  createdAt?: string;
}

export const DEFAULT_SPONSOR_CONFIG: SponsorConfig = {
  enabled: true,
  pillLabel: '',
  title: '',
  description: '',
  ctaLabel: '',
  ctaUrl: '',
};

export const DEFAULT_APP_CONFIG: AppGlobalConfig = {
  allowRegistration: true,
  registrationMode: 'auto_after_email_verification',
  maintenanceMode: false,
  apkVersionLabel: 'v1.3 (Build 4)',
  apkDownloadUrl: SMESSAGING_ANDROID_APK_URL,
  sponsorConfig: DEFAULT_SPONSOR_CONFIG,
};

function toIsoString(value: unknown): string | undefined {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return undefined;
}

function toMillis(value: unknown): number {
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return 0;
}

function normalizeRole(raw: unknown): UserRole {
  return raw === 'admin' ? 'admin' : 'member';
}

function normalizeStatus(raw: unknown): UserAccountStatus {
  if (raw === 'active' || raw === 'suspended') return raw;
  return 'pending';
}

function normalizeRegistrationMode(
  rawMode: unknown,
  rawAllowRegistration: unknown
): RegistrationMode {
  if (
    rawMode === 'manual_verified' ||
    rawMode === 'auto_after_email_verification' ||
    rawMode === 'closed'
  ) {
    return rawMode;
  }
  return rawAllowRegistration === false ? 'closed' : 'manual_verified';
}

function parseSponsorConfig(raw: unknown): SponsorConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SPONSOR_CONFIG };
  }
  const obj = raw as Record<string, unknown>;
  const rawCtaUrl = typeof obj.ctaUrl === 'string' ? obj.ctaUrl.trim().slice(0, 500) : '';
  const safeCtaUrl = /^https?:\/\//i.test(rawCtaUrl) ? rawCtaUrl : '';
  return {
    enabled: obj.enabled !== false,
    pillLabel: typeof obj.pillLabel === 'string' ? obj.pillLabel.slice(0, 40) : '',
    title: typeof obj.title === 'string' ? obj.title.slice(0, 100) : '',
    description: typeof obj.description === 'string' ? obj.description.slice(0, 240) : '',
    ctaLabel: typeof obj.ctaLabel === 'string' ? obj.ctaLabel.slice(0, 40) : '',
    ctaUrl: safeCtaUrl,
  };
}

function parseAppConfig(data: Record<string, unknown>): AppGlobalConfig {
  const registrationMode = normalizeRegistrationMode(
    data.registrationMode,
    data.allowRegistration
  );
  const rawApkUrl =
    typeof data.apkDownloadUrl === 'string' ? data.apkDownloadUrl.trim().slice(0, 500) : '';
  const LEGACY_APK_URLS = new Set([
    'https://github.com/SAMUDERAKEPRI/SK-Messaging-App/releases/download/v1.0.0/SMessaging-v1.0.0-build1.apk',
    'https://github.com/SAMUDERAKEPRI/SK-Messaging-App/releases/download/v1.1/SMessaging-v1.1-build2.apk',
    'https://github.com/SAMUDERAKEPRI/SK-Messaging-App/releases/download/v1.2/SMessaging-v1.2-build3.apk',
  ]);
  const safeApkUrl =
    rawApkUrl && /^https:\/\//i.test(rawApkUrl) && !LEGACY_APK_URLS.has(rawApkUrl)
      ? rawApkUrl
      : SMESSAGING_ANDROID_APK_URL;
  const LEGACY_VERSION_LABELS = new Set([
    'v1.0.0 (Build 1)',
    'v1.1 (Build 2)',
    'v1.2 (Build 3)',
  ]);
  const apkVersionLabel =
    typeof data.apkVersionLabel === 'string' &&
    data.apkVersionLabel.trim() &&
    !LEGACY_VERSION_LABELS.has(data.apkVersionLabel.trim())
      ? data.apkVersionLabel.trim().slice(0, 80)
      : DEFAULT_APP_CONFIG.apkVersionLabel;

  return {
    allowRegistration: registrationMode !== 'closed' && data.allowRegistration !== false,
    registrationMode,
    maintenanceMode: data.maintenanceMode === true,
    apkVersionLabel,
    apkDownloadUrl: safeApkUrl,
    sponsorConfig: parseSponsorConfig(data.sponsorConfig),
    updatedAt: toIsoString(data.updatedAt),
  };
}

const STATUS_SORT_ORDER: Record<UserAccountStatus, number> = {
  pending: 0,
  active: 1,
  suspended: 2,
};

export function sortAdminUsers(users: AdminUserRecord[]): AdminUserRecord[] {
  return [...users].sort((a, b) => {
    const statusDiff = STATUS_SORT_ORDER[a.status] - STATUS_SORT_ORDER[b.status];
    if (statusDiff !== 0) return statusDiff;
    return a.displayName.localeCompare(b.displayName, 'id-ID');
  });
}

export async function getAppConfigOnce(): Promise<AppGlobalConfig> {
  if (!isFirebaseConfigured) return DEFAULT_APP_CONFIG;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return DEFAULT_APP_CONFIG;
  }
  try {
    const { db } = requireFirebaseServices();
    const snap = await getDoc(doc(db, 'settings', 'app_config'));
    if (!snap.exists()) {
      return DEFAULT_APP_CONFIG;
    }
    return parseAppConfig(snap.data() as Record<string, unknown>);
  } catch {
    return DEFAULT_APP_CONFIG;
  }
}

export function subscribeAppConfig(
  onConfig: (config: AppGlobalConfig) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured) {
    onConfig(DEFAULT_APP_CONFIG);
    return () => {};
  }
  try {
    const { db } = requireFirebaseServices();
    const path = 'settings/app_config';

    return onSnapshot(
      doc(db, 'settings', 'app_config'),
      (snap) => {
        if (!snap.exists()) {
          onConfig(DEFAULT_APP_CONFIG);
          return;
        }
        onConfig(parseAppConfig(snap.data() as Record<string, unknown>));
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, path);
        } catch (wrapped) {
          onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  } catch (err) {
    onError?.(err instanceof Error ? err : new Error(String(err)));
    return () => {};
  }
}

export async function updateAppGlobalConfig(next: {
  allowRegistration?: boolean;
  registrationMode?: RegistrationMode;
  maintenanceMode: boolean;
  apkVersionLabel?: string;
  apkDownloadUrl?: string;
  sponsorConfig?: SponsorConfig;
}): Promise<void> {
  const { db } = requireFirebaseServices();
  const path = 'settings/app_config';
  try {
    const current = await getAppConfigOnce();
    const resolvedMode: RegistrationMode = next.registrationMode
      ? next.registrationMode
      : next.allowRegistration === false
        ? 'closed'
        : next.allowRegistration === true && current.registrationMode === 'closed'
          ? 'manual_verified'
          : current.registrationMode;

    const resolvedAllowReg = resolvedMode !== 'closed';
    const rawApkUrl = (next.apkDownloadUrl ?? current.apkDownloadUrl ?? SMESSAGING_ANDROID_APK_URL)
      .trim()
      .slice(0, 500);
    const safeApkUrl =
      rawApkUrl === '' || /^https:\/\//i.test(rawApkUrl)
        ? rawApkUrl
        : SMESSAGING_ANDROID_APK_URL;
    const safeApkVersion = (
      next.apkVersionLabel ??
      current.apkVersionLabel ??
      DEFAULT_APP_CONFIG.apkVersionLabel ??
      'v1.3 (Build 4)'
    )
      .trim()
      .slice(0, 80);

    const sponsorSrc = next.sponsorConfig ?? current.sponsorConfig ?? DEFAULT_SPONSOR_CONFIG;
    const rawCtaUrl = (sponsorSrc.ctaUrl ?? '').trim().slice(0, 500);
    const safeCtaUrl = rawCtaUrl === '' || /^https?:\/\//i.test(rawCtaUrl) ? rawCtaUrl : '';

    await setDoc(doc(db, 'settings', 'app_config'), {
      allowRegistration: resolvedAllowReg,
      registrationMode: resolvedMode,
      maintenanceMode: Boolean(next.maintenanceMode),
      apkVersionLabel: safeApkVersion,
      apkDownloadUrl: safeApkUrl,
      sponsorConfig: {
        enabled: sponsorSrc.enabled !== false,
        pillLabel: (sponsorSrc.pillLabel ?? '').trim().slice(0, 40),
        title: (sponsorSrc.title ?? '').trim().slice(0, 100),
        description: (sponsorSrc.description ?? '').trim().slice(0, 240),
        ctaLabel: (sponsorSrc.ctaLabel ?? '').trim().slice(0, 40),
        ctaUrl: safeCtaUrl,
      },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeAllUsersForAdmin(
  onUsers: (users: AdminUserRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  try {
    const { db } = requireFirebaseServices();
    const path = 'users';

    return onSnapshot(
      collection(db, path),
      (snapshot) => {
        const list: AdminUserRecord[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          const rawPhone =
            typeof d.phoneNumber === 'string' &&
            d.phoneNumber.trim() &&
            d.phoneNumber.trim() !== '+6200000000'
              ? d.phoneNumber.trim()
              : '-';
          const provider =
            d.authProvider === 'google' || d.authProvider === 'anonymous'
              ? d.authProvider
              : 'email';

          return {
            uid: docSnap.id,
            displayName:
              typeof d.displayName === 'string'
                ? d.displayName
                : 'Anggota SMessaging',
            email: typeof d.email === 'string' ? d.email : '',
            phoneNumber: rawPhone,
            bio: typeof d.bio === 'string' ? d.bio : '',
            avatarColor:
              typeof d.avatarColor === 'string' && d.avatarColor
                ? d.avatarColor
                : pickAvatarColor(docSnap.id),
            role: normalizeRole(d.role),
            status: normalizeStatus(d.status),
            isOnline: Boolean(d.online ?? d.isOnline),
            authProvider: provider,
            emailVerified:
              typeof d.emailVerified === 'boolean'
                ? d.emailVerified
                : provider === 'google'
                  ? true
                  : normalizeStatus(d.status) === 'active',
            countryCode: typeof d.countryCode === 'string' ? d.countryCode : undefined,
            countryName: typeof d.countryName === 'string' ? d.countryName : undefined,
            e2eePublicKey:
              typeof d.e2eePublicKey === 'string' && d.e2eePublicKey.trim()
                ? d.e2eePublicKey
                : undefined,
            lastSeenAt: toIsoString(d.lastSeen ?? d.lastSeenAt),
            createdAt: toIsoString(d.createdAt),
          };
        });
        onUsers(sortAdminUsers(list));
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  } catch (err) {
    onError?.(err instanceof Error ? err : new Error(String(err)));
    return () => {};
  }
}

export async function updateUserRoleAndStatus(
  uid: string,
  updates: { role: UserRole; status: UserAccountStatus }
): Promise<void> {
  const { db } = requireFirebaseServices();
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      role: updates.role,
      status: updates.status,
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(doc(db, 'users', uid)).catch(() => null);
    if (snap?.exists()) {
      const d = snap.data() as Record<string, unknown>;
      await syncUserDirectoryRecord({
        uid,
        displayName:
          typeof d.displayName === 'string' && d.displayName.trim()
            ? d.displayName
            : 'Anggota SMessaging',
        email: typeof d.email === 'string' ? d.email : undefined,
        phoneNumber: typeof d.phoneNumber === 'string' ? d.phoneNumber : undefined,
        phoneNormalized:
          typeof d.phoneNormalized === 'string' ? d.phoneNormalized : undefined,
        photoURL: typeof d.photoURL === 'string' ? d.photoURL : undefined,
        bio: typeof d.bio === 'string' ? d.bio : undefined,
        avatarColor: typeof d.avatarColor === 'string' ? d.avatarColor : undefined,
        ...(typeof d.e2eePublicKey === 'string' && d.e2eePublicKey.trim()
          ? { e2eePublicKey: d.e2eePublicKey }
          : {}),
        role: updates.role,
        status: updates.status,
        online: Boolean(d.online),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserAccountAsAdmin(uid: string): Promise<void> {
  const { db } = requireFirebaseServices();
  const path = `users/${uid}`;
  const subcollections = [
    'contacts',
    'scheduledCalls',
    'settings',
    'callLogs',
    'pushTokens',
  ] as const;

  for (const sub of subcollections) {
    try {
      const snap = await getDocs(collection(db, 'users', uid, sub));
      for (const docSnap of snap.docs) {
        await deleteDoc(docSnap.ref);
      }
    } catch {
      // Lanjutkan menghapus dokumen utama jika subkoleksi kosong atau tidak memiliki izin parsial.
    }
  }

  try {
    await deleteDoc(doc(db, 'user_directory', uid));
  } catch {
    // Abaikan jika indeks user_directory tidak ada.
  }

  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeAllGroupsForAdmin(
  onGroups: (groups: AdminGroupRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  try {
    const { db } = requireFirebaseServices();
    const path = 'chats';
    const q = query(collection(db, path), where('type', '==', 'group'));

    return onSnapshot(
      q,
      (snapshot) => {
        const groups = snapshot.docs
          .map((docSnap) => {
            const d = docSnap.data();
            const participantIds = Array.isArray(d.participantIds)
              ? d.participantIds.filter(
                  (item): item is string => typeof item === 'string'
                )
              : [];
            return {
              id: docSnap.id,
              title:
                typeof d.title === 'string' && d.title.trim()
                  ? d.title.trim()
                  : 'Grup SMessaging',
              subtitle:
                typeof d.subtitle === 'string' && d.subtitle.trim()
                  ? d.subtitle.trim()
                  : undefined,
              participantCount: participantIds.length,
              participantIds,
              createdBy:
                typeof d.createdBy === 'string'
                  ? d.createdBy
                  : typeof d.ownerId === 'string'
                    ? d.ownerId
                    : undefined,
              lastMessageText:
                typeof d.lastMessageText === 'string' && d.lastMessageText.trim()
                  ? d.lastMessageText.trim()
                  : undefined,
              lastMessageAt: toIsoString(d.lastMessageAt ?? d.updatedAt),
              createdAt: toIsoString(d.createdAt),
              _sortMs: toMillis(d.lastMessageAt ?? d.updatedAt ?? d.createdAt),
            };
          })
          .sort((a, b) => b._sortMs - a._sortMs)
          .map(({ _sortMs: _unused, ...rest }) => rest);

        onGroups(groups);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  } catch (err) {
    onError?.(err instanceof Error ? err : new Error(String(err)));
    return () => {};
  }
}

export async function deleteGroupAsAdmin(chatId: string): Promise<void> {
  await deleteFirestoreChatThread(chatId);
}

export async function recordAdminAuditLog(params: {
  actorUid: string;
  actorEmail?: string;
  actorName: string;
  action: AdminAuditAction;
  targetType: 'user' | 'group' | 'config' | 'announcement';
  targetId: string;
  targetLabel: string;
  details?: string;
}): Promise<void> {
  if (!isFirebaseConfigured) return;
  const logId = `audit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `admin_audit_logs/${logId}`;

  try {
    const { db } = requireFirebaseServices();
    await setDoc(doc(db, 'admin_audit_logs', logId), {
      id: logId,
      actorUid: params.actorUid.slice(0, 128),
      ...(params.actorEmail
        ? { actorEmail: params.actorEmail.trim().slice(0, 160) }
        : {}),
      actorName: (params.actorName.trim() || 'Admin Operator').slice(0, 80),
      action: params.action,
      targetType: params.targetType,
      targetId: (params.targetId.trim() || 'system').slice(0, 128),
      targetLabel: (params.targetLabel.trim() || 'Sistem').slice(0, 160),
      ...(params.details
        ? { details: params.details.trim().slice(0, 400) }
        : {}),
      createdAt: serverTimestamp(),
    });
  } catch {
    void path;
  }
}

export function subscribeAdminAuditLogs(
  onLogs: (logs: AdminAuditLogRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  try {
    const { db } = requireFirebaseServices();
    const path = 'admin_audit_logs';
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(60)
    );

    return onSnapshot(
      q,
      (snapshot) => {
        const logs: AdminAuditLogRecord[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          const rawAction = d.action;
          const action: AdminAuditAction =
            rawAction === 'approve_user' ||
            rawAction === 'suspend_user' ||
            rawAction === 'activate_user' ||
            rawAction === 'change_role' ||
            rawAction === 'delete_user' ||
            rawAction === 'delete_group' ||
            rawAction === 'update_config' ||
            rawAction === 'manage_announcement'
              ? rawAction
              : 'update_config';
          const targetType =
            d.targetType === 'user' ||
            d.targetType === 'group' ||
            d.targetType === 'announcement'
              ? d.targetType
              : 'config';

          return {
            id: docSnap.id,
            actorUid: typeof d.actorUid === 'string' ? d.actorUid : '',
            actorEmail:
              typeof d.actorEmail === 'string' ? d.actorEmail : undefined,
            actorName:
              typeof d.actorName === 'string'
                ? d.actorName
                : 'Admin Operator',
            action,
            targetType,
            targetId: typeof d.targetId === 'string' ? d.targetId : '',
            targetLabel:
              typeof d.targetLabel === 'string' ? d.targetLabel : '-',
            details: typeof d.details === 'string' ? d.details : undefined,
            createdAt: toIsoString(d.createdAt),
          };
        });
        onLogs(logs);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  } catch (err) {
    onError?.(err instanceof Error ? err : new Error(String(err)));
    return () => {};
  }
}

export function subscribeFeedbackForAdmin(
  onFeedback: (entries: AdminFeedbackRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  try {
    const { db } = requireFirebaseServices();
    const path = 'feedback';
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(80)
    );

    return onSnapshot(
      q,
      (snapshot) => {
        const list: AdminFeedbackRecord[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            reporterUid: typeof d.reporterUid === 'string' ? d.reporterUid : '',
            reporterName:
              typeof d.reporterName === 'string' && d.reporterName.trim()
                ? d.reporterName.trim()
                : 'Pengguna SMessaging',
            kind: d.kind === 'suggestion' ? 'suggestion' : 'bug',
            title:
              typeof d.title === 'string' && d.title.trim()
                ? d.title.trim()
                : 'Masukan SMessaging',
            details: typeof d.details === 'string' ? d.details : '',
            appVersion:
              typeof d.appVersion === 'string' ? d.appVersion : '1.3 (Build 4)',
            platform: typeof d.platform === 'string' ? d.platform : 'Web',
            createdAt: toIsoString(d.createdAt ?? d.createdAtClient),
          };
        });
        onFeedback(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  } catch (err) {
    onError?.(err instanceof Error ? err : new Error(String(err)));
    return () => {};
  }
}

export async function deleteFeedbackAsAdmin(feedbackId: string): Promise<void> {
  const { db } = requireFirebaseServices();
  const path = `feedback/${feedbackId}`;
  try {
    await deleteDoc(doc(db, 'feedback', feedbackId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function mapAnnouncementDoc(id: string, d: Record<string, unknown>): GlobalAnnouncement {
  const type =
    d.type === 'warning' || d.type === 'release' ? d.type : 'info';
  return {
    id,
    title: typeof d.title === 'string' ? d.title : '',
    body: typeof d.body === 'string' ? d.body : '',
    type,
    active: d.active !== false,
    createdBy: typeof d.createdBy === 'string' ? d.createdBy : undefined,
    createdAt: toIsoString(d.createdAt),
    updatedAt: toIsoString(d.updatedAt),
  };
}

export function subscribeActiveAnnouncements(
  onAnnouncements: (items: GlobalAnnouncement[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured) {
    onAnnouncements([]);
    return () => {};
  }
  try {
    const { db } = requireFirebaseServices();
    const path = 'announcements';
    const q = query(
      collection(db, path),
      where('active', '==', true),
      limit(20)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs
          .map((docSnap) => ({
            ...mapAnnouncementDoc(docSnap.id, docSnap.data()),
            _sortMs: toMillis(docSnap.data().createdAt ?? docSnap.data().updatedAt),
          }))
          .sort((a, b) => b._sortMs - a._sortMs)
          .map(({ _sortMs: _unused, ...item }) => item);
        onAnnouncements(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  } catch (err) {
    onError?.(err instanceof Error ? err : new Error(String(err)));
    return () => {};
  }
}

export function subscribeAllAnnouncementsForAdmin(
  onAnnouncements: (items: GlobalAnnouncement[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured) {
    onAnnouncements([]);
    return () => {};
  }
  try {
    const { db } = requireFirebaseServices();
    const path = 'announcements';
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        onAnnouncements(
          snapshot.docs.map((docSnap) =>
            mapAnnouncementDoc(docSnap.id, docSnap.data())
          )
        );
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  } catch (err) {
    onError?.(err instanceof Error ? err : new Error(String(err)));
    return () => {};
  }
}

export async function createGlobalAnnouncement(input: {
  title: string;
  body: string;
  type: 'info' | 'warning' | 'release';
  createdBy: string;
}): Promise<string> {
  const { db } = requireFirebaseServices();
  const id = `ann_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `announcements/${id}`;
  const title = input.title.trim().slice(0, 120);
  const body = input.body.trim().slice(0, 1000);
  if (title.length < 2 || body.length < 2) {
    throw new Error('Judul dan isi pengumuman minimal 2 karakter.');
  }
  try {
    await setDoc(doc(db, 'announcements', id), {
      id,
      title,
      body,
      type: input.type,
      active: true,
      createdBy: input.createdBy.slice(0, 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleGlobalAnnouncement(
  id: string,
  active: boolean
): Promise<void> {
  const { db } = requireFirebaseServices();
  const path = `announcements/${id}`;
  try {
    await updateDoc(doc(db, 'announcements', id), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGlobalAnnouncement(id: string): Promise<void> {
  const { db } = requireFirebaseServices();
  const path = `announcements/${id}`;
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function formatAdminCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildAdminCsv(
  headers: string[],
  rows: Array<Array<unknown>>
): string {
  const lines = [
    headers.map((h) => formatAdminCsvCell(h)).join(','),
    ...rows.map((row) => row.map((cell) => formatAdminCsvCell(cell)).join(',')),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

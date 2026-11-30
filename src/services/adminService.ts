import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  serverTimestamp,
  Timestamp,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  requireFirebaseServices,
} from '../lib/firebase';
import type {
  AppGlobalConfig,
  UserAccountStatus,
  UserRole,
} from '../types/messaging';
import { pickAvatarColor } from '../utils/validation';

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
  lastSeenAt?: string;
  createdAt?: string;
}

export const DEFAULT_APP_CONFIG: AppGlobalConfig = {
  allowRegistration: true,
  maintenanceMode: false,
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

function normalizeRole(raw: unknown): UserRole {
  return raw === 'admin' ? 'admin' : 'member';
}

function normalizeStatus(raw: unknown): UserAccountStatus {
  if (raw === 'active' || raw === 'suspended') return raw;
  return 'pending';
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
  const { db } = requireFirebaseServices();
  try {
    const snap = await getDoc(doc(db, 'settings', 'app_config'));
    if (!snap.exists()) {
      return DEFAULT_APP_CONFIG;
    }
    const data = snap.data();
    return {
      allowRegistration: data.allowRegistration !== false,
      maintenanceMode: data.maintenanceMode === true,
      updatedAt: toIsoString(data.updatedAt),
    };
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
  const { db } = requireFirebaseServices();
  const path = 'settings/app_config';

  return onSnapshot(
    doc(db, 'settings', 'app_config'),
    (snap) => {
      if (!snap.exists()) {
        onConfig(DEFAULT_APP_CONFIG);
        return;
      }
      const data = snap.data();
      onConfig({
        allowRegistration: data.allowRegistration !== false,
        maintenanceMode: data.maintenanceMode === true,
        updatedAt: toIsoString(data.updatedAt),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function updateAppGlobalConfig(next: {
  allowRegistration: boolean;
  maintenanceMode: boolean;
}): Promise<void> {
  const { db } = requireFirebaseServices();
  const path = 'settings/app_config';
  try {
    await setDoc(doc(db, 'settings', 'app_config'), {
      allowRegistration: next.allowRegistration,
      maintenanceMode: next.maintenanceMode,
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
  const { db } = requireFirebaseServices();
  const path = 'users';

  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list: AdminUserRecord[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          uid: docSnap.id,
          displayName: typeof d.displayName === 'string' ? d.displayName : 'Anggota SMessaging',
          email: typeof d.email === 'string' ? d.email : '',
          phoneNumber: typeof d.phoneNumber === 'string' ? d.phoneNumber : '-',
          bio: typeof d.bio === 'string' ? d.bio : '',
          avatarColor:
            typeof d.avatarColor === 'string' && d.avatarColor
              ? d.avatarColor
              : pickAvatarColor(docSnap.id),
          role: normalizeRole(d.role),
          status: normalizeStatus(d.status),
          isOnline: Boolean(d.online ?? d.isOnline),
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
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

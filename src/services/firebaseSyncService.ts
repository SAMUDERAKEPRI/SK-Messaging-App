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
  where,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  requireFirebaseServices,
} from '../lib/firebase';
import {
  FIRESTORE_MAX_MEDIA_DATAURL_LENGTH,
  loadActiveUserStatuses,
  loadFavoriteCallIds,
  loadLocalCallHistory,
  loadScheduledCalls,
  loadViewedStatusIds,
  saveFavoriteCallIds,
  saveScheduledCalls,
  saveViewedStatusIds,
} from '../storage/callsAndStatusRepository';
import type {
  CallDirection,
  CallHistoryEntry,
  CallStatus,
  CallType,
  ContactEntry,
  FeedbackEntry,
  ScheduledCallEntry,
  StatusFontStyle,
  StatusMediaType,
  StatusViewerEntry,
  UserAppPreferences,
  UserProfile,
  UserStatusItem,
} from '../types/messaging';
import { pickAvatarColor } from '../utils/validation';

const FEEDBACK_STORAGE_KEY = 'smessaging_feedback_v1';
const SYNC_LEDGER_KEY_PREFIX = 'smessaging_synced_ledger_v1_';
export const CALL_LOGS_QUERY_LIMIT = 40;
export const STATUSES_QUERY_LIMIT = 40;
export const SCHEDULED_CALLS_QUERY_LIMIT = 40;
export const FEEDBACK_QUERY_LIMIT = 30;

interface SyncLedger {
  statuses: string[];
  scheduledCalls: string[];
  callLogs: string[];
  feedback: string[];
  contacts: string[];
}

export interface UserSyncSettingsData {
  preferences?: UserAppPreferences;
  favoriteCallIds?: string[];
  viewedStatusIds?: string[];
}

export function sanitizeFirestoreDocId(rawId: string): string {
  const cleaned = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned.length > 0 ? cleaned : `doc_${Date.now()}`;
}

function canUseAuthenticatedFirestore(uid?: string): boolean {
  if (!isFirebaseConfigured) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  const currentUser = auth?.currentUser;
  if (!currentUser) return false;
  if (uid && currentUser.uid !== uid) return false;
  return true;
}

function toMillis(value: unknown, fallback = Date.now()): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fallback;
}

function toIsoString(value: unknown, fallback?: string): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string' && value.trim()) return value;
  return fallback ?? new Date().toISOString();
}

function readSyncLedger(uid: string): SyncLedger {
  const empty: SyncLedger = {
    statuses: [],
    scheduledCalls: [],
    callLogs: [],
    feedback: [],
    contacts: [],
  };
  if (typeof window === 'undefined' || !uid) return empty;
  try {
    const raw = window.localStorage.getItem(`${SYNC_LEDGER_KEY_PREFIX}${uid}`);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<SyncLedger>;
    return {
      statuses: Array.isArray(parsed.statuses) ? parsed.statuses : [],
      scheduledCalls: Array.isArray(parsed.scheduledCalls) ? parsed.scheduledCalls : [],
      callLogs: Array.isArray(parsed.callLogs) ? parsed.callLogs : [],
      feedback: Array.isArray(parsed.feedback) ? parsed.feedback : [],
      contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
    };
  } catch {
    return empty;
  }
}

function writeSyncLedger(uid: string, ledger: SyncLedger): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    const trimmed: SyncLedger = {
      statuses: Array.from(new Set(ledger.statuses)).slice(-200),
      scheduledCalls: Array.from(new Set(ledger.scheduledCalls)).slice(-200),
      callLogs: Array.from(new Set(ledger.callLogs)).slice(-300),
      feedback: Array.from(new Set(ledger.feedback)).slice(-200),
      contacts: Array.from(new Set(ledger.contacts)).slice(-300),
    };
    window.localStorage.setItem(
      `${SYNC_LEDGER_KEY_PREFIX}${uid}`,
      JSON.stringify(trimmed)
    );
  } catch {
    // Abaikan jika penyimpanan lokal penuh.
  }
}

export function markIdInSyncLedger(
  uid: string,
  bucket: keyof SyncLedger,
  rawId: string
): void {
  if (!uid || !rawId) return;
  const safeId = sanitizeFirestoreDocId(rawId);
  const ledger = readSyncLedger(uid);
  if (ledger[bucket].includes(safeId)) return;
  ledger[bucket].push(safeId);
  writeSyncLedger(uid, ledger);
}

// ============================
// 1. STATUS 24 JAM (/statuses)
// ============================

function mapStatusDoc(
  id: string,
  data: DocumentData,
  currentUid: string
): UserStatusItem {
  const mediaTypeRaw = data.mediaType;
  const mediaType: StatusMediaType =
    mediaTypeRaw === 'image' || mediaTypeRaw === 'video' ? mediaTypeRaw : 'text';
  const authorId = typeof data.authorId === 'string' ? data.authorId : '';
  const createdAt = toMillis(data.createdAt);
  const expiresAt =
    typeof data.expiresAt === 'number' && Number.isFinite(data.expiresAt)
      ? data.expiresAt
      : createdAt + 24 * 60 * 60 * 1000;

  const rawAuthorPhoto =
    typeof data.authorPhotoUrl === 'string' ? data.authorPhotoUrl.trim() : '';
  const safeAuthorPhotoUrl = /^https?:\/\//i.test(rawAuthorPhoto)
    ? rawAuthorPhoto
    : undefined;
  const rawMediaDataUrl =
    typeof data.mediaDataUrl === 'string' ? data.mediaDataUrl : '';
  const safeMediaDataUrl = /^data:(image\/(jpeg|jpg|png|webp|gif)|video\/(mp4|webm));base64,/i.test(
    rawMediaDataUrl
  )
    ? rawMediaDataUrl
    : undefined;

  const rawFontStyle = data.fontStyle;
  const safeFontStyle: StatusFontStyle | undefined =
    rawFontStyle === 'sans' ||
    rawFontStyle === 'serif' ||
    rawFontStyle === 'display' ||
    rawFontStyle === 'mono'
      ? rawFontStyle
      : undefined;

  return {
    id,
    authorId,
    authorName:
      typeof data.authorName === 'string' && data.authorName.trim()
        ? data.authorName.trim()
        : 'Anggota SMessaging',
    authorAvatarColor:
      typeof data.authorAvatarColor === 'string' && data.authorAvatarColor
        ? data.authorAvatarColor
        : pickAvatarColor(authorId || id),
    authorPhotoUrl: safeAuthorPhotoUrl,
    mediaType,
    text: typeof data.text === 'string' ? data.text : undefined,
    bgStyle: typeof data.bgStyle === 'string' ? data.bgStyle : undefined,
    fontStyle: safeFontStyle,
    mediaDataUrl: safeMediaDataUrl,
    caption: typeof data.caption === 'string' ? data.caption : undefined,
    createdAt,
    expiresAt,
    isOwn: authorId === currentUid,
  };
}

export function subscribeActiveStatuses(
  currentUid: string,
  onStatuses: (items: UserStatusItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !currentUid) {
    return () => {};
  }
  const { db } = requireFirebaseServices();
  const path = 'statuses';
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'desc'),
    limit(STATUSES_QUERY_LIMIT)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const now = Date.now();
      const items = snapshot.docs
        .map((docSnap) => mapStatusDoc(docSnap.id, docSnap.data(), currentUid))
        .filter((item) => item.expiresAt > now)
        .sort((a, b) => b.createdAt - a.createdAt);
      onStatuses(items);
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

export async function fetchActiveFirestoreStatusById(
  statusId: string,
  currentUid: string
): Promise<UserStatusItem | null> {
  if (!isFirebaseConfigured || !currentUid || !statusId.trim()) {
    return null;
  }
  const { db } = requireFirebaseServices();
  const safeId = sanitizeFirestoreDocId(statusId);
  try {
    const snap = await getDoc(doc(db, 'statuses', safeId));
    if (!snap.exists()) return null;
    const item = mapStatusDoc(snap.id, snap.data(), currentUid);
    if (item.expiresAt <= Date.now()) return null;
    return item;
  } catch {
    return null;
  }
}

export async function publishFirestoreStatus(
  item: UserStatusItem
): Promise<{ synced: boolean; reason?: 'offline' | 'media_too_large' | 'error' }> {
  if (!canUseAuthenticatedFirestore(item.authorId)) {
    return { synced: false, reason: 'offline' };
  }
  if (
    item.mediaDataUrl &&
    item.mediaDataUrl.length > FIRESTORE_MAX_MEDIA_DATAURL_LENGTH
  ) {
    return { synced: false, reason: 'media_too_large' };
  }

  const { db } = requireFirebaseServices();
  const safeId = sanitizeFirestoreDocId(item.id);
  const path = `statuses/${safeId}`;

  const payload: Record<string, unknown> = {
    id: safeId,
    authorId: item.authorId,
    authorName: item.authorName.trim().slice(0, 80) || 'Anggota SMessaging',
    authorAvatarColor: (item.authorAvatarColor || pickAvatarColor(item.authorId)).slice(0, 64),
    mediaType: item.mediaType,
    createdAt: serverTimestamp(),
    expiresAt: item.expiresAt,
  };

  const rawAuthorPhoto = item.authorPhotoUrl ? item.authorPhotoUrl.trim() : '';
  if (rawAuthorPhoto && /^https?:\/\//i.test(rawAuthorPhoto)) {
    payload.authorPhotoUrl = rawAuthorPhoto.slice(0, 500);
  }
  if (item.text && item.text.trim()) {
    payload.text = item.text.trim().slice(0, 280);
  }
  if (item.bgStyle && item.bgStyle.trim()) {
    payload.bgStyle = item.bgStyle.trim().slice(0, 32);
  }
  if (
    item.fontStyle === 'sans' ||
    item.fontStyle === 'serif' ||
    item.fontStyle === 'display' ||
    item.fontStyle === 'mono'
  ) {
    payload.fontStyle = item.fontStyle;
  }
  if (item.mediaDataUrl) {
    payload.mediaDataUrl = item.mediaDataUrl;
  }
  if (item.caption && item.caption.trim()) {
    payload.caption = item.caption.trim().slice(0, 180);
  }

  try {
    await setDoc(doc(db, 'statuses', safeId), payload);
    markIdInSyncLedger(item.authorId, 'statuses', safeId);
    return { synced: true };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.CREATE, path);
    } catch {
      return { synced: false, reason: 'error' };
    }
  }
}

export async function deleteFirestoreStatus(
  uid: string,
  statusId: string
): Promise<void> {
  markIdInSyncLedger(uid, 'statuses', statusId);
  if (!canUseAuthenticatedFirestore(uid)) return;
  const { db } = requireFirebaseServices();
  const safeId = sanitizeFirestoreDocId(statusId);
  const path = `statuses/${safeId}`;
  try {
    await deleteDoc(doc(db, 'statuses', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordFirestoreStatusView(
  statusId: string,
  viewer: UserProfile
): Promise<void> {
  if (!canUseAuthenticatedFirestore(viewer.id) || !statusId) return;
  const { db } = requireFirebaseServices();
  const safeStatusId = sanitizeFirestoreDocId(statusId);
  const safeViewerId = sanitizeFirestoreDocId(viewer.id);

  const payload: Record<string, unknown> = {
    viewerId: safeViewerId,
    viewerName: viewer.displayName.trim().slice(0, 80) || 'Anggota SMessaging',
    viewerAvatarColor: (viewer.avatarColor || pickAvatarColor(safeViewerId)).slice(0, 64),
    viewedAt: serverTimestamp(),
  };
  const rawViewerPhoto = viewer.photoURL ? viewer.photoURL.trim() : '';
  if (rawViewerPhoto && /^https?:\/\//i.test(rawViewerPhoto)) {
    payload.viewerPhotoUrl = rawViewerPhoto.slice(0, 500);
  }

  try {
    await setDoc(doc(db, 'statuses', safeStatusId, 'views', safeViewerId), payload);
  } catch {
    // Abaikan jika status belum/tidak ada di Firestore (misalnya status lokal).
  }
}

export function subscribeStatusViewers(
  statusId: string,
  ownerUid: string,
  onViewers: (entries: StatusViewerEntry[]) => void
): Unsubscribe {
  if (!canUseAuthenticatedFirestore(ownerUid) || !statusId) {
    return () => {};
  }
  const { db } = requireFirebaseServices();
  const safeStatusId = sanitizeFirestoreDocId(statusId);
  const q = query(
    collection(db, 'statuses', safeStatusId, 'views'),
    orderBy('viewedAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const entries: StatusViewerEntry[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const rawPhoto = typeof d.viewerPhotoUrl === 'string' ? d.viewerPhotoUrl.trim() : '';
        return {
          viewerId: typeof d.viewerId === 'string' ? d.viewerId : docSnap.id,
          viewerName:
            typeof d.viewerName === 'string' && d.viewerName.trim()
              ? d.viewerName.trim()
              : 'Anggota SMessaging',
          viewerAvatarColor:
            typeof d.viewerAvatarColor === 'string' && d.viewerAvatarColor
              ? d.viewerAvatarColor
              : pickAvatarColor(docSnap.id),
          viewerPhotoUrl: /^https?:\/\//i.test(rawPhoto) ? rawPhoto : undefined,
          viewedAt: toMillis(d.viewedAt),
        };
      });
      onViewers(entries);
    },
    () => {
      onViewers([]);
    }
  );
}

// ==================================================
// 2. JADWAL PANGGILAN (/users/{uid}/scheduledCalls)
// ==================================================

function mapScheduledCallDoc(id: string, data: DocumentData): ScheduledCallEntry {
  return {
    id,
    title:
      typeof data.title === 'string' && data.title.trim()
        ? data.title.trim()
        : 'Panggilan Terjadwal',
    peerId: typeof data.peerId === 'string' ? data.peerId : '',
    peerName:
      typeof data.peerName === 'string' && data.peerName.trim()
        ? data.peerName.trim()
        : 'Kontak SMessaging',
    peerAvatarColor:
      typeof data.peerAvatarColor === 'string' && data.peerAvatarColor
        ? data.peerAvatarColor
        : pickAvatarColor(typeof data.peerId === 'string' ? data.peerId : id),
    peerPhotoUrl:
      typeof data.peerPhotoUrl === 'string' && data.peerPhotoUrl
        ? data.peerPhotoUrl
        : undefined,
    callType: data.callType === 'audio' ? 'audio' : 'video',
    scheduledFor:
      typeof data.scheduledFor === 'number' && Number.isFinite(data.scheduledFor)
        ? data.scheduledFor
        : Date.now(),
    createdAt:
      typeof data.createdAt === 'number' && Number.isFinite(data.createdAt)
        ? data.createdAt
        : Date.now(),
  };
}

export function subscribeScheduledCalls(
  uid: string,
  onScheduled: (items: ScheduledCallEntry[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !uid) {
    return () => {};
  }
  const { db } = requireFirebaseServices();
  const path = `users/${uid}/scheduledCalls`;
  const q = query(
    collection(db, 'users', uid, 'scheduledCalls'),
    orderBy('scheduledFor', 'asc'),
    limit(SCHEDULED_CALLS_QUERY_LIMIT)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((docSnap) => mapScheduledCallDoc(docSnap.id, docSnap.data()))
        .sort((a, b) => a.scheduledFor - b.scheduledFor);
      onScheduled(items);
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

export async function upsertScheduledCallFirestore(
  uid: string,
  entry: ScheduledCallEntry
): Promise<void> {
  if (!canUseAuthenticatedFirestore(uid)) return;
  const { db } = requireFirebaseServices();
  const safeId = sanitizeFirestoreDocId(entry.id);
  const path = `users/${uid}/scheduledCalls/${safeId}`;

  const payload: Record<string, unknown> = {
    id: safeId,
    title: entry.title.trim().slice(0, 80) || 'Panggilan Terjadwal',
    peerId: entry.peerId.trim().slice(0, 128) || 'peer',
    peerName: entry.peerName.trim().slice(0, 80) || 'Kontak SMessaging',
    peerAvatarColor: (entry.peerAvatarColor || pickAvatarColor(entry.peerId)).slice(0, 64),
    callType: entry.callType === 'audio' ? 'audio' : 'video',
    scheduledFor: entry.scheduledFor > 0 ? entry.scheduledFor : Date.now(),
    createdAt: entry.createdAt > 0 ? entry.createdAt : Date.now(),
    updatedAt: serverTimestamp(),
  };

  const rawPeerPhoto = entry.peerPhotoUrl ? entry.peerPhotoUrl.trim() : '';
  if (rawPeerPhoto && /^https?:\/\//i.test(rawPeerPhoto)) {
    payload.peerPhotoUrl = rawPeerPhoto.slice(0, 500);
  }

  try {
    await setDoc(doc(db, 'users', uid, 'scheduledCalls', safeId), payload);
    markIdInSyncLedger(uid, 'scheduledCalls', safeId);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteScheduledCallFirestore(
  uid: string,
  scheduleId: string
): Promise<void> {
  markIdInSyncLedger(uid, 'scheduledCalls', scheduleId);
  if (!canUseAuthenticatedFirestore(uid)) return;
  const { db } = requireFirebaseServices();
  const safeId = sanitizeFirestoreDocId(scheduleId);
  const path = `users/${uid}/scheduledCalls/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'scheduledCalls', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ===========================================================
// 3. PENGATURAN SINKRON (/users/{uid}/settings/app_sync)
// ===========================================================

function normalizeUserSyncDoc(data: DocumentData | undefined): UserSyncSettingsData {
  if (!data) return {};
  const result: UserSyncSettingsData = {};

  if (data.preferences && typeof data.preferences === 'object') {
    const p = data.preferences as Record<string, unknown>;
    if (
      typeof p.notificationsAndSound === 'boolean' &&
      typeof p.showOnlineStatus === 'boolean' &&
      typeof p.dataSaverMode === 'boolean'
    ) {
      result.preferences = {
        notificationsAndSound: p.notificationsAndSound,
        showOnlineStatus: p.showOnlineStatus,
        dataSaverMode: p.dataSaverMode,
        ...(p.language === 'id' || p.language === 'en' ? { language: p.language } : {}),
      };
    }
  }

  if (Array.isArray(data.favoriteCallIds)) {
    result.favoriteCallIds = Array.from(
      new Set(
        data.favoriteCallIds.filter(
          (id): id is string => typeof id === 'string' && id.length > 0
        )
      )
    ).slice(0, 100);
  }

  if (Array.isArray(data.viewedStatusIds)) {
    result.viewedStatusIds = Array.from(
      new Set(
        data.viewedStatusIds.filter(
          (id): id is string => typeof id === 'string' && id.length > 0
        )
      )
    ).slice(0, 200);
  }

  return result;
}

export function subscribeUserSyncSettings(
  uid: string,
  onSettings: (data: UserSyncSettingsData) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !uid) {
    return () => {};
  }
  const { db } = requireFirebaseServices();
  const path = `users/${uid}/settings/app_sync`;
  return onSnapshot(
    doc(db, 'users', uid, 'settings', 'app_sync'),
    (snapshot) => {
      if (!snapshot.exists()) {
        onSettings({});
        return;
      }
      onSettings(normalizeUserSyncDoc(snapshot.data()));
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

export async function saveUserSyncSettingsFirestore(
  uid: string,
  updates: UserSyncSettingsData
): Promise<void> {
  if (!canUseAuthenticatedFirestore(uid)) return;
  const { db } = requireFirebaseServices();
  const ref = doc(db, 'users', uid, 'settings', 'app_sync');
  const path = `users/${uid}/settings/app_sync`;

  try {
    const snap = await getDoc(ref);
    const existing = snap.exists() ? normalizeUserSyncDoc(snap.data()) : {};

    const nextPreferences = updates.preferences ?? existing.preferences;
    const nextFavorites =
      updates.favoriteCallIds !== undefined
        ? Array.from(new Set(updates.favoriteCallIds.filter(Boolean))).slice(0, 100)
        : existing.favoriteCallIds;
    const nextViewed =
      updates.viewedStatusIds !== undefined
        ? Array.from(new Set(updates.viewedStatusIds.filter(Boolean))).slice(-200)
        : existing.viewedStatusIds;

    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };

    if (nextPreferences) {
      payload.preferences = {
        notificationsAndSound: Boolean(nextPreferences.notificationsAndSound),
        showOnlineStatus: Boolean(nextPreferences.showOnlineStatus),
        dataSaverMode: Boolean(nextPreferences.dataSaverMode),
        ...(nextPreferences.language === 'id' || nextPreferences.language === 'en'
          ? { language: nextPreferences.language }
          : {}),
      };
    }

    if (nextFavorites !== undefined) {
      payload.favoriteCallIds = nextFavorites;
    }

    if (nextViewed !== undefined) {
      payload.viewedStatusIds = nextViewed;
    }

    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ====================================
// 4. MASUKAN / FEEDBACK (/feedback)
// ====================================

function mapFeedbackDoc(id: string, data: DocumentData): FeedbackEntry {
  return {
    id,
    kind: data.kind === 'suggestion' ? 'suggestion' : 'bug',
    title: typeof data.title === 'string' ? data.title : '',
    details: typeof data.details === 'string' ? data.details : '',
    createdAt: toIsoString(
      data.createdAt,
      typeof data.createdAtClient === 'string' ? data.createdAtClient : undefined
    ),
    reporterUid: typeof data.reporterUid === 'string' ? data.reporterUid : undefined,
    reporterName:
      typeof data.reporterName === 'string' ? data.reporterName : 'Pengguna SMessaging',
    appVersion: typeof data.appVersion === 'string' ? data.appVersion : '1.3 (Build 4)',
    platform: typeof data.platform === 'string' ? data.platform : 'Web',
    syncedToFirebase: true,
  };
}

export function subscribeOwnFeedback(
  uid: string,
  onFeedback: (entries: FeedbackEntry[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !uid) {
    return () => {};
  }
  const { db } = requireFirebaseServices();
  const path = 'feedback';
  const q = query(
    collection(db, path),
    where('reporterUid', '==', uid),
    limit(FEEDBACK_QUERY_LIMIT)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapFeedbackDoc(d.id, d.data()))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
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
}

export async function submitFeedbackFirestore(
  uid: string,
  entry: FeedbackEntry
): Promise<boolean> {
  if (!canUseAuthenticatedFirestore(uid)) return false;
  const { db } = requireFirebaseServices();
  const safeId = sanitizeFirestoreDocId(entry.id);
  const path = `feedback/${safeId}`;

  const payload: Record<string, unknown> = {
    id: safeId,
    reporterUid: uid,
    reporterName: (entry.reporterName || 'Pengguna SMessaging').trim().slice(0, 80),
    kind: entry.kind === 'suggestion' ? 'suggestion' : 'bug',
    title: entry.title.trim().slice(0, 80) || 'Masukan SMessaging',
    details: entry.details.trim().slice(0, 1000) || '-',
    appVersion: (entry.appVersion || '1.3 (Build 4)').trim().slice(0, 40),
    platform: (entry.platform || 'Web').trim().slice(0, 40),
    createdAtClient: (entry.createdAt || new Date().toISOString()).slice(0, 64),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'feedback', safeId), payload);
    markIdInSyncLedger(uid, 'feedback', safeId);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearOwnFeedbackFirestore(uid: string): Promise<void> {
  if (!canUseAuthenticatedFirestore(uid)) return;
  const { db } = requireFirebaseServices();
  const path = 'feedback';
  try {
    const q = query(collection(db, path), where('reporterUid', '==', uid));
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      markIdInSyncLedger(uid, 'feedback', d.id);
    }
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ==============================================
// 5. RIWAYAT PANGGILAN (/users/{uid}/callLogs)
// ==============================================

function normalizeCallStatus(raw: unknown): CallStatus {
  if (
    raw === 'ringing' ||
    raw === 'accepted' ||
    raw === 'rejected' ||
    raw === 'ended' ||
    raw === 'missed'
  ) {
    return raw;
  }
  return 'ended';
}

function mapCallLogDoc(id: string, data: DocumentData): CallHistoryEntry {
  const peerId = typeof data.peerId === 'string' ? data.peerId : '';
  const direction: CallDirection =
    data.direction === 'incoming' ? 'incoming' : 'outgoing';
  const callType: CallType = data.callType === 'video' ? 'video' : 'audio';

  return {
    id,
    peerId,
    peerName:
      typeof data.peerName === 'string' && data.peerName.trim()
        ? data.peerName.trim()
        : 'Kontak SMessaging',
    peerAvatarColor:
      typeof data.peerAvatarColor === 'string' && data.peerAvatarColor
        ? data.peerAvatarColor
        : pickAvatarColor(peerId || id),
    peerPhotoUrl:
      typeof data.peerPhotoUrl === 'string' && data.peerPhotoUrl
        ? data.peerPhotoUrl
        : undefined,
    callType,
    direction,
    status: normalizeCallStatus(data.status),
    startedAt:
      typeof data.startedAt === 'number' && Number.isFinite(data.startedAt)
        ? data.startedAt
        : Date.now(),
    endedAt:
      typeof data.endedAt === 'number' && Number.isFinite(data.endedAt)
        ? data.endedAt
        : undefined,
    durationSeconds:
      typeof data.durationSeconds === 'number' && Number.isFinite(data.durationSeconds)
        ? data.durationSeconds
        : undefined,
    source: data.source === 'local' ? 'local' : 'firebase',
  };
}

export function subscribeUserCallLogs(
  uid: string,
  onLogs: (entries: CallHistoryEntry[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !uid) {
    return () => {};
  }
  const { db } = requireFirebaseServices();
  const path = `users/${uid}/callLogs`;
  const q = query(
    collection(db, 'users', uid, 'callLogs'),
    orderBy('startedAt', 'desc'),
    limit(CALL_LOGS_QUERY_LIMIT)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapCallLogDoc(d.id, d.data()))
        .sort((a, b) => b.startedAt - a.startedAt)
        .slice(0, CALL_LOGS_QUERY_LIMIT);
      onLogs(list);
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

export async function upsertCallLogFirestore(
  uid: string,
  entry: CallHistoryEntry
): Promise<void> {
  if (!canUseAuthenticatedFirestore(uid)) return;
  const { db } = requireFirebaseServices();
  const safeId = sanitizeFirestoreDocId(entry.id);
  const path = `users/${uid}/callLogs/${safeId}`;

  const payload: Record<string, unknown> = {
    id: safeId,
    peerId: entry.peerId.trim().slice(0, 128) || 'peer',
    peerName: entry.peerName.trim().slice(0, 80) || 'Kontak SMessaging',
    peerAvatarColor: (entry.peerAvatarColor || pickAvatarColor(entry.peerId)).slice(0, 64),
    callType: entry.callType === 'video' ? 'video' : 'audio',
    direction: entry.direction === 'incoming' ? 'incoming' : 'outgoing',
    status: normalizeCallStatus(entry.status),
    startedAt: entry.startedAt > 0 ? entry.startedAt : Date.now(),
    source: entry.source === 'local' ? 'local' : 'firebase',
    updatedAt: serverTimestamp(),
  };

  const rawCallPeerPhoto = entry.peerPhotoUrl ? entry.peerPhotoUrl.trim() : '';
  if (rawCallPeerPhoto && /^https?:\/\//i.test(rawCallPeerPhoto)) {
    payload.peerPhotoUrl = rawCallPeerPhoto.slice(0, 500);
  }
  if (typeof entry.endedAt === 'number' && Number.isFinite(entry.endedAt)) {
    payload.endedAt = entry.endedAt;
  }
  if (
    typeof entry.durationSeconds === 'number' &&
    Number.isFinite(entry.durationSeconds)
  ) {
    payload.durationSeconds = Math.max(0, Math.min(86400, Math.round(entry.durationSeconds)));
  }

  try {
    await setDoc(doc(db, 'users', uid, 'callLogs', safeId), payload);
    markIdInSyncLedger(uid, 'callLogs', safeId);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function clearLocalSourceCallLogsFirestore(uid: string): Promise<void> {
  if (!canUseAuthenticatedFirestore(uid)) return;
  const { db } = requireFirebaseServices();
  const path = `users/${uid}/callLogs`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'callLogs'));
    const localDocs = snap.docs.filter((d) => d.data().source === 'local');
    for (const d of localDocs) {
      markIdInSyncLedger(uid, 'callLogs', d.id);
    }
    await Promise.all(localDocs.map((d) => deleteDoc(d.ref)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ==============================================================
// 6. MIGRASI IDEMPOTEN DATA LOKAL -> CLOUD FIRESTORE SAAT LOGIN
// ==============================================================

function readLocalFeedbackEntries(): FeedbackEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FEEDBACK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FeedbackEntry[]) : [];
  } catch {
    return [];
  }
}

function writeLocalFeedbackEntries(entries: FeedbackEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      FEEDBACK_STORAGE_KEY,
      JSON.stringify(entries.slice(0, 20))
    );
  } catch {
    // Abaikan jika penyimpanan lokal penuh.
  }
}

export async function syncAllLocalDataToFirebase(params: {
  uid: string;
  preferences?: UserAppPreferences;
  localContacts?: Record<string, ContactEntry>;
}): Promise<{ syncedItemsCount: number }> {
  const { uid, preferences, localContacts } = params;
  if (!canUseAuthenticatedFirestore(uid)) {
    return { syncedItemsCount: 0 };
  }

  const { db } = requireFirebaseServices();
  let syncedItemsCount = 0;
  const ledger = readSyncLedger(uid);

  // A. Sinkronkan status 24 jam lokal yang aktif & belum masuk ledger
  try {
    const localStatuses = loadActiveUserStatuses(uid);
    for (const item of localStatuses) {
      const safeId = sanitizeFirestoreDocId(item.id);
      if (ledger.statuses.includes(safeId)) continue;
      if (item.authorId !== uid) continue;
      const res = await publishFirestoreStatus(item);
      if (res.synced) {
        ledger.statuses.push(safeId);
        syncedItemsCount += 1;
      }
    }
  } catch {
    // Jangan gagalkan item lain bila salah satu gagal.
  }

  // B. Sinkronkan jadwal panggilan lokal yang belum masuk ledger
  try {
    const localSchedules = loadScheduledCalls(uid);
    for (const sched of localSchedules) {
      const safeId = sanitizeFirestoreDocId(sched.id);
      if (ledger.scheduledCalls.includes(safeId)) continue;
      await upsertScheduledCallFirestore(uid, sched);
      ledger.scheduledCalls.push(safeId);
      syncedItemsCount += 1;
    }
  } catch {
    // Abaikan dan lanjutkan sinkronisasi berikutnya.
  }

  // C. Sinkronkan riwayat panggilan lokal ke subkoleksi callLogs
  try {
    const localCalls = loadLocalCallHistory(uid);
    for (const entry of localCalls) {
      const safeId = sanitizeFirestoreDocId(entry.id);
      if (ledger.callLogs.includes(safeId)) continue;
      await upsertCallLogFirestore(uid, entry);
      ledger.callLogs.push(safeId);
      syncedItemsCount += 1;
    }
  } catch {
    // Abaikan dan lanjutkan sinkronisasi berikutnya.
  }

  // D. Sinkronkan laporan masukan lokal (yang belum memiliki flag syncedToFirebase / belum di ledger)
  try {
    const localFeedback = readLocalFeedbackEntries();
    let feedbackUpdated = false;
    const nextLocalFeedback = [...localFeedback];
    for (let i = 0; i < nextLocalFeedback.length; i += 1) {
      const entry = nextLocalFeedback[i];
      if (!entry || !entry.id) continue;
      if (entry.reporterUid && entry.reporterUid !== uid) continue;
      const safeId = sanitizeFirestoreDocId(entry.id);
      if (entry.syncedToFirebase || ledger.feedback.includes(safeId)) continue;
      const ok = await submitFeedbackFirestore(uid, entry);
      if (ok) {
        ledger.feedback.push(safeId);
        nextLocalFeedback[i] = { ...entry, reporterUid: uid, syncedToFirebase: true };
        feedbackUpdated = true;
        syncedItemsCount += 1;
      }
    }
    if (feedbackUpdated) {
      writeLocalFeedbackEntries(nextLocalFeedback);
    }
  } catch {
    // Abaikan dan lanjutkan sinkronisasi berikutnya.
  }

  // E. Gabungkan preferensi, favorit panggilan, & status terlihat ke users/{uid}/settings/app_sync
  try {
    const localFavs = loadFavoriteCallIds(uid);
    const localViewed = loadViewedStatusIds(uid);
    const settingsRef = doc(db, 'users', uid, 'settings', 'app_sync');
    const remoteSnap = await getDoc(settingsRef);
    const remoteData = remoteSnap.exists()
      ? normalizeUserSyncDoc(remoteSnap.data())
      : {};

    const mergedFavs = Array.from(
      new Set([...(remoteData.favoriteCallIds ?? []), ...localFavs])
    ).slice(0, 100);
    const mergedViewed = Array.from(
      new Set([...(remoteData.viewedStatusIds ?? []), ...localViewed])
    ).slice(-200);

    const needsPrefsWrite = Boolean(!remoteData.preferences && preferences);
    const needsFavsWrite =
      mergedFavs.length !== (remoteData.favoriteCallIds?.length ?? 0);
    const needsViewedWrite =
      mergedViewed.length !== (remoteData.viewedStatusIds?.length ?? 0);

    if (needsPrefsWrite || needsFavsWrite || needsViewedWrite) {
      await saveUserSyncSettingsFirestore(uid, {
        ...(needsPrefsWrite && preferences ? { preferences } : {}),
        favoriteCallIds: mergedFavs,
        viewedStatusIds: mergedViewed,
      });
      syncedItemsCount += 1;
    }

    if (mergedFavs.length > localFavs.length) {
      saveFavoriteCallIds(uid, mergedFavs);
    }
    if (mergedViewed.length > localViewed.length) {
      saveViewedStatusIds(uid, mergedViewed);
    }
  } catch {
    // Abaikan dan lanjutkan sinkronisasi berikutnya.
  }

  // F. Sinkronkan entri kontak lokal non-demo ke /users/{uid}/contacts
  try {
    if (localContacts) {
      for (const [rawKey, entry] of Object.entries(localContacts)) {
        const contactUid = entry?.contactUid || rawKey;
        if (
          !contactUid ||
          contactUid === uid ||
          /^(thread-|member_|contact_)/.test(contactUid)
        ) {
          continue;
        }
        const safeContactId = sanitizeFirestoreDocId(contactUid);
        if (ledger.contacts.includes(safeContactId)) continue;
        const nickname = entry.nickname?.trim();
        if (!nickname) continue;

        const contactRef = doc(db, 'users', uid, 'contacts', safeContactId);
        const existingSnap = await getDoc(contactRef);
        if (!existingSnap.exists()) {
          const payload: Record<string, unknown> = {
            contactUid: safeContactId,
            nickname: nickname.slice(0, 80),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (entry.originalName && entry.originalName.trim()) {
            payload.originalName = entry.originalName.trim().slice(0, 80);
          }
          if (entry.phoneNumber && entry.phoneNumber.trim()) {
            payload.phoneNumber = entry.phoneNumber.trim().slice(0, 24);
          }
          await setDoc(contactRef, payload);
          syncedItemsCount += 1;
        }
        ledger.contacts.push(safeContactId);
      }
    }
  } catch {
    // Abaikan jika kontak lokal gagal diunggah.
  }

  writeSyncLedger(uid, ledger);

  // Pastikan daftar jadwal lokal juga sinkron dengan versi terbaru di Firestore bila kosong di lokal
  try {
    const localScheds = loadScheduledCalls(uid);
    if (localScheds.length === 0) {
      const snap = await getDocs(collection(db, 'users', uid, 'scheduledCalls'));
      if (!snap.empty) {
        const remoteScheds = snap.docs
          .map((d) => mapScheduledCallDoc(d.id, d.data()))
          .sort((a, b) => a.scheduledFor - b.scheduledFor);
        saveScheduledCalls(uid, remoteScheds);
      }
    }
  } catch {
    // Abaikan.
  }

  return { syncedItemsCount };
}

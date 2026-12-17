import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  db as firebaseDb,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  requireFirebaseServices,
} from '../lib/firebase';
import type {
  ChatMessage,
  ChatThread,
  ContactEntry,
  MessageAttachment,
  MessageLinkPreview,
  MessageReactions,
  MessageStatus,
  MessageStatusReply,
  StatusMediaType,
  UserProfile,
} from '../types/messaging';
import {
  normalizeAttachmentMimeType,
  sanitizeAttachmentFileName,
} from '../utils/imageAttachment';
import { isSafeHttpUrl } from '../utils/messageText';
import {
  deduplicateNormalizedPhones,
  isSamePhoneNumber as isSameNormalizedPhone,
  normalizePhoneNumber,
} from '../utils/phoneUtils';
import {
  formatLastSeenStatus,
  isSamePhoneNumber,
  normalizeComparablePhone,
  pickAvatarColor,
  sanitizeContactSubtitle,
} from '../utils/validation';
import {
  ENCRYPTED_THREAD_PREVIEW_TEXT,
  isValidE2eePayload,
  isValidE2eePublicKey,
} from './e2eeService';
import { triggerRemotePushNotification } from './pushNotifyService';

export const CHAT_THREADS_QUERY_LIMIT = 40;
export const CHAT_MESSAGES_QUERY_LIMIT = 50;
export const USER_CONTACTS_QUERY_LIMIT = 100;
export const DIRECTORY_USERS_QUERY_LIMIT = 100;

export interface FirestoreUserDirectoryEntry {
  uid: string;
  displayName: string;
  username?: string;
  handle?: string;
  email?: string;
  phoneNumber?: string;
  phoneNormalized?: string;
  photoURL?: string;
  bio: string;
  avatarColor: string;
  role: 'admin' | 'member';
  status: 'pending' | 'active' | 'suspended';
  isOnline: boolean;
  lastSeenAt?: string;
  e2eePublicKey?: string;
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
  return Date.now();
}

function toIsoString(value: unknown): string | undefined {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return undefined;
}

function mapChatDoc(
  id: string,
  data: DocumentData,
  currentUid: string,
  usersById: Map<string, FirestoreUserDirectoryEntry>,
  contactsById: Map<string, ContactEntry>
): ChatThread {
  const participantIds = Array.isArray(data.participantIds)
    ? data.participantIds.filter((item): item is string => typeof item === 'string')
    : [currentUid];
  const type = data.type === 'group' ? 'group' : 'private';
  const createdBy =
    typeof data.createdBy === 'string' && data.createdBy.trim()
      ? data.createdBy.trim()
      : undefined;
  const ownerId =
    typeof data.ownerId === 'string' && data.ownerId.trim()
      ? data.ownerId.trim()
      : undefined;

  let title = typeof data.title === 'string' ? data.title : 'Obrolan SMessaging';
  let originalTitle = title;
  let subtitle = typeof data.subtitle === 'string' ? data.subtitle : undefined;
  let avatarColor =
    typeof data.avatarColor === 'string' ? data.avatarColor : pickAvatarColor(id);
  let isOnline = false;
  let lastSeenAt: string | undefined;
  let peerUserId: string | undefined;
  let lastSeenLabel =
    type === 'group' ? `${participantIds.length} anggota` : 'Offline';

  if (type === 'private') {
    const peerId = participantIds.find((uid) => uid !== currentUid) ?? currentUid;
    peerUserId = peerId;
    const isSliveSingleParticipant =
      participantIds.length === 1 &&
      peerId === currentUid &&
      typeof data.title === 'string' &&
      data.title.trim().length > 0 &&
      (typeof data.subtitle === 'string' && data.subtitle.startsWith('SLive'));
    const peer = usersById.get(peerId);
    const contactOverride = contactsById.get(peerId);
    if (isSliveSingleParticipant) {
      originalTitle = title;
      subtitle = sanitizeContactSubtitle(subtitle) ?? 'SLive · Tujuan Obrolan';
      isOnline = false;
      lastSeenLabel = 'Siap kirim pesan';
    } else if (peer) {
      originalTitle = peer.displayName;
      title = contactOverride?.nickname || peer.displayName;
      subtitle = sanitizeContactSubtitle(peer.bio) || sanitizeContactSubtitle(subtitle);
      avatarColor = peer.avatarColor || avatarColor;
      isOnline = peer.isOnline;
      lastSeenAt = peer.lastSeenAt;
      lastSeenLabel = formatLastSeenStatus(peer.isOnline, peer.lastSeenAt, 'Offline');
    } else {
      subtitle = sanitizeContactSubtitle(subtitle);
      if (contactOverride?.nickname) {
        title = contactOverride.nickname;
      }
      if (peerId === currentUid) {
        isOnline = true;
        lastSeenLabel = 'Catatan Pribadi · Online';
      }
    }
  } else {
    const onlineMembers = participantIds.filter((uid) => usersById.get(uid)?.isOnline).length;
    lastSeenLabel =
      onlineMembers > 0
        ? `${participantIds.length} anggota · ${onlineMembers} online`
        : `${participantIds.length} anggota`;
  }

  const creatorUid = createdBy ?? ownerId;

  return {
    id,
    type,
    title,
    originalTitle,
    subtitle,
    participantCount: participantIds.length,
    participantIds,
    createdBy,
    ownerId,
    peerUserId,
    avatarColor,
    isOnline,
    isTyping: false,
    lastSeenAt,
    lastSeenLabel,
    unreadCount: 0,
    lastMessageAt: toMillis(data.lastMessageAt ?? data.updatedAt ?? data.createdAt),
    lastMessageText:
      typeof data.lastMessageText === 'string' && data.lastMessageText
        ? data.lastMessageText
        : undefined,
    lastMessageSenderId:
      typeof data.lastMessageSenderId === 'string' && data.lastMessageSenderId
        ? data.lastMessageSenderId
        : undefined,
    members: participantIds.map((uid) => {
      const u = usersById.get(uid);
      return {
        id: uid,
        displayName: u?.displayName ?? (uid === currentUid ? 'Anda' : 'Pengguna SMessaging'),
        avatarColor: u?.avatarColor,
        isOnline: u?.isOnline,
        lastSeenAt: u?.lastSeenAt,
        ...(type === 'group'
          ? { role: creatorUid && uid === creatorUid ? 'owner' : 'member' }
          : {}),
      };
    }),
  };
}

function mapMessageDoc(id: string, chatId: string, data: DocumentData): ChatMessage {
  const statusRaw = data.status;
  const status: MessageStatus =
    statusRaw === 'sent' || statusRaw === 'delivered' || statusRaw === 'read'
      ? statusRaw
      : 'sent';

  const rawAtt = data.attachment;
  let attachment: MessageAttachment | undefined;

  if (rawAtt && typeof rawAtt === 'object') {
    const attKind =
      rawAtt.kind === 'image' ? 'image' : rawAtt.kind === 'file' ? 'file' : null;
    const rawAttDataUrl =
      typeof rawAtt.dataUrl === 'string' ? rawAtt.dataUrl.replace(/\s+/g, '') : '';
    const rawDownloadUrl =
      typeof rawAtt.downloadUrl === 'string' && rawAtt.downloadUrl.startsWith('https://')
        ? rawAtt.downloadUrl.trim().slice(0, 1024)
        : undefined;
    const rawStoragePath =
      typeof rawAtt.storagePath === 'string' && rawAtt.storagePath.length <= 256
        ? rawAtt.storagePath.trim()
        : undefined;
    const rawFileName =
      typeof rawAtt.fileName === 'string' ? rawAtt.fileName : undefined;
    const normalizedMime = normalizeAttachmentMimeType(
      typeof rawAtt.mimeType === 'string' ? rawAtt.mimeType : undefined,
      rawFileName
    );
    const safeFileName = sanitizeAttachmentFileName(
      rawFileName,
      attKind === 'file' ? 'zip' : 'jpg'
    );

    if (attKind === 'image') {
      const isSafeImageDataUrl =
        /^data:image\/(jpeg|jpg|pjpeg|png|webp|gif)(?:;charset=[^;,]+)?;base64,[A-Za-z0-9+/=]+$/i.test(
          rawAttDataUrl
        );
      if (isSafeImageDataUrl || rawDownloadUrl) {
        attachment = {
          kind: 'image',
          dataUrl: isSafeImageDataUrl ? rawAttDataUrl : '',
          ...(rawDownloadUrl ? { downloadUrl: rawDownloadUrl } : {}),
          ...(rawStoragePath ? { storagePath: rawStoragePath } : {}),
          mimeType: normalizedMime || 'image/jpeg',
          fileName: safeFileName,
          sizeBytes: typeof rawAtt.sizeBytes === 'number' ? rawAtt.sizeBytes : 0,
          width: typeof rawAtt.width === 'number' ? rawAtt.width : undefined,
          height: typeof rawAtt.height === 'number' ? rawAtt.height : undefined,
        };
      }
    } else if (attKind === 'file') {
      const isSafeFileDataUrl =
        /^data:(?:application\/(?:zip|x-zip-compressed|x-zip|pdf|msword|vnd\.openxmlformats-officedocument\.[^;,]+|vnd\.ms-excel)|multipart\/x-zip|text\/(?:plain|csv))(?:;charset=[^;,]+)?;base64,[A-Za-z0-9+/=]+$/i.test(
          rawAttDataUrl
        );
      if (isSafeFileDataUrl || rawDownloadUrl) {
        attachment = {
          kind: 'file',
          dataUrl: isSafeFileDataUrl ? rawAttDataUrl : '',
          ...(rawDownloadUrl ? { downloadUrl: rawDownloadUrl } : {}),
          ...(rawStoragePath ? { storagePath: rawStoragePath } : {}),
          mimeType: normalizedMime || 'application/zip',
          fileName: safeFileName,
          sizeBytes: typeof rawAtt.sizeBytes === 'number' ? rawAtt.sizeBytes : 0,
        };
      }
    }
  }

  let linkPreview: MessageLinkPreview | undefined;
  const rawPreview = data.linkPreview;
  if (
    rawPreview &&
    typeof rawPreview === 'object' &&
    typeof rawPreview.url === 'string' &&
    isSafeHttpUrl(rawPreview.url) &&
    typeof rawPreview.domain === 'string' &&
    typeof rawPreview.title === 'string' &&
    rawPreview.title.trim()
  ) {
    const safeImg =
      typeof rawPreview.imageUrl === 'string' && isSafeHttpUrl(rawPreview.imageUrl)
        ? rawPreview.imageUrl.slice(0, 1024)
        : undefined;
    linkPreview = {
      url: rawPreview.url.slice(0, 1024),
      domain: rawPreview.domain.slice(0, 255),
      title: rawPreview.title.trim().slice(0, 240),
      ...(typeof rawPreview.description === 'string' && rawPreview.description.trim()
        ? { description: rawPreview.description.trim().slice(0, 400) }
        : {}),
      ...(safeImg ? { imageUrl: safeImg } : {}),
      ...(typeof rawPreview.siteName === 'string' && rawPreview.siteName.trim()
        ? { siteName: rawPreview.siteName.trim().slice(0, 120) }
        : {}),
      ...(rawPreview.status === 'ready' || rawPreview.status === 'fallback'
        ? { status: rawPreview.status }
        : {}),
    };
  }

  const rawReactions = data.reactions;
  let reactions: MessageReactions | undefined;
  if (rawReactions && typeof rawReactions === 'object' && !Array.isArray(rawReactions)) {
    const cleaned: MessageReactions = {};
    for (const [emoji, list] of Object.entries(rawReactions as Record<string, unknown>)) {
      if (Array.isArray(list)) {
        const users = list.filter((u): u is string => typeof u === 'string' && u.length > 0);
        if (users.length > 0) cleaned[emoji] = users;
      }
    }
    if (Object.keys(cleaned).length > 0) {
      reactions = cleaned;
    }
  }

  let statusReply: MessageStatusReply | undefined;
  const rawStatusReply = data.statusReply;
  if (
    rawStatusReply &&
    typeof rawStatusReply === 'object' &&
    typeof rawStatusReply.statusId === 'string' &&
    rawStatusReply.statusId.trim() &&
    typeof rawStatusReply.authorName === 'string' &&
    rawStatusReply.authorName.trim()
  ) {
    const stRaw = rawStatusReply.statusType;
    const statusType: StatusMediaType =
      stRaw === 'image' || stRaw === 'video' ? stRaw : 'text';
    const rawMediaUrl =
      typeof rawStatusReply.mediaUrl === 'string'
        ? rawStatusReply.mediaUrl.trim()
        : '';
    const isSafeReplyMedia =
      rawMediaUrl.length >= 8 &&
      rawMediaUrl.length <= 300000 &&
      (/^https?:\/\//i.test(rawMediaUrl) || /^data:image\//i.test(rawMediaUrl));

    statusReply = {
      statusId: rawStatusReply.statusId.trim().slice(0, 128),
      statusType,
      authorName: rawStatusReply.authorName.trim().slice(0, 80),
      ...(typeof rawStatusReply.text === 'string' && rawStatusReply.text.trim()
        ? { text: rawStatusReply.text.trim().slice(0, 300) }
        : {}),
      ...(isSafeReplyMedia ? { mediaUrl: rawMediaUrl } : {}),
      ...(typeof rawStatusReply.bgColor === 'string' && rawStatusReply.bgColor.trim()
        ? { bgColor: rawStatusReply.bgColor.trim().slice(0, 64) }
        : {}),
    };
  }

  const e2ee = isValidE2eePayload(data.e2ee) ? data.e2ee : undefined;

  return {
    id,
    clientTempId:
      typeof data.clientTempId === 'string' && data.clientTempId ? data.clientTempId : id,
    threadId: chatId,
    senderId: typeof data.senderId === 'string' ? data.senderId : 'unknown',
    senderName: typeof data.senderName === 'string' ? data.senderName : 'Pengguna SMessaging',
    text: typeof data.text === 'string' ? data.text : '',
    ...(e2ee ? { e2ee } : {}),
    timestamp: toMillis(data.createdAt),
    status,
    replyToId: typeof data.replyToId === 'string' && data.replyToId ? data.replyToId : undefined,
    ...(statusReply ? { statusReply } : {}),
    attachment,
    ...(linkPreview ? { linkPreview } : {}),
    ...(data.isSystem === true ? { isSystem: true } : {}),
    reactions,
  };
}

function mapUserDirectoryDoc(
  uid: string,
  d: DocumentData
): FirestoreUserDirectoryEntry {
  const role = d.role === 'admin' ? 'admin' : 'member';
  const status =
    d.status === 'active' || d.status === 'suspended' ? d.status : 'pending';
  const rawPhone =
    typeof d.phoneNumber === 'string' && d.phoneNumber.trim()
      ? d.phoneNumber.trim()
      : undefined;
  const phoneNormalized =
    typeof d.phoneNormalized === 'string' && d.phoneNormalized.trim()
      ? normalizePhoneNumber(d.phoneNormalized)
      : rawPhone
        ? normalizePhoneNumber(rawPhone)
        : '';

  return {
    uid,
    displayName: typeof d.displayName === 'string' ? d.displayName : 'Pengguna SMessaging',
    username:
      typeof d.username === 'string' && d.username.trim()
        ? d.username.trim()
        : undefined,
    handle:
      typeof d.handle === 'string' && d.handle.trim() ? d.handle.trim() : undefined,
    email: typeof d.email === 'string' && d.email ? d.email : undefined,
    phoneNumber: rawPhone,
    ...(phoneNormalized ? { phoneNormalized } : {}),
    photoURL: typeof d.photoURL === 'string' && d.photoURL ? d.photoURL : undefined,
    bio: typeof d.bio === 'string' ? sanitizeContactSubtitle(d.bio) ?? '' : '',
    avatarColor:
      typeof d.avatarColor === 'string' && d.avatarColor
        ? d.avatarColor
        : pickAvatarColor(uid),
    role,
    status,
    isOnline: Boolean(d.online ?? d.isOnline),
    lastSeenAt: toIsoString(d.lastSeen ?? d.lastSeenAt),
    ...(isValidE2eePublicKey(d.e2eePublicKey)
      ? { e2eePublicKey: d.e2eePublicKey }
      : {}),
  };
}

export async function fetchUserE2eePublicKey(uid: string): Promise<string | undefined> {
  if (!isFirebaseConfigured || !firebaseDb || !uid) return undefined;
  try {
    const dirSnap = await getDoc(doc(firebaseDb, 'user_directory', uid));
    if (dirSnap.exists()) {
      const candidate = dirSnap.data()?.e2eePublicKey;
      if (isValidE2eePublicKey(candidate)) {
        return candidate;
      }
    }
    const userSnap = await getDoc(doc(firebaseDb, 'users', uid));
    if (userSnap.exists()) {
      const candidate = userSnap.data()?.e2eePublicKey;
      if (isValidE2eePublicKey(candidate)) {
        return candidate;
      }
    }
  } catch {
    // Abaikan kegagalan lookup kunci publik E2EE agar pesan tetap terkirim dengan TLS.
  }
  return undefined;
}

export type PhoneLookupResult =
  | { status: 'found'; user: FirestoreUserDirectoryEntry }
  | { status: 'self'; user: FirestoreUserDirectoryEntry }
  | { status: 'not_found' };

const FIRESTORE_LOOKUP_TIMEOUT_MS = 10_000;

async function withLookupTimeout<T>(promise: Promise<T>, timeoutMs = FIRESTORE_LOOKUP_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Firestore lookup timeout')), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

function pickBestPhoneMatch(
  entries: FirestoreUserDirectoryEntry[],
  targetPhone: string,
  excludeUid?: string
): PhoneLookupResult {
  const matches = entries.filter(
    (entry) =>
      entry.status === 'active' &&
      (isSameNormalizedPhone(entry.phoneNormalized || entry.phoneNumber, targetPhone) ||
        isSamePhoneNumber(entry.phoneNumber, targetPhone))
  );
  if (matches.length === 0) {
    return { status: 'not_found' };
  }
  const nonSelf = excludeUid ? matches.find((m) => m.uid !== excludeUid) : matches[0];
  if (nonSelf) {
    return { status: 'found', user: nonSelf };
  }
  return { status: 'self', user: matches[0] };
}

function pickBestIdentityMatch(
  entries: FirestoreUserDirectoryEntry[],
  rawQuery: string,
  excludeUid?: string
): PhoneLookupResult {
  const trimmed = rawQuery.trim();
  if (!trimmed) return { status: 'not_found' };

  const lower = trimmed.toLowerCase();
  const cleanedHandle = lower.replace(/^@+/, '');
  const looksLikeEmail = trimmed.includes('@') && !trimmed.startsWith('@');
  const normalizedPhone = !looksLikeEmail
    ? normalizePhoneNumber(trimmed) || normalizeComparablePhone(trimmed)
    : '';

  const matches = entries.filter((entry) => {
    if (entry.status !== 'active') return false;
    if (
      normalizedPhone &&
      (isSameNormalizedPhone(entry.phoneNormalized || entry.phoneNumber, normalizedPhone) ||
        isSamePhoneNumber(entry.phoneNumber, normalizedPhone))
    ) {
      return true;
    }
    const entryEmail = entry.email?.trim().toLowerCase() ?? '';
    if (looksLikeEmail && entryEmail && entryEmail === lower) {
      return true;
    }
    const entryUsername = entry.username?.trim().toLowerCase().replace(/^@+/, '') ?? '';
    const entryHandle = entry.handle?.trim().toLowerCase().replace(/^@+/, '') ?? '';
    const emailLocal = entryEmail.includes('@') ? entryEmail.split('@')[0] : '';
    const displayLower = entry.displayName.trim().toLowerCase();
    return Boolean(
      cleanedHandle &&
        (entryUsername === cleanedHandle ||
          entryHandle === cleanedHandle ||
          emailLocal === cleanedHandle ||
          displayLower === cleanedHandle)
    );
  });

  if (matches.length === 0) {
    return { status: 'not_found' };
  }
  const nonSelf = excludeUid ? matches.find((m) => m.uid !== excludeUid) : matches[0];
  if (nonSelf) {
    return { status: 'found', user: nonSelf };
  }
  return { status: 'self', user: matches[0] };
}

export async function findFirestoreUserByPhone(
  rawOrNormalizedPhone: string,
  excludeUid?: string
): Promise<PhoneLookupResult> {
  const targetPhone =
    normalizePhoneNumber(rawOrNormalizedPhone) ||
    normalizeComparablePhone(rawOrNormalizedPhone);
  if (!targetPhone) {
    return { status: 'not_found' };
  }
  return findFirestoreUserByIdentity(targetPhone, excludeUid);
}

export async function findFirestoreUserByIdentity(
  rawQuery: string,
  excludeUid?: string
): Promise<PhoneLookupResult> {
  const { db } = requireFirebaseServices();
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return { status: 'not_found' };
  }

  const lower = trimmed.toLowerCase();
  const cleanedHandle = lower.replace(/^@+/, '');
  const looksLikeEmail = trimmed.includes('@') && !trimmed.startsWith('@');
  const targetPhone = !looksLikeEmail
    ? normalizePhoneNumber(trimmed) || normalizeComparablePhone(trimmed)
    : '';
  const hasDigits = /\d{6,}/.test(trimmed.replace(/[^\d]/g, ''));

  const collectionsToCheck = ['user_directory', 'users'] as const;
  let lastPermissionOrNetworkError: unknown = null;
  let anyCollectionReadable = false;

  for (const colName of collectionsToCheck) {
    const targetedFields: Array<{ field: string; value: string }> = [];
    if (hasDigits && targetPhone) {
      targetedFields.push({ field: 'phoneNormalized', value: targetPhone });
      targetedFields.push({ field: 'phoneNumber', value: targetPhone });
    }
    if (looksLikeEmail) {
      targetedFields.push({ field: 'email', value: lower });
    }
    if (colName === 'user_directory' && !hasDigits && !looksLikeEmail && cleanedHandle) {
      targetedFields.push({ field: 'username', value: cleanedHandle });
    }

    for (const tf of targetedFields) {
      try {
        const snap = await withLookupTimeout(
          getDocs(
            query(
              collection(db, colName),
              where('status', '==', 'active'),
              where(tf.field, '==', tf.value),
              limit(10)
            )
          )
        );
        anyCollectionReadable = true;
        if (!snap.empty) {
          const entries = snap.docs.map((d) => mapUserDirectoryDoc(d.id, d.data()));
          const resolved =
            hasDigits && targetPhone
              ? pickBestPhoneMatch(entries, targetPhone, excludeUid)
              : pickBestIdentityMatch(entries, trimmed, excludeUid);
          if (resolved.status !== 'not_found') {
            return resolved;
          }
        }
      } catch (err) {
        lastPermissionOrNetworkError = err;
      }
    }

    // Fallback scan aktif dibatasi untuk akun lama tanpa field ternormalisasi atau pencarian username/displayName
    try {
      const fallbackSnap = await withLookupTimeout(
        getDocs(
          query(
            collection(db, colName),
            where('status', '==', 'active'),
            limit(DIRECTORY_USERS_QUERY_LIMIT)
          )
        )
      );
      anyCollectionReadable = true;
      const fallbackEntries = fallbackSnap.docs.map((d) =>
        mapUserDirectoryDoc(d.id, d.data())
      );
      const resolved =
        hasDigits && targetPhone
          ? pickBestPhoneMatch(fallbackEntries, targetPhone, excludeUid)
          : pickBestIdentityMatch(fallbackEntries, trimmed, excludeUid);
      if (resolved.status !== 'not_found') {
        return resolved;
      }
    } catch (err) {
      lastPermissionOrNetworkError = err;
    }
  }

  if (!anyCollectionReadable && lastPermissionOrNetworkError) {
    handleFirestoreError(lastPermissionOrNetworkError, OperationType.LIST, 'user_directory');
  }
  return { status: 'not_found' };
}

export async function matchFirestoreUsersByPhones(
  rawPhones: string[],
  options?: {
    excludeUid?: string;
    directoryUsers?: FirestoreUserDirectoryEntry[];
  }
): Promise<FirestoreUserDirectoryEntry[]> {
  const normalizedTargets = deduplicateNormalizedPhones(rawPhones);
  if (normalizedTargets.length === 0) {
    return [];
  }

  const targetSet = new Set(normalizedTargets);
  const mergedByUid = new Map<string, FirestoreUserDirectoryEntry>();
  for (const cached of options?.directoryUsers ?? []) {
    if (cached.status === 'active') {
      mergedByUid.set(cached.uid, cached);
    }
  }

  if (isFirebaseConfigured && firebaseDb) {
    const collectionsToRead = ['user_directory', 'users'] as const;
    let lastErr: unknown = null;
    let readSucceeded = false;

    for (const colName of collectionsToRead) {
      try {
        const snap = await withLookupTimeout(
          getDocs(
            query(
              collection(firebaseDb, colName),
              where('status', '==', 'active'),
              limit(DIRECTORY_USERS_QUERY_LIMIT)
            )
          )
        );
        readSucceeded = true;
        for (const docSnap of snap.docs) {
          const mapped = mapUserDirectoryDoc(docSnap.id, docSnap.data());
          if (mapped.status === 'active' && !mergedByUid.has(mapped.uid)) {
            mergedByUid.set(mapped.uid, mapped);
          }
        }
      } catch (err) {
        lastErr = err;
      }
    }

    if (!readSucceeded && mergedByUid.size === 0 && lastErr) {
      handleFirestoreError(lastErr, OperationType.LIST, 'user_directory');
    }
  }

  const matched: FirestoreUserDirectoryEntry[] = [];
  for (const user of mergedByUid.values()) {
    if (user.status !== 'active') continue;
    if (options?.excludeUid && user.uid === options.excludeUid) continue;

    const candidateNormalized =
      user.phoneNormalized ||
      (user.phoneNumber ? normalizePhoneNumber(user.phoneNumber) : '');
    if (candidateNormalized && targetSet.has(candidateNormalized)) {
      matched.push(user);
    }
  }

  return matched.sort((a, b) => a.displayName.localeCompare(b.displayName, 'id-ID'));
}

export function subscribeDirectoryUsers(
  onUsers: (users: FirestoreUserDirectoryEntry[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const { db } = requireFirebaseServices();
  let fallbackUnsub: Unsubscribe | null = null;
  let stopped = false;

  const primaryQuery = query(
    collection(db, 'users'),
    where('status', '==', 'active'),
    limit(DIRECTORY_USERS_QUERY_LIMIT)
  );

  const primaryUnsub = onSnapshot(
    primaryQuery,
    (snapshot) => {
      const users: FirestoreUserDirectoryEntry[] = snapshot.docs
        .map((docSnap) => mapUserDirectoryDoc(docSnap.id, docSnap.data()))
        .filter((u) => u.status === 'active')
        .sort((a, b) => a.displayName.localeCompare(b.displayName, 'id-ID'));
      onUsers(users);
    },
    (error) => {
      if (!stopped && !fallbackUnsub) {
        const dirQuery = query(
          collection(db, 'user_directory'),
          where('status', '==', 'active'),
          limit(DIRECTORY_USERS_QUERY_LIMIT)
        );
        fallbackUnsub = onSnapshot(
          dirQuery,
          (snap) => {
            const users: FirestoreUserDirectoryEntry[] = snap.docs
              .map((docSnap) => mapUserDirectoryDoc(docSnap.id, docSnap.data()))
              .filter((u) => u.status === 'active')
              .sort((a, b) => a.displayName.localeCompare(b.displayName, 'id-ID'));
            onUsers(users);
          },
          () => {
            try {
              handleFirestoreError(error, OperationType.LIST, 'users');
            } catch (wrapped) {
              onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
            }
          }
        );
        return;
      }
      try {
        handleFirestoreError(error, OperationType.LIST, 'users');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return () => {
    stopped = true;
    primaryUnsub();
    fallbackUnsub?.();
  };
}

export function subscribeUserContacts(
  currentUid: string,
  onContacts: (contacts: ContactEntry[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const { db } = requireFirebaseServices();
  const path = `users/${currentUid}/contacts`;
  const q = query(
    collection(db, 'users', currentUid, 'contacts'),
    limit(USER_CONTACTS_QUERY_LIMIT)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const contacts: ContactEntry[] = [];
      for (const docSnap of snapshot.docs) {
        const d = docSnap.data();
        const nickname = typeof d.nickname === 'string' ? d.nickname.trim() : '';
        if (!nickname) continue;
        contacts.push({
          contactUid:
            typeof d.contactUid === 'string' && d.contactUid ? d.contactUid : docSnap.id,
          nickname,
          originalName:
            typeof d.originalName === 'string' && d.originalName.trim()
              ? d.originalName.trim()
              : undefined,
          phoneNumber:
            typeof d.phoneNumber === 'string' && d.phoneNumber.trim()
              ? d.phoneNumber.trim()
              : undefined,
          updatedAt: toIsoString(d.updatedAt),
        });
      }
      onContacts(contacts);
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

export function subscribeUserThreads(
  currentUid: string,
  getUsersMap: () => Map<string, FirestoreUserDirectoryEntry>,
  getContactsMap: () => Map<string, ContactEntry>,
  onThreads: (threads: ChatThread[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const { db } = requireFirebaseServices();
  const path = 'chats';
  let activeUnsub: Unsubscribe | null = null;
  let unmounted = false;

  const indexedQuery = query(
    collection(db, path),
    where('participantIds', 'array-contains', currentUid),
    orderBy('lastMessageAt', 'desc'),
    limit(CHAT_THREADS_QUERY_LIMIT)
  );

  const attachFallback = () => {
    if (unmounted) return;
    const fallbackQuery = query(
      collection(db, path),
      where('participantIds', 'array-contains', currentUid),
      limit(CHAT_THREADS_QUERY_LIMIT)
    );
    activeUnsub = onSnapshot(
      fallbackQuery,
      (snapshot) => {
        const usersById = getUsersMap();
        const contactsById = getContactsMap();
        const threads = snapshot.docs
          .map((docSnap) =>
            mapChatDoc(docSnap.id, docSnap.data(), currentUid, usersById, contactsById)
          )
          .sort((a, b) => b.lastMessageAt - a.lastMessageAt);
        onThreads(threads);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  };

  activeUnsub = onSnapshot(
    indexedQuery,
    (snapshot) => {
      const usersById = getUsersMap();
      const contactsById = getContactsMap();
      const threads = snapshot.docs.map((docSnap) =>
        mapChatDoc(docSnap.id, docSnap.data(), currentUid, usersById, contactsById)
      );
      onThreads(threads);
    },
    (error) => {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'failed-precondition') {
        activeUnsub?.();
        attachFallback();
        return;
      }
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return () => {
    unmounted = true;
    activeUnsub?.();
  };
}

export function subscribeThreadMessages(
  chatId: string,
  onMessages: (messages: ChatMessage[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const { db } = requireFirebaseServices();
  const path = `chats/${chatId}/messages`;
  const q = query(
    collection(db, 'chats', chatId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(CHAT_MESSAGES_QUERY_LIMIT)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const messages = snapshot.docs
        .map((docSnap) => mapMessageDoc(docSnap.id, chatId, docSnap.data()))
        .reverse();
      onMessages(messages);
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

export async function sendFirestoreMessage(params: {
  threadId: string;
  participantIds: string[];
  message: ChatMessage;
}): Promise<string> {
  const { db } = requireFirebaseServices();
  const { threadId: chatId, participantIds, message } = params;
  const messagesPath = `chats/${chatId}/messages`;

  const validE2ee = isValidE2eePayload(message.e2ee) ? message.e2ee : undefined;

  const payload: Record<string, unknown> = {
    clientTempId: message.clientTempId,
    chatId,
    senderId: message.senderId,
    senderName: message.senderName.slice(0, 80) || 'Pengguna SMessaging',
    participantIds: participantIds.slice(0, 50),
    text: validE2ee ? '' : message.text.slice(0, 4000),
    ...(validE2ee
      ? {
          e2ee: {
            v: 1,
            iv: validE2ee.iv,
            ct: validE2ee.ct,
            senderPublicKey: validE2ee.senderPublicKey,
            ...(validE2ee.recipientPublicKey
              ? { recipientPublicKey: validE2ee.recipientPublicKey }
              : {}),
          },
        }
      : {}),
    status: 'sent',
    createdAt: serverTimestamp(),
  };

  if (message.replyToId) {
    payload.replyToId = message.replyToId;
  }
  if (message.attachment) {
    const cleanDataUrl = (message.attachment.dataUrl || '').replace(/\s+/g, '');
    const cleanDownloadUrl =
      message.attachment.downloadUrl && message.attachment.downloadUrl.startsWith('https://')
        ? message.attachment.downloadUrl.trim().slice(0, 1024)
        : undefined;

    if (!cleanDownloadUrl) {
      if (cleanDataUrl.length > 650000 || message.attachment.sizeBytes > 600000) {
        throw new Error(
          'Ukuran berkas melebihi batas kirim langsung (maksimal 450 KB).'
        );
      }
    } else if (message.attachment.sizeBytes > 10 * 1024 * 1024) {
      throw new Error('Ukuran berkas melebihi batas maksimal 10 MB.');
    }

    const safeFileName = sanitizeAttachmentFileName(
      message.attachment.fileName,
      message.attachment.kind === 'file' ? 'zip' : 'jpg'
    );
    const safeMime = (
      normalizeAttachmentMimeType(message.attachment.mimeType, safeFileName) ||
      (message.attachment.kind === 'file' ? 'application/zip' : 'image/jpeg')
    ).slice(0, 128);

    payload.attachment = {
      kind: message.attachment.kind,
      dataUrl: cleanDownloadUrl ? '' : cleanDataUrl,
      ...(cleanDownloadUrl ? { downloadUrl: cleanDownloadUrl } : {}),
      ...(message.attachment.storagePath
        ? { storagePath: message.attachment.storagePath.slice(0, 256) }
        : {}),
      mimeType: safeMime,
      fileName: safeFileName,
      sizeBytes: Math.max(0, Math.round(message.attachment.sizeBytes)),
      ...(typeof message.attachment.width === 'number'
        ? { width: message.attachment.width }
        : {}),
      ...(typeof message.attachment.height === 'number'
        ? { height: message.attachment.height }
        : {}),
    };
  }

  if (!validE2ee && message.linkPreview && isSafeHttpUrl(message.linkPreview.url)) {
    payload.linkPreview = {
      url: message.linkPreview.url.slice(0, 1024),
      domain: message.linkPreview.domain.slice(0, 255),
      title: message.linkPreview.title.slice(0, 240),
      ...(message.linkPreview.description
        ? { description: message.linkPreview.description.slice(0, 400) }
        : {}),
      ...(message.linkPreview.imageUrl && isSafeHttpUrl(message.linkPreview.imageUrl)
        ? { imageUrl: message.linkPreview.imageUrl.slice(0, 1024) }
        : {}),
      ...(message.linkPreview.siteName
        ? { siteName: message.linkPreview.siteName.slice(0, 120) }
        : {}),
      ...(message.linkPreview.status ? { status: message.linkPreview.status } : {}),
    };
  }

  if (message.statusReply && message.statusReply.statusId && message.statusReply.authorName) {
    const sr = message.statusReply;
    const rawMediaUrl = typeof sr.mediaUrl === 'string' ? sr.mediaUrl.trim() : '';
    const isSafeSrMedia =
      rawMediaUrl.length >= 8 &&
      rawMediaUrl.length <= 300000 &&
      (/^https?:\/\//i.test(rawMediaUrl) || /^data:image\//i.test(rawMediaUrl));

    payload.statusReply = {
      statusId: sr.statusId.trim().slice(0, 128),
      statusType: sr.statusType,
      authorName: sr.authorName.trim().slice(0, 80) || 'SMessaging',
      ...(sr.text && sr.text.trim() ? { text: sr.text.trim().slice(0, 300) } : {}),
      ...(isSafeSrMedia ? { mediaUrl: rawMediaUrl } : {}),
      ...(sr.bgColor && sr.bgColor.trim()
        ? { bgColor: sr.bgColor.trim().slice(0, 64) }
        : {}),
    };
  }

  try {
    const docRef = await addDoc(collection(db, 'chats', chatId, 'messages'), payload);
    const preview = validE2ee
      ? message.attachment
        ? message.attachment.kind === 'file'
          ? `Berkas · ${message.attachment.fileName}`
          : 'Foto terenkripsi'
        : message.statusReply
          ? `Status · ${ENCRYPTED_THREAD_PREVIEW_TEXT}`
          : ENCRYPTED_THREAD_PREVIEW_TEXT
      : message.attachment
        ? message.attachment.kind === 'file'
          ? message.text.trim()
            ? `Berkas (${message.attachment.fileName}) · ${message.text.trim()}`
            : `Berkas · ${message.attachment.fileName}`
          : message.text.trim()
            ? `Foto · ${message.text.trim()}`
            : 'Foto'
        : message.statusReply
          ? message.text.trim()
            ? `Status · ${message.text.trim()}`
            : 'Status'
          : message.text.trim() || 'Pesan';

    await updateDoc(doc(db, 'chats', chatId), {
      lastMessageText: preview.slice(0, 300),
      lastMessageSenderId: message.senderId,
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    void dispatchMessageRemotePush({
      db,
      chatId,
      fallbackParticipantIds: participantIds,
      senderId: message.senderId,
      senderName: message.senderName,
      body: preview,
    });

    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, messagesPath);
  }
}

async function dispatchMessageRemotePush(params: {
  db: NonNullable<typeof firebaseDb>;
  chatId: string;
  fallbackParticipantIds: string[];
  senderId: string;
  senderName: string;
  body: string;
}): Promise<void> {
  try {
    let recipientUids = params.fallbackParticipantIds;
    let chatTitle: string | undefined;

    try {
      const chatSnap = await getDoc(doc(params.db, 'chats', params.chatId));
      if (chatSnap.exists()) {
        const data = chatSnap.data() as Record<string, unknown>;
        if (Array.isArray(data.participantIds)) {
          const parsed = data.participantIds.filter(
            (id): id is string => typeof id === 'string' && id.trim().length > 0
          );
          if (parsed.length > 0) {
            recipientUids = parsed;
          }
        }
        if (
          data.type === 'group' &&
          typeof data.title === 'string' &&
          data.title.trim()
        ) {
          chatTitle = data.title.trim();
        }
      }
    } catch {
      // Gunakan fallback participantIds jika dokumen chat gagal dibaca.
    }

    const filteredRecipients = recipientUids.filter(
      (uid) => uid.trim() !== '' && uid !== params.senderId
    );
    if (filteredRecipients.length === 0) return;

    await triggerRemotePushNotification({
      kind: 'message',
      recipientUids: filteredRecipients,
      title: chatTitle || params.senderName.trim() || 'SMessaging',
      body: params.body.slice(0, 240),
      threadId: params.chatId,
    });
  } catch {
    // Non-blocking: kegagalan push tidak boleh membatalkan pengiriman pesan.
  }
}

export async function updateFirestoreMessageLinkPreview(
  chatId: string,
  messageId: string,
  linkPreview: MessageLinkPreview
): Promise<void> {
  if (!isSafeHttpUrl(linkPreview.url)) return;
  const { db } = requireFirebaseServices();
  const path = `chats/${chatId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
      linkPreview: {
        url: linkPreview.url.slice(0, 1024),
        domain: linkPreview.domain.slice(0, 255),
        title: linkPreview.title.slice(0, 240),
        ...(linkPreview.description
          ? { description: linkPreview.description.slice(0, 400) }
          : {}),
        ...(linkPreview.imageUrl && isSafeHttpUrl(linkPreview.imageUrl)
          ? { imageUrl: linkPreview.imageUrl.slice(0, 1024) }
          : {}),
        ...(linkPreview.siteName ? { siteName: linkPreview.siteName.slice(0, 120) } : {}),
        ...(linkPreview.status ? { status: linkPreview.status } : {}),
      },
    });
  } catch {
    // Non-blocking: jangan ganggu alur chat jika update linkPreview tertolak/offline.
  }
}

export async function markFirestoreMessagesRead(
  chatId: string,
  messageIds: string[]
): Promise<void> {
  if (messageIds.length === 0) return;
  const { db } = requireFirebaseServices();

  await Promise.all(
    messageIds.map(async (messageId) => {
      const path = `chats/${chatId}/messages/${messageId}`;
      try {
        await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
          status: 'read',
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    })
  );
}

export async function updateFirestoreMessageReactions(
  chatId: string,
  messageId: string,
  reactions: MessageReactions | undefined
): Promise<void> {
  const { db } = requireFirebaseServices();
  const path = `chats/${chatId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
      reactions: reactions && Object.keys(reactions).length > 0 ? reactions : deleteField(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFirestoreMessage(
  chatId: string,
  messageId: string
): Promise<void> {
  const { db } = requireFirebaseServices();
  const path = `chats/${chatId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'chats', chatId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createOrOpenDirectFirestoreThread(
  currentProfile: UserProfile,
  peerUser: FirestoreUserDirectoryEntry
): Promise<string> {
  const { db } = requireFirebaseServices();
  const chatsPath = 'chats';

  try {
    const q = query(
      collection(db, chatsPath),
      where('participantIds', 'array-contains', currentProfile.id),
      limit(CHAT_THREADS_QUERY_LIMIT)
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      const data = d.data();
      const ids = Array.isArray(data.participantIds) ? data.participantIds : [];
      if (
        data.type === 'private' &&
        ids.length === 2 &&
        ids.includes(currentProfile.id) &&
        ids.includes(peerUser.uid)
      ) {
        return d.id;
      }
    }

    const participantIds =
      currentProfile.id === peerUser.uid
        ? [currentProfile.id]
        : [currentProfile.id, peerUser.uid];

    const created = await addDoc(collection(db, chatsPath), {
      type: 'private',
      title: peerUser.displayName.slice(0, 80),
      subtitle: (sanitizeContactSubtitle(peerUser.bio) ?? '').slice(0, 160),
      avatarColor: peerUser.avatarColor || pickAvatarColor(peerUser.uid),
      participantIds,
      createdBy: currentProfile.id,
      lastMessageText: '',
      lastMessageSenderId: currentProfile.id,
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return created.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, chatsPath);
  }
}

export async function createOrOpenSliveDestinationThread(
  currentProfile: UserProfile,
  targetLabel: string
): Promise<string> {
  const { db } = requireFirebaseServices();
  const chatsPath = 'chats';
  const cleanLabel = targetLabel.trim().slice(0, 80) || 'Toko SLive';
  const normalizedTarget = cleanLabel.toLowerCase().replace(/^@+/, '');

  try {
    const q = query(
      collection(db, chatsPath),
      where('participantIds', 'array-contains', currentProfile.id),
      limit(CHAT_THREADS_QUERY_LIMIT)
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      const data = d.data();
      const ids = Array.isArray(data.participantIds) ? data.participantIds : [];
      const existingTitle =
        typeof data.title === 'string'
          ? data.title.trim().toLowerCase().replace(/^@+/, '')
          : '';
      if (
        data.type === 'private' &&
        ids.length === 1 &&
        ids[0] === currentProfile.id &&
        existingTitle === normalizedTarget
      ) {
        return d.id;
      }
    }

    const created = await addDoc(collection(db, chatsPath), {
      type: 'private',
      title: cleanLabel,
      subtitle: 'SLive · Tujuan Obrolan',
      avatarColor: pickAvatarColor(cleanLabel),
      participantIds: [currentProfile.id],
      createdBy: currentProfile.id,
      lastMessageText: '',
      lastMessageSenderId: currentProfile.id,
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return created.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, chatsPath);
  }
}

export async function createGroupFirestoreThread(
  currentProfile: UserProfile,
  title: string,
  memberUids: string[]
): Promise<string> {
  const { db } = requireFirebaseServices();
  const chatsPath = 'chats';

  const participantIds = Array.from(
    new Set([currentProfile.id, ...memberUids.filter(Boolean)])
  ).slice(0, 50);

  try {
    const created = await addDoc(collection(db, chatsPath), {
      type: 'group',
      title: title.slice(0, 80),
      subtitle: 'Grup SMessaging',
      avatarColor: pickAvatarColor(title),
      participantIds,
      createdBy: currentProfile.id,
      lastMessageText: `Grup "${title}" dibuat oleh ${currentProfile.displayName}`,
      lastMessageSenderId: currentProfile.id,
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await addDoc(collection(db, 'chats', created.id, 'messages'), {
      clientTempId: `grp_init_${Date.now()}`,
      chatId: created.id,
      senderId: currentProfile.id,
      senderName: currentProfile.displayName.slice(0, 80),
      participantIds,
      text: `Grup "${title}" dibuat dengan ${participantIds.length} anggota.`,
      status: 'sent',
      createdAt: serverTimestamp(),
    });

    return created.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, chatsPath);
  }
}

export async function ensureStarterFirestoreThread(
  currentProfile: UserProfile
): Promise<void> {
  // Dinonaktifkan agar pendaftar baru memulai dengan daftar chat bersih (tanpa grup 1 anggota otomatis).
  return;
  const { db } = requireFirebaseServices();
  const chatsPath = 'chats';
  try {
    const q = query(
      collection(db, chatsPath),
      where('participantIds', 'array-contains', currentProfile.id),
      limit(1)
    );
    const snap = await getDocs(q);
    if (!snap.empty) return;

    const created = await addDoc(collection(db, chatsPath), {
      type: 'group',
      title: 'Ruang Kerja SMessaging',
      subtitle: 'SMessaging · Global Connection',
      avatarColor: 'bg-[#0A2540] text-white',
      participantIds: [currentProfile.id],
      createdBy: currentProfile.id,
      lastMessageText: 'Selamat datang di SMessaging!',
      lastMessageSenderId: currentProfile.id,
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await addDoc(collection(db, 'chats', created.id, 'messages'), {
      clientTempId: `welcome_${Date.now()}`,
      chatId: created.id,
      senderId: currentProfile.id,
      senderName: currentProfile.displayName.slice(0, 80),
      participantIds: [currentProfile.id],
      text: 'Selamat datang di SMessaging — Global Connection! Ruang ini terhubung langsung untuk komunikasi tim Anda.',
      status: 'sent',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, chatsPath);
  }
}

export async function upsertFirestoreContact(
  currentUid: string,
  params: {
    contactUid: string;
    nickname: string;
    originalName?: string;
    phoneNumber?: string;
  }
): Promise<void> {
  const { db } = requireFirebaseServices();
  const path = `users/${currentUid}/contacts/${params.contactUid}`;
  const contactRef = doc(db, 'users', currentUid, 'contacts', params.contactUid);
  const cleanedNickname = params.nickname.trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!cleanedNickname) {
    throw new Error('Nama kontak tidak boleh kosong.');
  }

  try {
    const existingSnap = await getDoc(contactRef);
    const optionalFields: Record<string, unknown> = {};
    if (params.originalName && params.originalName.trim()) {
      optionalFields.originalName = params.originalName.trim().slice(0, 80);
    }
    if (params.phoneNumber && params.phoneNumber.trim()) {
      const normalized = normalizePhoneNumber(params.phoneNumber);
      optionalFields.phoneNumber = (normalized || params.phoneNumber.trim()).slice(0, 24);
    }

    if (existingSnap.exists()) {
      await updateDoc(contactRef, {
        nickname: cleanedNickname,
        ...optionalFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(contactRef, {
        contactUid: params.contactUid,
        nickname: cleanedNickname,
        ...optionalFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteFirestoreContactEntry(
  currentUid: string,
  contactUid: string
): Promise<void> {
  const { db } = requireFirebaseServices();
  const path = `users/${currentUid}/contacts/${contactUid}`;
  try {
    await deleteDoc(doc(db, 'users', currentUid, 'contacts', contactUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

async function deleteSubcollectionDocs(
  chatId: string,
  subcollectionName: 'messages'
): Promise<void> {
  const { db } = requireFirebaseServices();
  const snap = await getDocs(collection(db, 'chats', chatId, subcollectionName));
  const refs = snap.docs.map((d) => d.ref);
  const chunkSize = 20;
  for (let i = 0; i < refs.length; i += chunkSize) {
    await Promise.all(refs.slice(i, i + chunkSize).map((ref) => deleteDoc(ref)));
  }
}

export async function deleteFirestoreChatThread(chatId: string): Promise<void> {
  const { db } = requireFirebaseServices();
  const path = `chats/${chatId}`;
  try {
    await deleteSubcollectionDocs(chatId, 'messages');
    await deleteDoc(doc(db, 'chats', chatId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteFirestoreContactAndChat(
  currentUid: string,
  contactUid: string,
  knownThreadId?: string
): Promise<string[]> {
  const { db } = requireFirebaseServices();
  const deletedThreadIds: string[] = [];

  await deleteFirestoreContactEntry(currentUid, contactUid);

  if (knownThreadId) {
    await deleteFirestoreChatThread(knownThreadId);
    deletedThreadIds.push(knownThreadId);
    return deletedThreadIds;
  }

  const path = 'chats';
  try {
    const q = query(
      collection(db, path),
      where('participantIds', 'array-contains', currentUid),
      limit(CHAT_THREADS_QUERY_LIMIT)
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      const data = d.data();
      if (data.type !== 'private') continue;
      const ids = Array.isArray(data.participantIds) ? data.participantIds : [];
      const matchesPeer =
        contactUid === currentUid
          ? ids.length === 1 && ids[0] === currentUid
          : ids.includes(contactUid);
      if (matchesPeer) {
        await deleteFirestoreChatThread(d.id);
        deletedThreadIds.push(d.id);
      }
    }
    return deletedThreadIds;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function renameGroupFirestoreThread(
  chatId: string,
  newTitle: string
): Promise<void> {
  const { db } = requireFirebaseServices();
  const cleaned = newTitle.trim().replace(/\s+/g, ' ').slice(0, 80);
  if (cleaned.length < 2) {
    throw new Error('Nama grup wajib diisi minimal 2 karakter.');
  }
  const path = `chats/${chatId}`;
  try {
    await updateDoc(doc(db, 'chats', chatId), {
      title: cleaned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

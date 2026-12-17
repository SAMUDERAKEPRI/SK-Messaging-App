import { DEFAULT_SERVER_CONFIG } from '../config/serverConfig';
import { createSeedData } from '../data/seedData';
import type {
  AuthSession,
  ChatMessage,
  ChatThread,
  ContactEntry,
  MessageAttachment,
  MessageLinkPreview,
  MessageReactions,
  NetworkState,
  PersistedMessagingState,
  ServerConfig,
  UserAppPreferences,
  UserProfile,
} from '../types/messaging';
import { sanitizeAttachmentFileName } from '../utils/imageAttachment';
import { isSafeHttpUrl } from '../utils/messageText';
import { getStoredUiLanguage, setStoredUiLanguage } from '../i18n/translations';
import { sanitizeContactSubtitle } from '../utils/validation';

export const DEFAULT_USER_PREFERENCES: UserAppPreferences = {
  notificationsAndSound: true,
  showOnlineStatus: true,
  dataSaverMode: false,
  language: 'id',
};

export const STORAGE_KEY = 'smessaging_chat_v1';
const LEGACY_STORAGE_KEYS = ['sk_chat_v3', 'sk_chat_v2', 'sk_chat_v1'] as const;
const STATE_VERSION = 3;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidNetworkState(value: unknown): value is NetworkState {
  return value === 'online' || value === 'reconnecting' || value === 'offline';
}

function sanitizePreferences(raw: unknown): UserAppPreferences {
  if (!isRecord(raw)) {
    return {
      ...DEFAULT_USER_PREFERENCES,
      language: getStoredUiLanguage(),
    };
  }
  return {
    notificationsAndSound: raw.notificationsAndSound !== false,
    showOnlineStatus: raw.showOnlineStatus !== false,
    dataSaverMode: raw.dataSaverMode === true,
    language:
      raw.language === 'en' || raw.language === 'id'
        ? raw.language
        : getStoredUiLanguage(),
  };
}

function sanitizeServerConfig(raw: unknown): ServerConfig {
  if (!isRecord(raw)) return { ...DEFAULT_SERVER_CONFIG };
  return {
    mode: raw.mode === 'firebase' ? 'firebase' : DEFAULT_SERVER_CONFIG.mode,
    firebaseProjectId:
      typeof raw.firebaseProjectId === 'string' && raw.firebaseProjectId.trim()
        ? raw.firebaseProjectId.trim()
        : DEFAULT_SERVER_CONFIG.firebaseProjectId,
  };
}

function sanitizeSession(raw: unknown): AuthSession | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.token !== 'string' ||
    typeof raw.userId !== 'string' ||
    typeof raw.identityValue !== 'string' ||
    (raw.identityMethod !== 'google' &&
      raw.identityMethod !== 'email' &&
      raw.identityMethod !== 'anonymous' &&
      raw.identityMethod !== 'phone')
  ) {
    return null;
  }
  return {
    token: raw.token,
    userId: raw.userId,
    identityMethod: raw.identityMethod === 'google' ? 'email' : raw.identityMethod,
    identityValue: raw.identityValue,
    issuedAt: typeof raw.issuedAt === 'number' ? raw.issuedAt : Date.now(),
    expiresAt: typeof raw.expiresAt === 'number' ? raw.expiresAt : Date.now() + 86_400_000,
    mode: raw.mode === 'firebase' ? 'firebase' : 'simulasi_lokal',
  };
}

function sanitizeProfile(raw: unknown): UserProfile | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || typeof raw.displayName !== 'string') {
    return null;
  }
  const role = raw.role === 'admin' ? 'admin' : 'member';
  const status =
    raw.status === 'active' || raw.status === 'suspended' ? raw.status : 'pending';
  return {
    id: raw.id,
    displayName: raw.displayName.slice(0, 80) || 'Pengguna SMessaging',
    bio: typeof raw.bio === 'string' ? raw.bio.slice(0, 160) : '',
    phoneNumber: typeof raw.phoneNumber === 'string' ? raw.phoneNumber : undefined,
    ...(typeof raw.phoneNormalized === 'string' && raw.phoneNormalized
      ? { phoneNormalized: raw.phoneNormalized }
      : {}),
    email: typeof raw.email === 'string' ? raw.email : undefined,
    ...(typeof raw.photoURL === 'string' && raw.photoURL.trim()
      ? { photoURL: raw.photoURL.trim().slice(0, 65000) }
      : {}),
    ...(typeof raw.countryCode === 'string' && raw.countryCode
      ? { countryCode: raw.countryCode }
      : {}),
    ...(typeof raw.countryName === 'string' && raw.countryName
      ? { countryName: raw.countryName }
      : {}),
    avatarColor: typeof raw.avatarColor === 'string' ? raw.avatarColor : 'bg-[#0A2540] text-white',
    role,
    status,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
  };
}

function sanitizeAttachment(raw: unknown): MessageAttachment | undefined {
  if (!isRecord(raw)) return undefined;
  const kind = raw.kind === 'image' ? 'image' : raw.kind === 'file' ? 'file' : null;
  if (!kind) return undefined;

  const dataUrl = typeof raw.dataUrl === 'string' ? raw.dataUrl : '';
  const downloadUrl =
    typeof raw.downloadUrl === 'string' && raw.downloadUrl.startsWith('https://')
      ? raw.downloadUrl
      : undefined;
  const storagePath =
    typeof raw.storagePath === 'string' && raw.storagePath.length <= 256
      ? raw.storagePath
      : undefined;

  if (kind === 'image') {
    const validImgSource = dataUrl.startsWith('data:image/') || Boolean(downloadUrl);
    if (!validImgSource) return undefined;
  } else {
    const validFileSource =
      dataUrl.startsWith('data:application/') ||
      dataUrl.startsWith('data:text/') ||
      Boolean(downloadUrl) ||
      dataUrl === '';
    if (!validFileSource) return undefined;
  }

  const mimeType =
    typeof raw.mimeType === 'string' && raw.mimeType
      ? raw.mimeType.slice(0, 128)
      : kind === 'image'
        ? 'image/jpeg'
        : 'application/zip';

  return {
    kind,
    dataUrl,
    ...(downloadUrl ? { downloadUrl } : {}),
    ...(storagePath ? { storagePath } : {}),
    mimeType,
    fileName: sanitizeAttachmentFileName(
      typeof raw.fileName === 'string' ? raw.fileName : undefined,
      kind === 'image' ? 'jpg' : 'zip'
    ),
    sizeBytes: typeof raw.sizeBytes === 'number' ? Math.max(0, raw.sizeBytes) : 0,
    width: typeof raw.width === 'number' ? raw.width : undefined,
    height: typeof raw.height === 'number' ? raw.height : undefined,
  };
}

function sanitizeLinkPreview(raw: unknown): MessageLinkPreview | undefined {
  if (!isRecord(raw)) return undefined;
  if (
    typeof raw.url !== 'string' ||
    !isSafeHttpUrl(raw.url) ||
    typeof raw.domain !== 'string' ||
    typeof raw.title !== 'string' ||
    !raw.title.trim()
  ) {
    return undefined;
  }
  const imageUrl =
    typeof raw.imageUrl === 'string' && isSafeHttpUrl(raw.imageUrl)
      ? raw.imageUrl.slice(0, 1024)
      : undefined;
  return {
    url: raw.url.slice(0, 1024),
    domain: raw.domain.slice(0, 255),
    title: raw.title.trim().slice(0, 240),
    description:
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim().slice(0, 400)
        : undefined,
    ...(imageUrl ? { imageUrl } : {}),
    siteName:
      typeof raw.siteName === 'string' && raw.siteName.trim()
        ? raw.siteName.trim().slice(0, 120)
        : undefined,
    status: raw.status === 'ready' || raw.status === 'fallback' ? raw.status : undefined,
  };
}

function sanitizeReactions(raw: unknown): MessageReactions | undefined {
  if (!isRecord(raw)) return undefined;
  const cleaned: MessageReactions = {};
  for (const [emoji, users] of Object.entries(raw)) {
    if (!emoji.trim() || !Array.isArray(users)) continue;
    const validUsers = Array.from(
      new Set(users.filter((u): u is string => typeof u === 'string' && u.trim().length > 0))
    );
    if (validUsers.length > 0) {
      cleaned[emoji] = validUsers;
    }
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

function sanitizeContacts(raw: unknown): Record<string, ContactEntry> {
  if (!isRecord(raw)) return {};
  const cleaned: Record<string, ContactEntry> = {};
  for (const [key, item] of Object.entries(raw)) {
    if (!key.trim() || !isRecord(item)) continue;
    if (typeof item.nickname !== 'string' || !item.nickname.trim()) continue;
    const contactUid =
      typeof item.contactUid === 'string' && item.contactUid.trim()
        ? item.contactUid.trim()
        : key;
    cleaned[key] = {
      contactUid,
      nickname: item.nickname.trim().slice(0, 80),
      originalName:
        typeof item.originalName === 'string' && item.originalName.trim()
          ? item.originalName.trim().slice(0, 80)
          : undefined,
      phoneNumber:
        typeof item.phoneNumber === 'string' && item.phoneNumber.trim()
          ? item.phoneNumber.trim().slice(0, 24)
          : undefined,
      updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : undefined,
    };
  }
  return cleaned;
}

function sanitizeThreads(raw: unknown, fallback: ChatThread[]): ChatThread[] {
  if (!Array.isArray(raw)) return fallback;
  if (raw.length === 0) return [];
  const valid: ChatThread[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    if (typeof item.id !== 'string' || typeof item.title !== 'string') continue;
    valid.push({
      id: item.id,
      type: item.type === 'group' ? 'group' : 'private',
      title: item.title,
      originalTitle:
        typeof item.originalTitle === 'string' ? item.originalTitle : undefined,
      subtitle:
        typeof item.subtitle === 'string'
          ? sanitizeContactSubtitle(item.subtitle)
          : undefined,
      participantCount:
        typeof item.participantCount === 'number' ? item.participantCount : undefined,
      participantIds: Array.isArray(item.participantIds)
        ? item.participantIds.filter((id): id is string => typeof id === 'string')
        : undefined,
      createdBy: typeof item.createdBy === 'string' ? item.createdBy : undefined,
      ownerId: typeof item.ownerId === 'string' ? item.ownerId : undefined,
      peerUserId: typeof item.peerUserId === 'string' ? item.peerUserId : undefined,
      avatarColor:
        typeof item.avatarColor === 'string' ? item.avatarColor : 'bg-slate-700 text-white',
      isOnline: Boolean(item.isOnline),
      isTyping: false,
      lastSeenAt: typeof item.lastSeenAt === 'string' ? item.lastSeenAt : undefined,
      lastSeenLabel:
        typeof item.lastSeenLabel === 'string' ? item.lastSeenLabel : 'Baru saja',
      unreadCount: typeof item.unreadCount === 'number' ? Math.max(0, item.unreadCount) : 0,
      lastMessageAt:
        typeof item.lastMessageAt === 'number' ? item.lastMessageAt : Date.now(),
      members: Array.isArray(item.members)
        ? item.members
            .filter(
              (m): m is Record<string, unknown> =>
                isRecord(m) && typeof m.id === 'string' && typeof m.displayName === 'string'
            )
            .map((m) => ({
              id: m.id as string,
              displayName: m.displayName as string,
              phoneNumber: typeof m.phoneNumber === 'string' ? m.phoneNumber : undefined,
              avatarColor: typeof m.avatarColor === 'string' ? m.avatarColor : undefined,
              isOnline: typeof m.isOnline === 'boolean' ? m.isOnline : undefined,
              lastSeenAt: typeof m.lastSeenAt === 'string' ? m.lastSeenAt : undefined,
              role: typeof m.role === 'string' ? m.role : undefined,
            }))
        : undefined,
      roleTag: typeof item.roleTag === 'string' ? item.roleTag : undefined,
    });
  }
  return valid.length > 0 ? valid : fallback;
}

function sanitizeMessages(
  raw: unknown,
  fallback: ChatMessage[],
  currentUserId?: string
): ChatMessage[] {
  if (!Array.isArray(raw)) return fallback;
  const valid: ChatMessage[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    if (
      typeof item.id !== 'string' ||
      typeof item.threadId !== 'string' ||
      typeof item.senderId !== 'string' ||
      typeof item.text !== 'string'
    ) {
      continue;
    }
    const status =
      item.status === 'queued' ||
      item.status === 'sending' ||
      item.status === 'sent' ||
      item.status === 'delivered' ||
      item.status === 'read'
        ? item.status
        : 'sent';

    // Jika pesan sebelumnya tertahan di 'sending' saat browser ditutup, ubah ke 'queued' agar aman dikirim ulang.
    const normalizedStatus =
      status === 'sending' && currentUserId && item.senderId === currentUserId
        ? 'queued'
        : status;

    valid.push({
      id: item.id,
      clientTempId:
        typeof item.clientTempId === 'string' ? item.clientTempId : item.id,
      threadId: item.threadId,
      senderId: item.senderId,
      senderName:
        typeof item.senderName === 'string' ? item.senderName : 'Pengguna',
      text: item.text,
      timestamp: typeof item.timestamp === 'number' ? item.timestamp : Date.now(),
      status: normalizedStatus,
      replyToId: typeof item.replyToId === 'string' ? item.replyToId : undefined,
      attachment: sanitizeAttachment(item.attachment),
      linkPreview: sanitizeLinkPreview(item.linkPreview),
      reactions: sanitizeReactions(item.reactions),
    });
  }
  return valid;
}

export interface SaveStateResult {
  saved: boolean;
  quotaExceeded: boolean;
}

/**
 * ChatRepository mengelola persistensi state lokal pada kunci smessaging_chat_v1
 * dengan migrasi otomatis dari kunci lama (sk_chat_v3) dan sanitasi aman.
 */
export class ChatRepository {
  loadState(): PersistedMessagingState {
    const seed = createSeedData();
    try {
      let raw = window.localStorage.getItem(STORAGE_KEY);
      let migratedFromKey: string | null = null;

      if (!raw) {
        for (const legacyKey of LEGACY_STORAGE_KEYS) {
          const legacyRaw = window.localStorage.getItem(legacyKey);
          if (legacyRaw) {
            raw = legacyRaw;
            migratedFromKey = legacyKey;
            break;
          }
        }
      }

      if (!raw) {
        return {
          version: STATE_VERSION,
          session: null,
          profile: null,
          threads: seed.threads,
          messages: seed.messages,
          contacts: {},
          activeThreadId: seed.threads[0]?.id ?? null,
          networkState: 'online',
          serverConfig: { ...DEFAULT_SERVER_CONFIG },
          preferences: {
            ...DEFAULT_USER_PREFERENCES,
            language: getStoredUiLanguage(),
          },
        };
      }

      const parsed: unknown = JSON.parse(raw);
      if (!isRecord(parsed)) {
        throw new Error('Struktur JSON tidak valid');
      }

      let session = sanitizeSession(parsed.session);
      let profile = sanitizeProfile(parsed.profile);
      let serverConfig = sanitizeServerConfig(parsed.serverConfig);

      // Saat Firebase aktif, tolak dan bersihkan sesi simulasi lokal / token demo agar tidak pernah menggantikan autentikasi resmi.
      const isLegacyDemoSession =
        session?.mode !== 'firebase' ||
        session?.token === 'sk_autostart_demo_token' ||
        session?.userId === 'usr_demo_sk' ||
        profile?.id === 'usr_demo_sk';

      if (DEFAULT_SERVER_CONFIG.mode === 'firebase' && (session || profile) && isLegacyDemoSession) {
        session = null;
        profile = null;
        serverConfig = { ...DEFAULT_SERVER_CONFIG, mode: 'firebase' };
        const cleanState: PersistedMessagingState = {
          version: STATE_VERSION,
          session: null,
          profile: null,
          threads: [],
          messages: [],
          contacts: {},
          activeThreadId: null,
          networkState: 'online',
          serverConfig,
          preferences: sanitizePreferences(parsed.preferences),
        };
        this.saveStateWithReport(cleanState);
        return cleanState;
      }

      const hasMismatchedUser =
        Boolean(session && profile && session.userId !== profile.id) ||
        (DEFAULT_SERVER_CONFIG.mode === 'firebase' && !session && serverConfig.mode === 'firebase');

      const threads = hasMismatchedUser ? [] : sanitizeThreads(parsed.threads, seed.threads);
      const messages = hasMismatchedUser
        ? []
        : sanitizeMessages(parsed.messages, seed.messages, session?.userId);
      const contacts = hasMismatchedUser ? {} : sanitizeContacts(parsed.contacts);
      const activeThreadId =
        !hasMismatchedUser &&
        typeof parsed.activeThreadId === 'string' &&
        threads.some((t) => t.id === parsed.activeThreadId)
          ? parsed.activeThreadId
          : threads[0]?.id ?? null;

      const hydratedState: PersistedMessagingState = {
        version: STATE_VERSION,
        session,
        profile,
        threads,
        messages,
        contacts,
        activeThreadId,
        networkState: isValidNetworkState(parsed.networkState)
          ? parsed.networkState
          : 'online',
        serverConfig,
        preferences: sanitizePreferences(parsed.preferences),
      };

      if (migratedFromKey) {
        this.saveStateWithReport(hydratedState);
        for (const legacyKey of LEGACY_STORAGE_KEYS) {
          try {
            window.localStorage.removeItem(legacyKey);
          } catch {
            // Abaikan kegagalan hapus kunci lama.
          }
        }
      }

      return hydratedState;
    } catch {
      return {
        version: STATE_VERSION,
        session: null,
        profile: null,
        threads: seed.threads,
        messages: seed.messages,
        contacts: {},
        activeThreadId: seed.threads[0]?.id ?? null,
        networkState: 'online',
        serverConfig: { ...DEFAULT_SERVER_CONFIG },
        preferences: {
          ...DEFAULT_USER_PREFERENCES,
          language: getStoredUiLanguage(),
        },
      };
    }
  }

  saveStateWithReport(state: PersistedMessagingState): SaveStateResult {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (state.preferences?.language) {
        setStoredUiLanguage(state.preferences.language);
      }
      return { saved: true, quotaExceeded: false };
    } catch (err) {
      const isQuota =
        err instanceof DOMException &&
        (err.name === 'QuotaExceededError' ||
          err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
          err.code === 22 ||
          err.code === 1014);
      return { saved: false, quotaExceeded: isQuota };
    }
  }

  saveState(state: PersistedMessagingState): boolean {
    return this.saveStateWithReport(state).saved;
  }

  resetDataPreserveAuth(
    currentSession: AuthSession | null,
    currentProfile: UserProfile | null,
    serverConfig: ServerConfig,
    preferences?: UserAppPreferences
  ): PersistedMessagingState {
    const seed = createSeedData();
    const userId = currentSession?.userId ?? 'self-demo';
    const remappedMessages = seed.messages.map((msg) =>
      msg.senderId === 'self-demo' ? { ...msg, senderId: userId } : msg
    );

    const nextState: PersistedMessagingState = {
      version: STATE_VERSION,
      session: currentSession,
      profile: currentProfile,
      threads: seed.threads,
      messages: remappedMessages,
      contacts: {},
      activeThreadId: seed.threads[0]?.id ?? null,
      networkState: 'online',
      serverConfig,
      preferences: preferences ? { ...preferences } : { ...DEFAULT_USER_PREFERENCES },
    };
    this.saveState(nextState);
    return nextState;
  }

  clearAll(): PersistedMessagingState {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      for (const legacyKey of LEGACY_STORAGE_KEYS) {
        window.localStorage.removeItem(legacyKey);
      }
    } catch {
      // Abaikan kegagalan storage mode privat.
    }
    return this.loadState();
  }
}

export const chatRepository = new ChatRepository();

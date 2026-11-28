import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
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
  handleFirestoreError,
  OperationType,
  requireFirebaseServices,
} from '../lib/firebase';
import type {
  ChatMessage,
  ChatThread,
  MessageAttachment,
  MessageReactions,
  MessageStatus,
  UserProfile,
} from '../types/messaging';
import { formatLastSeenStatus, pickAvatarColor } from '../utils/validation';

export interface FirestoreUserDirectoryEntry {
  uid: string;
  displayName: string;
  email?: string;
  phoneNumber?: string;
  photoURL?: string;
  bio: string;
  avatarColor: string;
  role: 'admin' | 'member';
  status: 'pending' | 'active' | 'suspended';
  isOnline: boolean;
  lastSeenAt?: string;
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
  usersById: Map<string, FirestoreUserDirectoryEntry>
): ChatThread {
  const participantIds = Array.isArray(data.participantIds)
    ? data.participantIds.filter((item): item is string => typeof item === 'string')
    : [currentUid];
  const type = data.type === 'group' ? 'group' : 'private';

  let title = typeof data.title === 'string' ? data.title : 'Obrolan SK';
  let subtitle = typeof data.subtitle === 'string' ? data.subtitle : undefined;
  let avatarColor =
    typeof data.avatarColor === 'string' ? data.avatarColor : pickAvatarColor(id);
  let isOnline = false;
  let lastSeenAt: string | undefined;
  let lastSeenLabel =
    type === 'group' ? `${participantIds.length} anggota` : 'Offline';

  if (type === 'private') {
    const peerId = participantIds.find((uid) => uid !== currentUid) ?? currentUid;
    const peer = usersById.get(peerId);
    if (peer) {
      title = peer.displayName;
      subtitle = peer.bio || subtitle;
      avatarColor = peer.avatarColor || avatarColor;
      isOnline = peer.isOnline;
      lastSeenAt = peer.lastSeenAt;
      lastSeenLabel = formatLastSeenStatus(peer.isOnline, peer.lastSeenAt, 'Offline');
    } else if (peerId === currentUid) {
      isOnline = true;
      lastSeenLabel = 'Catatan Pribadi · Online';
    }
  } else {
    const onlineMembers = participantIds.filter((uid) => usersById.get(uid)?.isOnline).length;
    lastSeenLabel =
      onlineMembers > 0
        ? `${participantIds.length} anggota · ${onlineMembers} online`
        : `${participantIds.length} anggota`;
  }

  return {
    id,
    type,
    title,
    subtitle,
    participantCount: participantIds.length,
    participantIds,
    avatarColor,
    isOnline,
    isTyping: false,
    lastSeenAt,
    lastSeenLabel,
    unreadCount: 0,
    lastMessageAt: toMillis(data.lastMessageAt ?? data.updatedAt ?? data.createdAt),
    members: participantIds.map((uid) => {
      const u = usersById.get(uid);
      return {
        id: uid,
        displayName: u?.displayName ?? (uid === currentUid ? 'Anda' : 'Pengguna SK'),
        avatarColor: u?.avatarColor,
        isOnline: u?.isOnline,
        lastSeenAt: u?.lastSeenAt,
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
  const attachment: MessageAttachment | undefined =
    rawAtt &&
    typeof rawAtt === 'object' &&
    rawAtt.kind === 'image' &&
    typeof rawAtt.dataUrl === 'string'
      ? {
          kind: 'image',
          dataUrl: rawAtt.dataUrl,
          mimeType: typeof rawAtt.mimeType === 'string' ? rawAtt.mimeType : 'image/jpeg',
          fileName: typeof rawAtt.fileName === 'string' ? rawAtt.fileName : 'lampiran.jpg',
          sizeBytes: typeof rawAtt.sizeBytes === 'number' ? rawAtt.sizeBytes : 0,
          width: typeof rawAtt.width === 'number' ? rawAtt.width : undefined,
          height: typeof rawAtt.height === 'number' ? rawAtt.height : undefined,
        }
      : undefined;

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

  return {
    id,
    clientTempId:
      typeof data.clientTempId === 'string' && data.clientTempId ? data.clientTempId : id,
    threadId: chatId,
    senderId: typeof data.senderId === 'string' ? data.senderId : 'unknown',
    senderName: typeof data.senderName === 'string' ? data.senderName : 'Pengguna SK',
    text: typeof data.text === 'string' ? data.text : '',
    timestamp: toMillis(data.createdAt),
    status,
    replyToId: typeof data.replyToId === 'string' && data.replyToId ? data.replyToId : undefined,
    attachment,
    reactions,
  };
}

export function subscribeDirectoryUsers(
  onUsers: (users: FirestoreUserDirectoryEntry[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const { db } = requireFirebaseServices();
  const path = 'users';
  const q = query(collection(db, path), where('status', '==', 'active'));

  return onSnapshot(
    q,
    (snapshot) => {
      const users: FirestoreUserDirectoryEntry[] = snapshot.docs
        .map((docSnap) => {
          const d = docSnap.data();
          const role = d.role === 'admin' ? 'admin' : 'member';
          const status =
            d.status === 'active' || d.status === 'suspended' ? d.status : 'pending';
          return {
            uid: docSnap.id,
            displayName: typeof d.displayName === 'string' ? d.displayName : 'Pengguna SK',
            email: typeof d.email === 'string' && d.email ? d.email : undefined,
            phoneNumber:
              typeof d.phoneNumber === 'string' && d.phoneNumber ? d.phoneNumber : undefined,
            photoURL: typeof d.photoURL === 'string' && d.photoURL ? d.photoURL : undefined,
            bio: typeof d.bio === 'string' ? d.bio : '',
            avatarColor:
              typeof d.avatarColor === 'string' && d.avatarColor
                ? d.avatarColor
                : pickAvatarColor(docSnap.id),
            role,
            status,
            isOnline: Boolean(d.online ?? d.isOnline),
            lastSeenAt: toIsoString(d.lastSeen ?? d.lastSeenAt),
          } satisfies FirestoreUserDirectoryEntry;
        })
        .filter((u) => u.status === 'active')
        .sort((a, b) => a.displayName.localeCompare(b.displayName, 'id-ID'));
      onUsers(users);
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
    orderBy('lastMessageAt', 'desc')
  );

  const attachFallback = () => {
    if (unmounted) return;
    const fallbackQuery = query(
      collection(db, path),
      where('participantIds', 'array-contains', currentUid)
    );
    activeUnsub = onSnapshot(
      fallbackQuery,
      (snapshot) => {
        const usersById = getUsersMap();
        const threads = snapshot.docs
          .map((docSnap) => mapChatDoc(docSnap.id, docSnap.data(), currentUid, usersById))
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
      const threads = snapshot.docs.map((docSnap) =>
        mapChatDoc(docSnap.id, docSnap.data(), currentUid, usersById)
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
  const q = query(collection(db, 'chats', chatId, 'messages'), orderBy('createdAt', 'asc'));

  return onSnapshot(
    q,
    (snapshot) => {
      const messages = snapshot.docs.map((docSnap) =>
        mapMessageDoc(docSnap.id, chatId, docSnap.data())
      );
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

export function subscribeThreadTyping(
  chatId: string,
  currentUid: string,
  onTypingChange: (isTyping: boolean, typingUserName?: string) => void
): Unsubscribe {
  const { db } = requireFirebaseServices();
  const path = `chats/${chatId}/typing`;
  return onSnapshot(
    collection(db, 'chats', chatId, 'typing'),
    (snapshot) => {
      const now = Date.now();
      const activeTypers = snapshot.docs
        .map((d) => d.data())
        .filter((d) => {
          if (d.uid === currentUid || !d.isTyping) return false;
          const updatedMs = toMillis(d.updatedAt);
          return now - updatedMs < 15_000;
        });

      if (activeTypers.length > 0) {
        const first = activeTypers[0];
        onTypingChange(
          true,
          typeof first.displayName === 'string' ? first.displayName : undefined
        );
      } else {
        onTypingChange(false);
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Jangan crash UI untuk listener typing opsional.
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

  const payload: Record<string, unknown> = {
    clientTempId: message.clientTempId,
    chatId,
    senderId: message.senderId,
    senderName: message.senderName.slice(0, 80) || 'Pengguna SK',
    participantIds: participantIds.slice(0, 50),
    text: message.text.slice(0, 4000),
    status: 'sent',
    createdAt: serverTimestamp(),
  };

  if (message.replyToId) {
    payload.replyToId = message.replyToId;
  }
  if (message.attachment) {
    payload.attachment = {
      kind: message.attachment.kind,
      dataUrl: message.attachment.dataUrl,
      mimeType: message.attachment.mimeType,
      fileName: message.attachment.fileName.slice(0, 120),
      sizeBytes: message.attachment.sizeBytes,
      ...(typeof message.attachment.width === 'number'
        ? { width: message.attachment.width }
        : {}),
      ...(typeof message.attachment.height === 'number'
        ? { height: message.attachment.height }
        : {}),
    };
  }

  try {
    const docRef = await addDoc(collection(db, 'chats', chatId, 'messages'), payload);
    const preview = message.attachment
      ? message.text.trim()
        ? `Foto · ${message.text.trim()}`
        : 'Foto'
      : message.text.trim() || 'Pesan';

    await updateDoc(doc(db, 'chats', chatId), {
      lastMessageText: preview.slice(0, 300),
      lastMessageSenderId: message.senderId,
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, messagesPath);
  }
}

export async function setFirestoreTypingStatus(
  chatId: string,
  uid: string,
  displayName: string,
  isTyping: boolean
): Promise<void> {
  const { db } = requireFirebaseServices();
  const typingRef = doc(db, 'chats', chatId, 'typing', uid);
  const path = `chats/${chatId}/typing/${uid}`;

  try {
    if (!isTyping) {
      await deleteDoc(typingRef);
      return;
    }
    await setDoc(typingRef, {
      uid,
      displayName: displayName.slice(0, 80) || 'Pengguna SK',
      isTyping: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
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
      where('participantIds', 'array-contains', currentProfile.id)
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
      subtitle: peerUser.bio.slice(0, 160),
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
      subtitle: 'Grup SK · Cloud Firestore',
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
  const { db } = requireFirebaseServices();
  const chatsPath = 'chats';
  try {
    const q = query(
      collection(db, chatsPath),
      where('participantIds', 'array-contains', currentProfile.id)
    );
    const snap = await getDocs(q);
    if (!snap.empty) return;

    const created = await addDoc(collection(db, chatsPath), {
      type: 'group',
      title: 'Ruang Kerja SK',
      subtitle: 'PT Media Samudera Kepri · Cloud Firestore Real-Time',
      avatarColor: 'bg-[#0B4F8A] text-white',
      participantIds: [currentProfile.id],
      createdBy: currentProfile.id,
      lastMessageText: 'Selamat datang di SK Messaging berbasis Cloud Firestore!',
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
      text: 'Selamat datang di SK Messaging! Ruang ini terhubung langsung ke Cloud Firestore real-time.',
      status: 'sent',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, chatsPath);
  }
}

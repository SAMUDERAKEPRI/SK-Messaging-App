import type { UiLanguage } from '../i18n/translations';
import type {
  ChatMessage,
  ChatThread,
  ContactEntry,
  MessageReactions,
  MessageStatus,
  ThreadFilter,
  UserAccountStatus,
  UserRole,
} from '../types/messaging';
import { extractStatusReplyBodyText } from './statusReplyUtils';

const STATUS_RANK: Record<MessageStatus, number> = {
  queued: 0,
  sending: 1,
  sent: 2,
  delivered: 3,
  read: 4,
};

/**
 * Mengurutkan thread berdasarkan aktivitas pesan terakhir (terbaru di atas).
 */
export function sortThreadsByActivity(threads: ChatThread[]): ChatThread[] {
  return [...threads].sort((a, b) => b.lastMessageAt - a.lastMessageAt);
}

/**
 * Mengambil pesan terakhir dari sebuah thread secara deterministik.
 */
export function getLastMessageForThread(
  messages: ChatMessage[],
  threadId: string
): ChatMessage | undefined {
  let latest: ChatMessage | undefined;
  for (const msg of messages) {
    if (msg.threadId !== threadId) continue;
    if (!latest || msg.timestamp >= latest.timestamp) {
      latest = msg;
    }
  }
  return latest;
}

/**
 * Menyusun ringkasan teks pratinjau pesan terakhir untuk daftar obrolan,
 * termasuk pesan lampiran gambar tanpa keterangan teks.
 */
export function getMessagePreviewSummary(
  message: ChatMessage,
  currentUserId: string,
  lang: UiLanguage = 'id'
): string {
  const isEn = lang === 'en';
  const prefix = message.senderId === currentUserId ? (isEn ? 'You: ' : 'Anda: ') : '';
  const cleanedText = extractStatusReplyBodyText(message.text);
  const trimmedText = cleanedText.trim();
  if (message.attachment?.kind === 'image') {
    const photoWord = isEn ? 'Photo' : 'Foto';
    return trimmedText ? `${prefix}${photoWord} · ${trimmedText}` : `${prefix}${photoWord}`;
  }
  if (message.attachment?.kind === 'file') {
    const fileWord = isEn ? 'File' : 'Berkas';
    const fileLabel = message.attachment.fileName || fileWord;
    return trimmedText
      ? `${prefix}${fileWord} (${fileLabel}) · ${trimmedText}`
      : `${prefix}${fileWord} · ${fileLabel}`;
  }
  if (message.statusReply || cleanedText !== message.text.trim()) {
    return trimmedText ? `${prefix}Status · ${trimmedText}` : `${prefix}Status`;
  }
  if (message.e2eeDecryptionFailed && !trimmedText) {
    return `${prefix}${isEn ? 'Encrypted message' : 'Pesan terenkripsi'}`;
  }
  return `${prefix}${trimmedText || (isEn ? 'Message' : 'Pesan')}`;
}

/**
 * Menyaring thread berdasarkan kata kunci pencarian (nama thread, nama file lampiran, atau isi pesan)
 * dan tab filter ('all' | 'unread' | 'group').
 */
export function filterAndSortThreads(
  threads: ChatThread[],
  messages: ChatMessage[],
  query: string,
  filter: ThreadFilter
): ChatThread[] {
  const normalizedQuery = query.trim().toLowerCase();

  const filtered = threads.filter((thread) => {
    if (filter === 'unread' && thread.unreadCount <= 0) {
      return false;
    }
    if (filter === 'group' && thread.type !== 'group') {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    if (thread.title.toLowerCase().includes(normalizedQuery)) {
      return true;
    }
    if (thread.subtitle && thread.subtitle.toLowerCase().includes(normalizedQuery)) {
      return true;
    }
    return messages.some(
      (msg) =>
        msg.threadId === thread.id &&
        (msg.text.toLowerCase().includes(normalizedQuery) ||
          (msg.attachment?.fileName.toLowerCase().includes(normalizedQuery) ?? false))
    );
  });

  return sortThreadsByActivity(filtered);
}

/**
 * Mengambil seluruh pesan milik sebuah thread secara urut kronologis.
 */
export function getMessagesForThread(
  messages: ChatMessage[],
  threadId: string
): ChatMessage[] {
  return messages
    .filter((msg) => msg.threadId === threadId)
    .sort((a, b) => a.timestamp - b.timestamp);
}

/**
 * Menghitung total pesan belum dibaca di seluruh thread.
 */
export function countTotalUnread(threads: ChatThread[]): number {
  return threads.reduce((acc, thread) => acc + Math.max(0, thread.unreadCount), 0);
}

/**
 * Menghitung jumlah thread bertipe grup.
 */
export function countGroupThreads(threads: ChatThread[]): number {
  return threads.filter((thread) => thread.type === 'group').length;
}

/**
 * Memastikan status pesan hanya bergerak maju (monotonik) sehingga mencegah
 * race condition saat event out-of-order tiba dari transport/WebSocket.
 */
export function canAdvanceMessageStatus(
  current: MessageStatus,
  next: MessageStatus
): boolean {
  return STATUS_RANK[next] > STATUS_RANK[current];
}

/**
 * Menggabungkan atau memperbarui pesan dengan deduplikasi berdasarkan
 * `id` atau `clientTempId` agar pengiriman ulang dari outbox tidak menduplikasi bubble.
 */
export function upsertMessageSafely(
  messages: ChatMessage[],
  incoming: ChatMessage
): ChatMessage[] {
  const existingIndex = messages.findIndex(
    (m) =>
      m.id === incoming.id ||
      (incoming.clientTempId && m.clientTempId === incoming.clientTempId)
  );

  if (existingIndex === -1) {
    return [...messages, incoming];
  }

  const existing = messages[existingIndex];
  const resolvedStatus = canAdvanceMessageStatus(existing.status, incoming.status)
    ? incoming.status
    : existing.status;

  const updated = [...messages];
  const isNowDeliveredOrSent =
    resolvedStatus === 'sent' || resolvedStatus === 'delivered' || resolvedStatus === 'read';
  updated[existingIndex] = {
    ...existing,
    ...incoming,
    reactions: incoming.reactions ?? existing.reactions,
    attachment: incoming.attachment ?? existing.attachment,
    linkPreview: incoming.linkPreview ?? existing.linkPreview,
    uploadProgress: isNowDeliveredOrSent ? undefined : incoming.uploadProgress ?? existing.uploadProgress,
    uploadError: isNowDeliveredOrSent ? undefined : incoming.uploadError ?? existing.uploadError,
    status: resolvedStatus,
  };
  return updated;
}

/**
 * Toggle reaksi emoji cepat pada suatu pesan secara deterministik.
 */
export function toggleMessageReaction(
  messages: ChatMessage[],
  messageId: string,
  emoji: string,
  userId: string
): ChatMessage[] {
  const cleanEmoji = emoji.trim();
  if (!cleanEmoji || !userId) return messages;

  let changed = false;
  const next = messages.map((msg) => {
    if (msg.id !== messageId && msg.clientTempId !== messageId) {
      return msg;
    }
    changed = true;
    const prevReactions: MessageReactions = msg.reactions ? { ...msg.reactions } : {};
    const currentUsers = Array.isArray(prevReactions[cleanEmoji])
      ? prevReactions[cleanEmoji]
      : [];

    if (currentUsers.includes(userId)) {
      const remaining = currentUsers.filter((id) => id !== userId);
      if (remaining.length === 0) {
        delete prevReactions[cleanEmoji];
      } else {
        prevReactions[cleanEmoji] = remaining;
      }
    } else {
      prevReactions[cleanEmoji] = [...currentUsers, userId];
    }

    const hasKeys = Object.keys(prevReactions).length > 0;
    return {
      ...msg,
      reactions: hasKeys ? prevReactions : undefined,
    };
  });

  return changed ? next : messages;
}

/**
 * Menghapus pesan dari riwayat lokal thread secara aman.
 */
export function deleteMessageSafely(
  messages: ChatMessage[],
  messageId: string
): ChatMessage[] {
  return messages.filter(
    (msg) => msg.id !== messageId && msg.clientTempId !== messageId
  );
}

/**
 * Mengambil pesan yang sedang antre (outbox) milik pengguna sendiri untuk dikirim ulang.
 */
export function getQueuedOutboxMessages(
  messages: ChatMessage[],
  currentUserId: string
): ChatMessage[] {
  return messages
    .filter((msg) => msg.senderId === currentUserId && msg.status === 'queued')
    .sort((a, b) => a.timestamp - b.timestamp);
}

/**
 * Menerapkan nama panggilan kontak pribadi ke daftar obrolan privat tanpa mengubah nama profil asli lawan bicara.
 */
export function applyContactNicknamesToThreads(
  threads: ChatThread[],
  contacts: Record<string, ContactEntry>
): ChatThread[] {
  return threads.map((thread) => {
    if (thread.type !== 'private') return thread;
    const contactKey = thread.peerUserId ?? thread.id;
    const override = contacts[contactKey];
    const baseTitle = thread.originalTitle ?? thread.title;
    if (override?.nickname) {
      return {
        ...thread,
        originalTitle: baseTitle,
        title: override.nickname,
      };
    }
    if (thread.originalTitle && thread.title !== thread.originalTitle) {
      return {
        ...thread,
        title: thread.originalTitle,
      };
    }
    return thread;
  });
}

/**
 * Memperbarui judul obrolan grup secara aman pada daftar thread.
 */
export function renameGroupThreadSafely(
  threads: ChatThread[],
  threadId: string,
  nextTitle: string
): ChatThread[] {
  const cleaned = nextTitle.trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!cleaned) return threads;
  return threads.map((thread) =>
    thread.id === threadId && thread.type === 'group'
      ? { ...thread, title: cleaned }
      : thread
  );
}

/**
 * Menghapus thread (kontak langsung atau grup) beserta seluruh pesan terkaitnya secara aman.
 */
export function removeThreadAndMessagesSafely(
  threads: ChatThread[],
  messages: ChatMessage[],
  activeThreadId: string | null,
  threadId: string
): {
  threads: ChatThread[];
  messages: ChatMessage[];
  activeThreadId: string | null;
} {
  const nextThreads = threads.filter((thread) => thread.id !== threadId);
  const nextMessages = messages.filter((msg) => msg.threadId !== threadId);
  const nextActiveThreadId =
    activeThreadId === threadId ? nextThreads[0]?.id ?? null : activeThreadId;
  return {
    threads: nextThreads,
    messages: nextMessages,
    activeThreadId: nextActiveThreadId,
  };
}

/**
 * Memastikan hanya pengguna berstatus active yang merupakan pembuat grup (createdBy/ownerId)
 * atau admin yang berhak menghapus grup. Dokumen grup lama tanpa createdBy/ownerId tidak
 * memberikan izin hapus kepada non-admin.
 */
export function canDeleteGroupThread(
  thread: Pick<ChatThread, 'type' | 'createdBy' | 'ownerId'> | null | undefined,
  currentUser:
    | { uid: string; role?: UserRole; status?: UserAccountStatus }
    | null
    | undefined
): boolean {
  if (!thread || thread.type !== 'group') return false;
  if (!currentUser?.uid || currentUser.status !== 'active') return false;
  if (currentUser.role === 'admin') return true;

  const creatorUid = thread.createdBy?.trim() || thread.ownerId?.trim();
  return Boolean(creatorUid && creatorUid === currentUser.uid);
}

/**
 * Mengenali pesan sistem (pembuatan grup / pesan selamat datang) agar dirender
 * sebagai badge tengah ringkas tanpa tombol reaksi atau gelembung pengirim.
 */
export function isSystemChatMessage(
  message: Pick<
    ChatMessage,
    'clientTempId' | 'text' | 'isSystem' | 'attachment' | 'statusReply'
  > & { id?: string }
): boolean {
  if (message.isSystem) return true;
  const docId = message.id || '';
  const tempId = message.clientTempId || '';
  if (
    docId.startsWith('grp_init_') ||
    docId.startsWith('welcome_') ||
    tempId.startsWith('grp_init_') ||
    tempId.startsWith('welcome_')
  ) {
    return true;
  }
  if (!message.attachment && !message.statusReply) {
    const trimmed = message.text.trim();
    if (/^Grup\s+".+"\s+dibuat\s+dengan\s+\d+\s+anggota\.?$/i.test(trimmed)) {
      return true;
    }
    if (/^Group\s+".+"\s+created\s+with\s+\d+\s+members?\.?$/i.test(trimmed)) {
      return true;
    }
  }
  return false;
}

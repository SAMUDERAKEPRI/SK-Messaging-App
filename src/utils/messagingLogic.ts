import type {
  ChatMessage,
  ChatThread,
  MessageReactions,
  MessageStatus,
  ThreadFilter,
} from '../types/messaging';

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
  currentUserId: string
): string {
  const prefix = message.senderId === currentUserId ? 'Anda: ' : '';
  const trimmedText = message.text.trim();
  if (message.attachment?.kind === 'image') {
    return trimmedText ? `${prefix}Foto · ${trimmedText}` : `${prefix}Foto`;
  }
  return `${prefix}${trimmedText || 'Pesan'}`;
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
  updated[existingIndex] = {
    ...existing,
    ...incoming,
    reactions: incoming.reactions ?? existing.reactions,
    attachment: incoming.attachment ?? existing.attachment,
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

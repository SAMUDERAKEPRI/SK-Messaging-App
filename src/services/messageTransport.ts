import type { Unsubscribe } from 'firebase/firestore';
import { auth } from '../lib/firebase';
import type {
  AuthSession,
  ChatMessage,
  ChatThread,
  ContactEntry,
  MessageReactions,
  MessageStatus,
  NetworkState,
  ServerConfig,
  UserProfile,
} from '../types/messaging';
import { formatLastSeenStatus } from '../utils/validation';
import {
  deleteFirestoreMessage,
  ensureStarterFirestoreThread,
  fetchUserE2eePublicKey,
  markFirestoreMessagesRead,
  sendFirestoreMessage,
  subscribeDirectoryUsers,
  subscribeThreadMessages,
  subscribeUserContacts,
  subscribeUserThreads,
  updateFirestoreMessageReactions,
  type FirestoreUserDirectoryEntry,
} from './firestoreChatService';
import {
  decryptMessageListForDisplay,
  encryptPrivateTextMessage,
  isValidE2eePublicKey,
  rememberOptimisticPlaintext,
} from './e2eeService';
import {
  setRealtimeTypingStatus,
  subscribeRealtimeThreadTyping,
} from './realtimeTypingService';

/**
 * Kontrak event yang diterima UI dari lapisan transport (Cloud Firestore maupun Simulasi Lokal).
 */
export interface TransportCallbacks {
  onMessageStatusChange: (
    clientTempId: string,
    status: MessageStatus,
    serverId?: string
  ) => void;
  onIncomingMessage: (message: ChatMessage) => void;
  onThreadTypingChange: (
    threadId: string,
    isTyping: boolean,
    typingUserName?: string
  ) => void;
  onThreadPresenceChange: (
    threadId: string,
    isOnline: boolean,
    lastSeenLabel: string,
    lastSeenAt?: string
  ) => void;
  onNetworkStateChange?: (state: NetworkState, notice?: string) => void;
  onThreadsSynced?: (threads: ChatThread[]) => void;
  onThreadMessagesSynced?: (threadId: string, messages: ChatMessage[]) => void;
  onDirectoryUsersSynced?: (users: FirestoreUserDirectoryEntry[]) => void;
  onContactsSynced?: (contacts: Record<string, ContactEntry>) => void;
  onMessageError?: (clientTempId: string, errorMessage: string) => void;
}

export interface MessageTransport {
  connect(session: AuthSession, config: ServerConfig, profile?: UserProfile | null): void;
  disconnect(): void;
  setNetworkState(state: NetworkState): void;
  setActiveThread?(threadId: string | null): void;
  sendMessage(message: ChatMessage, thread?: ChatThread): void;
  sendTyping?(threadId: string, isTyping: boolean): void;
  markThreadRead?(threadId: string, messageIds: string[]): void;
  toggleReaction?(
    threadId: string,
    messageId: string,
    nextReactions: MessageReactions | undefined
  ): void;
  deleteMessage?(threadId: string, messageId: string): void;
}

const CONTEXTUAL_REPLIES: Record<string, string[]> = {
  nadia: [
    'Siap, terima kasih kabarnya! Saya teruskan catatan ini ke papan sprint.',
    'Oke, listener Firestore sudah sinkron dengan status pesan terbaca.',
    'Noted, tampilannya sudah rapi di layar ponsel maupun desktop.',
  ],
  raka: [
    'Sudah masuk di koleksi Cloud Firestore. Saat koneksi kembali online, antrean lokal otomatis terkirim.',
    'Mantap, deduplikasi pakai clientTempId mencegah pesan ganda saat reconnect.',
    'Sip, firestore.rules sudah memvalidasi uid pengirim dan batas panjang pesan.',
  ],
  'grup-produk': [
    'Dimas Wijaya: Setuju, barusan saya uji reply quote dan lampiran gambar lewat Firestore.',
    'Nadia Kusuma: Terima kasih tim! Mari kita pastikan pesan offline langsung terkirim saat koneksi pulih.',
    'Raka Pratama: Firebase Auth & Hosting sudah siap dideploy dengan npm run build.',
  ],
  'grup-lapangan': [
    'Agus Mahendra: Laporan terbaru dari Batam dan Bintan baru saja disinkronkan.',
    'Putu Sari: Siap, tim lapangan sudah menerima pembaruan jadwal liputan hari ini.',
  ],
  siti: [
    'Baik, saya catat di laporan operasional harian. Terima kasih!',
    'Siap, jika ada pengguna yang butuh bantuan login Google atau email akan kami bantu arahkan.',
  ],
};

/**
 * LocalSimulatedTransport
 *
 * Mode pratinjau lokal di peramban saat kredensial VITE_FIREBASE_* belum diisi.
 */
export class LocalSimulatedTransport implements MessageTransport {
  private callbacks: TransportCallbacks;
  private networkState: NetworkState = 'online';
  private timers = new Set<number>();
  private replyCounter = 0;

  constructor(callbacks: TransportCallbacks) {
    this.callbacks = callbacks;
  }

  connect(_session: AuthSession, _config: ServerConfig): void {
    this.schedule(() => {
      if (this.networkState !== 'online') return;
      const nowIso = new Date().toISOString();
      this.callbacks.onThreadPresenceChange('thread-raka', true, 'Online', nowIso);
    }, 3500);
  }

  disconnect(): void {
    this.clearAllTimers();
  }

  setNetworkState(state: NetworkState): void {
    this.networkState = state;
  }

  sendMessage(message: ChatMessage, thread?: ChatThread): void {
    if (this.networkState !== 'online') {
      this.callbacks.onMessageStatusChange(message.clientTempId, 'queued');
      return;
    }

    this.callbacks.onMessageStatusChange(message.clientTempId, 'sending');

    this.schedule(() => {
      if (this.networkState !== 'online') {
        this.callbacks.onMessageStatusChange(message.clientTempId, 'queued');
        return;
      }
      const serverId = `srv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      this.callbacks.onMessageStatusChange(message.clientTempId, 'sent', serverId);

      this.schedule(() => {
        this.callbacks.onMessageStatusChange(message.clientTempId, 'delivered', serverId);
      }, 420);

      this.schedule(() => {
        this.callbacks.onMessageStatusChange(message.clientTempId, 'read', serverId);
        if (thread) {
          this.triggerSimulatedReply(message, thread);
        }
      }, 950);
    }, 320);
  }

  private triggerSimulatedReply(originalMessage: ChatMessage, thread: ChatThread): void {
    if (this.networkState !== 'online') return;

    const nowIso = new Date().toISOString();
    if (thread.type === 'private') {
      this.callbacks.onThreadPresenceChange(thread.id, true, 'Online', nowIso);
    }

    const pool = CONTEXTUAL_REPLIES[thread.roleTag ?? ''] ?? [
      'Pesan sudah saya terima dengan baik. Terima kasih atas konfirmasinya!',
    ];
    const rawText =
      originalMessage.attachment && !originalMessage.text.trim()
        ? originalMessage.attachment.kind === 'file'
          ? 'Berkas lampiran sudah kami terima dengan baik. Terima kasih!'
          : 'Foto lampiran sudah kami terima dengan jelas. Terima kasih!'
        : pool[this.replyCounter % pool.length];
    this.replyCounter += 1;

    let senderName = thread.title;
    let text = rawText;

    if (thread.type === 'group') {
      if (rawText.includes(': ')) {
        const splitIdx = rawText.indexOf(': ');
        senderName = rawText.slice(0, splitIdx);
        text = rawText.slice(splitIdx + 2);
      } else if (thread.members && thread.members.length > 0) {
        const peerMembers = thread.members.filter((m) => m.role !== 'owner');
        const chosen = peerMembers[this.replyCounter % Math.max(1, peerMembers.length)];
        if (chosen) {
          senderName = chosen.displayName;
        }
      }
    }

    this.callbacks.onThreadTypingChange(
      thread.id,
      true,
      thread.type === 'group' ? senderName : undefined
    );

    this.schedule(() => {
      this.callbacks.onThreadTypingChange(thread.id, false);
      if (this.networkState !== 'online') return;

      const incoming: ChatMessage = {
        id: `inc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        clientTempId: `inc_tmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        threadId: thread.id,
        senderId: `contact_${thread.id}`,
        senderName,
        text,
        timestamp: Date.now(),
        status: 'delivered',
        replyToId:
          originalMessage.text.length > 0 && this.replyCounter % 2 === 1
            ? originalMessage.id
            : undefined,
      };

      this.callbacks.onIncomingMessage(incoming);

      if (thread.type === 'private' && thread.roleTag === 'siti') {
        this.schedule(() => {
          if (this.networkState !== 'online') return;
          const offlineIso = new Date().toISOString();
          this.callbacks.onThreadPresenceChange(
            thread.id,
            false,
            formatLastSeenStatus(false, offlineIso),
            offlineIso
          );
        }, 4000);
      }
    }, 1150);
  }

  private schedule(fn: () => void, delayMs: number): void {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, delayMs);
    this.timers.add(id);
  }

  private clearAllTimers(): void {
    for (const id of this.timers) {
      window.clearTimeout(id);
    }
    this.timers.clear();
  }
}

/**
 * FirestoreTransport
 *
 * Transport real-time produksi berbasis Cloud Firestore:
 * - Berlangganan daftar pengguna `/users` (status online & kontak).
 * - Berlangganan percakapan `/chats` dengan `onSnapshot` + `orderBy('lastMessageAt', 'desc')`.
 * - Berlangganan pesan aktif `/chats/{chatId}/messages` dengan `onSnapshot` + `orderBy('createdAt', 'asc')`.
 * - Mengirim pesan instan via `addDoc` + `serverTimestamp()` serta mempertahankan outbox offline.
 */
export class FirestoreTransport implements MessageTransport {
  private callbacks: TransportCallbacks;
  private session: AuthSession | null = null;
  private profile: UserProfile | null = null;
  private networkState: NetworkState = 'online';
  private activeThreadId: string | null = null;

  private usersById = new Map<string, FirestoreUserDirectoryEntry>();
  private contactsById = new Map<string, ContactEntry>();
  private latestThreads: ChatThread[] = [];
  private hasSyncedThreads = false;
  private pendingActiveThreadId: string | null = null;

  private unsubUsers: Unsubscribe | null = null;
  private unsubContacts: Unsubscribe | null = null;
  private unsubThreads: Unsubscribe | null = null;
  private unsubMessages: Unsubscribe | null = null;
  private unsubTyping: (() => void) | null = null;
  private activeTypingThreadId: string | null = null;
  private messagesSyncSeq = 0;
  private retryTimerId: number | null = null;
  private retryCount = 0;
  private lastConfig: ServerConfig | null = null;

  constructor(callbacks: TransportCallbacks) {
    this.callbacks = callbacks;
  }

  private scheduleReconnect(errMessage: string): void {
    this.callbacks.onNetworkStateChange?.('reconnecting', errMessage);
    if (this.retryTimerId !== null || !this.session || !this.profile || this.retryCount >= 4) {
      return;
    }
    const targetSession = this.session;
    const targetConfig = this.lastConfig;
    const targetProfile = this.profile;
    this.retryCount += 1;
    const delayMs = Math.min(6000, 1800 * this.retryCount);
    this.retryTimerId = window.setTimeout(() => {
      this.retryTimerId = null;
      if (!auth?.currentUser || auth.currentUser.uid !== targetSession.userId) {
        return;
      }
      void auth.currentUser
        .getIdToken(true)
        .catch(() => {})
        .finally(() => {
          if (this.session?.userId === targetSession.userId && targetConfig) {
            this.connect(targetSession, targetConfig, targetProfile, true);
          }
        });
    }, delayMs);
  }

  connect(
    session: AuthSession,
    config: ServerConfig,
    profile?: UserProfile | null,
    preserveRetryCount = false
  ): void {
    this.disconnect();
    if (!auth?.currentUser || auth.currentUser.uid !== session.userId) {
      return;
    }
    if (!profile || profile.status !== 'active') {
      return;
    }

    if (!preserveRetryCount) {
      this.retryCount = 0;
    }
    this.session = session;
    this.lastConfig = config;
    this.profile = profile;
    this.hasSyncedThreads = false;

    void ensureStarterFirestoreThread(profile).catch(() => {
      // Ditangani oleh error callback listener jika aturan menolak.
    });

    this.unsubUsers = subscribeDirectoryUsers(
      (users) => {
        this.usersById.clear();
        for (const u of users) {
          this.usersById.set(u.uid, u);
        }
        this.callbacks.onDirectoryUsersSynced?.(users);
        this.refreshThreadsFromDirectoryAndContacts();
      },
      (err) => {
        this.scheduleReconnect(err.message);
      }
    );

    this.unsubContacts = subscribeUserContacts(
      session.userId,
      (contacts) => {
        this.contactsById.clear();
        const record: Record<string, ContactEntry> = {};
        for (const c of contacts) {
          this.contactsById.set(c.contactUid, c);
          record[c.contactUid] = c;
        }
        this.callbacks.onContactsSynced?.(record);
        this.refreshThreadsFromDirectoryAndContacts();
      },
      (err) => {
        this.scheduleReconnect(err.message);
      }
    );

    this.unsubThreads = subscribeUserThreads(
      session.userId,
      () => this.usersById,
      () => this.contactsById,
      (threads) => {
        this.retryCount = 0;
        this.hasSyncedThreads = true;
        this.latestThreads = threads;
        this.callbacks.onThreadsSynced?.(threads);
        this.callbacks.onNetworkStateChange?.('online');

        const targetId =
          this.pendingActiveThreadId &&
          threads.some((t) => t.id === this.pendingActiveThreadId)
            ? this.pendingActiveThreadId
            : null;
        this.attachActiveThreadListeners(targetId);
      },
      (err) => {
        this.scheduleReconnect(err.message);
      }
    );
  }

  disconnect(): void {
    if (this.retryTimerId !== null) {
      window.clearTimeout(this.retryTimerId);
      this.retryTimerId = null;
    }
    if (this.activeTypingThreadId && this.session) {
      const prevThreadId = this.activeTypingThreadId;
      const uid = this.session.userId;
      const displayName = this.profile?.displayName || 'Pengguna SMessaging';
      this.activeTypingThreadId = null;
      void setRealtimeTypingStatus(prevThreadId, uid, displayName, false).catch(() => {});
    }
    this.unsubUsers?.();
    this.unsubContacts?.();
    this.unsubThreads?.();
    this.unsubMessages?.();
    this.unsubTyping?.();
    this.unsubUsers = null;
    this.unsubContacts = null;
    this.unsubThreads = null;
    this.unsubMessages = null;
    this.unsubTyping = null;
    this.activeThreadId = null;
    this.pendingActiveThreadId = null;
    this.hasSyncedThreads = false;
    this.latestThreads = [];
    this.contactsById.clear();
  }

  setNetworkState(state: NetworkState): void {
    this.networkState = state;
  }

  setActiveThread(threadId: string | null): void {
    this.pendingActiveThreadId = threadId;
    if (!this.hasSyncedThreads) {
      return;
    }
    if (threadId && !this.latestThreads.some((t) => t.id === threadId)) {
      return;
    }
    this.attachActiveThreadListeners(threadId);
  }

  private attachActiveThreadListeners(threadId: string | null): void {
    if (this.activeThreadId === threadId) return;

    if (this.activeTypingThreadId && this.session) {
      const prevTypingThread = this.activeTypingThreadId;
      const uid = this.session.userId;
      const displayName = this.profile?.displayName || 'Pengguna SMessaging';
      this.activeTypingThreadId = null;
      void setRealtimeTypingStatus(prevTypingThread, uid, displayName, false).catch(() => {});
    }

    this.activeThreadId = threadId;

    this.unsubMessages?.();
    this.unsubTyping?.();
    this.unsubMessages = null;
    this.unsubTyping = null;

    if (!threadId || !this.session || !auth?.currentUser) return;

    const currentUid = this.session.userId;
    this.unsubMessages = subscribeThreadMessages(
      threadId,
      (messages) => {
        const seq = ++this.messagesSyncSeq;
        void decryptMessageListForDisplay(currentUid, messages).then((decryptedMessages) => {
          if (this.activeThreadId !== threadId || seq !== this.messagesSyncSeq) {
            return;
          }
          this.callbacks.onThreadMessagesSynced?.(threadId, decryptedMessages);
          const unreadIncomingIds = decryptedMessages
            .filter((m) => m.senderId !== currentUid && m.status !== 'read')
            .map((m) => m.id);
          const isDocumentHidden = typeof document !== 'undefined' && document.hidden;
          if (unreadIncomingIds.length > 0 && this.networkState === 'online' && !isDocumentHidden) {
            void markFirestoreMessagesRead(threadId, unreadIncomingIds).catch(() => {});
          }
        });
      },
      (err) => {
        this.callbacks.onNetworkStateChange?.('reconnecting', err.message);
      }
    );

    this.unsubTyping = subscribeRealtimeThreadTyping(threadId, currentUid, (isTyping, name) => {
      this.callbacks.onThreadTypingChange(threadId, isTyping, name);
    });
  }

  sendMessage(message: ChatMessage, thread?: ChatThread): void {
    if (this.networkState !== 'online' || !this.session) {
      this.callbacks.onMessageStatusChange(message.clientTempId, 'queued');
      return;
    }

    const currentUid = this.session.userId;
    this.callbacks.onMessageStatusChange(message.clientTempId, 'sending');
    const participantIds =
      thread?.participantIds && thread.participantIds.length > 0
        ? thread.participantIds
        : [currentUid];

    const resolvedThread =
      thread ?? this.latestThreads.find((t) => t.id === message.threadId);
    const peerId =
      resolvedThread?.type === 'private'
        ? resolvedThread.peerUserId ??
          resolvedThread.participantIds?.find((id) => id !== currentUid)
        : undefined;
    const isPrivatePeerChat =
      resolvedThread?.type === 'private' &&
      Boolean(peerId) &&
      peerId !== currentUid &&
      !message.isSystem &&
      message.text.trim().length > 0;

    const dispatchSend = async () => {
      let messageToSend = message;
      if (isPrivatePeerChat && peerId && !message.e2ee) {
        try {
          const cachedPeerKey = this.usersById.get(peerId)?.e2eePublicKey;
          const peerPublicKey = isValidE2eePublicKey(cachedPeerKey)
            ? cachedPeerKey
            : await fetchUserE2eePublicKey(peerId);

          if (peerPublicKey && isValidE2eePublicKey(peerPublicKey)) {
            rememberOptimisticPlaintext(message.clientTempId, message.text);
            const encryptedPayload = await encryptPrivateTextMessage({
              uid: currentUid,
              peerPublicKey,
              plaintext: message.text,
            });
            if (encryptedPayload) {
              messageToSend = {
                ...message,
                e2ee: encryptedPayload,
              };
            }
          }
        } catch {
          // Jika enkripsi perangkat sementara gagal, fallback ke pengiriman aman TLS.
        }
      }

      return sendFirestoreMessage({
        threadId: message.threadId,
        participantIds,
        message: messageToSend,
      });
    };

    void dispatchSend()
      .then((firestoreDocId) => {
        this.callbacks.onMessageStatusChange(
          message.clientTempId,
          'sent',
          firestoreDocId
        );
      })
      .catch(() => {
        this.callbacks.onMessageError?.(
          message.clientTempId,
          'Pesan tertahan karena gangguan koneksi. Sistem akan mengirim ulang otomatis saat terhubung.'
        );
      });
  }

  sendTyping(threadId: string, isTyping: boolean): void {
    if (this.networkState !== 'online' || !this.session) return;
    this.activeTypingThreadId = isTyping ? threadId : null;
    const displayName = this.profile?.displayName || 'Pengguna SMessaging';
    void setRealtimeTypingStatus(
      threadId,
      this.session.userId,
      displayName,
      isTyping
    ).catch(() => {});
  }

  markThreadRead(threadId: string, messageIds: string[]): void {
    if (this.networkState !== 'online' || messageIds.length === 0) return;
    void markFirestoreMessagesRead(threadId, messageIds).catch(() => {});
  }

  toggleReaction(
    threadId: string,
    messageId: string,
    nextReactions: MessageReactions | undefined
  ): void {
    if (this.networkState !== 'online') return;
    void updateFirestoreMessageReactions(threadId, messageId, nextReactions).catch(() => {});
  }

  deleteMessage(threadId: string, messageId: string): void {
    if (this.networkState !== 'online') return;
    void deleteFirestoreMessage(threadId, messageId).catch(() => {});
  }

  private refreshThreadsFromDirectoryAndContacts(): void {
    if (!this.session || !this.hasSyncedThreads) return;
    const currentUid = this.session.userId;
    let changed = false;

    const updatedThreads = this.latestThreads.map((thread) => {
      if (thread.type !== 'private') return thread;
      const peerId =
        thread.peerUserId ??
        thread.participantIds?.find((id) => id !== currentUid) ??
        currentUid;
      const peer = this.usersById.get(peerId);
      const contactOverride = this.contactsById.get(peerId);
      const baseTitle = peer?.displayName ?? thread.originalTitle ?? thread.title;
      const nextTitle = contactOverride?.nickname || baseTitle;
      const nextIsOnline = peer ? peer.isOnline : thread.isOnline;
      const nextLastSeenAt = peer?.lastSeenAt ?? thread.lastSeenAt;
      const nextLastSeenLabel = peer
        ? formatLastSeenStatus(peer.isOnline, peer.lastSeenAt, 'Offline')
        : thread.lastSeenLabel;

      if (
        thread.title !== nextTitle ||
        thread.originalTitle !== baseTitle ||
        thread.isOnline !== nextIsOnline ||
        thread.lastSeenAt !== nextLastSeenAt ||
        thread.lastSeenLabel !== nextLastSeenLabel
      ) {
        changed = true;
        return {
          ...thread,
          title: nextTitle,
          originalTitle: baseTitle,
          peerUserId: peerId,
          isOnline: nextIsOnline,
          lastSeenAt: nextLastSeenAt,
          lastSeenLabel: nextLastSeenLabel,
        };
      }
      return thread;
    });

    if (changed) {
      this.latestThreads = updatedThreads;
      this.callbacks.onThreadsSynced?.(updatedThreads);
    }
  }
}

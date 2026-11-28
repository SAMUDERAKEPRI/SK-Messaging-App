import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminPanel } from './components/AdminPanel';
import { AuthGateScreen } from './components/AuthGateScreen';
import { ChatRoomView } from './components/ChatRoomView';
import { ChatSidebar } from './components/ChatSidebar';
import { ConfirmDialog } from './components/ConfirmDialog';
import { NetworkStatusBar } from './components/NetworkStatusBar';
import { NewDirectChatModal } from './components/NewDirectChatModal';
import { PendingApprovalScreen } from './components/PendingApprovalScreen';
import { ProfileSettingsDrawer } from './components/ProfileSettingsDrawer';
import { ServerRoadmapModal } from './components/ServerRoadmapModal';
import { SplashScreen } from './components/SplashScreen';
import { auth, isFirebaseConfigured, testFirestoreConnection } from './lib/firebase';
import {
  DEFAULT_APP_CONFIG,
  subscribeAllUsersForAdmin,
  subscribeAppConfig,
  type AdminUserRecord,
} from './services/adminService';
import { authService } from './services/authService';
import {
  createGroupFirestoreThread,
  createOrOpenDirectFirestoreThread,
  type FirestoreUserDirectoryEntry,
} from './services/firestoreChatService';
import {
  FirestoreTransport,
  LocalSimulatedTransport,
  type MessageTransport,
} from './services/messageTransport';
import { chatRepository } from './storage/chatRepository';
import type {
  AppGlobalConfig,
  AuthSession,
  ChatMessage,
  ChatThread,
  MessageAttachment,
  MessageStatus,
  NetworkState,
  PersistedMessagingState,
  ServerConfig,
  ThreadFilter,
  UserAccountStatus,
  UserProfile,
  UserRole,
} from './types/messaging';
import {
  canAdvanceMessageStatus,
  deleteMessageSafely,
  getLastMessageForThread,
  getMessagesForThread,
  getQueuedOutboxMessages,
  toggleMessageReaction,
  upsertMessageSafely,
} from './utils/messagingLogic';
import { pickAvatarColor } from './utils/validation';

type MobileView = 'list' | 'chat';

function isAutostartEnabled(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  } catch {
    return false;
  }
}

function createInitialState(): PersistedMessagingState {
  const loaded = chatRepository.loadState();

  try {
    if (isAutostartEnabled() && (!loaded.session || !loaded.profile)) {
      const demoUserId = 'usr_demo_sk';
      const remappedMessages = loaded.messages.map((m) =>
        m.senderId === 'self-demo' ? { ...m, senderId: demoUserId } : m
      );
      return {
        ...loaded,
        session: {
          token: 'sk_autostart_demo_token',
          userId: demoUserId,
          identityMethod: 'anonymous',
          identityValue: 'ardiansyah@samuderakepri.co.id',
          issuedAt: Date.now(),
          expiresAt: Date.now() + 7 * 86_400_000,
          mode: 'simulasi_lokal',
        },
        profile: {
          id: demoUserId,
          displayName: 'Ardiansyah Putra',
          bio: 'Koordinator Produk · PT Media Samudera Kepri',
          email: 'ardiansyah@samuderakepri.co.id',
          phoneNumber: '+6281270001000',
          avatarColor: 'bg-[#0B4F8A] text-white',
          role: 'admin',
          status: 'active',
          isOnline: true,
          lastSeenAt: new Date().toISOString(),
          authProvider: 'email',
          createdAt: new Date().toISOString(),
        },
        serverConfig: { ...loaded.serverConfig, mode: 'simulasi_lokal' },
        messages: remappedMessages,
      };
    }
    if (loaded.session?.mode === 'firebase' && !auth?.currentUser) {
      return {
        ...loaded,
        session: null,
        profile: null,
        threads: [],
        messages: [],
        activeThreadId: null,
      };
    }
    if (
      loaded.session?.mode === 'simulasi_lokal' &&
      loaded.serverConfig.mode === 'firebase'
    ) {
      return {
        ...loaded,
        serverConfig: { ...loaded.serverConfig, mode: 'simulasi_lokal' },
      };
    }
  } catch {
    // Abaikan jika URLSearchParams tidak tersedia.
  }

  return loaded;
}

const INITIAL_DEMO_ADMIN_USERS: AdminUserRecord[] = [
  {
    uid: 'usr_demo_sk',
    displayName: 'Ardiansyah Putra',
    email: 'ardiansyah@samuderakepri.co.id',
    phoneNumber: '+6281270001000',
    bio: 'Koordinator Produk · PT Media Samudera Kepri',
    avatarColor: 'bg-[#0B4F8A] text-white',
    role: 'admin',
    status: 'active',
    isOnline: true,
  },
  {
    uid: 'usr_pending_1',
    displayName: 'Budi Santoso',
    email: 'budi.santoso@samuderakepri.co.id',
    phoneNumber: '+6281365442211',
    bio: 'Jurnalis Liputan Tanjungpinang',
    avatarColor: 'bg-sky-700 text-white',
    role: 'member',
    status: 'pending',
    isOnline: false,
  },
  {
    uid: 'usr_active_1',
    displayName: 'Nadia Kusuma',
    email: 'nadia@samuderakepri.co.id',
    phoneNumber: '+6281177008899',
    bio: 'Product Lead · Batam',
    avatarColor: 'bg-emerald-700 text-white',
    role: 'member',
    status: 'active',
    isOnline: true,
  },
];

export default function App() {
  const [state, setState] = useState<PersistedMessagingState>(() => createInitialState());
  const [showSplash, setShowSplash] = useState<boolean>(() => !isAutostartEnabled());
  const [authReady, setAuthReady] = useState<boolean>(
    () => !isFirebaseConfigured || isAutostartEnabled() || Boolean(auth?.currentUser)
  );
  const [firebaseUid, setFirebaseUid] = useState<string | null>(
    () => auth?.currentUser?.uid ?? null
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filter, setFilter] = useState<ThreadFilter>('all');
  const [mobileView, setMobileView] = useState<MobileView>('list');
  const [directoryUsers, setDirectoryUsers] = useState<FirestoreUserDirectoryEntry[]>([]);
  const [appConfig, setAppConfig] = useState<AppGlobalConfig>(DEFAULT_APP_CONFIG);
  const [demoAdminUsers, setDemoAdminUsers] = useState<AdminUserRecord[]>(
    INITIAL_DEMO_ADMIN_USERS
  );
  const [adminPendingCount, setAdminPendingCount] = useState<number>(0);

  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [newChatOpen, setNewChatOpen] = useState<boolean>(false);
  const [roadmapOpen, setRoadmapOpen] = useState<boolean>(false);
  const [adminOpen, setAdminOpen] = useState<boolean>(false);
  const [confirmAction, setConfirmAction] = useState<'reset' | 'logout' | null>(null);
  const [networkNotice, setNetworkNotice] = useState<string | null>(null);
  const [resetNonce, setResetNonce] = useState<number>(0);

  const transportRef = useRef<MessageTransport | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const browserOfflineRef = useRef<boolean>(false);

  const flushQueuedOutbox = useCallback(() => {
    const transport = transportRef.current;
    const current = stateRef.current;
    if (!transport || !current.session || current.networkState !== 'online') return;
    const queued = getQueuedOutboxMessages(current.messages, current.session.userId);
    for (const msg of queued) {
      const thread = current.threads.find((t) => t.id === msg.threadId);
      transport.sendMessage(msg, thread);
    }
  }, []);

  // Uji konektivitas awal Cloud Firestore hanya setelah pengguna terautentikasi.
  useEffect(() => {
    if (isFirebaseConfigured && firebaseUid) {
      void testFirestoreConnection();
    }
  }, [firebaseUid]);

  // Berlangganan konfigurasi global (allowRegistration & maintenanceMode) dari settings/app_config.
  useEffect(() => {
    if (!isFirebaseConfigured || isAutostartEnabled()) return;
    return subscribeAppConfig((config) => {
      setAppConfig(config);
    });
  }, []);

  // Sinkronkan status sesi Firebase Auth secara real-time (onAuthStateChanged).
  useEffect(() => {
    if (!isFirebaseConfigured || isAutostartEnabled()) return;
    return authService.subscribeFirebaseAuth((authResult) => {
      setAuthReady(true);
      if (!authResult) {
        setFirebaseUid(null);
        setAdminOpen(false);
        setState((prev) => {
          if (prev.session?.mode === 'firebase') {
            return {
              ...prev,
              session: null,
              profile: null,
              threads: [],
              messages: [],
              activeThreadId: null,
            };
          }
          return prev;
        });
        return;
      }

      setFirebaseUid(authResult.session.userId);
      setState((prev) => {
        const isSwitchingUser =
          prev.session?.userId !== authResult.session.userId ||
          prev.session?.mode !== 'firebase';
        return {
          ...prev,
          session: authResult.session,
          profile: authResult.profile,
          serverConfig: { ...prev.serverConfig, mode: 'firebase' },
          ...(isSwitchingUser
            ? { threads: [], messages: [], activeThreadId: null }
            : {}),
        };
      });
    });
  }, []);

  // Berlangganan perubahan role & status profil milik sendiri secara real-time.
  useEffect(() => {
    if (
      !isFirebaseConfigured ||
      isAutostartEnabled() ||
      !firebaseUid ||
      state.session?.mode !== 'firebase'
    ) {
      return;
    }
    return authService.subscribeOwnUserProfile(firebaseUid, (latestProfile) => {
      setState((prev) => {
        if (!prev.session || prev.session.userId !== latestProfile.id) return prev;
        return {
          ...prev,
          profile: latestProfile,
        };
      });
      if (latestProfile.role !== 'admin') {
        setAdminOpen(false);
      }
    });
  }, [firebaseUid, state.session?.mode]);

  // Hitung jumlah pendaftar pending untuk lencana tombol Admin.
  useEffect(() => {
    if (state.serverConfig.mode !== 'firebase') {
      setAdminPendingCount(demoAdminUsers.filter((u) => u.status === 'pending').length);
      return;
    }
    if (
      !isFirebaseConfigured ||
      !firebaseUid ||
      state.profile?.role !== 'admin' ||
      state.profile?.status !== 'active'
    ) {
      setAdminPendingCount(0);
      return;
    }
    return subscribeAllUsersForAdmin((list) => {
      setAdminPendingCount(list.filter((u) => u.status === 'pending').length);
    });
  }, [
    state.serverConfig.mode,
    state.profile?.role,
    state.profile?.status,
    firebaseUid,
    demoAdminUsers,
  ]);

  // Perbarui status kehadiran online/offline pengguna Firebase saat tab ditutup atau berpindah fokus.
  useEffect(() => {
    const session = state.session;
    if (!session || session.mode !== 'firebase' || !isFirebaseConfigured) return;

    const handleVisibility = () => {
      void authService.setOnlinePresence(session.userId, !document.hidden);
    };
    const handleUnload = () => {
      void authService.setOnlinePresence(session.userId, false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [state.session?.userId, state.session?.mode]);

  // Persistensi cache lokal ke localStorage (sk_chat_v3) dengan proteksi kuota browser.
  useEffect(() => {
    const result = chatRepository.saveStateWithReport(state);
    if (!result.saved && result.quotaExceeded) {
      setNetworkNotice(
        'Penyimpanan lokal peramban penuh. Hapus pesan berlampiran lama atau reset cache agar perubahan tersimpan.'
      );
    }
  }, [state]);

  const handleMessageStatusChange = useCallback(
    (clientTempId: string, nextStatus: MessageStatus, serverId?: string) => {
      setState((prev) => {
        let changed = false;
        const nextMessages = prev.messages.map((msg) => {
          if (msg.clientTempId !== clientTempId) return msg;
          if (!canAdvanceMessageStatus(msg.status, nextStatus) && !serverId) {
            return msg;
          }
          changed = true;
          return {
            ...msg,
            id: serverId ?? msg.id,
            status: canAdvanceMessageStatus(msg.status, nextStatus)
              ? nextStatus
              : msg.status,
          };
        });
        return changed ? { ...prev, messages: nextMessages } : prev;
      });
    },
    []
  );

  const mobileViewRef = useRef(mobileView);
  mobileViewRef.current = mobileView;

  const handleIncomingMessage = useCallback((incoming: ChatMessage) => {
    setState((prev) => {
      const nextMessages = upsertMessageSafely(prev.messages, incoming);
      const isDesktop = window.innerWidth >= 768;
      const isViewingThread =
        prev.activeThreadId === incoming.threadId &&
        (isDesktop || mobileViewRef.current === 'chat');

      const nextThreads = prev.threads.map((thread) => {
        if (thread.id !== incoming.threadId) return thread;
        return {
          ...thread,
          isTyping: false,
          typingUserName: undefined,
          lastMessageAt: Math.max(thread.lastMessageAt, incoming.timestamp),
          unreadCount: isViewingThread ? 0 : thread.unreadCount + 1,
        };
      });

      return {
        ...prev,
        threads: nextThreads,
        messages: nextMessages,
      };
    });
  }, []);

  const handleThreadMessagesSynced = useCallback(
    (threadId: string, remoteMessages: ChatMessage[]) => {
      setState((prev) => {
        const otherMessages = prev.messages.filter((m) => m.threadId !== threadId);
        const remoteTempIds = new Set(remoteMessages.map((m) => m.clientTempId));
        const localPending = prev.messages.filter(
          (m) =>
            m.threadId === threadId &&
            (m.status === 'queued' || m.status === 'sending') &&
            !remoteTempIds.has(m.clientTempId)
        );
        return {
          ...prev,
          messages: [...otherMessages, ...remoteMessages, ...localPending],
        };
      });
    },
    []
  );

  const handleThreadTypingChange = useCallback(
    (threadId: string, isTyping: boolean, typingUserName?: string) => {
      setState((prev) => ({
        ...prev,
        threads: prev.threads.map((t) =>
          t.id === threadId
            ? { ...t, isTyping, typingUserName: isTyping ? typingUserName : undefined }
            : t
        ),
      }));
    },
    []
  );

  const handleThreadPresenceChange = useCallback(
    (threadId: string, isOnline: boolean, lastSeenLabel: string, lastSeenAt?: string) => {
      setState((prev) => ({
        ...prev,
        threads: prev.threads.map((t) =>
          t.id === threadId
            ? {
                ...t,
                isOnline,
                lastSeenLabel,
                ...(lastSeenAt ? { lastSeenAt } : {}),
              }
            : t
        ),
      }));
    },
    []
  );

  const handleMessageError = useCallback((clientTempId: string, errorMessage: string) => {
    setNetworkNotice(errorMessage);
    setState((prev) => ({
      ...prev,
      messages: prev.messages.map((msg) =>
        msg.clientTempId === clientTempId ? { ...msg, status: 'queued' } : msg
      ),
    }));
  }, []);

  // Inisialisasi & pembersihan lifecycle transport (FirestoreTransport vs LocalSimulatedTransport).
  useEffect(() => {
    transportRef.current?.disconnect();
    transportRef.current = null;

    if (!state.session || !state.profile) {
      return;
    }

    if (state.profile.status !== 'active') {
      return;
    }

    if (appConfig.maintenanceMode && state.profile.role !== 'admin') {
      return;
    }

    const hasAuthenticatedFirebaseUser = Boolean(
      firebaseUid && auth?.currentUser && auth.currentUser.uid === state.session.userId
    );

    if (
      state.serverConfig.mode === 'firebase' &&
      isFirebaseConfigured &&
      state.session.token !== 'sk_autostart_demo_token' &&
      !hasAuthenticatedFirebaseUser
    ) {
      return;
    }

    const useFirestore =
      state.serverConfig.mode === 'firebase' &&
      isFirebaseConfigured &&
      state.session.token !== 'sk_autostart_demo_token' &&
      hasAuthenticatedFirebaseUser;

    const callbacks = {
      onMessageStatusChange: handleMessageStatusChange,
      onIncomingMessage: handleIncomingMessage,
      onThreadTypingChange: handleThreadTypingChange,
      onThreadPresenceChange: handleThreadPresenceChange,
      onMessageError: handleMessageError,
      onNetworkStateChange: (nextNet: NetworkState, notice?: string) => {
        setNetworkNotice(notice ?? null);
        setState((prev) =>
          prev.networkState === nextNet ? prev : { ...prev, networkState: nextNet }
        );
        if (nextNet === 'online') {
          window.setTimeout(() => {
            flushQueuedOutbox();
          }, 0);
        }
      },
      onThreadsSynced: (remoteThreads: ChatThread[]) => {
        setState((prev) => ({
          ...prev,
          threads: remoteThreads,
          activeThreadId:
            prev.activeThreadId && remoteThreads.some((t) => t.id === prev.activeThreadId)
              ? prev.activeThreadId
              : remoteThreads[0]?.id ?? null,
        }));
      },
      onThreadMessagesSynced: handleThreadMessagesSynced,
      onDirectoryUsersSynced: (users: FirestoreUserDirectoryEntry[]) => {
        setDirectoryUsers(users);
      },
    };

    const transport: MessageTransport = useFirestore
      ? new FirestoreTransport(callbacks)
      : new LocalSimulatedTransport(callbacks);

    transport.setNetworkState(stateRef.current.networkState);
    transport.connect(state.session, state.serverConfig, stateRef.current.profile);
    if (stateRef.current.activeThreadId) {
      transport.setActiveThread?.(stateRef.current.activeThreadId);
    }
    transportRef.current = transport;

    return () => {
      transport.disconnect();
      if (transportRef.current === transport) {
        transportRef.current = null;
      }
    };
  }, [
    state.session?.userId,
    state.session?.token,
    state.profile?.status,
    state.profile?.role,
    state.serverConfig.mode,
    appConfig.maintenanceMode,
    firebaseUid,
    resetNonce,
    handleMessageStatusChange,
    handleIncomingMessage,
    handleThreadMessagesSynced,
    handleThreadTypingChange,
    handleThreadPresenceChange,
    handleMessageError,
    flushQueuedOutbox,
  ]);

  // Sinkronkan activeThreadId ke FirestoreTransport agar listener onSnapshot berpindah otomatis.
  useEffect(() => {
    transportRef.current?.setActiveThread?.(state.activeThreadId);
  }, [state.activeThreadId]);

  // Sinkronkan status jaringan perangkat (navigator.onLine) agar antrean offline bekerja otomatis.
  useEffect(() => {
    const handleBrowserOffline = () => {
      browserOfflineRef.current = true;
      setNetworkNotice(
        'Koneksi internet perangkat terputus. Pesan baru disimpan ke antrean keluar.'
      );
      setState((prev) =>
        prev.networkState === 'offline' ? prev : { ...prev, networkState: 'offline' }
      );
    };

    const handleBrowserOnline = () => {
      if (!browserOfflineRef.current) return;
      browserOfflineRef.current = false;
      setNetworkNotice(null);
      setState((prev) =>
        prev.networkState === 'online' ? prev : { ...prev, networkState: 'online' }
      );
    };

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      handleBrowserOffline();
    }

    window.addEventListener('offline', handleBrowserOffline);
    window.addEventListener('online', handleBrowserOnline);
    return () => {
      window.removeEventListener('offline', handleBrowserOffline);
      window.removeEventListener('online', handleBrowserOnline);
    };
  }, []);

  // Sinkronkan status jaringan ke transport & flush antrean keluar (outbox) saat kembali online.
  useEffect(() => {
    const transport = transportRef.current;
    if (!transport) return;
    transport.setNetworkState(state.networkState);

    if (state.networkState === 'online' && state.session) {
      setNetworkNotice(null);
      flushQueuedOutbox();
    }
  }, [state.networkState, state.session, flushQueuedOutbox]);

  const handleAuthenticated = (session: AuthSession, profile: UserProfile) => {
    setNetworkNotice(null);
    setMobileView('list');
    if (session.mode === 'firebase') {
      setFirebaseUid(session.userId);
    }
    setState((prev) => {
      if (session.mode === 'firebase') {
        const switchingFromDifferentUser =
          prev.session?.userId !== session.userId || prev.session?.mode !== 'firebase';
        return {
          ...prev,
          session,
          profile,
          serverConfig: { ...prev.serverConfig, mode: 'firebase' },
          ...(switchingFromDifferentUser
            ? { threads: [], messages: [], activeThreadId: null }
            : {}),
        };
      }

      const remappedMessages = prev.messages.map((msg) =>
        msg.senderId === 'self-demo' ? { ...msg, senderId: session.userId } : msg
      );
      return {
        ...prev,
        session,
        profile,
        serverConfig: { ...prev.serverConfig, mode: session.mode },
        messages: remappedMessages,
        activeThreadId: prev.activeThreadId ?? prev.threads[0]?.id ?? null,
      };
    });
  };

  const handleSelectThread = (threadId: string) => {
    const currentState = stateRef.current;
    const selectedThread = currentState.threads.find((t) => t.id === threadId);
    const unreadIncomingIds = currentState.messages
      .filter(
        (m) =>
          m.threadId === threadId &&
          m.senderId !== currentState.session?.userId &&
          m.status !== 'read'
      )
      .map((m) => m.id);

    setState((prev) => ({
      ...prev,
      activeThreadId: threadId,
      threads: prev.threads.map((t) =>
        t.id === threadId ? { ...t, unreadCount: 0 } : t
      ),
      messages:
        unreadIncomingIds.length > 0
          ? prev.messages.map((m) =>
              m.threadId === threadId &&
              m.senderId !== currentState.session?.userId &&
              m.status !== 'read'
                ? { ...m, status: 'read' }
                : m
            )
          : prev.messages,
    }));
    if (unreadIncomingIds.length > 0 || (selectedThread?.unreadCount ?? 0) > 0) {
      transportRef.current?.markThreadRead?.(threadId, unreadIncomingIds);
    }
    setMobileView('chat');
  };

  const handleCreateDirectFirebase = async (peerUser: FirestoreUserDirectoryEntry) => {
    const currentProfile = stateRef.current.profile;
    if (!currentProfile) return;
    const threadId = await createOrOpenDirectFirestoreThread(currentProfile, peerUser);
    setState((prev) => ({ ...prev, activeThreadId: threadId }));
    setNewChatOpen(false);
    setMobileView('chat');
  };

  const handleCreateGroupFirebase = async (title: string, memberUids: string[]) => {
    const currentProfile = stateRef.current.profile;
    if (!currentProfile) return;
    const threadId = await createGroupFirestoreThread(currentProfile, title, memberUids);
    setState((prev) => ({ ...prev, activeThreadId: threadId }));
    setNewChatOpen(false);
    setMobileView('chat');
  };

  const handleStartDirectChatLocal = async (phoneNumber: string, displayName?: string) => {
    const currentState = stateRef.current;
    if (!currentState.session) return;

    const existing = currentState.threads.find(
      (t) => t.type === 'private' && t.subtitle === phoneNumber
    );
    if (existing) {
      setState((prev) => ({
        ...prev,
        activeThreadId: existing.id,
        threads: prev.threads.map((t) =>
          t.id === existing.id ? { ...t, unreadCount: 0 } : t
        ),
      }));
      setNewChatOpen(false);
      setMobileView('chat');
      return;
    }

    const now = Date.now();
    const newThread: ChatThread = {
      id: `thread-direct-${now}`,
      type: 'private',
      title: displayName || phoneNumber,
      subtitle: phoneNumber,
      avatarColor: pickAvatarColor(phoneNumber),
      isOnline: true,
      isTyping: false,
      lastSeenLabel: 'Online',
      unreadCount: 0,
      lastMessageAt: now,
    };

    setState((prev) => ({
      ...prev,
      threads: [newThread, ...prev.threads],
      activeThreadId: newThread.id,
    }));
    setNewChatOpen(false);
    setMobileView('chat');
  };

  const handleStartGroupChatLocal = async (title: string, phones: string[]) => {
    const currentState = stateRef.current;
    if (!currentState.session || !currentState.profile) return;

    const now = Date.now();
    const groupId = `thread-group-${now}`;
    const members = [
      {
        id: currentState.session.userId,
        displayName: currentState.profile.displayName,
        phoneNumber: currentState.profile.phoneNumber,
        avatarColor: currentState.profile.avatarColor,
        isOnline: true,
        role: 'owner',
      },
      ...phones.map((phone, idx) => ({
        id: `member_${now}_${idx}`,
        displayName: phone,
        phoneNumber: phone,
        avatarColor: pickAvatarColor(phone),
        isOnline: true,
        role: 'member',
      })),
    ];

    const newGroupThread: ChatThread = {
      id: groupId,
      type: 'group',
      title,
      subtitle: 'Grup SK',
      participantCount: members.length,
      avatarColor: pickAvatarColor(title),
      isOnline: true,
      isTyping: false,
      lastSeenLabel: `${members.length} anggota · ${phones.length} online`,
      unreadCount: 0,
      lastMessageAt: now,
      members,
    };

    const welcomeMessage: ChatMessage = {
      id: `grp_init_${now}`,
      clientTempId: `grp_init_${now}`,
      threadId: groupId,
      senderId: currentState.session.userId,
      senderName: currentState.profile.displayName,
      text: `Grup "${title}" dibuat dengan ${members.length} anggota.`,
      timestamp: now,
      status: 'read',
    };

    setState((prev) => ({
      ...prev,
      threads: [newGroupThread, ...prev.threads],
      messages: upsertMessageSafely(prev.messages, welcomeMessage),
      activeThreadId: newGroupThread.id,
    }));
    setNewChatOpen(false);
    setMobileView('chat');
  };

  const handleSendMessage = (
    threadId: string,
    text: string,
    replyToId?: string,
    attachment?: MessageAttachment
  ) => {
    if (!state.session || !state.profile) return;
    if (!text.trim() && !attachment) return;

    const now = Date.now();
    const clientTempId = `tmp_${now}_${Math.random().toString(36).slice(2, 8)}`;
    const initialStatus: MessageStatus =
      state.networkState === 'online' ? 'sending' : 'queued';

    const newMessage: ChatMessage = {
      id: clientTempId,
      clientTempId,
      threadId,
      senderId: state.session.userId,
      senderName: state.profile.displayName,
      text,
      timestamp: now,
      status: initialStatus,
      replyToId,
      ...(attachment ? { attachment } : {}),
    };

    const targetThread = state.threads.find((t) => t.id === threadId);

    setState((prev) => ({
      ...prev,
      messages: upsertMessageSafely(prev.messages, newMessage),
      threads: prev.threads.map((t) =>
        t.id === threadId
          ? { ...t, lastMessageAt: now, unreadCount: 0 }
          : t
      ),
    }));

    transportRef.current?.sendMessage(newMessage, targetThread);
  };

  const handleToggleReaction = useCallback((messageId: string, emoji: string) => {
    const userId = stateRef.current.session?.userId;
    if (!userId) return;
    let targetThreadId: string | undefined;
    let nextReactions: ChatMessage['reactions'];

    setState((prev) => {
      const nextMessages = toggleMessageReaction(prev.messages, messageId, emoji, userId);
      const updated = nextMessages.find(
        (m) => m.id === messageId || m.clientTempId === messageId
      );
      targetThreadId = updated?.threadId;
      nextReactions = updated?.reactions;
      return {
        ...prev,
        messages: nextMessages,
      };
    });

    if (targetThreadId) {
      transportRef.current?.toggleReaction?.(targetThreadId, messageId, nextReactions);
    }
  }, []);

  const handleDeleteMessage = useCallback((messageId: string) => {
    let targetThreadId: string | undefined;
    let targetDocId: string | undefined;

    setState((prev) => {
      const target = prev.messages.find(
        (m) => m.id === messageId || m.clientTempId === messageId
      );
      if (!target) return prev;
      targetThreadId = target.threadId;
      targetDocId = target.id;

      const nextMessages = deleteMessageSafely(prev.messages, messageId);
      const latestRemaining = getLastMessageForThread(nextMessages, target.threadId);
      const nextThreads = prev.threads.map((thread) =>
        thread.id === target.threadId && latestRemaining
          ? { ...thread, lastMessageAt: latestRemaining.timestamp }
          : thread
      );

      return {
        ...prev,
        messages: nextMessages,
        threads: nextThreads,
      };
    });

    if (targetThreadId && targetDocId) {
      transportRef.current?.deleteMessage?.(targetThreadId, targetDocId);
    }
  }, []);

  const handleChangeNetworkState = (next: NetworkState) => {
    if (next === 'online') {
      setNetworkNotice(null);
    }
    setState((prev) => ({ ...prev, networkState: next }));
  };

  const handleUpdateProfile = (displayName: string, bio: string) => {
    setState((prev) => {
      if (!prev.profile) return prev;
      return {
        ...prev,
        profile: {
          ...prev.profile,
          displayName,
          bio,
        },
      };
    });

    const current = stateRef.current;
    if (current.session?.mode === 'firebase') {
      void authService.updateProfile(displayName, bio, current.session).catch(() => {
        setNetworkNotice('Profil disimpan lokal; sinkronisasi ke Firestore tertunda.');
      });
    }
  };

  const handleUpdateServerConfig = (nextConfig: ServerConfig) => {
    setNetworkNotice(null);
    setState((prev) => ({
      ...prev,
      serverConfig: nextConfig,
      session: prev.session ? { ...prev.session, mode: nextConfig.mode } : null,
    }));
  };

  const handleConfirmResetData = () => {
    transportRef.current?.disconnect();
    const fresh = chatRepository.resetDataPreserveAuth(
      state.session,
      state.profile,
      state.serverConfig
    );
    setState(fresh);
    setSearchQuery('');
    setFilter('all');
    setNetworkNotice(null);
    setConfirmAction(null);
    setNewChatOpen(false);
    setSettingsOpen(false);
    setMobileView('list');
    setResetNonce((n) => n + 1);
  };

  const handleConfirmLogout = () => {
    const activeSession = stateRef.current.session;
    transportRef.current?.disconnect();
    transportRef.current = null;
    void authService.signOutUser(activeSession);
    setShowSplash(false);
    setConfirmAction(null);
    setNewChatOpen(false);
    setSettingsOpen(false);
    setSearchQuery('');
    setFilter('all');
    setNetworkNotice(null);
    setMobileView('list');
    setState((prev) => ({
      ...prev,
      session: null,
      profile: null,
    }));
  };

  const activeThread = useMemo(
    () => state.threads.find((t) => t.id === state.activeThreadId) ?? null,
    [state.threads, state.activeThreadId]
  );

  const activeMessages = useMemo(
    () =>
      activeThread
        ? getMessagesForThread(state.messages, activeThread.id)
        : [],
    [state.messages, activeThread]
  );

  const queuedCount = useMemo(
    () =>
      state.session
        ? getQueuedOutboxMessages(state.messages, state.session.userId).length
        : 0,
    [state.messages, state.session]
  );

  const handleRefreshOwnStatus = async () => {
    if (!state.session || state.session.mode !== 'firebase') return;
    const latest = await authService.refreshOwnUserProfile(state.session.userId);
    if (latest) {
      setState((prev) => ({
        ...prev,
        profile: latest,
      }));
    }
  };

  const handleDemoUpdateUser = (
    uid: string,
    updates: { role: UserRole; status: UserAccountStatus }
  ) => {
    setDemoAdminUsers((prev) =>
      prev.map((u) => (u.uid === uid ? { ...u, ...updates } : u))
    );
  };

  if (showSplash || !authReady) {
    return <SplashScreen onComplete={() => setShowSplash(false)} />;
  }

  if (!state.session || !state.profile) {
    return (
      <AuthGateScreen
        appConfig={appConfig}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  if (state.profile.status !== 'active') {
    return (
      <PendingApprovalScreen
        profile={state.profile}
        reason={state.profile.status === 'suspended' ? 'suspended' : 'pending'}
        onRefreshStatus={handleRefreshOwnStatus}
        onLogout={handleConfirmLogout}
      />
    );
  }

  if (appConfig.maintenanceMode && state.profile.role !== 'admin') {
    return (
      <PendingApprovalScreen
        profile={state.profile}
        reason="maintenance"
        onRefreshStatus={handleRefreshOwnStatus}
        onLogout={handleConfirmLogout}
      />
    );
  }

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#F4F7FB] text-slate-900">
      <NetworkStatusBar
        networkState={state.networkState}
        connectionMode={state.serverConfig.mode}
        queuedCount={queuedCount}
        notice={networkNotice}
        onChangeNetworkState={handleChangeNetworkState}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div
          className={`h-full w-full shrink-0 md:block md:w-[340px] lg:w-[380px] ${
            mobileView === 'list' ? 'block sk-screen-enter md:animate-none' : 'hidden'
          }`}
        >
          <ChatSidebar
            profile={state.profile}
            threads={state.threads}
            messages={state.messages}
            activeThreadId={state.activeThreadId}
            searchQuery={searchQuery}
            filter={filter}
            pendingCount={adminPendingCount}
            onSelectThread={handleSelectThread}
            onChangeSearch={setSearchQuery}
            onChangeFilter={setFilter}
            onOpenNewChat={() => setNewChatOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenRoadmap={() => setRoadmapOpen(true)}
            onOpenAdmin={
              state.profile.role === 'admin' ? () => setAdminOpen(true) : undefined
            }
          />
        </div>

        <div
          className={`h-full min-w-0 flex-1 md:flex ${
            mobileView === 'chat' ? 'flex' : 'hidden'
          }`}
        >
          <ChatRoomView
            thread={activeThread}
            messages={activeMessages}
            currentUserId={state.session.userId}
            networkState={state.networkState}
            resetVersion={resetNonce}
            onBackMobile={() => setMobileView('list')}
            onSendMessage={handleSendMessage}
            onToggleReaction={handleToggleReaction}
            onDeleteMessage={handleDeleteMessage}
          />
        </div>
      </div>

      <NewDirectChatModal
        open={newChatOpen}
        connectionMode={state.serverConfig.mode}
        currentUserId={state.session.userId}
        ownPhoneNumber={state.profile.phoneNumber}
        directoryUsers={directoryUsers}
        onClose={() => setNewChatOpen(false)}
        onCreateDirectFirebase={handleCreateDirectFirebase}
        onCreateGroupFirebase={handleCreateGroupFirebase}
        onCreateChatLocal={handleStartDirectChatLocal}
        onCreateGroupLocal={handleStartGroupChatLocal}
      />

      <ProfileSettingsDrawer
        open={settingsOpen}
        profile={state.profile}
        networkState={state.networkState}
        serverConfig={state.serverConfig}
        onClose={() => setSettingsOpen(false)}
        onUpdateProfile={handleUpdateProfile}
        onUpdateServerConfig={handleUpdateServerConfig}
        onChangeNetworkState={handleChangeNetworkState}
        onOpenRoadmap={() => {
          setSettingsOpen(false);
          setRoadmapOpen(true);
        }}
        onOpenAdmin={
          state.profile.role === 'admin'
            ? () => {
                setSettingsOpen(false);
                setAdminOpen(true);
              }
            : undefined
        }
        onRequestResetData={() => setConfirmAction('reset')}
        onRequestLogout={() => setConfirmAction('logout')}
      />

      <AdminPanel
        open={adminOpen && state.profile.role === 'admin'}
        profile={state.profile}
        connectionMode={state.serverConfig.mode}
        appConfig={appConfig}
        demoUsers={demoAdminUsers}
        onDemoUpdateUser={handleDemoUpdateUser}
        onDemoUpdateConfig={setAppConfig}
        onClose={() => setAdminOpen(false)}
      />

      <ServerRoadmapModal
        open={roadmapOpen}
        onClose={() => setRoadmapOpen(false)}
      />

      <ConfirmDialog
        open={confirmAction === 'reset'}
        title="Reset Cache Percakapan Lokal?"
        description="Cache pesan lokal akan dikembalikan ke data awal SK (Oleh PT Media Samudera Kepri). Profil dan sesi akun Anda tetap aktif."
        confirmLabel="Ya, Reset Cache"
        tone="primary"
        onConfirm={handleConfirmResetData}
        onCancel={() => setConfirmAction(null)}
      />

      <ConfirmDialog
        open={confirmAction === 'logout'}
        title="Keluar dari Akun SK?"
        description="Sesi autentikasi saat ini akan diakhiri dan listener real-time akan diputus. Anda dapat masuk kembali kapan saja."
        confirmLabel="Keluar Akun"
        tone="danger"
        onConfirm={handleConfirmLogout}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}

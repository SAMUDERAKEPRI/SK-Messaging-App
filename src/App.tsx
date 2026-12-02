import { Capacitor } from '@capacitor/core';
import { CheckCircle2, WifiOff, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminPanel } from './components/AdminPanel';
import { AuthGateScreen } from './components/AuthGateScreen';
import { CallModal, type ActiveCallModalView } from './components/CallModal';
import type { CallPeerTarget } from './components/CallsView';
import { ChatManageModal } from './components/ChatManageModal';
import { ChatRoomView } from './components/ChatRoomView';
import { ChatSidebar, type MainNavTab } from './components/ChatSidebar';
import { ConfirmDialog } from './components/ConfirmDialog';
import { HelpAndAboutModals, type HelpAboutModalTopic } from './components/HelpAndAboutModals';
import { LandingPage } from './components/LandingPage';
import { NewContactModal } from './components/NewContactModal';
import { NewDirectChatModal } from './components/NewDirectChatModal';
import { PendingApprovalScreen } from './components/PendingApprovalScreen';
import { ProfileSettingsDrawer } from './components/ProfileSettingsDrawer';
import { ServerRoadmapModal } from './components/ServerRoadmapModal';
import type { ForwardTarget } from './components/ShareMessageModal';
import { SplashScreen } from './components/SplashScreen';
import { auth, isFirebaseConfigured, testFirestoreConnection } from './lib/firebase';
import {
  DEFAULT_APP_CONFIG,
  getAppConfigOnce,
  subscribeAllUsersForAdmin,
  subscribeAppConfig,
  type AdminUserRecord,
} from './services/adminService';
import {
  configureCallAudioRouting,
  resetCallAudioRouting,
  setCallImmersiveMode,
  setCallSpeakerEnabled,
} from './services/androidAudioBridge';
import { authService } from './services/authService';
import {
  createNewCallId,
  rejectIncomingCall,
  subscribeCallHistory,
  subscribeIncomingCalls,
  WebRTCCallSession,
} from './services/callService';
import {
  cancelCallNotification,
  initMessagingNotifications,
  notifyIncomingCall,
  notifyIncomingMessage,
} from './services/notificationService';
import {
  clearLocalSourceCallLogsFirestore,
  saveUserSyncSettingsFirestore,
  subscribeUserCallLogs,
  subscribeUserSyncSettings,
  syncAllLocalDataToFirebase,
  upsertCallLogFirestore,
} from './services/firebaseSyncService';
import {
  createGroupFirestoreThread,
  createOrOpenDirectFirestoreThread,
  deleteFirestoreChatThread,
  deleteFirestoreContactAndChat,
  deleteFirestoreContactEntry,
  renameGroupFirestoreThread,
  upsertFirestoreContact,
  type FirestoreUserDirectoryEntry,
} from './services/firestoreChatService';
import {
  FirestoreTransport,
  LocalSimulatedTransport,
  type MessageTransport,
} from './services/messageTransport';
import {
  appendLocalCallHistory,
  clearLocalCallHistory,
  loadLocalCallHistory,
  saveFavoriteCallIds,
  saveViewedStatusIds,
} from './storage/callsAndStatusRepository';
import { chatRepository, DEFAULT_USER_PREFERENCES } from './storage/chatRepository';
import type {
  AppGlobalConfig,
  AuthSession,
  CallHistoryEntry,
  CallRecord,
  CallType,
  ChatMessage,
  ChatThread,
  ContactEntry,
  MessageAttachment,
  MessageStatus,
  NetworkState,
  PersistedMessagingState,
  ServerConfig,
  ThreadFilter,
  UserAccountStatus,
  UserAppPreferences,
  UserProfile,
  UserRole,
} from './types/messaging';
import {
  applyContactNicknamesToThreads,
  canAdvanceMessageStatus,
  canDeleteGroupThread,
  deleteMessageSafely,
  getLastMessageForThread,
  getMessagesForThread,
  getQueuedOutboxMessages,
  removeThreadAndMessagesSafely,
  renameGroupThreadSafely,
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

function shouldBypassLanding(): boolean {
  if (Capacitor.isNativePlatform()) {
    return true;
  }
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' || params.get('app') === '1';
  } catch {
    return false;
  }
}

function createInitialState(
  preloaded?: PersistedMessagingState
): PersistedMessagingState {
  const loaded = preloaded ?? chatRepository.loadState();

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
          identityValue: 'ardiansyah@smessaging.app',
          issuedAt: Date.now(),
          expiresAt: Date.now() + 7 * 86_400_000,
          mode: 'simulasi_lokal',
        },
        profile: {
          id: demoUserId,
          displayName: 'Ardiansyah Putra',
          bio: 'Koordinator Produk · SMessaging',
          email: 'ardiansyah@smessaging.app',
          phoneNumber: '+6281270001000',
          avatarColor: 'bg-[#0A2540] text-white',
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
    email: 'ardiansyah@smessaging.app',
    phoneNumber: '+6281270001000',
    bio: 'Koordinator Produk · SMessaging',
    avatarColor: 'bg-[#0A2540] text-white',
    role: 'admin',
    status: 'active',
    isOnline: true,
  },
  {
    uid: 'usr_pending_1',
    displayName: 'Budi Santoso',
    email: 'budi.santoso@smessaging.app',
    phoneNumber: '+6281365442211',
    bio: 'Anggota Baru · Tanjungpinang',
    avatarColor: 'bg-sky-700 text-white',
    role: 'member',
    status: 'pending',
    isOnline: false,
  },
  {
    uid: 'usr_active_1',
    displayName: 'Nadia Kusuma',
    email: 'nadia@smessaging.app',
    phoneNumber: '+6281177008899',
    bio: 'Product Lead · Batam',
    avatarColor: 'bg-emerald-700 text-white',
    role: 'member',
    status: 'active',
    isOnline: true,
  },
];

export default function App() {
  const [initialBoot] = useState(() => {
    const raw = chatRepository.loadState();
    const hadStoredFirebase = raw.session?.mode === 'firebase';
    const initial = createInitialState(raw);
    const hasActiveStoredSession = Boolean(initial.session && initial.profile);
    return {
      hadStoredFirebase,
      initial,
      hasActiveStoredSession,
    };
  });
  const hadStoredFirebaseSession = initialBoot.hadStoredFirebase;
  const [state, setState] = useState<PersistedMessagingState>(() => initialBoot.initial);
  const [enterAppRequested, setEnterAppRequested] = useState<boolean>(
    () =>
      shouldBypassLanding() ||
      hadStoredFirebaseSession ||
      initialBoot.hasActiveStoredSession
  );
  const [showSplash, setShowSplash] = useState<boolean>(
    () =>
      (shouldBypassLanding() ||
        hadStoredFirebaseSession ||
        initialBoot.hasActiveStoredSession) &&
      !isAutostartEnabled()
  );
  const [authReady, setAuthReady] = useState<boolean>(
    () =>
      !isFirebaseConfigured ||
      isAutostartEnabled() ||
      initialBoot.initial.session?.mode === 'simulasi_lokal' ||
      Boolean(auth?.currentUser)
  );
  const [firebaseUid, setFirebaseUid] = useState<string | null>(
    () => auth?.currentUser?.uid ?? null
  );
  const [activeMainTab, setActiveMainTab] = useState<MainNavTab>('chats');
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
  const [directHelpTopic, setDirectHelpTopic] = useState<HelpAboutModalTopic>(null);
  const [newChatOpen, setNewChatOpen] = useState<boolean>(false);
  const [newContactOpen, setNewContactOpen] = useState<boolean>(false);
  const [contactNotice, setContactNotice] = useState<string | null>(null);
  const [roadmapOpen, setRoadmapOpen] = useState<boolean>(false);
  const [adminOpen, setAdminOpen] = useState<boolean>(false);
  const [manageModalFocus, setManageModalFocus] = useState<'edit' | 'view' | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'contact'; contactUid: string; displayName: string; threadId?: string }
    | { kind: 'group'; thread: ChatThread }
    | null
  >(null);
  const [confirmAction, setConfirmAction] = useState<'reset' | 'logout' | null>(null);
  const [networkNotice, setNetworkNotice] = useState<string | null>(null);
  const [resetNonce, setResetNonce] = useState<number>(0);

  const [incomingCallRecord, setIncomingCallRecord] = useState<CallRecord | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallModalView | null>(null);
  const [remoteCallRecords, setRemoteCallRecords] = useState<CallRecord[]>([]);
  const [syncedCallLogs, setSyncedCallLogs] = useState<CallHistoryEntry[]>([]);
  const [localCallHistory, setLocalCallHistory] = useState<CallHistoryEntry[]>(() =>
    initialBoot.initial.session?.userId
      ? loadLocalCallHistory(initialBoot.initial.session.userId)
      : []
  );

  const transportRef = useRef<MessageTransport | null>(null);
  const callSessionRef = useRef<WebRTCCallSession | null>(null);
  const localDemoCallTimersRef = useRef<number[]>([]);
  const stateRef = useRef(state);
  stateRef.current = state;

  const activeCallRef = useRef(activeCall);
  activeCallRef.current = activeCall;

  const directoryUsersRef = useRef(directoryUsers);
  directoryUsersRef.current = directoryUsers;

  const browserOfflineRef = useRef<boolean>(false);
  const sessionConnectedAtRef = useRef<number>(Date.now());
  const hasInitialThreadsSyncedRef = useRef<boolean>(false);
  const hasRanInitialFirebaseSyncRef = useRef<string | null>(null);
  const mirroredCallIdsRef = useRef<Set<string>>(new Set());
  const previousThreadTimestampsRef = useRef<Map<string, number>>(new Map());
  const notifiedMessageIdsRef = useRef<Set<string>>(new Set());
  const notifiedCallIdsRef = useRef<Set<string>>(new Set());
  const activeIncomingCallIdRef = useRef<string | null>(null);
  const handleSelectThreadRef = useRef<(threadId: string) => void>(() => {});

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

  // Sinkronkan konfigurasi global (allowRegistration & maintenanceMode) dari settings/app_config:
  // gunakan getAppConfigOnce sebelum login agar tidak membuka Listen stream saat belum terautentikasi,
  // lalu berlangganan real-time setelah sesi Firebase aktif.
  useEffect(() => {
    if (!isFirebaseConfigured || isAutostartEnabled()) return;
    if (state.session?.mode === 'simulasi_lokal') return;

    if (!firebaseUid) {
      if (!enterAppRequested) return;
      let active = true;
      void getAppConfigOnce().then((config) => {
        if (active) setAppConfig(config);
      });
      return () => {
        active = false;
      };
    }

    return subscribeAppConfig((config) => {
      setAppConfig(config);
    });
  }, [state.session?.mode, firebaseUid, enterAppRequested]);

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
              contacts: {},
              activeThreadId: null,
            };
          }
          return prev;
        });
        return;
      }

      setFirebaseUid(authResult.session.userId);
      setEnterAppRequested(true);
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

  // Perbarui status kehadiran online/offline pengguna Firebase sesuai preferensi privasi & visibilitas tab.
  useEffect(() => {
    const session = state.session;
    if (!session || session.mode !== 'firebase' || !isFirebaseConfigured) return;

    const showOnline = (state.preferences?.showOnlineStatus ?? true) && !document.hidden;
    void authService.setOnlinePresence(session.userId, showOnline);

    const handleVisibility = () => {
      const allowOnline = stateRef.current.preferences?.showOnlineStatus ?? true;
      void authService.setOnlinePresence(session.userId, allowOnline && !document.hidden);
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
  }, [state.session?.userId, state.session?.mode, state.preferences?.showOnlineStatus]);

  // Inisialisasi channel & izin notifikasi Android/Web saat pengguna aktif login.
  useEffect(() => {
    if (!state.session?.userId || state.profile?.status !== 'active') return;
    void initMessagingNotifications({
      requestPermission: state.preferences?.notificationsAndSound ?? true,
      onOpenThread: (threadId) => {
        handleSelectThreadRef.current(threadId);
      },
    });
  }, [
    state.session?.userId,
    state.profile?.status,
    state.preferences?.notificationsAndSound,
  ]);

  // Berlangganan sinyal panggilan WebRTC masuk secara real-time saat akun aktif di mode Firebase.
  useEffect(() => {
    if (
      state.serverConfig.mode !== 'firebase' ||
      !isFirebaseConfigured ||
      !firebaseUid ||
      state.session?.mode !== 'firebase' ||
      state.profile?.status !== 'active' ||
      (appConfig.maintenanceMode && state.profile?.role !== 'admin')
    ) {
      if (activeIncomingCallIdRef.current) {
        void cancelCallNotification(activeIncomingCallIdRef.current);
        activeIncomingCallIdRef.current = null;
      }
      setIncomingCallRecord(null);
      return;
    }

    return subscribeIncomingCalls(firebaseUid, (calls) => {
      if (activeCallRef.current) return;
      const incoming = calls[0] ?? null;
      setIncomingCallRecord(incoming);

      if (incoming) {
        activeIncomingCallIdRef.current = incoming.id;
        const notificationsEnabled =
          stateRef.current.preferences?.notificationsAndSound ?? true;
        if (notificationsEnabled && !notifiedCallIdsRef.current.has(incoming.id)) {
          notifiedCallIdsRef.current.add(incoming.id);
          void notifyIncomingCall({
            callId: incoming.id,
            callerName: incoming.callerName,
            callType: incoming.callType,
          });
        }
      } else if (activeIncomingCallIdRef.current) {
        void cancelCallNotification(activeIncomingCallIdRef.current);
        activeIncomingCallIdRef.current = null;
      }
    });
  }, [
    state.serverConfig.mode,
    state.session?.mode,
    state.profile?.status,
    state.profile?.role,
    appConfig.maintenanceMode,
    firebaseUid,
  ]);

  // Sinkronkan riwayat panggilan lokal per pengguna & langganan riwayat panggilan Firestore.
  useEffect(() => {
    const uid = state.session?.userId;
    setLocalCallHistory(uid ? loadLocalCallHistory(uid) : []);
  }, [state.session?.userId]);

  useEffect(() => {
    if (
      state.serverConfig.mode !== 'firebase' ||
      !isFirebaseConfigured ||
      !firebaseUid ||
      state.session?.mode !== 'firebase' ||
      state.profile?.status !== 'active'
    ) {
      setRemoteCallRecords([]);
      setSyncedCallLogs([]);
      return;
    }

    const unsubCalls = subscribeCallHistory(firebaseUid, (records) => {
      setRemoteCallRecords(records);
    });
    const unsubCallLogs = subscribeUserCallLogs(
      firebaseUid,
      (logs) => {
        setSyncedCallLogs(logs);
      },
      () => {}
    );
    const unsubSyncSettings = subscribeUserSyncSettings(
      firebaseUid,
      (settings) => {
        if (settings.favoriteCallIds) {
          saveFavoriteCallIds(firebaseUid, settings.favoriteCallIds);
        }
        if (settings.viewedStatusIds) {
          saveViewedStatusIds(firebaseUid, settings.viewedStatusIds);
        }
        if (settings.preferences) {
          const remotePrefs = settings.preferences;
          setState((prev) => {
            const curr = prev.preferences;
            if (
              curr &&
              curr.notificationsAndSound === remotePrefs.notificationsAndSound &&
              curr.showOnlineStatus === remotePrefs.showOnlineStatus &&
              curr.dataSaverMode === remotePrefs.dataSaverMode &&
              (curr.language ?? 'id') === (remotePrefs.language ?? 'id')
            ) {
              return prev;
            }
            return {
              ...prev,
              preferences: remotePrefs,
            };
          });
        }
      },
      () => {}
    );

    return () => {
      unsubCalls();
      unsubCallLogs();
      unsubSyncSettings();
    };
  }, [
    state.serverConfig.mode,
    state.session?.mode,
    state.profile?.status,
    firebaseUid,
  ]);

  // Migrasi idempoten seluruh data lokal yang pernah tersimpan ke Cloud Firestore saat online & terautentikasi.
  useEffect(() => {
    if (
      state.serverConfig.mode !== 'firebase' ||
      !isFirebaseConfigured ||
      !firebaseUid ||
      state.session?.mode !== 'firebase' ||
      state.profile?.status !== 'active' ||
      state.networkState !== 'online'
    ) {
      return;
    }

    if (hasRanInitialFirebaseSyncRef.current === firebaseUid) return;
    hasRanInitialFirebaseSyncRef.current = firebaseUid;

    void syncAllLocalDataToFirebase({
      uid: firebaseUid,
      preferences: stateRef.current.preferences,
      localContacts: stateRef.current.contacts,
    }).catch(() => {});
  }, [
    state.serverConfig.mode,
    state.session?.mode,
    state.profile?.status,
    state.networkState,
    firebaseUid,
  ]);

  // Cerminkan panggilan terminal (/calls) ke /users/{uid}/callLogs agar tersimpan lintas sesi.
  useEffect(() => {
    if (
      state.serverConfig.mode !== 'firebase' ||
      !isFirebaseConfigured ||
      !firebaseUid ||
      state.session?.mode !== 'firebase' ||
      state.profile?.status !== 'active'
    ) {
      return;
    }

    const savedContacts = stateRef.current.contacts ?? {};
    for (const rec of remoteCallRecords) {
      if (
        rec.status !== 'ended' &&
        rec.status !== 'rejected' &&
        rec.status !== 'missed'
      ) {
        continue;
      }
      const mirrorKey = `${rec.id}:${rec.status}:${rec.endedAt ?? 0}`;
      if (mirroredCallIdsRef.current.has(mirrorKey)) continue;
      mirroredCallIdsRef.current.add(mirrorKey);

      const isOutgoing = rec.callerId === firebaseUid;
      const peerId = isOutgoing ? rec.calleeId : rec.callerId;
      const dirPeer = directoryUsersRef.current.find((u) => u.uid === peerId);
      const rawName = isOutgoing ? rec.calleeName : rec.callerName;
      const peerName =
        savedContacts[peerId]?.nickname?.trim() ||
        dirPeer?.displayName ||
        rawName ||
        'Kontak SMessaging';
      const startedAt = rec.createdAt ?? rec.updatedAt ?? Date.now();
      const durationSeconds =
        rec.endedAt &&
        rec.createdAt &&
        rec.endedAt > rec.createdAt &&
        rec.status === 'ended'
          ? Math.max(1, Math.round((rec.endedAt - rec.createdAt) / 1000))
          : undefined;

      void upsertCallLogFirestore(firebaseUid, {
        id: rec.id,
        peerId,
        peerName,
        peerAvatarColor: dirPeer?.avatarColor || pickAvatarColor(peerId),
        peerPhotoUrl:
          dirPeer?.photoURL || (!isOutgoing ? rec.callerPhotoURL : undefined),
        callType: rec.callType,
        direction: isOutgoing ? 'outgoing' : 'incoming',
        status: rec.status,
        startedAt,
        endedAt: rec.endedAt,
        durationSeconds,
        source: 'firebase',
      }).catch(() => {});
    }
  }, [
    remoteCallRecords,
    firebaseUid,
    state.serverConfig.mode,
    state.session?.mode,
    state.profile?.status,
  ]);

  const clearLocalDemoCallTimers = useCallback(() => {
    for (const id of localDemoCallTimersRef.current) {
      window.clearTimeout(id);
    }
    localDemoCallTimersRef.current = [];
  }, []);

  // Bersihkan sesi panggilan WebRTC, mode imersif, & rute audio Android saat komponen dilepas.
  useEffect(() => {
    return () => {
      clearLocalDemoCallTimers();
      callSessionRef.current?.dispose();
      callSessionRef.current = null;
      resetCallAudioRouting();
      setCallImmersiveMode(false);
    };
  }, [clearLocalDemoCallTimers]);

  // Persistensi cache lokal ke localStorage (smessaging_chat_v1) dengan proteksi kuota browser.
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

  const maybeNotifyIncomingMessage = useCallback(
    (params: {
      messageId: string;
      threadId: string;
      senderId: string;
      senderName: string;
      text: string;
      hasAttachment?: boolean;
      timestamp: number;
    }) => {
      const current = stateRef.current;
      const currentUid = current.session?.userId;
      if (!currentUid || params.senderId === currentUid) return;
      if (!(current.preferences?.notificationsAndSound ?? true)) return;
      if (notifiedMessageIdsRef.current.has(params.messageId)) return;

      const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 768;
      const isViewingThread =
        current.activeThreadId === params.threadId &&
        (isDesktop || mobileViewRef.current === 'chat') &&
        !document.hidden;
      if (isViewingThread) return;

      notifiedMessageIdsRef.current.add(params.messageId);
      if (notifiedMessageIdsRef.current.size > 400) {
        const first = notifiedMessageIdsRef.current.values().next().value;
        if (first) notifiedMessageIdsRef.current.delete(first);
      }

      const thread = current.threads.find((t) => t.id === params.threadId);
      void notifyIncomingMessage({
        messageId: params.messageId,
        threadId: params.threadId,
        senderName: params.senderName,
        text: params.text,
        hasAttachment: params.hasAttachment,
        threadTitle: thread?.title,
        isGroup: thread?.type === 'group',
      });
    },
    []
  );

  const handleIncomingMessage = useCallback(
    (incoming: ChatMessage) => {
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

      maybeNotifyIncomingMessage({
        messageId: incoming.id,
        threadId: incoming.threadId,
        senderId: incoming.senderId,
        senderName: incoming.senderName,
        text: incoming.text,
        hasAttachment: Boolean(incoming.attachment),
        timestamp: incoming.timestamp,
      });
    },
    [maybeNotifyIncomingMessage]
  );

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

      for (const msg of remoteMessages) {
        if (msg.timestamp >= sessionConnectedAtRef.current - 5_000) {
          maybeNotifyIncomingMessage({
            messageId: msg.id,
            threadId,
            senderId: msg.senderId,
            senderName: msg.senderName,
            text: msg.text,
            hasAttachment: Boolean(msg.attachment),
            timestamp: msg.timestamp,
          });
        }
      }
    },
    [maybeNotifyIncomingMessage]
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
    const isAdmin = stateRef.current.profile?.role === 'admin';
    setNetworkNotice(
      isAdmin
        ? errorMessage
        : 'Sebagian pesan belum terkirim. Periksa koneksi internet Anda.'
    );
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
        const isAdmin = stateRef.current.profile?.role === 'admin';
        setNetworkNotice(
          notice
            ? isAdmin
              ? notice
              : 'Koneksi sedang menyambungkan ulang. Pesan akan otomatis terkirim saat terhubung.'
            : null
        );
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
        if (!hasInitialThreadsSyncedRef.current) {
          for (const t of remoteThreads) {
            previousThreadTimestampsRef.current.set(t.id, t.lastMessageAt);
          }
          hasInitialThreadsSyncedRef.current = true;
          if (stateRef.current.networkState === 'online') {
            window.setTimeout(() => {
              flushQueuedOutbox();
            }, 0);
          }
        } else {
          const currentUid = stateRef.current.session?.userId;
          const currentContacts = stateRef.current.contacts ?? {};
          for (const t of remoteThreads) {
            const prevTs = previousThreadTimestampsRef.current.get(t.id) ?? 0;
            previousThreadTimestampsRef.current.set(t.id, t.lastMessageAt);
            if (
              t.lastMessageAt > prevTs &&
              t.lastMessageAt >= sessionConnectedAtRef.current - 5_000 &&
              t.lastMessageSenderId &&
              t.lastMessageSenderId !== currentUid &&
              t.unreadCount > 0
            ) {
              const contactNick = currentContacts[t.lastMessageSenderId]?.nickname?.trim();
              const dirSender = directoryUsersRef.current.find(
                (u) => u.uid === t.lastMessageSenderId
              );
              const senderName =
                contactNick ||
                dirSender?.displayName ||
                (t.type === 'private' ? t.title : 'Anggota Grup');
              maybeNotifyIncomingMessage({
                messageId: `thread_${t.id}_${t.lastMessageAt}`,
                threadId: t.id,
                senderId: t.lastMessageSenderId,
                senderName,
                text: t.lastMessageText ?? 'Pesan baru',
                timestamp: t.lastMessageAt,
              });
            }
          }
        }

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
      onContactsSynced: (contacts: Record<string, ContactEntry>) => {
        setState((prev) => ({
          ...prev,
          contacts,
        }));
      },
    };

    sessionConnectedAtRef.current = Date.now();
    hasInitialThreadsSyncedRef.current = false;
    previousThreadTimestampsRef.current.clear();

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
    maybeNotifyIncomingMessage,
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
    setEnterAppRequested(true);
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
  handleSelectThreadRef.current = handleSelectThread;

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
      subtitle: 'Grup SMessaging',
      participantCount: members.length,
      createdBy: currentState.session.userId,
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

  const handleForwardMessage = async (
    target: ForwardTarget,
    sourceMessage: ChatMessage
  ) => {
    const current = stateRef.current;
    if (!current.session || !current.profile) return;

    let targetThreadId: string;
    let targetThread: ChatThread | undefined;

    if (target.kind === 'thread') {
      targetThreadId = target.threadId;
      targetThread = current.threads.find((t) => t.id === targetThreadId);
    } else {
      const existing = current.threads.find(
        (t) =>
          t.type === 'private' &&
          (t.peerUserId === target.peer.uid ||
            t.participantIds?.includes(target.peer.uid))
      );
      if (existing) {
        targetThreadId = existing.id;
        targetThread = existing;
      } else if (current.serverConfig.mode === 'firebase') {
        targetThreadId = await createOrOpenDirectFirestoreThread(
          current.profile,
          target.peer
        );
        targetThread = {
          id: targetThreadId,
          type: 'private',
          title: target.title,
          peerUserId: target.peer.uid,
          participantIds: [current.session.userId, target.peer.uid],
          avatarColor: target.peer.avatarColor,
          isOnline: target.peer.isOnline,
          isTyping: false,
          lastSeenLabel: target.peer.isOnline ? 'Online' : 'Offline',
          unreadCount: 0,
          lastMessageAt: Date.now(),
        };
      } else {
        return;
      }
    }

    const now = Date.now();
    const clientTempId = `fwd_${now}_${Math.random().toString(36).slice(2, 8)}`;
    const initialStatus: MessageStatus =
      current.networkState === 'online' ? 'sending' : 'queued';

    const forwardedMessage: ChatMessage = {
      id: clientTempId,
      clientTempId,
      threadId: targetThreadId,
      senderId: current.session.userId,
      senderName: current.profile.displayName,
      text: sourceMessage.text,
      timestamp: now,
      status: initialStatus,
      ...(sourceMessage.attachment ? { attachment: sourceMessage.attachment } : {}),
    };

    setState((prev) => ({
      ...prev,
      messages: upsertMessageSafely(prev.messages, forwardedMessage),
      threads: prev.threads.map((t) =>
        t.id === targetThreadId
          ? { ...t, lastMessageAt: now, lastMessageText: forwardedMessage.text }
          : t
      ),
    }));

    transportRef.current?.sendMessage(forwardedMessage, targetThread);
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

  const handleUpdatePreferences = (nextPreferences: UserAppPreferences) => {
    setState((prev) => ({
      ...prev,
      preferences: nextPreferences,
    }));

    if (nextPreferences.notificationsAndSound) {
      void initMessagingNotifications({ requestPermission: true });
    }

    const current = stateRef.current;
    if (current.session?.mode === 'firebase' && isFirebaseConfigured) {
      void authService.setOnlinePresence(
        current.session.userId,
        nextPreferences.showOnlineStatus && !document.hidden
      );
      if (current.profile?.status === 'active') {
        void saveUserSyncSettingsFirestore(current.session.userId, {
          preferences: nextPreferences,
        }).catch(() => {});
      }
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

  const cleanupCallState = useCallback(() => {
    clearLocalDemoCallTimers();
    callSessionRef.current?.dispose();
    callSessionRef.current = null;
    resetCallAudioRouting();
    setCallImmersiveMode(false);
    if (activeIncomingCallIdRef.current) {
      void cancelCallNotification(activeIncomingCallIdRef.current);
      activeIncomingCallIdRef.current = null;
    }
    setActiveCall(null);
    setIncomingCallRecord(null);
  }, [clearLocalDemoCallTimers]);

  const handleConfirmResetData = () => {
    transportRef.current?.disconnect();
    cleanupCallState();
    const fresh = chatRepository.resetDataPreserveAuth(
      state.session,
      state.profile,
      state.serverConfig,
      state.preferences
    );
    setState(fresh);
    setSearchQuery('');
    setFilter('all');
    setNetworkNotice(null);
    setConfirmAction(null);
    setNewChatOpen(false);
    setNewContactOpen(false);
    setContactNotice(null);
    setSettingsOpen(false);
    setManageModalFocus(null);
    setDeleteTarget(null);
    setMobileView('list');
    setResetNonce((n) => n + 1);
  };

  const handleConfirmLogout = () => {
    const activeSession = stateRef.current.session;
    transportRef.current?.disconnect();
    transportRef.current = null;
    cleanupCallState();
    void authService.signOutUser(activeSession);
    setShowSplash(false);
    setConfirmAction(null);
    setNewChatOpen(false);
    setNewContactOpen(false);
    setContactNotice(null);
    setSettingsOpen(false);
    setDirectHelpTopic(null);
    setAdminOpen(false);
    setRoadmapOpen(false);
    setManageModalFocus(null);
    setDeleteTarget(null);
    setActiveMainTab('chats');
    setSearchQuery('');
    setFilter('all');
    setNetworkNotice(null);
    setMobileView('list');
    setRemoteCallRecords([]);
    setSyncedCallLogs([]);
    setLocalCallHistory([]);
    hasRanInitialFirebaseSyncRef.current = null;
    mirroredCallIdsRef.current.clear();
    setState((prev) => ({
      ...prev,
      session: null,
      profile: null,
      contacts: {},
    }));
  };

  const handleSaveContactName = async (
    contactUid: string,
    nickname: string,
    originalName?: string,
    phoneNumber?: string
  ) => {
    const current = stateRef.current;
    if (!current.session) return;

    if (current.serverConfig.mode === 'firebase') {
      await upsertFirestoreContact(current.session.userId, {
        contactUid,
        nickname,
        originalName,
        phoneNumber,
      });
    }

    setState((prev) => {
      const nextContacts: Record<string, ContactEntry> = {
        ...(prev.contacts ?? {}),
        [contactUid]: {
          contactUid,
          nickname,
          originalName: originalName ?? prev.contacts?.[contactUid]?.originalName,
          phoneNumber: phoneNumber ?? prev.contacts?.[contactUid]?.phoneNumber,
          updatedAt: new Date().toISOString(),
        },
      };
      return {
        ...prev,
        contacts: nextContacts,
        threads: applyContactNicknamesToThreads(prev.threads, nextContacts),
      };
    });
  };

  const handleResetContactName = async (contactUid: string) => {
    const current = stateRef.current;
    if (!current.session) return;

    if (current.serverConfig.mode === 'firebase') {
      await deleteFirestoreContactEntry(current.session.userId, contactUid);
    }

    setState((prev) => {
      const nextContacts = { ...(prev.contacts ?? {}) };
      delete nextContacts[contactUid];
      return {
        ...prev,
        contacts: nextContacts,
        threads: applyContactNicknamesToThreads(prev.threads, nextContacts),
      };
    });
  };

  const handleAddLocalContactByPhone = async (
    phoneNumber: string,
    nickname?: string
  ): Promise<string | void> => {
    const current = stateRef.current;
    if (!current.session) return;

    const existing = current.threads.find(
      (t) =>
        t.type === 'private' &&
        (t.subtitle === phoneNumber ||
          current.contacts?.[t.peerUserId ?? t.id]?.phoneNumber === phoneNumber)
    );

    const contactKey =
      existing?.peerUserId ?? existing?.id ?? `local_contact_${Date.now()}`;
    const resolvedName = nickname?.trim() || existing?.title || phoneNumber;
    const targetThreadId = existing?.id ?? contactKey;

    setState((prev) => {
      const nextContacts: Record<string, ContactEntry> = {
        ...(prev.contacts ?? {}),
        [contactKey]: {
          contactUid: contactKey,
          nickname: resolvedName,
          originalName: existing?.originalTitle ?? resolvedName,
          phoneNumber,
          updatedAt: new Date().toISOString(),
        },
      };

      let nextThreads = prev.threads;
      if (!existing) {
        const now = Date.now();
        const newThread: ChatThread = {
          id: targetThreadId,
          type: 'private',
          title: resolvedName,
          originalTitle: resolvedName,
          subtitle: phoneNumber,
          peerUserId: contactKey,
          avatarColor: pickAvatarColor(phoneNumber),
          isOnline: true,
          isTyping: false,
          lastSeenLabel: 'Online',
          unreadCount: 0,
          lastMessageAt: now,
        };
        nextThreads = [newThread, ...prev.threads];
      }

      return {
        ...prev,
        contacts: nextContacts,
        threads: applyContactNicknamesToThreads(nextThreads, nextContacts),
      };
    });

    return targetThreadId;
  };

  const handleRequestDeleteContact = (
    contactUid: string,
    displayName: string,
    threadId?: string
  ) => {
    setDeleteTarget({
      kind: 'contact',
      contactUid,
      displayName,
      threadId,
    });
  };

  const handleRequestDeleteGroup = (thread: ChatThread) => {
    const currentProfile = stateRef.current.profile;
    if (
      !currentProfile ||
      !canDeleteGroupThread(thread, {
        uid: currentProfile.id,
        role: currentProfile.role,
        status: currentProfile.status,
      })
    ) {
      setNetworkNotice('Hanya pembuat grup atau Admin aktif yang dapat menghapus grup.');
      return;
    }
    setDeleteTarget({
      kind: 'group',
      thread,
    });
  };

  const handleRenameGroup = async (threadId: string, nextTitle: string) => {
    const current = stateRef.current;
    if (!current.session) return;

    if (current.serverConfig.mode === 'firebase') {
      await renameGroupFirestoreThread(threadId, nextTitle);
    }

    setState((prev) => ({
      ...prev,
      threads: renameGroupThreadSafely(prev.threads, threadId, nextTitle),
    }));
  };

  const handleConfirmDeleteTarget = async () => {
    const target = deleteTarget;
    const current = stateRef.current;
    if (!target || !current.session) {
      setDeleteTarget(null);
      return;
    }

    setDeleteTarget(null);
    setManageModalFocus(null);

    try {
      if (target.kind === 'contact') {
        let deletedThreadIds: string[] = [];
        if (current.serverConfig.mode === 'firebase') {
          deletedThreadIds = await deleteFirestoreContactAndChat(
            current.session.userId,
            target.contactUid,
            target.threadId
          );
        }

        setState((prev) => {
          const nextContacts = { ...(prev.contacts ?? {}) };
          delete nextContacts[target.contactUid];

          const targetIds = new Set(deletedThreadIds);
          if (target.threadId) {
            targetIds.add(target.threadId);
          } else {
            for (const t of prev.threads) {
              if (
                t.type === 'private' &&
                (t.peerUserId === target.contactUid || t.id === target.contactUid)
              ) {
                targetIds.add(t.id);
              }
            }
          }

          let nextThreads = prev.threads;
          let nextMessages = prev.messages;
          let nextActiveId = prev.activeThreadId;
          for (const id of targetIds) {
            const removed = removeThreadAndMessagesSafely(
              nextThreads,
              nextMessages,
              nextActiveId,
              id
            );
            nextThreads = removed.threads;
            nextMessages = removed.messages;
            nextActiveId = removed.activeThreadId;
          }

          return {
            ...prev,
            contacts: nextContacts,
            threads: nextThreads,
            messages: nextMessages,
            activeThreadId: nextActiveId,
          };
        });
        setMobileView('list');
        return;
      }

      if (
        !current.profile ||
        !canDeleteGroupThread(target.thread, {
          uid: current.profile.id,
          role: current.profile.role,
          status: current.profile.status,
        })
      ) {
        setNetworkNotice('Hanya pembuat grup atau Admin aktif yang dapat menghapus grup.');
        return;
      }

      if (current.serverConfig.mode === 'firebase') {
        await deleteFirestoreChatThread(target.thread.id);
      }

      setState((prev) => {
        const removed = removeThreadAndMessagesSafely(
          prev.threads,
          prev.messages,
          prev.activeThreadId,
          target.thread.id
        );
        return {
          ...prev,
          threads: removed.threads,
          messages: removed.messages,
          activeThreadId: removed.activeThreadId,
        };
      });
      setMobileView('list');
    } catch (err) {
      setNetworkNotice(
        err instanceof Error
          ? err.message
          : target.kind === 'group'
            ? 'Gagal menghapus grup.'
            : 'Gagal menghapus kontak.'
      );
    }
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

  const preferences = state.preferences ?? DEFAULT_USER_PREFERENCES;

  const activePeerUser = useMemo(() => {
    if (!activeThread || activeThread.type !== 'private' || !state.session) {
      return null;
    }
    const peerId = activeThread.participantIds?.find((id) => id !== state.session?.userId);
    if (!peerId) return null;
    return directoryUsers.find((u) => u.uid === peerId && u.status === 'active') ?? null;
  }, [activeThread, directoryUsers, state.session]);

  const { canStartCall, callDisabledReason } = useMemo(() => {
    if (!activeThread) {
      return { canStartCall: false, callDisabledReason: undefined };
    }
    if (activeThread.type !== 'private') {
      return {
        canStartCall: false,
        callDisabledReason: 'Panggilan suara & video hanya tersedia untuk obrolan privat 1-on-1',
      };
    }
    if (state.networkState !== 'online') {
      return {
        canStartCall: false,
        callDisabledReason: 'Panggilan tidak tersedia saat perangkat sedang offline',
      };
    }
    if (activeCall || incomingCallRecord) {
      return {
        canStartCall: false,
        callDisabledReason: 'Sedang ada panggilan lain yang berlangsung',
      };
    }
    if (state.serverConfig.mode === 'firebase' && !activePeerUser) {
      return {
        canStartCall: false,
        callDisabledReason: 'Lawan bicara tidak aktif atau belum tersedia untuk panggilan',
      };
    }
    return { canStartCall: true, callDisabledReason: undefined };
  }, [
    activeThread,
    state.networkState,
    state.serverConfig.mode,
    activeCall,
    incomingCallRecord,
    activePeerUser,
  ]);

  const mergedCallHistory = useMemo<CallHistoryEntry[]>(() => {
    const uid = state.session?.userId;
    const savedContacts = state.contacts ?? {};
    const remoteEntries: CallHistoryEntry[] = remoteCallRecords.map((rec) => {
      const isOutgoing = rec.callerId === uid;
      const peerId = isOutgoing ? rec.calleeId : rec.callerId;
      const dirPeer = directoryUsers.find((u) => u.uid === peerId);
      const rawName = isOutgoing ? rec.calleeName : rec.callerName;
      const peerName =
        savedContacts[peerId]?.nickname?.trim() ||
        dirPeer?.displayName ||
        rawName ||
        'Kontak SMessaging';
      const startedAt = rec.createdAt ?? rec.updatedAt ?? Date.now();
      const durationSeconds =
        rec.endedAt && rec.createdAt && rec.endedAt > rec.createdAt && rec.status === 'ended'
          ? Math.max(1, Math.round((rec.endedAt - rec.createdAt) / 1000))
          : undefined;
      return {
        id: rec.id,
        peerId,
        peerName,
        peerAvatarColor: dirPeer?.avatarColor || pickAvatarColor(peerId),
        peerPhotoUrl: dirPeer?.photoURL || (!isOutgoing ? rec.callerPhotoURL : undefined),
        callType: rec.callType,
        direction: isOutgoing ? 'outgoing' : 'incoming',
        status: rec.status,
        startedAt,
        endedAt: rec.endedAt,
        durationSeconds,
        source: 'firebase',
      };
    });

    const seenIds = new Set(remoteEntries.map((r) => r.id));
    const syncedFiltered = syncedCallLogs.filter((item) => {
      if (seenIds.has(item.id)) return false;
      seenIds.add(item.id);
      return true;
    });
    const combined = [
      ...remoteEntries,
      ...syncedFiltered,
      ...localCallHistory.filter((item) => !seenIds.has(item.id)),
    ];
    return combined.sort((a, b) => b.startedAt - a.startedAt).slice(0, 60);
  }, [
    remoteCallRecords,
    syncedCallLogs,
    localCallHistory,
    state.session?.userId,
    state.contacts,
    directoryUsers,
  ]);

  const handleClearLocalCallHistory = useCallback(() => {
    const uid = stateRef.current.session?.userId;
    if (!uid) return;
    clearLocalCallHistory(uid);
    setLocalCallHistory([]);
    if (stateRef.current.serverConfig.mode === 'firebase') {
      setSyncedCallLogs((prev) => prev.filter((item) => item.source !== 'local'));
      void clearLocalSourceCallLogsFirestore(uid).catch(() => {});
    }
  }, []);

  const handleStartCallWithPeer = (target: CallPeerTarget, callType: CallType) => {
    const current = stateRef.current;
    if (!current.session || !current.profile) return;

    if (current.networkState !== 'online') {
      setNetworkNotice('Panggilan tidak tersedia saat perangkat sedang offline.');
      return;
    }
    if (activeCallRef.current || incomingCallRecord) {
      setNetworkNotice('Sedang ada panggilan lain yang berlangsung.');
      return;
    }

    cleanupCallState();

    if (current.serverConfig.mode !== 'firebase') {
      const demoCallId = `demo_call_${Date.now()}`;
      const startedAt = Date.now();
      const defaultSpeaker = callType === 'video';
      configureCallAudioRouting(callType === 'video', defaultSpeaker);

      const updatedLocal = appendLocalCallHistory(current.session.userId, {
        id: demoCallId,
        peerId: target.peerId,
        peerName: target.peerName,
        peerAvatarColor: target.peerAvatarColor,
        peerPhotoUrl: target.peerPhotoUrl,
        callType,
        direction: 'outgoing',
        status: 'ended',
        startedAt,
        source: 'local',
      });
      setLocalCallHistory(updatedLocal);

      setActiveCall({
        mode: 'active',
        callId: demoCallId,
        callType,
        peerName: target.peerName,
        peerPhotoUrl: target.peerPhotoUrl,
        peerAvatarColor: target.peerAvatarColor,
        isOutgoing: true,
        phase: 'ringing',
        localStream: null,
        remoteStream: null,
        remoteStreamRevision: 0,
        isMuted: false,
        isCameraOff: false,
        isSpeakerOn: defaultSpeaker,
        facingMode: 'user',
      });

      const t1 = window.setTimeout(() => {
        setActiveCall((prev) =>
          prev && prev.callId === demoCallId
            ? { ...prev, phase: 'connecting' }
            : prev
        );
      }, 800);
      const t2 = window.setTimeout(() => {
        setActiveCall((prev) =>
          prev && prev.callId === demoCallId
            ? { ...prev, phase: 'connected' }
            : prev
        );
      }, 1500);
      localDemoCallTimersRef.current = [t1, t2];
      return;
    }

    const peerUser =
      target.peerUser ??
      directoryUsersRef.current.find(
        (u) => u.uid === target.peerId && u.status === 'active'
      ) ??
      null;

    if (!peerUser) {
      setNetworkNotice('Lawan bicara tidak aktif atau belum tersedia untuk panggilan.');
      return;
    }

    const callId = createNewCallId();
    const peerName = target.peerName || peerUser.displayName;
    const peerAvatarColor = target.peerAvatarColor || peerUser.avatarColor;
    const peerPhotoUrl = target.peerPhotoUrl || peerUser.photoURL;
    const defaultSpeaker = callType === 'video';

    setActiveCall({
      mode: 'active',
      callId,
      callType,
      peerName,
      peerPhotoUrl,
      peerAvatarColor,
      isOutgoing: true,
      phase: 'ringing',
      localStream: null,
      remoteStream: null,
      remoteStreamRevision: 0,
      isMuted: false,
      isCameraOff: false,
      isSpeakerOn: defaultSpeaker,
      facingMode: 'user',
      isSwitchingCamera: false,
    });

    const session = new WebRTCCallSession({
      callId,
      callType,
      currentUid: current.session.userId,
      dataSaverMode: preferences.dataSaverMode,
      onSnapshotChange: (snap) => {
        setActiveCall((prev) => ({
          mode: 'active',
          callId: snap.callId,
          callType,
          peerName: prev?.peerName ?? peerName,
          peerPhotoUrl: prev?.peerPhotoUrl ?? peerPhotoUrl,
          peerAvatarColor: prev?.peerAvatarColor ?? peerAvatarColor,
          isOutgoing: true,
          phase: snap.phase,
          localStream: snap.localStream,
          remoteStream: snap.remoteStream,
          remoteStreamRevision: snap.remoteStreamRevision,
          isMuted: snap.isMuted,
          isCameraOff: snap.isCameraOff,
          isSpeakerOn: snap.isSpeakerOn,
          facingMode: snap.facingMode,
          isSwitchingCamera: snap.isSwitchingCamera,
          errorMessage: snap.errorMessage,
        }));
      },
    });
    callSessionRef.current = session;

    void session
      .startOutgoing({
        caller: current.profile,
        calleeId: peerUser.uid,
        calleeName: peerName,
      })
      .catch((err) => {
        session.dispose();
        if (callSessionRef.current === session) {
          callSessionRef.current = null;
        }
        setActiveCall((prev) =>
          prev && prev.callId === callId
            ? {
                ...prev,
                phase: 'error',
                errorMessage:
                  err instanceof Error
                    ? err.message
                    : 'Gagal memulai panggilan.',
              }
            : prev
        );
      });
  };

  const handleStartCall = (callType: CallType) => {
    const current = stateRef.current;
    if (
      !activeThread ||
      activeThread.type !== 'private' ||
      !current.session ||
      !current.profile
    ) {
      return;
    }

    const peerId =
      activePeerUser?.uid ??
      activeThread.peerUserId ??
      activeThread.participantIds?.find((id) => id !== current.session?.userId) ??
      activeThread.id;

    handleStartCallWithPeer(
      {
        peerId,
        peerName: activePeerUser?.displayName || activeThread.title,
        peerAvatarColor: activePeerUser?.avatarColor || activeThread.avatarColor,
        peerPhotoUrl: activePeerUser?.photoURL,
        phoneNumber: activePeerUser?.phoneNumber,
        isOnline: activePeerUser?.isOnline ?? activeThread.isOnline,
        threadId: activeThread.id,
        peerUser: activePeerUser ?? undefined,
      },
      callType
    );
  };

  const handleReplyToStatus = async (params: {
    authorId: string;
    authorName: string;
    authorAvatarColor: string;
    statusSummary: string;
    replyText: string;
  }) => {
    const current = stateRef.current;
    if (!current.session || !current.profile) return;

    const existing = current.threads.find(
      (t) =>
        t.type === 'private' &&
        (t.peerUserId === params.authorId ||
          t.participantIds?.includes(params.authorId) ||
          t.id === params.authorId)
    );

    let targetThreadId: string | undefined = existing?.id;
    let targetThread: ChatThread | undefined = existing;

    if (!targetThreadId && current.serverConfig.mode === 'firebase') {
      const dirPeer = directoryUsersRef.current.find(
        (u) => u.uid === params.authorId && u.status === 'active'
      );
      if (dirPeer) {
        targetThreadId = await createOrOpenDirectFirestoreThread(current.profile, dirPeer);
        targetThread = {
          id: targetThreadId,
          type: 'private',
          title: params.authorName,
          peerUserId: dirPeer.uid,
          participantIds: [current.session.userId, dirPeer.uid],
          avatarColor: dirPeer.avatarColor,
          isOnline: dirPeer.isOnline,
          isTyping: false,
          lastSeenLabel: dirPeer.isOnline ? 'Online' : 'Offline',
          unreadCount: 0,
          lastMessageAt: Date.now(),
        };
      }
    } else if (!targetThreadId) {
      const nowTs = Date.now();
      const newThread: ChatThread = {
        id: `thread-status-${nowTs}`,
        type: 'private',
        peerUserId: params.authorId,
        title: params.authorName,
        avatarColor: params.authorAvatarColor || pickAvatarColor(params.authorId),
        isOnline: true,
        isTyping: false,
        lastSeenLabel: 'Online',
        unreadCount: 0,
        lastMessageAt: nowTs,
      };
      targetThreadId = newThread.id;
      targetThread = newThread;
      setState((prev) => ({
        ...prev,
        threads: [newThread, ...prev.threads],
      }));
    }

    if (!targetThreadId) return;

    const nowTs = Date.now();
    const clientTempId = `stat_rep_${nowTs}_${Math.random().toString(36).slice(2, 7)}`;
    const initialStatus: MessageStatus =
      current.networkState === 'online' ? 'sending' : 'queued';
    const messageBody = `[Membalas Status: "${params.statusSummary.slice(0, 60)}"]\n${params.replyText}`;

    const replyMessage: ChatMessage = {
      id: clientTempId,
      clientTempId,
      threadId: targetThreadId,
      senderId: current.session.userId,
      senderName: current.profile.displayName,
      text: messageBody,
      timestamp: nowTs,
      status: initialStatus,
    };

    setState((prev) => ({
      ...prev,
      activeThreadId: targetThreadId,
      messages: upsertMessageSafely(prev.messages, replyMessage),
      threads: prev.threads.map((t) =>
        t.id === targetThreadId
          ? { ...t, lastMessageAt: nowTs, lastMessageText: messageBody, unreadCount: 0 }
          : t
      ),
    }));

    transportRef.current?.sendMessage(replyMessage, targetThread);
  };

  const handleAcceptIncomingCall = () => {
    const incoming = incomingCallRecord;
    const current = stateRef.current;
    if (!incoming || !current.session) return;

    void cancelCallNotification(incoming.id);
    activeIncomingCallIdRef.current = null;
    setIncomingCallRecord(null);
    clearLocalDemoCallTimers();
    callSessionRef.current?.dispose();

    const callId = incoming.id;
    const callType = incoming.callType;
    const defaultSpeaker = callType === 'video';

    setActiveCall({
      mode: 'active',
      callId,
      callType,
      peerName: incoming.callerName,
      peerPhotoUrl: incoming.callerPhotoURL,
      peerAvatarColor: pickAvatarColor(incoming.callerId),
      isOutgoing: false,
      phase: 'connecting',
      localStream: null,
      remoteStream: null,
      remoteStreamRevision: 0,
      isMuted: false,
      isCameraOff: false,
      isSpeakerOn: defaultSpeaker,
      facingMode: 'user',
      isSwitchingCamera: false,
    });

    const session = new WebRTCCallSession({
      callId,
      callType,
      currentUid: current.session.userId,
      dataSaverMode: preferences.dataSaverMode,
      onSnapshotChange: (snap) => {
        setActiveCall((prev) => ({
          mode: 'active',
          callId: snap.callId,
          callType,
          peerName: prev?.peerName ?? incoming.callerName,
          peerPhotoUrl: prev?.peerPhotoUrl ?? incoming.callerPhotoURL,
          peerAvatarColor: prev?.peerAvatarColor ?? pickAvatarColor(incoming.callerId),
          isOutgoing: false,
          phase: snap.phase,
          localStream: snap.localStream,
          remoteStream: snap.remoteStream,
          remoteStreamRevision: snap.remoteStreamRevision,
          isMuted: snap.isMuted,
          isCameraOff: snap.isCameraOff,
          isSpeakerOn: snap.isSpeakerOn,
          facingMode: snap.facingMode,
          isSwitchingCamera: snap.isSwitchingCamera,
          errorMessage: snap.errorMessage,
        }));
      },
    });
    callSessionRef.current = session;

    void session.acceptIncoming(incoming).catch((err) => {
      session.dispose();
      if (callSessionRef.current === session) {
        callSessionRef.current = null;
      }
      setActiveCall((prev) =>
        prev && prev.callId === callId
          ? {
              ...prev,
              phase: 'error',
              errorMessage:
                err instanceof Error
                  ? err.message
                  : 'Gagal menerima panggilan masuk.',
            }
          : prev
      );
    });
  };

  const handleRejectIncomingCall = () => {
    const incoming = incomingCallRecord;
    if (!incoming) return;
    void cancelCallNotification(incoming.id);
    activeIncomingCallIdRef.current = null;
    setIncomingCallRecord(null);
    void rejectIncomingCall(incoming.id);
  };

  const handleEndCall = () => {
    clearLocalDemoCallTimers();
    const session = callSessionRef.current;
    callSessionRef.current = null;
    resetCallAudioRouting();
    setCallImmersiveMode(false);
    if (activeIncomingCallIdRef.current) {
      void cancelCallNotification(activeIncomingCallIdRef.current);
      activeIncomingCallIdRef.current = null;
    }
    setActiveCall(null);
    if (session) {
      void session.endCall().finally(() => {
        session.dispose();
      });
    }
  };

  const handleDismissEndedCall = () => {
    cleanupCallState();
  };

  const handleToggleCallMute = () => {
    if (callSessionRef.current) {
      callSessionRef.current.toggleMute();
      return;
    }
    setActiveCall((prev) => (prev ? { ...prev, isMuted: !prev.isMuted } : prev));
  };

  const handleToggleCallCamera = () => {
    if (callSessionRef.current) {
      callSessionRef.current.toggleCamera();
      return;
    }
    setActiveCall((prev) =>
      prev ? { ...prev, isCameraOff: !prev.isCameraOff } : prev
    );
  };

  const handleToggleCallSpeaker = () => {
    if (callSessionRef.current) {
      callSessionRef.current.toggleSpeaker();
      return;
    }
    setActiveCall((prev) => {
      if (!prev) return prev;
      const nextSpeaker = !prev.isSpeakerOn;
      setCallSpeakerEnabled(nextSpeaker);
      return { ...prev, isSpeakerOn: nextSpeaker };
    });
  };

  const handleSwitchCallCamera = () => {
    if (callSessionRef.current) {
      void callSessionRef.current.switchCamera().catch((err) => {
        setActiveCall((prev) =>
          prev
            ? {
                ...prev,
                errorMessage:
                  err instanceof Error
                    ? err.message
                    : 'Tidak dapat mengganti kamera.',
              }
            : prev
        );
      });
      return;
    }
    setActiveCall((prev) =>
      prev
        ? {
            ...prev,
            facingMode: prev.facingMode === 'user' ? 'environment' : 'user',
          }
        : prev
    );
  };

  const modalCallView: ActiveCallModalView | null = activeCall
    ? activeCall
    : incomingCallRecord
      ? {
          mode: 'incoming',
          callId: incomingCallRecord.id,
          callType: incomingCallRecord.callType,
          peerName: incomingCallRecord.callerName,
          peerPhotoUrl: incomingCallRecord.callerPhotoURL,
          peerAvatarColor: pickAvatarColor(incomingCallRecord.callerId),
          isOutgoing: false,
          phase: 'ringing',
          localStream: null,
          remoteStream: null,
          isMuted: false,
          isCameraOff: false,
          isSpeakerOn: incomingCallRecord.callType === 'video',
          facingMode: 'user',
        }
      : null;

  if (showSplash || ((shouldBypassLanding() || hadStoredFirebaseSession) && !authReady)) {
    return <SplashScreen onComplete={() => setShowSplash(false)} />;
  }

  if (!state.session || !state.profile) {
    if (!enterAppRequested && !shouldBypassLanding()) {
      return <LandingPage onEnterWebApp={() => setEnterAppRequested(true)} />;
    }
    return (
      <AuthGateScreen
        appConfig={appConfig}
        onAuthenticated={handleAuthenticated}
        onBackToLanding={
          !shouldBypassLanding() ? () => setEnterAppRequested(false) : undefined
        }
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
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#F4FAFF] text-[#0A2540]">
      {(state.networkState !== 'online' || networkNotice) && (
        <div
          role="status"
          aria-live="polite"
          className="flex shrink-0 items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900"
        >
          <div className="flex min-w-0 items-center gap-2">
            <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
            <span className="truncate font-medium">
              {networkNotice ??
                (state.networkState === 'offline'
                  ? `Koneksi internet terputus.${queuedCount > 0 ? ` ${queuedCount} pesan menunggu dikirim.` : ''}`
                  : 'Menyambungkan ulang koneksi...')}
            </span>
          </div>
          {networkNotice && (
            <button
              type="button"
              onClick={() => setNetworkNotice(null)}
              aria-label="Tutup pemberitahuan koneksi"
              className="rounded-md p-1 text-amber-700 hover:bg-amber-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {contactNotice && activeMainTab !== 'contacts' && (
        <div
          role="status"
          aria-live="polite"
          className="flex shrink-0 items-center justify-between gap-3 border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-900"
        >
          <div className="flex min-w-0 items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
            <span className="truncate font-medium">{contactNotice}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveMainTab('contacts');
                setMobileView('list');
              }}
              className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
            >
              Lihat Kontak
            </button>
            <button
              type="button"
              onClick={() => setContactNotice(null)}
              aria-label="Tutup pemberitahuan kontak"
              className="rounded-md p-1 text-emerald-700 hover:bg-emerald-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div
          className={`h-full w-full shrink-0 md:block md:w-[340px] lg:w-[380px] ${
            mobileView === 'list' ? 'block sk-screen-enter md:animate-none' : 'hidden'
          }`}
        >
          <ChatSidebar
            activeMainTab={activeMainTab}
            onChangeMainTab={setActiveMainTab}
            profile={state.profile}
            connectionMode={state.serverConfig.mode}
            threads={state.threads}
            messages={state.messages}
            directoryUsers={directoryUsers}
            contacts={state.contacts ?? {}}
            callHistory={mergedCallHistory}
            activeThreadId={state.activeThreadId}
            searchQuery={searchQuery}
            filter={filter}
            pendingCount={adminPendingCount}
            onSelectThread={handleSelectThread}
            onSelectContactPeer={handleCreateDirectFirebase}
            onAddLocalContactByPhone={handleAddLocalContactByPhone}
            onSaveContactName={handleSaveContactName}
            onResetContactName={handleResetContactName}
            onRequestDeleteContact={handleRequestDeleteContact}
            onStartCallWithPeer={handleStartCallWithPeer}
            onClearLocalCallHistory={handleClearLocalCallHistory}
            onReplyToStatus={handleReplyToStatus}
            onChangeSearch={setSearchQuery}
            onChangeFilter={setFilter}
            onOpenNewChat={() => setNewChatOpen(true)}
            onOpenNewContact={() => {
              setContactNotice(null);
              setNewContactOpen(true);
            }}
            contactNotice={contactNotice}
            onDismissContactNotice={() => setContactNotice(null)}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenAdmin={
              state.profile.role === 'admin' ? () => setAdminOpen(true) : undefined
            }
            onOpenHelpTopic={(topic) => setDirectHelpTopic(topic)}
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
            allThreads={state.threads}
            directoryUsers={directoryUsers}
            contacts={state.contacts ?? {}}
            connectionMode={state.serverConfig.mode}
            currentUserId={state.session.userId}
            currentUserStatus={state.profile.status}
            isAdmin={state.profile.role === 'admin'}
            networkState={state.networkState}
            dataSaverMode={preferences.dataSaverMode}
            canStartCall={canStartCall}
            callDisabledReason={callDisabledReason}
            resetVersion={resetNonce}
            onBackMobile={() => setMobileView('list')}
            onStartCall={handleStartCall}
            onOpenThreadManage={(focus) => setManageModalFocus(focus)}
            onRequestDeleteThread={(thread) => {
              if (thread.type === 'group') {
                handleRequestDeleteGroup(thread);
              } else {
                handleRequestDeleteContact(
                  thread.peerUserId ?? thread.id,
                  thread.title,
                  thread.id
                );
              }
            }}
            onSendMessage={handleSendMessage}
            onForwardMessage={handleForwardMessage}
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
        contacts={state.contacts ?? {}}
        localPrivateThreads={state.threads.filter((t) => t.type === 'private')}
        onClose={() => setNewChatOpen(false)}
        onSelectExistingThread={(threadId) => handleSelectThread(threadId)}
        onOpenContactsTab={() => {
          setActiveMainTab('contacts');
          setMobileView('list');
        }}
        onOpenNewContact={() => {
          setContactNotice(null);
          setNewContactOpen(true);
        }}
        onSaveContactName={handleSaveContactName}
        onRequestDeleteContact={handleRequestDeleteContact}
        onCreateDirectFirebase={handleCreateDirectFirebase}
        onCreateGroupFirebase={handleCreateGroupFirebase}
        onCreateChatLocal={handleStartDirectChatLocal}
        onCreateGroupLocal={handleStartGroupChatLocal}
      />

      <NewContactModal
        open={newContactOpen}
        profile={state.profile}
        connectionMode={state.serverConfig.mode}
        contacts={state.contacts ?? {}}
        onClose={() => setNewContactOpen(false)}
        onSaveContactName={handleSaveContactName}
        onAddLocalContactByPhone={handleAddLocalContactByPhone}
        onContactSaved={(message) => {
          setContactNotice(message);
        }}
      />

      <ChatManageModal
        open={manageModalFocus !== null && activeThread !== null}
        thread={activeThread}
        currentUserId={state.session.userId}
        currentUserStatus={state.profile.status}
        isAdmin={state.profile.role === 'admin'}
        contactEntry={
          activeThread && activeThread.type === 'private'
            ? (state.contacts ?? {})[activeThread.peerUserId ?? activeThread.id]
            : undefined
        }
        initialFocus={manageModalFocus ?? 'view'}
        onClose={() => setManageModalFocus(null)}
        onSaveContactName={handleSaveContactName}
        onResetContactName={handleResetContactName}
        onRequestDeleteContact={handleRequestDeleteContact}
        onRenameGroup={handleRenameGroup}
        onRequestDeleteGroup={handleRequestDeleteGroup}
      />

      <ProfileSettingsDrawer
        open={settingsOpen}
        profile={state.profile}
        connectionMode={state.serverConfig.mode}
        preferences={preferences}
        onClose={() => setSettingsOpen(false)}
        onUpdateProfile={handleUpdateProfile}
        onUpdatePreferences={handleUpdatePreferences}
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

      {directHelpTopic && (
        <div className="fixed inset-0 z-50">
          <HelpAndAboutModals
            topic={directHelpTopic}
            profile={state.profile}
            connectionMode={state.serverConfig.mode}
            isEnglish={(preferences.language ?? 'id') === 'en'}
            onSelectTopic={(topic) => setDirectHelpTopic(topic)}
            onClose={() => setDirectHelpTopic(null)}
          />
        </div>
      )}

      <AdminPanel
        open={adminOpen && state.profile.role === 'admin'}
        profile={state.profile}
        connectionMode={state.serverConfig.mode}
        networkState={state.networkState}
        serverConfig={state.serverConfig}
        appConfig={appConfig}
        demoUsers={demoAdminUsers}
        onDemoUpdateUser={handleDemoUpdateUser}
        onDemoUpdateConfig={setAppConfig}
        onUpdateServerConfig={handleUpdateServerConfig}
        onChangeNetworkState={handleChangeNetworkState}
        onOpenRoadmap={() => setRoadmapOpen(true)}
        onClose={() => setAdminOpen(false)}
      />

      <ServerRoadmapModal
        open={roadmapOpen && state.profile.role === 'admin'}
        onClose={() => setRoadmapOpen(false)}
      />

      <CallModal
        call={modalCallView}
        soundEnabled={preferences.notificationsAndSound}
        onAcceptIncoming={handleAcceptIncomingCall}
        onRejectIncoming={handleRejectIncomingCall}
        onEndCall={handleEndCall}
        onDismissEnded={handleDismissEndedCall}
        onToggleMute={handleToggleCallMute}
        onToggleCamera={handleToggleCallCamera}
        onToggleSpeaker={handleToggleCallSpeaker}
        onSwitchCamera={handleSwitchCallCamera}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title={
          deleteTarget?.kind === 'group'
            ? `Hapus Grup "${deleteTarget.thread.title}"?`
            : `Hapus Kontak "${deleteTarget?.displayName ?? ''}"?`
        }
        description={
          deleteTarget?.kind === 'group'
            ? 'Grup ini beserta seluruh pesan dan riwayat obrolan di dalamnya akan dihapus permanen.'
            : 'Kontak ini beserta obrolan langsungnya akan dihapus dari daftar kontak dan percakapan Anda.'
        }
        confirmLabel={deleteTarget?.kind === 'group' ? 'Ya, Hapus Grup' : 'Ya, Hapus Kontak'}
        tone="danger"
        onConfirm={() => void handleConfirmDeleteTarget()}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={confirmAction === 'reset'}
        title="Reset Cache Percakapan Lokal?"
        description="Cache pesan lokal akan dikembalikan ke data awal SMessaging. Profil dan sesi akun Anda tetap aktif."
        confirmLabel="Ya, Reset Cache"
        tone="primary"
        onConfirm={handleConfirmResetData}
        onCancel={() => setConfirmAction(null)}
      />

      <ConfirmDialog
        open={confirmAction === 'logout'}
        title="Keluar dari Akun SMessaging?"
        description="Sesi autentikasi saat ini akan diakhiri dan sambungan real-time akan diputus. Anda dapat masuk kembali kapan saja."
        confirmLabel="Keluar Akun"
        tone="danger"
        onConfirm={handleConfirmLogout}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}

import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { BellRing, CheckCircle2, WifiOff, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminOperatorPage } from './components/AdminOperatorPage';
import { AuthGateScreen } from './components/AuthGateScreen';
import { CallModal, type ActiveCallModalView } from './components/CallModal';
import type { CallPeerTarget } from './components/CallsView';
import { ChatManageModal } from './components/ChatManageModal';
import { ChatRoomView } from './components/ChatRoomView';
import { ChatSidebar, type MainNavTab } from './components/ChatSidebar';
import type { ComposerPrefillDraft } from './components/MessageComposer';
import { ConfirmDialog } from './components/ConfirmDialog';
import { HelpAndAboutModals, type HelpAboutModalTopic } from './components/HelpAndAboutModals';
import { IncomingShareModal } from './components/IncomingShareModal';
import { LandingPage } from './components/LandingPage';
import { NewContactModal } from './components/NewContactModal';
import { NewDirectChatModal } from './components/NewDirectChatModal';
import { PendingApprovalScreen } from './components/PendingApprovalScreen';
import { ProfileSettingsDrawer } from './components/ProfileSettingsDrawer';
import type { ForwardTarget } from './components/ShareMessageModal';
import { SplashScreen } from './components/SplashScreen';
import {
  StatusViewerModal,
  type GroupedStatusFeed,
} from './components/StatusViewerModal';
import { auth, isFirebaseConfigured, testFirestoreConnection } from './lib/firebase';
import {
  DEFAULT_APP_CONFIG,
  getAppConfigOnce,
  subscribeAppConfig,
} from './services/adminService';
import {
  admobService,
  shouldShowGlobalBanner,
  shouldShowHomeBanner,
  shouldShowUpdatesNativeAd,
  type AdMobPlacementContext,
} from './services/admobService';
import {
  configureCallAudioRouting,
  resetCallAudioRouting,
  setAndroidBackgroundKeepAlive,
  setCallImmersiveMode,
  setCallSpeakerEnabled,
} from './services/androidAudioBridge';
import {
  ANDROID_SHARE_EVENT_NAME,
  clearPendingShare,
  getPendingShare,
  installPendingShareGetter,
  normalizeIncomingSharePayload,
  type IncomingSharePayload,
} from './services/androidShareBridge';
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
  getNotificationPermissionState,
  initMessagingNotifications,
  notifyIncomingCall,
  notifyIncomingMessage,
  parseNotificationLaunchParams,
  requestNotificationAndSoundPermission,
  type NotificationPermissionState,
} from './services/notificationService';
import {
  prepareOutgoingCallAudioContext,
  startOutgoingRingbackTone,
  stopOutgoingRingbackTone,
  suspendSynthesizedCallAudio,
  unlockNotificationAudio,
} from './services/notificationSound';
import { syncWebPushToken } from './services/pushRegistrationService';
import { registerAndroidFcmPush } from './services/pushTokenService';
import {
  clearLocalSourceCallLogsFirestore,
  deleteFirestoreStatus,
  fetchActiveFirestoreStatusById,
  saveUserSyncSettingsFirestore,
  subscribeUserCallLogs,
  subscribeUserSyncSettings,
  syncAllLocalDataToFirebase,
  upsertCallLogFirestore,
} from './services/firebaseSyncService';
import {
  createGroupFirestoreThread,
  createOrOpenDirectFirestoreThread,
  createOrOpenSliveDestinationThread,
  deleteFirestoreChatThread,
  deleteFirestoreContactAndChat,
  deleteFirestoreContactEntry,
  renameGroupFirestoreThread,
  updateFirestoreMessageLinkPreview,
  upsertFirestoreContact,
  type FirestoreUserDirectoryEntry,
} from './services/firestoreChatService';
import {
  clearPendingAttachmentFile,
  getPendingAttachmentFile,
  registerPendingAttachmentFile,
  uploadAttachmentFileToStorage,
} from './services/attachmentUploadService';
import {
  ENCRYPTED_THREAD_PREVIEW_TEXT,
  hasWebCryptoE2eeSupport,
  isValidE2eePublicKey,
} from './services/e2eeService';
import {
  getCachedLinkPreview,
  resolveLinkPreview,
} from './services/linkPreviewService';
import {
  FirestoreTransport,
  LocalSimulatedTransport,
  type MessageTransport,
} from './services/messageTransport';
import {
  appendLocalCallHistory,
  clearLocalCallHistory,
  loadActiveUserStatuses,
  loadLocalCallHistory,
  loadViewedStatusIds,
  saveFavoriteCallIds,
  saveUserStatuses,
  saveViewedStatusIds,
} from './storage/callsAndStatusRepository';
import { chatRepository, DEFAULT_USER_PREFERENCES } from './storage/chatRepository';
import type { PreparedMessageAttachmentResult } from './utils/imageAttachment';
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
  MessageStatusReply,
  NetworkState,
  PersistedMessagingState,
  ThreadFilter,
  UserAppPreferences,
  UserProfile,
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
import {
  isAdminOperatorWindow,
  shouldBypassLandingForCurrentWindow,
} from './config/hostRouting';
import { extractPrimaryUrlFromText, sanitizeOutgoingMessageText } from './utils/messageText';
import {
  syncDeviceContacts,
  type PhoneContactsSyncResult,
} from './services/phoneContactsService';
import {
  captureSliveIntentFromWindow,
  clearPendingSliveIntent,
  findSliveTargetMatch,
  readPendingSliveIntent,
  type PendingSliveIntent,
} from './utils/sliveIntent';
import { normalizePhoneNumber } from './utils/phoneUtils';
import {
  BACK_EXIT_CONFIRM_WINDOW_MS,
  consumeTopBackOverlay,
  hasRegisteredBackOverlay,
  resolveBackNavigationDecision,
} from './utils/androidBackHandler';
import {
  getStoredUiLanguage,
  getTranslation,
  setStoredUiLanguage,
  type UiLanguage,
} from './i18n/translations';
import { LanguageProvider } from './i18n/LanguageContext';
import { AppUpdateBanner } from './components/AppUpdateBanner';
import {
  findRememberedActiveStatus,
  rememberActiveStatusItem,
} from './utils/statusReplyUtils';
import { pickAvatarColor } from './utils/validation';

type MobileView = 'list' | 'chat';

function shouldBypassLanding(): boolean {
  return shouldBypassLandingForCurrentWindow();
}

function createInitialState(
  preloaded?: PersistedMessagingState
): PersistedMessagingState {
  const loaded = preloaded ?? chatRepository.loadState();

  try {
    if (isFirebaseConfigured) {
      const isLegacyOrNonFirebaseSession =
        loaded.session?.mode !== 'firebase' ||
        loaded.session?.token === 'sk_autostart_demo_token' ||
        loaded.session?.userId === 'usr_demo_sk' ||
        loaded.profile?.id === 'usr_demo_sk' ||
        !auth?.currentUser;

      if (isLegacyOrNonFirebaseSession) {
        return {
          ...loaded,
          session: null,
          profile: null,
          threads: [],
          messages: [],
          contacts: {},
          activeThreadId: null,
          serverConfig: { ...loaded.serverConfig, mode: 'firebase' },
        };
      }

      if (loaded.serverConfig.mode !== 'firebase') {
        return {
          ...loaded,
          serverConfig: { ...loaded.serverConfig, mode: 'firebase' },
        };
      }
    }
  } catch {
    // Abaikan jika URLSearchParams tidak tersedia.
  }

  return loaded;
}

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
  const [adminRouteActive, setAdminRouteActive] = useState<boolean>(() =>
    isAdminOperatorWindow()
  );
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [enterAppRequested, setEnterAppRequested] = useState<boolean>(
    () =>
      isAdminOperatorWindow() ||
      shouldBypassLanding() ||
      Boolean(readPendingSliveIntent()) ||
      Boolean(getPendingShare()) ||
      hadStoredFirebaseSession ||
      initialBoot.hasActiveStoredSession
  );
  const [showSplash, setShowSplash] = useState<boolean>(
    () =>
      !isAdminOperatorWindow() &&
      (shouldBypassLanding() ||
        Boolean(readPendingSliveIntent()) ||
        Boolean(getPendingShare()) ||
        hadStoredFirebaseSession ||
        initialBoot.hasActiveStoredSession)
  );
  const [authReady, setAuthReady] = useState<boolean>(
    () => !isFirebaseConfigured || Boolean(auth?.currentUser)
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

  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [drawerMode, setDrawerMode] = useState<'profile' | 'settings'>('settings');
  const [directHelpTopic, setDirectHelpTopic] = useState<HelpAboutModalTopic>(null);
  const [quotedViewerFeed, setQuotedViewerFeed] = useState<{
    feed: GroupedStatusFeed;
    initialIndex: number;
  } | null>(null);
  const [newChatOpen, setNewChatOpen] = useState<boolean>(false);
  const [newContactOpen, setNewContactOpen] = useState<boolean>(false);
  const [contactNotice, setContactNotice] = useState<string | null>(null);
  const [isSyncingPhoneContacts, setIsSyncingPhoneContacts] = useState<boolean>(false);
  const [manageModalFocus, setManageModalFocus] = useState<'edit' | 'view' | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'contact'; contactUid: string; displayName: string; threadId?: string }
    | { kind: 'group'; thread: ChatThread }
    | null
  >(null);
  const [confirmAction, setConfirmAction] = useState<'reset' | 'logout' | null>(null);
  const [networkNotice, setNetworkNotice] = useState<string | null>(null);
  const [resetNonce, setResetNonce] = useState<number>(0);
  const [backExitToastVisible, setBackExitToastVisible] = useState<boolean>(false);
  const [uiLanguage, setUiLanguage] = useState<UiLanguage>(() => getStoredUiLanguage());

  const [incomingCallRecord, setIncomingCallRecord] = useState<CallRecord | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallModalView | null>(null);
  const [notifPermission, setNotifPermission] =
    useState<NotificationPermissionState>('granted');
  const [notifBannerDismissed, setNotifBannerDismissed] = useState<boolean>(false);
  const [remoteCallRecords, setRemoteCallRecords] = useState<CallRecord[]>([]);
  const [syncedCallLogs, setSyncedCallLogs] = useState<CallHistoryEntry[]>([]);
  const [localCallHistory, setLocalCallHistory] = useState<CallHistoryEntry[]>(() =>
    initialBoot.initial.session?.userId
      ? loadLocalCallHistory(initialBoot.initial.session.userId)
      : []
  );
  const [keyboardViewportHeight, setKeyboardViewportHeight] = useState<number | null>(null);
  const [pendingSliveIntent, setPendingSliveIntent] = useState<PendingSliveIntent | null>(
    () => readPendingSliveIntent()
  );
  const [slivePrefillDraft, setSlivePrefillDraft] = useState<ComposerPrefillDraft | null>(
    null
  );
  const [sliveSyncReady, setSliveSyncReady] = useState<boolean>(false);
  const [incomingSharePayload, setIncomingSharePayload] =
    useState<IncomingSharePayload | null>(null);

  const transportRef = useRef<MessageTransport | null>(null);
  const callSessionRef = useRef<WebRTCCallSession | null>(null);
  const localDemoCallTimersRef = useRef<number[]>([]);
  const stateRef = useRef(state);
  stateRef.current = state;

  const activeCallRef = useRef(activeCall);
  activeCallRef.current = activeCall;

  const incomingCallRecordRef = useRef(incomingCallRecord);
  incomingCallRecordRef.current = incomingCallRecord;

  const directoryUsersRef = useRef(directoryUsers);
  directoryUsersRef.current = directoryUsers;

  const browserOfflineRef = useRef<boolean>(false);
  const sessionConnectedAtRef = useRef<number>(Date.now());
  const hasInitialThreadsSyncedRef = useRef<boolean>(false);
  const sliveThreadsSyncedRef = useRef<boolean>(false);
  const sliveDirectorySyncedRef = useRef<boolean>(false);
  const sliveProcessingRef = useRef<boolean>(false);
  const hasRanInitialFirebaseSyncRef = useRef<string | null>(null);
  const mirroredCallIdsRef = useRef<Set<string>>(new Set());
  const previousThreadTimestampsRef = useRef<Map<string, number>>(new Map());
  const seenThreadMessageIdsRef = useRef<Map<string, Set<string>>>(new Map());
  const recentThreadNotifyAtRef = useRef<Map<string, number>>(new Map());
  const notifiedMessageIdsRef = useRef<Set<string>>(new Set());
  const notifiedCallIdsRef = useRef<Set<string>>(new Set());
  const activeIncomingCallIdRef = useRef<string | null>(null);
  const pendingLaunchThreadIdRef = useRef<string | null>(null);
  const pendingCallActionRef = useRef<{
    callId: string;
    action: 'accept' | 'reject' | 'open';
  } | null>(null);
  const handleSelectThreadRef = useRef<(threadId: string) => void>(() => {});
  const handleAcceptIncomingCallRef = useRef<(override?: CallRecord | null) => void>(() => {});
  const handleRejectIncomingCallRef = useRef<(override?: CallRecord | null) => void>(() => {});

  const uploadingTempIdsRef = useRef<Set<string>>(new Set());

  const activeUiLanguage: UiLanguage =
    state.session && state.preferences?.language
      ? state.preferences.language
      : uiLanguage;
  const activeUiLanguageRef = useRef<UiLanguage>(activeUiLanguage);
  activeUiLanguageRef.current = activeUiLanguage;

  const tApp = useMemo(() => getTranslation(activeUiLanguage).app, [activeUiLanguage]);

  useEffect(() => {
    setStoredUiLanguage(activeUiLanguage);
  }, [activeUiLanguage]);

  // Pantau rute /admin dan ukuran viewport agar banner AdMob serta Portal Operator selalu selaras.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncWindowState = () => {
      setAdminRouteActive(isAdminOperatorWindow());
      setIsDesktopViewport(window.innerWidth >= 768);
    };
    window.addEventListener('popstate', syncWindowState);
    window.addEventListener('resize', syncWindowState);
    return () => {
      window.removeEventListener('popstate', syncWindowState);
      window.removeEventListener('resize', syncWindowState);
    };
  }, []);

  // Tangkap parameter deep-link SLive (?to=...&text=...&source=slive) saat aplikasi pertama dimuat.
  useEffect(() => {
    const captured = captureSliveIntentFromWindow();
    if (captured) {
      setPendingSliveIntent(captured);
      setEnterAppRequested(true);
    }
  }, []);

  const startAttachmentUploadAndSend = useCallback(
    async (message: ChatMessage, file: File, targetThread?: ChatThread) => {
      const current = stateRef.current;
      if (!message.attachment) return;

      if (current.networkState !== 'online' || !current.session) {
        setState((prev) => ({
          ...prev,
          messages: prev.messages.map((m) =>
            m.clientTempId === message.clientTempId
              ? {
                  ...m,
                  status: 'queued',
                  uploadProgress: undefined,
                  uploadError: getTranslation(activeUiLanguageRef.current).app.queuedNeedInternet,
                }
              : m
          ),
        }));
        return;
      }

      if (uploadingTempIdsRef.current.has(message.clientTempId)) {
        return;
      }
      uploadingTempIdsRef.current.add(message.clientTempId);

      setState((prev) => ({
        ...prev,
        messages: prev.messages.map((m) =>
          m.clientTempId === message.clientTempId
            ? { ...m, status: 'sending', uploadProgress: 1, uploadError: undefined }
            : m
        ),
      }));

      try {
        let uploadResult: { downloadUrl: string; storagePath?: string };
        if (current.serverConfig.mode !== 'firebase') {
          const objectUrl = URL.createObjectURL(file);
          uploadResult = { downloadUrl: objectUrl };
        } else {
          uploadResult = await uploadAttachmentFileToStorage({
            chatId: message.threadId,
            senderId: message.senderId,
            clientTempId: message.clientTempId,
            file,
            fileName: message.attachment.fileName,
            mimeType: message.attachment.mimeType,
            onProgress: (percent) => {
              setState((prev) => ({
                ...prev,
                messages: prev.messages.map((m) =>
                  m.clientTempId === message.clientTempId
                    ? { ...m, uploadProgress: percent }
                    : m
                ),
              }));
            },
          });
        }

        clearPendingAttachmentFile(message.clientTempId);

        const latestBeforeSend =
          stateRef.current.messages.find(
            (m) => m.clientTempId === message.clientTempId
          ) ?? message;

        const updatedAttachment: MessageAttachment = {
          ...(latestBeforeSend.attachment ?? message.attachment),
          dataUrl: '',
          downloadUrl: uploadResult.downloadUrl,
          ...(uploadResult.storagePath ? { storagePath: uploadResult.storagePath } : {}),
        };

        const readyMessage: ChatMessage = {
          ...latestBeforeSend,
          attachment: updatedAttachment,
          uploadProgress: undefined,
          uploadError: undefined,
          status: stateRef.current.networkState === 'online' ? 'sending' : 'queued',
        };

        setState((prev) => ({
          ...prev,
          messages: prev.messages.map((m) =>
            m.clientTempId === message.clientTempId ? readyMessage : m
          ),
        }));

        transportRef.current?.sendMessage(readyMessage, targetThread);
      } catch (err) {
        const errText =
          err instanceof Error && err.message
            ? err.message
            : getTranslation(activeUiLanguageRef.current).app.uploadFailedNotice;
        setState((prev) => ({
          ...prev,
          messages: prev.messages.map((m) =>
            m.clientTempId === message.clientTempId
              ? {
                  ...m,
                  status: 'queued',
                  uploadProgress: undefined,
                  uploadError: errText,
                }
              : m
          ),
        }));
      } finally {
        uploadingTempIdsRef.current.delete(message.clientTempId);
      }
    },
    []
  );

  const flushQueuedOutbox = useCallback(() => {
    const transport = transportRef.current;
    const current = stateRef.current;
    if (!transport || !current.session || current.networkState !== 'online') return;
    const queued = getQueuedOutboxMessages(current.messages, current.session.userId);
    for (const msg of queued) {
      const thread = current.threads.find((t) => t.id === msg.threadId);
      if (
        msg.attachment?.kind === 'file' &&
        !msg.attachment.dataUrl &&
        !msg.attachment.downloadUrl
      ) {
        const pendingFile = getPendingAttachmentFile(msg.clientTempId);
        if (pendingFile) {
          void startAttachmentUploadAndSend(msg, pendingFile, thread);
        } else {
          setState((prev) => ({
            ...prev,
            messages: prev.messages.map((item) =>
              item.clientTempId === msg.clientTempId && !item.uploadError
                ? {
                    ...item,
                    uploadError: getTranslation(activeUiLanguageRef.current).app.reselectFileNotice,
                  }
                : item
            ),
          }));
        }
        continue;
      }
      transport.sendMessage(msg, thread);
    }
  }, [startAttachmentUploadAndSend]);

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
    if (!isFirebaseConfigured) return;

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
  }, [firebaseUid, enterAppRequested]);

  // Sinkronkan status sesi Firebase Auth secara real-time (onAuthStateChanged).
  useEffect(() => {
    if (!isFirebaseConfigured) return;
    return authService.subscribeFirebaseAuth((authResult) => {
      setAuthReady(true);
      if (!authResult) {
        setFirebaseUid(null);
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
    });
  }, [firebaseUid, state.session?.mode]);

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

  // Jaga tinggi shell aplikasi tetap pas di atas keyboard virtual & cegah halaman terdorong ke atas (khusus layar chat aktif, bukan /admin).
  useEffect(() => {
    const maintenanceLocked = Boolean(
      appConfig.maintenanceMode && state.profile?.role !== 'admin'
    );
    if (
      typeof window === 'undefined' ||
      adminRouteActive ||
      maintenanceLocked ||
      !state.session ||
      state.profile?.status !== 'active'
    ) {
      setKeyboardViewportHeight(null);
      return;
    }

    let rafId: number | null = null;
    const syncViewportMetrics = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (window.scrollY !== 0 || window.scrollX !== 0) {
          window.scrollTo(0, 0);
        }
        const vv = window.visualViewport;
        if (!vv) {
          setKeyboardViewportHeight(null);
          return;
        }
        if (vv.height < window.innerHeight - 60) {
          setKeyboardViewportHeight(Math.max(260, Math.round(vv.height)));
        } else {
          setKeyboardViewportHeight(null);
        }
      });
    };

    const handleWindowScroll = () => {
      if (window.scrollY !== 0 || window.scrollX !== 0) {
        window.scrollTo(0, 0);
      }
    };

    syncViewportMetrics();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncViewportMetrics);
    vv?.addEventListener('scroll', syncViewportMetrics);
    window.addEventListener('resize', syncViewportMetrics);
    window.addEventListener('scroll', handleWindowScroll, { passive: true });
    window.addEventListener('focusin', syncViewportMetrics);
    window.addEventListener('focusout', syncViewportMetrics);

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      vv?.removeEventListener('resize', syncViewportMetrics);
      vv?.removeEventListener('scroll', syncViewportMetrics);
      window.removeEventListener('resize', syncViewportMetrics);
      window.removeEventListener('scroll', handleWindowScroll);
      window.removeEventListener('focusin', syncViewportMetrics);
      window.removeEventListener('focusout', syncViewportMetrics);
    };
  }, [
    adminRouteActive,
    appConfig.maintenanceMode,
    state.session,
    state.profile?.role,
    state.profile?.status,
  ]);

  // Dengarkan Share Target Android (smessaging:share-received & window.__getPendingShare())
  useEffect(() => {
    installPendingShareGetter();

    const handleShareReceived = (event: Event) => {
      const customEvent = event as CustomEvent<unknown>;
      const normalized = normalizeIncomingSharePayload(customEvent.detail);
      if (!normalized) return;
      if (typeof window !== 'undefined') {
        window.__pendingSharePayload = normalized;
      }
      setEnterAppRequested(true);
      const current = stateRef.current;
      if (current.session?.userId && current.profile?.status === 'active') {
        setIncomingSharePayload(normalized);
      }
    };

    window.addEventListener(ANDROID_SHARE_EVENT_NAME, handleShareReceived);
    return () => {
      window.removeEventListener(ANDROID_SHARE_EVENT_NAME, handleShareReceived);
    };
  }, []);

  useEffect(() => {
    const uid = state.session?.userId;
    if (!uid || state.profile?.status !== 'active') {
      return;
    }
    const pending = getPendingShare();
    if (pending) {
      setIncomingSharePayload(pending);
    }
  }, [state.session?.userId, state.profile?.status]);

  // Inisialisasi channel, aksi klik notifikasi, layanan latar belakang Android, & sinkronisasi izin notifikasi.
  useEffect(() => {
    const uid = state.session?.userId;
    if (!uid || state.profile?.status !== 'active') {
      setAndroidBackgroundKeepAlive(false);
      return;
    }

    const notificationsEnabled = state.preferences?.notificationsAndSound ?? true;
    setAndroidBackgroundKeepAlive(notificationsEnabled);

    if (typeof window !== 'undefined') {
      const launch = parseNotificationLaunchParams(window.location.search);
      if (launch.threadId) {
        pendingLaunchThreadIdRef.current = launch.threadId;
      }
      if (launch.callId) {
        pendingCallActionRef.current = {
          callId: launch.callId,
          action: launch.callAction ?? 'open',
        };
      }
      if (launch.threadId || launch.callId) {
        try {
          const url = new URL(window.location.href);
          url.searchParams.delete('threadId');
          url.searchParams.delete('callId');
          url.searchParams.delete('callAction');
          window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
        } catch {
          // Abaikan jika history API dibatasi.
        }
      }
    }

    const fcmUid =
      stateRef.current.session?.mode === 'firebase'
        ? stateRef.current.profile?.id || stateRef.current.session.userId
        : '';
    if (fcmUid) {
      void registerAndroidFcmPush({
        uid: fcmUid,
        onOpenThread: (tid: string) => {
          if (stateRef.current.threads.some((x) => x.id === tid)) {
            handleSelectThreadRef.current(tid);
          } else {
            pendingLaunchThreadIdRef.current = tid;
          }
        },
      });
    }

    void initMessagingNotifications({
      requestPermission: notificationsEnabled,
      onOpenThread: (threadId) => {
        if (stateRef.current.threads.some((t) => t.id === threadId)) {
          handleSelectThreadRef.current(threadId);
        } else {
          pendingLaunchThreadIdRef.current = threadId;
        }
      },
      onCallNotificationAction: ({ callId, action }) => {
        const currentIncoming = incomingCallRecordRef.current;
        if (currentIncoming && currentIncoming.id === callId) {
          if (action === 'accept') {
            handleAcceptIncomingCallRef.current(currentIncoming);
          } else if (action === 'reject') {
            handleRejectIncomingCallRef.current(currentIncoming);
          }
          return;
        }
        pendingCallActionRef.current = { callId, action };
      },
    });

    const syncPermissionAndPush = () => {
      void getNotificationPermissionState().then((perm) => {
        setNotifPermission(perm);
        if (perm === 'granted' && notificationsEnabled) {
          void syncWebPushToken(uid);
        }
      });
    };

    syncPermissionAndPush();

    const handleVisibilityRefresh = () => {
      if (document.hidden) return;
      syncPermissionAndPush();
      const current = stateRef.current;
      const isDesktop = window.innerWidth >= 768;
      const openThreadId = current.activeThreadId;
      if (openThreadId && (isDesktop || mobileViewRef.current === 'chat')) {
        const unreadIds = current.messages
          .filter(
            (m) =>
              m.threadId === openThreadId &&
              m.senderId !== current.session?.userId &&
              m.status !== 'read'
          )
          .map((m) => m.id);
        if (unreadIds.length > 0) {
          transportRef.current?.markThreadRead?.(openThreadId, unreadIds);
          setState((prev) => ({
            ...prev,
            threads: prev.threads.map((t) =>
              t.id === openThreadId ? { ...t, unreadCount: 0 } : t
            ),
            messages: prev.messages.map((m) =>
              m.threadId === openThreadId &&
              m.senderId !== current.session?.userId &&
              m.status !== 'read'
                ? { ...m, status: 'read' }
                : m
            ),
          }));
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityRefresh);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityRefresh);
    };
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
        const pendingAction = pendingCallActionRef.current;
        if (pendingAction && pendingAction.callId === incoming.id) {
          pendingCallActionRef.current = null;
          if (pendingAction.action === 'accept') {
            handleAcceptIncomingCallRef.current(incoming);
            return;
          }
          if (pendingAction.action === 'reject') {
            handleRejectIncomingCallRef.current(incoming);
            return;
          }
        }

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
          const nextRemoteLang: UiLanguage = remotePrefs.language === 'en' ? 'en' : 'id';
          setStoredUiLanguage(nextRemoteLang);
          setUiLanguage(nextRemoteLang);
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
        getTranslation(activeUiLanguageRef.current).common.smessagingContact;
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
      setNetworkNotice(getTranslation(activeUiLanguageRef.current).app.quotaExceededNotice);
    }
  }, [state]);

  const handleMessageStatusChange = useCallback(
    (clientTempId: string, nextStatus: MessageStatus, serverId?: string) => {
      const matched = stateRef.current.messages.find(
        (m) => m.clientTempId === clientTempId
      );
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
            uploadProgress: undefined,
            uploadError: undefined,
          };
        });
        return changed ? { ...prev, messages: nextMessages } : prev;
      });

      const matchedThread = matched
        ? stateRef.current.threads.find((t) => t.id === matched.threadId)
        : undefined;
      const matchedPeerId =
        matchedThread?.type === 'private'
          ? matchedThread.peerUserId ??
            matchedThread.participantIds?.find(
              (id) => id !== stateRef.current.session?.userId
            )
          : undefined;
      const matchedPeerHasE2ee = Boolean(
        matchedPeerId &&
          matchedPeerId !== stateRef.current.session?.userId &&
          hasWebCryptoE2eeSupport() &&
          isValidE2eePublicKey(
            directoryUsersRef.current.find((u) => u.uid === matchedPeerId)?.e2eePublicKey
          )
      );

      if (
        serverId &&
        matched?.linkPreview &&
        !matched?.e2ee &&
        !matchedPeerHasE2ee &&
        stateRef.current.serverConfig.mode === 'firebase'
      ) {
        void updateFirestoreMessageLinkPreview(
          matched.threadId,
          serverId,
          matched.linkPreview
        );
      }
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

      const now = Date.now();
      const dedupeKey = `${params.threadId}:${params.senderId}`;
      const lastThreadNotifyAt = recentThreadNotifyAtRef.current.get(dedupeKey) ?? 0;
      if (now - lastThreadNotifyAt < 2500) return;

      notifiedMessageIdsRef.current.add(params.messageId);
      recentThreadNotifyAtRef.current.set(dedupeKey, now);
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
          (isDesktop || mobileViewRef.current === 'chat') &&
          !document.hidden;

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

      const existingSeen = seenThreadMessageIdsRef.current.get(threadId);
      if (!existingSeen) {
        const initialSet = new Set<string>();
        for (const msg of remoteMessages) {
          initialSet.add(msg.id);
        }
        seenThreadMessageIdsRef.current.set(threadId, initialSet);
        return;
      }

      for (const msg of remoteMessages) {
        if (!existingSeen.has(msg.id)) {
          existingSeen.add(msg.id);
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
        : getTranslation(activeUiLanguageRef.current).app.messageUnsentNotice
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
      isFirebaseConfigured &&
      (!hasAuthenticatedFirebaseUser || state.session.mode !== 'firebase')
    ) {
      return;
    }

    const useFirestore =
      isFirebaseConfigured &&
      state.serverConfig.mode === 'firebase' &&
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
              : getTranslation(activeUiLanguageRef.current).app.reconnectingNotice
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
        sliveThreadsSyncedRef.current = true;
        if (sliveDirectorySyncedRef.current) {
          setSliveSyncReady(true);
        }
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
              t.lastMessageSenderId &&
              t.lastMessageSenderId !== currentUid
            ) {
              const contactNick = currentContacts[t.lastMessageSenderId]?.nickname?.trim();
              const dirSender = directoryUsersRef.current.find(
                (u) => u.uid === t.lastMessageSenderId
              );
              const tNow = getTranslation(activeUiLanguageRef.current).app;
              const senderName =
                contactNick ||
                dirSender?.displayName ||
                (t.type === 'private' ? t.title : tNow.groupMemberFallback);
              const rawLastText = t.lastMessageText ?? tNow.newMessageFallback;
              const safeNotifText =
                activeUiLanguageRef.current === 'en' &&
                rawLastText === ENCRYPTED_THREAD_PREVIEW_TEXT
                  ? 'Encrypted message'
                  : rawLastText;
              maybeNotifyIncomingMessage({
                messageId: `thread_${t.id}_${t.lastMessageAt}`,
                threadId: t.id,
                senderId: t.lastMessageSenderId,
                senderName,
                text: safeNotifText,
                timestamp: t.lastMessageAt,
              });
            }
          }
        }

        const pendingThreadId = pendingLaunchThreadIdRef.current;
        const shouldOpenPending =
          Boolean(pendingThreadId) &&
          remoteThreads.some((t) => t.id === pendingThreadId);
        if (shouldOpenPending) {
          pendingLaunchThreadIdRef.current = null;
          setMobileView('chat');
        }

        setState((prev) => {
          const prevMap = new Map(prev.threads.map((item) => [item.id, item]));
          const pendingOptimisticThread =
            pendingThreadId && !shouldOpenPending
              ? prev.threads.find((t) => t.id === pendingThreadId)
              : undefined;
          const effectiveThreads = pendingOptimisticThread
            ? [pendingOptimisticThread, ...remoteThreads]
            : remoteThreads;

          const isDesktop =
            typeof window !== 'undefined' && window.innerWidth >= 768;
          const isDocVisible =
            typeof document === 'undefined' || !document.hidden;
          const nextActiveId = shouldOpenPending
            ? pendingThreadId!
            : pendingOptimisticThread
              ? pendingOptimisticThread.id
              : prev.activeThreadId &&
                  remoteThreads.some((t) => t.id === prev.activeThreadId)
                ? prev.activeThreadId
                : remoteThreads[0]?.id ?? null;

          const mergedThreads = effectiveThreads.map((t) => {
            const old = prevMap.get(t.id);
            const oldCount = old?.unreadCount ?? 0;
            const oldTs = old?.lastMessageAt ?? 0;
            const isViewing =
              nextActiveId === t.id &&
              (isDesktop || mobileViewRef.current === 'chat') &&
              isDocVisible;
            if (isViewing) {
              return { ...t, unreadCount: 0 };
            }
            const hasNewIncoming =
              Boolean(old) &&
              t.lastMessageAt > oldTs &&
              Boolean(t.lastMessageSenderId) &&
              t.lastMessageSenderId !== prev.session?.userId;
            return {
              ...t,
              unreadCount: hasNewIncoming
                ? oldCount + 1
                : Math.max(t.unreadCount, oldCount),
            };
          });

          return {
            ...prev,
            threads: mergedThreads,
            activeThreadId: nextActiveId,
          };
        });
      },
      onThreadMessagesSynced: handleThreadMessagesSynced,
      onDirectoryUsersSynced: (users: FirestoreUserDirectoryEntry[]) => {
        setDirectoryUsers(users);
        sliveDirectorySyncedRef.current = true;
        if (sliveThreadsSyncedRef.current) {
          setSliveSyncReady(true);
        }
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
    sliveThreadsSyncedRef.current = !useFirestore;
    sliveDirectorySyncedRef.current = !useFirestore;
    setSliveSyncReady(!useFirestore);
    previousThreadTimestampsRef.current.clear();
    seenThreadMessageIdsRef.current.clear();

    const transport: MessageTransport = useFirestore
      ? new FirestoreTransport(callbacks)
      : new LocalSimulatedTransport(callbacks);

    transport.setNetworkState(stateRef.current.networkState);
    transport.connect(state.session, state.serverConfig, stateRef.current.profile);
    const initialRoomVisible =
      isDesktopViewport || mobileViewRef.current === 'chat';
    if (stateRef.current.activeThreadId && initialRoomVisible) {
      transport.setActiveThread?.(stateRef.current.activeThreadId);
    } else {
      transport.setActiveThread?.(null);
    }
    transportRef.current = transport;

    return () => {
      transport.disconnect();
      if (transportRef.current === transport) {
        transportRef.current = null;
      }
      sliveThreadsSyncedRef.current = false;
      sliveDirectorySyncedRef.current = false;
      setSliveSyncReady(false);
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

  // Sinkronkan activeThreadId ke transport hanya saat ruang obrolan sedang dibuka agar listener RTDB & Firestore hemat koneksi.
  useEffect(() => {
    const isChatRoomVisible = isDesktopViewport || mobileView === 'chat';
    transportRef.current?.setActiveThread?.(
      isChatRoomVisible ? state.activeThreadId : null
    );
  }, [state.activeThreadId, isDesktopViewport, mobileView]);

  // Fallback jika sinkronisasi awal Firestore tertunda saat ada intent deep-link SLive.
  useEffect(() => {
    if (
      !pendingSliveIntent ||
      !state.session ||
      state.profile?.status !== 'active' ||
      state.serverConfig.mode !== 'firebase' ||
      sliveSyncReady
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      setSliveSyncReady(true);
    }, 2500);
    return () => {
      window.clearTimeout(timer);
    };
  }, [
    pendingSliveIntent,
    state.session,
    state.profile?.status,
    state.serverConfig.mode,
    sliveSyncReady,
  ]);

  // Proses otomatis deep-link SLive setelah pengguna aktif & siap berinteraksi.
  useEffect(() => {
    if (
      !pendingSliveIntent ||
      !state.session ||
      !state.profile ||
      state.profile.status !== 'active' ||
      (appConfig.maintenanceMode && state.profile.role !== 'admin')
    ) {
      return;
    }

    if (
      state.serverConfig.mode === 'firebase' &&
      !sliveSyncReady &&
      state.networkState !== 'offline'
    ) {
      return;
    }

    if (sliveProcessingRef.current) {
      return;
    }

    sliveProcessingRef.current = true;
    let cancelled = false;

    const runSliveDeepLink = async () => {
      try {
        const current = stateRef.current;
        const currentSession = current.session;
        const currentProfile = current.profile;
        if (!currentSession || !currentProfile) return;

        const match = findSliveTargetMatch({
          to: pendingSliveIntent.to,
          currentUserId: currentSession.userId,
          directoryUsers: directoryUsersRef.current,
          threads: current.threads,
          contacts: current.contacts,
        });

        let targetThreadId: string | null = null;
        let optimisticThread: ChatThread | null = null;
        const now = Date.now();

        if (match.kind === 'thread') {
          targetThreadId = match.thread.id;
        } else if (match.kind === 'directory_user') {
          if (current.serverConfig.mode === 'firebase') {
            targetThreadId = await createOrOpenDirectFirestoreThread(
              currentProfile,
              match.user
            );
            const contactOverride = (current.contacts ?? {})[match.user.uid];
            optimisticThread = {
              id: targetThreadId,
              type: 'private',
              title: contactOverride?.nickname || match.user.displayName,
              originalTitle: match.user.displayName,
              subtitle: match.user.bio || undefined,
              peerUserId: match.user.uid,
              participantIds:
                currentSession.userId === match.user.uid
                  ? [currentSession.userId]
                  : [currentSession.userId, match.user.uid],
              avatarColor: match.user.avatarColor || pickAvatarColor(match.user.uid),
              isOnline: match.user.isOnline,
              isTyping: false,
              lastSeenAt: match.user.lastSeenAt,
              lastSeenLabel: match.user.isOnline ? 'Online' : 'Offline',
              unreadCount: 0,
              lastMessageAt: now,
            };
          } else {
            targetThreadId = `thread-slive-${now}`;
            optimisticThread = {
              id: targetThreadId,
              type: 'private',
              title: match.user.displayName,
              peerUserId: match.user.uid,
              subtitle: match.user.phoneNumber || match.user.bio || 'SLive',
              avatarColor: match.user.avatarColor || pickAvatarColor(match.user.uid),
              isOnline: match.user.isOnline,
              isTyping: false,
              lastSeenLabel: match.user.isOnline ? 'Online' : 'Offline',
              unreadCount: 0,
              lastMessageAt: now,
            };
          }
        } else if (match.normalizedTo) {
          const cleanTitle = match.normalizedTo.slice(0, 80);
          if (
            current.serverConfig.mode === 'firebase' &&
            current.networkState === 'online'
          ) {
            targetThreadId = await createOrOpenSliveDestinationThread(
              currentProfile,
              cleanTitle
            );
          } else {
            targetThreadId = `thread-slive-${now}`;
          }
          const tSlive = getTranslation(activeUiLanguageRef.current).app;
          optimisticThread = {
            id: targetThreadId,
            type: 'private',
            title: cleanTitle,
            originalTitle: cleanTitle,
            subtitle: tSlive.sliveChatSubtitle,
            participantIds: [currentSession.userId],
            peerUserId: currentSession.userId,
            avatarColor: pickAvatarColor(cleanTitle),
            isOnline: false,
            isTyping: false,
            lastSeenLabel: tSlive.sliveReadyLabel,
            unreadCount: 0,
            lastMessageAt: now,
          };
        } else {
          const fallbackThread =
            current.threads.find((t) => t.id === current.activeThreadId) ??
            current.threads[0] ??
            null;
          if (fallbackThread) {
            targetThreadId = fallbackThread.id;
          } else {
            const tSlive = getTranslation(activeUiLanguageRef.current).app;
            const defaultTitle = tSlive.sliveDefaultTitle;
            if (
              current.serverConfig.mode === 'firebase' &&
              current.networkState === 'online'
            ) {
              targetThreadId = await createOrOpenSliveDestinationThread(
                currentProfile,
                defaultTitle
              );
            } else {
              targetThreadId = `thread-slive-${now}`;
            }
            optimisticThread = {
              id: targetThreadId,
              type: 'private',
              title: defaultTitle,
              originalTitle: defaultTitle,
              subtitle: tSlive.sliveChatSubtitle,
              participantIds: [currentSession.userId],
              peerUserId: currentSession.userId,
              avatarColor: pickAvatarColor(defaultTitle),
              isOnline: false,
              isTyping: false,
              lastSeenLabel: tSlive.sliveReadyLabel,
              unreadCount: 0,
              lastMessageAt: now,
            };
          }
        }

        if (cancelled || !targetThreadId) return;

        pendingLaunchThreadIdRef.current = targetThreadId;
        setState((prev) => {
          const hasThread = prev.threads.some((t) => t.id === targetThreadId);
          const nextThreads =
            hasThread || !optimisticThread
              ? prev.threads.map((t) =>
                  t.id === targetThreadId ? { ...t, unreadCount: 0 } : t
                )
              : [optimisticThread, ...prev.threads];
          return {
            ...prev,
            threads: nextThreads,
            activeThreadId: targetThreadId,
          };
        });
        setActiveMainTab('chats');
        setMobileView('chat');

        if (pendingSliveIntent.text.trim()) {
          setSlivePrefillDraft({
            threadId: targetThreadId,
            text: pendingSliveIntent.text,
            nonce: Date.now(),
          });
        }

        clearPendingSliveIntent();
        setPendingSliveIntent(null);
      } catch {
        // Biarkan pending_slive_intent tetap aman bila gagal sementara; user tetap bisa mencoba ulang.
      } finally {
        sliveProcessingRef.current = false;
      }
    };

    void runSliveDeepLink();

    return () => {
      cancelled = true;
    };
  }, [
    pendingSliveIntent,
    state.session,
    state.profile,
    state.serverConfig.mode,
    state.networkState,
    appConfig.maintenanceMode,
    sliveSyncReady,
  ]);

  // Sinkronkan status jaringan perangkat (navigator.onLine) agar antrean offline bekerja otomatis.
  useEffect(() => {
    const handleBrowserOffline = () => {
      browserOfflineRef.current = true;
      setNetworkNotice(getTranslation(activeUiLanguageRef.current).app.offlineBanner(0));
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

    const tGroup = getTranslation(activeUiLanguageRef.current).app;
    const newGroupThread: ChatThread = {
      id: groupId,
      type: 'group',
      title,
      subtitle: tGroup.groupSubtitle,
      participantCount: members.length,
      createdBy: currentState.session.userId,
      avatarColor: pickAvatarColor(title),
      isOnline: true,
      isTyping: false,
      lastSeenLabel: tGroup.groupStatusLabel(members.length, phones.length),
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
      text: tGroup.groupWelcomeText(title, members.length),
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
    attachment?: MessageAttachment,
    pendingFile?: File,
    threadOverride?: ChatThread,
    linkPreviewOptions?: {
      linkPreview?: ChatMessage['linkPreview'];
      skipLinkPreview?: boolean;
    }
  ) => {
    if (!state.session || !state.profile) return;
    const cleanedText = sanitizeOutgoingMessageText(text);
    if (!cleanedText && !attachment) return;

    const now = Date.now();
    const clientTempId = `tmp_${now}_${Math.random().toString(36).slice(2, 8)}`;
    const skipLinkPreview = Boolean(linkPreviewOptions?.skipLinkPreview);
    const primaryUrl = skipLinkPreview ? null : extractPrimaryUrlFromText(cleanedText);
    const initialLinkPreview = skipLinkPreview
      ? null
      : linkPreviewOptions?.linkPreview ??
        (primaryUrl ? getCachedLinkPreview(primaryUrl) : null);

    const needsCloudUpload = Boolean(pendingFile);
    const initialStatus: MessageStatus =
      state.networkState === 'online' ? 'sending' : 'queued';

    const newMessage: ChatMessage = {
      id: clientTempId,
      clientTempId,
      threadId,
      senderId: state.session.userId,
      senderName: state.profile.displayName,
      text: cleanedText,
      timestamp: now,
      status: initialStatus,
      replyToId,
      ...(attachment ? { attachment } : {}),
      ...(initialLinkPreview ? { linkPreview: initialLinkPreview } : {}),
      ...(needsCloudUpload && initialStatus === 'sending' ? { uploadProgress: 1 } : {}),
    };

    const targetThread =
      threadOverride ?? stateRef.current.threads.find((t) => t.id === threadId);

    setState((prev) => ({
      ...prev,
      messages: upsertMessageSafely(prev.messages, newMessage),
      threads: prev.threads.map((t) =>
        t.id === threadId
          ? { ...t, lastMessageAt: now, unreadCount: 0 }
          : t
      ),
    }));

    if (pendingFile) {
      registerPendingAttachmentFile(clientTempId, pendingFile);
      void startAttachmentUploadAndSend(newMessage, pendingFile, targetThread);
    } else {
      transportRef.current?.sendMessage(newMessage, targetThread);
    }

    const targetPeerId =
      targetThread?.type === 'private'
        ? targetThread.peerUserId ??
          targetThread.participantIds?.find((id) => id !== state.session?.userId)
        : undefined;
    const isPrivateE2eeThread = Boolean(
      targetPeerId &&
        targetPeerId !== state.session.userId &&
        hasWebCryptoE2eeSupport() &&
        isValidE2eePublicKey(
          directoryUsersRef.current.find((u) => u.uid === targetPeerId)?.e2eePublicKey
        )
    );

    if (
      primaryUrl &&
      (!initialLinkPreview || initialLinkPreview.status !== 'ready')
    ) {
      void resolveLinkPreview(primaryUrl).then((resolved) => {
        if (!resolved) return;
        let knownServerId: string | null = null;
        setState((prev) => ({
          ...prev,
          messages: prev.messages.map((msg) => {
            if (msg.clientTempId !== clientTempId) return msg;
            if (msg.id !== clientTempId && msg.status !== 'queued') {
              knownServerId = msg.id;
            }
            return { ...msg, linkPreview: resolved };
          }),
        }));
        if (
          knownServerId &&
          !isPrivateE2eeThread &&
          stateRef.current.serverConfig.mode === 'firebase'
        ) {
          void updateFirestoreMessageLinkPreview(threadId, knownServerId, resolved);
        }
      });
    }
  };

  const handleRetryMessage = useCallback(
    (message: ChatMessage) => {
      const current = stateRef.current;
      if (!current.session) return;
      const targetThread = current.threads.find((t) => t.id === message.threadId);

      if (
        message.attachment?.kind === 'file' &&
        !message.attachment.dataUrl &&
        !message.attachment.downloadUrl
      ) {
        const pendingFile = getPendingAttachmentFile(message.clientTempId);
        if (pendingFile) {
          void startAttachmentUploadAndSend(message, pendingFile, targetThread);
        } else {
          setState((prev) => ({
            ...prev,
            messages: prev.messages.map((m) =>
              m.clientTempId === message.clientTempId
                ? {
                    ...m,
                    uploadError: getTranslation(activeUiLanguageRef.current).app.reselectBrokenSession,
                  }
                : m
            ),
          }));
        }
        return;
      }

      const nextStatus: MessageStatus =
        current.networkState === 'online' ? 'sending' : 'queued';
      setState((prev) => ({
        ...prev,
        messages: prev.messages.map((m) =>
          m.clientTempId === message.clientTempId
            ? { ...m, status: nextStatus, uploadError: undefined }
            : m
        ),
      }));
      transportRef.current?.sendMessage(message, targetThread);
    },
    [startAttachmentUploadAndSend]
  );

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

  const handleSendIncomingShare = async (params: {
    targets: ForwardTarget[];
    text: string;
    attachments: PreparedMessageAttachmentResult[];
  }) => {
    const current = stateRef.current;
    if (!current.session || !current.profile) return;

    let firstThreadId: string | null = null;

    for (const target of params.targets) {
      let targetThreadId: string;
      let resolvedThread: ChatThread | undefined;

      if (target.kind === 'thread') {
        targetThreadId = target.threadId;
        resolvedThread = stateRef.current.threads.find((t) => t.id === targetThreadId);
      } else {
        const existing = stateRef.current.threads.find(
          (t) =>
            t.type === 'private' &&
            (t.peerUserId === target.peer.uid ||
              t.participantIds?.includes(target.peer.uid))
        );
        if (existing) {
          targetThreadId = existing.id;
          resolvedThread = existing;
        } else if (current.serverConfig.mode === 'firebase') {
          targetThreadId = await createOrOpenDirectFirestoreThread(
            current.profile,
            target.peer
          );
          resolvedThread = {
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
          continue;
        }
      }

      if (!firstThreadId) {
        firstThreadId = targetThreadId;
      }

      if (params.attachments.length === 0) {
        if (params.text.trim()) {
          handleSendMessage(
            targetThreadId,
            params.text,
            undefined,
            undefined,
            undefined,
            resolvedThread
          );
        }
      } else {
        params.attachments.forEach((item, idx) => {
          const captionForItem = idx === 0 ? params.text : '';
          handleSendMessage(
            targetThreadId,
            captionForItem,
            undefined,
            item.attachment,
            item.pendingFile,
            resolvedThread
          );
        });
      }
    }

    clearPendingShare(incomingSharePayload?.id);
    setIncomingSharePayload(null);

    if (firstThreadId) {
      setActiveMainTab('chats');
      setState((prev) => ({
        ...prev,
        activeThreadId: firstThreadId,
      }));
      setMobileView('chat');
    }
  };

  const handleSendBroadcast = async (
    targets: ForwardTarget[],
    rawText: string
  ): Promise<number> => {
    const current = stateRef.current;
    const text = rawText.trim();
    if (!current.session || !current.profile || !text || targets.length === 0) {
      return 0;
    }

    let sentCount = 0;

    for (const target of targets) {
      let targetThreadId: string;
      let resolvedThread: ChatThread | undefined;

      if (target.kind === 'thread') {
        targetThreadId = target.threadId;
        resolvedThread = stateRef.current.threads.find((t) => t.id === targetThreadId);
      } else {
        const existing = stateRef.current.threads.find(
          (t) =>
            t.type === 'private' &&
            (t.peerUserId === target.peer.uid ||
              t.participantIds?.includes(target.peer.uid))
        );
        if (existing) {
          targetThreadId = existing.id;
          resolvedThread = existing;
        } else if (current.serverConfig.mode === 'firebase') {
          targetThreadId = await createOrOpenDirectFirestoreThread(
            current.profile,
            target.peer
          );
          resolvedThread = {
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
          continue;
        }
      }

      handleSendMessage(
        targetThreadId,
        text,
        undefined,
        undefined,
        undefined,
        resolvedThread
      );
      sentCount += 1;
    }

    return sentCount;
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
        setNetworkNotice(getTranslation(activeUiLanguageRef.current).app.profileSavedLocalNotice);
      });
    }
  };

  const handleUpdatePreferences = useCallback((nextPreferences: UserAppPreferences) => {
    const nextLang: UiLanguage = nextPreferences.language === 'en' ? 'en' : 'id';
    setStoredUiLanguage(nextLang);
    setUiLanguage(nextLang);

    setState((prev) => ({
      ...prev,
      preferences: nextPreferences,
    }));

    if (nextPreferences.notificationsAndSound) {
      const fcmUid =
        stateRef.current.session?.mode === 'firebase'
          ? stateRef.current.profile?.id || stateRef.current.session.userId
          : '';
      if (fcmUid) {
        void registerAndroidFcmPush({
          uid: fcmUid,
          onOpenThread: (tid: string) => {
            if (stateRef.current.threads.some((x) => x.id === tid)) {
              handleSelectThreadRef.current(tid);
            } else {
              pendingLaunchThreadIdRef.current = tid;
            }
          },
        });
      }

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
  }, []);

  const handleChangeUiLanguage = useCallback(
    (nextLang: UiLanguage) => {
      setStoredUiLanguage(nextLang);
      setUiLanguage(nextLang);
      const currentPrefs = stateRef.current.preferences ?? DEFAULT_USER_PREFERENCES;
      handleUpdatePreferences({
        ...currentPrefs,
        language: nextLang,
      });
    },
    [handleUpdatePreferences]
  );

  const cleanupCallState = useCallback(() => {
    clearLocalDemoCallTimers();
    stopOutgoingRingbackTone();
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
    setAndroidBackgroundKeepAlive(false);
    void authService.signOutUser(activeSession);
    setShowSplash(false);
    setConfirmAction(null);
    setNewChatOpen(false);
    setNewContactOpen(false);
    setContactNotice(null);
    setSettingsOpen(false);
    setDirectHelpTopic(null);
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
    seenThreadMessageIdsRef.current.clear();
    recentThreadNotifyAtRef.current.clear();
    notifiedMessageIdsRef.current.clear();
    notifiedCallIdsRef.current.clear();
    pendingCallActionRef.current = null;
    pendingLaunchThreadIdRef.current = null;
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

  const handleSyncPhoneContacts = async (): Promise<PhoneContactsSyncResult> => {
    const current = stateRef.current;
    const langNow = activeUiLanguageRef.current;
    if (!current.session || current.serverConfig.mode !== 'firebase') {
      const res: PhoneContactsSyncResult = {
        ok: false,
        isNativePlatform: Capacitor.isNativePlatform(),
        totalDeviceContacts: 0,
        matchedUsers: [],
        savedCount: 0,
        message: getTranslation(langNow).app.syncPhoneRequireCloud,
      };
      setContactNotice(res.message);
      return res;
    }

    setIsSyncingPhoneContacts(true);
    try {
      const result = await syncDeviceContacts({
        currentUid: current.session.userId,
        existingContacts: current.contacts ?? {},
        directoryUsers: directoryUsersRef.current,
        saveContact: handleSaveContactName,
        lang: langNow,
      });
      setContactNotice(result.message);
      return result;
    } finally {
      setIsSyncingPhoneContacts(false);
    }
  };

  const handleAddLocalContactByPhone = async (
    phoneNumber: string,
    nickname?: string
  ): Promise<string | void> => {
    const current = stateRef.current;
    if (!current.session) return;
    const normalizedPhone = normalizePhoneNumber(phoneNumber) || phoneNumber.trim();

    const existing = current.threads.find(
      (t) =>
        t.type === 'private' &&
        (t.subtitle === normalizedPhone ||
          t.subtitle === phoneNumber ||
          current.contacts?.[t.peerUserId ?? t.id]?.phoneNumber === normalizedPhone ||
          current.contacts?.[t.peerUserId ?? t.id]?.phoneNumber === phoneNumber)
    );

    const contactKey =
      existing?.peerUserId ?? existing?.id ?? `local_contact_${Date.now()}`;
    const resolvedName = nickname?.trim() || existing?.title || normalizedPhone;
    const targetThreadId = existing?.id ?? contactKey;

    setState((prev) => {
      const nextContacts: Record<string, ContactEntry> = {
        ...(prev.contacts ?? {}),
        [contactKey]: {
          contactUid: contactKey,
          nickname: resolvedName,
          originalName: existing?.originalTitle ?? resolvedName,
          phoneNumber: normalizedPhone,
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
          subtitle: normalizedPhone,
          peerUserId: contactKey,
          avatarColor: pickAvatarColor(normalizedPhone),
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
      setNetworkNotice(
        getTranslation(activeUiLanguageRef.current).app.groupDeleteRestrictedNotice
      );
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
        setNetworkNotice(
          getTranslation(activeUiLanguageRef.current).app.groupDeleteRestrictedNotice
        );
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
      const tErr = getTranslation(activeUiLanguageRef.current).app;
      setNetworkNotice(
        err instanceof Error
          ? err.message
          : target.kind === 'group'
            ? tErr.deleteGroupFailed
            : tErr.deleteContactFailed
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
        callDisabledReason: tApp.callDisabledGroup,
      };
    }
    if (state.networkState !== 'online') {
      return {
        canStartCall: false,
        callDisabledReason: tApp.callDisabledOffline,
      };
    }
    if (activeCall || incomingCallRecord) {
      return {
        canStartCall: false,
        callDisabledReason: tApp.callDisabledBusy,
      };
    }
    if (state.serverConfig.mode === 'firebase' && !activePeerUser) {
      return {
        canStartCall: false,
        callDisabledReason: tApp.callDisabledPeerInactive,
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
    tApp,
  ]);

  const mergedCallHistory = useMemo<CallHistoryEntry[]>(() => {
    const uid = state.session?.userId;
    const savedContacts = state.contacts ?? {};
    const fallbackContactLabel = getTranslation(activeUiLanguage).common.smessagingContact;
    const remoteEntries: CallHistoryEntry[] = remoteCallRecords.map((rec) => {
      const isOutgoing = rec.callerId === uid;
      const peerId = isOutgoing ? rec.calleeId : rec.callerId;
      const dirPeer = directoryUsers.find((u) => u.uid === peerId);
      const rawName = isOutgoing ? rec.calleeName : rec.callerName;
      const peerName =
        savedContacts[peerId]?.nickname?.trim() ||
        dirPeer?.displayName ||
        rawName ||
        fallbackContactLabel;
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
    activeUiLanguage,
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
      setNetworkNotice(getTranslation(activeUiLanguageRef.current).app.callDisabledOffline);
      return;
    }
    if (activeCallRef.current || incomingCallRecord) {
      setNetworkNotice(getTranslation(activeUiLanguageRef.current).app.callDisabledBusy);
      return;
    }

    // Aktifkan AudioContext sinkron di dalam gestur klik agar nada sambung keluar diizinkan Android/Browser.
    prepareOutgoingCallAudioContext();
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
        peerId: target.peerId,
        peerName: target.peerName,
        peerPhotoUrl: target.peerPhotoUrl,
        peerAvatarColor: target.peerAvatarColor,
        peerIsOnline: true,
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
      setNetworkNotice(
        getTranslation(activeUiLanguageRef.current).app.callDisabledPeerInactive
      );
      return;
    }

    const callId = createNewCallId();
    const peerName = target.peerName || peerUser.displayName;
    const peerAvatarColor = target.peerAvatarColor || peerUser.avatarColor;
    const peerPhotoUrl = target.peerPhotoUrl || peerUser.photoURL;
    const initialPeerIsOnline = Boolean(peerUser.isOnline);
    const defaultSpeaker = callType === 'video';

    setActiveCall({
      mode: 'active',
      callId,
      callType,
      peerId: peerUser.uid,
      peerName,
      peerPhotoUrl,
      peerAvatarColor,
      peerIsOnline: initialPeerIsOnline,
      isOutgoing: true,
      phase: initialPeerIsOnline ? 'ringing' : 'calling',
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
          peerId: prev?.peerId ?? peerUser.uid,
          peerName: prev?.peerName ?? peerName,
          peerPhotoUrl: prev?.peerPhotoUrl ?? peerPhotoUrl,
          peerAvatarColor: prev?.peerAvatarColor ?? peerAvatarColor,
          peerIsOnline: prev?.peerIsOnline ?? initialPeerIsOnline,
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
        isPeerOnline: initialPeerIsOnline,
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
                    : getTranslation(activeUiLanguageRef.current).app.callStartFailed,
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
    statusReply: MessageStatusReply;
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
    const messageBody = params.replyText.trim();
    const lastMessagePreview = messageBody ? `Status · ${messageBody}` : 'Status';

    const replyMessage: ChatMessage = {
      id: clientTempId,
      clientTempId,
      threadId: targetThreadId,
      senderId: current.session.userId,
      senderName: current.profile.displayName,
      text: messageBody,
      timestamp: nowTs,
      status: initialStatus,
      statusReply: params.statusReply,
    };

    setState((prev) => ({
      ...prev,
      activeThreadId: targetThreadId,
      messages: upsertMessageSafely(prev.messages, replyMessage),
      threads: prev.threads.map((t) =>
        t.id === targetThreadId
          ? {
              ...t,
              lastMessageAt: nowTs,
              lastMessageText: lastMessagePreview,
              unreadCount: 0,
            }
          : t
      ),
    }));

    transportRef.current?.sendMessage(replyMessage, targetThread);
  };

  const handleOpenStatusFromReply = async (
    statusReply: MessageStatusReply
  ): Promise<boolean> => {
    const current = stateRef.current;
    if (!current.session || !current.profile || !statusReply.statusId) {
      return false;
    }

    let item = findRememberedActiveStatus(statusReply.statusId);
    if (!item) {
      item =
        loadActiveUserStatuses(current.profile.id).find(
          (entry) => entry.id === statusReply.statusId && entry.expiresAt > Date.now()
        ) ?? null;
    }
    if (!item && current.serverConfig.mode === 'firebase') {
      item = await fetchActiveFirestoreStatusById(
        statusReply.statusId,
        current.session.userId
      );
    }

    if (!item || item.expiresAt <= Date.now()) {
      return false;
    }

    rememberActiveStatusItem(item);
    setQuotedViewerFeed({
      feed: {
        authorId: item.authorId,
        authorName: item.authorName || statusReply.authorName,
        authorAvatarColor: item.authorAvatarColor || pickAvatarColor(item.authorId),
        authorPhotoUrl: item.authorPhotoUrl,
        items: [item],
        latestAt: item.createdAt,
        hasUnviewed: false,
      },
      initialIndex: 0,
    });
    return true;
  };

  const handleAcceptIncomingCall = (overrideRecord?: CallRecord | null) => {
    const incoming =
      overrideRecord && typeof overrideRecord === 'object' && 'id' in overrideRecord
        ? overrideRecord
        : incomingCallRecord;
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
      peerId: incoming.callerId,
      peerName: incoming.callerName,
      peerPhotoUrl: incoming.callerPhotoURL,
      peerAvatarColor: pickAvatarColor(incoming.callerId),
      peerIsOnline: true,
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
          peerId: prev?.peerId ?? incoming.callerId,
          peerName: prev?.peerName ?? incoming.callerName,
          peerPhotoUrl: prev?.peerPhotoUrl ?? incoming.callerPhotoURL,
          peerAvatarColor: prev?.peerAvatarColor ?? pickAvatarColor(incoming.callerId),
          peerIsOnline: prev?.peerIsOnline ?? true,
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
                  : getTranslation(activeUiLanguageRef.current).app.callAcceptFailed,
            }
          : prev
      );
    });
  };
  handleAcceptIncomingCallRef.current = handleAcceptIncomingCall;

  const handleRejectIncomingCall = (overrideRecord?: CallRecord | null) => {
    const incoming =
      overrideRecord && typeof overrideRecord === 'object' && 'id' in overrideRecord
        ? overrideRecord
        : incomingCallRecord;
    if (!incoming) return;
    void cancelCallNotification(incoming.id);
    activeIncomingCallIdRef.current = null;
    setIncomingCallRecord(null);
    void rejectIncomingCall(incoming.id);
  };
  handleRejectIncomingCallRef.current = handleRejectIncomingCall;

  const handleEndCall = () => {
    clearLocalDemoCallTimers();
    stopOutgoingRingbackTone();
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
                    : getTranslation(activeUiLanguageRef.current).app.cameraSwitchFailed,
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

  // Sinkronkan status kehadiran lawan bicara secara real-time saat panggilan keluar masih menunggu jawaban.
  useEffect(() => {
    if (
      !activeCall ||
      !activeCall.isOutgoing ||
      !activeCall.peerId ||
      (activeCall.phase !== 'calling' && activeCall.phase !== 'ringing') ||
      state.serverConfig.mode !== 'firebase'
    ) {
      return;
    }

    const peerEntry = directoryUsers.find((u) => u.uid === activeCall.peerId);
    const nextOnline = Boolean(peerEntry?.isOnline);
    if (activeCall.peerIsOnline !== nextOnline) {
      setActiveCall((prev) =>
        prev && prev.callId === activeCall.callId
          ? {
              ...prev,
              peerIsOnline: nextOnline,
              phase:
                prev.phase === 'calling' || prev.phase === 'ringing'
                  ? nextOnline
                    ? 'ringing'
                    : 'calling'
                  : prev.phase,
            }
          : prev
      );
    }
    callSessionRef.current?.setPeerOnline(nextOnline);
  }, [
    activeCall?.callId,
    activeCall?.isOutgoing,
    activeCall?.peerId,
    activeCall?.phase,
    activeCall?.peerIsOnline,
    directoryUsers,
    state.serverConfig.mode,
  ]);

  // Kelola nada sambung panggilan keluar (dial ringback) dan tutup otomatis setelah 2 detik jika tidak dijawab.
  useEffect(() => {
    if (!activeCall || activeCall.mode !== 'active') {
      stopOutgoingRingbackTone();
      return;
    }

    if (
      activeCall.isOutgoing &&
      (activeCall.phase === 'calling' || activeCall.phase === 'ringing') &&
      preferences.notificationsAndSound
    ) {
      startOutgoingRingbackTone();
    } else {
      stopOutgoingRingbackTone();
      if (activeCall.phase === 'connecting' || activeCall.phase === 'connected') {
        suspendSynthesizedCallAudio();
      }
    }

    if (activeCall.phase === 'missed') {
      const targetCallId = activeCall.callId;
      const dismissTimer = window.setTimeout(() => {
        setActiveCall((prev) =>
          prev && prev.callId === targetCallId && prev.phase === 'missed' ? null : prev
        );
        if (callSessionRef.current?.callId === targetCallId) {
          callSessionRef.current.dispose();
          callSessionRef.current = null;
        }
      }, 2000);
      return () => {
        window.clearTimeout(dismissTimer);
        stopOutgoingRingbackTone();
      };
    }

    return () => {
      stopOutgoingRingbackTone();
    };
  }, [
    activeCall?.callId,
    activeCall?.mode,
    activeCall?.isOutgoing,
    activeCall?.phase,
    preferences.notificationsAndSound,
  ]);

  const modalCallView: ActiveCallModalView | null = activeCall
    ? activeCall
    : incomingCallRecord
      ? {
          mode: 'incoming',
          callId: incomingCallRecord.id,
          callType: incomingCallRecord.callType,
          peerId: incomingCallRecord.callerId,
          peerName: incomingCallRecord.callerName,
          peerPhotoUrl: incomingCallRecord.callerPhotoURL,
          peerAvatarColor: pickAvatarColor(incomingCallRecord.callerId),
          peerIsOnline: true,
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

  const isNativeMobile = Capacitor.isNativePlatform();
  const isKeyboardOpen = keyboardViewportHeight !== null;
  const isMaintenanceBlocked = Boolean(
    appConfig.maintenanceMode && state.profile?.role !== 'admin'
  );
  const hasBlockingModal = Boolean(
    confirmAction ||
      deleteTarget ||
      directHelpTopic ||
      newChatOpen ||
      newContactOpen ||
      manageModalFocus ||
      incomingSharePayload ||
      quotedViewerFeed
  );
  const adPlacementContext: AdMobPlacementContext = {
    isAdminRoute: adminRouteActive,
    isAuthenticated: Boolean(state.session && state.profile),
    accountStatus: state.profile?.status,
    isMaintenanceBlocked,
    hasActiveCall: Boolean(activeCall),
    hasIncomingCall: Boolean(incomingCallRecord),
    settingsOpen,
    activeMainTab,
    mobileView,
    isDesktopViewport,
    hasActiveThreadOpen: Boolean(activeThread),
    isKeyboardOpen,
    hasBlockingModal,
  };
  const homeBannerEligible = shouldShowHomeBanner(adPlacementContext);
  const updatesNativeEligible = shouldShowUpdatesNativeAd(adPlacementContext);
  const globalBannerEligible = shouldShowGlobalBanner(adPlacementContext);
  const adPlacementKey = JSON.stringify(adPlacementContext);

  const lastExitPromptAtRef = useRef<number | null>(null);
  const backExitTimerRef = useRef<number | null>(null);
  const backNavStateRef = useRef({
    adminRouteActive,
    showSplash,
    isAuthenticated: Boolean(state.session && state.profile),
    isActiveAccount: Boolean(
      state.session &&
        state.profile &&
        state.profile.status === 'active' &&
        !isMaintenanceBlocked
    ),
    enterAppRequested,
    isDesktopViewport,
    mobileView,
    activeMainTab,
    confirmAction,
    deleteTarget,
    directHelpTopic,
    settingsOpen,
    manageModalFocus,
    newContactOpen,
    newChatOpen,
    activeCall,
    handleDismissEndedCall,
  });
  backNavStateRef.current = {
    adminRouteActive,
    showSplash,
    isAuthenticated: Boolean(state.session && state.profile),
    isActiveAccount: Boolean(
      state.session &&
        state.profile &&
        state.profile.status === 'active' &&
        !isMaintenanceBlocked
    ),
    enterAppRequested,
    isDesktopViewport,
    mobileView,
    activeMainTab,
    confirmAction,
    deleteTarget,
    directHelpTopic,
    settingsOpen,
    manageModalFocus,
    newContactOpen,
    newChatOpen,
    activeCall,
    handleDismissEndedCall,
  };

  useEffect(() => {
    if (!isNativeMobile) return;

    let disposed = false;
    let listenerHandle: { remove: () => Promise<void> } | null = null;

    const clearExitPrompt = () => {
      lastExitPromptAtRef.current = null;
      if (backExitTimerRef.current !== null) {
        window.clearTimeout(backExitTimerRef.current);
        backExitTimerRef.current = null;
      }
      setBackExitToastVisible(false);
    };

    void CapacitorApp.addListener('backButton', () => {
      const snap = backNavStateRef.current;

      if (snap.showSplash) {
        return;
      }

      if (snap.adminRouteActive) {
        if (hasRegisteredBackOverlay()) {
          consumeTopBackOverlay();
          return;
        }
        if (typeof window !== 'undefined') {
          window.history.pushState({}, '', '/');
        }
        setAdminRouteActive(false);
        setEnterAppRequested(true);
        return;
      }

      const hasAppLevelOverlay = Boolean(
        snap.confirmAction ||
          snap.deleteTarget ||
          hasRegisteredBackOverlay() ||
          snap.directHelpTopic ||
          snap.settingsOpen ||
          snap.manageModalFocus ||
          snap.newContactOpen ||
          snap.newChatOpen ||
          snap.activeCall?.phase === 'ended'
      );

      const nowMs = Date.now();
      const decision = resolveBackNavigationDecision({
        hasOverlay: hasAppLevelOverlay,
        isAuthenticated: snap.isActiveAccount,
        isDesktopViewport: snap.isDesktopViewport,
        mobileView: snap.mobileView,
        activeMainTab: snap.activeMainTab,
        lastExitPromptAt: lastExitPromptAtRef.current,
        nowMs,
      });

      if (decision.action === 'close_overlay') {
        clearExitPrompt();
        if (snap.confirmAction) {
          setConfirmAction(null);
        } else if (snap.deleteTarget) {
          setDeleteTarget(null);
        } else if (hasRegisteredBackOverlay()) {
          consumeTopBackOverlay();
        } else if (snap.directHelpTopic) {
          setDirectHelpTopic(null);
        } else if (snap.settingsOpen) {
          setSettingsOpen(false);
        } else if (snap.manageModalFocus) {
          setManageModalFocus(null);
        } else if (snap.newContactOpen) {
          setNewContactOpen(false);
        } else if (snap.newChatOpen) {
          setNewChatOpen(false);
        } else if (snap.activeCall?.phase === 'ended') {
          snap.handleDismissEndedCall();
        }
        return;
      }

      if (snap.activeCall) {
        return;
      }

      if (!snap.isAuthenticated && snap.enterAppRequested && !shouldBypassLanding()) {
        clearExitPrompt();
        setEnterAppRequested(false);
        return;
      }

      if (decision.action === 'close_chat_room') {
        clearExitPrompt();
        setMobileView('list');
        return;
      }

      if (decision.action === 'switch_to_chats_tab') {
        clearExitPrompt();
        setActiveMainTab('chats');
        setMobileView('list');
        return;
      }

      if (decision.action === 'exit_or_minimize') {
        clearExitPrompt();
        void CapacitorApp.minimizeApp().catch(() =>
          CapacitorApp.exitApp().catch(() => {})
        );
        return;
      }

      lastExitPromptAtRef.current = nowMs;
      setBackExitToastVisible(true);
      if (backExitTimerRef.current !== null) {
        window.clearTimeout(backExitTimerRef.current);
      }
      backExitTimerRef.current = window.setTimeout(() => {
        backExitTimerRef.current = null;
        lastExitPromptAtRef.current = null;
        setBackExitToastVisible(false);
      }, BACK_EXIT_CONFIRM_WINDOW_MS);
    })
      .then((handle) => {
        if (disposed) {
          void handle.remove();
        } else {
          listenerHandle = handle;
        }
      })
      .catch(() => {
        // Abaikan jika listener Capacitor App tidak tersedia di lingkungan saat ini.
      });

    return () => {
      disposed = true;
      if (backExitTimerRef.current !== null) {
        window.clearTimeout(backExitTimerRef.current);
        backExitTimerRef.current = null;
      }
      if (listenerHandle) {
        void listenerHandle.remove();
      }
    };
  }, [isNativeMobile]);

  useEffect(() => {
    if (!isNativeMobile) return;
    void admobService.initialize();
  }, [isNativeMobile]);

  useEffect(() => {
    admobService.syncPlacementState(JSON.parse(adPlacementKey) as AdMobPlacementContext);
  }, [adPlacementKey]);

  const backExitToastOverlay = backExitToastVisible ? (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-6 z-[90] flex justify-center px-4"
    >
      <div className="rounded-full bg-[#0A2540]/92 px-4 py-2 text-xs font-medium text-white shadow-lg backdrop-blur-sm">
        {tApp.backExitToast}
      </div>
    </div>
  ) : null;

  const wrapWithLanguageProvider = (node: React.ReactNode) => (
    <LanguageProvider
      language={activeUiLanguage}
      onChangeLanguage={handleChangeUiLanguage}
    >
      {node}
      <AppUpdateBanner />
    </LanguageProvider>
  );

  if (adminRouteActive) {
    if (!authReady && hadStoredFirebaseSession) {
      return wrapWithLanguageProvider(<SplashScreen onComplete={() => {}} />);
    }
    return wrapWithLanguageProvider(
      <AdminOperatorPage
        session={state.session}
        profile={state.profile}
        appConfig={appConfig}
        onAuthenticated={handleAuthenticated}
        onLogout={handleConfirmLogout}
        onExitAdmin={() => {
          if (typeof window !== 'undefined') {
            window.history.pushState({}, '', '/');
          }
          setAdminRouteActive(false);
          setEnterAppRequested(true);
        }}
      />
    );
  }

  if (showSplash || ((shouldBypassLanding() || hadStoredFirebaseSession) && !authReady)) {
    return wrapWithLanguageProvider(
      <SplashScreen onComplete={() => setShowSplash(false)} />
    );
  }

  if (!state.session || !state.profile) {
    if (!enterAppRequested && !shouldBypassLanding()) {
      return wrapWithLanguageProvider(
        <>
          <LandingPage onEnterWebApp={() => setEnterAppRequested(true)} />
          {backExitToastOverlay}
        </>
      );
    }
    return wrapWithLanguageProvider(
      <>
        <AuthGateScreen
          appConfig={appConfig}
          onAuthenticated={handleAuthenticated}
          onBackToLanding={
            !shouldBypassLanding() ? () => setEnterAppRequested(false) : undefined
          }
        />
        {backExitToastOverlay}
      </>
    );
  }

  if (state.profile.status !== 'active') {
    return wrapWithLanguageProvider(
      <>
        <PendingApprovalScreen
          profile={state.profile}
          reason={state.profile.status === 'suspended' ? 'suspended' : 'pending'}
          onRefreshStatus={handleRefreshOwnStatus}
          onProfileUpdated={(updatedProfile) =>
            setState((prev) => ({
              ...prev,
              profile: updatedProfile,
            }))
          }
          onLogout={handleConfirmLogout}
        />
        {backExitToastOverlay}
      </>
    );
  }

  if (isMaintenanceBlocked) {
    return wrapWithLanguageProvider(
      <>
        <PendingApprovalScreen
          profile={state.profile}
          reason="maintenance"
          onRefreshStatus={handleRefreshOwnStatus}
          onLogout={handleConfirmLogout}
        />
        {backExitToastOverlay}
      </>
    );
  }

  return wrapWithLanguageProvider(
    <div
      style={
        keyboardViewportHeight !== null
          ? { height: `${keyboardViewportHeight}px` }
          : undefined
      }
      className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#F4FAFF] text-[#0A2540]"
    >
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
                  ? tApp.offlineBanner(queuedCount)
                  : tApp.reconnectingBanner)}
            </span>
          </div>
          {networkNotice && (
            <button
              type="button"
              onClick={() => setNetworkNotice(null)}
              aria-label={tApp.closeNetworkNoticeAria}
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
              {tApp.viewContactsBtn}
            </button>
            <button
              type="button"
              onClick={() => setContactNotice(null)}
              aria-label={tApp.closeContactNoticeAria}
              className="rounded-md p-1 text-emerald-700 hover:bg-emerald-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {preferences.notificationsAndSound &&
        notifPermission === 'default' &&
        !notifBannerDismissed && (
          <div
            role="region"
            aria-label={tApp.notifBannerAria}
            className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-sky-200 bg-sky-50 px-4 py-2 text-xs text-[#0A2540]"
          >
            <div className="flex min-w-0 items-center gap-2">
              <BellRing className="h-3.5 w-3.5 shrink-0 text-[#0099E5]" aria-hidden="true" />
              <span className="truncate font-medium">{tApp.notifBannerText}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  unlockNotificationAudio();
                  void requestNotificationAndSoundPermission().then((perm) => {
                    setNotifPermission(perm);
                    if (perm === 'granted' && state.session?.userId) {
                      void syncWebPushToken(state.session.userId);
                    }
                  });
                }}
                className="rounded-full bg-[#0099E5] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#0082C8]"
              >
                {tApp.notifEnableBtn}
              </button>
              <button
                type="button"
                onClick={() => setNotifBannerDismissed(true)}
                aria-label={tApp.notifDismissAria}
                className="rounded-md p-1 text-[#52667A] hover:bg-sky-100"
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
            appConfig={appConfig}
            threads={state.threads}
            messages={state.messages}
            directoryUsers={directoryUsers}
            contacts={state.contacts ?? {}}
            callHistory={mergedCallHistory}
            activeThreadId={state.activeThreadId}
            searchQuery={searchQuery}
            filter={filter}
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
            isSyncingPhoneContacts={isSyncingPhoneContacts}
            onSyncPhoneContacts={handleSyncPhoneContacts}
            onOpenProfile={() => {
              setDrawerMode('profile');
              setSettingsOpen(true);
            }}
            onOpenSettings={() => {
              setDrawerMode('settings');
              setSettingsOpen(true);
            }}
            onSendBroadcast={handleSendBroadcast}
            preferences={preferences}
            onUpdatePreferences={handleUpdatePreferences}
            onNotificationPermissionSynced={(perm) => {
              setNotifPermission(perm);
              if (perm === 'granted' && state.session?.userId) {
                void syncWebPushToken(state.session.userId);
              }
            }}
            onOpenHelpTopic={(topic) => setDirectHelpTopic(topic)}
            onRequestResetData={() => setConfirmAction('reset')}
            onRequestLogout={() => setConfirmAction('logout')}
            adEligibility={{
              homeBanner: homeBannerEligible,
              updatesNative: updatesNativeEligible,
              globalBanner: globalBannerEligible && !settingsOpen,
            }}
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
            prefillDraft={slivePrefillDraft}
            onPrefillDraftApplied={(nonce) =>
              setSlivePrefillDraft((prev) =>
                prev && prev.nonce === nonce ? null : prev
              )
            }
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
            onSendMessage={(
              threadId,
              text,
              replyToId,
              attachment,
              pendingFile,
              linkPreviewOptions
            ) =>
              handleSendMessage(
                threadId,
                text,
                replyToId,
                attachment,
                pendingFile,
                undefined,
                linkPreviewOptions
              )
            }
            onRetryMessage={handleRetryMessage}
            onForwardMessage={handleForwardMessage}
            onToggleReaction={handleToggleReaction}
            onDeleteMessage={handleDeleteMessage}
            onOpenStatusReply={handleOpenStatusFromReply}
            onTypingChange={(threadId, isTyping) => {
              transportRef.current?.sendTyping?.(threadId, isTyping);
            }}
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
        directoryUsers={directoryUsers}
        contacts={state.contacts ?? {}}
        isSyncingPhoneContacts={isSyncingPhoneContacts}
        onSyncPhoneContacts={handleSyncPhoneContacts}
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
        mode={drawerMode}
        profile={state.profile}
        connectionMode={state.serverConfig.mode}
        appConfig={appConfig}
        preferences={preferences}
        userEmail={state.profile.email}
        threads={state.threads}
        messages={state.messages}
        onClose={() => setSettingsOpen(false)}
        onUpdateProfile={handleUpdateProfile}
        onUpdatePreferences={handleUpdatePreferences}
        onNotificationPermissionSynced={(perm) => {
          setNotifPermission(perm);
          if (perm === 'granted' && state.session?.userId) {
            void syncWebPushToken(state.session.userId);
          }
        }}
        onRequestResetData={() => setConfirmAction('reset')}
        onRequestLogout={() => setConfirmAction('logout')}
        adEligible={globalBannerEligible}
      />

      {directHelpTopic && (
        <div className="fixed inset-0 z-50">
          <HelpAndAboutModals
            topic={directHelpTopic}
            profile={state.profile}
            connectionMode={state.serverConfig.mode}
            appConfig={appConfig}
            isEnglish={(preferences.language ?? 'id') === 'en'}
            onSelectTopic={(topic) => setDirectHelpTopic(topic)}
            onClose={() => setDirectHelpTopic(null)}
          />
        </div>
      )}

      <CallModal
        call={modalCallView}
        soundEnabled={preferences.notificationsAndSound}
        onAcceptIncoming={() => handleAcceptIncomingCall()}
        onRejectIncoming={() => handleRejectIncomingCall()}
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
            ? tApp.deleteGroupTitle(deleteTarget.thread.title)
            : tApp.deleteContactTitle(deleteTarget?.displayName ?? '')
        }
        description={
          deleteTarget?.kind === 'group'
            ? tApp.deleteGroupDesc
            : tApp.deleteContactDesc
        }
        confirmLabel={
          deleteTarget?.kind === 'group'
            ? tApp.deleteGroupConfirm
            : tApp.deleteContactConfirm
        }
        tone="danger"
        onConfirm={() => void handleConfirmDeleteTarget()}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={confirmAction === 'reset'}
        title={tApp.resetCacheTitle}
        description={tApp.resetCacheDesc}
        confirmLabel={tApp.resetCacheConfirm}
        tone="primary"
        onConfirm={handleConfirmResetData}
        onCancel={() => setConfirmAction(null)}
      />

      <ConfirmDialog
        open={confirmAction === 'logout'}
        title={tApp.logoutTitle}
        description={tApp.logoutDesc}
        confirmLabel={tApp.logoutConfirm}
        tone="danger"
        onConfirm={handleConfirmLogout}
        onCancel={() => setConfirmAction(null)}
      />

      <IncomingShareModal
        payload={incomingSharePayload}
        threads={state.threads}
        currentUserId={state.session.userId}
        connectionMode={state.serverConfig.mode}
        directoryUsers={directoryUsers}
        contacts={state.contacts ?? {}}
        dataSaverMode={preferences.dataSaverMode}
        onClose={() => {
          clearPendingShare(incomingSharePayload?.id);
          setIncomingSharePayload(null);
        }}
        onSendShare={handleSendIncomingShare}
      />

      <StatusViewerModal
        feed={quotedViewerFeed?.feed ?? null}
        initialIndex={quotedViewerFeed?.initialIndex ?? 0}
        profile={state.profile}
        connectionMode={state.serverConfig.mode}
        now={Date.now()}
        formatRemaining24h={(expiresAt) => {
          const diffMs = Math.max(0, expiresAt - Date.now());
          const hours = Math.floor(diffMs / 3_600_000);
          const mins = Math.floor((diffMs % 3_600_000) / 60_000);
          const statusTrans = getTranslation(activeUiLanguage).status;
          if (hours >= 1) return statusTrans.remainingHours(hours);
          return statusTrans.remainingMinutes(Math.max(1, mins));
        }}
        onMarkViewed={(statusId) => {
          if (!state.profile) return;
          const currentViewed = loadViewedStatusIds(state.profile.id);
          if (currentViewed.includes(statusId)) return;
          const nextViewed = [...currentViewed, statusId].slice(-200);
          saveViewedStatusIds(state.profile.id, nextViewed);
          if (state.serverConfig.mode === 'firebase') {
            void saveUserSyncSettingsFirestore(state.profile.id, {
              viewedStatusIds: nextViewed,
            }).catch(() => {});
          }
        }}
        onDeleteOwnStatus={(statusId) => {
          if (!state.profile) return;
          const nextOwn = loadActiveUserStatuses(state.profile.id).filter(
            (item) => item.id !== statusId
          );
          saveUserStatuses(state.profile.id, nextOwn);
          if (state.serverConfig.mode === 'firebase') {
            void deleteFirestoreStatus(state.profile.id, statusId).catch(() => {});
          }
          setQuotedViewerFeed(null);
        }}
        onReplyToStatus={async (replyParams) => {
          setQuotedViewerFeed(null);
          await handleReplyToStatus(replyParams);
        }}
        onClose={() => setQuotedViewerFeed(null)}
      />

      {backExitToastOverlay}
    </div>
  );
}

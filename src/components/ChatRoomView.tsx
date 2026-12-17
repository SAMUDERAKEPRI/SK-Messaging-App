import {
  AlertCircle,
  ArrowLeft,
  Check,
  Info,
  Loader2,
  Lock,
  MoreVertical,
  Pencil,
  Phone,
  ShieldCheck,
  Trash2,
  Users,
  Video,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  hasWebCryptoE2eeSupport,
  isValidE2eePublicKey,
} from '../services/e2eeService';
import type { FirestoreUserDirectoryEntry } from '../services/firestoreChatService';
import type {
  CallType,
  ChatMessage,
  ChatThread,
  ConnectionMode,
  ContactEntry,
  MessageAttachment,
  MessageStatusReply,
  NetworkState,
  UserAccountStatus,
} from '../types/messaging';
import { useNowTick } from '../hooks/useNowTick';
import { useRegisterBackOverlay } from '../utils/androidBackHandler';
import { saveAttachmentToDevice } from '../utils/imageAttachment';
import { canDeleteGroupThread } from '../utils/messagingLogic';
import { extractStatusReplyBodyText } from '../utils/statusReplyUtils';
import {
  formatLastSeenStatus,
  localizeGroupPresenceLabel,
  localizePrivateFallbackLabel,
  localizeThreadSubtitle,
} from '../utils/validation';
import { Avatar } from './Avatar';
import { BrandWordmark } from './BrandLogo';
import { ChatMediaViewer } from './ChatMediaViewer';
import { MessageBubble } from './MessageBubble';
import {
  MessageComposer,
  type ComposerLinkPreviewOptions,
  type ComposerPrefillDraft,
} from './MessageComposer';
import { ShareMessageModal, type ForwardTarget } from './ShareMessageModal';

interface ChatRoomViewProps {
  thread: ChatThread | null;
  messages: ChatMessage[];
  allThreads?: ChatThread[];
  directoryUsers?: FirestoreUserDirectoryEntry[];
  contacts?: Record<string, ContactEntry>;
  connectionMode?: ConnectionMode;
  currentUserId: string;
  currentUserStatus?: UserAccountStatus;
  isAdmin?: boolean;
  networkState: NetworkState;
  dataSaverMode?: boolean;
  canStartCall?: boolean;
  callDisabledReason?: string;
  resetVersion?: number;
  prefillDraft?: ComposerPrefillDraft | null;
  onPrefillDraftApplied?: (nonce: number) => void;
  onBackMobile: () => void;
  onStartCall?: (callType: CallType) => void;
  onOpenThreadManage?: (focus: 'edit' | 'view') => void;
  onRequestDeleteThread?: (thread: ChatThread) => void;
  onSendMessage: (
    threadId: string,
    text: string,
    replyToId?: string,
    attachment?: MessageAttachment,
    pendingFile?: File,
    linkPreviewOptions?: ComposerLinkPreviewOptions
  ) => void;
  onRetryMessage?: (message: ChatMessage) => void;
  onForwardMessage?: (
    target: ForwardTarget,
    sourceMessage: ChatMessage
  ) => Promise<void>;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onDeleteMessage: (messageId: string) => void;
  onOpenStatusReply?: (statusReply: MessageStatusReply) => Promise<boolean> | boolean | void;
  onTypingChange?: (threadId: string, isTyping: boolean) => void;
}

async function copyTextSafely(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback ke execCommand bila clipboard API dibatasi browser.
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function ChatRoomView({
  thread,
  messages,
  allThreads = [],
  directoryUsers = [],
  contacts = {},
  connectionMode = 'firebase',
  currentUserId,
  currentUserStatus = 'active',
  isAdmin = false,
  networkState,
  dataSaverMode = false,
  canStartCall = false,
  callDisabledReason,
  resetVersion = 0,
  prefillDraft,
  onPrefillDraftApplied,
  onBackMobile,
  onStartCall,
  onOpenThreadManage,
  onRequestDeleteThread,
  onSendMessage,
  onRetryMessage,
  onForwardMessage,
  onToggleReaction,
  onDeleteMessage,
  onOpenStatusReply,
  onTypingChange,
}: ChatRoomViewProps) {
  const { language, isEnglish, t } = useLanguage();
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [activeMenuMessageId, setActiveMenuMessageId] = useState<string | null>(null);
  const [headerMenuOpen, setHeaderMenuOpen] = useState<boolean>(false);
  const [previewMessageId, setPreviewMessageId] = useState<string | null>(null);
  const [shareTargetMessage, setShareTargetMessage] = useState<ChatMessage | null>(null);
  const [copyToast, setCopyToast] = useState<{
    message: string;
    tone: 'success' | 'info' | 'error';
  } | null>(null);
  const [lightboxSaveStatus, setLightboxSaveStatus] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');
  const [lightboxSaveNote, setLightboxSaveNote] = useState<string | null>(null);
  const [showE2eeDetails, setShowE2eeDetails] = useState(false);
  const now = useNowTick();

  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const lightboxSaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setReplyTo(null);
    setActiveMenuMessageId(null);
    setHeaderMenuOpen(false);
    setPreviewMessageId(null);
    setShareTargetMessage(null);
    setLightboxSaveStatus('idle');
    setLightboxSaveNote(null);
    setShowE2eeDetails(false);
  }, [thread?.id, resetVersion]);

  useEffect(() => {
    setLightboxSaveStatus('idle');
    setLightboxSaveNote(null);
    if (lightboxSaveTimerRef.current !== null) {
      window.clearTimeout(lightboxSaveTimerRef.current);
      lightboxSaveTimerRef.current = null;
    }
  }, [previewMessageId]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (lightboxSaveTimerRef.current !== null) {
        window.clearTimeout(lightboxSaveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!activeMenuMessageId && !headerMenuOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveMenuMessageId(null);
        setHeaderMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeMenuMessageId, headerMenuOpen]);

  useRegisterBackOverlay(headerMenuOpen, () => setHeaderMenuOpen(false));
  useRegisterBackOverlay(Boolean(activeMenuMessageId), () => setActiveMenuMessageId(null));
  useRegisterBackOverlay(Boolean(shareTargetMessage), () => setShareTargetMessage(null));

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    const container = messagesContainerRef.current;
    if (!container) return;
    container.scrollTo({ top: container.scrollHeight, behavior });
  };

  useEffect(() => {
    scrollToBottom('smooth');
  }, [thread?.id, messages.length, thread?.isTyping]);

  useEffect(() => {
    if (!thread?.id || typeof window === 'undefined' || !window.visualViewport) return;
    const handleViewportResize = () => {
      scrollToBottom('auto');
    };
    window.visualViewport.addEventListener('resize', handleViewportResize);
    return () => {
      window.visualViewport?.removeEventListener('resize', handleViewportResize);
    };
  }, [thread?.id]);

  const messageMap = useMemo(() => {
    const map = new Map<string, ChatMessage>();
    for (const msg of messages) {
      map.set(msg.id, msg);
    }
    return map;
  }, [messages]);

  const mediaMessages = useMemo(
    () =>
      messages.filter(
        (m) =>
          m.attachment?.kind === 'image' &&
          Boolean(m.attachment.downloadUrl || m.attachment.dataUrl)
      ),
    [messages]
  );

  const isGroup = thread?.type === 'group';
  const contactUid =
    thread?.peerUserId ??
    thread?.participantIds?.find((id) => id !== currentUserId) ??
    thread?.id ??
    '';
  const isSelfNotes = Boolean(thread?.type === 'private' && contactUid === currentUserId);

  const peerDirectoryEntry = useMemo(
    () =>
      thread && !isGroup && !isSelfNotes
        ? directoryUsers.find((u) => u.uid === contactUid)
        : undefined,
    [contactUid, directoryUsers, isGroup, isSelfNotes, thread]
  );

  const previewMessage = previewMessageId ? messageMap.get(previewMessageId) ?? null : null;

  const showToast = (
    messageText: string,
    tone: 'success' | 'info' | 'error' = 'success'
  ) => {
    setCopyToast({ message: messageText, tone });
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyToast(null);
      copyTimerRef.current = null;
    }, 2600);
  };

  const handleCopyMessage = async (target: ChatMessage) => {
    const cleanText = extractStatusReplyBodyText(target.text);
    const content = cleanText || target.attachment?.fileName || '';
    if (!content) return;
    const ok = await copyTextSafely(content);
    showToast(
      ok
        ? isEnglish
          ? 'Message text copied to clipboard'
          : 'Teks pesan disalin ke papan klip'
        : isEnglish
          ? 'Failed to copy text'
          : 'Gagal menyalin teks',
      ok ? 'success' : 'error'
    );
  };

  const handleSaveAttachment = async (
    attachment: MessageAttachment,
    fromLightbox = false,
    onProgress?: (percent: number) => void
  ): Promise<boolean> => {
    const mediaWord =
      attachment.kind === 'file' ? (isEnglish ? 'file' : 'berkas') : 'media';
    const savingText = isEnglish
      ? `Saving ${mediaWord} to device...`
      : `Sedang menyimpan ${mediaWord} ke perangkat...`;
    if (fromLightbox) {
      if (lightboxSaveTimerRef.current !== null) {
        window.clearTimeout(lightboxSaveTimerRef.current);
        lightboxSaveTimerRef.current = null;
      }
      setLightboxSaveStatus('saving');
      setLightboxSaveNote(savingText);
    } else {
      showToast(savingText, 'info');
    }

    const result = await saveAttachmentToDevice(attachment, { onProgress });
    if (result.ok) {
      const successMsg =
        result.target === 'android'
          ? attachment.kind === 'file'
            ? isEnglish
              ? `Saved to Downloads/SMessaging (${result.fileName})`
              : `Tersimpan di Unduhan/SMessaging (${result.fileName})`
            : isEnglish
              ? `Saved to Gallery/SMessaging (${result.fileName})`
              : `Tersimpan di Galeri/SMessaging (${result.fileName})`
          : t.bubble.saveSuccess(result.fileName);
      showToast(successMsg, 'success');
      if (fromLightbox) {
        setLightboxSaveStatus('saved');
        setLightboxSaveNote(successMsg);
        lightboxSaveTimerRef.current = window.setTimeout(() => {
          setLightboxSaveStatus('idle');
          setLightboxSaveNote(null);
          lightboxSaveTimerRef.current = null;
        }, 2800);
      }
      return true;
    }

    const errorMsg =
      result.error ||
      (isEnglish
        ? `Failed to save ${mediaWord} to device.`
        : `Gagal menyimpan ${mediaWord} ke perangkat.`);
    showToast(errorMsg, 'error');
    if (fromLightbox) {
      setLightboxSaveStatus('error');
      setLightboxSaveNote(errorMsg);
      lightboxSaveTimerRef.current = window.setTimeout(() => {
        setLightboxSaveStatus('idle');
        lightboxSaveTimerRef.current = null;
      }, 3200);
    }
    return false;
  };

  const handleDelete = (target: ChatMessage) => {
    if (
      replyTo &&
      (replyTo.id === target.id || replyTo.clientTempId === target.clientTempId)
    ) {
      setReplyTo(null);
    }
    setActiveMenuMessageId(null);
    onDeleteMessage(target.id);
  };

  if (!thread) {
    return (
      <section
        aria-label={isEnglish ? 'Chat room' : 'Ruang obrolan'}
        className="sk-chat-wallpaper flex h-full flex-1 flex-col items-center justify-center px-6 text-center"
      >
        <div className="rounded-3xl border border-sky-100 bg-white/95 px-8 py-7 shadow-[0_20px_50px_-12px_rgba(10,37,64,0.08)] backdrop-blur-xs">
          <BrandWordmark size="lg" showMark showTagline />
          <h2 className="font-display mt-4 text-base font-bold text-[#0A2540]">
            {t.chatRoom.emptyTitle}
          </h2>
          <p className="mt-1.5 max-w-sm text-sm text-[#52667A]">
            {t.chatRoom.emptyDescription}
          </p>
          <p className="mt-4 text-xs font-medium text-[#52667A]">
            {isEnglish ? 'Real-time communication app' : 'Aplikasi komunikasi real-time'}
          </p>
        </div>
      </section>
    );
  }

  const typingLabel =
    thread.type === 'group' && thread.typingUserName
      ? t.chats.typingWithName(thread.typingUserName)
      : t.chats.typing;

  const presenceText = thread.isTyping
    ? typingLabel
    : thread.type === 'private'
      ? formatLastSeenStatus(
          thread.isOnline,
          thread.lastSeenAt,
          localizePrivateFallbackLabel(thread.lastSeenLabel, language),
          now,
          language
        )
      : localizeGroupPresenceLabel(
          {
            participantCount: thread.participantCount,
            members: thread.members,
            lastSeenLabel: thread.lastSeenLabel,
          },
          language
        );

  const roomSubtitle = localizeThreadSubtitle(thread.subtitle, language);
  const isPrivatePeerE2eeActive =
    !isGroup &&
    !isSelfNotes &&
    connectionMode === 'firebase' &&
    hasWebCryptoE2eeSupport() &&
    isValidE2eePublicKey(peerDirectoryEntry?.e2eePublicKey);
  const canDeleteGroup = canDeleteGroupThread(thread, {
    uid: currentUserId,
    role: isAdmin ? 'admin' : 'member',
    status: currentUserStatus,
  });

  return (
    <section
      key={thread.id}
      aria-label={isEnglish ? `Chat room ${thread.title}` : `Ruang obrolan ${thread.title}`}
      className="sk-screen-enter sk-chat-wallpaper relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
      onClick={() => {
        if (activeMenuMessageId) {
          setActiveMenuMessageId(null);
        }
        if (headerMenuOpen) {
          setHeaderMenuOpen(false);
        }
      }}
    >
      {/* Header gelap khas SMessaging (#0A2540) */}
      <header className="relative flex shrink-0 items-center justify-between gap-3 bg-[#0A2540] px-3 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 text-white shadow-xs sm:px-5 sm:py-3">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onBackMobile}
            aria-label={t.chatRoom.backToListAria}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10 md:hidden"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onOpenThreadManage?.('view')}
            aria-label={isGroup ? t.chatRoom.manageGroupTitle : t.chatRoom.contactDetailsTitle}
            className="flex min-w-0 items-center gap-2.5 rounded-xl px-1.5 py-1 text-left transition-colors hover:bg-white/10 sm:gap-3"
          >
            <Avatar
              name={thread.title}
              colorClass={thread.avatarColor}
              size="md"
              isOnline={thread.isOnline}
              showPresence={thread.type === 'private'}
            />

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                {thread.type === 'group' && (
                  <Users className="h-3.5 w-3.5 shrink-0 text-sky-200" aria-hidden="true" />
                )}
                <h1 className="truncate text-sm font-bold text-white sm:text-base">
                  {thread.title}
                </h1>
                {isPrivatePeerE2eeActive && (
                  <span
                    title={
                      isEnglish
                        ? 'End-to-End Encrypted (ECDH P-256 + AES-256-GCM)'
                        : 'Terenkripsi End-to-End (ECDH P-256 + AES-256-GCM)'
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-200 ring-1 ring-emerald-300/35"
                  >
                    <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                    <span className="hidden sm:inline">E2EE</span>
                  </span>
                )}
              </div>
              <p
                className={`truncate text-xs ${
                  thread.isTyping
                    ? 'font-semibold text-[#00D2FF]'
                    : thread.isOnline && thread.type === 'private'
                      ? 'font-medium text-emerald-300'
                      : 'text-sky-200/80'
                }`}
              >
                {presenceText}
                {roomSubtitle ? ` · ${roomSubtitle}` : ''}
              </p>
            </div>
          </button>
        </div>

        <div className="relative flex shrink-0 items-center gap-1">
          <button
            type="button"
            disabled={!canStartCall || !onStartCall}
            onClick={() => onStartCall?.('audio')}
            aria-label={
              canStartCall
                ? t.calls.voiceCallToAria(thread.title)
                : callDisabledReason || t.app.callDisabledGroup
            }
            title={
              canStartCall
                ? t.chatRoom.voiceCallTitle
                : callDisabledReason || t.app.callDisabledGroup
            }
            className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
              canStartCall && onStartCall
                ? 'text-white hover:bg-white/15 active:bg-white/20'
                : 'cursor-not-allowed text-sky-200/40'
            }`}
          >
            <Phone className="h-4.5 w-4.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={!canStartCall || !onStartCall}
            onClick={() => onStartCall?.('video')}
            aria-label={
              canStartCall
                ? t.calls.videoCallToAria(thread.title)
                : callDisabledReason || t.app.callDisabledGroup
            }
            title={
              canStartCall
                ? t.chatRoom.videoCallTitle
                : callDisabledReason || t.app.callDisabledGroup
            }
            className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
              canStartCall && onStartCall
                ? 'text-white hover:bg-white/15 active:bg-white/20'
                : 'cursor-not-allowed text-sky-200/40'
            }`}
          >
            <Video className="h-4.5 w-4.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setHeaderMenuOpen((prev) => !prev);
            }}
            aria-label={t.chatRoom.moreOptionsAria}
            aria-expanded={headerMenuOpen}
            title={t.chatRoom.moreOptionsAria}
            className="flex h-10 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 active:bg-white/20"
          >
            <MoreVertical className="h-4.5 w-4.5" aria-hidden="true" />
          </button>

          {headerMenuOpen && (
            <div
              role="menu"
              onClick={(e) => e.stopPropagation()}
              className="absolute top-12 right-0 z-30 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 text-slate-800 shadow-xl"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setHeaderMenuOpen(false);
                  onOpenThreadManage?.('view');
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-medium text-[#0A2540] transition-colors hover:bg-sky-50"
              >
                <Info className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                <span>
                  {isGroup ? t.chatRoom.manageGroupTitle : t.chatRoom.contactDetailsTitle}
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setHeaderMenuOpen(false);
                  onOpenThreadManage?.('edit');
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-medium text-[#0A2540] transition-colors hover:bg-sky-50"
              >
                <Pencil className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                <span>
                  {isGroup ? t.manageModal.editGroupNameLabel : t.chatRoom.editContactName}
                </span>
              </button>

              {((isGroup && canDeleteGroup) || (!isGroup && !isSelfNotes)) && (
                <>
                  <div className="my-1 border-t border-slate-100" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      onRequestDeleteThread?.(thread);
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {isGroup ? t.chatRoom.deleteGroupMenu : t.chatRoom.deleteContactMenu}
                    </span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </header>

      {!canStartCall && callDisabledReason && (
        <div className="border-b border-slate-200/80 bg-white/90 px-4 py-1.5 text-center text-[11px] text-slate-500">
          {callDisabledReason}
        </div>
      )}

      {copyToast && (
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-none fixed top-16 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white shadow-lg ${
            copyToast.tone === 'error'
              ? 'bg-rose-700'
              : copyToast.tone === 'info'
                ? 'bg-[#0077B6]'
                : 'bg-[#0A2540]'
          }`}
        >
          {copyToast.tone === 'error' ? (
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-200" aria-hidden="true" />
          ) : copyToast.tone === 'info' ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-sky-200" aria-hidden="true" />
          ) : (
            <Check className="h-3.5 w-3.5 shrink-0 text-[#00D2FF]" aria-hidden="true" />
          )}
          <span className="truncate">{copyToast.message}</span>
        </div>
      )}

      <div
        ref={messagesContainerRef}
        className="custom-scrollbar min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 py-4 sm:px-6 sm:py-5"
      >
        <div className="mb-1 text-center">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowE2eeDetails((prev) => !prev);
            }}
            aria-expanded={showE2eeDetails}
            className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
              isPrivatePeerE2eeActive
                ? 'bg-emerald-100/85 text-emerald-950 hover:bg-emerald-200/85'
                : 'bg-sky-100/80 text-[#0A2540]/85 hover:bg-sky-200/80'
            }`}
          >
            {isPrivatePeerE2eeActive ? (
              <Lock className="h-3 w-3 shrink-0 text-emerald-700" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-3 w-3 shrink-0 text-[#0369A1]" aria-hidden="true" />
            )}
            <span className="truncate">
              {isPrivatePeerE2eeActive
                ? isEnglish
                  ? '1-to-1 End-to-End Encrypted (ECDH P-256 + AES-256-GCM)'
                  : 'Enkripsi End-to-End 1-ke-1 aktif (ECDH P-256 + AES-256-GCM)'
                : isGroup || isSelfNotes
                  ? isEnglish
                    ? 'Protected with HTTPS/TLS transport & account access rules'
                    : 'Dilindungi transport HTTPS/TLS & kontrol akses akun'
                  : isEnglish
                    ? 'Secured in transit with HTTPS/TLS · E2EE activates once both devices update'
                    : 'Aman via HTTPS/TLS · E2EE aktif otomatis setelah kedua perangkat masuk ulang'}
            </span>
          </button>

          {showE2eeDetails && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="mx-auto mt-2 max-w-md rounded-2xl border border-sky-200/80 bg-white/95 px-4 py-3 text-left text-xs leading-relaxed text-[#475569] shadow-xs"
            >
              <p className="font-semibold text-[#0A2540]">
                {isPrivatePeerE2eeActive
                  ? isEnglish
                    ? 'Device-to-Device Encryption Active'
                    : 'Enkripsi Perangkat-ke-Perangkat Aktif'
                  : isEnglish
                    ? 'Transport & Access Security'
                    : 'Keamanan Transport & Akses'}
              </p>
              <p className="mt-1">
                {isPrivatePeerE2eeActive
                  ? isEnglish
                    ? '1-to-1 text messages are encrypted on your device using ECDH P-256 key exchange and AES-256-GCM before leaving your phone or browser. Private keys stay only on your device, and Admins cannot read encrypted message contents.'
                    : 'Pesan teks 1-ke-1 dienkripsi di perangkat Anda menggunakan pertukaran kunci ECDH P-256 dan AES-256-GCM sebelum dikirim. Kunci privat tersimpan lokal di perangkat saja; Admin maupun server tidak dapat membaca isi pesan terenkripsi.'
                  : isGroup || isSelfNotes
                    ? isEnglish
                      ? 'Group chats and notes are transmitted over HTTPS/TLS, while voice and video calls use WebRTC DTLS-SRTP media encryption.'
                      : 'Percakapan grup dan catatan pribadi dikirim melalui HTTPS/TLS, sedangkan panggilan suara dan video dilindungi enkripsi media WebRTC DTLS-SRTP.'
                    : isEnglish
                      ? 'Your device is ready for E2EE. Once your contact opens SMessaging on a supported browser or app to publish their device public key, 1-to-1 messages upgrade automatically to ECDH P-256 + AES-256-GCM.'
                      : 'Perangkat Anda sudah siap E2EE. Begitu kontak Anda membuka SMessaging untuk menyinkronkan kunci publik perangkatnya, pesan 1-ke-1 otomatis memakai enkripsi ECDH P-256 + AES-256-GCM.'}
              </p>
            </div>
          )}
        </div>

        {messages.length === 0 ? (
          <div className="mx-auto my-8 max-w-sm rounded-3xl border border-sky-100 bg-white/95 p-5 text-center shadow-2xs">
            <p className="text-sm font-semibold text-[#0A2540]">
              {t.chatRoom.emptyThreadMessages}
            </p>
            <p className="mt-1 text-xs text-[#52667A]">
              {isEnglish
                ? 'Start chatting by typing a message, attaching a photo, or sending files (.zip/documents) below.'
                : 'Mulai percakapan dengan menulis pesan, melampirkan foto, atau mengirim berkas (.zip/dokumen) di bawah.'}
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <MessageBubble
              key={msg.clientTempId || msg.id}
              message={msg}
              isOwn={msg.senderId === currentUserId}
              isGroup={thread.type === 'group'}
              threadTitle={thread.title}
              currentUserId={currentUserId}
              replyToMessage={msg.replyToId ? messageMap.get(msg.replyToId) : undefined}
              isMenuOpen={activeMenuMessageId === msg.id}
              onToggleMenu={(id) =>
                setActiveMenuMessageId((prev) => (prev === id ? null : id))
              }
              onCloseMenu={() => setActiveMenuMessageId(null)}
              onReply={(target) => setReplyTo(target)}
              onCopy={(target) => void handleCopyMessage(target)}
              onShare={(target) => setShareTargetMessage(target)}
              onDelete={handleDelete}
              onRetryMessage={onRetryMessage}
              onToggleReaction={onToggleReaction}
              onOpenStatusReply={
                onOpenStatusReply
                  ? (statusReply) => {
                      void Promise.resolve(onOpenStatusReply(statusReply)).then(
                        (opened) => {
                          if (opened === false) {
                            showToast(
                              isEnglish
                                ? 'This status has expired or is no longer available'
                                : 'Status ini sudah kedaluwarsa atau tidak lagi tersedia',
                              'info'
                            );
                          }
                        }
                      );
                    }
                  : undefined
              }
              onPreviewAttachment={(_att, msg) => setPreviewMessageId(msg.id)}
              onSaveAttachment={(att, onProgress) => handleSaveAttachment(att, false, onProgress)}
              onImageLoaded={() => scrollToBottom('smooth')}
              now={now}
            />
          ))
        )}

        {thread.isTyping && (
          <div className="flex items-center gap-2 pt-1">
            <div className="inline-flex items-center gap-1 rounded-full border border-sky-100 bg-white px-3 py-2 shadow-2xs">
              <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[#00B4F0]" />
              <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[#00B4F0]" />
              <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[#00B4F0]" />
            </div>
            <span className="text-xs font-medium text-[#52667A]">
              {thread.type === 'group'
                ? thread.typingUserName
                  ? t.chats.typingWithName(thread.typingUserName)
                  : isEnglish
                    ? 'Group member is typing...'
                    : 'Anggota grup sedang mengetik...'
                : t.chats.typingWithName(thread.title)}
            </span>
          </div>
        )}

        <div ref={bottomAnchorRef} />
      </div>

      <MessageComposer
        threadId={thread.id}
        resetVersion={resetVersion}
        networkState={networkState}
        dataSaverMode={dataSaverMode}
        replyTo={replyTo}
        prefillDraft={prefillDraft}
        onPrefillDraftApplied={onPrefillDraftApplied}
        onCancelReply={() => setReplyTo(null)}
        onTypingChange={(isTyping) => onTypingChange?.(thread.id, isTyping)}
        onSend={(text, attachment, pendingFile, linkPreviewOptions) => {
          onSendMessage(
            thread.id,
            text,
            replyTo?.id,
            attachment,
            pendingFile,
            linkPreviewOptions
          );
          setReplyTo(null);
        }}
      />

      <ChatMediaViewer
        message={previewMessage}
        mediaMessages={mediaMessages}
        currentUserId={currentUserId}
        saveStatus={lightboxSaveStatus}
        saveNote={lightboxSaveNote}
        onSelectMessage={(msg) => setPreviewMessageId(msg.id)}
        onClose={() => setPreviewMessageId(null)}
        onForward={(msg) => setShareTargetMessage(msg)}
        onSaveAttachment={(att) => handleSaveAttachment(att, true)}
        onDeleteMessage={handleDelete}
        onToggleReaction={onToggleReaction}
        onQuickReply={(targetMsg, replyTextValue) => {
          onSendMessage(thread.id, replyTextValue, targetMsg.id);
        }}
      />

      <ShareMessageModal
        message={shareTargetMessage}
        threads={allThreads}
        currentThreadId={thread.id}
        currentUserId={currentUserId}
        connectionMode={connectionMode}
        directoryUsers={directoryUsers}
        contacts={contacts}
        onClose={() => setShareTargetMessage(null)}
        onForward={async (target, sourceMessage) => {
          if (onForwardMessage) {
            await onForwardMessage(target, sourceMessage);
          }
        }}
        onCopyFallback={async (text) => {
          await copyTextSafely(text);
        }}
        onNotifyToast={showToast}
      />
    </section>
  );
}

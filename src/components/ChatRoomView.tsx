import {
  AlertCircle,
  ArrowLeft,
  Check,
  Download,
  Info,
  Loader2,
  MoreVertical,
  Pencil,
  Phone,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import type { FirestoreUserDirectoryEntry } from '../services/firestoreChatService';
import type {
  CallType,
  ChatMessage,
  ChatThread,
  ConnectionMode,
  ContactEntry,
  MessageAttachment,
  NetworkState,
  UserAccountStatus,
} from '../types/messaging';
import { useNowTick } from '../hooks/useNowTick';
import { useRegisterBackOverlay } from '../utils/androidBackHandler';
import { formatFileSizeLabel, saveAttachmentToDevice } from '../utils/imageAttachment';
import { canDeleteGroupThread } from '../utils/messagingLogic';
import { formatLastSeenStatus, sanitizeContactSubtitle } from '../utils/validation';
import { Avatar } from './Avatar';
import { BrandWordmark } from './BrandLogo';
import { MessageBubble } from './MessageBubble';
import { MessageComposer, type ComposerPrefillDraft } from './MessageComposer';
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
    pendingFile?: File
  ) => void;
  onRetryMessage?: (message: ChatMessage) => void;
  onForwardMessage?: (
    target: ForwardTarget,
    sourceMessage: ChatMessage
  ) => Promise<void>;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onDeleteMessage: (messageId: string) => void;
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
  onTypingChange,
}: ChatRoomViewProps) {
  const { language, isEnglish, t } = useLanguage();
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [activeMenuMessageId, setActiveMenuMessageId] = useState<string | null>(null);
  const [headerMenuOpen, setHeaderMenuOpen] = useState<boolean>(false);
  const [previewAttachment, setPreviewAttachment] = useState<MessageAttachment | null>(
    null
  );
  const [shareTargetMessage, setShareTargetMessage] = useState<ChatMessage | null>(null);
  const [copyToast, setCopyToast] = useState<{
    message: string;
    tone: 'success' | 'info' | 'error';
  } | null>(null);
  const [lightboxSaveStatus, setLightboxSaveStatus] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');
  const [lightboxSaveNote, setLightboxSaveNote] = useState<string | null>(null);
  const now = useNowTick();

  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const lightboxSaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setReplyTo(null);
    setActiveMenuMessageId(null);
    setHeaderMenuOpen(false);
    setPreviewAttachment(null);
    setShareTargetMessage(null);
    setLightboxSaveStatus('idle');
    setLightboxSaveNote(null);
  }, [thread?.id, resetVersion]);

  useEffect(() => {
    setLightboxSaveStatus('idle');
    setLightboxSaveNote(null);
    if (lightboxSaveTimerRef.current !== null) {
      window.clearTimeout(lightboxSaveTimerRef.current);
      lightboxSaveTimerRef.current = null;
    }
  }, [previewAttachment]);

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
    if (!previewAttachment && !activeMenuMessageId && !headerMenuOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewAttachment(null);
        setActiveMenuMessageId(null);
        setHeaderMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [previewAttachment, activeMenuMessageId, headerMenuOpen]);

  useRegisterBackOverlay(headerMenuOpen, () => setHeaderMenuOpen(false));
  useRegisterBackOverlay(Boolean(activeMenuMessageId), () => setActiveMenuMessageId(null));
  useRegisterBackOverlay(Boolean(shareTargetMessage), () => setShareTargetMessage(null));
  useRegisterBackOverlay(Boolean(previewAttachment), () => setPreviewAttachment(null));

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
    const content = target.text.trim() || target.attachment?.fileName || '';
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
          thread.lastSeenLabel,
          Date.now(),
          language
        )
      : thread.lastSeenLabel;

  const isGroup = thread.type === 'group';
  const roomSubtitle = isGroup ? thread.subtitle : sanitizeContactSubtitle(thread.subtitle);
  const contactUid = thread.peerUserId ?? thread.id;
  const isSelfNotes = thread.type === 'private' && contactUid === currentUserId;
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
          <span className="inline-block rounded-full bg-sky-100/80 px-3 py-1 text-[11px] font-medium text-[#0A2540]/80">
            {isEnglish
              ? 'Conversations are secured and synced on SMessaging'
              : 'Percakapan aman dan tersinkronisasi di SMessaging'}
          </span>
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
              onPreviewAttachment={(att) => setPreviewAttachment(att)}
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
        onSend={(text, attachment, pendingFile) => {
          onSendMessage(thread.id, text, replyTo?.id, attachment, pendingFile);
          setReplyTo(null);
        }}
      />

      {previewAttachment && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.bubble.viewPhotoAria(previewAttachment.fileName)}
          onClick={() => setPreviewAttachment(null)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/90 p-3 backdrop-blur-xs sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-900 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 text-white">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {previewAttachment.fileName}
                </p>
                <p className="text-xs text-slate-400 tabular-nums">
                  {formatFileSizeLabel(previewAttachment.sizeBytes)}
                  {previewAttachment.width && previewAttachment.height
                    ? ` · ${previewAttachment.width} × ${previewAttachment.height} px`
                    : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={lightboxSaveStatus === 'saving'}
                  onClick={() => void handleSaveAttachment(previewAttachment, true)}
                  aria-label={t.bubble.saveImageAria}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-white transition-colors ${
                    lightboxSaveStatus === 'saved'
                      ? 'bg-emerald-600'
                      : lightboxSaveStatus === 'error'
                        ? 'bg-rose-600 hover:bg-rose-700'
                        : 'bg-[#0099E5] hover:bg-[#0082C8] disabled:opacity-70'
                  }`}
                >
                  {lightboxSaveStatus === 'saving' ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : lightboxSaveStatus === 'saved' ? (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  ) : lightboxSaveStatus === 'error' ? (
                    <AlertCircle className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Download className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {lightboxSaveStatus === 'saving'
                      ? t.bubble.savingLabel
                      : lightboxSaveStatus === 'saved'
                        ? isEnglish
                          ? 'Saved'
                          : 'Tersimpan'
                        : lightboxSaveStatus === 'error'
                          ? t.common.retry
                          : t.common.save}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewAttachment(null)}
                  aria-label={t.bubble.closeLightboxAria}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {lightboxSaveNote && (
              <div
                role="status"
                aria-live="polite"
                className={`border-b px-4 py-2 text-xs font-medium ${
                  lightboxSaveStatus === 'error'
                    ? 'border-rose-500/30 bg-rose-950/80 text-rose-200'
                    : lightboxSaveStatus === 'saved'
                      ? 'border-emerald-500/30 bg-emerald-950/70 text-emerald-200'
                      : 'border-sky-500/20 bg-sky-950/70 text-sky-200'
                }`}
              >
                {lightboxSaveNote}
              </div>
            )}

            <div className="flex flex-1 items-center justify-center overflow-auto bg-black/50 p-3 sm:p-5">
              <img
                src={previewAttachment.downloadUrl || previewAttachment.dataUrl}
                alt={previewAttachment.fileName}
                referrerPolicy="no-referrer"
                className="max-h-[76dvh] w-auto max-w-full rounded-lg object-contain shadow-lg"
              />
            </div>
          </div>
        </div>
      )}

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

import {
  AlertCircle,
  Camera,
  Check,
  CheckCheck,
  Clock,
  Copy,
  CornerUpLeft,
  Download,
  ExternalLink,
  FileArchive,
  FileText,
  Globe,
  ImageIcon,
  ImageOff,
  Loader2,
  Lock,
  Play,
  RotateCcw,
  Share2,
  SmilePlus,
  Trash2,
  Video,
} from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { getCachedLinkPreview, resolveLinkPreview } from '../services/linkPreviewService';
import {
  QUICK_REACTION_EMOJIS,
  type ChatMessage,
  type MessageAttachment,
  type MessageLinkPreview,
  type MessageStatus,
  type MessageStatusReply,
} from '../types/messaging';
import {
  extractFileExtension,
  formatFileSizeLabel,
  isZipAttachment,
} from '../utils/imageAttachment';
import {
  extractPrimaryUrlFromText,
  parseMessageTokens,
  stripRedundantPreviewUrl,
} from '../utils/messageText';
import { isSystemChatMessage } from '../utils/messagingLogic';
import { isSingleEmojiText, parseStatusReplyMessage } from '../utils/statusReplyUtils';
import { formatChatTimestamp, formatFullDateTime } from '../utils/validation';

interface MessageBubbleProps {
  message: ChatMessage;
  isOwn: boolean;
  isGroup: boolean;
  threadTitle?: string;
  currentUserId: string;
  replyToMessage?: ChatMessage;
  isMenuOpen: boolean;
  onToggleMenu: (messageId: string) => void;
  onCloseMenu: () => void;
  onReply: (message: ChatMessage) => void;
  onCopy: (message: ChatMessage) => void;
  onShare: (message: ChatMessage) => void;
  onDelete: (message: ChatMessage) => void;
  onRetryMessage?: (message: ChatMessage) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onOpenStatusReply?: (statusReply: MessageStatusReply) => void;
  onPreviewAttachment?: (attachment: MessageAttachment, message: ChatMessage) => void;
  onSaveAttachment?: (
    attachment: MessageAttachment,
    onProgress?: (percent: number) => void
  ) => Promise<boolean>;
  onImageLoaded?: () => void;
  now?: number;
}

function StatusTicks({ status }: { status: MessageStatus }) {
  const { isEnglish, t } = useLanguage();
  switch (status) {
    case 'queued':
      return (
        <span
          className="inline-flex items-center gap-0.5 text-amber-700"
          title={t.bubble.statusQueued}
        >
          <Clock className="h-3 w-3" aria-hidden="true" />
          <span className="text-[10px] font-medium">{isEnglish ? 'Queued' : 'Antre'}</span>
        </span>
      );
    case 'sending':
      return (
        <span className="inline-flex items-center" title={t.bubble.statusSending}>
          <Loader2 className="h-3 w-3 animate-spin text-[#0077B6]" aria-hidden="true" />
        </span>
      );
    case 'sent':
      return (
        <span className="inline-flex items-center text-[#4A6B86]" title={t.bubble.statusSent}>
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      );
    case 'delivered':
      return (
        <span className="inline-flex items-center text-[#4A6B86]" title={t.bubble.statusDelivered}>
          <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      );
    case 'read':
      return (
        <span className="inline-flex items-center text-[#0088CC]" title={t.bubble.statusRead}>
          <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      );
  }
}

export function MessageBubble({
  message,
  isOwn,
  isGroup,
  threadTitle,
  currentUserId,
  replyToMessage,
  isMenuOpen,
  onToggleMenu,
  onCloseMenu,
  onReply,
  onCopy,
  onShare,
  onDelete,
  onRetryMessage,
  onToggleReaction,
  onOpenStatusReply,
  onPreviewAttachment,
  onSaveAttachment,
  onImageLoaded,
  now,
}: MessageBubbleProps) {
  const { language, isEnglish, t } = useLanguage();
  const imageSrc = message.attachment?.downloadUrl || message.attachment?.dataUrl || '';
  const [imageBroken, setImageBroken] = useState(false);
  const [imageReloadKey, setImageReloadKey] = useState(0);
  const [statusThumbBroken, setStatusThumbBroken] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveProgress, setSaveProgress] = useState<number | null>(null);
  const saveResetTimerRef = useRef<number | null>(null);

  const parsedStatusReply = useMemo(
    () =>
      parseStatusReplyMessage(
        message,
        isOwn ? threadTitle || message.senderName : message.senderName
      ),
    [isOwn, message, threadTitle]
  );

  const displayBodyText = parsedStatusReply
    ? parsedStatusReply.bodyText
    : message.text;

  const isEnlargedSingleEmoji = useMemo(
    () => Boolean(parsedStatusReply && isSingleEmojiText(displayBodyText)),
    [displayBodyText, parsedStatusReply]
  );

  const primaryUrl = useMemo(
    () => message.linkPreview?.url ?? extractPrimaryUrlFromText(displayBodyText),
    [displayBodyText, message.linkPreview?.url]
  );

  const [resolvedLinkPreview, setResolvedLinkPreview] =
    useState<MessageLinkPreview | null>(
      () => message.linkPreview ?? (primaryUrl ? getCachedLinkPreview(primaryUrl) : null)
    );
  const [previewImageBroken, setPreviewImageBroken] = useState(false);

  const visibleBodyText = useMemo(
    () =>
      resolvedLinkPreview
        ? stripRedundantPreviewUrl(displayBodyText, resolvedLinkPreview)
        : displayBodyText,
    [displayBodyText, resolvedLinkPreview]
  );

  const messageTokens = useMemo(
    () => (visibleBodyText.trim() ? parseMessageTokens(visibleBodyText) : []),
    [visibleBodyText]
  );

  useEffect(() => {
    setImageBroken(false);
  }, [imageSrc]);

  useEffect(() => {
    setStatusThumbBroken(false);
  }, [parsedStatusReply?.quotedStatus.mediaUrl]);

  useEffect(() => {
    setPreviewImageBroken(false);
    if (message.e2eeDecryptionFailed) {
      setResolvedLinkPreview(null);
      return;
    }
    if (message.linkPreview && message.linkPreview.status === 'ready') {
      setResolvedLinkPreview(message.linkPreview);
      return;
    }
    if (!primaryUrl) {
      setResolvedLinkPreview(message.linkPreview ?? null);
      return;
    }

    const cached = getCachedLinkPreview(primaryUrl);
    if (cached && cached.status === 'ready') {
      setResolvedLinkPreview(cached);
      return;
    }

    setResolvedLinkPreview(message.linkPreview ?? cached ?? null);

    const controller = new AbortController();
    let active = true;

    void resolveLinkPreview(primaryUrl, { signal: controller.signal }).then((fetched) => {
      if (active && fetched) {
        setResolvedLinkPreview(fetched);
      }
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [message.linkPreview, primaryUrl]);

  useEffect(() => {
    setPreviewImageBroken(false);
  }, [resolvedLinkPreview?.imageUrl]);

  useEffect(() => {
    return () => {
      if (saveResetTimerRef.current !== null) {
        window.clearTimeout(saveResetTimerRef.current);
      }
    };
  }, []);

  const handleTriggerSaveAttachment = async () => {
    if (!message.attachment || !onSaveAttachment || saveState === 'saving') return;
    if (saveResetTimerRef.current !== null) {
      window.clearTimeout(saveResetTimerRef.current);
      saveResetTimerRef.current = null;
    }
    setSaveState('saving');
    setSaveProgress(0);
    try {
      const ok = await onSaveAttachment(message.attachment, (pct) => {
        setSaveProgress(pct);
      });
      setSaveState(ok ? 'saved' : 'error');
    } catch {
      setSaveState('error');
    } finally {
      setSaveProgress(null);
    }
    saveResetTimerRef.current = window.setTimeout(() => {
      setSaveState('idle');
      saveResetTimerRef.current = null;
    }, 2400);
  };

  const reactionEntries = message.reactions
    ? Object.entries(message.reactions).filter(([, users]) => users.length > 0)
    : [];

  const replyPreviewText = replyToMessage
    ? replyToMessage.attachment?.kind === 'image' && !replyToMessage.text.trim()
      ? t.composer.imageAttachmentLabel
      : replyToMessage.attachment?.kind === 'image'
        ? `${t.chatRoom.replyFallbackPhoto} · ${replyToMessage.text}`
        : replyToMessage.attachment?.kind === 'file' && !replyToMessage.text.trim()
          ? `${t.chatRoom.replyFallbackFile} · ${replyToMessage.attachment.fileName}`
          : replyToMessage.attachment?.kind === 'file'
            ? `${t.chatRoom.replyFallbackFile} (${replyToMessage.attachment.fileName}) · ${replyToMessage.text}`
            : replyToMessage.text
    : '';

  const hasCopyableText = Boolean(displayBodyText.trim() || message.attachment?.fileName);
  const canDownloadAttachment = Boolean(
    message.attachment && (message.attachment.downloadUrl || message.attachment.dataUrl)
  );
  const needsRetry =
    isOwn &&
    Boolean(onRetryMessage) &&
    (Boolean(message.uploadError) || message.status === 'queued');

  const fileAttachment = message.attachment?.kind === 'file' ? message.attachment : null;
  const isZipFile = fileAttachment
    ? isZipAttachment(fileAttachment.mimeType, fileAttachment.fileName)
    : false;
  const fileExtBadge = fileAttachment
    ? (extractFileExtension(fileAttachment.fileName) || (isZipFile ? 'zip' : 'file'))
        .toUpperCase()
        .slice(0, 5)
    : 'FILE';

  const isSystemMessage = isSystemChatMessage(message);
  if (isSystemMessage) {
    return (
      <div className="my-1.5 flex justify-center px-4">
        <div className="max-w-[85%] rounded-full border border-sky-200/75 bg-white/85 px-3.5 py-1 text-center text-[11.5px] font-medium text-[#476079] shadow-2xs backdrop-blur-[4px]">
          <span>{message.text}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`group relative flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
    >
      {/* Pill reaksi cepat + menu aksi ringkas saat hover/focus/tap */}
      <div
        className={`absolute bottom-full z-20 mb-1 flex max-w-[calc(100vw-2rem)] flex-wrap items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1 shadow-lg transition-all duration-150 ${
          isOwn ? 'right-0' : 'left-0'
        } ${
          isMenuOpen
            ? 'pointer-events-auto translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-1 opacity-0 sm:group-hover:pointer-events-auto sm:group-hover:translate-y-0 sm:group-hover:opacity-100 sm:group-focus-within:pointer-events-auto sm:group-focus-within:translate-y-0 sm:group-focus-within:opacity-100'
        }`}
      >
        <div className="flex items-center gap-0.5">
          {QUICK_REACTION_EMOJIS.map((emoji) => {
            const reacted = Boolean(message.reactions?.[emoji]?.includes(currentUserId));
            return (
              <button
                key={emoji}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleReaction(message.id, emoji);
                  onCloseMenu();
                }}
                aria-label={isEnglish ? `React with ${emoji}` : `Beri reaksi ${emoji}`}
                aria-pressed={reacted}
                className={`flex h-7 w-7 items-center justify-center rounded-full text-sm transition-transform hover:scale-115 ${
                  reacted ? 'bg-[#E0F2FE] ring-1 ring-[#00B4F0]/50' : 'hover:bg-sky-50'
                }`}
              >
                {emoji}
              </button>
            );
          })}
        </div>

        <span className="mx-0.5 h-4 w-px bg-slate-200" aria-hidden="true" />

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onReply(message);
              onCloseMenu();
            }}
            aria-label={t.bubble.replyToSender(message.senderName)}
            title={t.bubble.replyTitle}
            className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-semibold text-[#0A2540] transition-colors hover:bg-sky-50 hover:text-[#0099E5]"
          >
            <CornerUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{isEnglish ? 'Reply' : 'Balas'}</span>
          </button>

          {canDownloadAttachment && onSaveAttachment && message.attachment && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleTriggerSaveAttachment();
                onCloseMenu();
              }}
              aria-label={t.bubble.saveFileAria(message.attachment.fileName)}
              title={t.bubble.saveToDevice}
              className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-semibold text-[#0A2540] transition-colors hover:bg-sky-50 hover:text-[#0099E5]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t.common.save}</span>
            </button>
          )}

          {hasCopyableText && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCopy(message);
                onCloseMenu();
              }}
              aria-label={isEnglish ? 'Copy message text' : 'Salin teks pesan'}
              title={t.common.copy}
              className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-semibold text-[#0A2540] transition-colors hover:bg-sky-50 hover:text-[#0099E5]"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t.common.copy}</span>
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onShare(message);
              onCloseMenu();
            }}
            aria-label={t.bubble.forwardAria}
            title={t.bubble.forwardTitle}
            className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-semibold text-[#0A2540] transition-colors hover:bg-sky-50 hover:text-[#0099E5]"
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{isEnglish ? 'Share' : 'Bagikan'}</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(message);
              onCloseMenu();
            }}
            aria-label={t.bubble.deleteAria}
            title={t.bubble.deleteTitle}
            className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-semibold text-rose-600 transition-colors hover:bg-rose-50"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{t.common.delete}</span>
          </button>
        </div>
      </div>

      <div
        className={`flex min-w-0 max-w-[78%] items-end gap-1.5 md:max-w-[520px] ${
          isOwn ? 'flex-row-reverse' : 'flex-row'
        }`}
      >
        <div
          onClick={() => onToggleMenu(message.id)}
          className={`min-w-0 max-w-full overflow-hidden rounded-2xl px-3.5 py-2.5 transition-colors ${
            isOwn
              ? 'rounded-br-sm border border-[rgba(14,116,174,0.16)] bg-[rgba(214,236,250,0.88)] text-[#0F2942] shadow-2xs backdrop-blur-[6px]'
              : 'rounded-bl-sm border border-sky-200/75 bg-[rgba(255,255,255,0.92)] text-[#0A2540] shadow-2xs backdrop-blur-[6px]'
          }`}
        >
          {!isOwn && isGroup && (
            <p className="mb-0.5 truncate text-xs font-bold text-[#0088CC]">
              {message.senderName}
            </p>
          )}

          {parsedStatusReply && (() => {
            const quoted = parsedStatusReply.quotedStatus;
            const isMediaQuoted =
              quoted.statusType === 'image' ||
              quoted.statusType === 'video' ||
              Boolean(quoted.mediaUrl);
            const isClickable = Boolean(quoted.statusId && onOpenStatusReply);
            const quotedFallbackSnippet =
              quoted.statusType === 'video'
                ? isEnglish
                  ? 'Video Status'
                  : 'Status Video'
                : quoted.statusType === 'image'
                  ? isEnglish
                    ? 'Photo Status'
                    : 'Status Foto'
                  : 'Status';
            const cardClasses = `mb-2 flex w-full min-w-0 items-center justify-between gap-2.5 rounded-xl border-l-4 px-2.5 py-2 text-left text-xs transition-colors ${
              isOwn
                ? 'border-l-[#0088CC] bg-[#C1E2F6]/80 text-[#0F2942] hover:bg-[#B6DBF2]/85'
                : 'border-l-[#0099E5] bg-[#EAF6FF] text-[#0A2540] hover:bg-[#DFF1FE]'
            }`;
            const cardInner = (
              <>
                <div className="min-w-0 flex-1">
                  <p
                    className={`truncate text-[10.5px] font-bold ${
                      isOwn ? 'text-[#006B9E]' : 'text-[#0088CC]'
                    }`}
                  >
                    {isEnglish ? 'Status reply' : 'Membalas Status'} · {quoted.authorName}
                  </p>
                  <p
                    className={`mt-0.5 line-clamp-2 break-words text-[11.5px] leading-snug ${
                      isOwn ? 'text-[#1E3A5F]' : 'text-[#334155]'
                    }`}
                  >
                    {quoted.text || quotedFallbackSnippet}
                  </p>
                </div>

                {isMediaQuoted && (
                  <div
                    className={`relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg ring-1 ${
                      isOwn
                        ? 'bg-sky-200/70 ring-[#0E74AE]/20'
                        : 'bg-sky-100 ring-sky-200/80'
                    }`}
                  >
                    {quoted.mediaUrl && !statusThumbBroken ? (
                      <>
                        <img
                          src={quoted.mediaUrl}
                          alt=""
                          onError={() => setStatusThumbBroken(true)}
                          className="h-full w-full object-cover"
                        />
                        {quoted.statusType === 'video' && (
                          <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                            <Play
                              className="h-3.5 w-3.5 fill-white text-white"
                              aria-hidden="true"
                            />
                          </span>
                        )}
                      </>
                    ) : quoted.statusType === 'video' ? (
                      <Video
                        className={`h-4.5 w-4.5 ${
                          isOwn ? 'text-[#0077B6]' : 'text-[#0088CC]'
                        }`}
                        aria-hidden="true"
                      />
                    ) : (
                      <ImageIcon
                        className={`h-4.5 w-4.5 ${
                          isOwn ? 'text-[#0077B6]' : 'text-[#0088CC]'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                )}
              </>
            );

            return isClickable ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenStatusReply?.(quoted);
                }}
                aria-label={
                  isEnglish
                    ? `Open status by ${quoted.authorName}`
                    : `Buka status milik ${quoted.authorName}`
                }
                className={cardClasses}
              >
                {cardInner}
              </button>
            ) : (
              <div className={cardClasses}>{cardInner}</div>
            );
          })()}

          {replyToMessage && (
            <div
              className={`mb-1.5 min-w-0 rounded-xl border-l-3 px-2.5 py-1.5 text-xs ${
                isOwn
                  ? 'border-l-[#0088CC] bg-[#C2E3F7]/75 text-[#0F2942]'
                  : 'border-l-[#0099E5] bg-[#F4FAFF] text-[#0A2540]'
              }`}
            >
              <div
                className={`flex items-center gap-1 font-semibold ${
                  isOwn ? 'text-[#006B9E]' : 'text-[#0088CC]'
                }`}
              >
                <CornerUpLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{replyToMessage.senderName}</span>
              </div>
              <p className="mt-0.5 line-clamp-2 flex items-center gap-1 break-words opacity-90">
                {replyToMessage.attachment?.kind === 'image' && (
                  <Camera className="h-3 w-3 shrink-0" aria-hidden="true" />
                )}
                {replyToMessage.attachment?.kind === 'file' && (
                  <FileArchive className="h-3 w-3 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">{replyPreviewText}</span>
              </p>
            </div>
          )}

          {message.attachment?.kind === 'image' && (
            <div className={visibleBodyText.trim() ? 'mb-1.5' : 'mb-1'}>
              {!imageBroken && imageSrc ? (
                <div className="relative inline-block max-w-full overflow-hidden rounded-xl bg-slate-900/5 ring-1 ring-black/10">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (message.attachment) {
                        onPreviewAttachment?.(message.attachment, message);
                      }
                    }}
                    aria-label={t.bubble.viewPhotoAria(message.attachment.fileName)}
                    className="block max-w-full overflow-hidden rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00B4F0]"
                  >
                    <img
                      key={imageReloadKey}
                      src={imageSrc}
                      alt={displayBodyText.trim() || message.attachment.fileName}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onLoad={onImageLoaded}
                      onError={() => setImageBroken(true)}
                      className="block h-auto max-h-72 w-auto max-w-[min(100%,256px)] rounded-xl object-contain transition-transform duration-150 hover:scale-[1.01] sm:max-h-80 sm:max-w-[320px]"
                    />
                  </button>

                  {onSaveAttachment && (
                    <button
                      type="button"
                      disabled={saveState === 'saving'}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleTriggerSaveAttachment();
                      }}
                      aria-label={
                        saveState === 'saving'
                          ? t.bubble.savingLabel
                          : saveState === 'saved'
                            ? isEnglish
                              ? 'Photo saved'
                              : 'Foto berhasil disimpan'
                            : saveState === 'error'
                              ? t.bubble.saveFailed
                              : t.bubble.saveFileAria(message.attachment.fileName)
                      }
                      title={t.bubble.saveToDevice}
                      className={`absolute right-2 bottom-2 inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold text-white shadow-md backdrop-blur-xs transition-colors ${
                        saveState === 'saved'
                          ? 'bg-emerald-600/95'
                          : saveState === 'error'
                            ? 'bg-rose-600/95'
                            : 'bg-[#0A2540]/75 hover:bg-[#0A2540]/95'
                      }`}
                    >
                      {saveState === 'saving' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : saveState === 'saved' ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : saveState === 'error' ? (
                        <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {saveState === 'saving' && <span>{t.bubble.savingLabel}</span>}
                      {saveState === 'saved' && (
                        <span>{isEnglish ? 'Saved' : 'Tersimpan'}</span>
                      )}
                      {saveState === 'error' && (
                        <span>{isEnglish ? 'Failed' : 'Gagal'}</span>
                      )}
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex h-36 w-56 flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-100 px-3 text-center text-xs text-slate-500">
                  <ImageOff className="h-5 w-5 text-slate-400" aria-hidden="true" />
                  <span className="mt-1.5 font-medium">
                    {isEnglish ? 'Image could not be loaded' : 'Gambar tidak dapat dimuat'}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setImageBroken(false);
                      setImageReloadKey((k) => k + 1);
                    }}
                    className="mt-2 rounded-full bg-[#0099E5] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#0082C8]"
                  >
                    {isEnglish ? 'Reload' : 'Muat ulang'}
                  </button>
                </div>
              )}
            </div>
          )}

          {fileAttachment && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`mb-1.5 w-full min-w-[210px] max-w-[280px] rounded-xl p-2.5 ${
                isOwn
                  ? 'border border-[rgba(14,116,174,0.18)] bg-white/75 text-[#0F2942]'
                  : 'border border-sky-200/80 bg-[#F4FAFF] text-[#0A2540]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl ${
                    isOwn
                      ? 'bg-[#D6ECFA] text-[#0077B6]'
                      : 'bg-[#E0F2FE] text-[#0088CC]'
                  }`}
                >
                  {isZipFile ? (
                    <FileArchive className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold">
                    {fileAttachment.fileName}
                  </p>
                  <p
                    className={`mt-0.5 text-[11px] font-medium tabular-nums ${
                      isOwn ? 'text-[#4A6B86]' : 'text-[#52667A]'
                    }`}
                  >
                    {fileExtBadge} · {formatFileSizeLabel(fileAttachment.sizeBytes)}
                  </p>
                </div>

                {canDownloadAttachment && onSaveAttachment && (
                  <button
                    type="button"
                    disabled={saveState === 'saving'}
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleTriggerSaveAttachment();
                    }}
                    aria-label={t.bubble.saveFileAria(fileAttachment.fileName)}
                    title={t.bubble.saveFileBtn}
                    className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
                      saveState === 'saved'
                        ? 'bg-emerald-600 text-white'
                        : saveState === 'error'
                          ? 'bg-rose-600 text-white'
                          : isOwn
                            ? 'bg-[#0088CC] text-white hover:bg-[#0077B6]'
                            : 'bg-[#0099E5] text-white hover:bg-[#0082C8]'
                    }`}
                  >
                    {saveState === 'saving' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : saveState === 'saved' ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : saveState === 'error' ? (
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {saveState === 'saving'
                        ? saveProgress !== null && saveProgress > 0
                          ? `${saveProgress}%`
                          : t.bubble.savingLabel
                        : saveState === 'saved'
                          ? isEnglish
                            ? 'Saved'
                            : 'Tersimpan'
                          : saveState === 'error'
                            ? isEnglish
                              ? 'Failed'
                              : 'Gagal'
                            : t.bubble.downloadLabel}
                    </span>
                  </button>
                )}
              </div>

              {typeof message.uploadProgress === 'number' &&
                message.status === 'sending' && (
                  <div className="mt-2">
                    <div className="mb-1 flex items-center justify-between text-[10px] font-medium tabular-nums">
                      <span>
                        {isEnglish ? 'Uploading file...' : 'Mengunggah berkas...'}
                      </span>
                      <span>{message.uploadProgress}%</span>
                    </div>
                    <div
                      className={`h-1.5 w-full overflow-hidden rounded-full ${
                        isOwn ? 'bg-sky-200/80' : 'bg-sky-100'
                      }`}
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${
                          isOwn ? 'bg-[#0088CC]' : 'bg-[#0099E5]'
                        }`}
                        style={{ width: `${Math.max(4, message.uploadProgress)}%` }}
                      />
                    </div>
                  </div>
                )}
            </div>
          )}

          {resolvedLinkPreview && (
            <a
              href={resolvedLinkPreview.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className={`mb-2 block max-w-full overflow-hidden rounded-xl border transition-colors ${
                isOwn
                  ? 'border-[rgba(14,116,174,0.18)] bg-white/80 text-[#0F2942] hover:bg-white/95'
                  : 'border-sky-200/80 bg-[#F4FAFF] text-[#0A2540] hover:bg-[#E8F5FE]'
              }`}
            >
              {resolvedLinkPreview.imageUrl && !previewImageBroken && (
                <div className="aspect-video max-h-44 w-full overflow-hidden bg-slate-900/10">
                  <img
                    src={resolvedLinkPreview.imageUrl}
                    alt={resolvedLinkPreview.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setPreviewImageBroken(true)}
                    className="h-full w-full object-cover"
                  />
                </div>
              )}

              <div className="min-w-0 px-2.5 py-2">
                <p className="line-clamp-2 text-xs font-bold leading-snug break-words">
                  {resolvedLinkPreview.title}
                </p>

                {resolvedLinkPreview.description && (
                  <p
                    className={`mt-1 line-clamp-2 text-[11px] leading-snug break-words ${
                      isOwn ? 'text-[#476079]' : 'text-[#52667A]'
                    }`}
                  >
                    {resolvedLinkPreview.description}
                  </p>
                )}

                <div
                  className={`mt-1.5 flex items-center justify-between gap-2 text-[10.5px] font-semibold ${
                    isOwn ? 'text-[#0077B6]' : 'text-[#0088CC]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1 truncate">
                    <Globe className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {resolvedLinkPreview.domain}
                      {resolvedLinkPreview.siteName &&
                      resolvedLinkPreview.siteName.toLowerCase() !==
                        resolvedLinkPreview.domain.toLowerCase()
                        ? ` · ${resolvedLinkPreview.siteName}`
                        : ''}
                    </span>
                  </span>
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                </div>
              </div>
            </a>
          )}

          {needsRetry && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`mb-1.5 flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-[11px] ${
                isOwn
                  ? 'border border-rose-200 bg-rose-50/95 text-rose-800'
                  : 'bg-rose-50 text-rose-700'
              }`}
            >
              <span className="min-w-0 flex-1 truncate">
                {message.uploadError ||
                  (isEnglish ? 'Queued. Ready to resend.' : 'Tertunda. Siap dikirim ulang.')}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRetryMessage?.(message);
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0A2540] shadow-2xs hover:bg-sky-50"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>{t.bubble.resend}</span>
              </button>
            </div>
          )}

          <div className="flex min-w-0 max-w-full flex-wrap items-end justify-between gap-x-3 gap-y-0.5">
            {message.e2eeDecryptionFailed ? (
              <p
                className={`inline-flex items-center gap-1.5 py-0.5 text-xs italic ${
                  isOwn ? 'text-[#355570]' : 'text-amber-700'
                }`}
              >
                <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {isEnglish
                    ? 'Encrypted message from another device key cannot be decrypted here.'
                    : 'Pesan terenkripsi dari kunci perangkat berbeda tidak dapat dibuka di perangkat ini.'}
                </span>
              </p>
            ) : isEnlargedSingleEmoji ? (
              <p className="py-0.5 text-3xl leading-none select-text">{displayBodyText.trim()}</p>
            ) : messageTokens.length > 0 ? (
              <p className="min-w-0 max-w-full whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[14.5px] leading-snug">
                {messageTokens.map((token, idx) => {
                  if (token.type === 'bold') {
                    return (
                      <strong key={idx} className="font-bold">
                        {token.value}
                      </strong>
                    );
                  }
                  if (token.type === 'link') {
                    return (
                      <a
                        key={idx}
                        href={token.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className={`font-medium underline underline-offset-2 break-all [overflow-wrap:anywhere] ${
                          isOwn
                            ? 'text-[#006B9E] decoration-[#006B9E]/65 hover:text-[#00517A]'
                            : 'text-[#0077B6] decoration-[#0077B6]/65 hover:text-[#005A8D]'
                        }`}
                      >
                        {token.value}
                      </a>
                    );
                  }
                  return <Fragment key={idx}>{token.value}</Fragment>;
                })}
              </p>
            ) : (
              <span />
            )}

            <span
              title={
                message.e2ee
                  ? `${formatFullDateTime(message.timestamp, language)} · ${
                      isEnglish ? 'End-to-end encrypted' : 'Terenkripsi end-to-end'
                    }`
                  : formatFullDateTime(message.timestamp, language)
              }
              className={`ml-auto inline-flex shrink-0 items-center gap-1 pt-0.5 text-[11px] leading-none tabular-nums ${
                isOwn ? 'text-[#4A6B86]' : 'text-[#52667A]'
              }`}
            >
              {message.e2ee && (
                <Lock
                  className={`h-2.5 w-2.5 shrink-0 ${
                    message.e2eeDecryptionFailed
                      ? 'text-amber-600'
                      : isOwn
                        ? 'text-[#006B9E]'
                        : 'text-emerald-600'
                  }`}
                  aria-label={isEnglish ? 'Encrypted' : 'Terenkripsi'}
                />
              )}
              <span>{formatChatTimestamp(message.timestamp, now, language)}</span>
              {isOwn && <StatusTicks status={message.status} />}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleMenu(message.id);
          }}
          aria-label={t.bubble.reactAria}
          aria-expanded={isMenuOpen}
          title={t.bubble.reactAria}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 transition-opacity hover:bg-white/80 hover:text-[#0099E5] focus:opacity-100 ${
            isMenuOpen
              ? 'bg-white text-[#0099E5] opacity-100 shadow-xs'
              : 'opacity-80 sm:opacity-0 sm:group-hover:opacity-100'
          }`}
        >
          <SmilePlus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {reactionEntries.length > 0 && (
        <div
          className={`mt-1 flex flex-wrap items-center gap-1 ${
            isOwn ? 'justify-end pr-10' : 'justify-start pl-1'
          }`}
        >
          {reactionEntries.map(([emoji, users]) => {
            const reactedByMe = users.includes(currentUserId);
            return (
              <button
                key={emoji}
                type="button"
                onClick={() => onToggleReaction(message.id, emoji)}
                aria-label={
                  isEnglish
                    ? `${emoji} reaction by ${users.length}`
                    : `Reaksi ${emoji} oleh ${users.length} orang`
                }
                aria-pressed={reactedByMe}
                className={`inline-flex h-6 items-center gap-1 rounded-full border px-2 text-xs font-semibold shadow-2xs transition-colors tabular-nums ${
                  reactedByMe
                    ? 'border-[#00B4F0]/50 bg-[#E0F2FE] text-[#0A2540]'
                    : 'border-sky-100 bg-white text-[#0A2540] hover:bg-sky-50'
                }`}
              >
                <span>{emoji}</span>
                <span className="text-[11px]">{users.length}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

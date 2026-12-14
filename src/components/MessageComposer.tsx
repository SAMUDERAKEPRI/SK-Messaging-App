import {
  AlertCircle,
  Camera,
  CornerUpLeft,
  ExternalLink,
  FileArchive,
  FileText,
  Globe,
  Loader2,
  Paperclip,
  SendHorizontal,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  getCachedLinkPreview,
  resolveLinkPreview,
} from '../services/linkPreviewService';
import { TYPING_IDLE_DEBOUNCE_MS } from '../services/realtimeTypingService';
import type {
  ChatMessage,
  MessageAttachment,
  MessageLinkPreview,
  NetworkState,
} from '../types/messaging';
import {
  formatFileSizeLabel,
  isZipAttachment,
  prepareMessageAttachment,
} from '../utils/imageAttachment';
import {
  extractPrimaryUrlFromText,
  normalizePastedOrDraftText,
  sanitizeOutgoingMessageText,
} from '../utils/messageText';

export interface ComposerPrefillDraft {
  threadId: string;
  text: string;
  nonce: number;
}

export interface ComposerLinkPreviewOptions {
  linkPreview?: MessageLinkPreview;
  skipLinkPreview?: boolean;
}

interface MessageComposerProps {
  threadId: string;
  resetVersion?: number;
  networkState: NetworkState;
  dataSaverMode?: boolean;
  replyTo: ChatMessage | null;
  prefillDraft?: ComposerPrefillDraft | null;
  onPrefillDraftApplied?: (nonce: number) => void;
  onCancelReply: () => void;
  onTypingChange?: (isTyping: boolean) => void;
  onSend: (
    text: string,
    attachment?: MessageAttachment,
    pendingFile?: File,
    linkPreviewOptions?: ComposerLinkPreviewOptions
  ) => void;
}

export function MessageComposer({
  threadId,
  resetVersion = 0,
  networkState,
  dataSaverMode = false,
  replyTo,
  prefillDraft,
  onPrefillDraftApplied,
  onCancelReply,
  onTypingChange,
  onSend,
}: MessageComposerProps) {
  const { isEnglish, t } = useLanguage();
  const [draft, setDraft] = useState<string>('');
  const [pendingAttachment, setPendingAttachment] = useState<MessageAttachment | null>(
    null
  );
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [isProcessingAttachment, setIsProcessingAttachment] = useState<boolean>(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [linkPreview, setLinkPreview] = useState<MessageLinkPreview | null>(null);
  const [isLoadingLinkPreview, setIsLoadingLinkPreview] = useState<boolean>(false);
  const [dismissedPreviewUrl, setDismissedPreviewUrl] = useState<string | null>(null);
  const [previewImgBroken, setPreviewImgBroken] = useState<boolean>(false);

  const detectedUrl = useMemo(() => extractPrimaryUrlFromText(draft), [draft]);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const lastAppliedPrefillNonceRef = useRef<number | null>(null);
  const typingActiveRef = useRef<boolean>(false);
  const typingIdleTimerRef = useRef<number | null>(null);
  const onTypingChangeRef = useRef(onTypingChange);
  onTypingChangeRef.current = onTypingChange;

  const stopTypingIndicator = () => {
    if (typingIdleTimerRef.current !== null) {
      window.clearTimeout(typingIdleTimerRef.current);
      typingIdleTimerRef.current = null;
    }
    if (typingActiveRef.current) {
      typingActiveRef.current = false;
      onTypingChangeRef.current?.(false);
    }
  };

  const notifyTypingDraft = (nextDraftText: string) => {
    const hasContent = nextDraftText.trim().length > 0;
    if (!hasContent) {
      stopTypingIndicator();
      return;
    }
    if (!typingActiveRef.current) {
      typingActiveRef.current = true;
      onTypingChangeRef.current?.(true);
    }
    if (typingIdleTimerRef.current !== null) {
      window.clearTimeout(typingIdleTimerRef.current);
    }
    typingIdleTimerRef.current = window.setTimeout(() => {
      typingIdleTimerRef.current = null;
      if (typingActiveRef.current) {
        typingActiveRef.current = false;
        onTypingChangeRef.current?.(false);
      }
    }, TYPING_IDLE_DEBOUNCE_MS);
  };

  useEffect(() => {
    return () => {
      stopTypingIndicator();
    };
  }, [threadId]);

  const resizeTextarea = (el: HTMLTextAreaElement) => {
    el.style.height = 'auto';
    el.style.height = `${Math.max(44, Math.min(el.scrollHeight, 128))}px`;
  };

  useEffect(() => {
    const matchingPrefill =
      prefillDraft && prefillDraft.threadId === threadId ? prefillDraft : null;
    const initialDraft = matchingPrefill
      ? normalizePastedOrDraftText(matchingPrefill.text)
      : '';
    if (matchingPrefill) {
      lastAppliedPrefillNonceRef.current = matchingPrefill.nonce;
    }

    setDraft(initialDraft);
    setPendingAttachment(null);
    setPendingFile(null);
    setAttachmentError(null);
    setIsProcessingAttachment(false);
    setLinkPreview(null);
    setIsLoadingLinkPreview(false);
    setDismissedPreviewUrl(null);
    setPreviewImgBroken(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (photoInputRef.current) {
      photoInputRef.current.value = '';
    }
    if (textareaRef.current) {
      if (initialDraft) {
        window.requestAnimationFrame(() => {
          const el = textareaRef.current;
          if (el) {
            resizeTextarea(el);
            el.setSelectionRange(initialDraft.length, initialDraft.length);
            el.focus();
          }
        });
      } else {
        textareaRef.current.style.height = 'auto';
      }
    }
    if (matchingPrefill) {
      onPrefillDraftApplied?.(matchingPrefill.nonce);
    }
  }, [threadId, resetVersion]);

  useEffect(() => {
    if (!prefillDraft || prefillDraft.threadId !== threadId) return;
    if (lastAppliedPrefillNonceRef.current === prefillDraft.nonce) return;

    lastAppliedPrefillNonceRef.current = prefillDraft.nonce;
    const normalized = normalizePastedOrDraftText(prefillDraft.text);
    setDraft(normalized);
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        resizeTextarea(el);
        el.setSelectionRange(normalized.length, normalized.length);
        el.focus();
      }
    });
    onPrefillDraftApplied?.(prefillDraft.nonce);
  }, [prefillDraft, threadId, onPrefillDraftApplied]);

  useEffect(() => {
    if (replyTo) {
      textareaRef.current?.focus();
    }
  }, [replyTo]);

  useEffect(() => {
    setPreviewImgBroken(false);

    if (!detectedUrl) {
      setLinkPreview(null);
      setIsLoadingLinkPreview(false);
      setDismissedPreviewUrl(null);
      return;
    }

    if (dismissedPreviewUrl && dismissedPreviewUrl !== detectedUrl) {
      setDismissedPreviewUrl(null);
    }
  }, [detectedUrl, dismissedPreviewUrl]);

  useEffect(() => {
    if (!detectedUrl || dismissedPreviewUrl === detectedUrl) {
      setLinkPreview(null);
      setIsLoadingLinkPreview(false);
      return;
    }

    const cached = getCachedLinkPreview(detectedUrl);
    if (cached) {
      setLinkPreview(cached);
      if (cached.status === 'ready') {
        setIsLoadingLinkPreview(false);
        return;
      }
    }

    let cancelled = false;
    const controller = new AbortController();
    setIsLoadingLinkPreview(true);

    const timer = window.setTimeout(() => {
      void resolveLinkPreview(detectedUrl, { signal: controller.signal }).then(
        (resolved) => {
          if (cancelled) return;
          if (resolved) {
            setLinkPreview(resolved);
          }
          setIsLoadingLinkPreview(false);
        }
      );
    }, 360);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [detectedUrl, dismissedPreviewUrl]);

  const processSelectedFile = async (file: File) => {
    setAttachmentError(null);
    setIsProcessingAttachment(true);
    try {
      const prepared = await prepareMessageAttachment(file, { dataSaverMode });
      setPendingAttachment(prepared.attachment);
      setPendingFile(prepared.pendingFile ?? null);
      textareaRef.current?.focus();
    } catch (err) {
      setPendingAttachment(null);
      setPendingFile(null);
      setAttachmentError(
        err instanceof Error
          ? err.message
          : isEnglish
            ? 'Failed to process attachment. Please try another file.'
            : 'Gagal memproses lampiran. Silakan coba berkas lain.'
      );
    } finally {
      setIsProcessingAttachment(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processSelectedFile(file);
  };

  const handleClearAttachment = () => {
    setPendingAttachment(null);
    setPendingFile(null);
    setAttachmentError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (photoInputRef.current) {
      photoInputRef.current.value = '';
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const clipboard = e.clipboardData;
    if (!clipboard) return;

    const rawPlain = clipboard.getData('text/plain');
    if (rawPlain) {
      e.preventDefault();
      const normalizedPaste = normalizePastedOrDraftText(rawPlain);
      const target = e.currentTarget;
      const start = target.selectionStart ?? draft.length;
      const end = target.selectionEnd ?? draft.length;
      const nextValue = draft.slice(0, start) + normalizedPaste + draft.slice(end);
      setDraft(nextValue);
      notifyTypingDraft(nextValue);

      const nextCursor = start + normalizedPaste.length;
      window.requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) {
          el.setSelectionRange(nextCursor, nextCursor);
          resizeTextarea(el);
        }
      });
      return;
    }

    const pastedFile = clipboard.files?.[0];
    if (pastedFile) {
      e.preventDefault();
      void processSelectedFile(pastedFile);
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isProcessingAttachment) return;
    const cleaned = sanitizeOutgoingMessageText(draft);
    if (!cleaned && !pendingAttachment) return;

    stopTypingIndicator();
    const isDismissedForUrl = Boolean(detectedUrl && dismissedPreviewUrl === detectedUrl);
    const previewOptions: ComposerLinkPreviewOptions | undefined = detectedUrl
      ? isDismissedForUrl
        ? { skipLinkPreview: true }
        : {
            linkPreview:
              linkPreview ?? getCachedLinkPreview(detectedUrl) ?? undefined,
          }
      : undefined;

    onSend(
      cleaned,
      pendingAttachment ?? undefined,
      pendingFile ?? undefined,
      previewOptions
    );
    setDraft('');
    setPendingAttachment(null);
    setPendingFile(null);
    setAttachmentError(null);
    setLinkPreview(null);
    setIsLoadingLinkPreview(false);
    setDismissedPreviewUrl(null);
    setPreviewImgBroken(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (photoInputRef.current) {
      photoInputRef.current.value = '';
    }
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const canSend =
    !isProcessingAttachment &&
    (sanitizeOutgoingMessageText(draft).length > 0 || pendingAttachment !== null);

  const isPendingZip =
    pendingAttachment?.kind === 'file' &&
    isZipAttachment(pendingAttachment.mimeType, pendingAttachment.fileName);

  return (
    <div className="shrink-0 px-2.5 pt-1.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4 sm:pb-[max(0.875rem,env(safe-area-inset-bottom))]">
      {networkState !== 'online' && (
        <div className="mb-2 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50/95 px-3 py-2 text-xs text-amber-900 shadow-2xs">
          <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
          <span>
            {networkState === 'offline'
              ? t.chatRoom.connectionOffline
              : t.chatRoom.connectionReconnecting}
          </span>
        </div>
      )}

      {attachmentError && (
        <div
          role="alert"
          className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 shadow-2xs"
        >
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span>{attachmentError}</span>
          </div>
          <button
            type="button"
            onClick={() => setAttachmentError(null)}
            aria-label={t.common.close}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-rose-600 hover:bg-rose-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {replyTo && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-2xl border border-sky-200 bg-white/95 px-3.5 py-2 shadow-2xs">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0099E5]">
              <CornerUpLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{t.chatRoom.replyingTo(replyTo.senderName)}</span>
            </div>
            <p className="mt-0.5 truncate text-xs text-[#52667A]">
              {replyTo.attachment?.kind === 'image' && !replyTo.text.trim()
                ? t.composer.imageAttachmentLabel
                : replyTo.attachment?.kind === 'image'
                  ? `${t.chatRoom.replyFallbackPhoto} · ${replyTo.text}`
                  : replyTo.attachment?.kind === 'file' && !replyTo.text.trim()
                    ? `${t.chatRoom.replyFallbackFile} · ${replyTo.attachment.fileName}`
                    : replyTo.attachment?.kind === 'file'
                      ? `${t.chatRoom.replyFallbackFile} (${replyTo.attachment.fileName}) · ${replyTo.text}`
                      : replyTo.text}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            aria-label={t.chatRoom.cancelReplyAria}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-sky-50 hover:text-[#0A2540]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {pendingAttachment && (
        <div className="mb-2 flex items-center justify-between gap-3 rounded-2xl border border-sky-100 bg-white/95 p-2.5 shadow-2xs">
          <div className="flex min-w-0 items-center gap-3">
            {pendingAttachment.kind === 'image' ? (
              <img
                src={pendingAttachment.downloadUrl || pendingAttachment.dataUrl}
                alt={pendingAttachment.fileName}
                referrerPolicy="no-referrer"
                className="h-14 w-14 shrink-0 rounded-xl border border-sky-100 object-cover"
              />
            ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-sky-100 bg-[#E0F2FE]/80 text-[#0088CC]">
                {isPendingZip ? (
                  <FileArchive className="h-6 w-6" aria-hidden="true" />
                ) : (
                  <FileText className="h-6 w-6" aria-hidden="true" />
                )}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#0A2540]">
                {pendingAttachment.fileName}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-[#0088CC] tabular-nums">
                {pendingFile
                  ? isEnglish
                    ? `Ready to upload (> 450 KB) · ${formatFileSizeLabel(pendingAttachment.sizeBytes)}`
                    : `Siap diunggah (> 450 KB) · ${formatFileSizeLabel(pendingAttachment.sizeBytes)}`
                  : isEnglish
                    ? `Ready to send · ${formatFileSizeLabel(pendingAttachment.sizeBytes)}`
                    : `Siap dikirim · ${formatFileSizeLabel(pendingAttachment.sizeBytes)}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClearAttachment}
            aria-label={t.composer.removeAttachmentAria}
            title={t.composer.removeAttachmentAria}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {detectedUrl &&
        dismissedPreviewUrl !== detectedUrl &&
        (linkPreview || isLoadingLinkPreview) && (
          <div className="mb-2 flex items-center justify-between gap-2.5 overflow-hidden rounded-2xl border border-sky-200/80 bg-white/95 p-2 shadow-2xs">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              {linkPreview?.imageUrl && !previewImgBroken ? (
                <div className="h-14 w-20 shrink-0 overflow-hidden rounded-xl border border-sky-100 bg-slate-100">
                  <img
                    src={linkPreview.imageUrl}
                    alt={linkPreview.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setPreviewImgBroken(true)}
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-sky-100 bg-[#E0F2FE]/80 text-[#0088CC]">
                  {isLoadingLinkPreview && !linkPreview ? (
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Globe className="h-5 w-5" aria-hidden="true" />
                  )}
                </div>
              )}

              <div className="min-w-0 flex-1">
                {linkPreview ? (
                  <>
                    <p className="line-clamp-1 text-xs font-bold text-[#0A2540]">
                      {linkPreview.title}
                    </p>
                    {linkPreview.description && (
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-[#52667A]">
                        {linkPreview.description}
                      </p>
                    )}
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] font-medium text-[#0088CC]">
                      <span className="truncate">
                        {linkPreview.siteName || linkPreview.domain}
                      </span>
                      {isLoadingLinkPreview && (
                        <Loader2
                          className="h-3 w-3 shrink-0 animate-spin text-[#0099E5]"
                          aria-hidden="true"
                        />
                      )}
                      <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-75" aria-hidden="true" />
                    </div>
                  </>
                ) : (
                  <>
                    <p className="truncate text-xs font-semibold text-[#0A2540]">
                      {isEnglish ? 'Loading link preview...' : 'Memuat pratinjau tautan...'}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[#52667A]">
                      {detectedUrl}
                    </p>
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setDismissedPreviewUrl(detectedUrl)}
              aria-label={isEnglish ? 'Dismiss link preview' : 'Tutup pratinjau tautan'}
              title={isEnglish ? 'Dismiss link preview' : 'Tutup pratinjau tautan'}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-sky-50 hover:text-[#0A2540]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

      {/* Bilah input kapsul putih + tombol kirim gradasi cyan SMessaging */}
      <form onSubmit={handleSubmit} className="flex items-end gap-2">
        <input
          ref={fileInputRef}
          id="message-file-input"
          type="file"
          accept="image/*,.zip,application/zip,application/x-zip-compressed,application/x-zip,multipart/x-zip,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv"
          onChange={(e) => void handleFileChange(e)}
          className="sr-only"
          aria-label={t.composer.attachFileAria}
        />

        <input
          ref={photoInputRef}
          id="message-image-input"
          type="file"
          accept="image/*"
          onChange={(e) => void handleFileChange(e)}
          className="sr-only"
          aria-label={t.composer.attachPhotoAria}
        />

        <div className="flex min-h-[50px] min-w-0 flex-1 items-end gap-1 rounded-[26px] bg-white px-2 py-1 shadow-sm ring-1 ring-sky-200/80 focus-within:ring-2 focus-within:ring-[#00B4F0]/45">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isProcessingAttachment}
            aria-label={t.composer.attachFileAria}
            title={t.composer.attachFileTitle}
            className="mb-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#52667A] transition-colors hover:bg-sky-50 hover:text-[#0099E5] disabled:opacity-50"
          >
            {isProcessingAttachment ? (
              <Loader2 className="h-4.5 w-4.5 animate-spin text-[#0099E5]" aria-hidden="true" />
            ) : (
              <Paperclip className="h-5 w-5" aria-hidden="true" />
            )}
          </button>

          <label htmlFor="message-composer-input" className="sr-only">
            {t.composer.inputAria}
          </label>
          <textarea
            ref={textareaRef}
            id="message-composer-input"
            rows={1}
            value={draft}
            onChange={(e) => {
              const normalized = normalizePastedOrDraftText(e.target.value);
              setDraft(normalized);
              notifyTypingDraft(normalized);
              resizeTextarea(e.target);
            }}
            onPaste={handlePaste}
            onKeyDown={handleKeyDown}
            placeholder={
              pendingAttachment
                ? pendingAttachment.kind === 'file'
                  ? t.composer.placeholderFile
                  : t.composer.placeholderPhoto
                : t.composer.placeholderDefault
            }
            className="min-h-[44px] max-h-[128px] min-w-0 flex-1 resize-none bg-transparent px-1 py-[11px] text-sm leading-[1.4] text-[#0A2540] placeholder:truncate placeholder:text-[#52667A]/70 focus:outline-none"
          />

          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            disabled={isProcessingAttachment}
            aria-label={t.composer.attachPhotoAria}
            title={t.composer.attachPhotoTitle}
            className="mb-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#52667A] transition-colors hover:bg-sky-50 hover:text-[#0099E5] disabled:opacity-50"
          >
            <Camera className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <button
          type="submit"
          disabled={!canSend}
          aria-label={t.composer.sendAria}
          className="btn-sk-primary flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:bg-none disabled:text-slate-500 disabled:shadow-none"
        >
          <SendHorizontal className="h-5 w-5" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}

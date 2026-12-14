import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  CornerUpRight,
  Download,
  Images,
  Loader2,
  MoreVertical,
  RotateCw,
  SendHorizontal,
  Share2,
  SmilePlus,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { admobService } from '../services/admobService';
import {
  QUICK_REACTION_EMOJIS,
  type ChatMessage,
  type MessageAttachment,
} from '../types/messaging';
import { useRegisterBackOverlay } from '../utils/androidBackHandler';
import { formatFullDateTime } from '../utils/validation';

interface ChatMediaViewerProps {
  message: ChatMessage | null;
  mediaMessages: ChatMessage[];
  currentUserId: string;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  saveNote: string | null;
  onSelectMessage: (message: ChatMessage) => void;
  onClose: () => void;
  onForward: (message: ChatMessage) => void;
  onSaveAttachment: (attachment: MessageAttachment) => Promise<boolean>;
  onDeleteMessage: (message: ChatMessage) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onQuickReply: (message: ChatMessage, text: string) => void;
}

export function ChatMediaViewer({
  message,
  mediaMessages,
  currentUserId,
  saveStatus,
  saveNote,
  onSelectMessage,
  onClose,
  onForward,
  onSaveAttachment,
  onDeleteMessage,
  onToggleReaction,
  onQuickReply,
}: ChatMediaViewerProps) {
  const { language, isEnglish, t } = useLanguage();
  const [rotationDeg, setRotationDeg] = useState(0);
  const [zoomScale, setZoomScale] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [menuOpen, setMenuOpen] = useState(false);
  const [allMediaOpen, setAllMediaOpen] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [replyDraft, setReplyDraft] = useState('');
  const [replySentFlash, setReplySentFlash] = useState(false);

  const pinchDistanceRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef(1);
  const panStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);
  const lastTapAtRef = useRef(0);
  const replyFlashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setRotationDeg(0);
    setZoomScale(1);
    setPanOffset({ x: 0, y: 0 });
    setMenuOpen(false);
    setEmojiPickerOpen(false);
  }, [message?.id]);

  useEffect(() => {
    admobService.setOverlaySuppression('chat_media_viewer', Boolean(message));
    return () => {
      admobService.setOverlaySuppression('chat_media_viewer', false);
    };
  }, [message]);

  useEffect(() => {
    return () => {
      if (replyFlashTimerRef.current !== null) {
        window.clearTimeout(replyFlashTimerRef.current);
      }
    };
  }, []);

  useRegisterBackOverlay(Boolean(message && allMediaOpen), () => setAllMediaOpen(false));
  useRegisterBackOverlay(Boolean(message && menuOpen), () => setMenuOpen(false));
  useRegisterBackOverlay(Boolean(message && emojiPickerOpen), () => setEmojiPickerOpen(false));
  useRegisterBackOverlay(
    Boolean(message && !allMediaOpen && !menuOpen && !emojiPickerOpen),
    onClose
  );

  useEffect(() => {
    if (!message) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (allMediaOpen) {
          setAllMediaOpen(false);
        } else if (menuOpen) {
          setMenuOpen(false);
        } else if (emojiPickerOpen) {
          setEmojiPickerOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [message, allMediaOpen, menuOpen, emojiPickerOpen, onClose]);

  const activeIndex = useMemo(() => {
    if (!message) return -1;
    return mediaMessages.findIndex((m) => m.id === message.id);
  }, [message, mediaMessages]);

  if (!message || !message.attachment) return null;

  const attachment = message.attachment;
  const mediaSrc = attachment.downloadUrl || attachment.dataUrl;
  const senderLabel =
    message.senderId === currentUserId ? t.common.you : message.senderName;
  const sentTimeLabel = formatFullDateTime(message.timestamp, language);

  const reactionEntries = message.reactions
    ? Object.entries(message.reactions).filter(([, users]) => users.length > 0)
    : [];

  const toggleDoubleTapZoom = () => {
    if (zoomScale > 1.05) {
      setZoomScale(1);
      setPanOffset({ x: 0, y: 0 });
    } else {
      setZoomScale(2.2);
      setPanOffset({ x: 0, y: 0 });
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchDistanceRef.current = Math.hypot(dx, dy);
      pinchStartScaleRef.current = zoomScale;
      panStartRef.current = null;
    } else if (e.touches.length === 1) {
      const nowTs = Date.now();
      if (nowTs - lastTapAtRef.current < 260) {
        lastTapAtRef.current = 0;
        toggleDoubleTapZoom();
        return;
      }
      lastTapAtRef.current = nowTs;
      if (zoomScale > 1.05) {
        panStartRef.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          origX: panOffset.x,
          origY: panOffset.y,
        };
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchDistanceRef.current !== null) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const nextScale = Math.max(
        1,
        Math.min(4, pinchStartScaleRef.current * (dist / pinchDistanceRef.current))
      );
      setZoomScale(nextScale);
      if (nextScale <= 1.02) {
        setPanOffset({ x: 0, y: 0 });
      }
    } else if (e.touches.length === 1 && panStartRef.current && zoomScale > 1.05) {
      const dx = e.touches[0].clientX - panStartRef.current.x;
      const dy = e.touches[0].clientY - panStartRef.current.y;
      setPanOffset({
        x: panStartRef.current.origX + dx,
        y: panStartRef.current.origY + dy,
      });
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      pinchDistanceRef.current = null;
    }
    if (e.touches.length === 0) {
      panStartRef.current = null;
    }
  };

  const handleShareExternal = async () => {
    setMenuOpen(false);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        if (mediaSrc.startsWith('data:') || mediaSrc.startsWith('https://')) {
          const response = await fetch(mediaSrc);
          const blob = await response.blob();
          const file = new File(
            [blob],
            attachment.fileName || 'smessaging-photo.jpg',
            { type: blob.type || attachment.mimeType || 'image/jpeg' }
          );
          const canShareFiles =
            typeof navigator.canShare === 'function' &&
            navigator.canShare({ files: [file] });
          if (canShareFiles) {
            await navigator.share({
              files: [file],
              title: senderLabel,
              text: message.text.trim() || undefined,
            });
            return;
          }
        }
        await navigator.share({
          title: senderLabel,
          text: message.text.trim() || attachment.fileName,
          url: attachment.downloadUrl || undefined,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    onForward(message);
  };

  const handleSubmitQuickReply = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = replyDraft.trim();
    if (!cleaned) return;
    onQuickReply(message, cleaned);
    setReplyDraft('');
    setReplySentFlash(true);
    if (replyFlashTimerRef.current !== null) {
      window.clearTimeout(replyFlashTimerRef.current);
    }
    replyFlashTimerRef.current = window.setTimeout(() => {
      setReplySentFlash(false);
      replyFlashTimerRef.current = null;
    }, 2200);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.bubble.viewPhotoAria(attachment.fileName)}
      onClick={() => {
        if (menuOpen) setMenuOpen(false);
        if (emojiPickerOpen) setEmojiPickerOpen(false);
      }}
      className="fixed inset-0 z-50 flex flex-col bg-black text-white select-none"
    >
      {/* Bilah Atas Gelap Transparan */}
      <header
        onClick={(e) => e.stopPropagation()}
        className="relative z-20 flex shrink-0 items-center justify-between gap-2 bg-gradient-to-b from-black/80 via-black/50 to-transparent px-2.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-4 sm:px-4"
      >
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label={t.bubble.closeLightboxAria}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-white">{senderLabel}</p>
            <p className="truncate text-[11.5px] text-white/75 tabular-nums">
              {sentTimeLabel}
            </p>
          </div>
        </div>

        <div className="relative flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onForward(message)}
            aria-label={isEnglish ? 'Forward photo' : 'Teruskan foto'}
            title={isEnglish ? 'Forward' : 'Teruskan'}
            className="flex h-11 w-11 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15"
          >
            <CornerUpRight className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              setEmojiPickerOpen(false);
              setMenuOpen((prev) => !prev);
            }}
            aria-label={isEnglish ? 'More options' : 'Menu opsi media'}
            aria-expanded={menuOpen}
            className="flex h-11 w-11 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15"
          >
            <MoreVertical className="h-5 w-5" aria-hidden="true" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute top-12 right-1 z-30 w-52 overflow-hidden rounded-2xl border border-white/15 bg-[#0F172A]/95 py-1.5 text-white shadow-2xl backdrop-blur-md"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setAllMediaOpen(true);
                }}
                className="flex min-h-[42px] w-full items-center justify-between px-3.5 py-2 text-left text-xs font-medium hover:bg-white/10"
              >
                <span className="flex items-center gap-2.5">
                  <Images className="h-4 w-4 text-[#00D2FF]" aria-hidden="true" />
                  <span>{isEnglish ? 'All media' : 'Semua media'}</span>
                </span>
                <span className="text-[11px] text-white/60 tabular-nums">
                  {mediaMessages.length}
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => void handleShareExternal()}
                className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium hover:bg-white/10"
              >
                <Share2 className="h-4 w-4 text-[#00D2FF]" aria-hidden="true" />
                <span>{isEnglish ? 'Share' : 'Bagikan'}</span>
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={saveStatus === 'saving'}
                onClick={() => {
                  setMenuOpen(false);
                  void onSaveAttachment(attachment);
                }}
                className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium hover:bg-white/10 disabled:opacity-60"
              >
                <Download className="h-4 w-4 text-[#00D2FF]" aria-hidden="true" />
                <span>
                  {saveStatus === 'saving'
                    ? t.bubble.savingLabel
                    : isEnglish
                      ? 'Save'
                      : 'Simpan'}
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setRotationDeg((deg) => (deg + 90) % 360);
                }}
                className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium hover:bg-white/10"
              >
                <RotateCw className="h-4 w-4 text-[#00D2FF]" aria-hidden="true" />
                <span>{isEnglish ? 'Rotate' : 'Putar'}</span>
              </button>

              <div className="my-1 border-t border-white/10" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onDeleteMessage(message);
                  onClose();
                }}
                className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-rose-400 hover:bg-rose-500/15"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>{t.common.delete}</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Banner status simpan atau kirim balasan */}
      {(saveNote || replySentFlash) && (
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-none fixed top-20 left-1/2 z-30 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-lg backdrop-blur-md ${
            saveStatus === 'error'
              ? 'bg-rose-900/90 text-rose-100'
              : saveStatus === 'saved' || replySentFlash
                ? 'bg-emerald-900/90 text-emerald-100'
                : 'bg-slate-900/90 text-sky-100'
          }`}
        >
          {saveStatus === 'saving' ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
          ) : saveStatus === 'error' ? (
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="truncate">
            {replySentFlash
              ? isEnglish
                ? 'Reply sent to chat'
                : 'Balasan terkirim ke obrolan'
              : saveNote}
          </span>
        </div>
      )}

      {/* Kanvas Media Penuh Layar dengan Zoom & Putar */}
      <div
        onDoubleClick={toggleDoubleTapZoom}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden touch-none"
      >
        <img
          src={mediaSrc}
          alt={message.text.trim() || attachment.fileName}
          referrerPolicy="no-referrer"
          draggable={false}
          style={{
            transform: `translate3d(${panOffset.x}px, ${panOffset.y}px, 0) scale(${zoomScale}) rotate(${rotationDeg}deg)`,
          }}
          className="max-h-full max-w-full object-contain transition-transform duration-150 ease-out"
        />

        {mediaMessages.length > 1 && activeIndex > 0 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectMessage(mediaMessages[activeIndex - 1]);
            }}
            aria-label={isEnglish ? 'Previous photo' : 'Foto sebelumnya'}
            className="hidden h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-xs transition-colors hover:bg-black/75 md:absolute md:top-1/2 md:left-4 md:flex md:-translate-y-1/2"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
        )}

        {mediaMessages.length > 1 &&
          activeIndex >= 0 &&
          activeIndex < mediaMessages.length - 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectMessage(mediaMessages[activeIndex + 1]);
              }}
              aria-label={isEnglish ? 'Next photo' : 'Foto berikutnya'}
              className="hidden h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-xs transition-colors hover:bg-black/75 md:absolute md:top-1/2 md:right-4 md:flex md:-translate-y-1/2"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
      </div>

      {/* Bilah Bawah Gelap Transparan: Caption + Reaksi + Balas Cepat */}
      <footer
        onClick={(e) => e.stopPropagation()}
        className="relative z-20 shrink-0 space-y-2.5 bg-gradient-to-t from-black/85 via-black/60 to-transparent px-3 pt-5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-5"
      >
        {message.text.trim() && (
          <p className="mx-auto max-w-xl text-center text-xs leading-relaxed text-white/95 sm:text-sm">
            {message.text}
          </p>
        )}

        {reactionEntries.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {reactionEntries.map(([emoji, users]) => {
              const reacted = users.includes(currentUserId);
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onToggleReaction(message.id, emoji)}
                  className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold backdrop-blur-xs transition-colors tabular-nums ${
                    reacted
                      ? 'bg-[#00B4F0]/35 text-white ring-1 ring-[#00D2FF]'
                      : 'bg-white/15 text-white/90 hover:bg-white/25'
                  }`}
                >
                  <span>{emoji}</span>
                  <span>{users.length}</span>
                </button>
              );
            })}
          </div>
        )}

        {emojiPickerOpen && (
          <div className="mx-auto flex w-fit items-center gap-1 rounded-full border border-white/15 bg-[#0F172A]/95 px-2.5 py-1.5 shadow-xl backdrop-blur-md">
            {QUICK_REACTION_EMOJIS.map((emoji) => {
              const reacted = Boolean(message.reactions?.[emoji]?.includes(currentUserId));
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onToggleReaction(message.id, emoji);
                    setEmojiPickerOpen(false);
                  }}
                  aria-label={isEnglish ? `React ${emoji}` : `Beri reaksi ${emoji}`}
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-lg transition-transform hover:scale-110 ${
                    reacted ? 'bg-[#00B4F0]/35 ring-1 ring-[#00D2FF]' : 'hover:bg-white/10'
                  }`}
                >
                  {emoji}
                </button>
              );
            })}
          </div>
        )}

        <div className="mx-auto flex w-full max-w-2xl items-center gap-2">
          <form onSubmit={handleSubmitQuickReply} className="flex min-w-0 flex-1 items-center gap-1.5">
            <input
              type="text"
              value={replyDraft}
              onChange={(e) => setReplyDraft(e.target.value)}
              placeholder={isEnglish ? 'Reply to photo...' : 'Balas foto ini...'}
              className="min-h-[42px] min-w-0 flex-1 rounded-full border border-white/20 bg-white/15 px-4 text-xs text-white backdrop-blur-md placeholder:text-white/70 focus:border-[#00D2FF] focus:bg-white/20 focus:outline-none sm:text-sm"
            />
            {replyDraft.trim() && (
              <button
                type="submit"
                aria-label={isEnglish ? 'Send reply' : 'Kirim balasan'}
                className="btn-sk-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
              >
                <SendHorizontal className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </form>

          {/* Reaksi Cepat ❤️ 🙏 😊+ */}
          <div className="flex shrink-0 items-center gap-1">
            {(['❤️', '🙏'] as const).map((emoji) => {
              const reacted = Boolean(message.reactions?.[emoji]?.includes(currentUserId));
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onToggleReaction(message.id, emoji)}
                  aria-label={isEnglish ? `React with ${emoji}` : `Reaksi ${emoji}`}
                  aria-pressed={reacted}
                  className={`flex h-10 w-10 items-center justify-center rounded-full text-base backdrop-blur-md transition-transform active:scale-95 ${
                    reacted
                      ? 'bg-[#00B4F0]/40 ring-1 ring-[#00D2FF]'
                      : 'bg-white/15 hover:bg-white/25'
                  }`}
                >
                  {emoji}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setEmojiPickerOpen((prev) => !prev)}
              aria-label={isEnglish ? 'More emoji reactions' : 'Pilih emoji reaksi lain'}
              aria-expanded={emojiPickerOpen}
              className={`flex h-10 w-10 items-center justify-center rounded-full text-white backdrop-blur-md transition-colors ${
                emojiPickerOpen
                  ? 'bg-[#00B4F0]/40 ring-1 ring-[#00D2FF]'
                  : 'bg-white/15 hover:bg-white/25'
              }`}
            >
              <SmilePlus className="h-4.5 w-4.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </footer>

      {/* Drawer "Semua media" dalam percakapan */}
      {allMediaOpen && (
        <div
          onClick={() => setAllMediaOpen(false)}
          className="fixed inset-0 z-40 flex flex-col justify-end bg-black/75 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[78dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-white/15 bg-[#0F172A] text-white"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-white">
                  {isEnglish ? 'All Media in This Chat' : 'Semua Media di Obrolan Ini'}
                </h3>
                <p className="text-[11px] text-white/65 tabular-nums">
                  {isEnglish
                    ? `${mediaMessages.length} shared photos`
                    : `${mediaMessages.length} foto dibagikan`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAllMediaOpen(false)}
                aria-label={t.common.close}
                className="flex h-9 w-9 items-center justify-center rounded-full text-white/80 hover:bg-white/10"
              >
                <X className="h-4.5 w-4.5" aria-hidden="true" />
              </button>
            </div>

            <div className="custom-scrollbar grid grid-cols-3 gap-1.5 overflow-y-auto p-3 sm:grid-cols-4 md:grid-cols-5">
              {mediaMessages.map((item) => {
                const thumbSrc = item.attachment?.downloadUrl || item.attachment?.dataUrl;
                const isSelected = item.id === message.id;
                if (!thumbSrc) return null;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectMessage(item);
                      setAllMediaOpen(false);
                    }}
                    className={`relative aspect-square overflow-hidden rounded-xl bg-slate-900 ${
                      isSelected ? 'ring-2 ring-[#00D2FF]' : 'opacity-90 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={thumbSrc}
                      alt={item.attachment?.fileName || 'Media'}
                      className="h-full w-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

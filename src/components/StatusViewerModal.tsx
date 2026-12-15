import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  MoreVertical,
  Pause,
  Play,
  SendHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  recordFirestoreStatusView,
  subscribeStatusViewers,
} from '../services/firebaseSyncService';
import type {
  ConnectionMode,
  MessageStatusReply,
  StatusFontStyle,
  StatusViewerEntry,
  UserProfile,
  UserStatusItem,
} from '../types/messaging';
import { useRegisterBackOverlay } from '../utils/androidBackHandler';
import {
  buildStructuredStatusReply,
  rememberActiveStatusItem,
} from '../utils/statusReplyUtils';
import { formatThreadTimestamp } from '../utils/validation';
import { Avatar } from './Avatar';

export interface GroupedStatusFeed {
  authorId: string;
  authorName: string;
  authorAvatarColor: string;
  authorPhotoUrl?: string;
  items: UserStatusItem[];
  latestAt: number;
  hasUnviewed: boolean;
}

export const TEXT_STATUS_BACKGROUNDS = [
  {
    id: 'navy',
    labelId: 'Navy SMessaging',
    labelEn: 'SMessaging Navy',
    className: 'bg-gradient-to-br from-[#0A2540] via-[#0E3A63] to-[#0088CC]',
  },
  {
    id: 'cyan',
    labelId: 'Biru Global',
    labelEn: 'Global Blue',
    className: 'bg-gradient-to-br from-[#00B4F0] to-[#0077B6]',
  },
  {
    id: 'emerald',
    labelId: 'Hijau Zamrud',
    labelEn: 'Emerald Green',
    className: 'bg-gradient-to-br from-[#047857] to-[#10B981]',
  },
  {
    id: 'indigo',
    labelId: 'Indigo Malam',
    labelEn: 'Midnight Indigo',
    className: 'bg-gradient-to-br from-[#312E81] to-[#6366F1]',
  },
  {
    id: 'rose',
    labelId: 'Merah Marun',
    labelEn: 'Crimson Rose',
    className: 'bg-gradient-to-br from-[#9F1239] to-[#F43F5E]',
  },
] as const;

export const TEXT_STATUS_FONT_OPTIONS: Array<{
  id: StatusFontStyle;
  labelId: string;
  labelEn: string;
  className: string;
}> = [
  { id: 'sans', labelId: 'Modern', labelEn: 'Modern', className: 'font-sans font-bold' },
  { id: 'serif', labelId: 'Klasik', labelEn: 'Classic', className: 'font-serif font-semibold' },
  {
    id: 'display',
    labelId: 'Tebal',
    labelEn: 'Bold',
    className: 'font-display font-extrabold tracking-tight',
  },
  { id: 'mono', labelId: 'Mono', labelEn: 'Mono', className: 'font-mono font-semibold' },
];

export function getStatusBgClass(bgId?: string): string {
  return (
    TEXT_STATUS_BACKGROUNDS.find((b) => b.id === bgId)?.className ??
    TEXT_STATUS_BACKGROUNDS[0].className
  );
}

export function getStatusFontFamilyClass(fontStyle?: StatusFontStyle): string {
  return (
    TEXT_STATUS_FONT_OPTIONS.find((f) => f.id === fontStyle)?.className ??
    TEXT_STATUS_FONT_OPTIONS[0].className
  );
}

export function getAdaptiveStatusTextSizeClass(text?: string): string {
  const len = (text ?? '').trim().length;
  if (len <= 36) {
    return 'text-[30px] leading-snug sm:text-[36px]';
  }
  if (len <= 85) {
    return 'text-[24px] leading-snug sm:text-[28px]';
  }
  if (len <= 165) {
    return 'text-[19px] leading-relaxed sm:text-[22px]';
  }
  return 'text-[16px] leading-relaxed sm:text-[18px]';
}

const STATUS_SLIDE_DURATION_MS = 5500;
const STATUS_QUICK_EMOJIS = ['❤️', '😂', '😮', '👏', '🙏'] as const;

interface StatusViewerModalProps {
  feed: GroupedStatusFeed | null;
  initialIndex: number;
  profile: UserProfile;
  connectionMode: ConnectionMode;
  now: number;
  formatRemaining24h: (expiresAt: number) => string;
  onMarkViewed: (statusId: string) => void;
  onDeleteOwnStatus: (statusId: string) => void;
  onReplyToStatus: (params: {
    authorId: string;
    authorName: string;
    authorAvatarColor: string;
    statusSummary: string;
    replyText: string;
    statusReply: MessageStatusReply;
  }) => Promise<void> | void;
  onClose: () => void;
}

export function StatusViewerModal({
  feed,
  initialIndex,
  profile,
  connectionMode,
  now,
  formatRemaining24h,
  onMarkViewed,
  onDeleteOwnStatus,
  onReplyToStatus,
  onClose,
}: StatusViewerModalProps) {
  const { language, isEnglish, t } = useLanguage();
  const [viewerIndex, setViewerIndex] = useState(initialIndex);
  const [viewerPaused, setViewerPaused] = useState(false);
  const [isHoldPaused, setIsHoldPaused] = useState(false);
  const [slideProgress, setSlideProgress] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [viewersSheetOpen, setViewersSheetOpen] = useState(false);
  const [viewersList, setViewersList] = useState<StatusViewerEntry[]>([]);
  const [replyText, setReplyText] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const [toastNotice, setToastNotice] = useState<string | null>(null);

  const pointerDownRef = useRef<{ x: number; y: number; at: number } | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdTriggeredRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const recordedViewsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setViewerIndex(initialIndex);
    setViewerPaused(false);
    setIsHoldPaused(false);
    setSlideProgress(0);
    setMenuOpen(false);
    setViewersSheetOpen(false);
    setReplyText('');
    setInputFocused(false);
    setToastNotice(null);
  }, [feed?.authorId, initialIndex]);

  useEffect(() => {
    if (!feed) return;
    if (viewerIndex >= feed.items.length) {
      setViewerIndex(Math.max(0, feed.items.length - 1));
    }
  }, [feed, viewerIndex]);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useRegisterBackOverlay(Boolean(feed && viewersSheetOpen), () =>
    setViewersSheetOpen(false)
  );
  useRegisterBackOverlay(Boolean(feed && menuOpen), () => setMenuOpen(false));
  useRegisterBackOverlay(
    Boolean(feed && !viewersSheetOpen && !menuOpen),
    onClose
  );

  useEffect(() => {
    if (!feed) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (viewersSheetOpen) {
          setViewersSheetOpen(false);
        } else if (menuOpen) {
          setMenuOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [feed, viewersSheetOpen, menuOpen, onClose]);

  const currentItem = feed?.items[viewerIndex] ?? null;
  const isOwnFeed = feed?.authorId === profile.id;
  const isEffectivelyPaused =
    viewerPaused ||
    isHoldPaused ||
    menuOpen ||
    viewersSheetOpen ||
    inputFocused;

  // Tandai dilihat (lokal & Firestore views) saat slide aktif & daftarkan ke cache viewer
  useEffect(() => {
    if (!currentItem) return;
    rememberActiveStatusItem(currentItem);
    if (!feed || isOwnFeed) return;
    onMarkViewed(currentItem.id);
    if (
      connectionMode === 'firebase' &&
      !recordedViewsRef.current.has(currentItem.id)
    ) {
      recordedViewsRef.current.add(currentItem.id);
      void recordFirestoreStatusView(currentItem.id, profile);
    }
  }, [feed, currentItem?.id, isOwnFeed, connectionMode, profile, onMarkViewed]);

  // Subscribe daftar pembaca status milik sendiri
  useEffect(() => {
    if (!feed || !currentItem || !isOwnFeed || connectionMode !== 'firebase') {
      setViewersList([]);
      return;
    }
    const unsub = subscribeStatusViewers(currentItem.id, profile.id, (entries) => {
      setViewersList(entries.filter((e) => e.viewerId !== profile.id));
    });
    return () => unsub();
  }, [feed, currentItem?.id, isOwnFeed, connectionMode, profile.id]);

  // Reset progress setiap ganti slide
  useEffect(() => {
    setSlideProgress(0);
  }, [feed?.authorId, viewerIndex]);

  // Timer progres animasi otomatis (text / image)
  useEffect(() => {
    if (!feed || !currentItem || isEffectivelyPaused) return;
    if (currentItem.mediaType === 'video') return;

    const stepMs = 50;
    const increment = (stepMs / STATUS_SLIDE_DURATION_MS) * 100;
    const interval = window.setInterval(() => {
      setSlideProgress((prev) => {
        const next = prev + increment;
        if (next >= 100) {
          window.clearInterval(interval);
          if (viewerIndex + 1 < feed.items.length) {
            setViewerIndex((i) => i + 1);
          } else {
            onClose();
          }
          return 100;
        }
        return next;
      });
    }, stepMs);

    return () => window.clearInterval(interval);
  }, [feed, currentItem?.id, currentItem?.mediaType, viewerIndex, isEffectivelyPaused, onClose]);

  if (!feed || !currentItem) return null;

  const showToast = (msg: string) => {
    setToastNotice(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastNotice(null);
      toastTimerRef.current = null;
    }, 2200);
  };

  const goPrevious = () => {
    if (viewerIndex > 0) {
      setViewerIndex((i) => i - 1);
    } else {
      setSlideProgress(0);
    }
  };

  const goNext = () => {
    if (viewerIndex + 1 < feed.items.length) {
      setViewerIndex((i) => i + 1);
    } else {
      onClose();
    }
  };

  const handleContentPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointerDownRef.current = { x: e.clientX, y: e.clientY, at: Date.now() };
    holdTriggeredRef.current = false;
    if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => {
      holdTriggeredRef.current = true;
      setIsHoldPaused(true);
    }, 160);
  };

  const handleContentPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    const down = pointerDownRef.current;
    pointerDownRef.current = null;
    setIsHoldPaused(false);

    if (holdTriggeredRef.current) {
      holdTriggeredRef.current = false;
      return;
    }

    if (menuOpen) {
      setMenuOpen(false);
      return;
    }

    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    if (moved > 14) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    if (relX < rect.width * 0.3) {
      goPrevious();
    } else {
      goNext();
    }
  };

  const handleContentPointerCancel = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    pointerDownRef.current = null;
    holdTriggeredRef.current = false;
    setIsHoldPaused(false);
  };

  const buildStatusSummary = () =>
    currentItem.text ||
    currentItem.caption ||
    (currentItem.mediaType === 'video'
      ? isEnglish
        ? 'Video status'
        : 'Status video'
      : isEnglish
        ? 'Photo status'
        : 'Status foto');

  const handleSendStatusReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanReply = replyText.trim();
    if (!cleanReply) return;

    const statusReply = await buildStructuredStatusReply(currentItem);
    await onReplyToStatus({
      authorId: feed.authorId,
      authorName: feed.authorName,
      authorAvatarColor: feed.authorAvatarColor,
      statusSummary: buildStatusSummary(),
      replyText: cleanReply,
      statusReply,
    });
    setReplyText('');
    setInputFocused(false);
    showToast(t.status.replySentNotice);
  };

  const handleQuickEmojiReact = async (emoji: string) => {
    const statusReply = await buildStructuredStatusReply(currentItem);
    await onReplyToStatus({
      authorId: feed.authorId,
      authorName: feed.authorName,
      authorAvatarColor: feed.authorAvatarColor,
      statusSummary: buildStatusSummary(),
      replyText: emoji,
      statusReply,
    });
    showToast(
      isEnglish
        ? `Sent ${emoji} reaction to ${feed.authorName}`
        : `Reaksi ${emoji} terkirim ke ${feed.authorName}`
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEnglish ? `Status by ${feed.authorName}` : `Status ${feed.authorName}`}
      className="fixed inset-0 z-50 flex h-[100dvh] w-screen flex-col overflow-hidden bg-black text-white select-none"
    >
      {/* Kanvas Status Penuh Layar */}
      <div
        onPointerDown={handleContentPointerDown}
        onPointerUp={handleContentPointerUp}
        onPointerCancel={handleContentPointerCancel}
        className="relative flex h-full w-full flex-1 items-center justify-center overflow-hidden touch-manipulation"
      >
        {currentItem.mediaType === 'text' ? (
          <div
            className={`flex h-full w-full items-center justify-center px-7 py-24 text-center sm:px-14 ${getStatusBgClass(currentItem.bgStyle)}`}
          >
            <p
              className={`max-w-2xl whitespace-pre-wrap break-words text-white drop-shadow-xs ${getStatusFontFamilyClass(currentItem.fontStyle)} ${getAdaptiveStatusTextSizeClass(currentItem.text)}`}
            >
              {currentItem.text}
            </p>
          </div>
        ) : currentItem.mediaType === 'video' ? (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            className="flex h-full w-full flex-col items-center justify-center bg-black px-2 py-20"
          >
            <video
              key={currentItem.id}
              src={currentItem.mediaDataUrl}
              controls
              autoPlay
              playsInline
              onTimeUpdate={(e) => {
                const video = e.currentTarget;
                if (video.duration && Number.isFinite(video.duration)) {
                  setSlideProgress(Math.min(100, (video.currentTime / video.duration) * 100));
                }
              }}
              onEnded={goNext}
              className="max-h-[78dvh] w-full max-w-4xl object-contain"
            />
          </div>
        ) : (
          <img
            src={currentItem.mediaDataUrl}
            alt={
              currentItem.caption ||
              (isEnglish ? 'Photo status' : 'Status foto')
            }
            draggable={false}
            className="h-full w-full object-contain"
          />
        )}

        {/* Tombol Prev / Next khusus Desktop (tersembunyi di mobile karena pakai tap kiri/kanan) */}
        {feed.items.length > 1 && (
          <>
            <button
              type="button"
              disabled={viewerIndex === 0}
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onClick={goPrevious}
              aria-label={t.status.prevStatusAria}
              className="hidden h-11 w-11 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-xs transition-colors hover:bg-black/70 disabled:opacity-20 md:absolute md:top-1/2 md:left-4 md:flex md:-translate-y-1/2"
            >
              <ChevronLeft className="h-6 w-6" aria-hidden="true" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onClick={goNext}
              aria-label={t.status.nextStatusAria}
              className="hidden h-11 w-11 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-xs transition-colors hover:bg-black/70 md:absolute md:top-1/2 md:right-4 md:flex md:-translate-y-1/2"
            >
              <ChevronRight className="h-6 w-6" aria-hidden="true" />
            </button>
          </>
        )}
      </div>

      {/* Overlay Header Mengambang dengan Scrim */}
      <header
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        className={`pointer-events-auto absolute top-0 right-0 left-0 z-20 bg-gradient-to-b from-black/75 via-black/40 to-transparent px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-6 transition-opacity duration-150 sm:px-5 ${
          isHoldPaused ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {/* Bar Progres Segmented Beranimasi */}
        <div className="mb-2.5 flex items-center gap-1">
          {feed.items.map((item, idx) => {
            const widthPct =
              idx < viewerIndex
                ? 100
                : idx === viewerIndex
                  ? slideProgress
                  : 0;
            return (
              <div
                key={item.id}
                className="h-1 flex-1 overflow-hidden rounded-full bg-white/30"
              >
                <div
                  className="h-full rounded-full bg-white transition-[width] duration-75 ease-linear"
                  style={{ width: `${widthPct}%` }}
                />
              </div>
            );
          })}
        </div>

        {/* Info Pengirim & Kontrol */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar
              name={feed.authorName}
              colorClass={feed.authorAvatarColor}
              photoUrl={feed.authorPhotoUrl}
              size="sm"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-white drop-shadow-2xs">
                {feed.authorName}
              </p>
              <p className="truncate text-[11px] text-white/85 tabular-nums">
                {formatThreadTimestamp(currentItem.createdAt, now, language)} ·{' '}
                {formatRemaining24h(currentItem.expiresAt)}
              </p>
            </div>
          </div>

          <div className="relative flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setViewerPaused((p) => !p)}
              aria-label={
                viewerPaused
                  ? isEnglish
                    ? 'Resume'
                    : 'Lanjutkan'
                  : isEnglish
                    ? 'Pause'
                    : 'Jeda'
              }
              className="flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/15"
            >
              {viewerPaused ? (
                <Play className="h-4.5 w-4.5" aria-hidden="true" />
              ) : (
                <Pause className="h-4.5 w-4.5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((p) => !p)}
              aria-label={isEnglish ? 'Status options' : 'Menu status'}
              aria-expanded={menuOpen}
              className="flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/15"
            >
              <MoreVertical className="h-4.5 w-4.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={t.common.close}
              className="flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/15"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute top-11 right-0 z-30 w-48 overflow-hidden rounded-2xl border border-white/15 bg-[#0F172A]/95 py-1.5 text-white shadow-2xl backdrop-blur-md"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setViewerPaused((p) => !p);
                    setMenuOpen(false);
                  }}
                  className="flex min-h-[40px] w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium hover:bg-white/10"
                >
                  {viewerPaused ? (
                    <Play className="h-4 w-4 text-[#00D2FF]" aria-hidden="true" />
                  ) : (
                    <Pause className="h-4 w-4 text-[#00D2FF]" aria-hidden="true" />
                  )}
                  <span>
                    {viewerPaused
                      ? isEnglish
                        ? 'Resume status'
                        : 'Lanjutkan status'
                      : isEnglish
                        ? 'Pause status'
                        : 'Jeda status'}
                  </span>
                </button>

                {isOwnFeed && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        setViewersSheetOpen(true);
                      }}
                      className="flex min-h-[40px] w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium hover:bg-white/10"
                    >
                      <Eye className="h-4 w-4 text-[#00D2FF]" aria-hidden="true" />
                      <span>
                        {isEnglish
                          ? `Viewed by (${viewersList.length})`
                          : `Dilihat oleh (${viewersList.length})`}
                      </span>
                    </button>
                    <div className="my-1 border-t border-white/10" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onDeleteOwnStatus(currentItem.id);
                      }}
                      className="flex min-h-[40px] w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-rose-400 hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>{isEnglish ? 'Delete status' : 'Hapus status'}</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Toast Konfirmasi Balasan / Reaksi */}
      {toastNotice && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed top-24 left-1/2 z-30 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full bg-emerald-900/95 px-4 py-1.5 text-xs font-semibold text-emerald-100 shadow-lg backdrop-blur-md"
        >
          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{toastNotice}</span>
        </div>
      )}

      {/* Footer Scrim Mengambang */}
      <footer
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        className={`pointer-events-auto absolute right-0 bottom-0 left-0 z-20 space-y-2.5 bg-gradient-to-t from-black/85 via-black/55 to-transparent px-3 pt-8 pb-[max(0.875rem,env(safe-area-inset-bottom))] transition-opacity duration-150 sm:px-5 ${
          isHoldPaused ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {currentItem.mediaType !== 'text' && currentItem.caption && (
          <p className="mx-auto max-w-xl text-center text-xs leading-relaxed text-white drop-shadow-2xs sm:text-sm">
            {currentItem.caption}
          </p>
        )}

        {isOwnFeed ? (
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => setViewersSheetOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-white/20 bg-white/15 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/25 tabular-nums"
            >
              <Eye className="h-4 w-4 text-[#00D2FF]" aria-hidden="true" />
              <span>
                {isEnglish
                  ? `Viewed by ${viewersList.length}`
                  : `Dilihat oleh ${viewersList.length}`}
              </span>
            </button>
          </div>
        ) : (
          <div className="mx-auto max-w-xl space-y-2">
            {/* Reaksi Emoji Cepat */}
            <div className="flex items-center justify-center gap-1.5">
              {STATUS_QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => void handleQuickEmojiReact(emoji)}
                  aria-label={
                    isEnglish ? `React with ${emoji}` : `Beri reaksi ${emoji}`
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/15 text-base backdrop-blur-md transition-transform hover:scale-110 active:scale-95"
                >
                  {emoji}
                </button>
              ))}
            </div>

            {/* Bar Balas Status */}
            <form
              onSubmit={(e) => void handleSendStatusReply(e)}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={replyText}
                onFocus={() => setInputFocused(true)}
                onBlur={() => setInputFocused(false)}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={t.status.replyPlaceholder(feed.authorName)}
                className="min-h-[42px] min-w-0 flex-1 rounded-full border border-white/20 bg-white/15 px-4 text-xs text-white backdrop-blur-md placeholder:text-white/75 focus:border-[#00D2FF] focus:bg-white/20 focus:outline-none sm:text-sm"
              />
              <button
                type="submit"
                disabled={!replyText.trim()}
                aria-label={t.status.sendReplyAria}
                className="btn-sk-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-45"
              >
                <SendHorizontal className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        )}
      </footer>

      {/* Bottom Sheet: Daftar Pembaca Status Sendiri */}
      {isOwnFeed && viewersSheetOpen && (
        <div
          onClick={() => setViewersSheetOpen(false)}
          className="fixed inset-0 z-40 flex flex-col justify-end bg-black/65 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[68dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-white/15 bg-[#0F172A] text-white"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
              <div className="flex items-center gap-2">
                <Eye className="h-4.5 w-4.5 text-[#00D2FF]" aria-hidden="true" />
                <h3 className="text-sm font-bold text-white tabular-nums">
                  {isEnglish
                    ? `Viewed by ${viewersList.length}`
                    : `Dilihat oleh ${viewersList.length}`}
                </h3>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setViewersSheetOpen(false);
                    onDeleteOwnStatus(currentItem.id);
                  }}
                  aria-label={t.status.deleteStatusAria}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-rose-400 hover:bg-rose-500/15"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewersSheetOpen(false)}
                  aria-label={t.common.close}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-white/80 hover:bg-white/10"
                >
                  <X className="h-4.5 w-4.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="custom-scrollbar flex-1 overflow-y-auto px-4 py-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {viewersList.length === 0 ? (
                <p className="py-8 text-center text-xs text-white/70">
                  {isEnglish
                    ? 'No contacts have viewed this status yet.'
                    : 'Belum ada kontak yang melihat status ini.'}
                </p>
              ) : (
                <ul role="list" className="divide-y divide-white/10">
                  {viewersList.map((viewer) => (
                    <li
                      key={viewer.viewerId}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar
                          name={viewer.viewerName}
                          colorClass={viewer.viewerAvatarColor}
                          photoUrl={viewer.viewerPhotoUrl}
                          size="sm"
                        />
                        <p className="truncate text-sm font-semibold text-white">
                          {viewer.viewerName}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] text-white/70 tabular-nums">
                        {formatThreadTimestamp(viewer.viewedAt, now, language)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

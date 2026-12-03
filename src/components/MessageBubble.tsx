import {
  AlertCircle,
  Camera,
  Check,
  CheckCheck,
  Clock,
  Copy,
  CornerUpLeft,
  Download,
  ImageOff,
  Loader2,
  Share2,
  SmilePlus,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  QUICK_REACTION_EMOJIS,
  type ChatMessage,
  type MessageAttachment,
  type MessageStatus,
} from '../types/messaging';
import { formatChatTimestamp, formatFullDateTime } from '../utils/validation';

interface MessageBubbleProps {
  message: ChatMessage;
  isOwn: boolean;
  isGroup: boolean;
  currentUserId: string;
  replyToMessage?: ChatMessage;
  isMenuOpen: boolean;
  onToggleMenu: (messageId: string) => void;
  onCloseMenu: () => void;
  onReply: (message: ChatMessage) => void;
  onCopy: (message: ChatMessage) => void;
  onShare: (message: ChatMessage) => void;
  onDelete: (message: ChatMessage) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onPreviewAttachment?: (attachment: MessageAttachment) => void;
  onSaveAttachment?: (attachment: MessageAttachment) => Promise<boolean>;
  onImageLoaded?: () => void;
  now?: number;
}

function StatusTicks({ status }: { status: MessageStatus }) {
  switch (status) {
    case 'queued':
      return (
        <span className="inline-flex items-center gap-0.5 text-amber-100" title="Menunggu koneksi">
          <Clock className="h-3 w-3" aria-hidden="true" />
          <span className="text-[10px]">Antre</span>
        </span>
      );
    case 'sending':
      return (
        <span className="inline-flex items-center" title="Sedang mengirim">
          <Loader2 className="h-3 w-3 animate-spin text-white" aria-hidden="true" />
        </span>
      );
    case 'sent':
      return (
        <span className="inline-flex items-center text-sky-100" title="Terkirim">
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      );
    case 'delivered':
      return (
        <span className="inline-flex items-center text-sky-100" title="Diterima">
          <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      );
    case 'read':
      return (
        <span className="inline-flex items-center text-white" title="Dibaca">
          <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      );
  }
}

export function MessageBubble({
  message,
  isOwn,
  isGroup,
  currentUserId,
  replyToMessage,
  isMenuOpen,
  onToggleMenu,
  onCloseMenu,
  onReply,
  onCopy,
  onShare,
  onDelete,
  onToggleReaction,
  onPreviewAttachment,
  onSaveAttachment,
  onImageLoaded,
  now,
}: MessageBubbleProps) {
  const [imageBroken, setImageBroken] = useState(false);
  const [imageReloadKey, setImageReloadKey] = useState(0);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const saveResetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setImageBroken(false);
  }, [message.attachment?.dataUrl]);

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
    try {
      const ok = await onSaveAttachment(message.attachment);
      setSaveState(ok ? 'saved' : 'error');
    } catch {
      setSaveState('error');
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
      ? 'Foto lampiran'
      : replyToMessage.attachment?.kind === 'image'
        ? `Foto · ${replyToMessage.text}`
        : replyToMessage.text
    : '';

  const hasCopyableText = Boolean(message.text.trim() || message.attachment?.fileName);

  return (
    <div
      className={`group relative flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
    >
      {/* Pill reaksi cepat + menu aksi ringkas saat hover/focus/tap (mengambang agar tidak memakan tinggi daftar pesan) */}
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
                aria-label={`Beri reaksi ${emoji}`}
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
            aria-label={`Balas pesan dari ${message.senderName}`}
            title="Balas kutipan"
            className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-semibold text-[#0A2540] transition-colors hover:bg-sky-50 hover:text-[#0099E5]"
          >
            <CornerUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Balas</span>
          </button>

          {message.attachment && onSaveAttachment && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleTriggerSaveAttachment();
                onCloseMenu();
              }}
              aria-label={`Simpan media ${message.attachment.fileName}`}
              title="Simpan ke perangkat"
              className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-semibold text-[#0A2540] transition-colors hover:bg-sky-50 hover:text-[#0099E5]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Simpan</span>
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
              aria-label="Salin teks pesan"
              title="Salin teks"
              className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-semibold text-[#0A2540] transition-colors hover:bg-sky-50 hover:text-[#0099E5]"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Salin</span>
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onShare(message);
              onCloseMenu();
            }}
            aria-label="Bagikan pesan"
            title="Bagikan pesan"
            className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-semibold text-[#0A2540] transition-colors hover:bg-sky-50 hover:text-[#0099E5]"
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Bagikan</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(message);
              onCloseMenu();
            }}
            aria-label="Hapus pesan ini"
            title="Hapus pesan"
            className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-semibold text-rose-600 transition-colors hover:bg-rose-50"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Hapus</span>
          </button>
        </div>
      </div>

      <div
        className={`flex max-w-[88%] items-end gap-1.5 sm:max-w-[72%] ${
          isOwn ? 'flex-row-reverse' : 'flex-row'
        }`}
      >
        <div
          onClick={() => onToggleMenu(message.id)}
          className={`rounded-2xl px-3.5 py-2.5 transition-colors ${
            isOwn
              ? 'rounded-br-sm bg-gradient-to-br from-[#00B8F5] to-[#0095D9] text-white shadow-sm'
              : 'rounded-bl-sm border border-sky-100 bg-white text-[#0A2540] shadow-2xs'
          }`}
        >
          {!isOwn && isGroup && (
            <p className="mb-0.5 text-xs font-bold text-[#0099E5]">
              {message.senderName}
            </p>
          )}

          {replyToMessage && (
            <div
              className={`mb-1.5 rounded-xl px-2.5 py-1.5 text-xs ${
                isOwn
                  ? 'bg-white/20 text-white'
                  : 'bg-[#F4FAFF] text-[#0A2540]'
              }`}
            >
              <div className="flex items-center gap-1 font-semibold">
                <CornerUpLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{replyToMessage.senderName}</span>
              </div>
              <p className="mt-0.5 line-clamp-2 flex items-center gap-1 break-words opacity-90">
                {replyToMessage.attachment?.kind === 'image' && (
                  <Camera className="h-3 w-3 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">{replyPreviewText}</span>
              </p>
            </div>
          )}

          {message.attachment?.kind === 'image' && (
            <div className={message.text.trim() ? 'mb-1.5' : 'mb-1'}>
              {!imageBroken ? (
                <div className="relative inline-block max-w-full overflow-hidden rounded-xl bg-slate-900/5 ring-1 ring-black/10">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (message.attachment) {
                        onPreviewAttachment?.(message.attachment);
                      }
                    }}
                    aria-label={`Lihat pratinjau penuh ${message.attachment.fileName}`}
                    className="block max-w-full overflow-hidden rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00B4F0]"
                  >
                    <img
                      key={imageReloadKey}
                      src={message.attachment.dataUrl}
                      alt={message.text.trim() || message.attachment.fileName}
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
                          ? 'Sedang menyimpan foto...'
                          : saveState === 'saved'
                            ? 'Foto berhasil disimpan'
                            : saveState === 'error'
                              ? 'Gagal menyimpan foto'
                              : `Simpan foto ${message.attachment.fileName}`
                      }
                      title="Simpan ke perangkat"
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
                      {saveState === 'saving' && <span>Menyimpan...</span>}
                      {saveState === 'saved' && <span>Tersimpan</span>}
                      {saveState === 'error' && <span>Gagal</span>}
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex h-36 w-56 flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-100 px-3 text-center text-xs text-slate-500">
                  <ImageOff className="h-5 w-5 text-slate-400" aria-hidden="true" />
                  <span className="mt-1.5 font-medium">Gambar tidak dapat dimuat</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setImageBroken(false);
                      setImageReloadKey((k) => k + 1);
                    }}
                    className="mt-2 rounded-full bg-[#0099E5] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#0082C8]"
                  >
                    Muat ulang
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-0.5">
            {message.text.trim() ? (
              <p className="whitespace-pre-wrap break-words text-[14.5px] leading-snug">
                {message.text}
              </p>
            ) : (
              <span />
            )}

            <span
              title={formatFullDateTime(message.timestamp)}
              className={`ml-auto inline-flex shrink-0 items-center gap-1 pt-0.5 text-[11px] leading-none tabular-nums ${
                isOwn ? 'text-sky-100' : 'text-[#52667A]'
              }`}
            >
              <span>{formatChatTimestamp(message.timestamp, now)}</span>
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
          aria-label="Reaksi dan aksi pesan"
          aria-expanded={isMenuOpen}
          title="Reaksi & Aksi Pesan"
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
                aria-label={`Reaksi ${emoji} oleh ${users.length} orang`}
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

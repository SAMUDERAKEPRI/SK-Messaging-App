import {
  AlertCircle,
  Camera,
  CornerUpLeft,
  Loader2,
  Paperclip,
  SendHorizontal,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ChatMessage, MessageAttachment, NetworkState } from '../types/messaging';
import {
  formatFileSizeLabel,
  prepareImageAttachment,
} from '../utils/imageAttachment';

interface MessageComposerProps {
  threadId: string;
  resetVersion?: number;
  networkState: NetworkState;
  dataSaverMode?: boolean;
  replyTo: ChatMessage | null;
  onCancelReply: () => void;
  onSend: (text: string, attachment?: MessageAttachment) => void;
}

export function MessageComposer({
  threadId,
  resetVersion = 0,
  networkState,
  dataSaverMode = false,
  replyTo,
  onCancelReply,
  onSend,
}: MessageComposerProps) {
  const [draft, setDraft] = useState<string>('');
  const [pendingAttachment, setPendingAttachment] = useState<MessageAttachment | null>(
    null
  );
  const [isProcessingImage, setIsProcessingImage] = useState<boolean>(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft('');
    setPendingAttachment(null);
    setAttachmentError(null);
    setIsProcessingImage(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  }, [threadId, resetVersion]);

  useEffect(() => {
    if (replyTo) {
      textareaRef.current?.focus();
    }
  }, [replyTo]);

  const resizeTextarea = (el: HTMLTextAreaElement) => {
    el.style.height = 'auto';
    el.style.height = `${Math.max(44, Math.min(el.scrollHeight, 128))}px`;
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setAttachmentError(null);
    setIsProcessingImage(true);
    try {
      const prepared = await prepareImageAttachment(file, { dataSaverMode });
      setPendingAttachment(prepared);
      textareaRef.current?.focus();
    } catch (err) {
      setPendingAttachment(null);
      setAttachmentError(
        err instanceof Error
          ? err.message
          : 'Gagal memproses lampiran gambar. Silakan coba gambar lain.'
      );
    } finally {
      setIsProcessingImage(false);
    }
  };

  const handleClearAttachment = () => {
    setPendingAttachment(null);
    setAttachmentError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isProcessingImage) return;
    const cleaned = draft.trim();
    if (!cleaned && !pendingAttachment) return;

    onSend(cleaned, pendingAttachment ?? undefined);
    setDraft('');
    setPendingAttachment(null);
    setAttachmentError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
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
    !isProcessingImage && (draft.trim().length > 0 || pendingAttachment !== null);

  return (
    <div className="shrink-0 px-2.5 pt-1.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4 sm:pb-[max(0.875rem,env(safe-area-inset-bottom))]">
      {networkState !== 'online' && (
        <div className="mb-2 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50/95 px-3 py-2 text-xs text-amber-900 shadow-2xs">
          <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
          <span>
            {networkState === 'offline'
              ? 'Sedang offline. Pesan & lampiran masuk antrean keluar dan terkirim otomatis saat terhubung.'
              : 'Sedang menghubungkan ulang koneksi. Pesan baru masuk ke antrean keluar.'}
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
            aria-label="Tutup peringatan lampiran"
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
              <span className="truncate">Membalas {replyTo.senderName}</span>
            </div>
            <p className="mt-0.5 truncate text-xs text-[#52667A]">
              {replyTo.attachment?.kind === 'image' && !replyTo.text.trim()
                ? 'Foto lampiran'
                : replyTo.attachment?.kind === 'image'
                  ? `Foto · ${replyTo.text}`
                  : replyTo.text}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            aria-label="Batalkan balasan"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-sky-50 hover:text-[#0A2540]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {pendingAttachment && (
        <div className="mb-2 flex items-center justify-between gap-3 rounded-2xl border border-sky-100 bg-white/95 p-2.5 shadow-2xs">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={pendingAttachment.dataUrl}
              alt={pendingAttachment.fileName}
              referrerPolicy="no-referrer"
              className="h-14 w-14 shrink-0 rounded-xl border border-sky-100 object-cover"
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#0A2540]">
                {pendingAttachment.fileName}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-[#0088CC] tabular-nums">
                Siap dikirim · {formatFileSizeLabel(pendingAttachment.sizeBytes)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClearAttachment}
            aria-label="Batalkan lampiran gambar"
            title="Hapus lampiran"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Bilah input kapsul putih + tombol kirim gradasi cyan SMessaging */}
      <form onSubmit={handleSubmit} className="flex items-end gap-2">
        <input
          ref={fileInputRef}
          id="message-image-input"
          type="file"
          accept="image/*"
          onChange={(e) => void handleFileChange(e)}
          className="sr-only"
          aria-label="Pilih lampiran gambar"
        />

        <div className="flex min-h-[50px] min-w-0 flex-1 items-end gap-1 rounded-[26px] bg-white px-2 py-1 shadow-sm ring-1 ring-sky-200/80 focus-within:ring-2 focus-within:ring-[#00B4F0]/45">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isProcessingImage}
            aria-label="Lampirkan gambar"
            title="Lampirkan gambar"
            className="mb-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#52667A] transition-colors hover:bg-sky-50 hover:text-[#0099E5] disabled:opacity-50"
          >
            {isProcessingImage ? (
              <Loader2 className="h-4.5 w-4.5 animate-spin text-[#0099E5]" aria-hidden="true" />
            ) : (
              <Paperclip className="h-5 w-5" aria-hidden="true" />
            )}
          </button>

          <label htmlFor="message-composer-input" className="sr-only">
            Ketik pesan
          </label>
          <textarea
            ref={textareaRef}
            id="message-composer-input"
            rows={1}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              resizeTextarea(e.target);
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              pendingAttachment ? 'Keterangan foto...' : 'Ketik pesan...'
            }
            className="min-h-[44px] max-h-[128px] min-w-0 flex-1 resize-none bg-transparent px-1 py-[11px] text-sm leading-[1.4] text-[#0A2540] placeholder:truncate placeholder:text-[#52667A]/70 focus:outline-none"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isProcessingImage}
            aria-label="Ambil atau pilih foto"
            title="Pilih foto"
            className="mb-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#52667A] transition-colors hover:bg-sky-50 hover:text-[#0099E5] disabled:opacity-50"
          >
            <Camera className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <button
          type="submit"
          disabled={!canSend}
          aria-label="Kirim pesan"
          className="btn-sk-primary flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:bg-none disabled:text-slate-500 disabled:shadow-none"
        >
          <SendHorizontal className="h-5 w-5" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}

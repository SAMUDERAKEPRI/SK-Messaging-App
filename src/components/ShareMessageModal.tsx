import { Camera, Check, Copy, FileArchive, Search, Send, Share2, Users, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import type { FirestoreUserDirectoryEntry } from '../services/firestoreChatService';
import type {
  ChatMessage,
  ChatThread,
  ConnectionMode,
  ContactEntry,
} from '../types/messaging';
import { sanitizeContactSubtitle } from '../utils/validation';
import { Avatar } from './Avatar';

export type ForwardTarget =
  | { kind: 'thread'; threadId: string; title: string }
  | { kind: 'peer'; peer: FirestoreUserDirectoryEntry; title: string };

interface ShareMessageModalProps {
  message: ChatMessage | null;
  threads: ChatThread[];
  currentThreadId: string;
  currentUserId: string;
  connectionMode: ConnectionMode;
  directoryUsers: FirestoreUserDirectoryEntry[];
  contacts: Record<string, ContactEntry>;
  onClose: () => void;
  onForward: (target: ForwardTarget, message: ChatMessage) => Promise<void>;
  onCopyFallback: (text: string) => Promise<void>;
  onNotifyToast: (text: string) => void;
}

async function buildShareFiles(message: ChatMessage): Promise<File[] | undefined> {
  const source = message.attachment?.downloadUrl || message.attachment?.dataUrl;
  if (!source || typeof File === 'undefined') {
    return undefined;
  }
  try {
    const res = await fetch(source);
    const blob = await res.blob();
    const defaultName =
      message.attachment?.kind === 'file' ? 'smessaging-file.zip' : 'smessaging-photo.jpg';
    const fileName = message.attachment?.fileName || defaultName;
    const defaultMime =
      message.attachment?.kind === 'file' ? 'application/zip' : 'image/jpeg';
    const file = new File([blob], fileName, {
      type: message.attachment?.mimeType || blob.type || defaultMime,
    });
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      return [file];
    }
  } catch {
    // Abaikan jika WebView tidak mendukung konversi File untuk share.
  }
  return undefined;
}

export function ShareMessageModal({
  message,
  threads,
  currentThreadId,
  currentUserId,
  connectionMode,
  directoryUsers,
  contacts,
  onClose,
  onForward,
  onCopyFallback,
  onNotifyToast,
}: ShareMessageModalProps) {
  const { isEnglish, t } = useLanguage();
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!message) {
      setQuery('');
      setBusyId(null);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [message, onClose]);

  const targets = useMemo(() => {
    const q = query.trim().toLowerCase();
    const seenPeerIds = new Set<string>();
    const items: Array<{
      key: string;
      title: string;
      subtitle: string;
      avatarColor: string;
      photoUrl?: string;
      isGroup: boolean;
      target: ForwardTarget;
    }> = [];

    const sortedThreads = [...threads]
      .filter((tr) => tr.id !== currentThreadId)
      .sort((a, b) => b.lastMessageAt - a.lastMessageAt);

    for (const thread of sortedThreads) {
      if (thread.type === 'private') {
        const peerId =
          thread.peerUserId ??
          thread.participantIds?.find((id) => id !== currentUserId) ??
          thread.id;
        seenPeerIds.add(peerId);
      }

      const subtitle =
        thread.type === 'group'
          ? t.manageModal.groupSubtitle(
              thread.participantCount ?? thread.members?.length ?? 0
            )
          : sanitizeContactSubtitle(thread.subtitle) ?? thread.lastSeenLabel;

      items.push({
        key: `thread_${thread.id}`,
        title: thread.title,
        subtitle,
        avatarColor: thread.avatarColor,
        isGroup: thread.type === 'group',
        target: { kind: 'thread', threadId: thread.id, title: thread.title },
      });
    }

    if (connectionMode === 'firebase') {
      for (const user of directoryUsers) {
        if (user.uid === currentUserId || user.status !== 'active') continue;
        if (seenPeerIds.has(user.uid)) continue;
        const saved = contacts[user.uid];
        if (!saved) continue;
        const nickname = saved.nickname?.trim();
        const title = nickname || user.displayName;
        const subtitle =
          sanitizeContactSubtitle(user.bio) ||
          user.phoneNumber ||
          t.common.smessagingContact;
        items.push({
          key: `peer_${user.uid}`,
          title,
          subtitle,
          avatarColor: user.avatarColor,
          photoUrl: user.photoURL,
          isGroup: false,
          target: { kind: 'peer', peer: user, title },
        });
      }
    }

    if (!q) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q)
    );
  }, [
    threads,
    currentThreadId,
    currentUserId,
    connectionMode,
    directoryUsers,
    contacts,
    query,
    t,
  ]);

  if (!message) return null;

  const shareableText =
    message.text.trim() ||
    (message.attachment?.fileName
      ? message.attachment.kind === 'file'
        ? `[${t.chatRoom.replyFallbackFile}: ${message.attachment.fileName}]`
        : `[${t.chatRoom.replyFallbackPhoto}: ${message.attachment.fileName}]`
      : '');

  const handleExternalShare = async () => {
    const shareFiles = await buildShareFiles(message);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: isEnglish
            ? `Message from ${message.senderName}`
            : `Pesan dari ${message.senderName}`,
          text: shareableText || undefined,
          ...(shareFiles ? { files: shareFiles } : {}),
        });
        onClose();
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }

    if (shareableText) {
      await onCopyFallback(shareableText);
      onNotifyToast(
        isEnglish
          ? 'Message text copied to share externally'
          : 'Teks pesan disalin untuk dibagikan ke luar aplikasi'
      );
      onClose();
      return;
    }

    onNotifyToast(
      isEnglish
        ? 'Your device does not support direct file/image sharing yet'
        : 'Perangkat belum mendukung berbagi berkas gambar langsung'
    );
  };

  const handleSelectInternalTarget = async (
    key: string,
    target: ForwardTarget
  ) => {
    if (busyId) return;
    setBusyId(key);
    try {
      await onForward(target, message);
      onNotifyToast(t.shareModal.sharedLabel(target.title));
      onClose();
    } catch {
      onNotifyToast(
        isEnglish
          ? 'Failed to forward message. Please try again.'
          : 'Gagal meneruskan pesan. Coba lagi.'
      );
      setBusyId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-message-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#071D36]/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-sky-100 bg-white shadow-2xl sm:rounded-3xl"
      >
        <header className="flex items-center justify-between bg-[#0A2540] px-4 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <Share2 className="h-4.5 w-4.5 text-[#00D2FF]" aria-hidden="true" />
            <h3
              id="share-message-modal-title"
              className="font-display text-base font-bold text-white"
            >
              {t.shareModal.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.shareModal.closeAria}
            className="flex h-8 w-8 items-center justify-center rounded-full text-sky-200 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </header>

        <div className="border-b border-sky-100 bg-[#F4FAFF]/80 p-4">
          <div className="flex items-start gap-3 rounded-2xl border border-sky-100 bg-white p-3">
            {message.attachment?.kind === 'image' && (
              <img
                src={message.attachment.downloadUrl || message.attachment.dataUrl}
                alt={message.attachment.fileName}
                className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 object-cover"
              />
            )}
            {message.attachment?.kind === 'file' && (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-sky-100 bg-[#E0F2FE] text-[#0088CC]">
                <FileArchive className="h-5 w-5" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold text-[#0099E5]">
                {isEnglish ? `From ${message.senderName}` : `Dari ${message.senderName}`}
              </p>
              <p className="mt-0.5 line-clamp-3 text-xs leading-relaxed text-[#0A2540]">
                {message.text.trim() ? (
                  message.text
                ) : message.attachment?.kind === 'file' ? (
                  <span className="inline-flex items-center gap-1 text-[#52667A]">
                    <FileArchive className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {t.shareModal.fileBadge} ({message.attachment?.fileName})
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[#52667A]">
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {t.shareModal.photoBadge} ({message.attachment?.fileName})
                    </span>
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleExternalShare()}
              className="btn-sk-primary inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white shadow-xs"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isEnglish ? 'Share Outside App' : 'Bagikan ke Luar Aplikasi'}
              </span>
            </button>

            {shareableText && (
              <button
                type="button"
                onClick={async () => {
                  await onCopyFallback(shareableText);
                  onNotifyToast(
                    isEnglish
                      ? 'Message text copied to clipboard'
                      : 'Teks pesan disalin ke papan klip'
                  );
                  onClose();
                }}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-sky-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0A2540] transition-colors hover:bg-sky-50"
              >
                <Copy className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                <span>{t.common.copy}</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col p-4">
          <p className="text-xs font-bold text-[#0A2540]">
            {isEnglish
              ? 'Forward to SMessaging Contact or Group'
              : 'Teruskan ke Kontak atau Grup SMessaging'}
          </p>

          <div className="relative mt-2">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.shareModal.searchPlaceholder}
              aria-label={t.shareModal.searchLabel}
              className="min-h-[40px] w-full rounded-xl border border-sky-200 bg-[#F4FAFF]/60 pr-3 pl-9 text-sm text-[#0A2540] focus:border-[#00B4F0] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20"
            />
          </div>

          <div className="custom-scrollbar mt-3 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {targets.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#52667A]">
                {t.shareModal.emptyResult}
              </p>
            ) : (
              targets.map((item) => {
                const isSending = busyId === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void handleSelectInternalTarget(item.key, item.target)}
                    className="flex w-full items-center gap-3 rounded-2xl border border-sky-100 bg-white px-3 py-2.5 text-left transition-colors hover:bg-[#F4FAFF] disabled:opacity-60"
                  >
                    <Avatar
                      name={item.title}
                      colorClass={item.avatarColor}
                      photoUrl={item.photoUrl}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {item.isGroup && (
                          <Users
                            className="h-3.5 w-3.5 shrink-0 text-[#0099E5]"
                            aria-hidden="true"
                          />
                        )}
                        <p className="truncate text-sm font-semibold text-[#0A2540]">
                          {item.title}
                        </p>
                      </div>
                      <p className="truncate text-xs text-[#52667A]">
                        {item.subtitle}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E0F2FE] px-2.5 py-1 text-[11px] font-semibold text-[#0A2540]">
                      {isSending ? (
                        <>
                          <Check className="h-3 w-3" aria-hidden="true" />
                          <span>{t.shareModal.sending}</span>
                        </>
                      ) : (
                        <>
                          <Send className="h-3 w-3 text-[#0099E5]" aria-hidden="true" />
                          <span>{t.shareModal.send}</span>
                        </>
                      )}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

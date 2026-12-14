import {
  AlertCircle,
  Check,
  FileArchive,
  FileText,
  Film,
  Link2,
  Loader2,
  Search,
  Send,
  Share2,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { admobService } from '../services/admobService';
import {
  composeSharedInitialText,
  loadSharedFileAsBrowserFile,
  prepareSharedFileForChat,
  type IncomingSharePayload,
} from '../services/androidShareBridge';
import type { FirestoreUserDirectoryEntry } from '../services/firestoreChatService';
import type {
  ChatThread,
  ConnectionMode,
  ContactEntry,
  MessageAttachment,
} from '../types/messaging';
import { useRegisterBackOverlay } from '../utils/androidBackHandler';
import { formatFileSizeLabel, type PreparedMessageAttachmentResult } from '../utils/imageAttachment';
import { sanitizeContactSubtitle } from '../utils/validation';
import { Avatar } from './Avatar';
import type { ForwardTarget } from './ShareMessageModal';

interface PreparedSharedItemPreview {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  isImage: boolean;
  isVideo: boolean;
  previewUrl?: string;
  prepared?: PreparedMessageAttachmentResult;
  error?: string;
}

interface IncomingShareModalProps {
  payload: IncomingSharePayload | null;
  threads: ChatThread[];
  currentUserId: string;
  connectionMode: ConnectionMode;
  directoryUsers: FirestoreUserDirectoryEntry[];
  contacts: Record<string, ContactEntry>;
  dataSaverMode: boolean;
  onClose: () => void;
  onSendShare: (params: {
    targets: ForwardTarget[];
    text: string;
    attachments: PreparedMessageAttachmentResult[];
  }) => Promise<void>;
}

export function IncomingShareModal({
  payload,
  threads,
  currentUserId,
  connectionMode,
  directoryUsers,
  contacts,
  dataSaverMode,
  onClose,
  onSendShare,
}: IncomingShareModalProps) {
  const { isEnglish, t } = useLanguage();
  const [query, setQuery] = useState('');
  const [messageText, setMessageText] = useState('');
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [filePreviews, setFilePreviews] = useState<PreparedSharedItemPreview[]>([]);
  const [isPreparingFiles, setIsPreparingFiles] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useRegisterBackOverlay(Boolean(payload), () => {
    if (!isSending) {
      onClose();
    }
  });

  useEffect(() => {
    admobService.setOverlaySuppression('incoming_share_modal', Boolean(payload));
    return () => {
      admobService.setOverlaySuppression('incoming_share_modal', false);
    };
  }, [payload]);

  useEffect(() => {
    if (!payload) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSending) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [payload, isSending, onClose]);

  useEffect(() => {
    if (!payload) {
      setQuery('');
      setMessageText('');
      setSelectedKeys([]);
      setFilePreviews([]);
      setIsPreparingFiles(false);
      setIsSending(false);
      setSubmitError(null);
      return;
    }

    setQuery('');
    setSelectedKeys([]);
    setSubmitError(null);
    setMessageText(composeSharedInitialText(payload.subject, payload.text));

    if (!payload.files || payload.files.length === 0) {
      setFilePreviews([]);
      setIsPreparingFiles(false);
      return;
    }

    let cancelled = false;
    const createdObjectUrls: string[] = [];
    setIsPreparingFiles(true);

    void Promise.all(
      payload.files.map(async (meta): Promise<PreparedSharedItemPreview> => {
        const isImage = meta.mimeType.startsWith('image/');
        const isVideo = meta.mimeType.startsWith('video/');

        if (meta.tooLarge) {
          return {
            id: meta.id,
            fileName: meta.fileName,
            mimeType: meta.mimeType,
            sizeBytes: meta.sizeBytes,
            isImage,
            isVideo,
            error: isEnglish
              ? `File exceeds limit (${formatFileSizeLabel(meta.sizeBytes)})`
              : `Ukuran file melebihi batas (${formatFileSizeLabel(meta.sizeBytes)})`,
          };
        }

        try {
          const file = await loadSharedFileAsBrowserFile(meta);
          const prepared = await prepareSharedFileForChat(file, {
            dataSaverMode,
            isEnglish,
          });
          let previewUrl: string | undefined;
          if (isImage) {
            if (prepared.attachment.dataUrl) {
              previewUrl = prepared.attachment.dataUrl;
            } else if (typeof URL !== 'undefined') {
              previewUrl = URL.createObjectURL(file);
              createdObjectUrls.push(previewUrl);
            }
          }
          return {
            id: meta.id,
            fileName: prepared.attachment.fileName || meta.fileName,
            mimeType: prepared.attachment.mimeType || meta.mimeType,
            sizeBytes: prepared.attachment.sizeBytes || meta.sizeBytes,
            isImage,
            isVideo,
            previewUrl,
            prepared,
          };
        } catch (err) {
          return {
            id: meta.id,
            fileName: meta.fileName,
            mimeType: meta.mimeType,
            sizeBytes: meta.sizeBytes,
            isImage,
            isVideo,
            error:
              err instanceof Error
                ? err.message
                : isEnglish
                  ? 'Failed to read shared file.'
                  : 'Gagal memproses berkas yang dibagikan.',
          };
        }
      })
    ).then((results) => {
      if (cancelled) {
        createdObjectUrls.forEach((u) => URL.revokeObjectURL(u));
        return;
      }
      setFilePreviews(results);
      setIsPreparingFiles(false);
    });

    return () => {
      cancelled = true;
      createdObjectUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [payload, dataSaverMode, isEnglish]);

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

    const sortedThreads = [...threads].sort(
      (a, b) => b.lastMessageAt - a.lastMessageAt
    );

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
    currentUserId,
    connectionMode,
    directoryUsers,
    contacts,
    query,
    t,
  ]);

  if (!payload) return null;

  const readyAttachments: PreparedMessageAttachmentResult[] = filePreviews
    .map((f) => f.prepared)
    .filter((p): p is PreparedMessageAttachmentResult => Boolean(p));
  const hasUrlInText = /https?:\/\/\S+/i.test(messageText);
  const canSend =
    !isPreparingFiles &&
    !isSending &&
    selectedKeys.length > 0 &&
    (messageText.trim().length > 0 || readyAttachments.length > 0);

  const toggleTargetKey = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleConfirmSend = async () => {
    if (!canSend) return;
    const chosenTargets = targets
      .filter((item) => selectedKeys.includes(item.key))
      .map((item) => item.target);
    if (chosenTargets.length === 0) return;

    setIsSending(true);
    setSubmitError(null);
    try {
      await onSendShare({
        targets: chosenTargets,
        text: messageText.trim(),
        attachments: readyAttachments,
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : isEnglish
            ? 'Failed to send shared item. Please try again.'
            : 'Gagal mengirim konten yang dibagikan. Silakan coba lagi.'
      );
      setIsSending(false);
    }
  };

  const renderAttachmentBadge = (att: MessageAttachment | undefined, item: PreparedSharedItemPreview) => {
    if (item.isImage && item.previewUrl) {
      return (
        <img
          src={item.previewUrl}
          alt={item.fileName}
          className="h-12 w-12 shrink-0 rounded-xl border border-sky-200/80 object-cover"
        />
      );
    }
    if (item.isVideo) {
      return (
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#0A2540] text-[#00D2FF]">
          <Film className="h-5 w-5" aria-hidden="true" />
        </div>
      );
    }
    const isZip =
      att?.mimeType?.includes('zip') || item.fileName.toLowerCase().endsWith('.zip');
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-sky-200/80 bg-[#E0F2FE] text-[#0088CC]">
        {isZip ? (
          <FileArchive className="h-5 w-5" aria-hidden="true" />
        ) : (
          <FileText className="h-5 w-5" aria-hidden="true" />
        )}
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="incoming-share-modal-title"
      onClick={() => {
        if (!isSending) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#071D36]/70 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-sky-100 bg-white shadow-2xl sm:rounded-3xl"
      >
        <header className="flex items-center justify-between bg-[#0A2540] px-4 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <Share2 className="h-4.5 w-4.5 text-[#00D2FF]" aria-hidden="true" />
            <h3
              id="incoming-share-modal-title"
              className="font-display text-base font-bold text-white"
            >
              {isEnglish ? 'Send to Chat' : 'Kirim ke Obrolan'}
            </h3>
          </div>
          <button
            type="button"
            disabled={isSending}
            onClick={onClose}
            aria-label={t.common.close}
            className="flex h-8 w-8 items-center justify-center rounded-full text-sky-200 hover:bg-white/10 hover:text-white disabled:opacity-50"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </header>

        {/* Pratinjau Konten yang Dibagikan */}
        <div className="space-y-2.5 border-b border-sky-100 bg-[#F4FAFF]/85 px-4 py-3">
          {isPreparingFiles && (
            <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-white px-3 py-2.5 text-xs text-[#0A2540]">
              <Loader2 className="h-4 w-4 animate-spin text-[#0099E5]" aria-hidden="true" />
              <span>
                {isEnglish
                  ? 'Preparing shared media & files...'
                  : 'Menyiapkan media & berkas yang dibagikan...'}
              </span>
            </div>
          )}

          {filePreviews.length > 0 && (
            <div className="custom-scrollbar max-h-36 space-y-1.5 overflow-y-auto pr-0.5">
              {filePreviews.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center gap-2.5 rounded-2xl border bg-white p-2 ${
                    item.error ? 'border-rose-200 bg-rose-50/50' : 'border-sky-100'
                  }`}
                >
                  {renderAttachmentBadge(item.prepared?.attachment, item)}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[#0A2540]">
                      {item.fileName}
                    </p>
                    {item.error ? (
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-rose-600">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{item.error}</span>
                      </p>
                    ) : (
                      <p className="mt-0.5 text-[11px] text-[#52667A] tabular-nums">
                        {formatFileSizeLabel(item.sizeBytes)}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-sky-100 bg-white p-2.5">
            {hasUrlInText && (
              <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-[#0099E5]">
                <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{isEnglish ? 'Shared link / text' : 'Tautan / teks dibagikan'}</span>
              </div>
            )}
            <textarea
              rows={filePreviews.length > 0 ? 2 : 3}
              maxLength={4000}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder={
                filePreviews.length > 0
                  ? isEnglish
                    ? 'Add a message or caption (optional)...'
                    : 'Tambahkan pesan atau keterangan (opsional)...'
                  : isEnglish
                    ? 'Shared message...'
                    : 'Pesan yang dibagikan...'
              }
              className="w-full resize-none bg-transparent text-xs leading-relaxed text-[#0A2540] placeholder:text-[#52667A]/70 focus:outline-none sm:text-sm"
            />
          </div>

          {submitError && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-medium text-rose-700">
              {submitError}
            </p>
          )}
        </div>

        {/* Daftar Penerima (Kontak & Grup) */}
        <div className="flex min-h-0 flex-1 flex-col p-4">
          <p className="text-xs font-bold text-[#0A2540]">
            {isEnglish
              ? 'Choose Contacts or Groups'
              : 'Pilih Kontak atau Grup Penerima'}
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
              placeholder={
                isEnglish
                  ? 'Search contacts or groups...'
                  : 'Cari kontak atau grup...'
              }
              aria-label={
                isEnglish
                  ? 'Search contacts or groups'
                  : 'Cari kontak atau grup'
              }
              className="min-h-[40px] w-full rounded-xl border border-sky-200 bg-[#F4FAFF]/60 pr-9 pl-9 text-sm text-[#0A2540] focus:border-[#00B4F0] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={t.common.close}
                className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-sky-100"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="custom-scrollbar mt-3 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {targets.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#52667A]">
                {t.shareModal.emptyResult}
              </p>
            ) : (
              targets.map((item) => {
                const isSelected = selectedKeys.includes(item.key);
                return (
                  <button
                    key={item.key}
                    type="button"
                    disabled={isSending}
                    onClick={() => toggleTargetKey(item.key)}
                    className={`flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border-[#00B4F0] bg-[#E0F2FE]/55'
                        : 'border-sky-100 bg-white hover:bg-[#F4FAFF]'
                    } disabled:opacity-60`}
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
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        isSelected
                          ? 'border-[#0099E5] bg-[#0099E5] text-white'
                          : 'border-slate-300 bg-white text-transparent'
                      }`}
                      aria-hidden="true"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Footer Kirim */}
        <footer className="flex items-center justify-between gap-2.5 border-t border-sky-100 bg-[#F8FBFF] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <span className="text-xs font-medium text-[#52667A] tabular-nums">
            {selectedKeys.length > 0
              ? isEnglish
                ? `${selectedKeys.length} selected`
                : `${selectedKeys.length} dipilih`
              : isEnglish
                ? 'Select 1+ recipients'
                : 'Pilih 1+ penerima'}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSending}
              onClick={onClose}
              className="min-h-[42px] rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-[#52667A] hover:bg-slate-50 disabled:opacity-50"
            >
              {t.common.cancel}
            </button>
            <button
              type="button"
              disabled={!canSend}
              onClick={() => void handleConfirmSend()}
              className="btn-sk-primary inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-5 text-xs font-semibold text-white shadow-xs disabled:opacity-45"
            >
              {isSending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>{isEnglish ? 'Sending...' : 'Mengirim...'}</span>
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isEnglish ? 'Send' : 'Kirim'}</span>
                </>
              )}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

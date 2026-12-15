import { Check, Loader2, Megaphone, Search, Send, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import type { FirestoreUserDirectoryEntry } from '../services/firestoreChatService';
import type {
  ChatThread,
  ConnectionMode,
  ContactEntry,
} from '../types/messaging';
import { sanitizeContactSubtitle } from '../utils/validation';
import { Avatar } from './Avatar';
import type { ForwardTarget } from './ShareMessageModal';

interface BroadcastModalProps {
  open: boolean;
  currentUserId: string;
  connectionMode: ConnectionMode;
  threads: ChatThread[];
  directoryUsers: FirestoreUserDirectoryEntry[];
  contacts: Record<string, ContactEntry>;
  onClose: () => void;
  onSend: (targets: ForwardTarget[], text: string) => Promise<number>;
  onSuccess: (sentCount: number) => void;
  onError: (message: string) => void;
}

interface BroadcastCandidate {
  key: string;
  title: string;
  subtitle: string;
  avatarColor: string;
  photoUrl?: string;
  target: ForwardTarget;
}

export function BroadcastModal({
  open,
  currentUserId,
  connectionMode,
  threads,
  directoryUsers,
  contacts,
  onClose,
  onSend,
  onSuccess,
  onError,
}: BroadcastModalProps) {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [messageText, setMessageText] = useState('');
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setSelectedKeys([]);
      setMessageText('');
      setIsSending(false);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSending) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, isSending, onClose]);

  const candidates = useMemo<BroadcastCandidate[]>(() => {
    const items: BroadcastCandidate[] = [];
    const seenPeerIds = new Set<string>();

    const privateThreads = [...threads]
      .filter((tr) => tr.type === 'private')
      .sort((a, b) => b.lastMessageAt - a.lastMessageAt);

    for (const thread of privateThreads) {
      const peerId =
        thread.peerUserId ??
        thread.participantIds?.find((id) => id !== currentUserId) ??
        thread.id;
      seenPeerIds.add(peerId);

      const dirPeer = directoryUsers.find((u) => u.uid === peerId);
      const subtitle =
        sanitizeContactSubtitle(thread.subtitle) ??
        dirPeer?.phoneNumber ??
        thread.lastSeenLabel;

      items.push({
        key: `thread_${thread.id}`,
        title: thread.title,
        subtitle,
        avatarColor: thread.avatarColor,
        photoUrl: dirPeer?.photoURL,
        target: { kind: 'thread', threadId: thread.id, title: thread.title },
      });
    }

    if (connectionMode === 'firebase') {
      for (const user of directoryUsers) {
        if (user.uid === currentUserId || user.status !== 'active') continue;
        if (seenPeerIds.has(user.uid)) continue;
        if (!contacts[user.uid]) continue;
        const title = contacts[user.uid].nickname?.trim() || user.displayName;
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
          target: { kind: 'peer', peer: user, title },
        });
      }
    }

    return items;
  }, [threads, directoryUsers, currentUserId, connectionMode, contacts, t]);

  const filteredCandidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q)
    );
  }, [candidates, query]);

  if (!open) return null;

  const selectedSet = new Set(selectedKeys);
  const allFilteredSelected =
    filteredCandidates.length > 0 &&
    filteredCandidates.every((c) => selectedSet.has(c.key));

  const toggleSelect = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const handleToggleSelectAll = () => {
    if (allFilteredSelected) {
      const visibleKeys = new Set(filteredCandidates.map((c) => c.key));
      setSelectedKeys((prev) => prev.filter((k) => !visibleKeys.has(k)));
      return;
    }
    const merged = new Set(selectedKeys);
    for (const item of filteredCandidates) {
      merged.add(item.key);
    }
    setSelectedKeys(Array.from(merged));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = messageText.trim();
    if (!trimmed || selectedKeys.length === 0 || isSending) return;

    const chosenTargets = candidates
      .filter((c) => selectedSet.has(c.key))
      .map((c) => c.target);

    if (chosenTargets.length === 0) return;

    setIsSending(true);
    try {
      const sentCount = await onSend(chosenTargets, trimmed);
      onSuccess(sentCount);
      onClose();
    } catch {
      onError(t.features.broadcastModal.errorToast);
      setIsSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="broadcast-modal-title"
      onClick={() => !isSending && onClose()}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#071D36]/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl"
      >
        <header className="flex items-center justify-between bg-[#0A2540] px-4 py-3.5 text-white">
          <div className="flex min-w-0 items-center gap-2.5">
            <Megaphone
              className="h-4.5 w-4.5 shrink-0 text-[#00D2FF]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h3
                id="broadcast-modal-title"
                className="truncate font-display text-base font-bold text-white"
              >
                {t.features.broadcastModal.title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            disabled={isSending}
            onClick={onClose}
            aria-label={t.features.broadcastModal.closeAria}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-sky-200 hover:bg-white/10 hover:text-white disabled:opacity-50"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col">
          <div className="border-b border-slate-100 px-4 pt-3 pb-2.5">
            <p className="text-xs leading-relaxed text-[#52667A]">
              {t.features.broadcastModal.subtitle}
            </p>

            <div className="relative mt-2.5">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.features.broadcastModal.searchPlaceholder}
                className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 pr-3 pl-9 text-sm text-[#0A2540] focus:border-[#00B4F0] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20"
              />
            </div>

            <div className="mt-2.5 flex items-center justify-between text-xs">
              <span className="font-medium text-[#52667A]">
                {t.features.broadcastModal.selectedCount(selectedKeys.length)}
              </span>
              {filteredCandidates.length > 0 && (
                <button
                  type="button"
                  onClick={handleToggleSelectAll}
                  className="font-semibold text-[#0088CC] hover:underline"
                >
                  {allFilteredSelected
                    ? t.features.broadcastModal.clearSelection
                    : t.features.broadcastModal.selectAll}
                </button>
              )}
            </div>
          </div>

          <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto divide-y divide-slate-100">
            {filteredCandidates.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-[#52667A]">
                {t.features.broadcastModal.emptyContacts}
              </p>
            ) : (
              filteredCandidates.map((item) => {
                const checked = selectedSet.has(item.key);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleSelect(item.key)}
                    className={`flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                      checked ? 'bg-[#F4FAFF]' : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <Avatar
                      name={item.title}
                      colorClass={item.avatarColor}
                      photoUrl={item.photoUrl}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-semibold text-[#0A2540]">
                        {item.title}
                      </p>
                      <p className="truncate text-xs text-[#52667A]">
                        {item.subtitle}
                      </p>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        checked
                          ? 'border-[#0099E5] bg-[#0099E5] text-white'
                          : 'border-slate-300 bg-white text-transparent'
                      }`}
                    >
                      <Check className="h-3 w-3" strokeWidth={2.5} />
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <div className="border-t border-slate-100 bg-slate-50/70 p-4">
            <label
              htmlFor="broadcast-message-input"
              className="mb-1.5 block text-xs font-semibold text-[#0A2540]"
            >
              {t.features.broadcastModal.messageLabel}
            </label>
            <textarea
              id="broadcast-message-input"
              rows={3}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder={t.features.broadcastModal.messagePlaceholder}
              className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-[#0A2540] placeholder:text-slate-400 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20"
            />
            <button
              type="submit"
              disabled={
                isSending || selectedKeys.length === 0 || messageText.trim().length === 0
              }
              className="btn-sk-primary mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>{t.features.broadcastModal.sending}</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>{t.features.broadcastModal.sendCta(selectedKeys.length)}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import {
  BookUser,
  Camera,
  Check,
  CheckCheck,
  Clock,
  Loader2,
  MessageSquare,
  MessageSquarePlus,
  Pencil,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FirestoreUserDirectoryEntry } from '../services/firestoreChatService';
import type {
  ChatMessage,
  ChatThread,
  ConnectionMode,
  ContactEntry,
  MessageStatus,
  ThreadFilter,
  UserProfile,
} from '../types/messaging';
import {
  countGroupThreads,
  countTotalUnread,
  filterAndSortThreads,
  getLastMessageForThread,
  getMessagePreviewSummary,
} from '../utils/messagingLogic';
import { useNowTick } from '../hooks/useNowTick';
import {
  formatFullDateTime,
  formatThreadTimestamp,
  validateContactName,
} from '../utils/validation';
import { Avatar } from './Avatar';
import { BrandWordmark } from './BrandLogo';

interface ChatSidebarProps {
  profile: UserProfile;
  connectionMode: ConnectionMode;
  threads: ChatThread[];
  messages: ChatMessage[];
  directoryUsers: FirestoreUserDirectoryEntry[];
  contacts: Record<string, ContactEntry>;
  activeThreadId: string | null;
  searchQuery: string;
  filter: ThreadFilter;
  onSelectThread: (threadId: string) => void;
  onSelectContactPeer: (peerUser: FirestoreUserDirectoryEntry) => Promise<void>;
  onSaveContactName: (
    contactUid: string,
    nickname: string,
    originalName?: string,
    phoneNumber?: string
  ) => Promise<void>;
  onResetContactName: (contactUid: string) => Promise<void>;
  onRequestDeleteContact: (
    contactUid: string,
    displayName: string,
    threadId?: string
  ) => void;
  onChangeSearch: (value: string) => void;
  onChangeFilter: (filter: ThreadFilter) => void;
  pendingCount?: number;
  onOpenNewChat: () => void;
  onOpenSettings: () => void;
  onOpenAdmin?: () => void;
}

interface ResolvedContactRow {
  contactKey: string;
  displayName: string;
  originalName: string;
  hasCustomNickname: boolean;
  subtitle: string;
  phoneNumber?: string;
  avatarColor: string;
  photoURL?: string;
  isOnline: boolean;
  existingThreadId?: string;
  peerUser?: FirestoreUserDirectoryEntry;
}

function SidebarStatusIcon({ status }: { status: MessageStatus }) {
  switch (status) {
    case 'queued':
      return <Clock className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />;
    case 'sending':
      return (
        <Loader2
          className="h-3.5 w-3.5 shrink-0 animate-spin text-[#0099E5]"
          aria-hidden="true"
        />
      );
    case 'sent':
      return <Check className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />;
    case 'delivered':
      return (
        <CheckCheck className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
      );
    case 'read':
      return (
        <CheckCheck className="h-3.5 w-3.5 shrink-0 text-[#00B4F0]" aria-hidden="true" />
      );
  }
}

export function ChatSidebar({
  profile,
  connectionMode,
  threads,
  messages,
  directoryUsers,
  contacts,
  activeThreadId,
  searchQuery,
  filter,
  onSelectThread,
  onSelectContactPeer,
  onSaveContactName,
  onResetContactName,
  onRequestDeleteContact,
  onChangeSearch,
  onChangeFilter,
  pendingCount = 0,
  onOpenNewChat,
  onOpenSettings,
  onOpenAdmin,
}: ChatSidebarProps) {
  const now = useNowTick();
  const [sidebarTab, setSidebarTab] = useState<'chats' | 'contacts'>('chats');
  const [editingContactKey, setEditingContactKey] = useState<string | null>(null);
  const [editingName, setEditingName] = useState<string>('');
  const [editingOriginalName, setEditingOriginalName] = useState<string | undefined>(undefined);
  const [editingPhone, setEditingPhone] = useState<string | undefined>(undefined);
  const [isSavingContact, setIsSavingContact] = useState<boolean>(false);
  const [contactError, setContactError] = useState<string | null>(null);

  const filteredThreads = filterAndSortThreads(threads, messages, searchQuery, filter);
  const totalUnread = countTotalUnread(threads);
  const groupCount = countGroupThreads(threads);

  const resolvedContacts = useMemo<ResolvedContactRow[]>(() => {
    const queryLower = searchQuery.trim().toLowerCase();
    const list: ResolvedContactRow[] = [];

    if (connectionMode === 'firebase') {
      const privateThreadByPeer = new Map<string, ChatThread>();
      for (const t of threads) {
        if (t.type === 'private' && t.peerUserId) {
          privateThreadByPeer.set(t.peerUserId, t);
        }
      }

      for (const peer of directoryUsers) {
        if (peer.status !== 'active' || peer.uid === profile.id) continue;
        const saved = contacts[peer.uid];
        const displayName = saved?.nickname || peer.displayName;
        const hasCustomNickname = Boolean(
          saved?.nickname && saved.nickname !== peer.displayName
        );
        const existingThread = privateThreadByPeer.get(peer.uid);
        const subtitle = hasCustomNickname
          ? `Asli: ${peer.displayName}`
          : peer.phoneNumber || peer.bio || (peer.isOnline ? 'Online' : 'Anggota SMessaging');

        list.push({
          contactKey: peer.uid,
          displayName,
          originalName: peer.displayName,
          hasCustomNickname,
          subtitle,
          phoneNumber: peer.phoneNumber,
          avatarColor: peer.avatarColor,
          photoURL: peer.photoURL,
          isOnline: peer.isOnline,
          existingThreadId: existingThread?.id,
          peerUser: peer,
        });
      }
    } else {
      for (const thread of threads) {
        if (thread.type !== 'private') continue;
        const contactKey = thread.peerUserId ?? thread.id;
        if (contactKey === profile.id) continue;
        const saved = contacts[contactKey];
        const originalName = thread.originalTitle ?? saved?.originalName ?? thread.title;
        const displayName = saved?.nickname || thread.title;
        const hasCustomNickname = Boolean(
          saved?.nickname && saved.nickname !== originalName
        );
        const subtitle = hasCustomNickname
          ? `Asli: ${originalName}`
          : thread.subtitle || thread.lastSeenLabel;

        list.push({
          contactKey,
          displayName,
          originalName,
          hasCustomNickname,
          subtitle,
          phoneNumber: thread.subtitle?.startsWith('+') ? thread.subtitle : undefined,
          avatarColor: thread.avatarColor,
          isOnline: thread.isOnline,
          existingThreadId: thread.id,
        });
      }
    }

    return list
      .filter((row) => {
        if (!queryLower) return true;
        return (
          row.displayName.toLowerCase().includes(queryLower) ||
          row.originalName.toLowerCase().includes(queryLower) ||
          (row.phoneNumber?.toLowerCase().includes(queryLower) ?? false) ||
          row.subtitle.toLowerCase().includes(queryLower)
        );
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'id-ID'));
  }, [connectionMode, directoryUsers, threads, contacts, profile.id, searchQuery]);

  const filterChips: { key: ThreadFilter; label: string; count: number }[] = [
    { key: 'all', label: 'Semua', count: threads.length },
    { key: 'unread', label: 'Belum Dibaca', count: totalUnread },
    { key: 'group', label: 'Grup', count: groupCount },
  ];

  const beginEditContact = (row: ResolvedContactRow) => {
    setContactError(null);
    setEditingContactKey(row.contactKey);
    setEditingName(row.displayName);
    setEditingOriginalName(row.originalName);
    setEditingPhone(row.phoneNumber);
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingContactKey) return;
    setContactError(null);
    const check = validateContactName(editingName);
    if (!check.valid) {
      setContactError(check.error ?? 'Nama kontak tidak valid.');
      return;
    }

    setIsSavingContact(true);
    try {
      await onSaveContactName(
        editingContactKey,
        check.cleaned,
        editingOriginalName,
        editingPhone
      );
      setEditingContactKey(null);
      setEditingName('');
    } catch (err) {
      setContactError(
        err instanceof Error ? err.message : 'Gagal menyimpan nama kontak.'
      );
    } finally {
      setIsSavingContact(false);
    }
  };

  const handleResetContact = async (contactKey: string) => {
    setContactError(null);
    setIsSavingContact(true);
    try {
      await onResetContactName(contactKey);
      setEditingContactKey(null);
    } catch (err) {
      setContactError(
        err instanceof Error ? err.message : 'Gagal mengembalikan nama kontak.'
      );
    } finally {
      setIsSavingContact(false);
    }
  };

  const handleOpenContactChat = async (row: ResolvedContactRow) => {
    if (row.existingThreadId) {
      onSelectThread(row.existingThreadId);
      return;
    }
    if (row.peerUser) {
      await onSelectContactPeer(row.peerUser);
    }
  };

  return (
    <aside
      aria-label="Daftar obrolan dan kontak"
      className="relative flex h-full w-full flex-col overflow-x-hidden border-r border-slate-200 bg-white"
    >
      {/* Header bersih: ikon maskot + wordmark SMessaging + ikon aksi */}
      <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
        <div className="min-w-0">
          <BrandWordmark size="sm" showMark showTagline />
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setSidebarTab((prev) => (prev === 'contacts' ? 'chats' : 'contacts'))}
            aria-label={sidebarTab === 'contacts' ? 'Kembali ke daftar obrolan' : 'Buka daftar kontak'}
            title="Daftar Kontak"
            className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
              sidebarTab === 'contacts'
                ? 'bg-[#E0F2FE] text-[#0A2540]'
                : 'text-[#52667A] hover:bg-sky-50 hover:text-[#0A2540]'
            }`}
          >
            <BookUser className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
          {profile.role === 'admin' && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              aria-label="Buka Panel Admin Pengelola"
              title="Panel Admin Pengelola"
              className="relative flex h-10 w-10 items-center justify-center rounded-full text-[#0A2540] transition-colors hover:bg-sky-50"
            >
              <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
              {pendingCount > 0 && (
                <span className="absolute top-1 right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white tabular-nums">
                  {pendingCount}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Pengaturan dan profil"
            title="Pengaturan & Profil"
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#52667A] transition-colors hover:bg-sky-50 hover:text-[#0A2540]"
          >
            <Settings className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Bilah pencarian kapsul + chip filter atau judul daftar kontak */}
      <div className="space-y-2.5 border-b border-sky-100 px-4 pt-1 pb-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52667A]"
            aria-hidden="true"
          />
          <label htmlFor="chat-search-input" className="sr-only">
            {sidebarTab === 'contacts'
              ? 'Cari nama atau nomor kontak'
              : 'Cari percakapan atau isi pesan'}
          </label>
          <input
            id="chat-search-input"
            type="search"
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder={
              sidebarTab === 'contacts'
                ? 'Cari kontak di SMessaging...'
                : 'Cari di SMessaging...'
            }
            className="min-h-[42px] w-full rounded-full bg-[#F4FAFF] pr-10 pl-10 text-sm text-[#0A2540] ring-1 ring-sky-200/70 placeholder:text-[#52667A]/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/35"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onChangeSearch('')}
              aria-label="Hapus pencarian"
              className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-sky-100 hover:text-[#0A2540]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {sidebarTab === 'chats' ? (
          <div
            role="tablist"
            aria-label="Filter percakapan"
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
          >
            {filterChips.map((chip) => {
              const active = filter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onChangeFilter(chip.key)}
                  className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors tabular-nums whitespace-nowrap ${
                    active
                      ? 'border-[#BAE6FD] bg-[#E0F2FE] text-[#0A2540]'
                      : 'border-slate-200 bg-white text-[#52667A] hover:bg-sky-50/50 hover:text-[#0A2540]'
                  }`}
                >
                  <span>{chip.label}</span>
                  {chip.count > 0 && (
                    <span
                      className={`text-[11px] font-bold ${
                        active ? 'text-[#0088CC]' : 'text-slate-400'
                      }`}
                    >
                      {chip.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <p className="text-xs font-bold text-[#0A2540]">
              Daftar Kontak ({resolvedContacts.length})
            </p>
            <button
              type="button"
              onClick={onOpenNewChat}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-[#BAE6FD] bg-[#E0F2FE]/70 px-3 py-1 text-xs font-semibold text-[#0A2540] transition-colors hover:bg-[#E0F2FE]"
            >
              <UserPlus className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
              <span>Obrolan Baru</span>
            </button>
          </div>
        )}
      </div>

      {/* Konten Utama: Daftar Obrolan atau Daftar Kontak */}
      <div className="custom-scrollbar flex-1 overflow-y-auto pb-20">
        {sidebarTab === 'contacts' ? (
          resolvedContacts.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E0F2FE] text-[#0099E5]">
                <BookUser className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="mt-3 text-sm font-semibold text-[#0A2540]">
                {searchQuery ? 'Kontak tidak ditemukan' : 'Belum ada kontak tersedia'}
              </p>
              <p className="mt-1 text-xs text-[#52667A]">
                {searchQuery
                  ? 'Coba kata kunci nama atau nomor telepon lain.'
                  : 'Tambahkan kontak atau mulai obrolan baru dengan menekan tombol di bawah.'}
              </p>
              <button
                type="button"
                onClick={searchQuery ? () => onChangeSearch('') : onOpenNewChat}
                className="mt-4 min-h-[38px] rounded-full border border-sky-200 bg-white px-4 py-1.5 text-xs font-semibold text-[#0099E5] hover:bg-sky-50"
              >
                {searchQuery ? 'Reset Pencarian' : 'Mulai Obrolan Baru'}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100/90">
              {contactError && (
                <div
                  role="alert"
                  className="mx-4 my-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                >
                  {contactError}
                </div>
              )}

              <ul role="list" className="divide-y divide-slate-100/80">
                {resolvedContacts.map((row) => {
                  const isEditing = editingContactKey === row.contactKey;

                  if (isEditing) {
                    return (
                      <li key={row.contactKey} className="bg-sky-50/40 px-4 py-3">
                        <form
                          onSubmit={(e) => void handleSaveContact(e)}
                          className="space-y-2.5"
                        >
                          <label
                            htmlFor={`sidebar-edit-contact-${row.contactKey}`}
                            className="block text-[11px] font-semibold text-[#0A2540]"
                          >
                            Edit Nama Kontak ({row.originalName})
                          </label>
                          <input
                            id={`sidebar-edit-contact-${row.contactKey}`}
                            type="text"
                            maxLength={80}
                            autoFocus
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            disabled={isSavingContact}
                            className="min-h-[38px] w-full rounded-xl border border-sky-200 bg-white px-3 text-xs text-[#0A2540] focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            {row.hasCustomNickname ? (
                              <button
                                type="button"
                                disabled={isSavingContact}
                                onClick={() => void handleResetContact(row.contactKey)}
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                <span>Nama Asli</span>
                              </button>
                            ) : (
                              <span />
                            )}
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isSavingContact}
                                onClick={() => setEditingContactKey(null)}
                                className="min-h-[32px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                Batal
                              </button>
                              <button
                                type="submit"
                                disabled={isSavingContact}
                                className="btn-sk-primary min-h-[32px] rounded-lg px-3 text-xs font-semibold text-white disabled:opacity-60"
                              >
                                {isSavingContact ? 'Menyimpan...' : 'Simpan'}
                              </button>
                            </div>
                          </div>
                        </form>
                      </li>
                    );
                  }

                  return (
                    <li
                      key={row.contactKey}
                      className="flex items-center gap-2.5 px-4 py-2.5 transition-colors hover:bg-slate-50"
                    >
                      <button
                        type="button"
                        onClick={() => void handleOpenContactChat(row)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <Avatar
                          name={row.displayName}
                          colorClass={row.avatarColor}
                          photoUrl={row.photoURL}
                          size="md"
                          isOnline={row.isOnline}
                          showPresence
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {row.displayName}
                          </p>
                          <p className="truncate text-xs text-slate-500">{row.subtitle}</p>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => beginEditContact(row)}
                          aria-label={`Edit nama kontak ${row.displayName}`}
                          title="Edit Nama Kontak"
                          className="flex h-9 w-9 items-center justify-center rounded-xl text-[#52667A] transition-colors hover:bg-sky-50 hover:text-[#0099E5]"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onRequestDeleteContact(
                              row.contactKey,
                              row.displayName,
                              row.existingThreadId
                            )
                          }
                          aria-label={`Hapus kontak ${row.displayName}`}
                          title="Hapus Kontak"
                          className="flex h-9 w-9 items-center justify-center rounded-xl text-[#52667A] transition-colors hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )
        ) : filteredThreads.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E0F2FE] text-[#0099E5]">
              <MessageSquarePlus className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-semibold text-[#0A2540]">
              Tidak ada percakapan ditemukan
            </p>
            <p className="mt-1 text-xs text-[#52667A]">
              {filter === 'unread'
                ? 'Semua pesan telah Anda baca.'
                : filter === 'group'
                  ? 'Belum ada grup obrolan yang cocok dengan pencarian Anda.'
                  : 'Coba kata kunci lain atau mulai obrolan baru.'}
            </p>
            {(searchQuery || filter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  onChangeSearch('');
                  onChangeFilter('all');
                }}
                className="mt-4 min-h-[38px] rounded-full border border-sky-200 bg-white px-4 py-1.5 text-xs font-semibold text-[#0099E5] hover:bg-sky-50"
              >
                Tampilkan Semua Obrolan
              </button>
            )}
          </div>
        ) : (
          <ul role="list" className="divide-y divide-slate-100/80">
            {filteredThreads.map((thread) => {
              const isSelected = thread.id === activeThreadId;
              const lastMessage = getLastMessageForThread(messages, thread.id);
              const isOwnLast = Boolean(lastMessage && lastMessage.senderId === profile.id);
              const hasAttachment = Boolean(lastMessage?.attachment?.kind === 'image');
              const previewText = thread.isTyping
                ? thread.type === 'group' && thread.typingUserName
                  ? `${thread.typingUserName} sedang mengetik...`
                  : 'Sedang mengetik...'
                : lastMessage
                  ? getMessagePreviewSummary(lastMessage, profile.id)
                  : thread.lastMessageText ?? thread.subtitle ?? 'Belum ada pesan';

              return (
                <li key={thread.id}>
                  <button
                    type="button"
                    onClick={() => onSelectThread(thread.id)}
                    aria-current={isSelected ? 'true' : undefined}
                    className={`flex w-full items-center gap-3.5 px-4 py-3 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#E0F2FE]/55'
                        : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <Avatar
                      name={thread.title}
                      colorClass={thread.avatarColor}
                      size="md"
                      isOnline={thread.isOnline}
                      showPresence={thread.type === 'private'}
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          {thread.type === 'group' && (
                            <Users
                              className="h-3.5 w-3.5 shrink-0 text-[#0099E5]"
                              aria-hidden="true"
                            />
                          )}
                          <span className="truncate text-sm font-semibold text-[#0A2540]">
                            {thread.title}
                          </span>
                        </div>
                        <span
                          title={formatFullDateTime(thread.lastMessageAt)}
                          className={`shrink-0 text-[11px] font-medium tabular-nums ${
                            thread.unreadCount > 0 ? 'text-[#0099E5]' : 'text-slate-400'
                          }`}
                        >
                          {formatThreadTimestamp(thread.lastMessageAt, now)}
                        </span>
                      </div>

                      <div className="mt-1 flex items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-1 items-center gap-1.5">
                          {!thread.isTyping && isOwnLast && lastMessage && (
                            <SidebarStatusIcon status={lastMessage.status} />
                          )}
                          {!thread.isTyping && hasAttachment && (
                            <Camera
                              className="h-3.5 w-3.5 shrink-0 text-slate-400"
                              aria-hidden="true"
                            />
                          )}
                          <p
                            className={`truncate text-xs ${
                              thread.isTyping
                                ? 'font-semibold text-[#0099E5]'
                                : thread.unreadCount > 0
                                  ? 'font-medium text-[#0A2540]'
                                  : 'text-[#52667A]'
                            }`}
                          >
                            {previewText}
                          </p>
                        </div>

                        {thread.unreadCount > 0 && (
                          <span
                            aria-label={`${thread.unreadCount} pesan belum dibaca`}
                            className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#00B4F0] px-1.5 text-[11px] font-semibold text-white tabular-nums"
                          >
                            {thread.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* FAB Mulai Obrolan Baru di kanan bawah di atas bilah navigasi */}
      <button
        type="button"
        onClick={onOpenNewChat}
        aria-label="Mulai obrolan baru atau buat grup"
        title="Mulai Obrolan Baru / Buat Grup"
        className="btn-sk-primary absolute right-4 bottom-[calc(4.6rem+env(safe-area-inset-bottom))] z-20 flex h-13 w-13 items-center justify-center rounded-2xl text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.4)] transition-transform duration-150 active:scale-[0.97] focus:outline-none focus:ring-2 focus:ring-[#00B4F0] focus:ring-offset-2"
      >
        <MessageSquarePlus className="h-5.5 w-5.5" aria-hidden="true" />
      </button>

      {/* Bilah navigasi bawah 4-tab: Obrolan, Grup, Kontak, Profil */}
      <nav
        aria-label="Navigasi utama SMessaging"
        className="grid min-h-[3.5rem] shrink-0 grid-cols-4 border-t border-sky-100 bg-white px-1.5 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]"
      >
        <button
          type="button"
          onClick={() => {
            setSidebarTab('chats');
            onChangeFilter('all');
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
            sidebarTab === 'chats' && filter !== 'group'
              ? 'text-[#0A2540]'
              : 'text-[#52667A] hover:text-[#0A2540]'
          }`}
        >
          <span
            className={`flex h-7 w-11 items-center justify-center rounded-full ${
              sidebarTab === 'chats' && filter !== 'group'
                ? 'bg-[#E0F2FE] text-[#0099E5]'
                : ''
            }`}
          >
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>Obrolan</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSidebarTab('chats');
            onChangeFilter('group');
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
            sidebarTab === 'chats' && filter === 'group'
              ? 'text-[#0A2540]'
              : 'text-[#52667A] hover:text-[#0A2540]'
          }`}
        >
          <span
            className={`flex h-7 w-11 items-center justify-center rounded-full ${
              sidebarTab === 'chats' && filter === 'group'
                ? 'bg-[#E0F2FE] text-[#0099E5]'
                : ''
            }`}
          >
            <Users className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>Grup</span>
        </button>

        <button
          type="button"
          onClick={() => setSidebarTab('contacts')}
          aria-current={sidebarTab === 'contacts' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
            sidebarTab === 'contacts'
              ? 'text-[#0A2540]'
              : 'text-[#52667A] hover:text-[#0A2540]'
          }`}
        >
          <span
            className={`flex h-7 w-11 items-center justify-center rounded-full ${
              sidebarTab === 'contacts' ? 'bg-[#E0F2FE] text-[#0099E5]' : ''
            }`}
          >
            <BookUser className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>Kontak</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-[#52667A] transition-colors hover:text-[#0A2540]"
        >
          <span className="flex h-7 w-11 items-center justify-center rounded-full">
            <Settings className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>Profil</span>
        </button>
      </nav>
    </aside>
  );
}

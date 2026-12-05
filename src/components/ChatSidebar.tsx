import {
  BookUser,
  Camera,
  Check,
  CheckCheck,
  CircleDashed,
  Clock,
  LayoutGrid,
  Loader2,
  MessageSquare,
  MessageSquarePlus,
  Paperclip,
  Phone,
  Search,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type { FirestoreUserDirectoryEntry } from '../services/firestoreChatService';
import type {
  CallHistoryEntry,
  CallType,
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
} from '../utils/validation';
import { Avatar } from './Avatar';
import { BrandWordmark } from './BrandLogo';
import { CallsView, type CallPeerTarget } from './CallsView';
import { ContactsView } from './ContactsView';
import { FeaturesHubView } from './FeaturesHubView';
import type { HelpAboutModalTopic } from './HelpAndAboutModals';
import { StatusView } from './StatusView';

export type MainNavTab = 'chats' | 'contacts' | 'calls' | 'status' | 'features';

interface ChatSidebarProps {
  activeMainTab: MainNavTab;
  onChangeMainTab: (tab: MainNavTab) => void;
  profile: UserProfile;
  connectionMode: ConnectionMode;
  threads: ChatThread[];
  messages: ChatMessage[];
  directoryUsers: FirestoreUserDirectoryEntry[];
  contacts: Record<string, ContactEntry>;
  callHistory: CallHistoryEntry[];
  activeThreadId: string | null;
  searchQuery: string;
  filter: ThreadFilter;
  onSelectThread: (threadId: string) => void;
  onSelectContactPeer: (peerUser: FirestoreUserDirectoryEntry) => Promise<void>;
  onAddLocalContactByPhone?: (phoneNumber: string, nickname?: string) => Promise<string | void>;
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
  onStartCallWithPeer: (target: CallPeerTarget, callType: CallType) => void;
  onClearLocalCallHistory?: () => void;
  onReplyToStatus: (params: {
    authorId: string;
    authorName: string;
    authorAvatarColor: string;
    statusSummary: string;
    replyText: string;
  }) => Promise<void> | void;
  onChangeSearch: (value: string) => void;
  onChangeFilter: (filter: ThreadFilter) => void;
  pendingCount?: number;
  onOpenNewChat: () => void;
  onOpenNewContact: () => void;
  contactNotice?: string | null;
  onDismissContactNotice?: () => void;
  onOpenSettings: () => void;
  onOpenAdmin?: () => void;
  onOpenHelpTopic: (topic: HelpAboutModalTopic) => void;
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
  activeMainTab,
  onChangeMainTab,
  profile,
  connectionMode,
  threads,
  messages,
  directoryUsers,
  contacts,
  callHistory,
  activeThreadId,
  searchQuery,
  filter,
  onSelectThread,
  onSelectContactPeer,
  onAddLocalContactByPhone,
  onSaveContactName,
  onResetContactName,
  onRequestDeleteContact,
  onStartCallWithPeer,
  onClearLocalCallHistory,
  onReplyToStatus,
  onChangeSearch,
  onChangeFilter,
  pendingCount = 0,
  onOpenNewChat,
  onOpenNewContact,
  contactNotice,
  onDismissContactNotice,
  onOpenSettings,
  onOpenAdmin,
  onOpenHelpTopic,
}: ChatSidebarProps) {
  const now = useNowTick();

  const filteredThreads = filterAndSortThreads(threads, messages, searchQuery, filter);
  const totalUnread = countTotalUnread(threads);
  const groupCount = countGroupThreads(threads);
  const missedCallCount = callHistory.filter(
    (c) => c.status === 'missed' && c.direction === 'incoming'
  ).length;

  const filterChips: { key: ThreadFilter; label: string; count: number }[] = [
    { key: 'all', label: 'Semua', count: threads.length },
    { key: 'unread', label: 'Belum Dibaca', count: totalUnread },
    { key: 'group', label: 'Grup', count: groupCount },
  ];

  return (
    <aside
      aria-label="Navigasi dan daftar SMessaging"
      className="relative flex h-full w-full flex-col overflow-x-hidden border-r border-slate-200 bg-white"
    >
      {/* Panel Aktif di Atas Bilah Navigasi 5-Tab */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {activeMainTab === 'contacts' && (
          <ContactsView
            profile={profile}
            connectionMode={connectionMode}
            threads={threads}
            directoryUsers={directoryUsers}
            contacts={contacts}
            contactNotice={contactNotice}
            onDismissContactNotice={onDismissContactNotice}
            onOpenNewContact={onOpenNewContact}
            onSelectThread={(threadId) => {
              onSelectThread(threadId);
              onChangeMainTab('chats');
            }}
            onSelectContactPeer={async (peer) => {
              await onSelectContactPeer(peer);
              onChangeMainTab('chats');
            }}
            onAddLocalContactByPhone={onAddLocalContactByPhone}
            onSaveContactName={onSaveContactName}
            onResetContactName={onResetContactName}
            onRequestDeleteContact={onRequestDeleteContact}
            onStartCallWithPeer={onStartCallWithPeer}
          />
        )}

        {activeMainTab === 'calls' && (
          <CallsView
            profile={profile}
            connectionMode={connectionMode}
            threads={threads}
            directoryUsers={directoryUsers}
            contacts={contacts}
            callHistory={callHistory}
            onStartCallWithPeer={onStartCallWithPeer}
            onClearLocalCallHistory={onClearLocalCallHistory}
            onOpenNewContact={onOpenNewContact}
          />
        )}

        {activeMainTab === 'status' && (
          <StatusView
            profile={profile}
            connectionMode={connectionMode}
            threads={threads}
            directoryUsers={directoryUsers}
            contacts={contacts}
            onReplyToStatus={onReplyToStatus}
          />
        )}

        {activeMainTab === 'features' && (
          <FeaturesHubView
            profile={profile}
            connectionMode={connectionMode}
            threads={threads}
            directoryUsers={directoryUsers}
            contacts={contacts}
            pendingCount={pendingCount}
            onSelectThread={(threadId) => {
              onSelectThread(threadId);
              onChangeMainTab('chats');
            }}
            onSelectContactPeer={async (peer) => {
              await onSelectContactPeer(peer);
              onChangeMainTab('chats');
            }}
            onSaveContactName={onSaveContactName}
            onResetContactName={onResetContactName}
            onRequestDeleteContact={onRequestDeleteContact}
            onStartCallWithPeer={onStartCallWithPeer}
            onSwitchToGroupChats={() => {
              onChangeFilter('group');
              onChangeMainTab('chats');
            }}
            onOpenNewChat={onOpenNewChat}
            onOpenNewContact={onOpenNewContact}
            onOpenSettings={onOpenSettings}
            onOpenAdmin={onOpenAdmin}
            onOpenHelpTopic={onOpenHelpTopic}
          />
        )}

        {activeMainTab === 'chats' && (
          <div className="relative flex min-h-0 flex-1 flex-col bg-white">
            {/* Header Chat: BrandWordmark + Akses Admin (bila admin) & Pengaturan Cepat */}
            <header className="flex min-h-[64px] shrink-0 items-center justify-between gap-2.5 border-b border-sky-100/80 bg-white px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 sm:px-4">
              <div className="min-w-0 flex-1 overflow-hidden">
                <BrandWordmark size="sm" showMark showTagline showBetaBadge />
              </div>

              <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeMainTab('contacts')}
                  aria-label="Buka Daftar Kontak"
                  title="Kontak"
                  className="flex h-10 w-10 items-center justify-center rounded-full text-[#0A2540] transition-colors hover:bg-sky-50 active:bg-sky-100"
                >
                  <BookUser className="h-[18px] w-[18px]" aria-hidden="true" />
                </button>

                {profile.role === 'admin' && onOpenAdmin && (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    aria-label="Buka Panel Admin Pengelola"
                    title="Panel Admin Pengelola"
                    className="relative flex h-10 w-10 items-center justify-center rounded-full text-[#0A2540] transition-colors hover:bg-sky-50 active:bg-sky-100"
                  >
                    <ShieldCheck className="h-[18px] w-[18px]" aria-hidden="true" />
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
                  aria-label="Buka Profil dan Pengaturan"
                  title="Profil & Pengaturan"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F4FAFF] text-[#0A2540] ring-1 ring-sky-200/60 transition-colors hover:bg-[#E0F2FE] active:bg-sky-100"
                >
                  <Settings className="h-[18px] w-[18px] text-[#0099E5]" aria-hidden="true" />
                </button>
              </div>
            </header>

            {/* Bilah pencarian kapsul + chip filter dengan jarak lega dari header */}
            <div className="shrink-0 space-y-3 border-b border-sky-100 bg-white px-4 pt-3.5 pb-3.5">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52667A]"
                  aria-hidden="true"
                />
                <label htmlFor="chat-search-input" className="sr-only">
                  Cari percakapan atau isi pesan
                </label>
                <input
                  id="chat-search-input"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onChangeSearch(e.target.value)}
                  placeholder="Cari SMessaging..."
                  className="min-h-[44px] w-full rounded-full bg-[#F4FAFF] pr-10 pl-10 text-sm text-[#0A2540] ring-1 ring-sky-200/80 placeholder:text-[#52667A]/75 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/40"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onChangeSearch('')}
                    aria-label="Hapus pencarian"
                    className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-sky-100 hover:text-[#0A2540]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div
                role="tablist"
                aria-label="Filter percakapan"
                className="flex items-center gap-2 overflow-x-auto pt-0.5 pb-0.5"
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
                      className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors tabular-nums whitespace-nowrap ${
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
            </div>

            {/* Daftar Obrolan */}
            <div className="custom-scrollbar flex-1 overflow-y-auto pb-24">
              {filteredThreads.length === 0 ? (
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
                    const isOwnLast = Boolean(
                      lastMessage && lastMessage.senderId === profile.id
                    );
                    const hasImageAttachment = Boolean(
                      lastMessage?.attachment?.kind === 'image'
                    );
                    const hasFileAttachment = Boolean(
                      lastMessage?.attachment?.kind === 'file'
                    );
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
                                  thread.unreadCount > 0
                                    ? 'text-[#0099E5]'
                                    : 'text-slate-400'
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
                                {!thread.isTyping && hasImageAttachment && (
                                  <Camera
                                    className="h-3.5 w-3.5 shrink-0 text-slate-400"
                                    aria-hidden="true"
                                  />
                                )}
                                {!thread.isTyping && hasFileAttachment && (
                                  <Paperclip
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

            {/* FAB Mulai Obrolan Baru di kanan bawah panel Chat */}
            <button
              type="button"
              onClick={onOpenNewChat}
              aria-label="Mulai obrolan baru atau buat grup"
              title="Mulai Obrolan Baru / Buat Grup"
              className="btn-sk-primary absolute right-4 bottom-4 z-20 flex h-13 w-13 items-center justify-center rounded-2xl text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.4)] transition-transform duration-150 active:scale-[0.97] focus:outline-none focus:ring-2 focus:ring-[#00B4F0] focus:ring-offset-2"
            >
              <MessageSquarePlus className="h-5.5 w-5.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Bilah navigasi bawah 5-tab: Chat, Kontak, Panggilan, Pembaruan, Fitur */}
      <nav
        aria-label="Navigasi utama SMessaging"
        className="grid min-h-[3.75rem] shrink-0 grid-cols-5 border-t border-sky-100 bg-white px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]"
      >
        <button
          type="button"
          onClick={() => onChangeMainTab('chats')}
          aria-current={activeMainTab === 'chats' ? 'page' : undefined}
          className={`flex min-w-0 flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold transition-colors sm:text-[11px] ${
            activeMainTab === 'chats'
              ? 'text-[#0A2540]'
              : 'text-[#52667A] hover:text-[#0A2540]'
          }`}
        >
          <span
            className={`relative flex h-7 w-9 items-center justify-center rounded-full sm:w-10 ${
              activeMainTab === 'chats' ? 'bg-[#E0F2FE] text-[#0099E5]' : ''
            }`}
          >
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            {totalUnread > 0 && (
              <span className="absolute -top-0.5 right-0 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#00B4F0] px-1 text-[9px] font-bold text-white tabular-nums">
                {totalUnread > 99 ? '99+' : totalUnread}
              </span>
            )}
          </span>
          <span className="truncate">Chat</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeMainTab('contacts')}
          aria-current={activeMainTab === 'contacts' ? 'page' : undefined}
          className={`flex min-w-0 flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold transition-colors sm:text-[11px] ${
            activeMainTab === 'contacts'
              ? 'text-[#0A2540]'
              : 'text-[#52667A] hover:text-[#0A2540]'
          }`}
        >
          <span
            className={`flex h-7 w-9 items-center justify-center rounded-full sm:w-10 ${
              activeMainTab === 'contacts' ? 'bg-[#E0F2FE] text-[#0099E5]' : ''
            }`}
          >
            <BookUser className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="truncate">Kontak</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeMainTab('calls')}
          aria-current={activeMainTab === 'calls' ? 'page' : undefined}
          className={`flex min-w-0 flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold transition-colors sm:text-[11px] ${
            activeMainTab === 'calls'
              ? 'text-[#0A2540]'
              : 'text-[#52667A] hover:text-[#0A2540]'
          }`}
        >
          <span
            className={`relative flex h-7 w-9 items-center justify-center rounded-full sm:w-10 ${
              activeMainTab === 'calls' ? 'bg-[#E0F2FE] text-[#0099E5]' : ''
            }`}
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
            {missedCallCount > 0 && (
              <span className="absolute -top-0.5 right-0 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white tabular-nums">
                {missedCallCount > 99 ? '99+' : missedCallCount}
              </span>
            )}
          </span>
          <span className="truncate">Panggilan</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeMainTab('status')}
          aria-current={activeMainTab === 'status' ? 'page' : undefined}
          aria-label="Pembaruan Status"
          className={`flex min-w-0 flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold transition-colors sm:text-[11px] ${
            activeMainTab === 'status'
              ? 'text-[#0A2540]'
              : 'text-[#52667A] hover:text-[#0A2540]'
          }`}
        >
          <span
            className={`flex h-7 w-9 items-center justify-center rounded-full sm:w-10 ${
              activeMainTab === 'status' ? 'bg-[#E0F2FE] text-[#0099E5]' : ''
            }`}
          >
            <CircleDashed className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="truncate">Pembaruan</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeMainTab('features')}
          aria-current={activeMainTab === 'features' ? 'page' : undefined}
          className={`flex min-w-0 flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold transition-colors sm:text-[11px] ${
            activeMainTab === 'features'
              ? 'text-[#0A2540]'
              : 'text-[#52667A] hover:text-[#0A2540]'
          }`}
        >
          <span
            className={`relative flex h-7 w-9 items-center justify-center rounded-full sm:w-10 ${
              activeMainTab === 'features' ? 'bg-[#E0F2FE] text-[#0099E5]' : ''
            }`}
          >
            <LayoutGrid className="h-4 w-4" aria-hidden="true" />
            {pendingCount > 0 && profile.role === 'admin' && (
              <span className="absolute top-0.5 right-1 h-2 w-2 rounded-full bg-amber-500" />
            )}
          </span>
          <span className="truncate">Fitur</span>
        </button>
      </nav>
    </aside>
  );
}

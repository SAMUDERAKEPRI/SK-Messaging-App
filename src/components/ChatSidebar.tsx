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
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { DEFAULT_SPONSOR_CONFIG } from '../services/adminService';
import type { FirestoreUserDirectoryEntry } from '../services/firestoreChatService';
import type { PhoneContactsSyncResult } from '../services/phoneContactsService';
import type { NotificationPermissionState } from '../services/notificationService';
import type {
  AppGlobalConfig,
  CallHistoryEntry,
  CallType,
  ChatMessage,
  ChatThread,
  ConnectionMode,
  ContactEntry,
  MessageStatus,
  MessageStatusReply,
  ThreadFilter,
  UserAppPreferences,
  UserProfile,
} from '../types/messaging';
import type { HelpAboutModalTopic } from './HelpAndAboutModals';
import {
  countGroupThreads,
  countTotalUnread,
  filterAndSortThreads,
  getLastMessageForThread,
  getMessagePreviewSummary,
} from '../utils/messagingLogic';
import { extractStatusReplyBodyText } from '../utils/statusReplyUtils';
import { useNowTick } from '../hooks/useNowTick';
import { resolveSponsorDisplay } from '../utils/sponsorConfig';
import {
  formatFullDateTime,
  formatThreadTimestamp,
  localizeThreadSubtitle,
} from '../utils/validation';
import { AdMobSlot } from './AdMobSlot';
import { Avatar } from './Avatar';
import { BrandWordmark } from './BrandLogo';
import { CallsView, type CallPeerTarget } from './CallsView';
import { ContactsView } from './ContactsView';
import { FeaturesHubView } from './FeaturesHubView';
import type { ForwardTarget } from './ShareMessageModal';
import { SponsorInfoModal } from './SponsorInfoModal';
import { StatusView } from './StatusView';

export type MainNavTab = 'chats' | 'contacts' | 'calls' | 'status' | 'features';

interface ChatSidebarProps {
  activeMainTab: MainNavTab;
  onChangeMainTab: (tab: MainNavTab) => void;
  profile: UserProfile;
  connectionMode: ConnectionMode;
  appConfig?: AppGlobalConfig;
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
    statusReply: MessageStatusReply;
  }) => Promise<void> | void;
  onChangeSearch: (value: string) => void;
  onChangeFilter: (filter: ThreadFilter) => void;
  onOpenNewChat: () => void;
  onOpenNewContact: () => void;
  contactNotice?: string | null;
  onDismissContactNotice?: () => void;
  isSyncingPhoneContacts?: boolean;
  onSyncPhoneContacts?: () => Promise<PhoneContactsSyncResult>;
  onOpenProfile?: () => void;
  onOpenSettings: () => void;
  onSendBroadcast?: (targets: ForwardTarget[], text: string) => Promise<number>;
  preferences?: UserAppPreferences;
  onUpdatePreferences?: (next: UserAppPreferences) => void;
  onNotificationPermissionSynced?: (state: NotificationPermissionState) => void;
  onOpenHelpTopic?: (topic: Exclude<HelpAboutModalTopic, null>) => void;
  onRequestResetData?: () => void;
  onRequestLogout?: () => void;
  adEligibility?: {
    homeBanner: boolean;
    updatesNative: boolean;
    globalBanner: boolean;
  };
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
  appConfig,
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
  onOpenNewChat,
  onOpenNewContact,
  contactNotice,
  onDismissContactNotice,
  isSyncingPhoneContacts,
  onSyncPhoneContacts,
  onOpenProfile,
  onOpenSettings,
  onSendBroadcast,
  preferences,
  onUpdatePreferences,
  onNotificationPermissionSynced,
  onOpenHelpTopic,
  onRequestResetData,
  onRequestLogout,
  adEligibility = {
    homeBanner: false,
    updatesNative: false,
    globalBanner: false,
  },
}: ChatSidebarProps) {
  const now = useNowTick();
  const { language, t } = useLanguage();
  const [sponsorModalOpen, setSponsorModalOpen] = useState(false);

  const sponsorConfig = appConfig?.sponsorConfig ?? DEFAULT_SPONSOR_CONFIG;
  const sponsorDisplay = resolveSponsorDisplay(sponsorConfig, t);

  const filteredThreads = filterAndSortThreads(threads, messages, searchQuery, filter);
  const totalUnread = countTotalUnread(threads);
  const groupCount = countGroupThreads(threads);
  const missedCallCount = callHistory.filter(
    (c) => c.status === 'missed' && c.direction === 'incoming'
  ).length;

  const filterChips: { key: ThreadFilter; label: string; count: number }[] = [
    { key: 'all', label: t.chats.filterAll, count: threads.length },
    { key: 'unread', label: t.chats.filterUnread, count: totalUnread },
    { key: 'group', label: t.chats.filterGroups, count: groupCount },
  ];

  return (
    <aside
      aria-label={t.nav.mainNavLabel}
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
            sponsorConfig={sponsorConfig}
            onOpenSponsorInfo={() => setSponsorModalOpen(true)}
            contactNotice={contactNotice}
            onDismissContactNotice={onDismissContactNotice}
            isSyncingPhoneContacts={isSyncingPhoneContacts}
            onSyncPhoneContacts={onSyncPhoneContacts}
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
            adEligible={adEligibility.updatesNative}
          />
        )}

        {activeMainTab === 'features' && (
          <FeaturesHubView
            profile={profile}
            connectionMode={connectionMode}
            threads={threads}
            directoryUsers={directoryUsers}
            contacts={contacts}
            preferences={preferences}
            onOpenProfile={onOpenProfile}
            onOpenSettings={onOpenSettings}
            onSendBroadcast={onSendBroadcast}
          />
        )}

        {activeMainTab === 'chats' && (
          <div className="relative flex min-h-0 flex-1 flex-col bg-white">
            {/* Header Chat: Judul SMessaging utuh di kiri & Pill Sponsor resmi di kanan */}
            <header
              data-chat-header="true"
              className="flex min-h-[60px] shrink-0 items-center justify-between gap-2 border-b border-sky-100/80 bg-white px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 sm:px-4"
            >
              <div className="shrink-0 whitespace-nowrap">
                <BrandWordmark size="sm" />
              </div>

              {sponsorDisplay.enabled && (
                <button
                  type="button"
                  data-sponsor-pill="true"
                  onClick={() => setSponsorModalOpen(true)}
                  aria-label={`${t.chats.sponsorPillAria}: ${sponsorDisplay.pillLabel}`}
                  className="inline-flex min-w-0 max-w-[48%] shrink items-center gap-1.5 rounded-full border border-[#0096C7]/25 bg-[#F4FAFF] px-2.5 py-1.5 text-[11px] font-semibold text-[#0A2540] transition-colors hover:border-[#0096C7]/45 hover:bg-[#E0F2FE]/80 focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/40 sm:max-w-[190px]"
                >
                  <Sparkles className="h-3 w-3 shrink-0 text-[#0077B6]" aria-hidden="true" />
                  <span className="truncate">{sponsorDisplay.pillLabel}</span>
                </button>
              )}
            </header>

            <AdMobSlot
              slotKey="home_banner"
              page="chats_list"
              eligible={adEligibility.homeBanner}
              className="shrink-0 border-b border-sky-100/70 bg-white"
            />

            {/* Bilah pencarian kapsul + chip filter dengan jarak lega dari header */}
            <div className="shrink-0 space-y-3 border-b border-sky-100 bg-white px-4 pt-3.5 pb-3.5">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52667A]"
                  aria-hidden="true"
                />
                <label htmlFor="chat-search-input" className="sr-only">
                  {t.chats.searchLabel}
                </label>
                <input
                  id="chat-search-input"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onChangeSearch(e.target.value)}
                  placeholder={t.chats.searchPlaceholder}
                  className="min-h-[44px] w-full rounded-full bg-[#F4FAFF] pr-10 pl-10 text-sm text-[#0A2540] ring-1 ring-sky-200/80 placeholder:text-[#52667A]/75 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/40"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onChangeSearch('')}
                    aria-label={t.chats.clearSearch}
                    className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-sky-100 hover:text-[#0A2540]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div
                role="tablist"
                aria-label={t.chats.filterLabel}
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
                    {searchQuery ? t.chats.emptySearch : t.chats.emptyList}
                  </p>
                  <p className="mt-1 text-xs text-[#52667A]">
                    {filter === 'unread'
                      ? t.chats.filterUnread
                      : filter === 'group'
                        ? t.chats.filterGroups
                        : t.chats.emptyList}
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
                      {t.chats.filterAll}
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
                    const rawThreadLast = thread.lastMessageText
                      ? extractStatusReplyBodyText(thread.lastMessageText)
                      : undefined;
                    const localizedThreadLast =
                      language === 'en' && rawThreadLast
                        ? rawThreadLast
                            .replace('Status · Pesan terenkripsi', 'Status · Encrypted message')
                            .replace(/^Pesan terenkripsi$/, 'Encrypted message')
                            .replace(/^Foto terenkripsi$/, 'Encrypted photo')
                        : rawThreadLast;
                    const previewText = thread.isTyping
                      ? thread.type === 'group' && thread.typingUserName
                        ? t.chats.typingWithName(thread.typingUserName)
                        : t.chats.typing
                      : lastMessage
                        ? getMessagePreviewSummary(lastMessage, profile.id, language)
                        : localizedThreadLast ??
                          localizeThreadSubtitle(thread.subtitle, language) ??
                          t.chats.noMessagesYet;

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
                                title={formatFullDateTime(thread.lastMessageAt, language)}
                                className={`shrink-0 text-[11px] font-medium tabular-nums ${
                                  thread.unreadCount > 0
                                    ? 'text-[#0099E5]'
                                    : 'text-slate-400'
                                }`}
                              >
                                {formatThreadTimestamp(thread.lastMessageAt, now, language)}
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
                                  aria-label={t.chats.unreadBadge(thread.unreadCount)}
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
              aria-label={t.chats.newChatAria}
              title={t.chats.newChatTitle}
              className="btn-sk-primary absolute right-4 bottom-4 z-20 flex h-13 w-13 items-center justify-center rounded-2xl text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.4)] transition-transform duration-150 active:scale-[0.97] focus:outline-none focus:ring-2 focus:ring-[#00B4F0] focus:ring-offset-2"
            >
              <MessageSquarePlus className="h-5.5 w-5.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Dock Banner Global di atas bilah navigasi bawah (hanya untuk Kontak, Panggilan, Fitur) */}
      <AdMobSlot
        slotKey="global_banner"
        page={
          activeMainTab === 'contacts' ||
          activeMainTab === 'calls' ||
          activeMainTab === 'features'
            ? activeMainTab
            : 'hidden'
        }
        eligible={
          adEligibility.globalBanner &&
          (activeMainTab === 'contacts' ||
            activeMainTab === 'calls' ||
            activeMainTab === 'features')
        }
        className="shrink-0 border-t border-sky-100 bg-white"
      />

      {/* Bilah navigasi bawah 5-tab: Chat, Kontak, Panggilan, Pembaruan, Fitur */}
      <nav
        data-bottom-tab-bar="true"
        aria-label={t.nav.mainNavLabel}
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
          <span className="truncate">{t.nav.chats}</span>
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
          <span className="truncate">{t.nav.contacts}</span>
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
          <span className="truncate">{t.nav.calls}</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeMainTab('status')}
          aria-current={activeMainTab === 'status' ? 'page' : undefined}
          aria-label={t.nav.updates}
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
          <span className="truncate">{t.nav.updates}</span>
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
          </span>
          <span className="truncate">{t.nav.features}</span>
        </button>
      </nav>

      <SponsorInfoModal
        open={sponsorModalOpen}
        sponsorConfig={sponsorConfig}
        onOpenPolicy={
          onOpenHelpTopic
            ? () => {
                setSponsorModalOpen(false);
                onOpenHelpTopic('policy');
              }
            : undefined
        }
        onClose={() => setSponsorModalOpen(false)}
      />
    </aside>
  );
}

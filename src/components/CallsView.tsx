import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  CalendarPlus,
  Delete,
  Grid3X3,
  Heart,
  Phone,
  PhoneCall,
  PhoneMissed,
  Plus,
  Search,
  Star,
  Trash2,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNowTick } from '../hooks/useNowTick';
import { useLanguage } from '../i18n/LanguageContext';
import type { UiLanguage } from '../i18n/translations';
import { useRegisterBackOverlay } from '../utils/androidBackHandler';
import { auth } from '../lib/firebase';
import {
  deleteScheduledCallFirestore,
  saveUserSyncSettingsFirestore,
  subscribeScheduledCalls,
  subscribeUserSyncSettings,
  upsertScheduledCallFirestore,
} from '../services/firebaseSyncService';
import type { FirestoreUserDirectoryEntry } from '../services/firestoreChatService';
import {
  loadFavoriteCallIds,
  loadScheduledCalls,
  saveFavoriteCallIds,
  saveScheduledCalls,
} from '../storage/callsAndStatusRepository';
import type {
  CallHistoryEntry,
  CallType,
  ChatThread,
  ConnectionMode,
  ContactEntry,
  ScheduledCallEntry,
  UserProfile,
} from '../types/messaging';
import { admobService } from '../services/admobService';
import { formatThreadTimestamp, pickAvatarColor } from '../utils/validation';
import { Avatar } from './Avatar';

export interface CallPeerTarget {
  peerId: string;
  peerName: string;
  peerAvatarColor: string;
  peerPhotoUrl?: string;
  phoneNumber?: string;
  isOnline?: boolean;
  threadId?: string;
  peerUser?: FirestoreUserDirectoryEntry;
}

interface CallsViewProps {
  profile: UserProfile;
  connectionMode: ConnectionMode;
  threads: ChatThread[];
  directoryUsers: FirestoreUserDirectoryEntry[];
  contacts: Record<string, ContactEntry>;
  callHistory: CallHistoryEntry[];
  onStartCallWithPeer: (target: CallPeerTarget, callType: CallType) => void;
  onClearLocalCallHistory?: () => void;
  onOpenNewContact?: () => void;
}

type CallsSubTab = 'phone' | 'schedule' | 'keypad' | 'favorites';

const KEYPAD_KEYS: Array<{ digit: string; letters: string }> = [
  { digit: '1', letters: '' },
  { digit: '2', letters: 'ABC' },
  { digit: '3', letters: 'DEF' },
  { digit: '4', letters: 'GHI' },
  { digit: '5', letters: 'JKL' },
  { digit: '6', letters: 'MNO' },
  { digit: '7', letters: 'PQRS' },
  { digit: '8', letters: 'TUV' },
  { digit: '9', letters: 'WXYZ' },
  { digit: '*', letters: '' },
  { digit: '0', letters: '+' },
  { digit: '#', letters: '' },
];

function normalizePhoneDigits(raw?: string): string {
  if (!raw) return '';
  return raw.replace(/[^0-9+]/g, '');
}

function formatDurationBadge(
  seconds: number | undefined,
  lang: UiLanguage
): string | null {
  if (!seconds || seconds <= 0) return null;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (lang === 'en') {
    if (mins === 0) return `${secs} sec`;
    return `${mins} min ${secs} sec`;
  }
  if (mins === 0) return `${secs} dtk`;
  return `${mins} mnt ${secs} dtk`;
}

function formatScheduleDateTime(timestamp: number, lang: UiLanguage): string {
  try {
    return new Date(timestamp).toLocaleString(lang === 'en' ? 'en-US' : 'id-ID', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function CallsView({
  profile,
  connectionMode,
  threads,
  directoryUsers,
  contacts,
  callHistory,
  onStartCallWithPeer,
  onClearLocalCallHistory,
  onOpenNewContact,
}: CallsViewProps) {
  const { language, isEnglish, t } = useLanguage();
  const now = useNowTick();
  const [subTab, setSubTab] = useState<CallsSubTab>('phone');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [missedOnly, setMissedOnly] = useState(false);

  const [newCallPickerOpen, setNewCallPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');

  // Keypad state
  const [dialInput, setDialInput] = useState('');
  const [keypadNotice, setKeypadNotice] = useState<string | null>(null);

  // Scheduled calls state
  const [scheduledCalls, setScheduledCalls] = useState<ScheduledCallEntry[]>(() =>
    loadScheduledCalls(profile.id)
  );
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleTitle, setScheduleTitle] = useState('');
  const [schedulePeerId, setSchedulePeerId] = useState('');
  const [scheduleDateTime, setScheduleDateTime] = useState('');
  const [scheduleCallType, setScheduleCallType] = useState<CallType>('video');

  // Favorites state
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    loadFavoriteCallIds(profile.id)
  );
  const [addFavoriteOpen, setAddFavoriteOpen] = useState(false);

  useRegisterBackOverlay(searchOpen, () => {
    setSearchOpen(false);
    setSearchQuery('');
  });
  useRegisterBackOverlay(newCallPickerOpen, () => setNewCallPickerOpen(false));
  useRegisterBackOverlay(scheduleModalOpen, () => setScheduleModalOpen(false));
  useRegisterBackOverlay(addFavoriteOpen, () => setAddFavoriteOpen(false));

  const hasCallsModalOpen = Boolean(
    newCallPickerOpen || scheduleModalOpen || addFavoriteOpen
  );
  useEffect(() => {
    admobService.setOverlaySuppression('calls_modal', hasCallsModalOpen);
    return () => {
      admobService.setOverlaySuppression('calls_modal', false);
    };
  }, [hasCallsModalOpen]);

  useEffect(() => {
    setScheduledCalls(loadScheduledCalls(profile.id));
    setFavoriteIds(loadFavoriteCallIds(profile.id));

    if (
      connectionMode !== 'firebase' ||
      !profile.id ||
      auth?.currentUser?.uid !== profile.id
    ) {
      return;
    }

    const unsubSchedules = subscribeScheduledCalls(
      profile.id,
      (remote) => {
        setScheduledCalls(remote);
        saveScheduledCalls(profile.id, remote);
      },
      () => {}
    );

    const unsubSettings = subscribeUserSyncSettings(
      profile.id,
      (settings) => {
        if (settings.favoriteCallIds) {
          setFavoriteIds(settings.favoriteCallIds);
          saveFavoriteCallIds(profile.id, settings.favoriteCallIds);
        }
      },
      () => {}
    );

    return () => {
      unsubSchedules();
      unsubSettings();
    };
  }, [profile.id, connectionMode]);

  // Daftar kontak aktif milik akun sendiri yang bisa dipanggil 1-on-1
  const callablePeers = useMemo<CallPeerTarget[]>(() => {
    const map = new Map<string, CallPeerTarget>();

    if (connectionMode === 'firebase') {
      const privateByPeer = new Map<string, ChatThread>();
      for (const t of threads) {
        if (t.type !== 'private') continue;
        const peerId =
          t.peerUserId ?? t.participantIds?.find((id) => id !== profile.id);
        if (peerId && peerId !== profile.id) {
          privateByPeer.set(peerId, t);
        }
      }
      for (const peer of directoryUsers) {
        if (peer.status !== 'active' || peer.uid === profile.id) continue;
        const savedContact = contacts[peer.uid];
        const thread = privateByPeer.get(peer.uid);
        if (!savedContact && !thread) continue;
        const nick = savedContact?.nickname?.trim();
        map.set(peer.uid, {
          peerId: peer.uid,
          peerName: nick || peer.displayName,
          peerAvatarColor: peer.avatarColor,
          peerPhotoUrl: peer.photoURL,
          phoneNumber: peer.phoneNumber || savedContact?.phoneNumber,
          isOnline: peer.isOnline,
          threadId: thread?.id,
          peerUser: peer,
        });
      }

      for (const [contactUid, savedContact] of Object.entries(contacts)) {
        if (!contactUid || contactUid === profile.id || map.has(contactUid)) continue;
        const thread = privateByPeer.get(contactUid);
        map.set(contactUid, {
          peerId: contactUid,
          peerName:
            savedContact.nickname?.trim() ||
            savedContact.originalName ||
            savedContact.phoneNumber ||
            t.common.smessagingContact,
          peerAvatarColor: thread?.avatarColor || pickAvatarColor(contactUid),
          phoneNumber: savedContact.phoneNumber,
          isOnline: Boolean(thread?.isOnline),
          threadId: thread?.id,
        });
      }
    } else {
      for (const t of threads) {
        if (t.type !== 'private') continue;
        const peerId = t.peerUserId ?? t.id;
        if (peerId === profile.id) continue;
        const nick = contacts[peerId]?.nickname?.trim();
        map.set(peerId, {
          peerId,
          peerName: nick || t.title,
          peerAvatarColor: t.avatarColor,
          phoneNumber: t.subtitle?.startsWith('+') ? t.subtitle : undefined,
          isOnline: t.isOnline,
          threadId: t.id,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      a.peerName.localeCompare(b.peerName, isEnglish ? 'en-US' : 'id-ID')
    );
  }, [connectionMode, directoryUsers, threads, contacts, profile.id, isEnglish, t.common.smessagingContact]);

  const peerMap = useMemo(() => {
    const m = new Map<string, CallPeerTarget>();
    for (const peer of callablePeers) {
      m.set(peer.peerId, peer);
    }
    return m;
  }, [callablePeers]);

  // Filter riwayat panggilan Terbaru
  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return callHistory.filter((entry) => {
      if (
        missedOnly &&
        entry.status !== 'missed' &&
        entry.status !== 'rejected'
      ) {
        return false;
      }
      if (!q) return true;
      const resolvedName =
        contacts[entry.peerId]?.nickname?.trim() || entry.peerName;
      return resolvedName.toLowerCase().includes(q);
    });
  }, [callHistory, missedOnly, searchQuery, contacts]);

  const filteredScheduled = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scheduledCalls.filter((item) => {
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.peerName.toLowerCase().includes(q)
      );
    });
  }, [scheduledCalls, searchQuery]);

  const favoritePeers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = favoriteIds
      .map((id) => peerMap.get(id))
      .filter((p): p is CallPeerTarget => Boolean(p));
    if (!q) return list;
    return list.filter(
      (p) =>
        p.peerName.toLowerCase().includes(q) ||
        (p.phoneNumber?.toLowerCase().includes(q) ?? false)
    );
  }, [favoriteIds, peerMap, searchQuery]);

  const pickerPeers = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return callablePeers;
    return callablePeers.filter(
      (p) =>
        p.peerName.toLowerCase().includes(q) ||
        (p.phoneNumber?.toLowerCase().includes(q) ?? false)
    );
  }, [callablePeers, pickerSearch]);

  const keypadMatches = useMemo(() => {
    const clean = dialInput.replace(/[^0-9]/g, '');
    if (!clean) return [];
    return callablePeers.filter((peer) => {
      const digits = normalizePhoneDigits(peer.phoneNumber).replace(/\+/g, '');
      const normalizedLocal = digits.startsWith('62')
        ? `0${digits.slice(2)}`
        : digits;
      return digits.includes(clean) || normalizedLocal.includes(clean);
    });
  }, [dialInput, callablePeers]);

  const toggleFavorite = (peerId: string) => {
    const next = favoriteIds.includes(peerId)
      ? favoriteIds.filter((id) => id !== peerId)
      : [...favoriteIds, peerId];
    setFavoriteIds(next);
    saveFavoriteCallIds(profile.id, next);
    if (connectionMode === 'firebase') {
      void saveUserSyncSettingsFirestore(profile.id, {
        favoriteCallIds: next,
      }).catch(() => {});
    }
  };

  const handleOpenScheduleModal = () => {
    const defaultDate = new Date(Date.now() + 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    const formatted = `${defaultDate.getFullYear()}-${pad(defaultDate.getMonth() + 1)}-${pad(defaultDate.getDate())}T${pad(defaultDate.getHours())}:${pad(defaultDate.getMinutes())}`;
    setScheduleTitle('');
    setSchedulePeerId(callablePeers[0]?.peerId ?? '');
    setScheduleDateTime(formatted);
    setScheduleCallType('video');
    setScheduleModalOpen(true);
  };

  const handleCreateSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    const peer = peerMap.get(schedulePeerId);
    if (!peer || !scheduleDateTime) return;
    const targetMs = new Date(scheduleDateTime).getTime();
    if (!Number.isFinite(targetMs)) return;

    const newItem: ScheduledCallEntry = {
      id: `sched_${Date.now()}`,
      title:
        scheduleTitle.trim() ||
        (isEnglish
          ? `Call with ${peer.peerName}`
          : `Panggilan dengan ${peer.peerName}`),
      peerId: peer.peerId,
      peerName: peer.peerName,
      peerAvatarColor: peer.peerAvatarColor,
      peerPhotoUrl: peer.peerPhotoUrl,
      callType: scheduleCallType,
      scheduledFor: targetMs,
      createdAt: Date.now(),
    };

    const next = [...scheduledCalls, newItem].sort(
      (a, b) => a.scheduledFor - b.scheduledFor
    );
    setScheduledCalls(next);
    saveScheduledCalls(profile.id, next);
    setScheduleModalOpen(false);
    if (connectionMode === 'firebase') {
      void upsertScheduledCallFirestore(profile.id, newItem).catch(() => {});
    }
  };

  const handleDeleteSchedule = (id: string) => {
    const next = scheduledCalls.filter((item) => item.id !== id);
    setScheduledCalls(next);
    saveScheduledCalls(profile.id, next);
    if (connectionMode === 'firebase') {
      void deleteScheduledCallFirestore(profile.id, id).catch(() => {});
    }
  };

  const handleDialKey = (digit: string) => {
    setKeypadNotice(null);
    setDialInput((prev) => (prev.length >= 20 ? prev : `${prev}${digit}`));
  };

  const handleKeypadCall = (callType: CallType) => {
    setKeypadNotice(null);
    const match = keypadMatches[0];
    if (match) {
      onStartCallWithPeer(match, callType);
      return;
    }
    if (!dialInput.trim()) {
      setNewCallPickerOpen(true);
      return;
    }
    setKeypadNotice(
      isEnglish
        ? 'Number not found in active SMessaging contacts. Pick a contact from your list to start a call.'
        : 'Nomor belum terdaftar pada kontak aktif SMessaging. Pilih kontak dari daftar untuk memulai panggilan.'
    );
  };

  const subTabs: Array<{
    key: CallsSubTab;
    label: string;
    icon: typeof Phone;
  }> = [
    { key: 'phone', label: t.calls.tabPhone, icon: Phone },
    { key: 'schedule', label: t.calls.tabSchedule, icon: Calendar },
    { key: 'keypad', label: t.calls.tabKeypad, icon: Grid3X3 },
    { key: 'favorites', label: t.calls.tabFavorites, icon: Heart },
  ];

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-white">
      {/* Header Panggilan */}
      <div className="flex items-center justify-between gap-2 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-2.5">
        <div>
          <h1 className="font-display text-lg font-extrabold text-[#0A2540]">
            {t.calls.title}
          </h1>
          <p className="text-[11px] text-[#52667A]">
            {isEnglish
              ? 'SMessaging HD voice & video calls'
              : 'Panggilan suara & video HD SMessaging'}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setSearchOpen((prev) => !prev);
              if (searchOpen) setSearchQuery('');
            }}
            aria-label={
              searchOpen
                ? isEnglish
                  ? 'Close call search'
                  : 'Tutup pencarian panggilan'
                : isEnglish
                  ? 'Search calls'
                  : 'Cari panggilan'
            }
            title={t.calls.searchLabel}
            className={`flex h-9.5 w-9.5 items-center justify-center rounded-full transition-colors ${
              searchOpen
                ? 'bg-[#E0F2FE] text-[#0099E5]'
                : 'text-[#0A2540] hover:bg-sky-50'
            }`}
          >
            <Search className="h-4.5 w-4.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setNewCallPickerOpen(true)}
            aria-label={isEnglish ? 'Start new call' : 'Mulai panggilan baru'}
            title={t.calls.newCallButton}
            className="flex h-9.5 w-9.5 items-center justify-center rounded-full text-[#0A2540] transition-colors hover:bg-sky-50"
          >
            <PhoneCall className="h-4.5 w-4.5 text-[#0099E5]" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Bilah Pencarian (jika dibuka) & Bar Sub-Tab: Telepon, Jadwal, Keypad, Favorit */}
      <div className="space-y-3 border-b border-sky-100 px-4 pt-1 pb-3">
        {searchOpen && (
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52667A]"
              aria-hidden="true"
            />
            <input
              type="search"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label={t.calls.searchLabel}
              placeholder={
                isEnglish
                  ? 'Search call history or contacts...'
                  : 'Cari riwayat atau kontak panggilan...'
              }
              className="min-h-[40px] w-full rounded-full bg-[#F4FAFF] pr-9 pl-10 text-sm text-[#0A2540] ring-1 ring-sky-200/70 placeholder:text-[#52667A]/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/35"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={t.chats.clearSearch}
                className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-sky-100"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        <div
          role="tablist"
          aria-label={t.calls.subTabListLabel}
          className="grid grid-cols-4 gap-1 rounded-2xl bg-[#F4FAFF] p-1"
        >
          {subTabs.map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.key)}
                className={`flex min-h-[36px] flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1 text-[11px] font-semibold transition-all whitespace-nowrap ${
                  active
                    ? 'bg-white text-[#0A2540] shadow-xs ring-1 ring-sky-200/70'
                    : 'text-[#52667A] hover:text-[#0A2540]'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 ${
                    active ? 'text-[#0099E5]' : 'text-[#52667A]'
                  }`}
                  aria-hidden="true"
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Konten Sub-Tab */}
      <div className="custom-scrollbar flex-1 overflow-y-auto pb-24">

        {/* SUB-TAB 1: TELEPON (Daftar Riwayat Panggilan Terbaru) */}
        {subTab === 'phone' && (
          <div>
            <div className="flex items-center justify-between px-4 pt-3 pb-1.5">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold tracking-wider text-[#52667A] uppercase">
                  {isEnglish ? 'Recent' : 'Terbaru'}
                </span>
                <button
                  type="button"
                  onClick={() => setMissedOnly((prev) => !prev)}
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold transition-colors ${
                    missedOnly
                      ? 'border-rose-200 bg-rose-50 text-rose-700'
                      : 'border-slate-200 bg-white text-[#52667A] hover:bg-slate-50'
                  }`}
                >
                  {missedOnly ? t.calls.statusMissed : t.chats.filterAll}
                </button>
              </div>

              {onClearLocalCallHistory && callHistory.some((c) => c.source === 'local') && (
                <button
                  type="button"
                  onClick={onClearLocalCallHistory}
                  className="text-[11px] font-semibold text-[#0099E5] hover:underline"
                >
                  {isEnglish ? 'Clear Local' : 'Bersihkan Lokal'}
                </button>
              )}
            </div>

            {filteredHistory.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E0F2FE] text-[#0099E5]">
                  <Phone className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-[#0A2540]">
                  {searchQuery
                    ? isEnglish
                      ? 'No matching calls found'
                      : 'Riwayat panggilan tidak ditemukan'
                    : missedOnly
                      ? isEnglish
                        ? 'No missed calls'
                        : 'Tidak ada panggilan tak terjawab'
                      : t.calls.emptyHistory}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#52667A]">
                  {isEnglish
                    ? 'Tap the new call button at the bottom right or select a voice/video icon from your contacts.'
                    : 'Tekan tombol panggilan baru di pojok kanan bawah atau pilih ikon suara/video dari daftar kontak Anda.'}
                </p>
                <button
                  type="button"
                  onClick={() => setNewCallPickerOpen(true)}
                  className="btn-sk-primary mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-white"
                >
                  <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isEnglish ? 'Start New Call' : 'Mulai Panggilan Baru'}</span>
                </button>
              </div>
            ) : (
              <ul role="list" className="divide-y divide-slate-100/80">
                {filteredHistory.map((entry) => {
                  const isMissed =
                    entry.status === 'missed' || entry.status === 'rejected';
                  const resolvedPeer = peerMap.get(entry.peerId);
                  const displayName =
                    resolvedPeer?.peerName ||
                    contacts[entry.peerId]?.nickname?.trim() ||
                    entry.peerName;
                  const durationLabel = formatDurationBadge(entry.durationSeconds, language);

                  const callTarget: CallPeerTarget = resolvedPeer ?? {
                    peerId: entry.peerId,
                    peerName: displayName,
                    peerAvatarColor: entry.peerAvatarColor || pickAvatarColor(entry.peerId),
                    peerPhotoUrl: entry.peerPhotoUrl,
                  };

                  return (
                    <li
                      key={entry.id}
                      className="flex items-center justify-between gap-2.5 px-4 py-3 transition-colors hover:bg-slate-50/80"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <Avatar
                          name={displayName}
                          colorClass={callTarget.peerAvatarColor}
                          photoUrl={callTarget.peerPhotoUrl}
                          size="md"
                          isOnline={resolvedPeer?.isOnline}
                          showPresence={Boolean(resolvedPeer?.isOnline)}
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className={`truncate text-sm font-semibold ${
                              isMissed ? 'text-rose-600' : 'text-[#0A2540]'
                            }`}
                          >
                            {displayName}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#52667A]">
                            {isMissed ? (
                              <PhoneMissed
                                className="h-3.5 w-3.5 shrink-0 text-rose-500"
                                aria-hidden="true"
                              />
                            ) : entry.direction === 'outgoing' ? (
                              <ArrowUpRight
                                className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                                aria-hidden="true"
                              />
                            ) : (
                              <ArrowDownLeft
                                className="h-3.5 w-3.5 shrink-0 text-[#0099E5]"
                                aria-hidden="true"
                              />
                            )}
                            <span className="truncate">
                              {entry.status === 'missed'
                                ? t.calls.statusMissed
                                : entry.status === 'rejected'
                                  ? t.calls.statusRejected
                                  : entry.direction === 'outgoing'
                                    ? t.calls.statusOutgoing
                                    : t.calls.statusIncoming}
                              {' · '}
                              {entry.callType === 'video' ? t.calls.typeVideo : t.calls.typeAudio}
                              {durationLabel ? ` (${durationLabel})` : ''}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="shrink-0 tabular-nums">
                              {formatThreadTimestamp(entry.startedAt, now, language)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Ikon panggilan suara & video cepat di kanan */}
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onStartCallWithPeer(callTarget, 'audio')}
                          aria-label={t.calls.voiceCallToAria(displayName)}
                          title={t.common.voiceCall}
                          className="flex h-9.5 w-9.5 items-center justify-center rounded-full text-[#0099E5] transition-colors hover:bg-sky-50"
                        >
                          <Phone className="h-4.5 w-4.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onStartCallWithPeer(callTarget, 'video')}
                          aria-label={t.calls.videoCallToAria(displayName)}
                          title={t.common.videoCall}
                          className="flex h-9.5 w-9.5 items-center justify-center rounded-full text-[#0099E5] transition-colors hover:bg-sky-50"
                        >
                          <Video className="h-4.5 w-4.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* SUB-TAB 2: JADWAL */}
        {subTab === 'schedule' && (
          <div className="space-y-3 p-4">
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-sky-100 bg-[#F4FAFF] p-3.5">
              <div>
                <p className="text-xs font-bold text-[#0A2540]">
                  {t.calls.scheduleBannerTitle}
                </p>
                <p className="mt-0.5 text-[11px] text-[#52667A]">
                  {t.calls.scheduleBannerBody}
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenScheduleModal}
                disabled={callablePeers.length === 0}
                className="btn-sk-primary inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.calls.addScheduleButton}</span>
              </button>
            </div>

            {filteredScheduled.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-sky-200 px-5 py-10 text-center">
                <Calendar className="mx-auto h-8 w-8 text-[#0099E5]" aria-hidden="true" />
                <p className="mt-2.5 text-sm font-semibold text-[#0A2540]">
                  {t.calls.emptySchedule}
                </p>
                <p className="mt-1 text-xs text-[#52667A]">
                  {isEnglish
                    ? 'Schedule a voice or video call so you can connect right on time with one tap.'
                    : 'Buat jadwal rapat suara atau video untuk memulai panggilan tepat waktu dengan sekali ketuk.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredScheduled.map((item) => {
                  const target: CallPeerTarget = peerMap.get(item.peerId) ?? {
                    peerId: item.peerId,
                    peerName: item.peerName,
                    peerAvatarColor: item.peerAvatarColor,
                    peerPhotoUrl: item.peerPhotoUrl,
                  };
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-sky-100 bg-white p-3.5 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar
                            name={item.peerName}
                            colorClass={item.peerAvatarColor}
                            photoUrl={item.peerPhotoUrl}
                            size="md"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-[#0A2540]">
                              {item.title}
                            </p>
                            <p className="truncate text-xs text-[#52667A]">
                              {isEnglish ? 'With' : 'Dengan'} {item.peerName} ·{' '}
                              {item.callType === 'video' ? t.calls.typeVideo : t.calls.typeAudio}
                            </p>
                            <p className="mt-0.5 text-[11px] font-semibold text-[#0099E5] tabular-nums">
                              {formatScheduleDateTime(item.scheduledFor, language)}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteSchedule(item.id)}
                          aria-label={t.calls.deleteScheduleAria(item.title)}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onStartCallWithPeer(target, item.callType)}
                          className="btn-sk-primary flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold text-white"
                        >
                          {item.callType === 'video' ? (
                            <Video className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{t.calls.startCallNow}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* SUB-TAB 3: KEYPAD */}
        {subTab === 'keypad' && (
          <div className="flex flex-col items-center px-5 pt-4 pb-6">
            <div className="mb-3 flex min-h-[54px] w-full items-center justify-between rounded-2xl border border-sky-100 bg-[#F4FAFF] px-4 py-2">
              <span className="min-w-0 flex-1 truncate text-center font-mono text-xl font-bold tracking-wider text-[#0A2540] tabular-nums">
                {dialInput || t.calls.keypadPlaceholder}
              </span>
              {dialInput && (
                <button
                  type="button"
                  onClick={() => {
                    setKeypadNotice(null);
                    setDialInput((prev) => prev.slice(0, -1));
                  }}
                  aria-label={t.calls.keypadDeleteAria}
                  className="ml-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#52667A] hover:bg-sky-100 hover:text-[#0A2540]"
                >
                  <Delete className="h-4.5 w-4.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {keypadMatches.length > 0 && (
              <div className="mb-3 w-full space-y-1.5">
                {keypadMatches.slice(0, 2).map((peer) => (
                  <div
                    key={peer.peerId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-sky-200/80 bg-white px-3 py-2 shadow-2xs"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar
                        name={peer.peerName}
                        colorClass={peer.peerAvatarColor}
                        photoUrl={peer.peerPhotoUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#0A2540]">
                          {peer.peerName}
                        </p>
                        <p className="truncate font-mono text-[11px] text-[#52667A]">
                          {peer.phoneNumber}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onStartCallWithPeer(peer, 'audio')}
                        aria-label={t.calls.voiceCallToAria(peer.peerName)}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E0F2FE] text-[#0099E5]"
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartCallWithPeer(peer, 'video')}
                        aria-label={t.calls.videoCallToAria(peer.peerName)}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E0F2FE] text-[#0099E5]"
                      >
                        <Video className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {keypadNotice && (
              <p className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-center text-xs text-amber-900">
                {keypadNotice}
              </p>
            )}

            <div className="grid w-full max-w-[270px] grid-cols-3 gap-2.5">
              {KEYPAD_KEYS.map((item) => (
                <button
                  key={item.digit}
                  type="button"
                  onClick={() => handleDialKey(item.digit)}
                  className="flex h-14 flex-col items-center justify-center rounded-2xl border border-sky-100 bg-[#F4FAFF] text-[#0A2540] transition-colors hover:bg-[#E0F2FE] active:scale-[0.97]"
                >
                  <span className="text-lg font-bold leading-none tabular-nums">
                    {item.digit}
                  </span>
                  {item.letters && (
                    <span className="mt-0.5 text-[9px] font-semibold tracking-widest text-[#52667A]">
                      {item.letters}
                    </span>
                  )}
                </button>
              ))}
            </div>

            <div className="mt-4 flex w-full max-w-[270px] items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleKeypadCall('audio')}
                className="btn-sk-primary flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full px-4 text-xs font-semibold text-white shadow-sm"
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
                <span>{t.calls.keypadVoiceBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => handleKeypadCall('video')}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-[#0A2540] px-4 text-xs font-semibold text-white shadow-sm hover:bg-[#11365C]"
              >
                <Video className="h-4 w-4 text-[#00D2FF]" aria-hidden="true" />
                <span>{t.calls.keypadVideoBtn}</span>
              </button>
            </div>
          </div>
        )}

        {/* SUB-TAB 4: FAVORIT */}
        {subTab === 'favorites' && (
          <div className="space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold tracking-wider text-[#52667A] uppercase">
                {t.calls.favoritesHeader(favoritePeers.length)}
              </span>
              <button
                type="button"
                onClick={() => setAddFavoriteOpen(true)}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[#BAE6FD] bg-[#E0F2FE]/80 px-3 text-xs font-semibold text-[#0A2540] hover:bg-[#E0F2FE]"
              >
                <Plus className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                <span>{t.calls.manageFavoritesBtn}</span>
              </button>
            </div>

            {favoritePeers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-sky-200 px-5 py-10 text-center">
                <Star className="mx-auto h-8 w-8 text-[#0099E5]" aria-hidden="true" />
                <p className="mt-2.5 text-sm font-semibold text-[#0A2540]">
                  {t.calls.emptyFavorites}
                </p>
                <p className="mt-1 text-xs text-[#52667A]">
                  {t.calls.emptyFavoritesHint}
                </p>
              </div>
            ) : (
              <ul role="list" className="divide-y divide-slate-100 rounded-2xl border border-sky-100 bg-white">
                {favoritePeers.map((peer) => (
                  <li
                    key={peer.peerId}
                    className="flex items-center justify-between gap-2.5 px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <Avatar
                        name={peer.peerName}
                        colorClass={peer.peerAvatarColor}
                        photoUrl={peer.peerPhotoUrl}
                        size="md"
                        isOnline={peer.isOnline}
                        showPresence={Boolean(peer.isOnline)}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#0A2540]">
                          {peer.peerName}
                        </p>
                        <p className="truncate text-xs text-[#52667A]">
                          {peer.phoneNumber || (peer.isOnline ? t.common.online : t.common.offline)}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onStartCallWithPeer(peer, 'audio')}
                        aria-label={t.calls.voiceCallToAria(peer.peerName)}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-[#0099E5] hover:bg-sky-50"
                      >
                        <Phone className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartCallWithPeer(peer, 'video')}
                        aria-label={t.calls.videoCallToAria(peer.peerName)}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-[#0099E5] hover:bg-sky-50"
                      >
                        <Video className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFavorite(peer.peerId)}
                        aria-label={t.calls.removeFavoriteAria(peer.peerName)}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-amber-500 hover:bg-amber-50"
                      >
                        <Star className="h-4 w-4 fill-amber-400" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* FAB Tombol Aksi Mulai Panggilan Baru */}
      <button
        type="button"
        onClick={() => setNewCallPickerOpen(true)}
        aria-label={t.calls.newCallButton}
        title={t.calls.newCallButton}
        className="btn-sk-primary absolute right-4 bottom-4 z-20 flex h-13 w-13 items-center justify-center rounded-2xl text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.4)] transition-transform duration-150 active:scale-[0.97] focus:outline-none focus:ring-2 focus:ring-[#00B4F0] focus:ring-offset-2"
      >
        <PhoneCall className="h-5.5 w-5.5" aria-hidden="true" />
      </button>

      {/* Modal Mulai Panggilan Baru */}
      {newCallPickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.calls.newCallModalTitle}
          onClick={() => setNewCallPickerOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071D36]/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[80dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-sky-100 bg-white shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-sky-100 bg-[#0A2540] px-4 py-3.5 text-white">
              <div className="flex items-center gap-2">
                <PhoneCall className="h-4.5 w-4.5 text-[#00D2FF]" aria-hidden="true" />
                <h3 className="font-display text-sm font-bold text-white">
                  {t.calls.newCallModalTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setNewCallPickerOpen(false)}
                aria-label={t.common.close}
                className="flex h-8 w-8 items-center justify-center rounded-full text-sky-200 hover:bg-white/10"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>

            <div className="flex items-center gap-2 border-b border-sky-100 p-3">
              <input
                type="search"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder={isEnglish ? 'Search saved contacts...' : 'Cari kontak tersimpan...'}
                className="min-h-[40px] min-w-0 flex-1 rounded-full bg-[#F4FAFF] px-4 text-sm text-[#0A2540] ring-1 ring-sky-200/80 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/35"
              />
              {onOpenNewContact && (
                <button
                  type="button"
                  onClick={() => {
                    setNewCallPickerOpen(false);
                    onOpenNewContact();
                  }}
                  aria-label={t.calls.addNewContactBtn}
                  title={t.calls.addNewContactBtn}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-full border border-[#BAE6FD] bg-[#E0F2FE] px-3 text-xs font-semibold text-[#0A2540] hover:bg-sky-200/70"
                >
                  <UserPlus className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                  <span>{isEnglish ? 'New' : 'Baru'}</span>
                </button>
              )}
            </div>

            <div className="custom-scrollbar flex-1 divide-y divide-slate-100 overflow-y-auto">
              {pickerPeers.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <p className="text-xs text-[#52667A]">
                    {pickerSearch
                      ? t.contacts.emptySearch
                      : t.calls.noCallableContacts}
                  </p>
                  {onOpenNewContact && !pickerSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setNewCallPickerOpen(false);
                        onOpenNewContact();
                      }}
                      className="btn-sk-primary mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-white"
                    >
                      <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.newDirectChat.addContactBtn}</span>
                    </button>
                  )}
                </div>
              ) : (
                pickerPeers.map((peer) => (
                  <div
                    key={peer.peerId}
                    className="flex items-center justify-between gap-2.5 px-4 py-2.5 hover:bg-slate-50"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <Avatar
                        name={peer.peerName}
                        colorClass={peer.peerAvatarColor}
                        photoUrl={peer.peerPhotoUrl}
                        size="md"
                        isOnline={peer.isOnline}
                        showPresence={Boolean(peer.isOnline)}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#0A2540]">
                          {peer.peerName}
                        </p>
                        <p className="truncate text-xs text-[#52667A]">
                          {peer.phoneNumber || (peer.isOnline ? t.common.online : t.common.offline)}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setNewCallPickerOpen(false);
                          onStartCallWithPeer(peer, 'audio');
                        }}
                        aria-label={t.calls.voiceCallToAria(peer.peerName)}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E0F2FE] text-[#0099E5] hover:bg-sky-200"
                      >
                        <Phone className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNewCallPickerOpen(false);
                          onStartCallWithPeer(peer, 'video');
                        }}
                        aria-label={t.calls.videoCallToAria(peer.peerName)}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0A2540] text-[#00D2FF] hover:bg-[#11365C]"
                      >
                        <Video className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah Jadwal Panggilan */}
      {scheduleModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setScheduleModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071D36]/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-3xl border border-sky-100 bg-white shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-sky-100 bg-[#0A2540] px-4 py-3.5 text-white">
              <h3 className="font-display text-sm font-bold text-white">
                {t.calls.scheduleModalTitle}
              </h3>
              <button
                type="button"
                onClick={() => setScheduleModalOpen(false)}
                aria-label={t.common.close}
                className="flex h-8 w-8 items-center justify-center rounded-full text-sky-200 hover:bg-white/10"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>

            <form onSubmit={handleCreateSchedule} className="space-y-3.5 p-4">
              <div>
                <label className="block text-xs font-semibold text-[#0A2540]">
                  {t.calls.scheduleTopicLabel}
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={scheduleTitle}
                  onChange={(e) => setScheduleTitle(e.target.value)}
                  placeholder={t.calls.scheduleTopicPlaceholder}
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-sky-200 bg-[#F4FAFF]/60 px-3 text-sm text-[#0A2540] focus:border-[#00B4F0] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0A2540]">
                  {t.calls.schedulePeerLabel}
                </label>
                {callablePeers.length === 0 ? (
                  <div className="mt-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
                    <p>{t.calls.scheduleEmptyPeers}</p>
                    {onOpenNewContact && (
                      <button
                        type="button"
                        onClick={() => {
                          setScheduleModalOpen(false);
                          onOpenNewContact();
                        }}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#00B4F0] px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-[#009AD0]"
                      >
                        <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        {t.calls.addNewContactBtn}
                      </button>
                    )}
                  </div>
                ) : (
                  <select
                    value={schedulePeerId}
                    onChange={(e) => setSchedulePeerId(e.target.value)}
                    required
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-sky-200 bg-[#F4FAFF]/60 px-3 text-sm text-[#0A2540] focus:border-[#00B4F0] focus:bg-white focus:outline-none"
                  >
                    {callablePeers.map((peer) => (
                      <option key={peer.peerId} value={peer.peerId}>
                        {peer.peerName}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0A2540]">
                  {t.calls.scheduleDateTimeLabel}
                </label>
                <input
                  type="datetime-local"
                  value={scheduleDateTime}
                  onChange={(e) => setScheduleDateTime(e.target.value)}
                  required
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-sky-200 bg-[#F4FAFF]/60 px-3 text-sm text-[#0A2540] focus:border-[#00B4F0] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#0A2540]">
                  {t.calls.scheduleTypeLabel}
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setScheduleCallType('audio')}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold ${
                      scheduleCallType === 'audio'
                        ? 'border-[#00B4F0] bg-[#E0F2FE] text-[#0A2540]'
                        : 'border-sky-100 bg-white text-[#52667A]'
                    }`}
                  >
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.calls.scheduleVoiceOption}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleCallType('video')}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold ${
                      scheduleCallType === 'video'
                        ? 'border-[#00B4F0] bg-[#E0F2FE] text-[#0A2540]'
                        : 'border-sky-100 bg-white text-[#52667A]'
                    }`}
                  >
                    <Video className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.calls.scheduleVideoOption}</span>
                  </button>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setScheduleModalOpen(false)}
                  className="min-h-[40px] flex-1 rounded-full border border-slate-200 text-xs font-semibold text-[#52667A]"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={callablePeers.length === 0}
                  className="btn-sk-primary min-h-[40px] flex-1 rounded-full text-xs font-semibold text-white disabled:opacity-50"
                >
                  {t.calls.scheduleSaveBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pilih Kontak Favorit */}
      {addFavoriteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setAddFavoriteOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071D36]/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[75dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-sky-100 bg-white shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-sky-100 bg-[#0A2540] px-4 py-3.5 text-white">
              <h3 className="font-display text-sm font-bold text-white">
                {t.calls.favoritesModalTitle}
              </h3>
              <button
                type="button"
                onClick={() => setAddFavoriteOpen(false)}
                aria-label={t.common.close}
                className="flex h-8 w-8 items-center justify-center rounded-full text-sky-200 hover:bg-white/10"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>

            <div className="custom-scrollbar flex-1 divide-y divide-slate-100 overflow-y-auto">
              {callablePeers.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <p className="text-xs text-[#52667A]">
                    {t.contacts.emptyList}
                  </p>
                  {onOpenNewContact && (
                    <button
                      type="button"
                      onClick={() => {
                        setAddFavoriteOpen(false);
                        onOpenNewContact();
                      }}
                      className="btn-sk-primary mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-white"
                    >
                      <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.newDirectChat.addContactBtn}</span>
                    </button>
                  )}
                </div>
              ) : (
                callablePeers.map((peer) => {
                  const isFav = favoriteIds.includes(peer.peerId);
                  return (
                    <button
                      key={peer.peerId}
                      type="button"
                      onClick={() => toggleFavorite(peer.peerId)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar
                          name={peer.peerName}
                          colorClass={peer.peerAvatarColor}
                          photoUrl={peer.peerPhotoUrl}
                          size="md"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#0A2540]">
                            {peer.peerName}
                          </p>
                          <p className="truncate text-xs text-[#52667A]">
                            {peer.phoneNumber || t.common.smessagingContact}
                          </p>
                        </div>
                      </div>
                      <Star
                        className={`h-5 w-5 shrink-0 ${
                          isFav
                            ? 'fill-amber-400 text-amber-500'
                            : 'text-slate-300'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

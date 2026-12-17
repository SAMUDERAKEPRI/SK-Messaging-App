import {
  BookUser,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessageSquare,
  Pencil,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  findFirestoreUserByPhone,
  type FirestoreUserDirectoryEntry,
} from '../services/firestoreChatService';
import type { PhoneContactsSyncResult } from '../services/phoneContactsService';
import type {
  CallType,
  ChatThread,
  ConnectionMode,
  ContactEntry,
  SponsorConfig,
  UserProfile,
} from '../types/messaging';
import { resolveSponsorDisplay } from '../utils/sponsorConfig';
import {
  isSamePhoneNumber,
  isValidNormalizedPhone,
  looksLikePhoneQuery,
  matchesPhoneSearch,
  normalizePhoneNumber,
} from '../utils/phoneUtils';
import {
  pickAvatarColor,
  sanitizeContactSubtitle,
  validateContactName,
} from '../utils/validation';
import { useRegisterBackOverlay } from '../utils/androidBackHandler';
import { Avatar } from './Avatar';
import type { CallPeerTarget } from './CallsView';
import { loadContactAliasMap } from './NewContactModal';

interface ContactsViewProps {
  profile: UserProfile;
  connectionMode: ConnectionMode;
  threads: ChatThread[];
  directoryUsers: FirestoreUserDirectoryEntry[];
  contacts: Record<string, ContactEntry>;
  sponsorConfig?: SponsorConfig;
  onOpenSponsorInfo?: () => void;
  contactNotice?: string | null;
  onDismissContactNotice?: () => void;
  isSyncingPhoneContacts?: boolean;
  onSyncPhoneContacts?: () => Promise<PhoneContactsSyncResult>;
  onOpenNewContact: () => void;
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

export function ContactsView({
  profile,
  connectionMode,
  threads,
  directoryUsers,
  contacts,
  sponsorConfig,
  onOpenSponsorInfo,
  contactNotice,
  onDismissContactNotice,
  isSyncingPhoneContacts = false,
  onSyncPhoneContacts,
  onOpenNewContact,
  onSelectThread,
  onSelectContactPeer,
  onAddLocalContactByPhone,
  onSaveContactName,
  onResetContactName,
  onRequestDeleteContact,
  onStartCallWithPeer,
}: ContactsViewProps) {
  const { language, isEnglish, t } = useLanguage();
  const sponsorDisplay = resolveSponsorDisplay(sponsorConfig, t);
  const [searchQuery, setSearchQuery] = useState('');
  const [syncResultBanner, setSyncResultBanner] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [discoveredRemoteUser, setDiscoveredRemoteUser] =
    useState<FirestoreUserDirectoryEntry | null>(null);
  const [isSearchingDirectory, setIsSearchingDirectory] = useState(false);
  const [addingDiscoveredUid, setAddingDiscoveredUid] = useState<string | null>(null);

  // State edit nama kontak inline
  const [editingContactKey, setEditingContactKey] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [editingOriginalName, setEditingOriginalName] = useState<string | undefined>(
    undefined
  );
  const [editingPhone, setEditingPhone] = useState<string | undefined>(undefined);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  useRegisterBackOverlay(Boolean(editingContactKey), () => setEditingContactKey(null));

  const resolvedContacts = useMemo<ResolvedContactRow[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    const aliasMap = loadContactAliasMap(profile.id);
    const list: ResolvedContactRow[] = [];

    if (connectionMode === 'firebase') {
      const privateThreadByPeer = new Map<string, ChatThread>();
      for (const t of threads) {
        if (t.type !== 'private') continue;
        const peerId =
          t.peerUserId ?? t.participantIds?.find((id) => id !== profile.id);
        if (peerId && peerId !== profile.id) {
          privateThreadByPeer.set(peerId, t);
        }
      }

      const activeDirById = new Map<string, FirestoreUserDirectoryEntry>();
      for (const u of directoryUsers) {
        if (u.status === 'active' && u.uid !== profile.id) {
          activeDirById.set(u.uid, u);
        }
      }

      // Hanya tampilkan kontak milik akun aktif (tersimpan di /contacts atau ada obrolan privat)
      const allowedPeerIds = new Set<string>();
      for (const contactUid of Object.keys(contacts)) {
        if (contactUid && contactUid !== profile.id) {
          allowedPeerIds.add(contactUid);
        }
      }
      for (const peerId of privateThreadByPeer.keys()) {
        if (peerId && peerId !== profile.id) {
          allowedPeerIds.add(peerId);
        }
      }

      for (const peerId of allowedPeerIds) {
        const peer = activeDirById.get(peerId);
        const saved = contacts[peerId];
        const existingThread = privateThreadByPeer.get(peerId);
        if (!peer && !saved && !existingThread) continue;

        const originalName =
          peer?.displayName ||
          saved?.originalName ||
          existingThread?.originalTitle ||
          saved?.nickname ||
          saved?.phoneNumber ||
          t.common.smessagingContact;
        const displayName =
          saved?.nickname?.trim() || peer?.displayName || existingThread?.title || originalName;
        const hasCustomNickname = Boolean(
          saved?.nickname?.trim() && saved.nickname.trim() !== originalName
        );
        const resolvedPhone =
          peer?.phoneNumber || saved?.phoneNumber || undefined;
        const alias = aliasMap[peerId];
        const cleanBio = sanitizeContactSubtitle(peer?.bio ?? existingThread?.subtitle);
        const originalPrefix = isEnglish ? `Original: ${originalName}` : `Asli: ${originalName}`;
        const subtitle = hasCustomNickname
          ? resolvedPhone
            ? `${resolvedPhone} · ${originalPrefix}`
            : alias
              ? `${alias} · ${originalPrefix}`
              : originalPrefix
          : resolvedPhone || alias || cleanBio || (peer?.isOnline ? t.common.online : t.common.offline);

        list.push({
          contactKey: peerId,
          displayName,
          originalName,
          hasCustomNickname,
          subtitle,
          phoneNumber: resolvedPhone,
          avatarColor:
            peer?.avatarColor ||
            existingThread?.avatarColor ||
            pickAvatarColor(peerId),
          photoURL: peer?.photoURL,
          isOnline: Boolean(peer?.isOnline ?? existingThread?.isOnline),
          existingThreadId: existingThread?.id,
          peerUser: peer,
        });
      }
    } else {
      const seenKeys = new Set<string>();
      for (const thread of threads) {
        if (thread.type !== 'private') continue;
        const contactKey = thread.peerUserId ?? thread.id;
        if (contactKey === profile.id) continue;
        seenKeys.add(contactKey);
        const saved = contacts[contactKey];
        const originalName =
          thread.originalTitle ?? saved?.originalName ?? thread.title;
        const displayName = saved?.nickname || thread.title;
        const hasCustomNickname = Boolean(
          saved?.nickname && saved.nickname !== originalName
        );
        const resolvedPhone =
          saved?.phoneNumber ||
          (thread.subtitle?.startsWith('+') ? thread.subtitle : undefined);
        const alias = aliasMap[contactKey];
        const cleanSubtitle = sanitizeContactSubtitle(thread.subtitle);
        const originalPrefix = isEnglish ? `Original: ${originalName}` : `Asli: ${originalName}`;
        const subtitle = hasCustomNickname
          ? resolvedPhone
            ? `${resolvedPhone} · ${originalPrefix}`
            : originalPrefix
          : resolvedPhone || alias || cleanSubtitle || thread.lastSeenLabel;

        list.push({
          contactKey,
          displayName,
          originalName,
          hasCustomNickname,
          subtitle,
          phoneNumber: resolvedPhone,
          avatarColor: thread.avatarColor,
          isOnline: thread.isOnline,
          existingThreadId: thread.id,
        });
      }

      for (const [contactKey, saved] of Object.entries(contacts)) {
        if (seenKeys.has(contactKey) || contactKey === profile.id) continue;
        const alias = aliasMap[contactKey];
        list.push({
          contactKey,
          displayName: saved.nickname,
          originalName: saved.originalName ?? saved.nickname,
          hasCustomNickname: Boolean(
            saved.originalName && saved.nickname !== saved.originalName
          ),
          subtitle: saved.phoneNumber || alias || t.contacts.localLabel,
          phoneNumber: saved.phoneNumber,
          avatarColor: pickAvatarColor(contactKey),
          isOnline: true,
        });
      }
    }

    return list
      .filter((row) => {
        if (!q) return true;
        return (
          row.displayName.toLowerCase().includes(q) ||
          row.originalName.toLowerCase().includes(q) ||
          (row.phoneNumber?.toLowerCase().includes(q) ?? false) ||
          matchesPhoneSearch(row.phoneNumber, searchQuery) ||
          row.subtitle.toLowerCase().includes(q)
        );
      })
      .sort((a, b) =>
        a.displayName.localeCompare(b.displayName, isEnglish ? 'en-US' : 'id-ID')
      );
  }, [connectionMode, directoryUsers, threads, contacts, profile.id, searchQuery, isEnglish, t]);

  const savedContactKeys = useMemo(
    () => new Set(resolvedContacts.map((r) => r.contactKey)),
    [resolvedContacts]
  );

  const directoryMatches = useMemo(() => {
    if (connectionMode !== 'firebase' || !looksLikePhoneQuery(searchQuery)) {
      return [];
    }
    const normalizedQuery = normalizePhoneNumber(searchQuery);
    return directoryUsers.filter((u) => {
      if (u.status !== 'active' || u.uid === profile.id) return false;
      if (contacts[u.uid] || savedContactKeys.has(u.uid)) return false;
      const phone = u.phoneNormalized || u.phoneNumber;
      return (
        isSamePhoneNumber(phone, normalizedQuery) ||
        matchesPhoneSearch(phone, searchQuery)
      );
    });
  }, [
    connectionMode,
    searchQuery,
    directoryUsers,
    profile.id,
    contacts,
    savedContactKeys,
  ]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (
      connectionMode !== 'firebase' ||
      !looksLikePhoneQuery(trimmed) ||
      directoryMatches.length > 0
    ) {
      setDiscoveredRemoteUser(null);
      setIsSearchingDirectory(false);
      return;
    }

    const normalized = normalizePhoneNumber(trimmed);
    if (!isValidNormalizedPhone(normalized)) {
      setDiscoveredRemoteUser(null);
      setIsSearchingDirectory(false);
      return;
    }

    let cancelled = false;
    setIsSearchingDirectory(true);
    const timer = window.setTimeout(() => {
      void findFirestoreUserByPhone(normalized, profile.id)
        .then((res) => {
          if (cancelled) return;
          if (res.status === 'found' && !contacts[res.user.uid]) {
            setDiscoveredRemoteUser(res.user);
          } else {
            setDiscoveredRemoteUser(null);
          }
        })
        .catch(() => {
          if (!cancelled) setDiscoveredRemoteUser(null);
        })
        .finally(() => {
          if (!cancelled) setIsSearchingDirectory(false);
        });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, connectionMode, directoryMatches.length, profile.id, contacts]);

  const discoveredUsers = useMemo(() => {
    const merged = [...directoryMatches];
    if (
      discoveredRemoteUser &&
      !merged.some((u) => u.uid === discoveredRemoteUser.uid) &&
      !contacts[discoveredRemoteUser.uid]
    ) {
      merged.push(discoveredRemoteUser);
    }
    return merged;
  }, [directoryMatches, discoveredRemoteUser, contacts]);

  const beginEditContact = (row: ResolvedContactRow) => {
    setListError(null);
    setEditingContactKey(row.contactKey);
    setEditingName(row.displayName);
    setEditingOriginalName(row.originalName);
    setEditingPhone(row.phoneNumber);
  };

  const handleSaveEditContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingContactKey) return;
    setListError(null);

    const check = validateContactName(editingName);
    if (!check.valid) {
      setListError(
        check.error ??
          (isEnglish ? 'Invalid contact name.' : 'Nama kontak tidak valid.')
      );
      return;
    }

    setIsSavingEdit(true);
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
      setListError(
        err instanceof Error ? err.message : t.contacts.nameSaveFailed
      );
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleResetEditContact = async (contactKey: string) => {
    setListError(null);
    setIsSavingEdit(true);
    try {
      await onResetContactName(contactKey);
      setEditingContactKey(null);
    } catch (err) {
      setListError(
        err instanceof Error
          ? err.message
          : isEnglish
            ? 'Failed to restore original contact name.'
            : 'Gagal mengembalikan nama kontak.'
      );
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleOpenChat = async (row: ResolvedContactRow) => {
    setListError(null);
    if (row.existingThreadId) {
      onSelectThread(row.existingThreadId);
      return;
    }
    if (row.peerUser) {
      await onSelectContactPeer(row.peerUser);
      return;
    }
    if (connectionMode === 'firebase' && row.phoneNumber) {
      const lookup = await findFirestoreUserByPhone(row.phoneNumber, profile.id);
      if (lookup.status === 'found') {
        await onSelectContactPeer(lookup.user);
        return;
      }
    }
    if (connectionMode !== 'firebase' && row.phoneNumber && onAddLocalContactByPhone) {
      const createdId = await onAddLocalContactByPhone(row.phoneNumber, row.displayName);
      if (typeof createdId === 'string' && createdId) {
        onSelectThread(createdId);
      }
      return;
    }
    setListError(
      isEnglish
        ? 'This contact account is inactive or unavailable for chat right now.'
        : 'Akun kontak ini belum aktif atau tidak tersedia untuk obrolan.'
    );
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-white">
      {/* Header Kontak */}
      <div className="shrink-0 border-b border-sky-100 bg-white px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <h1 className="font-display text-lg font-extrabold text-[#0A2540]">
          {t.contacts.title}
        </h1>
        <p className="text-[11px] text-[#52667A]">
          {t.contacts.countSubtitle(resolvedContacts.length)} ·{' '}
          {isEnglish ? 'private to your account' : 'khusus akun Anda'}
        </p>
      </div>

      {/* Notifikasi hasil tambah atau sinkronisasi kontak */}
      {(syncResultBanner || contactNotice) && (
        <div
          role="status"
          className={`mx-4 mt-2.5 flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
            syncResultBanner && !syncResultBanner.ok
              ? 'border-sky-200 bg-[#F4FAFF] text-[#0A2540]'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            {syncResultBanner && !syncResultBanner.ok ? (
              <RefreshCw className="h-4 w-4 shrink-0 text-[#0099E5]" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            )}
            <span className="font-medium leading-snug">
              {syncResultBanner?.message ?? contactNotice}
            </span>
          </div>
          {(syncResultBanner || onDismissContactNotice) && (
            <button
              type="button"
              onClick={() => {
                setSyncResultBanner(null);
                onDismissContactNotice?.();
              }}
              aria-label={t.contacts.dismissNotice}
              className="rounded p-0.5 text-slate-600 hover:bg-black/5"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Bilah Pencarian Kontak & Tombol Sinkronkan Kontak HP */}
      <div className="shrink-0 space-y-2 border-b border-sky-100 px-4 py-2.5">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52667A]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label={t.contacts.searchLabel}
            placeholder={
              isEnglish
                ? 'Search name or phone number...'
                : 'Cari nama atau nomor HP...'
            }
            className="min-h-[40px] w-full rounded-full bg-[#F4FAFF] pr-9 pl-10 text-sm text-[#0A2540] ring-1 ring-sky-200/70 placeholder:text-[#52667A]/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/35"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={t.contacts.clearSearch}
              className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-sky-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {onSyncPhoneContacts && (
          <button
            type="button"
            disabled={isSyncingPhoneContacts}
            onClick={() => {
              setListError(null);
              void onSyncPhoneContacts().then((res) => {
                setSyncResultBanner({ ok: res.ok, message: res.message });
              });
            }}
            className="flex min-h-[36px] w-full items-center justify-between gap-2 rounded-xl border border-sky-200/80 bg-[#F4FAFF] px-3 py-1.5 text-left text-xs font-semibold text-[#0A2540] transition-colors hover:bg-[#E0F2FE]/70 disabled:opacity-60"
          >
            <span className="flex min-w-0 items-center gap-2">
              <RefreshCw
                className={`h-3.5 w-3.5 shrink-0 text-[#0099E5] ${
                  isSyncingPhoneContacts ? 'animate-spin' : ''
                }`}
                aria-hidden="true"
              />
              <span className="truncate">
                {isSyncingPhoneContacts
                  ? isEnglish
                    ? 'Syncing Phone Contacts...'
                    : 'Menyinkronkan Kontak HP...'
                  : isEnglish
                    ? 'Sync Phone Contacts'
                    : 'Sinkronkan Kontak HP'}
              </span>
            </span>
            <span className="shrink-0 text-[11px] font-medium text-[#0088CC]">
              {isEnglish ? 'Phone Book' : 'Buku Telepon'}
            </span>
          </button>
        )}
      </div>

      {/* Daftar Kontak Milik Akun Sendiri */}
      <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto pb-24">
        {listError && (
          <div
            role="alert"
            className="mx-4 my-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          >
            {listError}
          </div>
        )}

        {/* Hasil Penemuan Nomor Telepon Terdaftar di SMessaging */}
        {connectionMode === 'firebase' &&
          looksLikePhoneQuery(searchQuery) &&
          (isSearchingDirectory || discoveredUsers.length > 0) && (
            <div className="border-b border-sky-100 bg-[#F4FAFF]/70 px-4 py-2.5">
              <p className="text-[11px] font-bold tracking-wide text-[#0088CC] uppercase">
                {t.contacts.registeredLabel}
              </p>
              {isSearchingDirectory && discoveredUsers.length === 0 ? (
                <div className="mt-2 flex items-center gap-2 text-xs text-[#52667A]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0099E5]" aria-hidden="true" />
                  <span>
                    {isEnglish
                      ? 'Checking phone number on SMessaging...'
                      : 'Memeriksa nomor telepon di SMessaging...'}
                  </span>
                </div>
              ) : (
                <ul className="mt-2 space-y-2">
                  {discoveredUsers.map((user) => {
                    const isAdding = addingDiscoveredUid === user.uid;
                    const displayPhone =
                      user.phoneNormalized || user.phoneNumber || normalizePhoneNumber(searchQuery);
                    return (
                      <li
                        key={user.uid}
                        className="flex items-center justify-between gap-2 rounded-xl border border-sky-200 bg-white px-3 py-2"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <Avatar
                            name={user.displayName}
                            colorClass={user.avatarColor}
                            photoUrl={user.photoURL}
                            size="sm"
                            isOnline={user.isOnline}
                            showPresence
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-[#0A2540]">
                              {user.displayName}
                            </p>
                            <p className="truncate text-[11px] text-[#52667A]">
                              {displayPhone}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isAdding}
                            onClick={() => {
                              setAddingDiscoveredUid(user.uid);
                              void onSaveContactName(
                                user.uid,
                                user.displayName,
                                user.displayName,
                                displayPhone
                              )
                                .then(() => {
                                  setSyncResultBanner({
                                    ok: true,
                                    message: isEnglish
                                      ? `Contact "${user.displayName}" (${displayPhone}) added.`
                                      : `Kontak "${user.displayName}" (${displayPhone}) berhasil ditambahkan.`,
                                  });
                                })
                                .catch((err) => {
                                  setListError(
                                    err instanceof Error
                                      ? err.message
                                      : t.contacts.nameSaveFailed
                                  );
                                })
                                .finally(() => setAddingDiscoveredUid(null));
                            }}
                            className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-sky-200 bg-[#F4FAFF] px-2.5 text-[11px] font-semibold text-[#0088CC] hover:bg-[#E0F2FE] disabled:opacity-60"
                          >
                            <UserPlus className="h-3 w-3" aria-hidden="true" />
                            <span>{isAdding ? '...' : t.contacts.addButton}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void onSelectContactPeer(user)}
                            className="btn-sk-primary inline-flex min-h-[30px] items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold text-white"
                          >
                            <MessageSquare className="h-3 w-3" aria-hidden="true" />
                            <span>Chat</span>
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

        {sponsorDisplay.enabled && (
          <section
            data-contacts-sponsor-card="true"
            aria-label={t.sponsor.modalTitle}
            className="mx-4 mt-3 mb-1 rounded-2xl border border-[#0096C7]/20 bg-[#F4FAFF]/75 p-3.5 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold tracking-wide text-[#0077B6] uppercase">
                <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{t.sponsor.adBadge}</span>
              </span>
              <span className="text-[10px] font-semibold text-[#52667A]">
                {t.sponsor.verifiedPartner}
              </span>
            </div>
            <p className="mt-1.5 text-xs font-bold text-[#0A2540]">
              {sponsorDisplay.title}
            </p>
            <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#52667A]">
              {sponsorDisplay.description}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              {sponsorDisplay.ctaUrl ? (
                <a
                  href={sponsorDisplay.ctaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-sk-primary inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-3 py-1 text-[11px] font-semibold text-white"
                >
                  <span>{sponsorDisplay.ctaLabel}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={onOpenSponsorInfo}
                  aria-label={t.sponsor.infoButtonAria}
                  className="btn-sk-primary inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-3 py-1 text-[11px] font-semibold text-white"
                >
                  <span>{sponsorDisplay.ctaLabel}</span>
                </button>
              )}

              {sponsorDisplay.ctaUrl && onOpenSponsorInfo && (
                <button
                  type="button"
                  onClick={onOpenSponsorInfo}
                  className="inline-flex min-h-[32px] items-center rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0A2540] transition-colors hover:bg-sky-50"
                >
                  {t.sponsor.modalTitle}
                </button>
              )}
            </div>
          </section>
        )}

        {resolvedContacts.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E0F2FE] text-[#0099E5]">
              <BookUser className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-semibold text-[#0A2540]">
              {searchQuery
                ? isEnglish
                  ? 'No contacts found'
                  : 'Kontak tidak ditemukan'
                : t.contacts.emptyList}
            </p>
            <p className="mt-1 max-w-xs text-xs text-[#52667A]">
              {searchQuery
                ? discoveredUsers.length > 0
                  ? isEnglish
                    ? 'A matching number registered on SMessaging is shown above.'
                    : 'Nomor ditemukan terdaftar di SMessaging pada panel di atas.'
                  : isEnglish
                    ? 'Try another name keyword or phone format (e.g. 0812... or +62812...).'
                    : 'Coba kata kunci nama atau format nomor lain (mis. 0812... atau +62812...).'
                : isEnglish
                  ? 'Your contact list starts empty. Add contacts by phone number or sync from your device phone book.'
                  : 'Daftar kontak dimulai kosong. Tambahkan kontak lewat nomor telepon atau sinkronkan dari buku telepon HP Anda.'}
            </p>
            <button
              type="button"
              onClick={() => {
                if (searchQuery) {
                  setSearchQuery('');
                } else {
                  onOpenNewContact();
                }
              }}
              className="btn-sk-primary mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-white"
            >
              {searchQuery ? (
                <span>{isEnglish ? 'Reset Search' : 'Reset Pencarian'}</span>
              ) : (
                <>
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isEnglish ? 'Add Contact' : 'Tambah Kontak'}</span>
                </>
              )}
            </button>
          </div>
        ) : (
          <ul role="list" className="divide-y divide-slate-100/80">
            {resolvedContacts.map((row) => {
              const isEditing = editingContactKey === row.contactKey;

              if (isEditing) {
                return (
                  <li key={row.contactKey} className="bg-sky-50/40 px-4 py-3">
                    <form
                      onSubmit={(e) => void handleSaveEditContact(e)}
                      className="space-y-2.5"
                    >
                      <label
                        htmlFor={`contacts-edit-${row.contactKey}`}
                        className="block text-[11px] font-semibold text-[#0A2540]"
                      >
                        {isEnglish
                          ? `Edit Contact Name (${row.originalName})`
                          : `Edit Nama Kontak (${row.originalName})`}
                      </label>
                      <input
                        id={`contacts-edit-${row.contactKey}`}
                        type="text"
                        maxLength={80}
                        autoFocus
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        disabled={isSavingEdit}
                        className="min-h-[38px] w-full rounded-xl border border-sky-200 bg-white px-3 text-xs text-[#0A2540] focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {row.hasCustomNickname ? (
                          <button
                            type="button"
                            disabled={isSavingEdit}
                            onClick={() => void handleResetEditContact(row.contactKey)}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            <span>{isEnglish ? 'Original Name' : 'Nama Asli'}</span>
                          </button>
                        ) : (
                          <span />
                        )}
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isSavingEdit}
                            onClick={() => setEditingContactKey(null)}
                            className="min-h-[32px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            {t.common.cancel}
                          </button>
                          <button
                            type="submit"
                            disabled={isSavingEdit}
                            className="btn-sk-primary min-h-[32px] rounded-lg px-3 text-xs font-semibold text-white disabled:opacity-60"
                          >
                            {isSavingEdit ? t.common.saving : t.common.save}
                          </button>
                        </div>
                      </div>
                    </form>
                  </li>
                );
              }

              const callTarget: CallPeerTarget = {
                peerId: row.contactKey,
                peerName: row.displayName,
                peerAvatarColor: row.avatarColor,
                peerPhotoUrl: row.photoURL,
                phoneNumber: row.phoneNumber,
                isOnline: row.isOnline,
                threadId: row.existingThreadId,
                peerUser: row.peerUser,
              };

              return (
                <li
                  key={row.contactKey}
                  className="flex items-center gap-2 px-4 py-2.5 transition-colors hover:bg-slate-50"
                >
                  <button
                    type="button"
                    onClick={() => void handleOpenChat(row)}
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
                      <p className="truncate text-sm font-semibold text-[#0A2540]">
                        {row.displayName}
                      </p>
                      <p className="truncate text-xs text-[#52667A]">
                        {row.subtitle}
                      </p>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => void handleOpenChat(row)}
                      aria-label={t.contacts.chatActionAria(row.displayName)}
                      title={isEnglish ? 'Send Message' : 'Kirim Pesan'}
                      className="flex h-8 w-8 items-center justify-center rounded-xl text-[#0099E5] transition-colors hover:bg-sky-50"
                    >
                      <MessageSquare className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartCallWithPeer(callTarget, 'audio')}
                      aria-label={t.calls.voiceCallToAria(row.displayName)}
                      title={t.common.voiceCall}
                      className="flex h-8 w-8 items-center justify-center rounded-xl text-[#0099E5] transition-colors hover:bg-sky-50"
                    >
                      <Phone className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartCallWithPeer(callTarget, 'video')}
                      aria-label={t.calls.videoCallToAria(row.displayName)}
                      title={t.common.videoCall}
                      className="flex h-8 w-8 items-center justify-center rounded-xl text-[#0099E5] transition-colors hover:bg-sky-50"
                    >
                      <Video className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => beginEditContact(row)}
                      aria-label={t.contacts.editActionAria(row.displayName)}
                      title={isEnglish ? 'Edit Contact Name' : 'Edit Nama Kontak'}
                      className="flex h-8 w-8 items-center justify-center rounded-xl text-[#52667A] transition-colors hover:bg-sky-50 hover:text-[#0099E5]"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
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
                      aria-label={t.contacts.deleteActionAria(row.displayName)}
                      title={isEnglish ? 'Delete Contact' : 'Hapus Kontak'}
                      className="flex h-8 w-8 items-center justify-center rounded-xl text-[#52667A] transition-colors hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Tombol Aksi Melayang Tambah Kontak Baru */}
      <button
        type="button"
        onClick={onOpenNewContact}
        aria-label={isEnglish ? 'Add new contact' : 'Tambah kontak baru'}
        title={isEnglish ? 'New contact' : 'Kontak baru'}
        className="btn-sk-primary absolute right-4 bottom-4 z-20 flex h-13 w-13 items-center justify-center rounded-2xl text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.4)] transition-transform duration-150 active:scale-[0.97] focus:outline-none focus:ring-2 focus:ring-[#00B4F0] focus:ring-offset-2"
      >
        <UserPlus className="h-5.5 w-5.5" aria-hidden="true" />
      </button>
    </div>
  );
}

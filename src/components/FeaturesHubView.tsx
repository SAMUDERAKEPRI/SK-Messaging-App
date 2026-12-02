import {
  ArrowLeft,
  BookOpen,
  BookUser,
  Check,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Globe,
  HelpCircle,
  Info,
  Lock,
  MessageSquarePlus,
  Pencil,
  Phone,
  RotateCcw,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  SMESSAGING_ANDROID_APK_FILENAME,
  SMESSAGING_ANDROID_APK_URL,
} from '../config/appLinks';
import type { FirestoreUserDirectoryEntry } from '../services/firestoreChatService';
import type {
  CallType,
  ChatThread,
  ConnectionMode,
  ContactEntry,
  UserProfile,
} from '../types/messaging';
import { pickAvatarColor, sanitizeContactSubtitle, validateContactName } from '../utils/validation';
import { Avatar } from './Avatar';
import type { CallPeerTarget } from './CallsView';
import type { HelpAboutModalTopic } from './HelpAndAboutModals';

interface FeaturesHubViewProps {
  profile: UserProfile;
  connectionMode: ConnectionMode;
  threads: ChatThread[];
  directoryUsers: FirestoreUserDirectoryEntry[];
  contacts: Record<string, ContactEntry>;
  pendingCount?: number;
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
  onStartCallWithPeer: (target: CallPeerTarget, callType: CallType) => void;
  onSwitchToGroupChats: () => void;
  onOpenNewChat: () => void;
  onOpenNewContact: () => void;
  onOpenSettings: () => void;
  onOpenAdmin?: () => void;
  onOpenHelpTopic: (topic: HelpAboutModalTopic) => void;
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

async function copyTextSafe(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback ke execCommand.
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function FeaturesHubView({
  profile,
  connectionMode,
  threads,
  directoryUsers,
  contacts,
  pendingCount = 0,
  onSelectThread,
  onSelectContactPeer,
  onSaveContactName,
  onResetContactName,
  onRequestDeleteContact,
  onStartCallWithPeer,
  onSwitchToGroupChats,
  onOpenNewChat,
  onOpenNewContact,
  onOpenSettings,
  onOpenAdmin,
  onOpenHelpTopic,
}: FeaturesHubViewProps) {
  const [showContacts, setShowContacts] = useState(false);
  const [contactSearch, setContactSearch] = useState('');
  const [editingContactKey, setEditingContactKey] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [editingOriginalName, setEditingOriginalName] = useState<string | undefined>(
    undefined
  );
  const [editingPhone, setEditingPhone] = useState<string | undefined>(undefined);
  const [isSavingContact, setIsSavingContact] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const groupCount = useMemo(
    () => threads.filter((t) => t.type === 'group').length,
    [threads]
  );

  const resolvedContacts = useMemo<ResolvedContactRow[]>(() => {
    const queryLower = contactSearch.trim().toLowerCase();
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
      for (const peer of directoryUsers) {
        if (peer.status === 'active' && peer.uid !== profile.id) {
          activeDirById.set(peer.uid, peer);
        }
      }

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
          'Kontak SMessaging';
        const displayName =
          saved?.nickname?.trim() || peer?.displayName || existingThread?.title || originalName;
        const hasCustomNickname = Boolean(
          saved?.nickname?.trim() && saved.nickname.trim() !== originalName
        );
        const resolvedPhone = peer?.phoneNumber || saved?.phoneNumber || undefined;
        const cleanBio = sanitizeContactSubtitle(peer?.bio ?? existingThread?.subtitle);
        const subtitle = hasCustomNickname
          ? `Asli: ${originalName}`
          : resolvedPhone || cleanBio || (peer?.isOnline ? 'Online' : 'Offline');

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
        const cleanSubtitle = sanitizeContactSubtitle(thread.subtitle);
        const subtitle = hasCustomNickname
          ? `Asli: ${originalName}`
          : cleanSubtitle || thread.lastSeenLabel;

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
  }, [connectionMode, directoryUsers, threads, contacts, profile.id, contactSearch]);

  const totalContactsCount = useMemo(() => {
    if (connectionMode === 'firebase') {
      const allowedPeerIds = new Set<string>();
      for (const contactUid of Object.keys(contacts)) {
        if (contactUid && contactUid !== profile.id) {
          allowedPeerIds.add(contactUid);
        }
      }
      for (const t of threads) {
        if (t.type !== 'private') continue;
        const peerId =
          t.peerUserId ?? t.participantIds?.find((id) => id !== profile.id);
        if (peerId && peerId !== profile.id) {
          allowedPeerIds.add(peerId);
        }
      }
      return allowedPeerIds.size;
    }
    return threads.filter(
      (t) => t.type === 'private' && (t.peerUserId ?? t.id) !== profile.id
    ).length;
  }, [connectionMode, threads, contacts, profile.id]);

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

  const handleCopyOfficialUrl = async (url: string) => {
    const ok = await copyTextSafe(url);
    if (ok) {
      setCopiedUrl(url);
      window.setTimeout(() => {
        setCopiedUrl((prev) => (prev === url ? null : prev));
      }, 2000);
    }
  };

  const handleShareSMessaging = async () => {
    const shareText =
      'Terhubung cepat dan aman lewat SMessaging — Global Connection!\nPortal Resmi: https://smessaging.web.id\nAplikasi Web: https://app.smessaging.web.id';
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'SMessaging — Global Connection',
          text: shareText,
          url: 'https://smessaging.web.id',
        });
        setShareFeedback('Tautan SMessaging siap dibagikan.');
        window.setTimeout(() => setShareFeedback(null), 2200);
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    const copied = await copyTextSafe(shareText);
    setShareFeedback(
      copied
        ? 'Undangan & tautan resmi SMessaging disalin ke papan klip.'
        : 'Gagal menyalin tautan SMessaging.'
    );
    window.setTimeout(() => setShareFeedback(null), 2400);
  };

  if (showContacts) {
    return (
      <div className="relative flex min-h-0 flex-1 flex-col bg-white">
        <div className="flex items-center justify-between gap-2 border-b border-sky-100 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setShowContacts(false)}
              aria-label="Kembali ke Fitur"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#0A2540] hover:bg-sky-50"
            >
              <ArrowLeft className="h-4.5 w-4.5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display truncate text-base font-extrabold text-[#0A2540]">
                Daftar Kontak ({resolvedContacts.length})
              </h1>
              <p className="truncate text-[11px] text-[#52667A]">
                Ketuk kontak untuk obrolan atau panggilan cepat
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenNewContact}
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full border border-[#BAE6FD] bg-[#E0F2FE]/80 px-3 text-xs font-semibold text-[#0A2540] hover:bg-[#E0F2FE]"
          >
            <UserPlus className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
            <span>Baru</span>
          </button>
        </div>

        <div className="border-b border-sky-100 px-4 py-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52667A]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={contactSearch}
              onChange={(e) => setContactSearch(e.target.value)}
              placeholder="Cari nama atau nomor kontak..."
              className="min-h-[40px] w-full rounded-full bg-[#F4FAFF] pr-9 pl-10 text-sm text-[#0A2540] ring-1 ring-sky-200/70 placeholder:text-[#52667A]/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/35"
            />
            {contactSearch && (
              <button
                type="button"
                onClick={() => setContactSearch('')}
                aria-label="Hapus pencarian kontak"
                className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-sky-100"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="custom-scrollbar flex-1 overflow-y-auto pb-6">
          {resolvedContacts.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E0F2FE] text-[#0099E5]">
                <BookUser className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="mt-3 text-sm font-semibold text-[#0A2540]">
                {contactSearch ? 'Kontak tidak ditemukan' : 'Belum ada kontak tersimpan'}
              </p>
              <p className="mt-1 text-xs text-[#52667A]">
                {contactSearch
                  ? 'Coba kata kunci nama atau nomor telepon lain.'
                  : 'Tambahkan kontak melalui nomor telepon terdaftar di SMessaging.'}
              </p>
              <button
                type="button"
                onClick={contactSearch ? () => setContactSearch('') : onOpenNewContact}
                className="btn-sk-primary mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-white"
              >
                {contactSearch ? (
                  <span>Reset Pencarian</span>
                ) : (
                  <>
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Tambah Kontak</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div>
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
                            htmlFor={`features-edit-contact-${row.contactKey}`}
                            className="block text-[11px] font-semibold text-[#0A2540]"
                          >
                            Edit Nama Kontak ({row.originalName})
                          </label>
                          <input
                            id={`features-edit-contact-${row.contactKey}`}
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

                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => onStartCallWithPeer(callTarget, 'audio')}
                          aria-label={`Panggilan suara ke ${row.displayName}`}
                          title="Panggilan Suara"
                          className="flex h-8.5 w-8.5 items-center justify-center rounded-xl text-[#0099E5] transition-colors hover:bg-sky-50"
                        >
                          <Phone className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onStartCallWithPeer(callTarget, 'video')}
                          aria-label={`Panggilan video ke ${row.displayName}`}
                          title="Panggilan Video"
                          className="flex h-8.5 w-8.5 items-center justify-center rounded-xl text-[#0099E5] transition-colors hover:bg-sky-50"
                        >
                          <Video className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => beginEditContact(row)}
                          aria-label={`Edit nama kontak ${row.displayName}`}
                          title="Edit Nama Kontak"
                          className="flex h-8.5 w-8.5 items-center justify-center rounded-xl text-[#52667A] transition-colors hover:bg-sky-50 hover:text-[#0099E5]"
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
                          aria-label={`Hapus kontak ${row.displayName}`}
                          title="Hapus Kontak"
                          className="flex h-8.5 w-8.5 items-center justify-center rounded-xl text-[#52667A] transition-colors hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-white">
      {/* Header Fitur */}
      <div className="flex items-center justify-between gap-2 border-b border-sky-100 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <div>
          <h1 className="font-display text-lg font-extrabold text-[#0A2540]">
            Fitur
          </h1>
          <p className="text-[11px] text-[#52667A]">
            Kontak, grup, profil, bantuan &amp; tautan resmi SMessaging
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Buka Profil dan Pengaturan"
          title="Profil & Pengaturan"
          className="flex h-9.5 w-9.5 items-center justify-center rounded-full bg-[#F4FAFF] text-[#0A2540] ring-1 ring-sky-200/70 transition-colors hover:bg-[#E0F2FE]"
        >
          <Settings className="h-4.5 w-4.5 text-[#0099E5]" aria-hidden="true" />
        </button>
      </div>

      <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto p-4 pb-6">
        {/* Kartu Ringkasan Profil */}
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-sky-100 bg-[#F4FAFF]/85 p-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar
              name={profile.displayName}
              colorClass={profile.avatarColor}
              photoUrl={profile.photoURL}
              size="md"
              isOnline={profile.isOnline}
              showPresence
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[#0A2540]">
                {profile.displayName}
              </p>
              <p className="truncate text-xs text-[#52667A]">
                {profile.phoneNumber || profile.email || profile.bio}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            className="shrink-0 rounded-full border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0099E5] hover:bg-sky-50"
          >
            Profil
          </button>
        </div>

        {/* Bagian 1: Komunikasi & Kelola */}
        <section aria-label="Komunikasi dan Kelola">
          <h2 className="mb-2 text-[11px] font-bold tracking-wider text-[#52667A] uppercase">
            Komunikasi &amp; Kelola
          </h2>
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-sky-100 bg-white">
            <button
              type="button"
              onClick={() => setShowContacts(true)}
              className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-sky-50/50"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0099E5]">
                  <BookUser className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0A2540]">Daftar Kontak</p>
                  <p className="truncate text-xs text-[#52667A]">
                    {totalContactsCount} kontak aktif · edit nama atau hapus
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onSwitchToGroupChats}
              className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-sky-50/50"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0099E5]">
                  <Users className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0A2540]">Grup Obrolan</p>
                  <p className="truncate text-xs text-[#52667A]">
                    {groupCount} grup tersedia · buka di tab Chat
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onOpenNewChat}
              className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-sky-50/50"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0099E5]">
                  <UserPlus className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0A2540]">
                    Obrolan &amp; Grup Baru
                  </p>
                  <p className="truncate text-xs text-[#52667A]">
                    Mulai pesan privat atau buat ruang tim baru
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </button>

            {profile.role === 'admin' && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-sky-50/50"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0A2540] text-[#00D2FF]">
                    <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0A2540]">
                      Panel Admin Pengelola
                    </p>
                    <p className="truncate text-xs text-[#52667A]">
                      Persetujuan akun, pengguna &amp; konfigurasi server
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {pendingCount > 0 && (
                    <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
                      {pendingCount}
                    </span>
                  )}
                  <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                </div>
              </button>
            )}
          </div>
        </section>

        {/* Bagian 2: Tautan Resmi & Bagikan */}
        <section aria-label="Tautan Resmi dan Bagikan">
          <h2 className="mb-2 text-[11px] font-bold tracking-wider text-[#52667A] uppercase">
            Tautan Resmi &amp; Bagikan
          </h2>
          <div className="space-y-2 rounded-2xl border border-sky-100 bg-[#F4FAFF]/60 p-3">
            {[
              {
                label: 'Portal Resmi SMessaging',
                url: 'https://smessaging.web.id',
              },
              {
                label: 'Aplikasi Web SMessaging',
                url: 'https://app.smessaging.web.id',
              },
            ].map((item) => (
              <div
                key={item.url}
                className="flex items-center justify-between gap-2 rounded-xl border border-sky-100 bg-white px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Globe className="h-4 w-4 shrink-0 text-[#0099E5]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-[#52667A]">
                      {item.label}
                    </p>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block truncate font-mono text-xs font-bold text-[#0A2540] hover:text-[#0099E5] hover:underline"
                    >
                      {item.url}
                    </a>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleCopyOfficialUrl(item.url)}
                    aria-label={`Salin ${item.url}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-100 text-[#52667A] hover:bg-sky-50 hover:text-[#0099E5]"
                  >
                    {copiedUrl === item.url ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Buka ${item.url}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-100 text-[#0099E5] hover:bg-sky-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            ))}

            <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-100 bg-white px-3 py-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <Smartphone className="h-4 w-4 shrink-0 text-[#0099E5]" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[#52667A]">
                    Unduh APK Android (v1.0.0 Build 1)
                  </p>
                  <a
                    href={SMESSAGING_ANDROID_APK_URL}
                    download={SMESSAGING_ANDROID_APK_FILENAME}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block truncate font-mono text-xs font-bold text-[#0A2540] hover:text-[#0099E5] hover:underline"
                  >
                    {SMESSAGING_ANDROID_APK_FILENAME}
                  </a>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleCopyOfficialUrl(SMESSAGING_ANDROID_APK_URL)}
                  aria-label="Salin tautan unduh APK Android"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-100 text-[#52667A] hover:bg-sky-50 hover:text-[#0099E5]"
                >
                  {copiedUrl === SMESSAGING_ANDROID_APK_URL ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
                <a
                  href={SMESSAGING_ANDROID_APK_URL}
                  download={SMESSAGING_ANDROID_APK_FILENAME}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Unduh APK Android SMessaging"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-100 text-[#0099E5] hover:bg-sky-50"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleShareSMessaging()}
              className="btn-sk-primary flex min-h-[40px] w-full items-center justify-center gap-2 rounded-full px-4 text-xs font-semibold text-white"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bagikan SMessaging</span>
            </button>

            {shareFeedback && (
              <p className="text-center text-[11px] font-medium text-emerald-700">
                {shareFeedback}
              </p>
            )}
          </div>
        </section>

        {/* Bagian 3: Bantuan, Info Aplikasi & Legal */}
        <section aria-label="Bantuan dan Info Aplikasi">
          <h2 className="mb-2 text-[11px] font-bold tracking-wider text-[#52667A] uppercase">
            Bantuan, Info &amp; Legal
          </h2>
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-sky-100 bg-white">
            <button
              type="button"
              onClick={() => onOpenHelpTopic('help')}
              className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-sky-50/50"
            >
              <div className="flex items-center gap-3">
                <HelpCircle className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                <span className="text-xs font-semibold text-[#0A2540]">
                  Pusat Bantuan
                </span>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onOpenHelpTopic('feedback')}
              className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-sky-50/50"
            >
              <div className="flex items-center gap-3">
                <MessageSquarePlus
                  className="h-4 w-4 text-[#0099E5]"
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold text-[#0A2540]">
                  Kirim Masukan
                </span>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onOpenHelpTopic('policy')}
              className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-sky-50/50"
            >
              <div className="flex items-center gap-3">
                <Lock className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                <span className="text-xs font-semibold text-[#0A2540]">
                  Kebijakan Privasi &amp; Ketentuan Layanan
                </span>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onOpenHelpTopic('about')}
              className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-sky-50/50"
            >
              <div className="flex items-center gap-3">
                <Info className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                <span className="text-xs font-semibold text-[#0A2540]">
                  Info Aplikasi &amp; Lisensi
                </span>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onOpenHelpTopic('licenses')}
              className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-sky-50/50"
            >
              <div className="flex items-center gap-3">
                <BookOpen className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                <span className="text-xs font-semibold text-[#0A2540]">
                  Lisensi Open-Source
                </span>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

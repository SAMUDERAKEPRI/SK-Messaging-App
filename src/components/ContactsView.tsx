import {
  BookUser,
  CheckCircle2,
  MessageSquare,
  Pencil,
  Phone,
  RotateCcw,
  Search,
  Trash2,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  findFirestoreUserByPhone,
  type FirestoreUserDirectoryEntry,
} from '../services/firestoreChatService';
import type {
  CallType,
  ChatThread,
  ConnectionMode,
  ContactEntry,
  UserProfile,
} from '../types/messaging';
import {
  COUNTRY_CODES,
  isSamePhoneNumber,
  pickAvatarColor,
  sanitizeContactSubtitle,
  validateContactName,
  validatePhoneInput,
} from '../utils/validation';
import { Avatar } from './Avatar';
import type { CallPeerTarget } from './CallsView';

interface ContactsViewProps {
  profile: UserProfile;
  connectionMode: ConnectionMode;
  threads: ChatThread[];
  directoryUsers: FirestoreUserDirectoryEntry[];
  contacts: Record<string, ContactEntry>;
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

const SORTED_COUNTRY_CODES = [...COUNTRY_CODES].sort(
  (a, b) => b.code.length - a.code.length
);

function detectCountryCodeForInput(
  fallbackCountryCode: string,
  rawInput: string
): string {
  const compact = rawInput.trim().replace(/[\s()-]/g, '');
  if (!compact.startsWith('+')) return fallbackCountryCode;
  const matched = SORTED_COUNTRY_CODES.find((item) =>
    compact.startsWith(item.code)
  );
  return matched ? matched.code : fallbackCountryCode;
}

export function ContactsView({
  profile,
  connectionMode,
  threads,
  directoryUsers,
  contacts,
  onSelectThread,
  onSelectContactPeer,
  onAddLocalContactByPhone,
  onSaveContactName,
  onResetContactName,
  onRequestDeleteContact,
  onStartCallWithPeer,
}: ContactsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  // State form Tambah Kontak (berbasis nomor telepon saja)
  const [countryCode, setCountryCode] = useState('+62');
  const [phoneInput, setPhoneInput] = useState('');
  const [nicknameInput, setNicknameInput] = useState('');
  const [isAddingContact, setIsAddingContact] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [addSuccess, setAddSuccess] = useState<string | null>(null);

  // State edit nama kontak inline
  const [editingContactKey, setEditingContactKey] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [editingOriginalName, setEditingOriginalName] = useState<string | undefined>(
    undefined
  );
  const [editingPhone, setEditingPhone] = useState<string | undefined>(undefined);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const resolvedContacts = useMemo<ResolvedContactRow[]>(() => {
    const q = searchQuery.trim().toLowerCase();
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
          'Kontak SMessaging';
        const displayName =
          saved?.nickname?.trim() || peer?.displayName || existingThread?.title || originalName;
        const hasCustomNickname = Boolean(
          saved?.nickname?.trim() && saved.nickname.trim() !== originalName
        );
        const resolvedPhone =
          peer?.phoneNumber || saved?.phoneNumber || undefined;
        const cleanBio = sanitizeContactSubtitle(peer?.bio ?? existingThread?.subtitle);
        const subtitle = hasCustomNickname
          ? resolvedPhone
            ? `${resolvedPhone} · Asli: ${originalName}`
            : `Asli: ${originalName}`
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
        const cleanSubtitle = sanitizeContactSubtitle(thread.subtitle);
        const subtitle = hasCustomNickname
          ? `Asli: ${originalName}`
          : resolvedPhone || cleanSubtitle || thread.lastSeenLabel;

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
        list.push({
          contactKey,
          displayName: saved.nickname,
          originalName: saved.originalName ?? saved.nickname,
          hasCustomNickname: Boolean(
            saved.originalName && saved.nickname !== saved.originalName
          ),
          subtitle: saved.phoneNumber || 'Kontak Lokal',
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
          row.subtitle.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'id-ID'));
  }, [connectionMode, directoryUsers, threads, contacts, profile.id, searchQuery]);

  const resetAddForm = () => {
    setPhoneInput('');
    setNicknameInput('');
    setAddError(null);
  };

  const handleToggleAddForm = () => {
    setAddSuccess(null);
    setAddError(null);
    setShowAddForm((prev) => !prev);
  };

  const handleSubmitAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    setAddSuccess(null);

    const effectiveCode = detectCountryCodeForInput(countryCode, phoneInput);
    const phoneCheck = validatePhoneInput(effectiveCode, phoneInput);
    if (!phoneCheck.valid) {
      setAddError(phoneCheck.error ?? 'Format nomor telepon tidak valid.');
      return;
    }

    let cleanedNickname: string | undefined;
    if (nicknameInput.trim()) {
      const nickCheck = validateContactName(nicknameInput);
      if (!nickCheck.valid) {
        setAddError(nickCheck.error ?? 'Nama panggilan kontak tidak valid.');
        return;
      }
      cleanedNickname = nickCheck.cleaned;
    }

    if (isSamePhoneNumber(phoneCheck.normalized, profile.phoneNumber, effectiveCode)) {
      setAddError('Anda tidak dapat menambahkan nomor telepon akun Anda sendiri.');
      return;
    }

    setIsAddingContact(true);
    try {
      if (connectionMode === 'firebase') {
        const lookup = await findFirestoreUserByPhone(
          phoneCheck.normalized,
          profile.id
        );
        if (lookup.status === 'self') {
          setAddError('Nomor telepon ini terhubung ke akun Anda sendiri.');
          return;
        }
        if (lookup.status === 'not_found') {
          setAddError(
            `Nomor ${phoneCheck.normalized} tidak ditemukan atau belum berstatus aktif di SMessaging.`
          );
          return;
        }

        const targetUser = lookup.user;
        const alreadySaved = Boolean(contacts[targetUser.uid]);
        const finalNickname =
          cleanedNickname ||
          targetUser.displayName?.trim() ||
          targetUser.phoneNumber ||
          phoneCheck.normalized;

        await onSaveContactName(
          targetUser.uid,
          finalNickname,
          targetUser.displayName,
          targetUser.phoneNumber || phoneCheck.normalized
        );

        resetAddForm();
        setShowAddForm(false);
        setAddSuccess(
          alreadySaved
            ? `Kontak "${finalNickname}" diperbarui.`
            : `Kontak "${finalNickname}" (${targetUser.phoneNumber || phoneCheck.normalized}) berhasil ditambahkan.`
        );
      } else {
        await onAddLocalContactByPhone?.(phoneCheck.normalized, cleanedNickname);
        resetAddForm();
        setShowAddForm(false);
        setAddSuccess(
          `Kontak "${cleanedNickname || phoneCheck.normalized}" berhasil ditambahkan.`
        );
      }
    } catch (err) {
      setAddError(
        err instanceof Error
          ? err.message
          : 'Gagal mencari atau menyimpan kontak. Periksa koneksi Anda.'
      );
    } finally {
      setIsAddingContact(false);
    }
  };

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
      setListError(check.error ?? 'Nama kontak tidak valid.');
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
        err instanceof Error ? err.message : 'Gagal memperbarui nama kontak.'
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
        err instanceof Error ? err.message : 'Gagal mengembalikan nama kontak.'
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
    setListError('Akun kontak ini belum aktif atau tidak tersedia untuk obrolan.');
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-white">
      {/* Header Kontak */}
      <div className="flex items-center justify-between gap-2 border-b border-sky-100 px-4 pt-3 pb-2.5">
        <div className="min-w-0">
          <h1 className="font-display truncate text-lg font-extrabold text-[#0A2540]">
            Kontak
          </h1>
          <p className="truncate text-[11px] text-[#52667A]">
            {resolvedContacts.length} kontak tersimpan · tambah via nomor telepon
          </p>
        </div>

        <button
          type="button"
          onClick={handleToggleAddForm}
          aria-expanded={showAddForm}
          className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full bg-[#0099E5] px-3.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#0082C8]"
        >
          {showAddForm ? (
            <>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tutup</span>
            </>
          ) : (
            <>
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tambah Kontak</span>
            </>
          )}
        </button>
      </div>

      {/* Form Tambah Kontak Berbasis Nomor Telepon */}
      {showAddForm && (
        <form
          onSubmit={(e) => void handleSubmitAddContact(e)}
          className="space-y-3 border-b border-sky-100 bg-[#F4FAFF] px-4 py-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#0A2540]">
              Tambah Kontak dengan Nomor Telepon
            </p>
            <span className="text-[10.5px] font-medium text-[#52667A]">
              Khusus akun terdaftar
            </span>
          </div>

          <div>
            <label
              htmlFor="contacts-add-phone"
              className="block text-[11px] font-semibold text-[#0A2540]"
            >
              Nomor Telepon / WhatsApp
            </label>
            <div className="mt-1 flex gap-2">
              <label htmlFor="contacts-add-country-code" className="sr-only">
                Kode negara
              </label>
              <select
                id="contacts-add-country-code"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                disabled={isAddingContact}
                className="min-h-[40px] rounded-xl border border-sky-200 bg-white px-2.5 text-xs font-semibold text-[#0A2540] focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/25"
              >
                {COUNTRY_CODES.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.code}
                  </option>
                ))}
              </select>
              <input
                id="contacts-add-phone"
                type="tel"
                inputMode="tel"
                autoFocus
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="0812 3456 7890"
                disabled={isAddingContact}
                className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-sky-200 bg-white px-3 text-sm text-[#0A2540] placeholder:text-[#52667A]/60 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/25"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="contacts-add-nickname"
              className="block text-[11px] font-semibold text-[#0A2540]"
            >
              Nama Panggilan (Opsional)
            </label>
            <input
              id="contacts-add-nickname"
              type="text"
              maxLength={80}
              value={nicknameInput}
              onChange={(e) => setNicknameInput(e.target.value)}
              placeholder="Kosongkan untuk pakai nama profil akun"
              disabled={isAddingContact}
              className="mt-1 min-h-[38px] w-full rounded-xl border border-sky-200 bg-white px-3 text-xs text-[#0A2540] placeholder:text-[#52667A]/60 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/25"
            />
          </div>

          {addError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
            >
              {addError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isAddingContact}
              onClick={() => {
                resetAddForm();
                setShowAddForm(false);
              }}
              className="min-h-[36px] rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isAddingContact}
              className="btn-sk-primary min-h-[36px] rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-60"
            >
              {isAddingContact ? 'Mencari...' : 'Simpan Kontak'}
            </button>
          </div>
        </form>
      )}

      {/* Notifikasi sukses tambah kontak */}
      {addSuccess && (
        <div
          role="status"
          className="mx-4 mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
        >
          <div className="flex min-w-0 items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span className="truncate font-medium">{addSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setAddSuccess(null)}
            aria-label="Tutup pemberitahuan"
            className="rounded p-0.5 text-emerald-700 hover:bg-emerald-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Bilah Pencarian Kontak Tersimpan */}
      <div className="border-b border-sky-100 px-4 py-2.5">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52667A]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama atau nomor kontak tersimpan..."
            className="min-h-[40px] w-full rounded-full bg-[#F4FAFF] pr-9 pl-10 text-sm text-[#0A2540] ring-1 ring-sky-200/70 placeholder:text-[#52667A]/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/35"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Hapus pencarian kontak"
              className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-sky-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Daftar Kontak Milik Akun Sendiri */}
      <div className="custom-scrollbar flex-1 overflow-y-auto pb-6">
        {listError && (
          <div
            role="alert"
            className="mx-4 my-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          >
            {listError}
          </div>
        )}

        {resolvedContacts.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E0F2FE] text-[#0099E5]">
              <BookUser className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-semibold text-[#0A2540]">
              {searchQuery ? 'Kontak tidak ditemukan' : 'Belum ada kontak tersimpan'}
            </p>
            <p className="mt-1 max-w-xs text-xs text-[#52667A]">
              {searchQuery
                ? 'Coba kata kunci nama atau nomor telepon lain dari kontak Anda.'
                : 'Daftar kontak Anda bersifat privat. Tambahkan kontak menggunakan nomor telepon yang terdaftar di SMessaging.'}
            </p>
            <button
              type="button"
              onClick={() => {
                if (searchQuery) {
                  setSearchQuery('');
                } else {
                  setAddSuccess(null);
                  setAddError(null);
                  setShowAddForm(true);
                }
              }}
              className="btn-sk-primary mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-white"
            >
              {searchQuery ? (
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
                        Edit Nama Kontak ({row.originalName})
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
                            <span>Nama Asli</span>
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
                            Batal
                          </button>
                          <button
                            type="submit"
                            disabled={isSavingEdit}
                            className="btn-sk-primary min-h-[32px] rounded-lg px-3 text-xs font-semibold text-white disabled:opacity-60"
                          >
                            {isSavingEdit ? 'Menyimpan...' : 'Simpan'}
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
                      aria-label={`Kirim pesan ke ${row.displayName}`}
                      title="Kirim Pesan"
                      className="flex h-8 w-8 items-center justify-center rounded-xl text-[#0099E5] transition-colors hover:bg-sky-50"
                    >
                      <MessageSquare className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartCallWithPeer(callTarget, 'audio')}
                      aria-label={`Panggilan suara ke ${row.displayName}`}
                      title="Panggilan Suara"
                      className="flex h-8 w-8 items-center justify-center rounded-xl text-[#0099E5] transition-colors hover:bg-sky-50"
                    >
                      <Phone className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartCallWithPeer(callTarget, 'video')}
                      aria-label={`Panggilan video ke ${row.displayName}`}
                      title="Panggilan Video"
                      className="flex h-8 w-8 items-center justify-center rounded-xl text-[#0099E5] transition-colors hover:bg-sky-50"
                    >
                      <Video className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => beginEditContact(row)}
                      aria-label={`Edit nama kontak ${row.displayName}`}
                      title="Edit Nama Kontak"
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
                      aria-label={`Hapus kontak ${row.displayName}`}
                      title="Hapus Kontak"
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
    </div>
  );
}

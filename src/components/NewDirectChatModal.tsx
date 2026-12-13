import { Check, MessageSquarePlus, Pencil, Plus, Trash2, UserPlus, Users, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import type { FirestoreUserDirectoryEntry } from '../services/firestoreChatService';
import type { ChatThread, ConnectionMode, ContactEntry } from '../types/messaging';
import { isSamePhoneNumber, normalizePhoneNumber } from '../utils/phoneUtils';
import {
  COUNTRY_CODES,
  sanitizeContactSubtitle,
  validateContactName,
  validateGroupTitle,
  validatePhoneInput,
} from '../utils/validation';
import { Avatar } from './Avatar';

interface NewDirectChatModalProps {
  open: boolean;
  connectionMode: ConnectionMode;
  currentUserId: string;
  ownPhoneNumber?: string;
  directoryUsers: FirestoreUserDirectoryEntry[];
  contacts: Record<string, ContactEntry>;
  localPrivateThreads?: ChatThread[];
  onClose: () => void;
  onSelectExistingThread?: (threadId: string) => void;
  onOpenNewContact?: () => void;
  onOpenContactsTab?: () => void;
  onSaveContactName: (
    contactUid: string,
    nickname: string,
    originalName?: string,
    phoneNumber?: string
  ) => Promise<void>;
  onRequestDeleteContact: (
    contactUid: string,
    displayName: string,
    threadId?: string
  ) => void;
  onCreateDirectFirebase: (peerUser: FirestoreUserDirectoryEntry) => Promise<void>;
  onCreateGroupFirebase: (title: string, memberUids: string[]) => Promise<void>;
  onCreateChatLocal: (phoneNumber: string, displayName?: string) => Promise<void>;
  onCreateGroupLocal: (title: string, phones: string[]) => Promise<void>;
}

type ModalMode = 'direct' | 'group';

export function NewDirectChatModal({
  open,
  connectionMode,
  currentUserId,
  ownPhoneNumber,
  directoryUsers,
  contacts,
  localPrivateThreads = [],
  onClose,
  onSelectExistingThread,
  onOpenNewContact,
  onOpenContactsTab,
  onSaveContactName,
  onRequestDeleteContact,
  onCreateDirectFirebase,
  onCreateGroupFirebase,
  onCreateChatLocal,
  onCreateGroupLocal,
}: NewDirectChatModalProps) {
  const { isEnglish, t } = useLanguage();
  const [mode, setMode] = useState<ModalMode>('direct');

  // State Mode Simulasi Lokal
  const [countryCode, setCountryCode] = useState<string>('+62');
  const [phoneInput, setPhoneInput] = useState<string>('');
  const [contactName, setContactName] = useState<string>('');
  const [memberCountryCode, setMemberCountryCode] = useState<string>('+62');
  const [memberPhoneInput, setMemberPhoneInput] = useState<string>('');
  const [memberPhones, setMemberPhones] = useState<string[]>([]);

  // State Edit Kontak Inline
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [editingContactName, setEditingContactName] = useState<string>('');
  const [editingOriginalName, setEditingOriginalName] = useState<string | undefined>(undefined);
  const [editingPhoneNumber, setEditingPhoneNumber] = useState<string | undefined>(undefined);

  // State Bersama & Mode Firebase
  const [groupTitle, setGroupTitle] = useState<string>('');
  const [selectedMemberUids, setSelectedMemberUids] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const phoneRef = useRef<HTMLInputElement | null>(null);
  const groupTitleRef = useRef<HTMLInputElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const isSubmittingRef = useRef(isSubmitting);
  isSubmittingRef.current = isSubmitting;

  const allowedPeerIds = new Set<string>(Object.keys(contacts));
  for (const thread of localPrivateThreads) {
    if (thread.type !== 'private') continue;
    const peerId =
      thread.peerUserId ??
      thread.participantIds?.find((id) => id !== currentUserId);
    if (peerId && peerId !== currentUserId) {
      allowedPeerIds.add(peerId);
    }
  }

  const activeUsers = directoryUsers.filter((u) => u.status === 'active');
  const peerUsers = activeUsers.filter(
    (u) => u.uid !== currentUserId && allowedPeerIds.has(u.uid)
  );
  const selfUser = activeUsers.find((u) => u.uid === currentUserId);

  useEffect(() => {
    if (!open) return;
    setMode('direct');
    setCountryCode('+62');
    setPhoneInput('');
    setContactName('');
    setGroupTitle('');
    setMemberCountryCode('+62');
    setMemberPhoneInput('');
    setMemberPhones([]);
    setSelectedMemberUids([]);
    setEditingContactId(null);
    setEditingContactName('');
    setEditingOriginalName(undefined);
    setEditingPhoneNumber(undefined);
    setIsSubmitting(false);
    setErrorMessage(null);

    const focusTimer = window.setTimeout(() => {
      phoneRef.current?.focus();
    }, 30);

    return () => {
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmittingRef.current) {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (!open) return null;

  const handleSwitchMode = (nextMode: ModalMode) => {
    setMode(nextMode);
    setErrorMessage(null);
    window.setTimeout(() => {
      if (nextMode === 'direct') {
        phoneRef.current?.focus();
      } else {
        groupTitleRef.current?.focus();
      }
    }, 20);
  };

  const handleAddMemberPhone = () => {
    setErrorMessage(null);
    const check = validatePhoneInput(memberCountryCode, memberPhoneInput);
    if (!check.valid) {
      setErrorMessage(
        isEnglish
          ? t.newDirectChat.phoneNumberRequiredError
          : check.error ?? t.newDirectChat.phoneNumberRequiredError
      );
      return;
    }
    const normalizedPhone = normalizePhoneNumber(check.normalized, memberCountryCode) || check.normalized;
    if (ownPhoneNumber && isSamePhoneNumber(normalizedPhone, ownPhoneNumber)) {
      setErrorMessage(
        isEnglish
          ? 'Your own number is automatically the group creator. Add another member number.'
          : 'Nomor Anda otomatis menjadi pembuat grup. Tambahkan nomor anggota lain.'
      );
      return;
    }
    if (memberPhones.some((p) => isSamePhoneNumber(p, normalizedPhone))) {
      setErrorMessage(
        isEnglish
          ? 'That member phone number is already in the list.'
          : 'Nomor HP anggota tersebut sudah masuk dalam daftar.'
      );
      return;
    }
    setMemberPhones((prev) => [...prev, normalizedPhone]);
    setMemberPhoneInput('');
  };

  const handleSelectFirebasePeer = async (peer: FirestoreUserDirectoryEntry) => {
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      await onCreateDirectFirebase(peer);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : t.newDirectChat.startChatError
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitDirectLocal = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const check = validatePhoneInput(countryCode, phoneInput);
    if (!check.valid) {
      setErrorMessage(
        isEnglish
          ? t.newDirectChat.phoneNumberRequiredError
          : check.error ?? t.newDirectChat.phoneNumberRequiredError
      );
      return;
    }

    const normalizedPhone = normalizePhoneNumber(check.normalized, countryCode) || check.normalized;

    if (ownPhoneNumber && isSamePhoneNumber(normalizedPhone, ownPhoneNumber)) {
      setErrorMessage(
        isEnglish
          ? 'Enter a recipient phone number other than your own.'
          : 'Masukkan nomor HP tujuan selain nomor akun Anda sendiri.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await onCreateChatLocal(normalizedPhone, contactName.trim() || undefined);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : t.newDirectChat.startChatError
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const titleCheck = validateGroupTitle(groupTitle);
    if (!titleCheck.valid) {
      setErrorMessage(
        isEnglish
          ? t.newDirectChat.groupTitleError
          : titleCheck.error ?? t.newDirectChat.groupTitleError
      );
      return;
    }

    if (connectionMode === 'firebase') {
      setIsSubmitting(true);
      try {
        await onCreateGroupFirebase(titleCheck.cleaned, selectedMemberUids);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : t.newDirectChat.createGroupError
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const nextMembers = [...memberPhones];
    if (memberPhoneInput.trim()) {
      const pendingCheck = validatePhoneInput(memberCountryCode, memberPhoneInput);
      if (!pendingCheck.valid) {
        setErrorMessage(
          isEnglish
            ? t.newDirectChat.phoneNumberRequiredError
            : pendingCheck.error ?? t.newDirectChat.phoneNumberRequiredError
        );
        return;
      }
      const normalizedPending =
        normalizePhoneNumber(pendingCheck.normalized, memberCountryCode) ||
        pendingCheck.normalized;
      if (ownPhoneNumber && isSamePhoneNumber(normalizedPending, ownPhoneNumber)) {
        setErrorMessage(t.newDirectChat.groupMinMembersError);
        return;
      }
      if (!nextMembers.some((p) => isSamePhoneNumber(p, normalizedPending))) {
        nextMembers.push(normalizedPending);
      }
    }

    if (nextMembers.length === 0) {
      setErrorMessage(t.newDirectChat.groupMinMembersError);
      return;
    }

    setIsSubmitting(true);
    try {
      await onCreateGroupLocal(titleCheck.cleaned, nextMembers);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : t.newDirectChat.createGroupError
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleSelectedUid = (uid: string) => {
    setSelectedMemberUids((prev) =>
      prev.includes(uid) ? prev.filter((item) => item !== uid) : [...prev, uid]
    );
  };

  const beginEditContact = (
    contactKey: string,
    currentDisplayName: string,
    originalName?: string,
    phoneNumber?: string
  ) => {
    setErrorMessage(null);
    setEditingContactId(contactKey);
    setEditingContactName(currentDisplayName);
    setEditingOriginalName(originalName);
    setEditingPhoneNumber(phoneNumber);
  };

  const handleSaveInlineContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingContactId) return;
    setErrorMessage(null);

    const check = validateContactName(editingContactName);
    if (!check.valid) {
      setErrorMessage(
        isEnglish
          ? t.newDirectChat.contactNameRequiredError
          : check.error ?? t.newDirectChat.contactNameRequiredError
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await onSaveContactName(
        editingContactId,
        check.cleaned,
        editingOriginalName,
        editingPhoneNumber
      );
      setEditingContactId(null);
      setEditingContactName('');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : t.newDirectChat.contactNameSaveError
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-chat-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-md rounded-3xl border border-sky-100 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0099E5]/10 text-[#0099E5]">
              {mode === 'group' ? (
                <Users className="h-5 w-5" aria-hidden="true" />
              ) : (
                <MessageSquarePlus className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <h2
                id="new-chat-modal-title"
                className="text-base font-bold text-[#0A2540]"
              >
                {t.newDirectChat.title}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {connectionMode === 'firebase'
                  ? mode === 'group'
                    ? isEnglish
                      ? 'Create a real-time group room on Cloud Firestore.'
                      : 'Buat ruang grup real-time baru di Cloud Firestore.'
                    : isEnglish
                      ? 'Select a saved contact to start chatting immediately.'
                      : 'Pilih pengguna Firebase terdaftar untuk langsung mengobrol.'
                  : mode === 'group'
                    ? isEnglish
                      ? 'Create a new group in Local Simulation mode.'
                      : 'Buat grup baru di mode Simulasi Lokal.'
                    : isEnglish
                      ? 'Enter a recipient phone number in Local Simulation mode.'
                      : 'Masukkan nomor HP tujuan di mode Simulasi Lokal.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label={t.newDirectChat.closeAria}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label={isEnglish ? 'Choose new chat type' : 'Pilih jenis obrolan baru'}
          className="mt-4 grid grid-cols-2 gap-1 rounded-xl border border-sky-100 bg-[#F4FAFF] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'direct'}
            disabled={isSubmitting}
            onClick={() => handleSwitchMode('direct')}
            className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'direct'
                ? 'bg-white text-[#0A2540] shadow-xs'
                : 'text-slate-600 hover:text-[#0A2540]'
            }`}
          >
            {t.newDirectChat.modeDirect}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'group'}
            disabled={isSubmitting}
            onClick={() => handleSwitchMode('group')}
            className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'group'
                ? 'bg-white text-[#0A2540] shadow-xs'
                : 'text-slate-600 hover:text-[#0A2540]'
            }`}
          >
            {t.newDirectChat.modeGroup}
          </button>
        </div>

        {mode === 'direct' ? (
          connectionMode === 'firebase' ? (
            <div className="mt-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-700">
                  {t.newDirectChat.sectionMatched(peerUsers.length)}
                </p>
                {onOpenNewContact && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      onClose();
                      onOpenNewContact();
                    }}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-[#BAE6FD] bg-[#E0F2FE]/80 px-2.5 text-[11px] font-semibold text-[#0A2540] hover:bg-[#E0F2FE]"
                  >
                    <UserPlus className="h-3 w-3 text-[#0099E5]" aria-hidden="true" />
                    <span>{t.newDirectChat.addContactBtn}</span>
                  </button>
                )}
              </div>
              <div className="custom-scrollbar max-h-64 space-y-2 overflow-y-auto pr-1">
                {peerUsers.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-600">
                    <p className="font-semibold text-slate-800">
                      {t.newDirectChat.emptySavedTitle}
                    </p>
                    <p className="mt-1">
                      {isEnglish
                        ? 'Add a contact by phone number first on the New Contact screen, or open Personal Notes below.'
                        : 'Tambahkan kontak terlebih dahulu melalui nomor telepon di layar Kontak baru, atau buka Catatan Pribadi di bawah.'}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      {(onOpenNewContact || onOpenContactsTab) && (
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => {
                            onClose();
                            if (onOpenNewContact) {
                              onOpenNewContact();
                            } else {
                              onOpenContactsTab?.();
                            }
                          }}
                          className="btn-sk-primary min-h-[36px] rounded-xl px-3.5 py-1.5 text-xs font-semibold"
                        >
                          {t.newDirectChat.addContactBtn}
                        </button>
                      )}
                      {selfUser && (
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => void handleSelectFirebasePeer(selfUser)}
                          className="min-h-[36px] rounded-xl border border-sky-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0099E5] hover:bg-sky-50"
                        >
                          {isEnglish ? 'Open Personal Notes' : 'Buka Catatan Pribadi'}
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  peerUsers.map((peer) => {
                    const savedContact = contacts[peer.uid];
                    const displayedName = savedContact?.nickname || peer.displayName;
                    const isEditing = editingContactId === peer.uid;

                    if (isEditing) {
                      return (
                        <form
                          key={peer.uid}
                          onSubmit={(e) => void handleSaveInlineContact(e)}
                          className="space-y-2 rounded-xl border border-[#0099E5]/40 bg-sky-50/40 p-3"
                        >
                          <label
                            htmlFor={`edit-contact-${peer.uid}`}
                            className="block text-[11px] font-semibold text-[#0A2540]"
                          >
                            {t.chatRoom.editContactName} ({peer.displayName})
                          </label>
                          <input
                            id={`edit-contact-${peer.uid}`}
                            type="text"
                            maxLength={80}
                            autoFocus
                            value={editingContactName}
                            onChange={(e) => setEditingContactName(e.target.value)}
                            disabled={isSubmitting}
                            className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#0099E5] focus:outline-none focus:ring-2 focus:ring-[#0099E5]/20"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => setEditingContactId(null)}
                              className="min-h-[32px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              {t.common.cancel}
                            </button>
                            <button
                              type="submit"
                              disabled={isSubmitting}
                              className="btn-sk-primary min-h-[32px] rounded-lg px-3 text-xs font-semibold"
                            >
                              {isSubmitting ? t.common.saving : t.common.save}
                            </button>
                          </div>
                        </form>
                      );
                    }

                    return (
                      <div
                        key={peer.uid}
                        className="flex items-center gap-2 rounded-xl border border-sky-100 bg-white px-3 py-2 transition-colors hover:border-[#0099E5]/40 hover:bg-sky-50/30"
                      >
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => void handleSelectFirebasePeer(peer)}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <Avatar
                            name={displayedName}
                            colorClass={peer.avatarColor}
                            photoUrl={peer.photoURL}
                            size="sm"
                            isOnline={peer.isOnline}
                            showPresence
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-[#0A2540]">
                              {displayedName}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {savedContact?.nickname &&
                              savedContact.nickname !== peer.displayName
                                ? t.contacts.originalNamePrefix(peer.displayName)
                                : peer.phoneNumber ||
                                  sanitizeContactSubtitle(peer.bio) ||
                                  (peer.isOnline ? t.common.online : t.common.offline)}
                            </p>
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() =>
                              beginEditContact(
                                peer.uid,
                                displayedName,
                                peer.displayName,
                                peer.phoneNumber
                              )
                            }
                            aria-label={t.contacts.editActionAria(displayedName)}
                            title={t.chatRoom.editContactName}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-sky-50 hover:text-[#0099E5]"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => {
                              onClose();
                              onRequestDeleteContact(peer.uid, displayedName);
                            }}
                            aria-label={t.newDirectChat.deleteContactAria(displayedName)}
                            title={t.common.delete}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
                >
                  {errorMessage}
                </div>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSubmitting}
                  className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  {t.common.close}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              {localPrivateThreads.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700">
                    {t.newDirectChat.sectionMatched(localPrivateThreads.length)}
                  </p>
                  <div className="custom-scrollbar max-h-44 space-y-1.5 overflow-y-auto pr-1">
                    {localPrivateThreads.map((thread) => {
                      const contactKey = thread.peerUserId ?? thread.id;
                      const isEditing = editingContactId === contactKey;

                      if (isEditing) {
                        return (
                          <form
                            key={thread.id}
                            onSubmit={(e) => void handleSaveInlineContact(e)}
                            className="space-y-2 rounded-xl border border-[#0099E5]/40 bg-sky-50/40 p-2.5"
                          >
                            <input
                              type="text"
                              maxLength={80}
                              autoFocus
                              aria-label={t.chatRoom.editContactName}
                              value={editingContactName}
                              onChange={(e) => setEditingContactName(e.target.value)}
                              disabled={isSubmitting}
                              className="min-h-[36px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#0099E5] focus:outline-none focus:ring-2 focus:ring-[#0099E5]/20"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                disabled={isSubmitting}
                                onClick={() => setEditingContactId(null)}
                                className="min-h-[30px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                {t.common.cancel}
                              </button>
                              <button
                                type="submit"
                                disabled={isSubmitting}
                                className="btn-sk-primary min-h-[30px] rounded-lg px-2.5 text-xs font-semibold"
                              >
                                {t.common.save}
                              </button>
                            </div>
                          </form>
                        );
                      }

                      return (
                        <div
                          key={thread.id}
                          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onSelectExistingThread?.(thread.id);
                              onClose();
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                          >
                            <Avatar
                              name={thread.title}
                              colorClass={thread.avatarColor}
                              size="sm"
                              isOnline={thread.isOnline}
                              showPresence
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold text-slate-900">
                                {thread.title}
                              </p>
                              <p className="truncate text-[11px] text-slate-500">
                                {sanitizeContactSubtitle(thread.subtitle) ?? thread.lastSeenLabel}
                              </p>
                            </div>
                          </button>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                beginEditContact(
                                  contactKey,
                                  thread.title,
                                  thread.originalTitle ?? thread.title,
                                  thread.subtitle?.startsWith('+') ? thread.subtitle : undefined
                                )
                              }
                              aria-label={t.contacts.editActionAria(thread.title)}
                              title={t.chatRoom.editContactName}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-sky-50 hover:text-[#0099E5]"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onRequestDeleteContact(contactKey, thread.title, thread.id);
                              }}
                              aria-label={t.newDirectChat.deleteContactAria(thread.title)}
                              title={t.common.delete}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <form onSubmit={(e) => void handleSubmitDirectLocal(e)} className="space-y-4">
                <div>
                  <label
                    htmlFor="new-chat-phone-input"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {t.newContactModal.phoneLabel}
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <label htmlFor="new-chat-country-code" className="sr-only">
                      {isEnglish ? 'Country code' : 'Kode negara tujuan'}
                    </label>
                    <select
                      id="new-chat-country-code"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      disabled={isSubmitting}
                      className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-[#0099E5] focus:outline-none focus:ring-2 focus:ring-[#0099E5]/20"
                    >
                      {COUNTRY_CODES.map((item) => (
                        <option key={item.code} value={item.code}>
                          {item.code}
                        </option>
                      ))}
                    </select>
                    <input
                      ref={phoneRef}
                      id="new-chat-phone-input"
                      type="tel"
                      inputMode="tel"
                      placeholder="813 7788 9900"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      disabled={isSubmitting}
                      className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0099E5] focus:outline-none focus:ring-2 focus:ring-[#0099E5]/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="new-chat-name-input"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {isEnglish ? 'Contact Name (Optional)' : 'Nama Kontak (Opsional)'}
                  </label>
                  <input
                    id="new-chat-name-input"
                    type="text"
                    maxLength={60}
                    placeholder={isEnglish ? 'Example: Alex Mercer' : 'Contoh: Hendra Wijaya'}
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    disabled={isSubmitting}
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0099E5] focus:outline-none focus:ring-2 focus:ring-[#0099E5]/20"
                  />
                </div>

                {errorMessage && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
                  >
                    {errorMessage}
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={isSubmitting}
                    className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="btn-sk-primary min-h-[40px] rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-60 whitespace-nowrap"
                  >
                    {isSubmitting
                      ? t.common.loading
                      : isEnglish
                        ? 'Start Chat'
                        : 'Mulai Obrolan'}
                  </button>
                </div>
              </form>
            </div>
          )
        ) : (
          <form onSubmit={(e) => void handleSubmitGroup(e)} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="new-group-title-input"
                className="block text-xs font-semibold text-slate-700"
              >
                {t.newDirectChat.groupNameLabel}
              </label>
              <input
                ref={groupTitleRef}
                id="new-group-title-input"
                type="text"
                maxLength={80}
                placeholder={t.newDirectChat.groupNamePlaceholder}
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                disabled={isSubmitting}
                className="mt-1.5 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0099E5] focus:outline-none focus:ring-2 focus:ring-[#0099E5]/20"
              />
            </div>

            {connectionMode === 'firebase' ? (
              <div>
                <p className="block text-xs font-semibold text-slate-700">
                  {t.newDirectChat.groupMembersLabel(selectedMemberUids.length)}
                </p>
                <div className="custom-scrollbar mt-1.5 max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-sky-100 bg-[#F4FAFF] p-2">
                  {peerUsers.length === 0 ? (
                    <p className="p-2 text-xs text-slate-500">
                      {t.newDirectChat.groupNoUsers}
                    </p>
                  ) : (
                    peerUsers.map((peer) => {
                      const selected = selectedMemberUids.includes(peer.uid);
                      return (
                        <button
                          key={peer.uid}
                          type="button"
                          onClick={() => toggleSelectedUid(peer.uid)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                            selected
                              ? 'bg-[#E0F2FE] text-[#0A2540] font-semibold'
                              : 'bg-white text-slate-700 hover:bg-sky-50'
                          }`}
                        >
                          <span className="truncate">
                            {contacts[peer.uid]?.nickname || peer.displayName}
                          </span>
                          {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[#0099E5]" aria-hidden="true" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label
                    htmlFor="new-group-member-phone"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {isEnglish ? 'Member Phone Number' : 'Nomor HP Anggota'}
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <label htmlFor="new-group-country-code" className="sr-only">
                      {isEnglish ? 'Member country code' : 'Kode negara anggota'}
                    </label>
                    <select
                      id="new-group-country-code"
                      value={memberCountryCode}
                      onChange={(e) => setMemberCountryCode(e.target.value)}
                      disabled={isSubmitting}
                      className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-medium text-slate-800 focus:border-[#0099E5] focus:outline-none focus:ring-2 focus:ring-[#0099E5]/20"
                    >
                      {COUNTRY_CODES.map((item) => (
                        <option key={item.code} value={item.code}>
                          {item.code}
                        </option>
                      ))}
                    </select>
                    <input
                      id="new-group-member-phone"
                      type="tel"
                      inputMode="tel"
                      placeholder="812 1122 3344"
                      value={memberPhoneInput}
                      onChange={(e) => setMemberPhoneInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && memberPhoneInput.trim()) {
                          e.preventDefault();
                          handleAddMemberPhone();
                        }
                      }}
                      disabled={isSubmitting}
                      className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0099E5] focus:outline-none focus:ring-2 focus:ring-[#0099E5]/20"
                    />
                    <button
                      type="button"
                      onClick={handleAddMemberPhone}
                      disabled={isSubmitting}
                      aria-label={isEnglish ? 'Add member phone' : 'Tambah nomor anggota'}
                      className="inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl border border-[#0099E5]/30 bg-[#0099E5]/5 px-3 text-xs font-semibold text-[#0099E5] transition-colors hover:bg-[#0099E5]/10 whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.contacts.addButton}</span>
                    </button>
                  </div>
                </div>

                {memberPhones.length > 0 && (
                  <div className="rounded-xl border border-sky-100 bg-[#F4FAFF] p-2.5">
                    <p className="mb-2 text-[11px] font-semibold text-slate-600">
                      {t.manageModal.groupMembersTitle(memberPhones.length)}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {memberPhones.map((phone) => (
                        <span
                          key={phone}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-100 bg-white px-2.5 py-1 text-xs font-medium text-slate-800"
                        >
                          <span>{phone}</span>
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() =>
                              setMemberPhones((prev) => prev.filter((item) => item !== phone))
                            }
                            aria-label={
                              isEnglish
                                ? `Remove member ${phone}`
                                : `Hapus anggota ${phone}`
                            }
                            className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                          >
                            <X className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
              >
                {errorMessage}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-sk-primary min-h-[40px] rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-60 whitespace-nowrap"
              >
                {isSubmitting
                  ? t.newDirectChat.creatingBtn
                  : isEnglish
                    ? 'Create Group'
                    : 'Buat Grup'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

import { Check, Pencil, RotateCcw, Trash2, Users, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ChatThread, ContactEntry, UserAccountStatus } from '../types/messaging';
import { canDeleteGroupThread } from '../utils/messagingLogic';
import {
  sanitizeContactSubtitle,
  validateContactName,
  validateGroupTitle,
} from '../utils/validation';
import { Avatar } from './Avatar';

interface ChatManageModalProps {
  open: boolean;
  thread: ChatThread | null;
  currentUserId: string;
  currentUserStatus?: UserAccountStatus;
  isAdmin: boolean;
  contactEntry?: ContactEntry;
  initialFocus?: 'edit' | 'view';
  onClose: () => void;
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
  onRenameGroup: (threadId: string, nextTitle: string) => Promise<void>;
  onRequestDeleteGroup: (thread: ChatThread) => void;
}

export function ChatManageModal({
  open,
  thread,
  currentUserId,
  currentUserStatus = 'active',
  isAdmin,
  contactEntry,
  initialFocus = 'view',
  onClose,
  onSaveContactName,
  onResetContactName,
  onRequestDeleteContact,
  onRenameGroup,
  onRequestDeleteGroup,
}: ChatManageModalProps) {
  const [nameInput, setNameInput] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open || !thread) return;
    setNameInput(thread.title);
    setErrorMessage(null);
    setSavedNotice(null);
    setIsSaving(false);

    if (initialFocus === 'edit') {
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 30);
      return () => window.clearTimeout(timer);
    }
  }, [open, thread?.id, thread?.title, initialFocus]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, isSaving]);

  if (!open || !thread) return null;

  const isGroup = thread.type === 'group';
  const contactUid = thread.peerUserId ?? thread.id;
  const originalName = thread.originalTitle ?? contactEntry?.originalName;
  const hasCustomNickname = Boolean(contactEntry?.nickname);
  const isSelfNotes = thread.type === 'private' && contactUid === currentUserId;
  const creatorUid = thread.createdBy || thread.ownerId;
  const canDeleteGroup = canDeleteGroupThread(thread, {
    uid: currentUserId,
    role: isAdmin ? 'admin' : 'member',
    status: currentUserStatus,
  });
  const displaySubtitle = isGroup
    ? thread.subtitle
    : sanitizeContactSubtitle(thread.subtitle);

  const handleSubmitName = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSavedNotice(null);

    if (isGroup) {
      const check = validateGroupTitle(nameInput);
      if (!check.valid) {
        setErrorMessage(check.error ?? 'Nama grup tidak valid.');
        return;
      }
      setIsSaving(true);
      try {
        await onRenameGroup(thread.id, check.cleaned);
        setSavedNotice('Nama grup berhasil diperbarui.');
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Gagal mengganti nama grup.'
        );
      } finally {
        setIsSaving(false);
      }
      return;
    }

    const check = validateContactName(nameInput);
    if (!check.valid) {
      setErrorMessage(check.error ?? 'Nama kontak tidak valid.');
      return;
    }

    setIsSaving(true);
    try {
      await onSaveContactName(
        contactUid,
        check.cleaned,
        originalName ?? thread.title,
        thread.subtitle?.startsWith('+') ? thread.subtitle : undefined
      );
      setSavedNotice('Nama kontak berhasil disimpan.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menyimpan nama kontak.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetNickname = async () => {
    setErrorMessage(null);
    setSavedNotice(null);
    setIsSaving(true);
    try {
      await onResetContactName(contactUid);
      setNameInput(originalName ?? thread.title);
      setSavedNotice('Nama kontak dikembalikan ke nama profil asli.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal mengembalikan nama kontak.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="chat-manage-modal-title"
      onClick={() => {
        if (!isSaving) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-3xl border border-sky-100 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-sky-100 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar
              name={thread.title}
              colorClass={thread.avatarColor}
              size="md"
              isOnline={thread.isOnline}
              showPresence={!isGroup}
            />
            <div className="min-w-0">
              <h2
                id="chat-manage-modal-title"
                className="truncate text-base font-bold text-[#0A2540]"
              >
                {isGroup ? 'Pengaturan Grup' : 'Info & Pengaturan Kontak'}
              </h2>
              <p className="truncate text-xs text-slate-500">
                {isGroup
                  ? `${thread.participantCount ?? thread.members?.length ?? 1} anggota`
                  : thread.lastSeenLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Tutup pengaturan obrolan"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="custom-scrollbar max-h-[75dvh] space-y-5 overflow-y-auto px-5 py-4">
          {!isGroup && originalName && originalName !== thread.title && (
            <div className="rounded-xl border border-sky-100 bg-sky-50/70 px-3.5 py-2.5 text-xs text-slate-700">
              <span className="font-semibold text-[#0A2540]">Nama profil asli:</span>{' '}
              <span>{originalName}</span>
            </div>
          )}

          {displaySubtitle && (
            <div className="rounded-xl border border-sky-100 bg-[#F4FAFF] px-3.5 py-2.5 text-xs text-slate-600">
              {displaySubtitle}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmitName(e)} className="space-y-3">
            <label
              htmlFor="manage-chat-name-input"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
            >
              <Pencil className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
              <span>{isGroup ? 'Ganti Nama Grup' : 'Edit Nama Kontak'}</span>
            </label>
            <input
              ref={inputRef}
              id="manage-chat-name-input"
              type="text"
              maxLength={80}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              disabled={isSaving}
              placeholder={
                isGroup ? 'Masukkan nama grup baru' : 'Masukkan nama panggilan kontak'
              }
              className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0099E5] focus:outline-none focus:ring-2 focus:ring-[#0099E5]/20"
            />
            <p className="text-[11px] text-slate-500">
              {isGroup
                ? 'Perubahan nama grup langsung terlihat oleh seluruh anggota grup.'
                : 'Nama kontak ini hanya tersimpan untuk daftar kontak dan obrolan Anda tanpa mengubah profil asli lawan bicara.'}
            </p>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800"
              >
                {errorMessage}
              </div>
            )}

            {savedNotice && (
              <div
                role="status"
                className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800"
              >
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{savedNotice}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="submit"
                disabled={isSaving}
                className="btn-sk-primary min-h-[38px] rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60"
              >
                {isSaving
                  ? 'Menyimpan...'
                  : isGroup
                    ? 'Simpan Nama Grup'
                    : 'Simpan Nama Kontak'}
              </button>

              {!isGroup && hasCustomNickname && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleResetNickname()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Gunakan Nama Asli</span>
                </button>
              )}
            </div>
          </form>

          {isGroup && thread.members && thread.members.length > 0 && (
            <div className="space-y-2 border-t border-slate-100 pt-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Users className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                <span>Anggota Grup ({thread.members.length})</span>
              </div>
              <ul className="custom-scrollbar max-h-40 space-y-1.5 overflow-y-auto pr-1">
                {thread.members.map((member) => (
                  <li
                    key={member.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-sky-100 bg-[#F4FAFF]/70 px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar
                        name={member.displayName}
                        colorClass={member.avatarColor ?? 'bg-slate-600 text-white'}
                        size="sm"
                        isOnline={member.isOnline}
                        showPresence={typeof member.isOnline === 'boolean'}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#0A2540]">
                          {member.displayName}
                          {member.id === currentUserId ? ' (Anda)' : ''}
                        </p>
                        {member.phoneNumber && (
                          <p className="truncate text-[11px] text-slate-500">
                            {member.phoneNumber}
                          </p>
                        )}
                      </div>
                    </div>
                    {creatorUid && member.id === creatorUid && (
                      <span className="shrink-0 rounded-md bg-[#E0F2FE] px-2 py-0.5 text-[10px] font-semibold text-[#0A2540]">
                        Pembuat
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {((isGroup && canDeleteGroup) || (!isGroup && !isSelfNotes)) && (
            <div className="border-t border-slate-100 pt-4">
              {isGroup ? (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => {
                    onClose();
                    onRequestDeleteGroup(thread);
                  }}
                  className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Hapus Grup</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => {
                    onClose();
                    onRequestDeleteContact(contactUid, thread.title, thread.id);
                  }}
                  className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Hapus Kontak & Obrolan</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import {
  ArrowLeft,
  AtSign,
  Phone,
  RefreshCw,
  User,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { findFirestoreUserByPhone } from '../services/firestoreChatService';
import type {
  ConnectionMode,
  ContactEntry,
  UserProfile,
} from '../types/messaging';
import {
  COUNTRY_CODES,
  combineContactFullName,
  detectCountryCodeForPhoneInput,
  isSamePhoneNumber,
  validateContactName,
  validatePhoneInput,
} from '../utils/validation';

const CONTACT_ALIAS_STORAGE_PREFIX = 'smessaging_contact_aliases_v1_';
const SYNC_PHONE_PREF_PREFIX = 'smessaging_sync_phone_contacts_v1_';

export function loadContactAliasMap(uid: string): Record<string, string> {
  if (typeof window === 'undefined' || !uid) return {};
  try {
    const raw = window.localStorage.getItem(`${CONTACT_ALIAS_STORAGE_PREFIX}${uid}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v.trim()) {
        out[k] = v.trim();
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveContactAlias(
  uid: string,
  contactUid: string,
  alias?: string
): void {
  if (typeof window === 'undefined' || !uid || !contactUid) return;
  try {
    const current = loadContactAliasMap(uid);
    const cleaned = alias?.trim().slice(0, 40);
    if (cleaned) {
      current[contactUid] = cleaned;
    } else {
      delete current[contactUid];
    }
    window.localStorage.setItem(
      `${CONTACT_ALIAS_STORAGE_PREFIX}${uid}`,
      JSON.stringify(current)
    );
  } catch {
    // Abaikan jika localStorage tidak tersedia.
  }
}

function loadSyncToPhonePreference(uid: string): boolean {
  if (typeof window === 'undefined' || !uid) return true;
  try {
    const raw = window.localStorage.getItem(`${SYNC_PHONE_PREF_PREFIX}${uid}`);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

function saveSyncToPhonePreference(uid: string, enabled: boolean): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(
      `${SYNC_PHONE_PREF_PREFIX}${uid}`,
      enabled ? 'true' : 'false'
    );
  } catch {
    // Abaikan jika localStorage tidak tersedia.
  }
}

interface NewContactModalProps {
  open: boolean;
  profile: UserProfile;
  connectionMode: ConnectionMode;
  contacts: Record<string, ContactEntry>;
  onClose: () => void;
  onSaveContactName: (
    contactUid: string,
    nickname: string,
    originalName?: string,
    phoneNumber?: string
  ) => Promise<void>;
  onAddLocalContactByPhone?: (
    phoneNumber: string,
    nickname?: string
  ) => Promise<string | void>;
  onContactSaved?: (message: string) => void;
}

export function NewContactModal({
  open,
  profile,
  connectionMode,
  contacts,
  onClose,
  onSaveContactName,
  onAddLocalContactByPhone,
  onContactSaved,
}: NewContactModalProps) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [countryCode, setCountryCode] = useState('+62');
  const [phoneInput, setPhoneInput] = useState('');
  const [syncToPhone, setSyncToPhone] = useState(() =>
    loadSyncToPhonePreference(profile.id)
  );
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const firstNameRef = useRef<HTMLInputElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const isSavingRef = useRef(isSaving);
  isSavingRef.current = isSaving;

  useEffect(() => {
    if (!open) return;
    setFirstName('');
    setLastName('');
    setUsername('');
    setCountryCode('+62');
    setPhoneInput('');
    setSyncToPhone(loadSyncToPhonePreference(profile.id));
    setIsSaving(false);
    setErrorMessage(null);

    const timer = window.setTimeout(() => {
      firstNameRef.current?.focus();
    }, 30);

    return () => {
      window.clearTimeout(timer);
    };
  }, [open, profile.id]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSavingRef.current) {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (!open) return null;

  const canSubmit = phoneInput.trim().length > 0 && !isSaving;

  const handleToggleSync = () => {
    const next = !syncToPhone;
    setSyncToPhone(next);
    saveSyncToPhonePreference(profile.id, next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneInput.trim() || isSaving) return;

    setErrorMessage(null);
    const effectiveCode = detectCountryCodeForPhoneInput(countryCode, phoneInput);
    const phoneCheck = validatePhoneInput(effectiveCode, phoneInput);
    if (!phoneCheck.valid) {
      setErrorMessage(phoneCheck.error ?? 'Format nomor telepon tidak valid.');
      return;
    }

    if (isSamePhoneNumber(phoneCheck.normalized, profile.phoneNumber, effectiveCode)) {
      setErrorMessage('Anda tidak dapat menambahkan nomor telepon akun Anda sendiri.');
      return;
    }

    const combinedName = combineContactFullName(firstName, lastName);
    if (combinedName) {
      const nameCheck = validateContactName(combinedName);
      if (!nameCheck.valid) {
        setErrorMessage(nameCheck.error ?? 'Nama kontak tidak valid.');
        return;
      }
    }

    const cleanedUsername = username.trim().replace(/\s+/g, '').slice(0, 40);
    const fallbackAlias = cleanedUsername.replace(/^@+/, '');

    setIsSaving(true);
    saveSyncToPhonePreference(profile.id, syncToPhone);

    try {
      if (connectionMode === 'firebase') {
        const lookup = await findFirestoreUserByPhone(
          phoneCheck.normalized,
          profile.id
        );
        if (lookup.status === 'self') {
          setErrorMessage('Nomor telepon ini terhubung ke akun Anda sendiri.');
          return;
        }
        if (lookup.status === 'not_found') {
          setErrorMessage(
            `Nomor ${phoneCheck.normalized} belum terdaftar atau belum berstatus aktif di SMessaging.`
          );
          return;
        }

        const targetUser = lookup.user;
        const alreadySaved = Boolean(contacts[targetUser.uid]);
        const finalNickname =
          combinedName ||
          fallbackAlias ||
          targetUser.displayName?.trim() ||
          targetUser.phoneNumber ||
          phoneCheck.normalized;

        await onSaveContactName(
          targetUser.uid,
          finalNickname,
          targetUser.displayName,
          targetUser.phoneNumber || phoneCheck.normalized
        );

        saveContactAlias(profile.id, targetUser.uid, cleanedUsername);

        onContactSaved?.(
          alreadySaved
            ? `Kontak "${finalNickname}" diperbarui.`
            : `Kontak "${finalNickname}" (${targetUser.phoneNumber || phoneCheck.normalized}) berhasil ditambahkan.`
        );
        onClose();
      } else {
        const finalNickname =
          combinedName || fallbackAlias || phoneCheck.normalized;
        const createdKey = await onAddLocalContactByPhone?.(
          phoneCheck.normalized,
          finalNickname
        );
        if (typeof createdKey === 'string' && createdKey) {
          saveContactAlias(profile.id, createdKey, cleanedUsername);
        }
        onContactSaved?.(
          `Kontak "${finalNickname}" (${phoneCheck.normalized}) berhasil ditambahkan.`
        );
        onClose();
      }
    } catch (err) {
      let message =
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan kontak. Periksa koneksi Anda lalu coba lagi.';
      if (message.startsWith('{')) {
        try {
          const parsed = JSON.parse(message) as { error?: string };
          if (typeof parsed.error === 'string' && parsed.error.trim()) {
            message = parsed.error;
          }
        } catch {
          // Gunakan pesan asli bila bukan JSON valid.
        }
      }
      const lower = message.toLowerCase();
      if (
        lower.includes('permission') ||
        lower.includes('insufficient permissions')
      ) {
        message =
          'Izin akses Firestore ditolak. Pastikan akun Anda aktif dan terhubung ke Firebase.';
      } else if (
        lower.includes('unavailable') ||
        lower.includes('offline') ||
        lower.includes('could not reach')
      ) {
        message =
          'Tidak dapat terhubung ke server Firebase. Periksa koneksi internet Anda lalu coba lagi.';
      } else if (lower.includes('failed-precondition')) {
        message =
          'Indeks pencarian Firestore sedang disiapkan. Silakan coba lagi beberapa saat.';
      }
      setErrorMessage(message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-contact-screen-title"
      onClick={() => {
        if (!isSaving) onClose();
      }}
      className="fixed inset-0 z-50 flex flex-col bg-white md:items-center md:justify-center md:bg-[#071D36]/55 md:p-4 md:backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full flex-col bg-white md:h-auto md:max-h-[90dvh] md:max-w-md md:overflow-hidden md:rounded-3xl md:border md:border-sky-100 md:shadow-2xl"
      >
        {/* Header: Tombol Kembali (<-) + Judul "Kontak baru" */}
        <header className="flex shrink-0 items-center gap-2 border-b border-sky-100 bg-white px-3 py-3">
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label="Kembali ke daftar kontak"
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#0A2540] transition-colors hover:bg-sky-50 disabled:opacity-50"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <h2
              id="new-contact-screen-title"
              className="font-display truncate text-base font-extrabold text-[#0A2540]"
            >
              Kontak baru
            </h2>
            <p className="truncate text-[11px] text-[#52667A]">
              Simpan kontak SMessaging melalui nomor telepon terdaftar
            </p>
          </div>
        </header>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="custom-scrollbar flex-1 space-y-5 overflow-y-auto px-4 py-5">
            {/* Baris Nama depan & Nama belakang */}
            <div className="flex items-start gap-3.5">
              <span
                className="flex h-10 w-8 shrink-0 items-center justify-center text-[#52667A]"
                aria-hidden="true"
              >
                <User className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1 space-y-3">
                <div>
                  <label
                    htmlFor="new-contact-first-name"
                    className="block text-[11px] font-semibold text-[#52667A]"
                  >
                    Nama depan
                  </label>
                  <input
                    ref={firstNameRef}
                    id="new-contact-first-name"
                    type="text"
                    maxLength={40}
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Nama depan"
                    disabled={isSaving}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-sky-200 bg-[#F4FAFF]/50 px-3.5 text-sm text-[#0A2540] placeholder:text-[#52667A]/55 focus:border-[#0099E5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0099E5]/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-contact-last-name"
                    className="block text-[11px] font-semibold text-[#52667A]"
                  >
                    Nama belakang
                  </label>
                  <input
                    id="new-contact-last-name"
                    type="text"
                    maxLength={40}
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Nama belakang"
                    disabled={isSaving}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-sky-200 bg-[#F4FAFF]/50 px-3.5 text-sm text-[#0A2540] placeholder:text-[#52667A]/55 focus:border-[#0099E5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0099E5]/20"
                  />
                </div>
              </div>
            </div>

            {/* Baris Nama pengguna (opsional / catatan alias) */}
            <div className="flex items-start gap-3.5">
              <span
                className="flex h-10 w-8 shrink-0 items-center justify-center text-[#52667A]"
                aria-hidden="true"
              >
                <AtSign className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <label
                  htmlFor="new-contact-username"
                  className="block text-[11px] font-semibold text-[#52667A]"
                >
                  Nama pengguna (opsional)
                </label>
                <input
                  id="new-contact-username"
                  type="text"
                  maxLength={40}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Nama pengguna / catatan alias"
                  disabled={isSaving}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-sky-200 bg-[#F4FAFF]/50 px-3.5 text-sm text-[#0A2540] placeholder:text-[#52667A]/55 focus:border-[#0099E5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0099E5]/20"
                />
                <p className="mt-1 text-[11px] text-[#52667A]">
                  Jika nama depan/belakang kosong, sistem memakai nama profil akun terdaftar atau nomor telepon.
                </p>
              </div>
            </div>

            {/* Baris Negara (ID +62) berdampingan dengan Telepon */}
            <div className="flex items-start gap-3.5">
              <span
                className="flex h-10 w-8 shrink-0 items-center justify-center text-[#52667A]"
                aria-hidden="true"
              >
                <Phone className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex gap-2">
                  <div className="w-[104px] shrink-0">
                    <label
                      htmlFor="new-contact-country"
                      className="block text-[11px] font-semibold text-[#52667A]"
                    >
                      Negara
                    </label>
                    <select
                      id="new-contact-country"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      disabled={isSaving}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-sky-200 bg-[#F4FAFF]/70 px-2.5 text-sm font-semibold text-[#0A2540] focus:border-[#0099E5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0099E5]/20"
                    >
                      {COUNTRY_CODES.map((item) => (
                        <option key={item.code} value={item.code}>
                          {item.short} {item.code}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="min-w-0 flex-1">
                    <label
                      htmlFor="new-contact-phone"
                      className="block text-[11px] font-semibold text-[#52667A]"
                    >
                      Telepon
                    </label>
                    <input
                      id="new-contact-phone"
                      type="tel"
                      inputMode="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="0812 3456 7890"
                      disabled={isSaving}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-sky-200 bg-[#F4FAFF]/50 px-3.5 text-sm text-[#0A2540] placeholder:text-[#52667A]/55 focus:border-[#0099E5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0099E5]/20"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Toggle Sinkronkan kontak ke telepon */}
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-sky-100 bg-[#F4FAFF]/70 px-3.5 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <RefreshCw
                  className="h-4.5 w-4.5 shrink-0 text-[#0099E5]"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <span
                    id="sync-phone-contacts-label"
                    className="block text-sm font-semibold text-[#0A2540]"
                  >
                    Sinkronkan kontak ke telepon
                  </span>
                  <span className="block text-[11px] text-[#52667A]">
                    Sinkronisasi daftar kontak lokal &amp; akun SMessaging
                  </span>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={syncToPhone}
                aria-labelledby="sync-phone-contacts-label"
                disabled={isSaving}
                onClick={handleToggleSync}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#0099E5]/35 ${
                  syncToPhone ? 'bg-[#0099E5]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                    syncToPhone ? 'translate-x-5.5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
              >
                {errorMessage}
              </div>
            )}
          </div>

          {/* Tombol Simpan di bagian bawah */}
          <div className="shrink-0 border-t border-sky-100 bg-white px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
            <button
              type="submit"
              disabled={!canSubmit}
              className={`min-h-[44px] w-full rounded-full px-5 text-sm font-bold transition-colors ${
                canSubmit
                  ? 'btn-sk-primary text-white shadow-md shadow-sky-500/20'
                  : 'cursor-not-allowed bg-slate-200 text-slate-400'
              }`}
            >
              {isSaving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

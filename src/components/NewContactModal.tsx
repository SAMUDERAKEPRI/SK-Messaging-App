import {
  ArrowLeft,
  AtSign,
  CheckCircle2,
  Loader2,
  Phone,
  RefreshCw,
  User,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  findFirestoreUserByPhone,
  type FirestoreUserDirectoryEntry,
} from '../services/firestoreChatService';
import type { PhoneContactsSyncResult } from '../services/phoneContactsService';
import type {
  ConnectionMode,
  ContactEntry,
  UserProfile,
} from '../types/messaging';
import {
  isSamePhoneNumber as isSameNormalizedPhone,
  isValidNormalizedPhone,
  normalizePhoneNumber,
} from '../utils/phoneUtils';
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
  directoryUsers?: FirestoreUserDirectoryEntry[];
  contacts: Record<string, ContactEntry>;
  isSyncingPhoneContacts?: boolean;
  onSyncPhoneContacts?: () => Promise<PhoneContactsSyncResult>;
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
  directoryUsers = [],
  contacts,
  isSyncingPhoneContacts = false,
  onSyncPhoneContacts,
  onClose,
  onSaveContactName,
  onAddLocalContactByPhone,
  onContactSaved,
}: NewContactModalProps) {
  const { isEnglish, t } = useLanguage();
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
  const [syncModalStatus, setSyncModalStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [phoneLookupPreview, setPhoneLookupPreview] = useState<
    | { state: 'idle' }
    | { state: 'checking'; normalized: string }
    | { state: 'self'; normalized: string }
    | { state: 'found'; normalized: string; user: FirestoreUserDirectoryEntry }
    | { state: 'not_found'; normalized: string }
  >({ state: 'idle' });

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
    setSyncModalStatus(null);
    setPhoneLookupPreview({ state: 'idle' });

    const timer = window.setTimeout(() => {
      firstNameRef.current?.focus();
    }, 30);

    return () => {
      window.clearTimeout(timer);
    };
  }, [open, profile.id]);

  useEffect(() => {
    if (!open || connectionMode !== 'firebase') {
      setPhoneLookupPreview({ state: 'idle' });
      return;
    }

    const trimmed = phoneInput.trim();
    if (!trimmed) {
      setPhoneLookupPreview({ state: 'idle' });
      return;
    }

    const effectiveCode = detectCountryCodeForPhoneInput(countryCode, trimmed);
    const normalized = normalizePhoneNumber(trimmed, effectiveCode);
    if (!isValidNormalizedPhone(normalized) || normalized.length < 10) {
      setPhoneLookupPreview({ state: 'idle' });
      return;
    }

    const ownPhone = profile.phoneNormalized || profile.phoneNumber;
    if (ownPhone && isSameNormalizedPhone(normalized, ownPhone, effectiveCode)) {
      setPhoneLookupPreview({ state: 'self', normalized });
      return;
    }

    const dirMatch = directoryUsers.find(
      (u) =>
        u.status === 'active' &&
        u.uid !== profile.id &&
        isSameNormalizedPhone(u.phoneNormalized || u.phoneNumber, normalized, effectiveCode)
    );
    if (dirMatch) {
      setPhoneLookupPreview({ state: 'found', normalized, user: dirMatch });
      return;
    }

    let cancelled = false;
    setPhoneLookupPreview({ state: 'checking', normalized });
    const timer = window.setTimeout(() => {
      void findFirestoreUserByPhone(normalized, profile.id)
        .then((res) => {
          if (cancelled) return;
          if (res.status === 'self') {
            setPhoneLookupPreview({ state: 'self', normalized });
          } else if (res.status === 'found') {
            setPhoneLookupPreview({ state: 'found', normalized, user: res.user });
          } else {
            setPhoneLookupPreview({ state: 'not_found', normalized });
          }
        })
        .catch(() => {
          if (!cancelled) setPhoneLookupPreview({ state: 'idle' });
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    open,
    connectionMode,
    phoneInput,
    countryCode,
    directoryUsers,
    profile.id,
    profile.phoneNumber,
    profile.phoneNormalized,
  ]);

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
      setErrorMessage(
        isEnglish
          ? t.newContactModal.phoneRequiredError
          : phoneCheck.error ?? t.newContactModal.phoneRequiredError
      );
      return;
    }

    const normalizedTargetPhone =
      normalizePhoneNumber(phoneCheck.normalized, effectiveCode) || phoneCheck.normalized;

    if (
      isSameNormalizedPhone(
        normalizedTargetPhone,
        profile.phoneNormalized || profile.phoneNumber,
        effectiveCode
      ) ||
      isSamePhoneNumber(normalizedTargetPhone, profile.phoneNumber, effectiveCode)
    ) {
      setErrorMessage(
        isEnglish
          ? 'You cannot add your own account phone number.'
          : 'Anda tidak dapat menambahkan nomor telepon akun Anda sendiri.'
      );
      return;
    }

    const combinedName = combineContactFullName(firstName, lastName);
    if (combinedName) {
      const nameCheck = validateContactName(combinedName);
      if (!nameCheck.valid) {
        setErrorMessage(
          isEnglish
            ? t.contacts.nameRequired
            : nameCheck.error ?? 'Nama kontak tidak valid.'
        );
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
          normalizedTargetPhone,
          profile.id
        );
        if (lookup.status === 'self') {
          setErrorMessage(
            isEnglish
              ? 'This phone number is linked to your own account.'
              : 'Nomor telepon ini terhubung ke akun Anda sendiri.'
          );
          return;
        }
        if (lookup.status === 'not_found') {
          setErrorMessage(
            isEnglish
              ? `Number ${normalizedTargetPhone} is not registered or active on SMessaging yet.`
              : `Nomor ${normalizedTargetPhone} belum terdaftar atau belum berstatus aktif di SMessaging.`
          );
          return;
        }

        const targetUser = lookup.user;
        const alreadySaved = Boolean(contacts[targetUser.uid]);
        const finalNickname =
          combinedName ||
          fallbackAlias ||
          targetUser.displayName?.trim() ||
          targetUser.phoneNormalized ||
          targetUser.phoneNumber ||
          normalizedTargetPhone;

        await onSaveContactName(
          targetUser.uid,
          finalNickname,
          targetUser.displayName,
          targetUser.phoneNormalized || targetUser.phoneNumber || normalizedTargetPhone
        );

        saveContactAlias(profile.id, targetUser.uid, cleanedUsername);

        onContactSaved?.(
          alreadySaved
            ? isEnglish
              ? `Contact "${finalNickname}" updated.`
              : `Kontak "${finalNickname}" diperbarui.`
            : isEnglish
              ? `Contact "${finalNickname}" (${targetUser.phoneNormalized || targetUser.phoneNumber || normalizedTargetPhone}) added.`
              : `Kontak "${finalNickname}" (${targetUser.phoneNormalized || targetUser.phoneNumber || normalizedTargetPhone}) berhasil ditambahkan.`
        );
        onClose();
      } else {
        const finalNickname =
          combinedName || fallbackAlias || normalizedTargetPhone;
        const createdKey = await onAddLocalContactByPhone?.(
          normalizedTargetPhone,
          finalNickname
        );
        if (typeof createdKey === 'string' && createdKey) {
          saveContactAlias(profile.id, createdKey, cleanedUsername);
        }
        onContactSaved?.(
          isEnglish
            ? `Contact "${finalNickname}" (${normalizedTargetPhone}) added.`
            : `Kontak "${finalNickname}" (${normalizedTargetPhone}) berhasil ditambahkan.`
        );
        onClose();
      }
    } catch (err) {
      let message =
        err instanceof Error
          ? err.message
          : isEnglish
            ? 'Failed to save contact. Check your connection and try again.'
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
        message = isEnglish
          ? 'Firestore access denied. Make sure your account is active and connected to Firebase.'
          : 'Izin akses Firestore ditolak. Pastikan akun Anda aktif dan terhubung ke Firebase.';
      } else if (
        lower.includes('unavailable') ||
        lower.includes('offline') ||
        lower.includes('could not reach')
      ) {
        message = isEnglish
          ? 'Unable to reach Firebase server. Please check your internet connection and try again.'
          : 'Tidak dapat terhubung ke server Firebase. Periksa koneksi internet Anda lalu coba lagi.';
      } else if (lower.includes('failed-precondition')) {
        message = isEnglish
          ? 'Firestore search index is still being prepared. Please try again shortly.'
          : 'Indeks pencarian Firestore sedang disiapkan. Silakan coba lagi beberapa saat.';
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
            aria-label={t.newContactModal.closeAria}
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#0A2540] transition-colors hover:bg-sky-50 disabled:opacity-50"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <h2
              id="new-contact-screen-title"
              className="font-display truncate text-base font-extrabold text-[#0A2540]"
            >
              {isEnglish ? 'New contact' : 'Kontak baru'}
            </h2>
            <p className="truncate text-[11px] text-[#52667A]">
              {isEnglish
                ? 'Save an SMessaging contact using a registered phone number'
                : 'Simpan kontak SMessaging melalui nomor telepon terdaftar'}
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
                    {isEnglish ? 'First name' : 'Nama depan'}
                  </label>
                  <input
                    ref={firstNameRef}
                    id="new-contact-first-name"
                    type="text"
                    maxLength={40}
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder={isEnglish ? 'First name' : 'Nama depan'}
                    disabled={isSaving}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-sky-200 bg-[#F4FAFF]/50 px-3.5 text-sm text-[#0A2540] placeholder:text-[#52667A]/55 focus:border-[#0099E5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0099E5]/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-contact-last-name"
                    className="block text-[11px] font-semibold text-[#52667A]"
                  >
                    {isEnglish ? 'Last name' : 'Nama belakang'}
                  </label>
                  <input
                    id="new-contact-last-name"
                    type="text"
                    maxLength={40}
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder={isEnglish ? 'Last name' : 'Nama belakang'}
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
                  {isEnglish ? 'Username / alias (optional)' : 'Nama pengguna (opsional)'}
                </label>
                <input
                  id="new-contact-username"
                  type="text"
                  maxLength={40}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={
                    isEnglish
                      ? 'Username / alias note'
                      : 'Nama pengguna / catatan alias'
                  }
                  disabled={isSaving}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-sky-200 bg-[#F4FAFF]/50 px-3.5 text-sm text-[#0A2540] placeholder:text-[#52667A]/55 focus:border-[#0099E5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0099E5]/20"
                />
                <p className="mt-1 text-[11px] text-[#52667A]">
                  {isEnglish
                    ? 'If first/last name is left blank, the registered profile name or phone number will be used.'
                    : 'Jika nama depan/belakang kosong, sistem memakai nama profil akun terdaftar atau nomor telepon.'}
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
                      {isEnglish ? 'Country' : 'Negara'}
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
                      {isEnglish ? 'Phone' : 'Telepon'}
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

                {phoneLookupPreview.state !== 'idle' && (
                  <div className="mt-2 rounded-xl border border-sky-100 bg-[#F4FAFF]/80 px-3 py-2 text-xs">
                    {phoneLookupPreview.state === 'checking' && (
                      <div className="flex items-center gap-2 text-[#52667A]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0099E5]" aria-hidden="true" />
                        <span>
                          {isEnglish
                            ? `Checking ${phoneLookupPreview.normalized} on SMessaging...`
                            : `Memeriksa ${phoneLookupPreview.normalized} di SMessaging...`}
                        </span>
                      </div>
                    )}
                    {phoneLookupPreview.state === 'found' && (
                      <div className="flex items-center justify-between gap-2 text-emerald-800">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                          <span className="truncate font-semibold">
                            {isEnglish ? 'Registered' : 'Terdaftar'}:{' '}
                            {phoneLookupPreview.user.displayName} (
                            {phoneLookupPreview.normalized})
                          </span>
                        </div>
                      </div>
                    )}
                    {phoneLookupPreview.state === 'self' && (
                      <p className="font-medium text-amber-800">
                        {isEnglish
                          ? `Number ${phoneLookupPreview.normalized} is linked to your own account.`
                          : `Nomor ${phoneLookupPreview.normalized} terhubung ke akun Anda sendiri.`}
                      </p>
                    )}
                    {phoneLookupPreview.state === 'not_found' && (
                      <p className="text-[#52667A]">
                        {isEnglish
                          ? `Number ${phoneLookupPreview.normalized} is not an active SMessaging user yet.`
                          : `Nomor ${phoneLookupPreview.normalized} belum terdaftar aktif di SMessaging.`}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Toggle & Tombol Sinkronkan Kontak HP */}
            <div className="space-y-2.5 rounded-2xl border border-sky-100 bg-[#F4FAFF]/70 px-3.5 py-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <RefreshCw
                    className={`h-4.5 w-4.5 shrink-0 text-[#0099E5] ${
                      isSyncingPhoneContacts ? 'animate-spin' : ''
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <span
                      id="sync-phone-contacts-label"
                      className="block text-sm font-semibold text-[#0A2540]"
                    >
                      {isEnglish
                        ? 'Sync contacts to phone'
                        : 'Sinkronkan kontak ke telepon'}
                    </span>
                    <span className="block text-[11px] text-[#52667A]">
                      {isEnglish
                        ? 'Auto-sync phone address book contacts on Android APK'
                        : 'Sinkronisasi otomatis kontak buku telepon HP di Android APK'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={syncToPhone}
                  aria-labelledby="sync-phone-contacts-label"
                  disabled={isSaving || isSyncingPhoneContacts}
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

              {onSyncPhoneContacts && (
                <button
                  type="button"
                  disabled={isSaving || isSyncingPhoneContacts}
                  onClick={() => {
                    setErrorMessage(null);
                    void onSyncPhoneContacts().then((res) => {
                      setSyncModalStatus({ ok: res.ok, message: res.message });
                    });
                  }}
                  className="inline-flex min-h-[36px] w-full items-center justify-center gap-2 rounded-xl border border-sky-200 bg-white px-3 text-xs font-semibold text-[#0088CC] transition-colors hover:bg-sky-50 disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isSyncingPhoneContacts ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>
                    {isSyncingPhoneContacts
                      ? isEnglish
                        ? 'Syncing Phone Contacts...'
                        : 'Menyinkronkan Kontak HP...'
                      : isEnglish
                        ? 'Sync Phone Contacts Now'
                        : 'Sinkronkan Kontak HP Sekarang'}
                  </span>
                </button>
              )}

              {syncModalStatus && (
                <p
                  role="status"
                  className={`rounded-xl border px-3 py-2 text-[11px] font-medium ${
                    syncModalStatus.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-sky-200 bg-white text-[#0A2540]'
                  }`}
                >
                  {syncModalStatus.message}
                </p>
              )}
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
              {isSaving ? t.common.saving : t.common.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import {
  GLOBAL_COUNTRY_CODES,
  SORTED_GLOBAL_COUNTRY_CODES,
} from '../data/countryCodes';
import type { UiLanguage } from '../i18n/translations';
import {
  isSamePhoneNumber as isSamePhoneUtil,
  normalizePhoneNumber as normalizeSinglePhoneNumber,
} from './phoneUtils';

/**
 * Fungsi utilitas murni untuk validasi identitas, format nomor telepon,
 * inisial avatar, dan format waktu lokal Indonesia & global.
 */

export const COUNTRY_CODES = GLOBAL_COUNTRY_CODES;

const AVATAR_PALETTES = [
  'bg-[#0A2540] text-white',
  'bg-[#0099E5] text-white',
  'bg-sky-700 text-white',
  'bg-slate-700 text-white',
  'bg-indigo-700 text-white',
  'bg-cyan-700 text-white',
  'bg-amber-700 text-white',
  'bg-rose-700 text-white',
] as const;

export function pickAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTES[hash % AVATAR_PALETTES.length];
}

export function getInitials(name: string): string {
  const cleaned = name.trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'SM';
  const parts = cleaned.split(' ').filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function normalizePhoneNumber(countryCode: string, rawInput: string): string {
  const digitsOnly = rawInput.replace(/[^\d]/g, '');
  const trimmedCode = countryCode.startsWith('+') ? countryCode : `+${countryCode}`;
  const codeDigits = trimmedCode.replace(/[^\d]/g, '');

  let localDigits = digitsOnly;
  if (localDigits.startsWith(codeDigits)) {
    localDigits = localDigits.slice(codeDigits.length);
  }
  if (localDigits.startsWith('0')) {
    localDigits = localDigits.replace(/^0+/, '');
  }

  return `${trimmedCode}${localDigits}`;
}

export function normalizeCountryDialCode(rawCode: string): string {
  const digits = rawCode.replace(/[^\d]/g, '').slice(0, 4);
  return digits ? `+${digits}` : '+62';
}

export function validatePhoneInput(
  countryCode: string,
  rawInput: string,
  lang: UiLanguage = 'id'
): { valid: boolean; normalized: string; error?: string } {
  const cleanCodeDigits = countryCode.replace(/[^\d]/g, '');
  if (cleanCodeDigits.length < 1 || cleanCodeDigits.length > 4) {
    return {
      valid: false,
      normalized: '',
      error:
        lang === 'en'
          ? 'Please enter a valid country code (e.g. +62, +1, +44).'
          : 'Masukkan kode negara yang valid (contoh: +62, +1, +44).',
    };
  }
  const cleanCountryCode = `+${cleanCodeDigits}`;
  const normalized = normalizePhoneNumber(cleanCountryCode, rawInput);
  const totalDigits = normalized.replace(/[^\d]/g, '');
  const localDigits = normalized.slice(cleanCountryCode.length).replace(/[^\d]/g, '');

  if (!rawInput.trim()) {
    return {
      valid: false,
      normalized,
      error:
        lang === 'en'
          ? 'Please enter a phone number first.'
          : 'Masukkan nomor telepon terlebih dahulu.',
    };
  }
  if (totalDigits.length < 7 || totalDigits.length > 15 || localDigits.length < 4) {
    return {
      valid: false,
      normalized,
      error:
        lang === 'en'
          ? 'International phone number must contain 7 to 15 total digits (E.164 format).'
          : 'Nomor telepon internasional harus terdiri dari 7 hingga 15 digit total (format E.164).',
    };
  }
  return { valid: true, normalized };
}

/**
 * Menormalkan nomor telepon dari berbagai format (08..., 8..., 628..., +628...)
 * ke format E.164 yang konsisten untuk pencarian dan perbandingan kontak.
 */
export function normalizeComparablePhone(
  rawPhone?: string | null,
  defaultCountryCode = '+62'
): string {
  return rawPhone ? normalizeSinglePhoneNumber(rawPhone, defaultCountryCode) : '';
}

export function isSamePhoneNumber(
  first?: string | null,
  second?: string | null,
  defaultCountryCode = '+62'
): boolean {
  return isSamePhoneUtil(first, second, defaultCountryCode);
}

export function validateEmailInput(
  rawEmail: string,
  lang: UiLanguage = 'id'
): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = rawEmail.trim().toLowerCase();
  if (!normalized) {
    return {
      valid: false,
      normalized,
      error:
        lang === 'en'
          ? 'Please enter an email address first.'
          : 'Masukkan alamat email terlebih dahulu.',
    };
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!emailRegex.test(normalized)) {
    return {
      valid: false,
      normalized,
      error:
        lang === 'en'
          ? 'Invalid email format (example: name@domain.com).'
          : 'Format email tidak valid (contoh: nama@domain.id).',
    };
  }
  return { valid: true, normalized };
}

export function validateOtpCode(
  rawOtp: string,
  lang: UiLanguage = 'id'
): {
  valid: boolean;
  cleaned: string;
  error?: string;
} {
  const cleaned = rawOtp.replace(/[^\d]/g, '').slice(0, 6);
  if (cleaned.length !== 6) {
    return {
      valid: false,
      cleaned,
      error:
        lang === 'en'
          ? 'OTP code must consist of 6 numeric digits.'
          : 'Kode OTP harus terdiri dari 6 digit angka.',
    };
  }
  return { valid: true, cleaned };
}

export function formatLocalTime(
  timestamp: number,
  lang: UiLanguage = 'id'
): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '--:--';
  return date.toLocaleTimeString(lang === 'en' ? 'en-US' : 'id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatFullDateTime(
  timestamp: number,
  lang: UiLanguage = 'id'
): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  const dateStr = date.toLocaleDateString(lang === 'en' ? 'en-US' : 'id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  return `${dateStr}, ${formatLocalTime(timestamp, lang)}`;
}

export function formatChatTimestamp(
  timestamp: number,
  now = Date.now(),
  lang: UiLanguage = 'id'
): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';

  const nowDate = new Date(now);
  const isSameDay =
    date.getFullYear() === nowDate.getFullYear() &&
    date.getMonth() === nowDate.getMonth() &&
    date.getDate() === nowDate.getDate();

  if (isSameDay) {
    const diffMs = Math.max(0, now - timestamp);
    const diffMinutes = Math.floor(diffMs / 60_000);
    if (diffMinutes < 1) {
      return lang === 'en' ? 'Just now' : 'Baru saja';
    }
    if (diffMinutes < 60) {
      return lang === 'en' ? `${diffMinutes}m ago` : `${diffMinutes} mnt lalu`;
    }
    const diffHours = Math.floor(diffMinutes / 60);
    return lang === 'en' ? `${diffHours}h ago` : `${diffHours} jam lalu`;
  }

  return date.toLocaleDateString(lang === 'en' ? 'en-US' : 'id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatThreadTimestamp(
  timestamp: number,
  now = Date.now(),
  lang: UiLanguage = 'id'
): string {
  return formatChatTimestamp(timestamp, now, lang);
}

export function formatLastSeenStatus(
  isOnline: boolean,
  lastSeenAt?: string | number,
  fallbackLabel?: string,
  now = Date.now(),
  lang: UiLanguage = 'id'
): string {
  if (isOnline) return 'Online';
  if (lastSeenAt !== undefined && lastSeenAt !== null && lastSeenAt !== '') {
    const date = new Date(lastSeenAt);
    if (!Number.isNaN(date.getTime())) {
      const startOfToday = new Date(now);
      startOfToday.setHours(0, 0, 0, 0);
      const startOfTarget = new Date(date);
      startOfTarget.setHours(0, 0, 0, 0);
      const diffDays = Math.round(
        (startOfToday.getTime() - startOfTarget.getTime()) / 86_400_000
      );
      const locale = lang === 'en' ? 'en-US' : 'id-ID';
      const timeStr = date.toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      if (diffDays === 0) {
        return lang === 'en' ? `Last seen ${timeStr}` : `Terakhir dilihat ${timeStr}`;
      }
      if (diffDays === 1) {
        return lang === 'en'
          ? `Last seen Yesterday ${timeStr}`
          : `Terakhir dilihat Kemarin ${timeStr}`;
      }
      const dateStr = date.toLocaleDateString(locale, {
        day: '2-digit',
        month: 'short',
      });
      return lang === 'en'
        ? `Last seen ${dateStr} ${timeStr}`
        : `Terakhir dilihat ${dateStr} ${timeStr}`;
    }
  }
  return fallbackLabel || 'Offline';
}

export function validateGroupTitle(
  rawTitle: string,
  lang: UiLanguage = 'id'
): {
  valid: boolean;
  cleaned: string;
  error?: string;
} {
  const cleaned = rawTitle.trim().replace(/\s+/g, ' ').slice(0, 80);
  if (cleaned.length < 2) {
    return {
      valid: false,
      cleaned,
      error:
        lang === 'en'
          ? 'Group name must be at least 2 characters.'
          : 'Nama grup wajib diisi minimal 2 karakter.',
    };
  }
  return { valid: true, cleaned };
}

export function validateContactName(
  rawName: string,
  lang: UiLanguage = 'id'
): {
  valid: boolean;
  cleaned: string;
  error?: string;
} {
  const cleaned = rawName.trim().replace(/\s+/g, ' ').slice(0, 80);
  if (cleaned.length < 1) {
    return {
      valid: false,
      cleaned,
      error:
        lang === 'en'
          ? 'Contact name cannot be empty.'
          : 'Nama kontak tidak boleh kosong.',
    };
  }
  return { valid: true, cleaned };
}

export function deriveDisplayNameFromIdentity(
  method: 'phone' | 'email',
  identityValue: string,
  lang: UiLanguage = 'id'
): string {
  if (method === 'email') {
    const localPart = identityValue.split('@')[0] ?? (lang === 'en' ? 'User' : 'Pengguna');
    const words = localPart
      .replace(/[._-]+/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (words.length > 0) {
      return words
        .slice(0, 2)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
    }
  }
  return lang === 'en' ? 'SMessaging User' : 'Pengguna SMessaging';
}

/**
 * Membersihkan label bio/subjudul bawaan lama ("Anggota Redaksi · PT Media Samudera Kepri")
 * agar tidak muncul otomatis di daftar kontak maupun Info & Pengaturan Kontak.
 */
export function sanitizeContactSubtitle(value?: string | null): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  if (/anggota\s+redaksi\s*[·•\-|]?\s*(pt\.?\s*)?media\s+samudera\s+kepri/i.test(trimmed)) {
    return undefined;
  }
  if (/^anggota\s+redaksi$/i.test(trimmed)) {
    return undefined;
  }
  return trimmed.replace(/\bSK[\s-]?Messaging\b/gi, 'SMessaging');
}

export function localizeThreadSubtitle(
  value?: string | null,
  lang: UiLanguage = 'id'
): string | undefined {
  const cleaned = sanitizeContactSubtitle(value);
  if (!cleaned) return undefined;
  const lower = cleaned.toLowerCase();

  if (lower === 'aktif' || lower === 'active') {
    return lang === 'en' ? 'Active' : 'Aktif';
  }
  if (lower === 'aktif di smessaging' || lower === 'active on smessaging') {
    return lang === 'en' ? 'Active on SMessaging' : 'Aktif di SMessaging';
  }
  if (
    lower === 'aktif di smessaging · pt media samudera kepri' ||
    lower === 'active on smessaging · pt media samudera kepri'
  ) {
    return lang === 'en'
      ? 'Active on SMessaging · PT Media Samudera Kepri'
      : 'Aktif di SMessaging · PT Media Samudera Kepri';
  }
  if (lower === 'anggota smessaging' || lower === 'smessaging member') {
    return lang === 'en' ? 'SMessaging Member' : 'Anggota SMessaging';
  }
  if (lower === 'grup smessaging' || lower === 'smessaging group') {
    return lang === 'en' ? 'SMessaging Group' : 'Grup SMessaging';
  }
  if (lower === 'slive · tujuan obrolan' || lower === 'slive · chat destination') {
    return lang === 'en' ? 'SLive · Chat Destination' : 'SLive · Tujuan Obrolan';
  }
  if (lower === 'kontak pribadi smessaging' || lower === 'smessaging private contact') {
    return lang === 'en' ? 'SMessaging Private Contact' : 'Kontak Pribadi SMessaging';
  }

  return cleaned;
}

export function localizePrivateFallbackLabel(
  label?: string | null,
  lang: UiLanguage = 'id'
): string {
  const trimmed = label?.trim();
  if (!trimmed) return 'Offline';
  const lower = trimmed.toLowerCase();

  if (lower === 'online') return 'Online';
  if (lower === 'offline') return 'Offline';
  if (lower === 'catatan pribadi · online' || lower === 'personal notes · online') {
    return lang === 'en' ? 'Personal Notes · Online' : 'Catatan Pribadi · Online';
  }
  if (lower === 'siap kirim pesan' || lower === 'ready to message') {
    return lang === 'en' ? 'Ready to message' : 'Siap kirim pesan';
  }
  if (lower === 'terakhir dilihat kemarin' || lower === 'last seen yesterday') {
    return lang === 'en' ? 'Last seen yesterday' : 'Terakhir dilihat kemarin';
  }

  const lastSeenTimeMatch = trimmed.match(/^(?:Terakhir dilihat|Last seen)\s+(.+)$/i);
  if (lastSeenTimeMatch) {
    const rest = lastSeenTimeMatch[1]
      .replace(/^Kemarin\b/i, lang === 'en' ? 'Yesterday' : 'Kemarin')
      .replace(/^Yesterday\b/i, lang === 'en' ? 'Yesterday' : 'Kemarin');
    return lang === 'en' ? `Last seen ${rest}` : `Terakhir dilihat ${rest}`;
  }

  return trimmed;
}

export function localizeGroupPresenceLabel(
  params: {
    participantCount?: number;
    members?: Array<{ isOnline?: boolean }>;
    lastSeenLabel?: string;
  },
  lang: UiLanguage = 'id'
): string {
  if (params.members && params.members.length > 0) {
    const total = params.participantCount ?? params.members.length;
    const onlineCount = params.members.filter((m) => Boolean(m.isOnline)).length;
    if (lang === 'en') {
      return onlineCount > 0
        ? `${total} ${total === 1 ? 'member' : 'members'} · ${onlineCount} online`
        : `${total} ${total === 1 ? 'member' : 'members'}`;
    }
    return onlineCount > 0
      ? `${total} anggota · ${onlineCount} online`
      : `${total} anggota`;
  }

  const raw = params.lastSeenLabel?.trim() || '';
  const match = raw.match(
    /^(\d+)\s+(?:anggota|members?)(?:\s+aktif|\s+active)?(?:\s*[·•]\s*(\d+)\s+(?:aktif|active|online))?$/i
  );
  if (match) {
    const total = Number(match[1]);
    const active = match[2] ? Number(match[2]) : 0;
    if (lang === 'en') {
      return active > 0
        ? `${total} ${total === 1 ? 'member' : 'members'} · ${active} online`
        : `${total} ${total === 1 ? 'member' : 'members'}`;
    }
    return active > 0 ? `${total} anggota · ${active} online` : `${total} anggota`;
  }

  if (raw) return raw;
  return lang === 'en' ? 'Group chat' : 'Obrolan grup';
}

export function combineContactFullName(
  firstName: string,
  lastName: string
): string {
  return [firstName.trim(), lastName.trim()]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .slice(0, 80);
}

export function detectCountryCodeForPhoneInput(
  fallbackCountryCode: string,
  rawInput: string
): string {
  const compact = rawInput.trim().replace(/[\s()-]/g, '');
  if (!compact.startsWith('+')) return fallbackCountryCode;
  const matched = SORTED_GLOBAL_COUNTRY_CODES.find((item) =>
    compact.startsWith(item.code)
  );
  return matched ? matched.code : fallbackCountryCode;
}

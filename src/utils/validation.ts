/**
 * Fungsi utilitas murni untuk validasi identitas, format nomor telepon,
 * inisial avatar, dan format waktu lokal Indonesia.
 */

export const COUNTRY_CODES = [
  { code: '+62', label: 'Indonesia (+62)', short: 'ID' },
  { code: '+60', label: 'Malaysia (+60)', short: 'MY' },
  { code: '+65', label: 'Singapura (+65)', short: 'SG' },
  { code: '+61', label: 'Australia (+61)', short: 'AU' },
  { code: '+66', label: 'Thailand (+66)', short: 'TH' },
  { code: '+63', label: 'Filipina (+63)', short: 'PH' },
  { code: '+81', label: 'Jepang (+81)', short: 'JP' },
  { code: '+82', label: 'Korea Selatan (+82)', short: 'KR' },
  { code: '+86', label: 'Tiongkok (+86)', short: 'CN' },
  { code: '+91', label: 'India (+91)', short: 'IN' },
  { code: '+44', label: 'Inggris (+44)', short: 'GB' },
  { code: '+1', label: 'Amerika Serikat / Kanada (+1)', short: 'US' },
  { code: '+971', label: 'Uni Emirat Arab (+971)', short: 'AE' },
  { code: '+966', label: 'Arab Saudi (+966)', short: 'SA' },
  { code: '+49', label: 'Jerman (+49)', short: 'DE' },
  { code: '+33', label: 'Prancis (+33)', short: 'FR' },
] as const;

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

export function validatePhoneInput(
  countryCode: string,
  rawInput: string
): { valid: boolean; normalized: string; error?: string } {
  const normalized = normalizePhoneNumber(countryCode, rawInput);
  const localDigits = normalized.slice(countryCode.length).replace(/[^\d]/g, '');

  if (!rawInput.trim()) {
    return { valid: false, normalized, error: 'Masukkan nomor telepon terlebih dahulu.' };
  }
  if (localDigits.length < 8 || localDigits.length > 13) {
    return {
      valid: false,
      normalized,
      error: 'Nomor telepon harus terdiri dari 8 hingga 13 digit setelah kode negara.',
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
  if (!rawPhone) return '';
  const trimmed = rawPhone.trim();
  if (!trimmed) return '';

  const compact = trimmed.replace(/[\s()-]/g, '');
  if (compact.startsWith('+')) {
    const digits = compact.slice(1).replace(/[^\d]/g, '');
    if (!digits) return '';
    if (digits.startsWith('620')) {
      return `+62${digits.slice(3).replace(/^0+/, '')}`;
    }
    return `+${digits}`;
  }

  if (compact.startsWith('00')) {
    const digits = compact.slice(2).replace(/[^\d]/g, '');
    return digits ? `+${digits}` : '';
  }

  const digitsOnly = compact.replace(/[^\d]/g, '');
  if (!digitsOnly) return '';

  const codeDigits = defaultCountryCode.replace(/[^\d]/g, '') || '62';
  if (digitsOnly.startsWith(codeDigits) && digitsOnly.length >= codeDigits.length + 7) {
    return `+${codeDigits}${digitsOnly.slice(codeDigits.length).replace(/^0+/, '')}`;
  }
  if (digitsOnly.startsWith('0')) {
    return `+${codeDigits}${digitsOnly.replace(/^0+/, '')}`;
  }
  return `+${codeDigits}${digitsOnly}`;
}

export function isSamePhoneNumber(
  first?: string | null,
  second?: string | null,
  defaultCountryCode = '+62'
): boolean {
  const normA = normalizeComparablePhone(first, defaultCountryCode);
  const normB = normalizeComparablePhone(second, defaultCountryCode);
  return Boolean(normA && normB && normA === normB);
}

export function validateEmailInput(rawEmail: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = rawEmail.trim().toLowerCase();
  if (!normalized) {
    return { valid: false, normalized, error: 'Masukkan alamat email terlebih dahulu.' };
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!emailRegex.test(normalized)) {
    return { valid: false, normalized, error: 'Format email tidak valid (contoh: nama@domain.id).' };
  }
  return { valid: true, normalized };
}

export function validateOtpCode(rawOtp: string): {
  valid: boolean;
  cleaned: string;
  error?: string;
} {
  const cleaned = rawOtp.replace(/[^\d]/g, '').slice(0, 6);
  if (cleaned.length !== 6) {
    return { valid: false, cleaned, error: 'Kode OTP harus terdiri dari 6 digit angka.' };
  }
  return { valid: true, cleaned };
}

export function formatLocalTime(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '--:--';
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatFullDateTime(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  const dateStr = date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  return `${dateStr}, ${formatLocalTime(timestamp)}`;
}

export function formatChatTimestamp(timestamp: number, now = Date.now()): string {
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
      return 'Just now';
    }
    if (diffMinutes < 60) {
      return `${diffMinutes}m ago`;
    }
    const diffHours = Math.floor(diffMinutes / 60);
    return `${diffHours}h ago`;
  }

  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatThreadTimestamp(timestamp: number, now = Date.now()): string {
  return formatChatTimestamp(timestamp, now);
}

export function formatLastSeenStatus(
  isOnline: boolean,
  lastSeenAt?: string | number,
  fallbackLabel?: string,
  now = Date.now()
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
      const timeStr = date.toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      if (diffDays === 0) {
        return `Terakhir dilihat ${timeStr}`;
      }
      if (diffDays === 1) {
        return `Terakhir dilihat Kemarin ${timeStr}`;
      }
      const dateStr = date.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
      });
      return `Terakhir dilihat ${dateStr} ${timeStr}`;
    }
  }
  return fallbackLabel || 'Offline';
}

export function validateGroupTitle(rawTitle: string): {
  valid: boolean;
  cleaned: string;
  error?: string;
} {
  const cleaned = rawTitle.trim().replace(/\s+/g, ' ').slice(0, 80);
  if (cleaned.length < 2) {
    return {
      valid: false,
      cleaned,
      error: 'Nama grup wajib diisi minimal 2 karakter.',
    };
  }
  return { valid: true, cleaned };
}

export function validateContactName(rawName: string): {
  valid: boolean;
  cleaned: string;
  error?: string;
} {
  const cleaned = rawName.trim().replace(/\s+/g, ' ').slice(0, 80);
  if (cleaned.length < 1) {
    return {
      valid: false,
      cleaned,
      error: 'Nama kontak tidak boleh kosong.',
    };
  }
  return { valid: true, cleaned };
}

export function deriveDisplayNameFromIdentity(
  method: 'phone' | 'email',
  identityValue: string
): string {
  if (method === 'email') {
    const localPart = identityValue.split('@')[0] ?? 'Pengguna';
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
  return 'Pengguna SMessaging';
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
  return trimmed;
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

const SORTED_COUNTRY_CODES = [...COUNTRY_CODES].sort(
  (a, b) => b.code.length - a.code.length
);

export function detectCountryCodeForPhoneInput(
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

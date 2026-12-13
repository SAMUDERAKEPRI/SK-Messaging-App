/**
 * Helper terpadu normalisasi dan pencocokan nomor telepon Indonesia & internasional
 * untuk pendaftaran akun, profil pengguna (`phoneNormalized`), pencarian kontak,
 * dan sinkronisasi buku telepon Android.
 */

export function normalizePhoneNumber(
  raw: string,
  defaultCountryCode = '+62'
): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().replace(/^tel:/i, '').trim();
  if (!trimmed) return '';

  const compact = trimmed.replace(/[\s().-]+/g, '');
  const codeDigits = defaultCountryCode.replace(/[^\d]/g, '') || '62';

  if (compact.startsWith('+')) {
    const digits = compact.slice(1).replace(/[^\d]/g, '');
    if (!digits) return '';
    if (digits.startsWith(`${codeDigits}0`)) {
      const rest = digits.slice(codeDigits.length).replace(/^0+/, '');
      return rest ? `+${codeDigits}${rest}` : '';
    }
    return `+${digits}`;
  }

  if (compact.startsWith('00')) {
    const digits = compact.slice(2).replace(/[^\d]/g, '');
    if (!digits) return '';
    if (digits.startsWith(`${codeDigits}0`)) {
      const rest = digits.slice(codeDigits.length).replace(/^0+/, '');
      return rest ? `+${codeDigits}${rest}` : '';
    }
    return `+${digits}`;
  }

  const digitsOnly = compact.replace(/[^\d]/g, '');
  if (!digitsOnly) return '';

  if (digitsOnly.startsWith('0')) {
    const rest = digitsOnly.replace(/^0+/, '');
    return rest ? `+${codeDigits}${rest}` : '';
  }

  if (
    digitsOnly.startsWith(codeDigits) &&
    digitsOnly.length > codeDigits.length + 1
  ) {
    const rest = digitsOnly.slice(codeDigits.length).replace(/^0+/, '');
    return rest ? `+${codeDigits}${rest}` : `+${codeDigits}`;
  }

  return `+${codeDigits}${digitsOnly}`;
}

export function isValidNormalizedPhone(phone?: string | null): boolean {
  if (!phone) return false;
  return /^\+\d{7,15}$/.test(phone.trim());
}

export function toWhatsAppWaMeUrl(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  return `https://wa.me/${digits}`;
}

export function isSamePhoneNumber(
  first?: string | null,
  second?: string | null,
  defaultCountryCode = '+62'
): boolean {
  const normA = first ? normalizePhoneNumber(first, defaultCountryCode) : '';
  const normB = second ? normalizePhoneNumber(second, defaultCountryCode) : '';
  return Boolean(normA && normB && normA === normB);
}

export function looksLikePhoneQuery(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/[a-zA-Z]/.test(trimmed)) return false;
  const digits = trimmed.replace(/[^\d]/g, '');
  return digits.length >= 6;
}

export function matchesPhoneSearch(
  phoneCandidate?: string | null,
  rawQuery?: string | null,
  defaultCountryCode = '+62'
): boolean {
  if (!phoneCandidate || !rawQuery) return false;
  const trimmedQuery = rawQuery.trim();
  if (!trimmedQuery) return false;

  if (phoneCandidate.toLowerCase().includes(trimmedQuery.toLowerCase())) {
    return true;
  }

  const queryDigits = trimmedQuery.replace(/[^\d]/g, '');
  if (queryDigits.length < 3) return false;

  const normalizedCandidate = normalizePhoneNumber(phoneCandidate, defaultCountryCode);
  const candidateDigits = normalizedCandidate.replace(/[^\d]/g, '');
  if (!candidateDigits) return false;

  if (candidateDigits.includes(queryDigits)) {
    return true;
  }

  const normalizedQuery = normalizePhoneNumber(trimmedQuery, defaultCountryCode);
  const normalizedQueryDigits = normalizedQuery.replace(/[^\d]/g, '');
  if (
    normalizedQueryDigits.length >= 4 &&
    candidateDigits.includes(normalizedQueryDigits)
  ) {
    return true;
  }

  return false;
}

export function deduplicateNormalizedPhones(
  rawNumbers: string[],
  defaultCountryCode = '+62'
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of rawNumbers) {
    const normalized = normalizePhoneNumber(raw, defaultCountryCode);
    if (isValidNormalizedPhone(normalized) && !seen.has(normalized)) {
      seen.add(normalized);
      out.push(normalized);
    }
  }
  return out;
}

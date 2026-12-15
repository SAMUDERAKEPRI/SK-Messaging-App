import test from 'node:test';
import assert from 'node:assert/strict';
import {
  combineContactFullName,
  detectCountryCodeForPhoneInput,
  formatChatTimestamp,
  formatFullDateTime,
  formatLastSeenStatus,
  formatThreadTimestamp,
  getInitials,
  isSamePhoneNumber,
  localizeGroupPresenceLabel,
  localizePrivateFallbackLabel,
  localizeThreadSubtitle,
  normalizeComparablePhone,
  normalizeCountryDialCode,
  normalizePhoneNumber,
  sanitizeContactSubtitle,
  validateContactName,
  validateEmailInput,
  validateGroupTitle,
  validateOtpCode,
  validatePhoneInput,
} from './validation';
import {
  findCountryByDialCode,
  getCountryDisplayName,
  GLOBAL_COUNTRY_CODES,
} from '../data/countryCodes';
import { validateFirebaseServerConfig } from '../config/serverConfig';
import { getStoredUiLanguage } from '../i18n/translations';

test('normalisasi dan validasi nomor telepon Indonesia (+62)', () => {
  assert.equal(normalizePhoneNumber('+62', '0812-3456-7890'), '+6281234567890');
  assert.equal(normalizePhoneNumber('+62', '6281234567890'), '+6281234567890');
  assert.equal(normalizeComparablePhone('0812-3456-7890'), '+6281234567890');
  assert.equal(normalizeComparablePhone('812 3456 7890'), '+6281234567890');
  assert.equal(normalizeComparablePhone('+62 0812-3456-7890'), '+6281234567890');
  assert.equal(isSamePhoneNumber('081234567890', '+6281234567890'), true);
  assert.equal(isSamePhoneNumber('+60123456789', '+6281234567890'), false);

  const ok = validatePhoneInput('+62', '081234567890');
  assert.equal(ok.valid, true);
  assert.equal(ok.normalized, '+6281234567890');

  const tooShort = validatePhoneInput('+62', '0812');
  assert.equal(tooShort.valid, false);
  assert.ok(tooShort.error);
});

test('validasi format email dan normalisasi huruf kecil', () => {
  const ok = validateEmailInput('  Raka.Pratama@SamuderaKepri.co.id ');
  assert.equal(ok.valid, true);
  assert.equal(ok.normalized, 'raka.pratama@samuderakepri.co.id');

  const invalid = validateEmailInput('bukan-email');
  assert.equal(invalid.valid, false);
  assert.ok(invalid.error);
});

test('validasi kode OTP harus tepat 6 digit', () => {
  assert.equal(validateOtpCode('482910').valid, true);
  assert.equal(validateOtpCode('48291').valid, false);
  assert.equal(validateOtpCode('abc123').valid, false);
});

test('ekstraksi inisial nama aman untuk nama tunggal maupun ganda', () => {
  assert.equal(getInitials('Nadia Kusuma'), 'NK');
  assert.equal(getInitials('Tim Produk SK'), 'TS');
  assert.equal(getInitials('Raka'), 'RA');
  assert.equal(getInitials('   '), 'SM');
});

test('formatLastSeenStatus dan validateGroupTitle bekerja konsisten', () => {
  assert.equal(formatLastSeenStatus(true, '2026-11-26T10:00:00Z'), 'Online');
  const now = new Date('2026-11-26T15:30:00').getTime();
  const sameDay = new Date('2026-11-26T14:05:00').toISOString();
  const statusSameDay = formatLastSeenStatus(false, sameDay, 'Offline', now);
  assert.match(statusSameDay, /^Terakhir dilihat \d{2}[.:]\d{2}$/);

  const yesterday = new Date('2026-11-25T21:15:00').toISOString();
  const statusYesterday = formatLastSeenStatus(false, yesterday, 'Offline', now);
  assert.match(statusYesterday, /^Terakhir dilihat Kemarin \d{2}[.:]\d{2}$/);

  assert.equal(validateGroupTitle('A').valid, false);
  const okGroup = validateGroupTitle('  Tim   Liputan   Kepri  ');
  assert.equal(okGroup.valid, true);
  assert.equal(okGroup.cleaned, 'Tim Liputan Kepri');

  assert.equal(validateContactName('   ').valid, false);
  const okContact = validateContactName('  Nadia   Batam  ');
  assert.equal(okContact.valid, true);
  assert.equal(okContact.cleaned, 'Nadia Batam');
});

test('validateFirebaseServerConfig memvalidasi mode simulasi_lokal secara aman', () => {
  const validLocal = validateFirebaseServerConfig({
    mode: 'simulasi_lokal',
    firebaseProjectId: 'com-samuderakepri',
  });
  assert.equal(validLocal.valid, true);
});

test('formatChatTimestamp dan formatThreadTimestamp menampilkan waktu relatif hari ini dan tanggal lengkap untuk pesan lama', () => {
  const now = new Date('2026-11-27T15:30:00').getTime();

  assert.equal(formatChatTimestamp(now - 20_000, now), 'Baru saja');
  assert.equal(formatChatTimestamp(now - 10 * 60_000, now), '10 mnt lalu');
  assert.equal(formatChatTimestamp(now - 3 * 3_600_000, now), '3 jam lalu');
  assert.equal(formatThreadTimestamp(now - 10 * 60_000, now), '10 mnt lalu');

  assert.equal(formatChatTimestamp(now - 20_000, now, 'en'), 'Just now');
  assert.equal(formatChatTimestamp(now - 10 * 60_000, now, 'en'), '10m ago');
  assert.equal(formatChatTimestamp(now - 3 * 3_600_000, now, 'en'), '3h ago');
  assert.equal(formatThreadTimestamp(now - 10 * 60_000, now, 'en'), '10m ago');

  // Pesan kemarin meski kurang dari 24 jam tetap dianggap bukan hari ini -> tanggal lengkap
  const earlyToday = new Date('2026-11-27T00:15:00').getTime();
  const lateYesterday = new Date('2026-11-26T23:55:00').getTime();
  assert.match(formatChatTimestamp(lateYesterday, earlyToday), /^26\s+Nov\s+2026$/i);

  const lastMonth = new Date('2026-10-05T09:15:00').getTime();
  assert.match(formatChatTimestamp(lastMonth, now), /^05\s+Okt\s+2026$/i);
  assert.match(formatThreadTimestamp(lastMonth, now), /^05\s+Okt\s+2026$/i);
  assert.match(formatFullDateTime(lastMonth), /^05\s+Okt\s+2026,\s+\d{2}[.:]\d{2}$/i);
  assert.equal(formatChatTimestamp(Number.NaN, now), '');
});

test('sanitizeContactSubtitle menghapus label warisan Anggota Redaksi PT Media Samudera Kepri dan mempertahankan bio khusus pengguna', () => {
  assert.equal(
    sanitizeContactSubtitle('Anggota Redaksi · PT Media Samudera Kepri'),
    undefined
  );
  assert.equal(sanitizeContactSubtitle('Anggota Redaksi'), undefined);
  assert.equal(sanitizeContactSubtitle('   '), undefined);
  assert.equal(
    sanitizeContactSubtitle('Product Lead · Batam'),
    'Product Lead · Batam'
  );
  assert.equal(
    sanitizeContactSubtitle('Aktif di SK Messaging · PT Media Samudera Kepri'),
    'Aktif di SMessaging · PT Media Samudera Kepri'
  );
});

test('combineContactFullName menggabungkan nama depan dan belakang dengan rapi serta mendukung deteksi kode negara', () => {
  assert.equal(combineContactFullName('  Raka ', ' Pratama  '), 'Raka Pratama');
  assert.equal(combineContactFullName('Nadia', ''), 'Nadia');
  assert.equal(combineContactFullName('  ', '  '), '');
  assert.equal(detectCountryCodeForPhoneInput('+62', '+6591234567'), '+65');
  assert.equal(detectCountryCodeForPhoneInput('+62', '081234567890'), '+62');
});

test('GLOBAL_COUNTRY_CODES mendukung 100+ negara dan validasi E.164 lintas kode negara maupun kode kustom', () => {
  assert.ok(GLOBAL_COUNTRY_CODES.length >= 100);
  assert.equal(findCountryByDialCode('+65')?.short, 'SG');
  assert.equal(getCountryDisplayName('+65', 'en'), 'Singapore');
  assert.equal(getCountryDisplayName('+65', 'id'), 'Singapura');
  assert.equal(normalizeCountryDialCode('44'), '+44');
  assert.equal(normalizeCountryDialCode('abc'), '+62');

  const sg = validatePhoneInput('+65', '9123 4567', 'en');
  assert.equal(sg.valid, true);
  assert.equal(sg.normalized, '+6591234567');

  const us = validatePhoneInput('+1', '(415) 555-0199', 'en');
  assert.equal(us.valid, true);
  assert.equal(us.normalized, '+14155550199');

  const uk = validatePhoneInput('+44', '07700 900077', 'en');
  assert.equal(uk.valid, true);
  assert.equal(uk.normalized, '+447700900077');

  const custom = validatePhoneInput('+358', '040 1234567', 'en');
  assert.equal(custom.valid, true);
  assert.equal(custom.normalized, '+358401234567');

  const tooLong = validatePhoneInput('+62', '81234567890123456', 'en');
  assert.equal(tooLong.valid, false);
  assert.match(tooLong.error ?? '', /7 to 15/i);
});

test('getStoredUiLanguage mendeteksi bahasa peramban otomatis saat belum tersimpan di localStorage', () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  try {
    (globalThis as { window?: unknown }).window = {
      localStorage: { getItem: () => null },
      navigator: { language: 'en-US' },
    };
    assert.equal(getStoredUiLanguage(), 'en');

    (globalThis as { window?: unknown }).window = {
      localStorage: { getItem: () => null },
      navigator: { language: 'id-ID' },
    };
    assert.equal(getStoredUiLanguage(), 'id');

    (globalThis as { window?: unknown }).window = {
      localStorage: { getItem: () => 'en' },
      navigator: { language: 'id-ID' },
    };
    assert.equal(getStoredUiLanguage(), 'en');

    (globalThis as { window?: unknown }).window = {
      localStorage: { getItem: () => null },
    };
    assert.equal(getStoredUiLanguage(), 'id');
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

test('localizeThreadSubtitle, localizePrivateFallbackLabel, dan localizeGroupPresenceLabel menyesuaikan bahasa ID/EN', () => {
  assert.equal(localizeThreadSubtitle('Aktif', 'en'), 'Active');
  assert.equal(localizeThreadSubtitle('Active', 'id'), 'Aktif');
  assert.equal(localizeThreadSubtitle('Grup SMessaging', 'en'), 'SMessaging Group');
  assert.equal(localizePrivateFallbackLabel('Catatan Pribadi · Online', 'en'), 'Personal Notes · Online');
  assert.equal(localizePrivateFallbackLabel('Terakhir dilihat Kemarin 10:30', 'en'), 'Last seen Yesterday 10:30');
  assert.equal(
    localizeGroupPresenceLabel({ lastSeenLabel: '5 anggota · 2 aktif' }, 'en'),
    '5 members · 2 online'
  );
  assert.equal(
    localizeGroupPresenceLabel({ lastSeenLabel: '5 members · 2 online' }, 'id'),
    '5 anggota · 2 online'
  );
});


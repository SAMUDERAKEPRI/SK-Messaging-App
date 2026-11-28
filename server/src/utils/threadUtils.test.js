import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatGroupPresenceLabel,
  formatServerLastSeenLabel,
  normalizeGroupCreationPayload,
} from './threadUtils.js';

function simpleNormalizePhone(raw) {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.length < 9 || digits.length > 15) return null;
  if (digits.startsWith('0')) return `+62${digits.slice(1)}`;
  return `+${digits}`;
}

test('normalizeGroupCreationPayload memvalidasi judul dan deduplikasi nomor anggota', () => {
  const missingTitle = normalizeGroupCreationPayload(
    { title: 'A', phones: ['081234567890'] },
    simpleNormalizePhone
  );
  assert.equal(missingTitle.valid, false);

  const invalidPhone = normalizeGroupCreationPayload(
    { title: 'Tim Batam', phones: ['123'] },
    simpleNormalizePhone
  );
  assert.equal(invalidPhone.valid, false);

  const ok = normalizeGroupCreationPayload(
    {
      title: '  Redaksi Kepri  ',
      phones: ['081234567890', '+6281234567890', '+6281399988877'],
    },
    simpleNormalizePhone
  );
  assert.equal(ok.valid, true);
  assert.equal(ok.title, 'Redaksi Kepri');
  assert.deepEqual(ok.phones, ['+6281234567890', '+6281399988877']);
});

test('formatServerLastSeenLabel dan formatGroupPresenceLabel memformat status kehadiran', () => {
  assert.equal(formatServerLastSeenLabel(true, new Date().toISOString()), 'Online');
  assert.match(
    formatServerLastSeenLabel(false, new Date().toISOString()),
    /^Terakhir dilihat \d{2}[.:]\d{2}$/
  );
  assert.equal(formatGroupPresenceLabel(4, 2), '4 anggota · 2 online');
  assert.equal(formatGroupPresenceLabel(4, 0), '4 anggota aktif');
});

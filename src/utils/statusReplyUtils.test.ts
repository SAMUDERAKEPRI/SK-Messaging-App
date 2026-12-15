import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractStatusReplyBodyText,
  findRememberedActiveStatus,
  isSingleEmojiText,
  parseStatusReplyMessage,
  rememberActiveStatusItem,
} from './statusReplyUtils';

test('parseStatusReplyMessage mem-parsing statusReply terstruktur dengan rapi', () => {
  const parsed = parseStatusReplyMessage(
    {
      text: 'Keren banget lokasinya!',
      statusReply: {
        statusId: 'status_123',
        statusType: 'image',
        text: 'Pagi dari pelabuhan Batam',
        mediaUrl: 'data:image/jpeg;base64,/9j/4AAQ',
        authorName: 'Nadia',
      },
    },
    'Fallback Author'
  );

  assert.ok(parsed);
  assert.equal(parsed.isLegacyFallback, false);
  assert.equal(parsed.bodyText, 'Keren banget lokasinya!');
  assert.equal(parsed.quotedStatus.statusId, 'status_123');
  assert.equal(parsed.quotedStatus.statusType, 'image');
  assert.equal(parsed.quotedStatus.authorName, 'Nadia');
  assert.equal(parsed.quotedStatus.text, 'Pagi dari pelabuhan Batam');
});

test('parseStatusReplyMessage mendukung fallback pesan lama berformat [Replied to Status: "..."] dan [Membalas Status: "..."]', () => {
  const legacyEn = parseStatusReplyMessage(
    {
      text: '[Replied to Status: "Status Video"] 🔥',
    },
    'Raka'
  );
  assert.ok(legacyEn);
  assert.equal(legacyEn.isLegacyFallback, true);
  assert.equal(legacyEn.bodyText, '🔥');
  assert.equal(legacyEn.quotedStatus.statusType, 'video');
  assert.equal(legacyEn.quotedStatus.text, 'Status Video');
  assert.equal(legacyEn.quotedStatus.authorName, 'Raka');

  const legacyId = parseStatusReplyMessage(
    {
      text: '[Membalas Status: "Lagi di kapal nih"] Hati-hati di jalan!',
    },
    'Dina'
  );
  assert.ok(legacyId);
  assert.equal(legacyId.isLegacyFallback, true);
  assert.equal(legacyId.bodyText, 'Hati-hati di jalan!');
  assert.equal(legacyId.quotedStatus.statusType, 'text');
  assert.equal(legacyId.quotedStatus.text, 'Lagi di kapal nih');

  assert.equal(
    extractStatusReplyBodyText('[Replied to Status: "Photo Status"] ❤️'),
    '❤️'
  );
  assert.equal(extractStatusReplyBodyText('Pesan biasa tanpa kutipan'), 'Pesan biasa tanpa kutipan');
});

test('isSingleEmojiText mendeteksi 1 emoji tunggal termasuk variation selector secara akurat', () => {
  assert.equal(isSingleEmojiText('❤️'), true);
  assert.equal(isSingleEmojiText('😂'), true);
  assert.equal(isSingleEmojiText('👍🏽'), true);
  assert.equal(isSingleEmojiText('❤️❤️'), false);
  assert.equal(isSingleEmojiText('❤️ Mantap'), false);
  assert.equal(isSingleEmojiText('Halo'), false);
  assert.equal(isSingleEmojiText('123'), false);
});

test('rememberActiveStatusItem & findRememberedActiveStatus hanya menyimpan status aktif 24 jam', () => {
  const now = Date.now();
  rememberActiveStatusItem({
    id: 'st_active_1',
    authorId: 'u_1',
    authorName: 'Raka',
    authorAvatarColor: 'bg-sky-700 text-white',
    mediaType: 'text',
    text: 'Aktif sekarang',
    createdAt: now - 1000,
    expiresAt: now + 60_000,
    isOwn: false,
  });

  rememberActiveStatusItem({
    id: 'st_expired_1',
    authorId: 'u_1',
    authorName: 'Raka',
    authorAvatarColor: 'bg-sky-700 text-white',
    mediaType: 'text',
    text: 'Sudah kadaluarsa',
    createdAt: now - 90_000_000,
    expiresAt: now - 1000,
    isOwn: false,
  });

  assert.equal(findRememberedActiveStatus('st_active_1')?.text, 'Aktif sekarang');
  assert.equal(findRememberedActiveStatus('st_expired_1'), null);
});

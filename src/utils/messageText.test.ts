import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractPrimaryUrlFromText,
  isBlockedLocalOrPrivateHost,
  isSafeHttpUrl,
  normalizePastedOrDraftText,
  parseMessageTokens,
  sanitizeOutgoingMessageText,
  stripRedundantPreviewUrl,
} from './messageText';

test('normalizePastedOrDraftText dan sanitizeOutgoingMessageText merapikan CRLF, spasi tak terlihat, tanpa memotong teks', () => {
  const raw =
    'Berita\u00A0Terkini\r\n*Judul\u200B Penting*\rBaca selengkapnya di\u2009sini:https://samuderakepri.co.id/2026/12/04/kabar-kepri/?ref=wa\uFEFF\r\nBaris penutup   ';
  const normalized = normalizePastedOrDraftText(raw);
  assert.equal(
    normalized,
    'Berita Terkini\n*Judul Penting*\nBaca selengkapnya di sini:https://samuderakepri.co.id/2026/12/04/kabar-kepri/?ref=wa\nBaris penutup   '
  );

  const outgoing = sanitizeOutgoingMessageText(raw);
  assert.equal(
    outgoing,
    'Berita Terkini\n*Judul Penting*\nBaca selengkapnya di sini:https://samuderakepri.co.id/2026/12/04/kabar-kepri/?ref=wa\nBaris penutup'
  );
});

test('parseMessageTokens mendeteksi URL menempel tanda baca dan memangkas titik/koma penutup kalimat', () => {
  const input =
    'Simak liputannya di sini:https://samuderakepri.co.id/artikel/pelabuhan-batam-2026/, atau cek www.smessaging.web.id.';
  const tokens = parseMessageTokens(input);

  const linkTokens = tokens.filter((t) => t.type === 'link');
  assert.equal(linkTokens.length, 2);
  assert.deepEqual(linkTokens[0], {
    type: 'link',
    value: 'https://samuderakepri.co.id/artikel/pelabuhan-batam-2026/',
    href: 'https://samuderakepri.co.id/artikel/pelabuhan-batam-2026/',
  });
  assert.deepEqual(linkTokens[1], {
    type: 'link',
    value: 'www.smessaging.web.id',
    href: 'https://www.smessaging.web.id/',
  });

  const reconstructed = tokens.map((t) => t.value).join('');
  assert.equal(reconstructed, input);
});

test('parseMessageTokens mem-parsing *bold* secara aman serta mempertahankan bintang tunggal/rumus', () => {
  const input = '*Breaking News:* Harga 2 * 3 = 6 dan *bintang tunggal tetap utuh';
  const tokens = parseMessageTokens(input);

  assert.deepEqual(tokens[0], { type: 'bold', value: 'Breaking News:' });
  assert.equal(tokens[1]?.type, 'text');
  assert.match(tokens[1]?.value ?? '', /2 \* 3 = 6/);
  assert.match(tokens[1]?.value ?? '', /\*bintang tunggal tetap utuh$/);
});

test('parseMessageTokens menjaga literal XSS script dan memblokir host privat pada SSRF guard', () => {
  const xssInput = '<script>alert(1)</script> *aman* javascript:alert(1)';
  const tokens = parseMessageTokens(xssInput);
  assert.equal(tokens.some((t) => t.type === 'link'), false);
  assert.equal(tokens[0]?.value, '<script>alert(1)</script> ');
  assert.deepEqual(tokens[1], { type: 'bold', value: 'aman' });

  assert.equal(isSafeHttpUrl('https://samuderakepri.co.id/news'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isBlockedLocalOrPrivateHost('127.0.0.1'), true);
  assert.equal(isBlockedLocalOrPrivateHost('192.168.1.10'), true);
  assert.equal(isBlockedLocalOrPrivateHost('169.254.169.254'), true);
  assert.equal(isBlockedLocalOrPrivateHost('localhost'), true);
  assert.equal(isBlockedLocalOrPrivateHost('samuderakepri.co.id'), false);

  assert.equal(
    extractPrimaryUrlFromText('cek http://127.0.0.1/admin lalu https://samuderakepri.co.id/berita'),
    'https://samuderakepri.co.id/berita'
  );
});

test('stripRedundantPreviewUrl menghapus URL mentah dan judul duplikat saat Link Preview aktif namun menjaga komentar pengguna', () => {
  const readyPreview = {
    url: 'https://samuderakepri.co.id/berita/batam-update/',
    status: 'ready' as const,
    title: 'Kabar Batam Terkini',
  };

  assert.equal(
    stripRedundantPreviewUrl('https://samuderakepri.co.id/berita/batam-update/', readyPreview),
    ''
  );

  assert.equal(
    stripRedundantPreviewUrl(
      'Kabar Batam Terkini\nhttps://samuderakepri.co.id/berita/batam-update/',
      readyPreview
    ),
    ''
  );

  assert.equal(
    stripRedundantPreviewUrl(
      'Baca berita penting ini:\nhttps://samuderakepri.co.id/berita/batam-update/',
      readyPreview
    ),
    'Baca berita penting ini:'
  );

  assert.equal(
    stripRedundantPreviewUrl('https://samuderakepri.co.id/berita/batam-update/', {
      url: 'https://samuderakepri.co.id/berita/batam-update/',
      status: 'failed',
    }),
    'https://samuderakepri.co.id/berita/batam-update/'
  );
});

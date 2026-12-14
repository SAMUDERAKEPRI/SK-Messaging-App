import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearPendingShare,
  composeSharedInitialText,
  getPendingShare,
  loadSharedFileAsBrowserFile,
  normalizeIncomingSharePayload,
} from './androidShareBridge';

test('normalizeIncomingSharePayload memvalidasi teks, tautan, dan berkas share Android', () => {
  assert.equal(normalizeIncomingSharePayload(null), null);
  assert.equal(normalizeIncomingSharePayload({ text: '', subject: '', files: [] }), null);

  const normalized = normalizeIncomingSharePayload({
    id: 'share_123',
    action: 'send_multiple',
    subject: 'Berita Terkini',
    text: 'https://smessaging.web.id/berita',
    receivedAt: 1730000000000,
    files: [
      {
        id: 'shf_1',
        fileName: 'foto.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 12345,
      },
    ],
  });

  assert.ok(normalized);
  assert.equal(normalized.id, 'share_123');
  assert.equal(normalized.action, 'send_multiple');
  assert.equal(normalized.subject, 'Berita Terkini');
  assert.equal(normalized.text, 'https://smessaging.web.id/berita');
  assert.equal(normalized.files.length, 1);
  assert.equal(normalized.files[0].fileName, 'foto.jpg');
});

test('composeSharedInitialText menggabungkan subjek dan teks tanpa duplikasi', () => {
  assert.equal(
    composeSharedInitialText('Judul', 'https://example.com'),
    'Judul\nhttps://example.com'
  );
  assert.equal(
    composeSharedInitialText('https://example.com', 'Baca di https://example.com sekarang'),
    'Baca di https://example.com sekarang'
  );
  assert.equal(composeSharedInitialText('  Hanya Subjek ', ''), 'Hanya Subjek');
});

test('getPendingShare dan loadSharedFileAsBrowserFile membaca bridge Android dan membersihkannya', async () => {
  const originalWindow = (globalThis as { window?: unknown }).window;
  let clearedId = '';
  const sampleBytes = new Uint8Array([72, 101, 108, 108, 111]); // "Hello"
  const b64 = Buffer.from(sampleBytes).toString('base64');

  (globalThis as { window: unknown }).window = {
    SKAndroidAudio: {
      getPendingShareJson: () =>
        JSON.stringify({
          id: 'share_cold_1',
          action: 'send',
          subject: '',
          text: 'Halo dari aplikasi lain',
          receivedAt: 1730000001000,
          files: [
            {
              id: 'shf_txt',
              fileName: 'catatan.txt',
              mimeType: 'text/plain',
              sizeBytes: sampleBytes.length,
            },
          ],
        }),
      clearPendingShare: (shareId: string) => {
        clearedId = shareId;
      },
      readSharedFileChunk: (_fileId: string, offset: number) => (offset === 0 ? b64 : ''),
    },
  };

  try {
    const pending = getPendingShare();
    assert.ok(pending);
    assert.equal(pending.id, 'share_cold_1');
    assert.equal(pending.text, 'Halo dari aplikasi lain');

    const file = await loadSharedFileAsBrowserFile(pending.files[0]);
    assert.equal(file.name, 'catatan.txt');
    assert.equal(file.type, 'text/plain');
    assert.equal(file.size, 5);
    assert.equal(await file.text(), 'Hello');

    clearPendingShare(pending.id);
    assert.equal(clearedId, 'share_cold_1');
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window: unknown }).window = originalWindow;
    }
  }
});

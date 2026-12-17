import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeDataUrlToBinary,
  estimateDataUrlBytes,
  formatFileSizeLabel,
  MAX_ATTACHMENT_DATA_URL_LENGTH,
  MAX_AVATAR_DATA_URL_LENGTH,
  MAX_AVATAR_DIMENSION,
  MAX_COMPRESSED_ATTACHMENT_BYTES,
  normalizeImageMimeType,
  prepareProfileAvatar,
  resolveDownloadFileName,
  saveAttachmentToDevice,
  sanitizeAttachmentFileName,
  validateAttachmentFileMeta,
  validateMessageAttachmentMeta,
} from './imageAttachment';

test('validateAttachmentFileMeta memvalidasi tipe MIME, ekstensi fallback Android, dan batas ukuran file', () => {
  assert.equal(validateAttachmentFileMeta('image/jpeg', 200_000).valid, true);
  assert.equal(validateAttachmentFileMeta('image/jpg', 200_000).valid, true);
  assert.equal(validateAttachmentFileMeta('image/png', 1_000_000).valid, true);
  assert.equal(validateAttachmentFileMeta('', 200_000, 'IMG_20261203.jpg').valid, true);
  assert.equal(validateAttachmentFileMeta('application/octet-stream', 200_000, 'foto.png').valid, true);
  assert.equal(validateAttachmentFileMeta('', 200_000, 'dokumen.pdf').valid, false);
  assert.equal(validateAttachmentFileMeta('application/pdf', 100_000).valid, false);
  assert.equal(validateAttachmentFileMeta('image/svg+xml', 10_000).valid, false);
  assert.equal(validateAttachmentFileMeta('image/jpeg', 15 * 1024 * 1024).valid, false);
  assert.equal(normalizeImageMimeType('IMAGE/JPG'), 'image/jpeg');
  assert.ok(MAX_COMPRESSED_ATTACHMENT_BYTES * (4 / 3) < 650_000);
  assert.ok(MAX_ATTACHMENT_DATA_URL_LENGTH < 650_000);
});

test('validateMessageAttachmentMeta menerima .zip lintas MIME/ekstensi serta menolak file berbahaya', () => {
  const zipStd = validateMessageAttachmentMeta('application/zip', 120_000, 'laporan.zip');
  assert.equal(zipStd.valid, true);
  assert.equal(zipStd.kind, 'file');
  assert.equal(zipStd.normalizedMime, 'application/zip');
  assert.equal(zipStd.requiresCloudUpload, false);

  const zipWin = validateMessageAttachmentMeta('application/x-zip-compressed', 2_500_000, 'arsip-kepri.zip');
  assert.equal(zipWin.valid, true);
  assert.equal(zipWin.kind, 'file');
  assert.equal(zipWin.normalizedMime, 'application/zip');
  assert.equal(zipWin.requiresCloudUpload, true);

  const zipOctet = validateMessageAttachmentMeta('application/octet-stream', 300_000, 'data.zip');
  assert.equal(zipOctet.valid, true);
  assert.equal(zipOctet.normalizedMime, 'application/zip');

  const tooBig = validateMessageAttachmentMeta('application/zip', 12 * 1024 * 1024, 'jumbo.zip');
  assert.equal(tooBig.valid, false);

  const exeBlocked = validateMessageAttachmentMeta('application/octet-stream', 50_000, 'installer.exe');
  assert.equal(exeBlocked.valid, false);

  const forgedMimeExe = validateMessageAttachmentMeta('application/zip', 50_000, 'payload.exe');
  assert.equal(forgedMimeExe.valid, false);

  assert.equal(sanitizeAttachmentFileName('../../../etc/passwd.zip', 'zip'), 'passwd.zip');
});

test('formatFileSizeLabel dan estimateDataUrlBytes menghitung ukuran yang akurat', () => {
  assert.equal(formatFileSizeLabel(512), '512 B');
  assert.equal(formatFileSizeLabel(1024 * 120), '120 KB');
  assert.equal(estimateDataUrlBytes('data:image/jpeg;base64,AAAA'), 3);
});

test('resolveDownloadFileName membersihkan nama berkas dan menambahkan ekstensi sesuai MIME', () => {
  assert.equal(resolveDownloadFileName('foto liburan:kepri?.png', 'image/png'), 'foto_liburan_kepri_.png');
  assert.equal(resolveDownloadFileName('dokumen tanpa ekstensi', 'image/webp'), 'dokumen_tanpa_ekstensi.webp');
  assert.equal(resolveDownloadFileName('arsip kepri', 'application/x-zip-compressed'), 'arsip_kepri.zip');
  const fallback = resolveDownloadFileName('', 'image/png');
  assert.match(fallback, /^smessaging_\d+\.png$/);
});

test('decodeDataUrlToBinary mendekode data URL base64 maupun teks URI dengan aman', () => {
  const b64Decoded = decodeDataUrlToBinary('data:image/png;base64,SGVsbG8=');
  assert.equal(b64Decoded.mimeType, 'image/png');
  assert.equal(b64Decoded.base64, 'SGVsbG8=');
  assert.deepEqual(Array.from(b64Decoded.bytes), [72, 101, 108, 108, 111]);

  const textDecoded = decodeDataUrlToBinary('data:text/plain,Halo%20SK');
  assert.equal(textDecoded.mimeType, 'text/plain');
  assert.equal(new TextDecoder().decode(textDecoded.bytes), 'Halo SK');

  assert.throws(() => decodeDataUrlToBinary('https://example.com/foto.jpg'), /tidak valid/i);
});

test('saveAttachmentToDevice menangani sumber kosong dan menyimpan lewat bridge Android jika tersedia', async () => {
  const missingResult = await saveAttachmentToDevice({
    dataUrl: '',
    fileName: 'kosong.jpg',
    mimeType: 'image/jpeg',
  });
  assert.equal(missingResult.ok, false);
  assert.match(missingResult.error ?? '', /tidak tersedia/i);

  const originalWindow = (globalThis as { window?: unknown }).window;
  let capturedCall: { b64: string; mime: string; name: string } | null = null;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      SKAndroidAudio: {
        isNativeAudioAvailable: () => true,
        configureCallAudio: () => {},
        setSpeakerphone: () => {},
        resetCallAudio: () => {},
        saveMediaToDevice: (b64: string, mime: string, name: string) => {
          capturedCall = { b64, mime, name };
          return 'ok';
        },
      },
    },
  });

  try {
    const okResult = await saveAttachmentToDevice({
      dataUrl: 'data:image/jpeg;base64,SGVsbG8=',
      fileName: 'foto uji',
      mimeType: 'image/jpeg',
    });
    assert.equal(okResult.ok, true);
    assert.equal(okResult.target, 'android');
    assert.equal(okResult.fileName, 'foto_uji.jpg');
    assert.deepEqual(capturedCall, {
      b64: 'SGVsbG8=',
      mime: 'image/jpeg',
      name: 'foto_uji.jpg',
    });

    const zipResult = await saveAttachmentToDevice({
      kind: 'file',
      dataUrl: 'data:application/zip;base64,UEsFBgAAAAAAAAAAAAAAAAAAAAAAAA==',
      fileName: 'paket-uji.zip',
      mimeType: 'application/x-zip-compressed',
    });
    assert.equal(zipResult.ok, true);
    assert.equal(zipResult.target, 'android');
    assert.equal(zipResult.fileName, 'paket-uji.zip');
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: originalWindow,
      });
    }
  }
});

test('konstanta avatar profil berada di bawah batas firestore.rules dan prepareProfileAvatar menolak file non-gambar', async () => {
  assert.equal(MAX_AVATAR_DIMENSION, 256);
  assert.ok(MAX_AVATAR_DATA_URL_LENGTH > 0 && MAX_AVATAR_DATA_URL_LENGTH < 65_000);
  const fakePdf = { name: 'doc.pdf', type: 'application/pdf', size: 1024 } as unknown as File;
  await assert.rejects(() => prepareProfileAvatar(fakePdf), /JPG, PNG, WebP, atau GIF/i);
});



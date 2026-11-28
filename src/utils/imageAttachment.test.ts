import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateDataUrlBytes,
  formatFileSizeLabel,
  validateAttachmentFileMeta,
} from './imageAttachment';

test('validateAttachmentFileMeta memvalidasi tipe MIME dan batas ukuran file', () => {
  assert.equal(validateAttachmentFileMeta('image/jpeg', 200_000).valid, true);
  assert.equal(validateAttachmentFileMeta('image/png', 1_000_000).valid, true);
  assert.equal(validateAttachmentFileMeta('application/pdf', 100_000).valid, false);
  assert.equal(validateAttachmentFileMeta('image/svg+xml', 10_000).valid, false);
  assert.equal(validateAttachmentFileMeta('image/jpeg', 15 * 1024 * 1024).valid, false);
});

test('formatFileSizeLabel dan estimateDataUrlBytes menghitung ukuran yang akurat', () => {
  assert.equal(formatFileSizeLabel(512), '512 B');
  assert.equal(formatFileSizeLabel(1024 * 120), '120 KB');
  assert.equal(estimateDataUrlBytes('data:image/jpeg;base64,AAAA'), 3);
});

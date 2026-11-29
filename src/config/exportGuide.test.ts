import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEPLOY_STEPS,
  FIRESTORE_COLLECTIONS,
  SK_APP_FILES,
  SK_FIREBASE_FILES,
  formatExportGuideMarkdown,
} from './exportGuide';

test('ringkasan deployment memuat daftar berkas client dan konfigurasi Firebase yang lengkap', () => {
  const firebasePaths = SK_FIREBASE_FILES.map((item) => item.path);
  for (const requiredFile of [
    'firebase.json',
    '.firebaserc',
    'firestore.rules',
    'firestore.indexes.json',
    'firebase-blueprint.json',
    '.env.example',
  ]) {
    assert.ok(firebasePaths.includes(requiredFile), `Missing ${requiredFile}`);
  }

  assert.ok(SK_APP_FILES.some((item) => item.path === 'src/lib/firebase.ts'));
  assert.ok(SK_APP_FILES.some((item) => item.path === 'src/services/firestoreChatService.ts'));
  assert.ok(SK_APP_FILES.some((item) => item.path === 'src/services/callService.ts'));
  assert.ok(SK_APP_FILES.some((item) => item.path === 'src/services/messageTransport.ts'));
});

test('koleksi Firestore dan langkah deploy memuat seluruh target wajib', () => {
  const targets = FIRESTORE_COLLECTIONS.map((item) => item.target);
  assert.deepEqual(targets, [
    '/users/{uid}',
    '/settings/app_config',
    '/chats/{chatId}',
    '/chats/{chatId}/messages/{messageId}',
    '/chats/{chatId}/typing/{uid}',
    '/calls/{callId}',
    '/calls/{callId}/candidates/{candidateId}',
  ]);

  assert.equal(DEPLOY_STEPS.length, 4);

  const markdown = formatExportGuideMarkdown();
  assert.ok(markdown.includes('SMessaging — Global Connection'));
  assert.ok(markdown.includes('com-samuderakepri'));
  assert.ok(markdown.includes('firebase.json'));
  assert.ok(markdown.includes('firestore.rules'));
  assert.ok(markdown.includes('firebase deploy'));
});

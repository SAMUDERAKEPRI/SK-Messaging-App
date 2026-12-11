import assert from 'node:assert/strict';
import test from 'node:test';
import type { FirestoreUserDirectoryEntry } from '../services/firestoreChatService';
import type { ChatThread } from '../types/messaging';
import { findSliveTargetMatch, parseSliveIntentFromSearch } from './sliveIntent';

const SAMPLE_USERS: FirestoreUserDirectoryEntry[] = [
  {
    uid: 'uid_buyer',
    displayName: 'Pembeli Demo',
    email: 'buyer@smessaging.web.id',
    bio: '',
    avatarColor: 'bg-sky-600 text-white',
    role: 'member',
    status: 'active',
    isOnline: true,
  },
  {
    uid: 'uid_toko_batam',
    displayName: 'Toko Batam Elektronik',
    username: 'toko_batam',
    handle: '@toko_batam',
    email: 'sales@tokobatam.id',
    phoneNumber: '+6281270001122',
    bio: 'Official Store',
    avatarColor: 'bg-emerald-600 text-white',
    role: 'member',
    status: 'active',
    isOnline: true,
  },
];

const SAMPLE_THREADS: ChatThread[] = [
  {
    id: 'chat_existing_store',
    type: 'private',
    title: 'Warung Kopi Kepri',
    subtitle: 'SLive · Tujuan Obrolan',
    avatarColor: 'bg-indigo-600 text-white',
    isOnline: false,
    isTyping: false,
    lastSeenLabel: 'Siap kirim pesan',
    unreadCount: 0,
    lastMessageAt: 1700000000000,
  },
];

test('parseSliveIntentFromSearch mengambil parameter to, text, dan source secara bersih', () => {
  const parsed = parseSliveIntentFromSearch(
    '?to=toko_batam&text=Halo%20kak%2C%20produk%20ini%20ready%3F&source=slive'
  );
  assert.ok(parsed);
  assert.equal(parsed.to, 'toko_batam');
  assert.equal(parsed.text, 'Halo kak, produk ini ready?');
  assert.equal(parsed.source, 'slive');

  const textOnly = parseSliveIntentFromSearch('?text=Tanya%20ongkir&source=slive');
  assert.ok(textOnly);
  assert.equal(textOnly.to, '');
  assert.equal(textOnly.text, 'Tanya ongkir');

  assert.equal(parseSliveIntentFromSearch(''), null);
  assert.equal(parseSliveIntentFromSearch('?source=slive'), null);
});

test('findSliveTargetMatch mencocokkan username, handle, uid, nama toko, dan thread yang sudah ada', () => {
  const byHandle = findSliveTargetMatch({
    to: '@toko_batam',
    currentUserId: 'uid_buyer',
    directoryUsers: SAMPLE_USERS,
    threads: SAMPLE_THREADS,
  });
  assert.equal(byHandle.kind, 'directory_user');
  if (byHandle.kind === 'directory_user') {
    assert.equal(byHandle.user.uid, 'uid_toko_batam');
  }

  const byUid = findSliveTargetMatch({
    to: 'uid_toko_batam',
    currentUserId: 'uid_buyer',
    directoryUsers: SAMPLE_USERS,
    threads: SAMPLE_THREADS,
  });
  assert.equal(byUid.kind, 'directory_user');

  const byExistingThread = findSliveTargetMatch({
    to: 'warungkopikepri',
    currentUserId: 'uid_buyer',
    directoryUsers: SAMPLE_USERS,
    threads: SAMPLE_THREADS,
  });
  assert.equal(byExistingThread.kind, 'thread');
  if (byExistingThread.kind === 'thread') {
    assert.equal(byExistingThread.thread.id, 'chat_existing_store');
  }

  const unknownStore = findSliveTargetMatch({
    to: 'Toko Baru SLive',
    currentUserId: 'uid_buyer',
    directoryUsers: SAMPLE_USERS,
    threads: SAMPLE_THREADS,
  });
  assert.deepEqual(unknownStore, {
    kind: 'none',
    normalizedTo: 'Toko Baru SLive',
  });
});

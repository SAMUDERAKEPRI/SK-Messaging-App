import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyContactNicknamesToThreads,
  canAdvanceMessageStatus,
  canDeleteGroupThread,
  countGroupThreads,
  countTotalUnread,
  deleteMessageSafely,
  filterAndSortThreads,
  getMessagePreviewSummary,
  getQueuedOutboxMessages,
  removeThreadAndMessagesSafely,
  renameGroupThreadSafely,
  isSystemChatMessage,
  toggleMessageReaction,
  upsertMessageSafely,
} from './messagingLogic';
import type { ChatMessage, ChatThread } from '../types/messaging';

const sampleThreads: ChatThread[] = [
  {
    id: 't1',
    type: 'private',
    title: 'Nadia Kusuma',
    avatarColor: 'bg-sky-700 text-white',
    isOnline: true,
    isTyping: false,
    lastSeenLabel: 'Online',
    unreadCount: 2,
    lastMessageAt: 2000,
  },
  {
    id: 't2',
    type: 'group',
    title: 'Tim Produk SK',
    avatarColor: 'bg-[#0B4F8A] text-white',
    isOnline: true,
    isTyping: false,
    lastSeenLabel: '8 anggota',
    unreadCount: 0,
    lastMessageAt: 3000,
  },
];

const sampleMessages: ChatMessage[] = [
  {
    id: 'm1',
    clientTempId: 'tmp-1',
    threadId: 't1',
    senderId: 'contact-nadia',
    senderName: 'Nadia Kusuma',
    text: 'Cek staging OTP ya',
    timestamp: 1500,
    status: 'delivered',
  },
  {
    id: 'm2',
    clientTempId: 'tmp-2',
    threadId: 't2',
    senderId: 'usr-me',
    senderName: 'Saya',
    text: 'Antrean offline siap dikirim',
    timestamp: 2500,
    status: 'queued',
  },
];

test('filterAndSortThreads menyaring berdasarkan isi pesan, unread, dan grup', () => {
  const allSorted = filterAndSortThreads(sampleThreads, sampleMessages, '', 'all');
  assert.deepEqual(
    allSorted.map((t) => t.id),
    ['t2', 't1']
  );

  const onlyUnread = filterAndSortThreads(sampleThreads, sampleMessages, '', 'unread');
  assert.deepEqual(
    onlyUnread.map((t) => t.id),
    ['t1']
  );

  const onlyGroup = filterAndSortThreads(sampleThreads, sampleMessages, '', 'group');
  assert.deepEqual(
    onlyGroup.map((t) => t.id),
    ['t2']
  );

  const byMessageText = filterAndSortThreads(sampleThreads, sampleMessages, 'staging OTP', 'all');
  assert.deepEqual(
    byMessageText.map((t) => t.id),
    ['t1']
  );
});

test('status pesan hanya bergerak maju dan upsertMessageSafely mencegah duplikasi', () => {
  assert.equal(canAdvanceMessageStatus('queued', 'sending'), true);
  assert.equal(canAdvanceMessageStatus('read', 'sent'), false);

  const afterUpsert = upsertMessageSafely(sampleMessages, {
    id: 'srv-m2',
    clientTempId: 'tmp-2',
    threadId: 't2',
    senderId: 'usr-me',
    senderName: 'Saya',
    text: 'Antrean offline siap dikirim',
    timestamp: 2500,
    status: 'sent',
  });

  assert.equal(afterUpsert.length, 2);
  const updated = afterUpsert.find((m) => m.clientTempId === 'tmp-2');
  assert.equal(updated?.id, 'srv-m2');
  assert.equal(updated?.status, 'sent');
});

test('countTotalUnread, countGroupThreads, dan getQueuedOutboxMessages bekerja akurat', () => {
  assert.equal(countTotalUnread(sampleThreads), 2);
  assert.equal(countGroupThreads(sampleThreads), 1);
  const queued = getQueuedOutboxMessages(sampleMessages, 'usr-me');
  assert.equal(queued.length, 1);
  assert.equal(queued[0]?.clientTempId, 'tmp-2');
});

test('toggleMessageReaction, deleteMessageSafely, dan getMessagePreviewSummary bekerja akurat', () => {
  const reacted = toggleMessageReaction(sampleMessages, 'm1', '👍', 'usr-me');
  assert.deepEqual(reacted[0]?.reactions, { '👍': ['usr-me'] });

  const toggledOff = toggleMessageReaction(reacted, 'm1', '👍', 'usr-me');
  assert.equal(toggledOff[0]?.reactions, undefined);

  const afterDelete = deleteMessageSafely(sampleMessages, 'm1');
  assert.equal(afterDelete.length, 1);
  assert.equal(afterDelete[0]?.id, 'm2');

  const photoMsg: ChatMessage = {
    id: 'm3',
    clientTempId: 'tmp-3',
    threadId: 't1',
    senderId: 'usr-me',
    senderName: 'Saya',
    text: '',
    timestamp: 3000,
    status: 'sent',
    attachment: {
      kind: 'image',
      dataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
      mimeType: 'image/jpeg',
      fileName: 'pelabuhan.jpg',
      sizeBytes: 1200,
    },
  };
  assert.equal(getMessagePreviewSummary(photoMsg, 'usr-me'), 'Anda: Foto');
  assert.equal(
    getMessagePreviewSummary({ ...photoMsg, text: 'Kondisi dermaga' }, 'other'),
    'Foto · Kondisi dermaga'
  );
});

test('applyContactNicknamesToThreads, renameGroupThreadSafely, dan removeThreadAndMessagesSafely bekerja konsisten', () => {
  const renamedContacts = applyContactNicknamesToThreads(sampleThreads, {
    t1: {
      contactUid: 't1',
      nickname: 'Nadia Batam',
      originalName: 'Nadia Kusuma',
    },
  });
  assert.equal(renamedContacts[0]?.title, 'Nadia Batam');
  assert.equal(renamedContacts[0]?.originalTitle, 'Nadia Kusuma');
  assert.equal(renamedContacts[1]?.title, 'Tim Produk SK');

  const restoredContacts = applyContactNicknamesToThreads(renamedContacts, {});
  assert.equal(restoredContacts[0]?.title, 'Nadia Kusuma');

  const renamedGroup = renameGroupThreadSafely(
    sampleThreads,
    't2',
    '  Redaksi   Kepri Utama  '
  );
  assert.equal(renamedGroup[1]?.title, 'Redaksi Kepri Utama');

  const afterRemove = removeThreadAndMessagesSafely(
    sampleThreads,
    sampleMessages,
    't1',
    't1'
  );
  assert.equal(afterRemove.threads.length, 1);
  assert.equal(afterRemove.threads[0]?.id, 't2');
  assert.equal(afterRemove.messages.length, 1);
  assert.equal(afterRemove.messages[0]?.threadId, 't2');
  assert.equal(afterRemove.activeThreadId, 't2');
});

test('canDeleteGroupThread hanya mengizinkan pembuat grup atau admin berstatus active', () => {
  const groupWithCreator: ChatThread = {
    ...sampleThreads[1],
    createdBy: 'usr-creator',
  };
  const groupWithOwnerOnly: ChatThread = {
    ...sampleThreads[1],
    createdBy: undefined,
    ownerId: 'usr-owner',
  };
  const legacyGroupWithoutCreator: ChatThread = {
    ...sampleThreads[1],
    createdBy: undefined,
    ownerId: undefined,
  };

  assert.equal(
    canDeleteGroupThread(groupWithCreator, {
      uid: 'usr-creator',
      role: 'member',
      status: 'active',
    }),
    true
  );
  assert.equal(
    canDeleteGroupThread(groupWithOwnerOnly, {
      uid: 'usr-owner',
      role: 'member',
      status: 'active',
    }),
    true
  );
  assert.equal(
    canDeleteGroupThread(groupWithCreator, {
      uid: 'usr-admin',
      role: 'admin',
      status: 'active',
    }),
    true
  );
  assert.equal(
    canDeleteGroupThread(legacyGroupWithoutCreator, {
      uid: 'usr-admin',
      role: 'admin',
      status: 'active',
    }),
    true
  );

  // Anggota biasa tidak boleh menghapus grup milik orang lain ataupun grup lama tanpa createdBy/ownerId
  assert.equal(
    canDeleteGroupThread(groupWithCreator, {
      uid: 'usr-member',
      role: 'member',
      status: 'active',
    }),
    false
  );
  assert.equal(
    canDeleteGroupThread(legacyGroupWithoutCreator, {
      uid: 'usr-member',
      role: 'member',
      status: 'active',
    }),
    false
  );

  // Akun pending/suspended atau obrolan privat tidak boleh lolos
  assert.equal(
    canDeleteGroupThread(groupWithCreator, {
      uid: 'usr-creator',
      role: 'member',
      status: 'pending',
    }),
    false
  );
  assert.equal(
    canDeleteGroupThread(groupWithCreator, {
      uid: 'usr-admin',
      role: 'admin',
      status: 'suspended',
    }),
    false
  );
  assert.equal(
    canDeleteGroupThread(sampleThreads[0], {
      uid: 'usr-admin',
      role: 'admin',
      status: 'active',
    }),
    false
  );
});

test('getMessagePreviewSummary membersihkan prefix lama dan menampilkan label ringkas untuk balasan status', () => {
  const legacyReply: ChatMessage = {
    id: 'm-legacy',
    clientTempId: 'tmp-legacy',
    threadId: 't1',
    senderId: 'usr-me',
    senderName: 'Saya',
    text: '[Replied to Status: "Foto Batam"] ❤️',
    timestamp: 4000,
    status: 'sent',
  };
  assert.equal(getMessagePreviewSummary(legacyReply, 'usr-me', 'id'), 'Anda: Status · ❤️');
  assert.equal(getMessagePreviewSummary(legacyReply, 'usr-me', 'en'), 'You: Status · ❤️');
  assert.equal(getMessagePreviewSummary(legacyReply, 'usr-other', 'en'), 'Status · ❤️');
});

test('isSystemChatMessage mendeteksi flag isSystem, prefix grp_init/welcome, serta teks pembuatan grup tanpa menandai chat biasa', () => {
  assert.equal(
    isSystemChatMessage({
      ...sampleMessages[0],
      isSystem: true,
    }),
    true
  );
  assert.equal(
    isSystemChatMessage({
      ...sampleMessages[0],
      id: 'grp_init_1700000',
    }),
    true
  );
  assert.equal(
    isSystemChatMessage({
      ...sampleMessages[0],
      clientTempId: 'welcome_1700000',
    }),
    true
  );
  assert.equal(
    isSystemChatMessage({
      ...sampleMessages[0],
      text: 'Grup "Tim Produk SK" dibuat dengan 4 anggota.',
    }),
    true
  );
  assert.equal(isSystemChatMessage(sampleMessages[0]), false);
});


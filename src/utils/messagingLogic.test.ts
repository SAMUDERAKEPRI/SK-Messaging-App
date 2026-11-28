import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAdvanceMessageStatus,
  countGroupThreads,
  countTotalUnread,
  deleteMessageSafely,
  filterAndSortThreads,
  getMessagePreviewSummary,
  getQueuedOutboxMessages,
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

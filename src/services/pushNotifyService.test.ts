import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PUSH_NOTIFY_URL,
  normalizePushRecipientUids,
  resolvePushNotifyUrl,
  triggerRemotePushNotification,
} from './pushNotifyService';

test('normalizePushRecipientUids memfilter UID pengirim, string kosong, dan menduplikasi', () => {
  const result = normalizePushRecipientUids(
    ['user_a', '  ', 'user_b', 'user_a', 'sender_1', ' user_b '],
    'sender_1'
  );
  assert.deepEqual(result, ['user_a', 'user_b']);
});

test('resolvePushNotifyUrl mengembalikan endpoint produksi default ketika env override tidak disetel', () => {
  assert.equal(resolvePushNotifyUrl(), DEFAULT_PUSH_NOTIFY_URL);
});

test('triggerRemotePushNotification aman non-blocking saat user belum login atau penerima kosong', async () => {
  await assert.doesNotReject(() =>
    triggerRemotePushNotification({
      kind: 'message',
      recipientUids: [],
      title: 'Test',
      body: 'Halo',
      threadId: 'chat_1',
    })
  );
});

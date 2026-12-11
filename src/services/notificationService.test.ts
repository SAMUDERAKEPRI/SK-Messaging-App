import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatCallNotificationCopy,
  formatMessageNotificationCopy,
  getCallNotificationId,
  getMessageNotificationId,
  parseNotificationLaunchParams,
} from './notificationService';
import {
  playMessageNotificationSound,
  startIncomingCallRingtone,
  stopIncomingCallRingtone,
} from './notificationSound';

test('deterministic notification IDs stay positive and distinct for messages vs calls', () => {
  const msgId1 = getMessageNotificationId('msg_alpha_1');
  const msgId2 = getMessageNotificationId('msg_alpha_2');
  const callId1 = getCallNotificationId('call_alpha_1');

  assert.equal(msgId1, getMessageNotificationId('msg_alpha_1'));
  assert.notEqual(msgId1, msgId2);
  assert.ok(msgId1 >= 10_000 && msgId1 < 1_000_000_000);
  assert.ok(callId1 >= 1_000_000_000);
});

test('formatMessageNotificationCopy formats direct, group, and photo messages clearly', () => {
  const direct = formatMessageNotificationCopy({
    senderName: 'Budi Santoso',
    text: 'Halo, rapat dimulai sebentar lagi.',
  });
  assert.equal(direct.title, 'Budi Santoso');
  assert.equal(direct.body, 'Halo, rapat dimulai sebentar lagi.');

  const groupPhoto = formatMessageNotificationCopy({
    senderName: 'Nadia',
    threadTitle: 'Tim Kepri',
    isGroup: true,
    hasAttachment: true,
    text: '',
  });
  assert.equal(groupPhoto.title, 'Nadia · Tim Kepri');
  assert.equal(groupPhoto.body, 'Mengirim foto');
});

test('formatCallNotificationCopy labels audio vs video incoming calls clearly', () => {
  const audio = formatCallNotificationCopy({
    callerName: 'Ardiansyah',
    callType: 'audio',
  });
  assert.equal(audio.title, 'Panggilan Suara Masuk');
  assert.match(audio.body, /Ardiansyah menelepon/);

  const video = formatCallNotificationCopy({
    callerName: 'Nadia',
    callType: 'video',
  });
  assert.equal(video.title, 'Panggilan Video Masuk');
  assert.match(video.body, /Nadia menelepon/);
});

test('parseNotificationLaunchParams parses threadId, callId, and callAction safely', () => {
  const msgLaunch = parseNotificationLaunchParams('?app=1&threadId=chat_123');
  assert.deepEqual(msgLaunch, {
    threadId: 'chat_123',
    callId: undefined,
    callAction: undefined,
  });

  const callLaunch = parseNotificationLaunchParams('?app=1&callId=call_9&callAction=accept');
  assert.deepEqual(callLaunch, {
    threadId: undefined,
    callId: 'call_9',
    callAction: 'accept',
  });

  const invalidAction = parseNotificationLaunchParams('?callId=call_9&callAction=invalid');
  assert.equal(invalidAction.callAction, undefined);
});

test('notificationSound functions are safe no-ops in non-browser SSR/Node environments', () => {
  assert.doesNotThrow(() => {
    playMessageNotificationSound();
    startIncomingCallRingtone('call_ssr_test');
    stopIncomingCallRingtone();
  });
});

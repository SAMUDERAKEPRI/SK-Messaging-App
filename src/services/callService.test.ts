import test from 'node:test';
import assert from 'node:assert/strict';
import { getIceServers, mapMediaPermissionError } from './callService';
import { getCallNotificationId, getMessageNotificationId } from './notificationService';

test('getIceServers selalu menyertakan STUN publik Google & Cloudflare serta menggabungkan server TURN tambahan', () => {
  const servers = getIceServers([
    {
      urls: ['turn:turn.example.com:3478?transport=udp', 'turns:turn.example.com:5349?transport=tcp'],
      username: 'sk-user',
      credential: 'sk-secret-value',
    },
  ]);
  assert.ok(servers.length >= 2);
  const stunUrls = servers[0]?.urls;
  assert.ok(
    Array.isArray(stunUrls) &&
      stunUrls.some((url) => url.includes('stun:stun.l.google.com:19302')) &&
      stunUrls.some((url) => url.includes('stun:stun.cloudflare.com:3478'))
  );
  const turnServer = servers.find((s) =>
    Array.isArray(s.urls)
      ? s.urls.some((u) => u.startsWith('turn:'))
      : typeof s.urls === 'string' && s.urls.startsWith('turn:')
  );
  assert.ok(turnServer);
  assert.equal(turnServer.username, 'sk-user');
});

test('getMessageNotificationId dan getCallNotificationId menghasilkan ID integer positif deterministik dan tidak bentrok', () => {
  const msgId1 = getMessageNotificationId('msg_abc_123');
  const msgId2 = getMessageNotificationId('msg_abc_123');
  const callId1 = getCallNotificationId('call_xyz_789');

  assert.equal(msgId1, msgId2);
  assert.ok(Number.isInteger(msgId1) && msgId1 > 0);
  assert.ok(Number.isInteger(callId1) && callId1 > 0);
  assert.notEqual(msgId1, callId1);
});

test('mapMediaPermissionError mengembalikan pesan bahasa Indonesia yang jelas sesuai jenis error perangkat', () => {
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      mediaDevices: {
        getUserMedia: async () => {
          throw new Error('stub');
        },
      },
    },
  });

  try {
    const denied = mapMediaPermissionError({ name: 'NotAllowedError' }, 'video');
    assert.ok(denied.includes('Izin kamera & mikrofon ditolak'));

    const missingMic = mapMediaPermissionError({ name: 'NotFoundError' }, 'audio');
    assert.ok(missingMic.includes('Mikrofon tidak ditemukan'));

    const busyCam = mapMediaPermissionError({ name: 'NotReadableError' }, 'video');
    assert.ok(busyCam.includes('sedang digunakan oleh aplikasi lain'));
  } finally {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: originalNavigator,
    });
  }
});

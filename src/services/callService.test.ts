import test from 'node:test';
import assert from 'node:assert/strict';
import { getIceServers, mapMediaPermissionError } from './callService';

test('getIceServers selalu menyertakan STUN publik Google sebagai default', () => {
  const servers = getIceServers();
  assert.ok(servers.length >= 1);
  const stunUrls = servers[0]?.urls;
  assert.ok(
    Array.isArray(stunUrls) &&
      stunUrls.some((url) => url.includes('stun:stun.l.google.com:19302'))
  );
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

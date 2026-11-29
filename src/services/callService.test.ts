import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getIceServers,
  mapMediaPermissionError,
  resolveIceServers,
  WebRTCCallSession,
} from './callService';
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

test('resolveIceServers mengembalikan daftar server ICE valid termasuk saat tanpa endpoint TURN eksternal', async () => {
  const servers = await resolveIceServers();
  assert.ok(Array.isArray(servers) && servers.length >= 1);
  assert.ok(servers[0]?.urls);
});

test('WebRTCCallSession menggabungkan track audio & video yang datang terpisah meski event.streams kosong serta menaikkan remoteStreamRevision saat unmute', () => {
  class StubMediaStream {
    private tracks: MediaStreamTrack[];
    constructor(tracks: MediaStreamTrack[] = []) {
      this.tracks = [...tracks];
    }
    getTracks() {
      return [...this.tracks];
    }
    getVideoTracks() {
      return this.tracks.filter((t) => t.kind === 'video');
    }
    getAudioTracks() {
      return this.tracks.filter((t) => t.kind === 'audio');
    }
  }

  const makeStubTrack = (id: string, kind: 'audio' | 'video') => {
    const listeners = new Map<string, Set<() => void>>();
    return {
      id,
      kind,
      enabled: true,
      readyState: 'live' as MediaStreamTrackState,
      addEventListener(type: string, cb: () => void) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(cb);
      },
      removeEventListener(type: string, cb: () => void) {
        listeners.get(type)?.delete(cb);
      },
      dispatch(type: string) {
        for (const cb of listeners.get(type) ?? []) cb();
      },
    };
  };

  const originalMediaStream = globalThis.MediaStream;
  Object.defineProperty(globalThis, 'MediaStream', {
    configurable: true,
    value: StubMediaStream,
  });

  try {
    const snapshots: Array<{
      remoteStream: MediaStream | null;
      remoteStreamRevision: number;
    }> = [];

    const session = new WebRTCCallSession({
      callId: 'test_call_1',
      callType: 'video',
      currentUid: 'caller_1',
      onSnapshotChange: (snap) => {
        snapshots.push({
          remoteStream: snap.remoteStream,
          remoteStreamRevision: snap.remoteStreamRevision,
        });
      },
    });

    const handleIncomingTrack = (
      session as unknown as {
        handleIncomingTrack: (event: {
          track?: MediaStreamTrack | null;
          streams?: readonly MediaStream[] | null;
        }) => void;
      }
    ).handleIncomingTrack.bind(session);

    const audioTrack = makeStubTrack('trk_audio_1', 'audio');
    const videoTrack = makeStubTrack('trk_video_1', 'video');

    // Simulasi event.streams kosong saat audio masuk lebih dulu
    handleIncomingTrack({
      track: audioTrack as unknown as MediaStreamTrack,
      streams: [],
    });
    assert.equal(snapshots.length, 1);
    assert.equal(snapshots[0].remoteStream?.getTracks().length, 1);
    assert.equal(snapshots[0].remoteStreamRevision, 1);

    // Simulasi track video menyusul terlambat dengan streams[0] belum memuat track video
    const staleStream = new StubMediaStream([audioTrack as unknown as MediaStreamTrack]);
    handleIncomingTrack({
      track: videoTrack as unknown as MediaStreamTrack,
      streams: [staleStream as unknown as MediaStream],
    });
    assert.equal(snapshots.length, 2);
    const streamAfterVideo = snapshots[1].remoteStream;
    assert.ok(streamAfterVideo);
    assert.equal(streamAfterVideo.getAudioTracks().length, 1);
    assert.equal(streamAfterVideo.getVideoTracks().length, 1);
    assert.equal(snapshots[1].remoteStreamRevision, 2);

    // Saat video track unmute, revisi naik namun referensi remoteStream dipertahankan agar srcObject tidak ter-reset
    videoTrack.dispatch('unmute');
    assert.equal(snapshots.length, 3);
    assert.equal(snapshots[2].remoteStream, streamAfterVideo);
    assert.equal(snapshots[2].remoteStreamRevision, 3);
  } finally {
    Object.defineProperty(globalThis, 'MediaStream', {
      configurable: true,
      value: originalMediaStream,
    });
  }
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

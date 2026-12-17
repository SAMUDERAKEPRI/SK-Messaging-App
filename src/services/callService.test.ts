import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getIceServers,
  mapCallErrorMessage,
  mapMediaPermissionError,
  resolveIceServers,
  tuneCallSdp,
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

test('WebRTCCallSession.switchCamera mengganti facingMode, membuat MediaStream baru, menghentikan track lama, dan memperbarui RTCRtpSender', async () => {
  class StubSwitchStream {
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
    removeTrack(track: MediaStreamTrack) {
      this.tracks = this.tracks.filter((t) => t !== track);
    }
  }

  const makeTrack = (
    id: string,
    kind: 'audio' | 'video',
    settings: { deviceId?: string; facingMode?: 'user' | 'environment' } = {}
  ) => {
    let stopped = false;
    return {
      id,
      kind,
      enabled: true,
      readyState: 'live' as MediaStreamTrackState,
      get isStopped() {
        return stopped;
      },
      stop() {
        stopped = true;
        this.readyState = 'ended';
      },
      getSettings() {
        return settings;
      },
    };
  };

  const originalMediaStream = globalThis.MediaStream;
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, 'MediaStream', {
    configurable: true,
    value: StubSwitchStream,
  });

  const frontTrack = makeTrack('cam_front_1', 'video', { deviceId: 'dev-front', facingMode: 'user' });
  const rearTrack = makeTrack('cam_rear_1', 'video', { deviceId: 'dev-rear', facingMode: 'environment' });
  const audioTrack = makeTrack('mic_1', 'audio');

  let replaceTrackCalls: MediaStreamTrack[] = [];
  let getUserMediaCalls = 0;

  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      mediaDevices: {
        enumerateDevices: async () => [
          { kind: 'videoinput', deviceId: 'dev-front', label: 'Front Camera' },
          { kind: 'videoinput', deviceId: 'dev-rear', label: 'Back Camera' },
        ],
        getUserMedia: async (constraints: MediaStreamConstraints) => {
          getUserMediaCalls += 1;
          const videoCfg = constraints.video as MediaTrackConstraints;
          const requestedExactFacing =
            typeof videoCfg.facingMode === 'object' && 'exact' in videoCfg.facingMode
              ? videoCfg.facingMode.exact
              : undefined;
          // Simulasi hardware kamera Android mengunci kamera sebelum track lama dihentikan
          if (!frontTrack.isStopped && requestedExactFacing === 'environment') {
            throw { name: 'NotReadableError' };
          }
          return new StubSwitchStream([rearTrack as unknown as MediaStreamTrack]);
        },
      },
    },
  });

  try {
    const snapshots: Array<{
      localStream: MediaStream | null;
      facingMode: 'user' | 'environment';
      isSwitchingCamera?: boolean;
      errorMessage?: string;
    }> = [];

    const session = new WebRTCCallSession({
      callId: 'switch_cam_test',
      callType: 'video',
      currentUid: 'u1',
      onSnapshotChange: (snap) => {
        snapshots.push({
          localStream: snap.localStream,
          facingMode: snap.facingMode,
          isSwitchingCamera: snap.isSwitchingCamera,
          errorMessage: snap.errorMessage,
        });
      },
    });

    const initialStream = new StubSwitchStream([
      audioTrack as unknown as MediaStreamTrack,
      frontTrack as unknown as MediaStreamTrack,
    ]);

    const internal = session as unknown as {
      localStream: MediaStream | null;
      pc: {
        getSenders: () => Array<{ track: MediaStreamTrack | null; replaceTrack: (t: MediaStreamTrack) => Promise<void> }>;
      } | null;
    };
    internal.localStream = initialStream as unknown as MediaStream;
    internal.pc = {
      getSenders: () => [
        {
          track: frontTrack as unknown as MediaStreamTrack,
          replaceTrack: async (newTrack: MediaStreamTrack) => {
            replaceTrackCalls.push(newTrack);
          },
        },
      ],
    };

    await session.switchCamera();

    assert.ok(getUserMediaCalls >= 2);
    assert.equal(frontTrack.isStopped, true);
    assert.equal(replaceTrackCalls.length, 1);
    assert.equal(replaceTrackCalls[0], rearTrack as unknown as MediaStreamTrack);
    assert.notEqual(internal.localStream, initialStream as unknown as MediaStream);
    assert.equal(internal.localStream?.getVideoTracks()[0], rearTrack as unknown as MediaStreamTrack);

    const lastSnap = snapshots[snapshots.length - 1];
    assert.equal(lastSnap.facingMode, 'environment');
    assert.equal(lastSnap.isSwitchingCamera, false);
    assert.equal(lastSnap.errorMessage, undefined);
  } finally {
    Object.defineProperty(globalThis, 'MediaStream', {
      configurable: true,
      value: originalMediaStream,
    });
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: originalNavigator,
    });
  }
});

test('WebRTCCallSession.switchCamera mempertahankan kamera aktif jika perangkat hanya memiliki 1 kamera', async () => {
  class StubSingleStream {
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
    removeTrack(track: MediaStreamTrack) {
      this.tracks = this.tracks.filter((t) => t !== track);
    }
  }

  let stopped = false;
  const frontTrack = {
    id: 'only_cam',
    kind: 'video',
    enabled: true,
    readyState: 'live' as MediaStreamTrackState,
    stop() {
      stopped = true;
    },
    getSettings() {
      return { deviceId: 'dev-only', facingMode: 'user' };
    },
  };

  const originalMediaStream = globalThis.MediaStream;
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, 'MediaStream', {
    configurable: true,
    value: StubSingleStream,
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      mediaDevices: {
        enumerateDevices: async () => [
          { kind: 'videoinput', deviceId: 'dev-only', label: 'Integrated Webcam' },
        ],
        getUserMedia: async () => {
          throw { name: 'OverconstrainedError' };
        },
      },
    },
  });

  try {
    const session = new WebRTCCallSession({
      callId: 'single_cam_test',
      callType: 'video',
      currentUid: 'u1',
      onSnapshotChange: () => {},
    });
    const internal = session as unknown as { localStream: MediaStream | null };
    internal.localStream = new StubSingleStream([
      frontTrack as unknown as MediaStreamTrack,
    ]) as unknown as MediaStream;

    await assert.rejects(
      () => session.switchCamera(),
      /Tidak ada kamera lain yang tersedia/
    );
    assert.equal(stopped, false);
  } finally {
    Object.defineProperty(globalThis, 'MediaStream', {
      configurable: true,
      value: originalMediaStream,
    });
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: originalNavigator,
    });
  }
});

test('tuneCallSdp mengaktifkan Opus FEC tanpa membatasi bitrate audio dan hanya membatasi video saat dataSaverMode aktif', () => {
  const sampleSdp = [
    'v=0',
    'o=- 123 2 IN IP4 127.0.0.1',
    's=-',
    'm=audio 9 UDP/TLS/RTP/SAVPF 111 0',
    'c=IN IP4 0.0.0.0',
    'a=rtpmap:111 opus/48000/2',
    'a=fmtp:111 minptime=10',
    'm=video 9 UDP/TLS/RTP/SAVPF 96',
    'c=IN IP4 0.0.0.0',
    'a=rtpmap:96 VP8/90000',
  ].join('\r\n');

  const normalVideoSdp = tuneCallSdp(sampleSdp, {
    dataSaverMode: false,
    isVideoCall: true,
  });
  assert.match(normalVideoSdp, /a=fmtp:111 minptime=10;useinbandfec=1;usedtx=0/);
  assert.equal(normalVideoSdp.includes('b=AS:'), false);

  const dataSaverVideoSdp = tuneCallSdp(sampleSdp, {
    dataSaverMode: true,
    isVideoCall: true,
  });
  const [audioSection, videoSection] = dataSaverVideoSdp.split('m=video ');
  assert.equal(audioSection.includes('b=AS:'), false);
  assert.match(audioSection, /useinbandfec=1/);
  assert.match(videoSection, /c=IN IP4 0\.0\.0\.0\r\nb=AS:350/);
});

test('WebRTCCallSession.setPeerOnline beralih antara phase calling dan ringing secara real-time sebelum tersambung', () => {
  const phases: string[] = [];
  const session = new WebRTCCallSession({
    callId: 'call_presence_test',
    callType: 'audio',
    currentUid: 'caller_1',
    onSnapshotChange: (snap) => {
      phases.push(snap.phase);
    },
  });

  session.setPeerOnline(false);
  session.setPeerOnline(true);
  assert.deepEqual(phases, ['calling', 'ringing']);
});

test('mapCallErrorMessage mengubah JSON FirestoreErrorInfo dan error izin/jaringan menjadi pesan ramah ID/EN tanpa membocorkan JSON mentah', () => {
  const rawFirestoreJson = JSON.stringify({
    error: 'Missing or insufficient permissions.',
    operationType: 'create',
    path: 'calls/call_abc',
    authInfo: { userId: '53Gazt2krLMHJMgChPzDUah1Or33', email: 'ronnypaslan@gmail.com' },
  });

  const permId = mapCallErrorMessage(new Error(rawFirestoreJson), false);
  assert.equal(permId.startsWith('{'), false);
  assert.doesNotMatch(permId, /operationType|authInfo|ronnypaslan/);
  assert.match(permId, /Izin panggilan ditolak/);

  const permEn = mapCallErrorMessage({ code: 'permission-denied' }, true);
  assert.match(permEn, /Call permission was denied/);

  const unauthId = mapCallErrorMessage({ code: 'unauthenticated' }, false);
  assert.match(unauthId, /Sesi login Anda belum siap/);

  const netEn = mapCallErrorMessage(new Error('FirebaseError: unavailable offline'), true);
  assert.equal(netEn.includes('FirebaseError'), false);
  assert.match(netEn, /Network connection to the call server is interrupted/);

  const truncatedJson = '{"error":"Missing or insufficient permissions.","authInfo":{"userId":"abc"';
  const fallbackSafe = mapCallErrorMessage(truncatedJson, false);
  assert.equal(fallbackSafe.startsWith('{'), false);
  assert.match(fallbackSafe, /Izin panggilan ditolak/);
});



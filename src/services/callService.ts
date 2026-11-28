import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  requireFirebaseServices,
} from '../lib/firebase';
import type {
  CallIceCandidate,
  CallRecord,
  CallSessionDescription,
  CallStatus,
  CallType,
  UserProfile,
} from '../types/messaging';

export type CallSessionPhase =
  | 'ringing'
  | 'connecting'
  | 'connected'
  | 'rejected'
  | 'missed'
  | 'ended'
  | 'error';

export interface CallSessionSnapshot {
  callId: string;
  phase: CallSessionPhase;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  isMuted: boolean;
  isCameraOff: boolean;
  facingMode: 'user' | 'environment';
  errorMessage?: string;
}

function readViteEnv(getter: () => unknown): string {
  try {
    const val = getter();
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

export function getIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    {
      urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'],
    },
  ];

  const turnUrlsRaw = readViteEnv(() => import.meta.env.VITE_TURN_URLS);
  const turnUsername = readViteEnv(() => import.meta.env.VITE_TURN_USERNAME);
  const turnCredential = readViteEnv(() => import.meta.env.VITE_TURN_CREDENTIAL);

  if (turnUrlsRaw) {
    const urls = turnUrlsRaw
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      servers.push({
        urls: urls.length === 1 ? urls[0] : urls,
        ...(turnUsername ? { username: turnUsername } : {}),
        ...(turnCredential ? { credential: turnCredential } : {}),
      });
    }
  }

  return servers;
}

export function mapMediaPermissionError(error: unknown, callType: CallType): string {
  const deviceLabel = callType === 'video' ? 'kamera & mikrofon' : 'mikrofon';
  const deviceTitle = callType === 'video' ? 'Kamera atau mikrofon' : 'Mikrofon';

  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    return `Peramban tidak mendukung akses ${deviceLabel} pada koneksi ini. Pastikan halaman dibuka melalui HTTPS.`;
  }

  const name =
    typeof error === 'object' && error !== null && 'name' in error
      ? String((error as { name?: unknown }).name)
      : '';

  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return `Izin ${deviceLabel} ditolak. Aktifkan izin ${deviceLabel} di pengaturan situs peramban Anda lalu coba lagi.`;
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return `${deviceTitle} tidak ditemukan pada perangkat Anda.`;
    case 'NotReadableError':
    case 'TrackStartError':
      return `${deviceTitle} sedang digunakan oleh aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.`;
    case 'OverconstrainedError':
      return 'Perangkat kamera tidak mendukung konfigurasi video yang diminta.';
    default:
      return error instanceof Error && error.message
        ? error.message
        : `Gagal mengakses ${deviceLabel}.`;
  }
}

export async function requestLocalMedia(
  callType: CallType,
  options?: {
    dataSaverMode?: boolean;
    facingMode?: 'user' | 'environment';
    deviceId?: string;
  }
): Promise<MediaStream> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    throw new Error(mapMediaPermissionError(null, callType));
  }

  const facingMode = options?.facingMode ?? 'user';
  const videoConstraint: boolean | MediaTrackConstraints =
    callType !== 'video'
      ? false
      : options?.deviceId
        ? {
            deviceId: { exact: options.deviceId },
            ...(options.dataSaverMode
              ? { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 18 } }
              : { width: { ideal: 1280 }, height: { ideal: 720 } }),
          }
        : options?.dataSaverMode
          ? {
              facingMode,
              width: { ideal: 640 },
              height: { ideal: 360 },
              frameRate: { ideal: 18 },
            }
          : {
              facingMode,
              width: { ideal: 1280 },
              height: { ideal: 720 },
            };

  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: videoConstraint,
    });
  } catch (err) {
    throw new Error(mapMediaPermissionError(err, callType));
  }
}

function toMillis(value: unknown): number | undefined {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return undefined;
}

function parseSdp(raw: unknown): CallSessionDescription | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (
    (obj.type === 'offer' || obj.type === 'answer') &&
    typeof obj.sdp === 'string' &&
    obj.sdp.length > 0
  ) {
    return { type: obj.type, sdp: obj.sdp };
  }
  return null;
}

function normalizeCallStatus(raw: unknown): CallStatus {
  if (
    raw === 'ringing' ||
    raw === 'accepted' ||
    raw === 'rejected' ||
    raw === 'ended' ||
    raw === 'missed'
  ) {
    return raw;
  }
  return 'ended';
}

function mapCallDoc(id: string, data: Record<string, unknown>): CallRecord {
  return {
    id,
    callerId: typeof data.callerId === 'string' ? data.callerId : '',
    callerName: typeof data.callerName === 'string' ? data.callerName : 'Anggota SK',
    callerPhotoURL:
      typeof data.callerPhotoURL === 'string' && data.callerPhotoURL
        ? data.callerPhotoURL
        : undefined,
    calleeId: typeof data.calleeId === 'string' ? data.calleeId : '',
    calleeName: typeof data.calleeName === 'string' ? data.calleeName : 'Anggota SK',
    callType: data.callType === 'video' ? 'video' : 'audio',
    status: normalizeCallStatus(data.status),
    offer: parseSdp(data.offer),
    answer: parseSdp(data.answer),
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
    endedAt: toMillis(data.endedAt),
  };
}

export function subscribeIncomingCalls(
  currentUid: string,
  onIncoming: (calls: CallRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured) {
    return () => {};
  }
  const { db } = requireFirebaseServices();
  const path = 'calls';
  let activeUnsub: Unsubscribe | null = null;
  let unmounted = false;

  const attachFallback = () => {
    if (unmounted) return;
    const fallbackQ = query(
      collection(db, path),
      where('calleeId', '==', currentUid)
    );
    activeUnsub = onSnapshot(
      fallbackQ,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => mapCallDoc(d.id, d.data() as Record<string, unknown>))
          .filter((c) => c.status === 'ringing' && c.offer != null)
          .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
        onIncoming(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  };

  const primaryQ = query(
    collection(db, path),
    where('calleeId', '==', currentUid),
    where('status', '==', 'ringing')
  );

  activeUnsub = onSnapshot(
    primaryQ,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapCallDoc(d.id, d.data() as Record<string, unknown>))
        .filter((c) => c.status === 'ringing' && c.offer != null)
        .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
      onIncoming(list);
    },
    (error) => {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'failed-precondition') {
        activeUnsub?.();
        attachFallback();
        return;
      }
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return () => {
    unmounted = true;
    activeUnsub?.();
  };
}

export async function rejectIncomingCall(callId: string): Promise<void> {
  if (!isFirebaseConfigured || !callId) return;
  const { db } = requireFirebaseServices();
  const path = `calls/${callId}`;
  try {
    await updateDoc(doc(db, 'calls', callId), {
      status: 'rejected',
      endedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export class WebRTCCallSession {
  readonly callId: string;
  readonly callType: CallType;
  private readonly currentUid: string;
  private readonly dataSaverMode: boolean;
  private readonly onSnapshotChange: (snapshot: CallSessionSnapshot) => void;

  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private unsubCall: Unsubscribe | null = null;
  private unsubCandidates: Unsubscribe | null = null;
  private ringTimeoutId: number | null = null;

  private isMuted = false;
  private isCameraOff = false;
  private facingMode: 'user' | 'environment' = 'user';
  private phase: CallSessionPhase = 'ringing';
  private errorMessage: string | undefined;
  private callDocCreated = false;
  private disposed = false;
  private latestRemoteStatus: CallStatus = 'ringing';

  private pendingLocalCandidates: CallIceCandidate[] = [];
  private pendingRemoteCandidates: RTCIceCandidateInit[] = [];
  private seenCandidateIds = new Set<string>();

  constructor(params: {
    callId: string;
    callType: CallType;
    currentUid: string;
    dataSaverMode?: boolean;
    onSnapshotChange: (snapshot: CallSessionSnapshot) => void;
  }) {
    this.callId = params.callId;
    this.callType = params.callType;
    this.currentUid = params.currentUid;
    this.dataSaverMode = Boolean(params.dataSaverMode);
    this.onSnapshotChange = params.onSnapshotChange;
  }

  private emit() {
    if (this.disposed) return;
    this.onSnapshotChange({
      callId: this.callId,
      phase: this.phase,
      localStream: this.localStream,
      remoteStream: this.remoteStream,
      isMuted: this.isMuted,
      isCameraOff: this.isCameraOff,
      facingMode: this.facingMode,
      errorMessage: this.errorMessage,
    });
  }

  private createPeerConnection(): RTCPeerConnection {
    const { db } = requireFirebaseServices();
    const pc = new RTCPeerConnection({ iceServers: getIceServers() });
    this.remoteStream = new MediaStream();

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.ontrack = (event) => {
      if (!this.remoteStream) {
        this.remoteStream = new MediaStream();
      }
      if (event.streams && event.streams[0]) {
        for (const track of event.streams[0].getTracks()) {
          if (!this.remoteStream.getTracks().some((t) => t.id === track.id)) {
            this.remoteStream.addTrack(track);
          }
        }
      } else if (event.track) {
        if (!this.remoteStream.getTracks().some((t) => t.id === event.track.id)) {
          this.remoteStream.addTrack(event.track);
        }
      }
      this.emit();
    };

    pc.onicecandidate = (event) => {
      if (!event.candidate || this.disposed) return;
      const payload: CallIceCandidate = {
        candidate: event.candidate.candidate.slice(0, 2000),
        sdpMid: event.candidate.sdpMid ? event.candidate.sdpMid.slice(0, 64) : null,
        sdpMLineIndex:
          typeof event.candidate.sdpMLineIndex === 'number'
            ? event.candidate.sdpMLineIndex
            : null,
        senderId: this.currentUid,
      };
      if (!this.callDocCreated) {
        this.pendingLocalCandidates.push(payload);
        return;
      }
      void this.writeIceCandidate(db, payload);
    };

    pc.onconnectionstatechange = () => {
      if (this.disposed) return;
      if (pc.connectionState === 'connected') {
        this.clearRingTimeout();
        this.phase = 'connected';
        this.emit();
      } else if (pc.connectionState === 'failed') {
        this.phase = 'error';
        this.errorMessage = 'Koneksi WebRTC gagal tersambung. Periksa jaringan Anda.';
        this.emit();
      } else if (pc.connectionState === 'disconnected' && this.phase === 'connected') {
        this.phase = 'connecting';
        this.emit();
      }
    };

    this.pc = pc;
    return pc;
  }

  private async writeIceCandidate(
    db: ReturnType<typeof requireFirebaseServices>['db'],
    payload: CallIceCandidate
  ): Promise<void> {
    if (!payload.candidate) return;
    const path = `calls/${this.callId}/candidates`;
    try {
      await addDoc(collection(db, 'calls', this.callId, 'candidates'), {
        candidate: payload.candidate,
        sdpMid: payload.sdpMid ?? null,
        sdpMLineIndex: payload.sdpMLineIndex ?? null,
        senderId: payload.senderId,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Abaikan error kandidat ICE terlambat jika panggilan sudah ditutup.
      void path;
    }
  }

  private async flushLocalCandidates(): Promise<void> {
    if (this.pendingLocalCandidates.length === 0) return;
    const { db } = requireFirebaseServices();
    const list = [...this.pendingLocalCandidates];
    this.pendingLocalCandidates = [];
    for (const candidate of list) {
      await this.writeIceCandidate(db, candidate);
    }
  }

  private async flushRemoteCandidates(): Promise<void> {
    if (!this.pc || !this.pc.remoteDescription || this.pendingRemoteCandidates.length === 0) {
      return;
    }
    const list = [...this.pendingRemoteCandidates];
    this.pendingRemoteCandidates = [];
    for (const cand of list) {
      try {
        await this.pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // Abaikan kandidat ICE usang.
      }
    }
  }

  private subscribeCandidates(): void {
    const { db } = requireFirebaseServices();
    const path = `calls/${this.callId}/candidates`;
    this.unsubCandidates = onSnapshot(
      collection(db, 'calls', this.callId, 'candidates'),
      (snapshot) => {
        for (const docSnap of snapshot.docs) {
          if (this.seenCandidateIds.has(docSnap.id)) continue;
          this.seenCandidateIds.add(docSnap.id);

          const data = docSnap.data();
          if (data.senderId === this.currentUid || typeof data.candidate !== 'string') {
            continue;
          }
          const candInit: RTCIceCandidateInit = {
            candidate: data.candidate,
            sdpMid: typeof data.sdpMid === 'string' ? data.sdpMid : undefined,
            sdpMLineIndex:
              typeof data.sdpMLineIndex === 'number' ? data.sdpMLineIndex : undefined,
          };

          if (this.pc && this.pc.remoteDescription) {
            void this.pc.addIceCandidate(new RTCIceCandidate(candInit)).catch(() => {});
          } else {
            this.pendingRemoteCandidates.push(candInit);
          }
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch {
          // Jangan timpa UI jika listener berhenti saat panggilan selesai.
        }
      }
    );
  }

  private clearRingTimeout(): void {
    if (this.ringTimeoutId !== null) {
      window.clearTimeout(this.ringTimeoutId);
      this.ringTimeoutId = null;
    }
  }

  async startOutgoing(params: {
    caller: UserProfile;
    calleeId: string;
    calleeName: string;
  }): Promise<void> {
    const { db } = requireFirebaseServices();
    this.phase = 'ringing';
    this.emit();

    this.localStream = await requestLocalMedia(this.callType, {
      dataSaverMode: this.dataSaverMode,
      facingMode: this.facingMode,
    });
    this.emit();

    const pc = this.createPeerConnection();
    const offer = await pc.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: this.callType === 'video',
    });
    await pc.setLocalDescription(offer);

    if (!offer.sdp) {
      throw new Error('Gagal membuat sinyal SDP panggilan.');
    }

    const callPath = `calls/${this.callId}`;
    try {
      await setDoc(doc(db, 'calls', this.callId), {
        callerId: params.caller.id,
        callerName: params.caller.displayName.slice(0, 80) || 'Anggota SK',
        ...(params.caller.photoURL
          ? { callerPhotoURL: params.caller.photoURL.slice(0, 500) }
          : {}),
        calleeId: params.calleeId,
        calleeName: params.calleeName.slice(0, 80) || 'Anggota SK',
        callType: this.callType,
        status: 'ringing',
        offer: {
          type: 'offer',
          sdp: offer.sdp.slice(0, 32000),
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      this.callDocCreated = true;
    } catch (error) {
      this.cleanupMediaAndListeners();
      handleFirestoreError(error, OperationType.CREATE, callPath);
    }

    await this.flushLocalCandidates();
    this.subscribeCandidates();

    this.ringTimeoutId = window.setTimeout(() => {
      if (!this.disposed && this.latestRemoteStatus === 'ringing') {
        void this.finishRemoteStatus('missed');
      }
    }, 45_000);

    this.unsubCall = onSnapshot(
      doc(db, 'calls', this.callId),
      (snap) => {
        if (!snap.exists() || this.disposed) return;
        const call = mapCallDoc(snap.id, snap.data() as Record<string, unknown>);
        this.latestRemoteStatus = call.status;

        if (call.status === 'accepted' && call.answer && pc.signalingState !== 'closed') {
          this.clearRingTimeout();
          if (!pc.currentRemoteDescription) {
            this.phase = 'connecting';
            this.emit();
            void pc
              .setRemoteDescription(new RTCSessionDescription(call.answer))
              .then(() => this.flushRemoteCandidates())
              .catch(() => {
                this.phase = 'error';
                this.errorMessage = 'Gagal menyinkronkan jawaban panggilan.';
                this.emit();
              });
          }
        } else if (call.status === 'rejected') {
          this.phase = 'rejected';
          this.emit();
          this.cleanupMediaAndListeners();
        } else if (call.status === 'missed') {
          this.phase = 'missed';
          this.emit();
          this.cleanupMediaAndListeners();
        } else if (call.status === 'ended') {
          this.phase = 'ended';
          this.emit();
          this.cleanupMediaAndListeners();
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, callPath);
        } catch (wrapped) {
          this.phase = 'error';
          this.errorMessage =
            wrapped instanceof Error ? wrapped.message : 'Koneksi sinyal panggilan terputus.';
          this.emit();
        }
      }
    );
  }

  async acceptIncoming(call: CallRecord): Promise<void> {
    if (!call.offer) {
      throw new Error('Data panggilan tidak valid (SDP offer tidak ditemukan).');
    }
    const { db } = requireFirebaseServices();
    this.latestRemoteStatus = call.status;
    this.phase = 'connecting';
    this.emit();

    this.localStream = await requestLocalMedia(this.callType, {
      dataSaverMode: this.dataSaverMode,
      facingMode: this.facingMode,
    });
    this.emit();

    const pc = this.createPeerConnection();
    await pc.setRemoteDescription(new RTCSessionDescription(call.offer));
    await this.flushRemoteCandidates();

    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    if (!answer.sdp) {
      throw new Error('Gagal membuat sinyal jawaban panggilan.');
    }

    const callPath = `calls/${this.callId}`;
    try {
      await updateDoc(doc(db, 'calls', this.callId), {
        status: 'accepted',
        answer: {
          type: 'answer',
          sdp: answer.sdp.slice(0, 32000),
        },
        updatedAt: serverTimestamp(),
      });
      this.callDocCreated = true;
      this.latestRemoteStatus = 'accepted';
    } catch (error) {
      this.cleanupMediaAndListeners();
      handleFirestoreError(error, OperationType.UPDATE, callPath);
    }

    await this.flushLocalCandidates();
    this.subscribeCandidates();

    this.unsubCall = onSnapshot(
      doc(db, 'calls', this.callId),
      (snap) => {
        if (!snap.exists() || this.disposed) return;
        const latest = mapCallDoc(snap.id, snap.data() as Record<string, unknown>);
        this.latestRemoteStatus = latest.status;
        if (latest.status === 'ended' || latest.status === 'missed') {
          this.phase = latest.status === 'missed' ? 'missed' : 'ended';
          this.emit();
          this.cleanupMediaAndListeners();
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, callPath);
        } catch (wrapped) {
          this.phase = 'error';
          this.errorMessage =
            wrapped instanceof Error ? wrapped.message : 'Koneksi sinyal panggilan terputus.';
          this.emit();
        }
      }
    );
  }

  toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        track.enabled = !this.isMuted;
      }
    }
    this.emit();
    return this.isMuted;
  }

  toggleCamera(): boolean {
    if (this.callType !== 'video') return false;
    this.isCameraOff = !this.isCameraOff;
    if (this.localStream) {
      for (const track of this.localStream.getVideoTracks()) {
        track.enabled = !this.isCameraOff;
      }
    }
    this.emit();
    return this.isCameraOff;
  }

  async switchCamera(): Promise<void> {
    if (this.callType !== 'video' || !this.localStream) return;
    const nextFacing: 'user' | 'environment' =
      this.facingMode === 'user' ? 'environment' : 'user';

    let nextStream: MediaStream;
    try {
      nextStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: this.dataSaverMode
          ? {
              facingMode: nextFacing,
              width: { ideal: 640 },
              height: { ideal: 360 },
              frameRate: { ideal: 18 },
            }
          : {
              facingMode: nextFacing,
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
      });
    } catch (err) {
      throw new Error(mapMediaPermissionError(err, 'video'));
    }

    const newVideoTrack = nextStream.getVideoTracks()[0];
    if (!newVideoTrack) return;
    newVideoTrack.enabled = !this.isCameraOff;

    const oldVideoTracks = this.localStream.getVideoTracks();
    for (const oldTrack of oldVideoTracks) {
      this.localStream.removeTrack(oldTrack);
      oldTrack.stop();
    }
    this.localStream.addTrack(newVideoTrack);

    if (this.pc) {
      const videoSender = this.pc
        .getSenders()
        .find((sender) => sender.track?.kind === 'video');
      if (videoSender) {
        await videoSender.replaceTrack(newVideoTrack);
      }
    }

    this.facingMode = nextFacing;
    this.emit();
  }

  private async finishRemoteStatus(nextStatus: 'ended' | 'missed'): Promise<void> {
    if (
      this.latestRemoteStatus === 'rejected' ||
      this.latestRemoteStatus === 'ended' ||
      this.latestRemoteStatus === 'missed'
    ) {
      this.cleanupMediaAndListeners();
      return;
    }

    const { db } = requireFirebaseServices();
    this.phase = nextStatus;
    this.emit();
    this.cleanupMediaAndListeners();

    if (!this.callDocCreated) return;
    try {
      await updateDoc(doc(db, 'calls', this.callId), {
        status: nextStatus,
        endedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Abaikan jika dokumen sudah ditutup oleh lawan bicara.
    }
  }

  async endCall(): Promise<void> {
    await this.finishRemoteStatus('ended');
  }

  cleanupMediaAndListeners(): void {
    this.clearRingTimeout();
    this.unsubCall?.();
    this.unsubCandidates?.();
    this.unsubCall = null;
    this.unsubCandidates = null;

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        track.stop();
      }
      this.localStream = null;
    }
    if (this.remoteStream) {
      for (const track of this.remoteStream.getTracks()) {
        track.stop();
      }
      this.remoteStream = null;
    }
    if (this.pc) {
      this.pc.ontrack = null;
      this.pc.onicecandidate = null;
      this.pc.onconnectionstatechange = null;
      this.pc.close();
      this.pc = null;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.cleanupMediaAndListeners();
  }
}

export function createNewCallId(): string {
  const { db } = requireFirebaseServices();
  return doc(collection(db, 'calls')).id;
}

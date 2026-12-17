import {
  addDoc,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { getStoredUiLanguage } from '../i18n/translations';
import {
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  requireFirebaseServices,
} from '../lib/firebase';
import {
  configureCallAudioRouting,
  resetCallAudioRouting,
  setCallSpeakerEnabled,
} from './androidAudioBridge';
import { suspendSynthesizedCallAudio } from './notificationSound';
import { triggerRemotePushNotification } from './pushNotifyService';
import type {
  CallIceCandidate,
  CallRecord,
  CallSessionDescription,
  CallStatus,
  CallType,
  UserProfile,
} from '../types/messaging';

export const INCOMING_CALLS_QUERY_LIMIT = 20;
export const CALL_HISTORY_QUERY_LIMIT = 40;

export type CallSessionPhase =
  | 'calling'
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
  remoteStreamRevision: number;
  isMuted: boolean;
  isCameraOff: boolean;
  isSpeakerOn: boolean;
  facingMode: 'user' | 'environment';
  isSwitchingCamera?: boolean;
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

function sanitizeIceServerList(raw: unknown): RTCIceServer[] {
  if (!Array.isArray(raw)) return [];
  const valid: RTCIceServer[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const urls = obj.urls;
    const hasValidUrls =
      (typeof urls === 'string' && urls.trim().length > 0) ||
      (Array.isArray(urls) &&
        urls.some((u) => typeof u === 'string' && u.trim().length > 0));
    if (!hasValidUrls) continue;
    valid.push({
      urls: Array.isArray(urls)
        ? urls.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
        : (urls as string).trim(),
      ...(typeof obj.username === 'string' && obj.username
        ? { username: obj.username }
        : {}),
      ...(typeof obj.credential === 'string' && obj.credential
        ? { credential: obj.credential }
        : {}),
    });
  }
  return valid;
}

export function getIceServers(extraServers: RTCIceServer[] = []): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    {
      urls: [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
        'stun:stun2.l.google.com:19302',
        'stun:stun3.l.google.com:19302',
        'stun:stun.cloudflare.com:3478',
      ],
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

  const turnServersJsonRaw = readViteEnv(() => import.meta.env.VITE_TURN_SERVERS_JSON);
  if (turnServersJsonRaw) {
    try {
      const parsed: unknown = JSON.parse(turnServersJsonRaw);
      servers.push(...sanitizeIceServerList(parsed));
    } catch {
      // Abaikan JSON TURN yang tidak valid agar panggilan tetap berjalan dengan STUN/TURN lain.
    }
  }

  if (extraServers.length > 0) {
    servers.push(...sanitizeIceServerList(extraServers));
  }

  return servers;
}

export async function resolveIceServers(): Promise<RTCIceServer[]> {
  const baseServers = getIceServers();
  const credentialUrl = readViteEnv(() => import.meta.env.VITE_TURN_CREDENTIAL_URL);
  if (!credentialUrl || !credentialUrl.startsWith('https://')) {
    return baseServers;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(credentialUrl, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!response.ok) return baseServers;
    const payload: unknown = await response.json();
    const dynamicServers = Array.isArray(payload)
      ? sanitizeIceServerList(payload)
      : payload && typeof payload === 'object' && 'iceServers' in payload
        ? sanitizeIceServerList((payload as { iceServers?: unknown }).iceServers)
        : payload && typeof payload === 'object' && 'urls' in payload
          ? sanitizeIceServerList([payload])
          : [];
    return dynamicServers.length > 0 ? [...baseServers, ...dynamicServers] : baseServers;
  } catch {
    return baseServers;
  } finally {
    window.clearTimeout(timer);
  }
}

export function mapMediaPermissionError(error: unknown, callType: CallType): string {
  const isEn = getStoredUiLanguage() === 'en';
  const deviceLabel = isEn
    ? callType === 'video'
      ? 'camera & microphone'
      : 'microphone'
    : callType === 'video'
      ? 'kamera & mikrofon'
      : 'mikrofon';
  const deviceTitle = isEn
    ? callType === 'video'
      ? 'Camera or microphone'
      : 'Microphone'
    : callType === 'video'
      ? 'Kamera atau mikrofon'
      : 'Mikrofon';

  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    return isEn
      ? `Browser does not support ${deviceLabel} access on this connection. Ensure the page is served over HTTPS.`
      : `Peramban tidak mendukung akses ${deviceLabel} pada koneksi ini. Pastikan halaman dibuka melalui HTTPS.`;
  }

  const name =
    typeof error === 'object' && error !== null && 'name' in error
      ? String((error as { name?: unknown }).name)
      : '';

  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return isEn
        ? `${deviceTitle} permission denied. Enable ${deviceLabel} access in your browser site settings and try again.`
        : `Izin ${deviceLabel} ditolak. Aktifkan izin ${deviceLabel} di pengaturan situs peramban Anda lalu coba lagi.`;
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return isEn
        ? `${deviceTitle} not found on your device.`
        : `${deviceTitle} tidak ditemukan pada perangkat Anda.`;
    case 'NotReadableError':
    case 'TrackStartError':
      return isEn
        ? `${deviceTitle} is currently in use by another app. Close that app and try again.`
        : `${deviceTitle} sedang digunakan oleh aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.`;
    case 'OverconstrainedError':
      return isEn
        ? 'Camera device does not support the requested video configuration.'
        : 'Perangkat kamera tidak mendukung konfigurasi video yang diminta.';
    default:
      return error instanceof Error && error.message
        ? error.message
        : isEn
          ? `Failed to access ${deviceLabel}.`
          : `Gagal mengakses ${deviceLabel}.`;
  }
}

export function mapCallErrorMessage(
  error: unknown,
  isEnglish = getStoredUiLanguage() === 'en'
): string {
  const errCode =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '').toLowerCase()
      : '';
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '';

  let parsedInnerError = '';
  const trimmed = rawMessage.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: unknown };
      if (typeof parsed?.error === 'string') {
        parsedInnerError = parsed.error;
      }
    } catch {
      // Abaikan JSON terpotong dan tetap cek kata kunci pada rawMessage.
    }
  }

  const combined = `${errCode} ${parsedInnerError} ${rawMessage}`.toLowerCase();

  if (
    combined.includes('unauthenticated') ||
    combined.includes('auth/no-current-user') ||
    combined.includes('sesi login') ||
    combined.includes('login session')
  ) {
    return isEnglish
      ? 'Your login session is not ready. Please reload or sign in again.'
      : 'Sesi login Anda belum siap. Silakan muat ulang atau masuk kembali.';
  }

  if (
    combined.includes('permission-denied') ||
    combined.includes('missing or insufficient permissions') ||
    combined.includes('insufficient permissions')
  ) {
    return isEnglish
      ? 'Call permission was denied. Ensure your account and this contact are both active, then try again.'
      : 'Izin panggilan ditolak. Pastikan akun Anda dan lawan bicara berstatus aktif, lalu coba lagi.';
  }

  if (
    combined.includes('unavailable') ||
    combined.includes('deadline-exceeded') ||
    combined.includes('network') ||
    combined.includes('offline')
  ) {
    return isEnglish
      ? 'Network connection to the call server is interrupted. Check your internet and try again.'
      : 'Koneksi ke server panggilan terganggu. Periksa jaringan internet Anda lalu coba lagi.';
  }

  if (
    trimmed &&
    !trimmed.startsWith('{') &&
    !combined.includes('firebaseerror') &&
    !combined.includes('firestore') &&
    trimmed.length <= 220
  ) {
    return trimmed;
  }

  return isEnglish
    ? 'Unable to connect the call right now. Please try again.'
    : 'Tidak dapat menyambungkan panggilan saat ini. Silakan coba lagi.';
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

  const preferredAudio: MediaTrackConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    channelCount: { ideal: 1 },
    sampleRate: { ideal: 48000 },
  };

  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: preferredAudio,
      video: videoConstraint,
    });
  } catch (err) {
    const errName =
      typeof err === 'object' && err !== null && 'name' in err
        ? String((err as { name?: unknown }).name)
        : '';
    if (errName === 'OverconstrainedError') {
      try {
        return await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: callType === 'video' ? { facingMode } : false,
        });
      } catch (fallbackErr) {
        throw new Error(mapMediaPermissionError(fallbackErr, callType));
      }
    }
    throw new Error(mapMediaPermissionError(err, callType));
  }
}

function upsertFmtpParam(paramString: string, key: string, value: string): string {
  const parts = paramString
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean);
  let replaced = false;
  const next = parts.map((part) => {
    const [k] = part.split('=');
    if (k && k.trim().toLowerCase() === key.toLowerCase()) {
      replaced = true;
      return `${key}=${value}`;
    }
    return part;
  });
  if (!replaced) {
    next.push(`${key}=${value}`);
  }
  return next.join(';');
}

export function tuneCallSdp(
  sdp: string,
  options?: { dataSaverMode?: boolean; isVideoCall?: boolean }
): string {
  if (!sdp || typeof sdp !== 'string') return sdp;
  const lineSep = sdp.includes('\r\n') ? '\r\n' : '\n';
  const lines = sdp.split(/\r?\n/);

  const opusPayloadTypes = new Set<string>();
  let currentSection: '' | 'audio' | 'video' | 'other' = '';
  for (const line of lines) {
    if (line.startsWith('m=')) {
      if (line.startsWith('m=audio ')) currentSection = 'audio';
      else if (line.startsWith('m=video ')) currentSection = 'video';
      else currentSection = 'other';
      continue;
    }
    if (currentSection === 'audio') {
      const match = /^a=rtpmap:(\d+)\s+opus\/48000/i.exec(line);
      if (match?.[1]) {
        opusPayloadTypes.add(match[1]);
      }
    }
  }

  const out: string[] = [];
  const capVideoBitrate = Boolean(options?.dataSaverMode && options?.isVideoCall);
  currentSection = '';
  let insertedVideoCap = false;
  const updatedOpusFmtp = new Set<string>();

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    if (line.startsWith('m=')) {
      if (line.startsWith('m=audio ')) currentSection = 'audio';
      else if (line.startsWith('m=video ')) currentSection = 'video';
      else currentSection = 'other';
      insertedVideoCap = false;
      out.push(line);

      if (capVideoBitrate && currentSection === 'video') {
        const nextLine = lines[i + 1];
        if (!nextLine || !nextLine.startsWith('c=')) {
          out.push('b=AS:350');
          insertedVideoCap = true;
        }
      }
      continue;
    }

    if (currentSection === 'audio') {
      const fmtpMatch = /^a=fmtp:(\d+)\s+(.*)$/i.exec(line);
      if (fmtpMatch && opusPayloadTypes.has(fmtpMatch[1])) {
        updatedOpusFmtp.add(fmtpMatch[1]);
        let tunedParams = upsertFmtpParam(fmtpMatch[2], 'minptime', '10');
        tunedParams = upsertFmtpParam(tunedParams, 'useinbandfec', '1');
        tunedParams = upsertFmtpParam(tunedParams, 'usedtx', '0');
        out.push(`a=fmtp:${fmtpMatch[1]} ${tunedParams}`);
        continue;
      }
      out.push(line);
      const rtpmapMatch = /^a=rtpmap:(\d+)\s+opus\/48000/i.exec(line);
      if (rtpmapMatch?.[1]) {
        const pt = rtpmapMatch[1];
        const hasFmtpAhead = lines
          .slice(i + 1)
          .some((l) => !l.startsWith('m=') && new RegExp(`^a=fmtp:${pt}\\s+`, 'i').test(l));
        if (!hasFmtpAhead && !updatedOpusFmtp.has(pt)) {
          updatedOpusFmtp.add(pt);
          out.push(`a=fmtp:${pt} minptime=10;useinbandfec=1;usedtx=0`);
        }
      }
      continue;
    }

    if (currentSection === 'video' && capVideoBitrate) {
      if (line.startsWith('b=AS:')) {
        if (!insertedVideoCap) {
          out.push('b=AS:350');
          insertedVideoCap = true;
        }
        continue;
      }
      out.push(line);
      if (line.startsWith('c=') && !insertedVideoCap) {
        const nextLine = lines[i + 1];
        if (!nextLine || !nextLine.startsWith('b=AS:')) {
          out.push('b=AS:350');
          insertedVideoCap = true;
        }
      }
      continue;
    }

    out.push(line);
  }

  return out.join(lineSep);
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
      where('calleeId', '==', currentUid),
      limit(INCOMING_CALLS_QUERY_LIMIT)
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
    where('status', '==', 'ringing'),
    limit(INCOMING_CALLS_QUERY_LIMIT)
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

export function subscribeCallHistory(
  currentUid: string,
  onHistory: (calls: CallRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !currentUid) {
    return () => {};
  }
  const { db } = requireFirebaseServices();
  const path = 'calls';
  const outgoingMap = new Map<string, CallRecord>();
  const incomingMap = new Map<string, CallRecord>();

  const emitMerged = () => {
    const merged = new Map<string, CallRecord>();
    for (const [id, rec] of outgoingMap.entries()) {
      merged.set(id, rec);
    }
    for (const [id, rec] of incomingMap.entries()) {
      merged.set(id, rec);
    }
    const list = Array.from(merged.values()).sort(
      (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)
    );
    onHistory(list.slice(0, CALL_HISTORY_QUERY_LIMIT));
  };

  const handleErr = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch (wrapped) {
      onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
    }
  };

  let unmounted = false;
  let activeOutUnsub: Unsubscribe | null = null;
  let activeInUnsub: Unsubscribe | null = null;

  const subscribeBoundedRole = (
    field: 'callerId' | 'calleeId',
    targetMap: Map<string, CallRecord>,
    assignUnsub: (fn: Unsubscribe) => void
  ) => {
    const indexedQ = query(
      collection(db, path),
      where(field, '==', currentUid),
      orderBy('createdAt', 'desc'),
      limit(CALL_HISTORY_QUERY_LIMIT)
    );

    const attachFallback = () => {
      if (unmounted) return;
      const fallbackQ = query(
        collection(db, path),
        where(field, '==', currentUid),
        limit(CALL_HISTORY_QUERY_LIMIT)
      );
      assignUnsub(
        onSnapshot(
          fallbackQ,
          (snapshot) => {
            targetMap.clear();
            for (const docSnap of snapshot.docs) {
              targetMap.set(
                docSnap.id,
                mapCallDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
              );
            }
            emitMerged();
          },
          handleErr
        )
      );
    };

    assignUnsub(
      onSnapshot(
        indexedQ,
        (snapshot) => {
          targetMap.clear();
          for (const docSnap of snapshot.docs) {
            targetMap.set(
              docSnap.id,
              mapCallDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
            );
          }
          emitMerged();
        },
        (error) => {
          const code =
            typeof error === 'object' && error !== null && 'code' in error
              ? String((error as { code?: unknown }).code)
              : '';
          if (code === 'failed-precondition') {
            attachFallback();
            return;
          }
          handleErr(error);
        }
      )
    );
  };

  subscribeBoundedRole('callerId', outgoingMap, (fn) => {
    activeOutUnsub = fn;
  });
  subscribeBoundedRole('calleeId', incomingMap, (fn) => {
    activeInUnsub = fn;
  });

  return () => {
    unmounted = true;
    activeOutUnsub?.();
    activeInUnsub?.();
  };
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
  private disconnectRestartTimer: number | null = null;

  private isMuted = false;
  private isCameraOff = false;
  private isSpeakerOn: boolean;
  private facingMode: 'user' | 'environment' = 'user';
  private isSwitchingCamera = false;
  private currentVideoDeviceId: string | undefined;
  private phase: CallSessionPhase = 'ringing';
  private isPeerOnline = true;
  private errorMessage: string | undefined;
  private callDocCreated = false;
  private disposed = false;
  private latestRemoteStatus: CallStatus = 'ringing';
  private remoteStreamRevision = 0;
  private iceRestartAttempted = false;
  private iceServers: RTCIceServer[] = [];

  private pendingLocalCandidates: CallIceCandidate[] = [];
  private pendingRemoteCandidates: RTCIceCandidateInit[] = [];
  private seenCandidateIds = new Set<string>();
  private attachedRemoteTrackIds = new Set<string>();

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
    this.isSpeakerOn = params.callType === 'video';
    this.onSnapshotChange = params.onSnapshotChange;
  }

  setPeerOnline(online: boolean): void {
    if (this.disposed) return;
    this.isPeerOnline = online;
    if (this.phase === 'calling' || this.phase === 'ringing') {
      const nextPhase: CallSessionPhase = online ? 'ringing' : 'calling';
      if (this.phase !== nextPhase) {
        this.phase = nextPhase;
        this.emit();
      }
    }
  }

  private emit() {
    if (this.disposed) return;
    this.onSnapshotChange({
      callId: this.callId,
      phase: this.phase,
      localStream: this.localStream,
      remoteStream: this.remoteStream,
      remoteStreamRevision: this.remoteStreamRevision,
      isMuted: this.isMuted,
      isCameraOff: this.isCameraOff,
      isSpeakerOn: this.isSpeakerOn,
      facingMode: this.facingMode,
      isSwitchingCamera: this.isSwitchingCamera,
      errorMessage: this.errorMessage,
    });
  }

  private clearDisconnectRestartTimer(): void {
    if (this.disconnectRestartTimer !== null) {
      window.clearTimeout(this.disconnectRestartTimer);
      this.disconnectRestartTimer = null;
    }
  }

  private async triggerIceRestart(): Promise<void> {
    if (
      this.disposed ||
      !this.pc ||
      this.pc.connectionState === 'closed' ||
      this.iceRestartAttempted
    ) {
      return;
    }
    this.iceRestartAttempted = true;
    this.clearDisconnectRestartTimer();

    try {
      const refreshedServers = await resolveIceServers();
      if (
        this.disposed ||
        !this.pc ||
        (this.pc.connectionState as RTCPeerConnectionState) === 'closed'
      ) {
        return;
      }
      this.iceServers = refreshedServers;
      if (typeof this.pc.setConfiguration === 'function') {
        this.pc.setConfiguration({
          iceServers: this.iceServers,
          iceCandidatePoolSize: 10,
          bundlePolicy: 'max-bundle',
          rtcpMuxPolicy: 'require',
        });
      }
    } catch {
      // Gunakan konfigurasi ICE yang sudah aktif bila penyegaran TURN gagal.
    }

    if (
      !this.disposed &&
      this.pc &&
      (this.pc.connectionState as RTCPeerConnectionState) !== 'closed'
    ) {
      try {
        this.pc.restartIce();
      } catch {
        // Abaikan jika browser/WebView tidak mendukung restartIce.
      }
    }
  }

  private handleIncomingTrack(event: {
    track?: MediaStreamTrack | null;
    streams?: readonly MediaStream[] | null;
  }): void {
    if (this.disposed) return;
    const incomingTracks: MediaStreamTrack[] = [];
    if (event.track) {
      incomingTracks.push(event.track);
    }
    if (event.streams && event.streams.length > 0) {
      for (const stream of event.streams) {
        for (const streamTrack of stream.getTracks()) {
          if (!incomingTracks.some((t) => t.id === streamTrack.id)) {
            incomingTracks.push(streamTrack);
          }
        }
      }
    }

    if (incomingTracks.length === 0) return;

    const existingTracks = this.remoteStream ? this.remoteStream.getTracks() : [];
    const trackMap = new Map<string, MediaStreamTrack>();
    for (const existing of existingTracks) {
      const hasNewerOfSameKind = incomingTracks.some(
        (t) => t.kind === existing.kind && t.id !== existing.id
      );
      if (existing.readyState !== 'ended' || !hasNewerOfSameKind) {
        trackMap.set(existing.id, existing);
      }
    }

    const handleTrackUnmuteOrMute = () => {
      if (this.disposed || !this.remoteStream) return;
      // Pertahankan referensi remoteStream yang sama agar srcObject tidak di-reset saat frame pertama tiba,
      // namun naikkan remoteStreamRevision agar CallModal memanggil play() dan memperbarui tampilan video.
      this.remoteStreamRevision += 1;
      this.emit();
    };

    const handleTrackEnded = () => {
      if (this.disposed || !this.remoteStream) return;
      const liveTracks = this.remoteStream
        .getTracks()
        .filter((t) => t.readyState !== 'ended');
      this.remoteStream = new MediaStream(liveTracks);
      this.remoteStreamRevision += 1;
      this.emit();
    };

    for (const incoming of incomingTracks) {
      if (!this.attachedRemoteTrackIds.has(incoming.id)) {
        this.attachedRemoteTrackIds.add(incoming.id);
        incoming.addEventListener('unmute', handleTrackUnmuteOrMute);
        incoming.addEventListener('mute', handleTrackUnmuteOrMute);
        incoming.addEventListener('ended', handleTrackEnded);
      }
      trackMap.set(incoming.id, incoming);
    }

    // Buat instance MediaStream baru ketika daftar track berubah agar React mendeteksi track audio/video baru.
    this.remoteStream = new MediaStream(Array.from(trackMap.values()));
    this.remoteStreamRevision += 1;
    this.emit();
  }

  private createPeerConnection(iceServers: RTCIceServer[]): RTCPeerConnection {
    const { db } = requireFirebaseServices();
    this.iceServers = iceServers;
    const pc = new RTCPeerConnection({
      iceServers,
      iceCandidatePoolSize: 10,
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require',
    });
    this.remoteStream = new MediaStream();
    this.attachedRemoteTrackIds.clear();

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }
    this.applyVideoDataSaverParameters(pc);

    pc.ontrack = (event) => {
      this.handleIncomingTrack(event);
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

    pc.oniceconnectionstatechange = () => {
      if (this.disposed) return;
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        this.clearDisconnectRestartTimer();
        this.iceRestartAttempted = false;
        this.clearRingTimeout();
        suspendSynthesizedCallAudio();
        if (this.phase !== 'connected') {
          this.phase = 'connected';
          this.emit();
        }
      } else if (pc.iceConnectionState === 'disconnected') {
        if (this.disconnectRestartTimer === null && !this.iceRestartAttempted) {
          this.disconnectRestartTimer = window.setTimeout(() => {
            this.disconnectRestartTimer = null;
            if (!this.disposed && pc.iceConnectionState === 'disconnected') {
              void this.triggerIceRestart();
            }
          }, 3500);
        }
      } else if (pc.iceConnectionState === 'failed') {
        void this.triggerIceRestart();
      }
    };

    pc.onconnectionstatechange = () => {
      if (this.disposed) return;
      if (pc.connectionState === 'connected') {
        this.clearDisconnectRestartTimer();
        this.iceRestartAttempted = false;
        this.clearRingTimeout();
        suspendSynthesizedCallAudio();
        this.applyVideoDataSaverParameters(pc);
        this.phase = 'connected';
        this.emit();
      } else if (pc.connectionState === 'failed') {
        if (!this.iceRestartAttempted) {
          this.phase = 'connecting';
          this.emit();
          void this.triggerIceRestart();
          return;
        }
        suspendSynthesizedCallAudio();
        this.phase = 'error';
        this.errorMessage =
          'Koneksi panggilan gagal tersambung lintas jaringan. Periksa koneksi internet atau konfigurasi TURN server.';
        this.emit();
      } else if (pc.connectionState === 'disconnected' && this.phase === 'connected') {
        this.phase = 'connecting';
        this.emit();
      }
    };

    this.pc = pc;
    return pc;
  }

  private applyVideoDataSaverParameters(pc: RTCPeerConnection): void {
    if (!this.dataSaverMode || this.callType !== 'video') return;
    if (typeof pc.getSenders !== 'function') return;
    for (const sender of pc.getSenders()) {
      // Hanya batasi bitrate track video — JANGAN batasi track audio agar suara tetap jernih.
      if (sender.track?.kind !== 'video') continue;
      if (typeof sender.getParameters !== 'function' || typeof sender.setParameters !== 'function') {
        continue;
      }
      try {
        const params = sender.getParameters();
        if (!params.encodings || params.encodings.length === 0) {
          params.encodings = [{}];
        }
        for (const encoding of params.encodings) {
          encoding.maxBitrate = 350_000;
        }
        void sender.setParameters(params).catch(() => {});
      } catch {
        // Abaikan jika browser membatasi setParameters pada fase negosiasi awal.
      }
    }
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
    isPeerOnline?: boolean;
  }): Promise<void> {
    const { auth: fbAuth, db } = requireFirebaseServices();
    const isEn = getStoredUiLanguage() === 'en';
    const currentAuthUser = fbAuth.currentUser;
    const callerUid = currentAuthUser?.uid || params.caller.id;

    if (!currentAuthUser || !callerUid) {
      throw new Error(
        isEn
          ? 'Your login session is not ready. Please reload or sign in again.'
          : 'Sesi login Anda belum siap. Silakan muat ulang atau masuk kembali.'
      );
    }

    const cleanCalleeId = params.calleeId.trim();
    if (!cleanCalleeId || cleanCalleeId === callerUid) {
      throw new Error(
        isEn
          ? 'Cannot start a call to this recipient.'
          : 'Tidak dapat memulai panggilan ke tujuan ini.'
      );
    }

    if (currentAuthUser.emailVerified) {
      try {
        const tokenRes = await currentAuthUser.getIdTokenResult();
        if (tokenRes.claims?.email_verified !== true) {
          await currentAuthUser.getIdToken(true);
        }
      } catch {
        // Lanjutkan jika offline sementara.
      }
    }

    try {
      const [callerSnap, calleeSnap] = await Promise.all([
        getDoc(doc(db, 'users', callerUid)),
        getDoc(doc(db, 'users', cleanCalleeId)),
      ]);
      if (!callerSnap.exists() || callerSnap.data()?.status !== 'active') {
        throw new Error(
          isEn
            ? 'Your account is not active on the server yet. Please reload or finish verification.'
            : 'Akun Anda belum berstatus aktif di server. Muat ulang aplikasi atau selesaikan verifikasi.'
        );
      }
      if (!calleeSnap.exists() || calleeSnap.data()?.status !== 'active') {
        throw new Error(
          isEn
            ? 'This contact is not active yet or cannot receive calls right now.'
            : 'Kontak tujuan belum aktif atau belum dapat menerima panggilan saat ini.'
        );
      }
    } catch (preflightErr) {
      throw new Error(mapCallErrorMessage(preflightErr));
    }

    this.isPeerOnline = params.isPeerOnline ?? true;
    this.phase = this.isPeerOnline ? 'ringing' : 'calling';
    configureCallAudioRouting(this.callType === 'video', this.isSpeakerOn);
    this.emit();

    const [localStream, iceServers] = await Promise.all([
      requestLocalMedia(this.callType, {
        dataSaverMode: this.dataSaverMode,
        facingMode: this.facingMode,
      }),
      resolveIceServers(),
    ]);
    this.localStream = localStream;
    this.emit();

    const pc = this.createPeerConnection(iceServers);
    const offer = await pc.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: this.callType === 'video',
    });
    const tunedOfferSdp = offer.sdp
      ? tuneCallSdp(offer.sdp, {
          dataSaverMode: this.dataSaverMode,
          isVideoCall: this.callType === 'video',
        })
      : '';
    try {
      await pc.setLocalDescription(
        tunedOfferSdp ? { type: 'offer', sdp: tunedOfferSdp } : offer
      );
    } catch {
      await pc.setLocalDescription(offer);
    }

    const finalOfferSdp = pc.localDescription?.sdp || tunedOfferSdp || offer.sdp;
    if (!finalOfferSdp) {
      throw new Error(
        getStoredUiLanguage() === 'en'
          ? 'Failed to create call SDP offer signal.'
          : 'Gagal membuat sinyal SDP panggilan.'
      );
    }

    const safeCallerPhotoUrl =
      params.caller.photoURL && /^https?:\/\//i.test(params.caller.photoURL.trim())
        ? params.caller.photoURL.trim().slice(0, 500)
        : '';

    const callPath = `calls/${this.callId}`;
    try {
      await setDoc(doc(db, 'calls', this.callId), {
        callerId: callerUid,
        callerName: params.caller.displayName.trim().slice(0, 80) || 'SMessaging Member',
        ...(safeCallerPhotoUrl ? { callerPhotoURL: safeCallerPhotoUrl } : {}),
        calleeId: cleanCalleeId,
        calleeName: params.calleeName.trim().slice(0, 80) || 'SMessaging Member',
        callType: this.callType,
        status: 'ringing',
        offer: {
          type: 'offer',
          sdp: finalOfferSdp.slice(0, 64000),
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      this.callDocCreated = true;
      void triggerRemotePushNotification({
        kind: 'call',
        recipientUids: [cleanCalleeId],
        title: params.caller.displayName.trim().slice(0, 80) || 'SMessaging Member',
        body:
          this.callType === 'video'
            ? 'Panggilan video masuk'
            : 'Panggilan suara masuk',
        callId: this.callId,
        callType: this.callType,
      });
    } catch (error) {
      this.cleanupMediaAndListeners();
      try {
        handleFirestoreError(error, OperationType.CREATE, callPath);
      } catch {
        throw new Error(mapCallErrorMessage(error));
      }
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
          suspendSynthesizedCallAudio();
          if (!pc.currentRemoteDescription) {
            this.phase = 'connecting';
            this.emit();
            void pc
              .setRemoteDescription(new RTCSessionDescription(call.answer))
              .then(() => this.flushRemoteCandidates())
              .catch(() => {
                this.phase = 'error';
                this.errorMessage =
                  getStoredUiLanguage() === 'en'
                    ? 'Failed to synchronize call answer.'
                    : 'Gagal menyinkronkan jawaban panggilan.';
                this.emit();
              });
          }
        } else if (call.status === 'rejected') {
          suspendSynthesizedCallAudio();
          this.phase = 'rejected';
          this.emit();
          this.cleanupMediaAndListeners();
        } else if (call.status === 'missed') {
          suspendSynthesizedCallAudio();
          this.phase = 'missed';
          this.emit();
          this.cleanupMediaAndListeners();
        } else if (call.status === 'ended') {
          suspendSynthesizedCallAudio();
          this.phase = 'ended';
          this.emit();
          this.cleanupMediaAndListeners();
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, callPath);
        } catch {
          this.phase = 'error';
          this.errorMessage = mapCallErrorMessage(error);
          this.emit();
        }
      }
    );
  }

  async acceptIncoming(call: CallRecord): Promise<void> {
    if (!call.offer) {
      throw new Error(
        getStoredUiLanguage() === 'en'
          ? 'Invalid call data (missing SDP offer).'
          : 'Data panggilan tidak valid (SDP offer tidak ditemukan).'
      );
    }
    const { db } = requireFirebaseServices();
    this.latestRemoteStatus = call.status;
    this.phase = 'connecting';
    suspendSynthesizedCallAudio();
    configureCallAudioRouting(this.callType === 'video', this.isSpeakerOn);
    this.emit();

    const [localStream, iceServers] = await Promise.all([
      requestLocalMedia(this.callType, {
        dataSaverMode: this.dataSaverMode,
        facingMode: this.facingMode,
      }),
      resolveIceServers(),
    ]);
    this.localStream = localStream;
    this.emit();

    const pc = this.createPeerConnection(iceServers);
    await pc.setRemoteDescription(new RTCSessionDescription(call.offer));
    await this.flushRemoteCandidates();

    const answer = await pc.createAnswer();
    const tunedAnswerSdp = answer.sdp
      ? tuneCallSdp(answer.sdp, {
          dataSaverMode: this.dataSaverMode,
          isVideoCall: this.callType === 'video',
        })
      : '';
    try {
      await pc.setLocalDescription(
        tunedAnswerSdp ? { type: 'answer', sdp: tunedAnswerSdp } : answer
      );
    } catch {
      await pc.setLocalDescription(answer);
    }
    const finalAnswerSdp = pc.localDescription?.sdp || tunedAnswerSdp || answer.sdp;
    if (!finalAnswerSdp) {
      throw new Error(
        getStoredUiLanguage() === 'en'
          ? 'Failed to create call SDP answer signal.'
          : 'Gagal membuat sinyal jawaban panggilan.'
      );
    }

    const callPath = `calls/${this.callId}`;
    try {
      await updateDoc(doc(db, 'calls', this.callId), {
        status: 'accepted',
        answer: {
          type: 'answer',
          sdp: finalAnswerSdp.slice(0, 64000),
        },
        updatedAt: serverTimestamp(),
      });
      this.callDocCreated = true;
      this.latestRemoteStatus = 'accepted';
    } catch (error) {
      this.cleanupMediaAndListeners();
      try {
        handleFirestoreError(error, OperationType.UPDATE, callPath);
      } catch {
        throw new Error(mapCallErrorMessage(error));
      }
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
          suspendSynthesizedCallAudio();
          this.phase = latest.status === 'missed' ? 'missed' : 'ended';
          this.emit();
          this.cleanupMediaAndListeners();
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, callPath);
        } catch {
          this.phase = 'error';
          this.errorMessage = mapCallErrorMessage(error);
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

  toggleSpeaker(): boolean {
    this.isSpeakerOn = !this.isSpeakerOn;
    setCallSpeakerEnabled(this.isSpeakerOn);
    this.emit();
    return this.isSpeakerOn;
  }

  private buildVideoTrackConstraints(target: {
    exactFacing?: 'user' | 'environment';
    idealFacing?: 'user' | 'environment';
    deviceId?: string;
    includeResolution?: boolean;
  }): MediaTrackConstraints {
    const resolution: MediaTrackConstraints =
      target.includeResolution === false
        ? {}
        : this.dataSaverMode
          ? { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 18 } }
          : { width: { ideal: 1280 }, height: { ideal: 720 } };

    if (target.deviceId) {
      return { deviceId: { exact: target.deviceId }, ...resolution };
    }
    if (target.exactFacing) {
      return { facingMode: { exact: target.exactFacing }, ...resolution };
    }
    return { facingMode: target.idealFacing ?? 'user', ...resolution };
  }

  private async tryAcquireVideoStream(
    candidates: MediaTrackConstraints[]
  ): Promise<{ stream: MediaStream | null; lastError: unknown }> {
    let lastError: unknown = null;
    for (const videoConstraint of candidates) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: videoConstraint,
        });
        if (this.disposed) {
          for (const track of stream.getTracks()) track.stop();
          return { stream: null, lastError: null };
        }
        const track = stream.getVideoTracks()[0];
        if (track) {
          return { stream, lastError: null };
        }
        for (const t of stream.getTracks()) t.stop();
      } catch (err) {
        lastError = err;
      }
    }
    return { stream: null, lastError };
  }

  private pickAlternativeCameraDeviceId(
    devices: MediaDeviceInfo[],
    targetFacing: 'user' | 'environment',
    currentDeviceId?: string
  ): string | undefined {
    const videoInputs = devices.filter((d) => d.kind === 'videoinput' && d.deviceId);
    if (videoInputs.length === 0) return undefined;

    const rearPattern = /(back|rear|environment|world|belakang|traseira|camera2 0)/i;
    const frontPattern = /(front|user|selfie|facetime|depan|camera2 1)/i;
    const desiredPattern = targetFacing === 'environment' ? rearPattern : frontPattern;

    const labelMatch = videoInputs.find(
      (d) => d.deviceId !== currentDeviceId && desiredPattern.test(d.label)
    );
    if (labelMatch) return labelMatch.deviceId;

    const otherDevice = videoInputs.find((d) => d.deviceId !== currentDeviceId);
    return otherDevice?.deviceId;
  }

  async switchCamera(): Promise<void> {
    if (
      this.disposed ||
      this.callType !== 'video' ||
      !this.localStream ||
      this.isSwitchingCamera
    ) {
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      throw new Error(mapMediaPermissionError(null, 'video'));
    }

    const nextFacing: 'user' | 'environment' =
      this.facingMode === 'user' ? 'environment' : 'user';

    this.isSwitchingCamera = true;
    this.errorMessage = undefined;
    this.emit();

    let nextStream: MediaStream | null = null;
    let oldTracksStopped = false;
    const oldVideoTracks = this.localStream.getVideoTracks();
    const prevSettings = oldVideoTracks[0]?.getSettings?.();
    const prevDeviceId = prevSettings?.deviceId || this.currentVideoDeviceId;

    try {
      let devices: MediaDeviceInfo[] = [];
      if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
        try {
          devices = await navigator.mediaDevices.enumerateDevices();
        } catch {
          devices = [];
        }
      }
      if (this.disposed) return;

      const altDeviceId = this.pickAlternativeCameraDeviceId(
        devices,
        nextFacing,
        prevDeviceId
      );
      const videoInputs = devices.filter((d) => d.kind === 'videoinput');

      const directCandidates: MediaTrackConstraints[] = [
        this.buildVideoTrackConstraints({ exactFacing: nextFacing, includeResolution: true }),
        this.buildVideoTrackConstraints({ exactFacing: nextFacing, includeResolution: false }),
      ];
      if (altDeviceId) {
        directCandidates.push(
          this.buildVideoTrackConstraints({ deviceId: altDeviceId, includeResolution: true }),
          this.buildVideoTrackConstraints({ deviceId: altDeviceId, includeResolution: false })
        );
      }

      // Percobaan non-destruktif terlebih dahulu agar kamera lama tidak putus jika perangkat hanya punya 1 kamera.
      let attempt = await this.tryAcquireVideoStream(directCandidates);
      if (this.disposed) return;

      const errName =
        typeof attempt.lastError === 'object' &&
        attempt.lastError !== null &&
        'name' in attempt.lastError
          ? String((attempt.lastError as { name?: unknown }).name)
          : '';

      const acquiredSameDevice =
        attempt.stream &&
        prevDeviceId &&
        attempt.stream.getVideoTracks()[0]?.getSettings?.().deviceId === prevDeviceId &&
        Boolean(altDeviceId);

      if (acquiredSameDevice && attempt.stream) {
        for (const t of attempt.stream.getTracks()) t.stop();
        attempt = { stream: null, lastError: attempt.lastError };
      }

      // Pada Android/WebView, kamera aktif sering mengunci hardware hingga track lama dihentikan.
      const shouldReleaseAndRetry =
        !attempt.stream &&
        (errName === 'NotReadableError' ||
          errName === 'TrackStartError' ||
          errName === 'AbortError' ||
          Boolean(altDeviceId) ||
          videoInputs.length > 1);

      if (shouldReleaseAndRetry) {
        for (const oldTrack of oldVideoTracks) {
          oldTrack.stop();
        }
        oldTracksStopped = true;

        const fallbackCandidates: MediaTrackConstraints[] = [
          ...directCandidates,
          this.buildVideoTrackConstraints({ idealFacing: nextFacing, includeResolution: true }),
          this.buildVideoTrackConstraints({ idealFacing: nextFacing, includeResolution: false }),
        ];
        attempt = await this.tryAcquireVideoStream(fallbackCandidates);
        if (this.disposed) return;
      }

      if (!attempt.stream) {
        // Jika kamera lama sempat dilepas dan kamera baru gagal dibuka, pulihkan kamera sebelumnya.
        if (oldTracksStopped && oldVideoTracks.length > 0) {
          const restore = await this.tryAcquireVideoStream([
            ...(prevDeviceId
              ? [this.buildVideoTrackConstraints({ deviceId: prevDeviceId, includeResolution: false })]
              : []),
            this.buildVideoTrackConstraints({ idealFacing: this.facingMode, includeResolution: false }),
          ]);
          if (restore.stream && !this.disposed) {
            const restoredTrack = restore.stream.getVideoTracks()[0];
            if (restoredTrack) {
              restoredTrack.enabled = !this.isCameraOff;
              for (const oldTrack of oldVideoTracks) {
                this.localStream.removeTrack(oldTrack);
              }
              this.localStream = new MediaStream([
                ...this.localStream.getAudioTracks(),
                restoredTrack,
              ]);
              const sender = this.findVideoSender();
              if (sender) {
                await sender.replaceTrack(restoredTrack).catch(() => {});
              }
            }
          }
        }

        if (videoInputs.length <= 1 && !altDeviceId && errName === 'OverconstrainedError') {
          throw new Error('Tidak ada kamera lain yang tersedia pada perangkat ini.');
        }
        throw new Error(mapMediaPermissionError(attempt.lastError, 'video'));
      }

      nextStream = attempt.stream;
      const newVideoTrack = nextStream.getVideoTracks()[0];
      if (!newVideoTrack) {
        for (const t of nextStream.getTracks()) t.stop();
        throw new Error('Kamera pengganti tidak menghasilkan aliran video.');
      }

      newVideoTrack.enabled = !this.isCameraOff;

      for (const oldTrack of oldVideoTracks) {
        this.localStream.removeTrack(oldTrack);
        if (!oldTracksStopped) {
          oldTrack.stop();
        }
      }

      // Buat instance MediaStream baru agar CallModal memperbarui srcObject <video> lokal.
      this.localStream = new MediaStream([
        ...this.localStream.getAudioTracks(),
        newVideoTrack,
      ]);

      const videoSender = this.findVideoSender();
      if (videoSender) {
        await videoSender.replaceTrack(newVideoTrack);
      }

      const nextSettings = newVideoTrack.getSettings?.();
      this.currentVideoDeviceId = nextSettings?.deviceId;
      this.facingMode =
        nextSettings?.facingMode === 'user' || nextSettings?.facingMode === 'environment'
          ? nextSettings.facingMode
          : nextFacing;
      this.errorMessage = undefined;
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Tidak dapat mengganti kamera saat ini.';
      this.errorMessage = msg;
      throw err instanceof Error ? err : new Error(msg);
    } finally {
      this.isSwitchingCamera = false;
      this.emit();
    }
  }

  private findVideoSender(): RTCRtpSender | undefined {
    if (!this.pc) return undefined;
    const directSender = this.pc
      .getSenders()
      .find((sender) => sender.track?.kind === 'video');
    if (directSender) return directSender;

    if (typeof this.pc.getTransceivers === 'function') {
      const videoTransceiver = this.pc
        .getTransceivers()
        .find(
          (t) =>
            t.sender?.track?.kind === 'video' ||
            t.receiver?.track?.kind === 'video'
        );
      if (videoTransceiver?.sender) {
        return videoTransceiver.sender;
      }
    }
    return undefined;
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
    this.clearDisconnectRestartTimer();
    this.unsubCall?.();
    this.unsubCandidates?.();
    this.unsubCall = null;
    this.unsubCandidates = null;
    this.attachedRemoteTrackIds.clear();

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
      this.pc.oniceconnectionstatechange = null;
      this.pc.onconnectionstatechange = null;
      this.pc.close();
      this.pc = null;
    }
    resetCallAudioRouting();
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

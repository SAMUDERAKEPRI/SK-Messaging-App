import {
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  SwitchCamera,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { setCallImmersiveMode } from '../services/androidAudioBridge';
import { mapCallErrorMessage, type CallSessionPhase } from '../services/callService';
import {
  startIncomingCallRingtone,
  stopIncomingCallRingtone,
} from '../services/notificationSound';
import type { CallType } from '../types/messaging';
import { Avatar } from './Avatar';

export interface ActiveCallModalView {
  mode: 'incoming' | 'active';
  callId: string;
  callType: CallType;
  peerId?: string;
  peerName: string;
  peerPhotoUrl?: string;
  peerAvatarColor?: string;
  peerIsOnline?: boolean;
  isOutgoing?: boolean;
  phase: CallSessionPhase;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  remoteStreamRevision?: number;
  isMuted: boolean;
  isCameraOff: boolean;
  isSpeakerOn: boolean;
  facingMode: 'user' | 'environment';
  isSwitchingCamera?: boolean;
  errorMessage?: string;
}

interface CallModalProps {
  call: ActiveCallModalView | null;
  soundEnabled: boolean;
  onAcceptIncoming: () => void;
  onRejectIncoming: () => void;
  onEndCall: () => void;
  onDismissEnded: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onToggleSpeaker: () => void;
  onSwitchCamera: () => void;
}

const PIP_EDGE_PADDING = 12;

function clampPipPosition(
  x: number,
  y: number,
  stageWidth: number,
  stageHeight: number,
  pipWidth: number,
  pipHeight: number
): { x: number; y: number } {
  const maxX = Math.max(PIP_EDGE_PADDING, stageWidth - pipWidth - PIP_EDGE_PADDING);
  const maxY = Math.max(PIP_EDGE_PADDING, stageHeight - pipHeight - PIP_EDGE_PADDING);
  return {
    x: Math.min(Math.max(PIP_EDGE_PADDING, x), maxX),
    y: Math.min(Math.max(PIP_EDGE_PADDING, y), maxY),
  };
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function CallModal({
  call,
  soundEnabled,
  onAcceptIncoming,
  onRejectIncoming,
  onEndCall,
  onDismissEnded,
  onToggleMute,
  onToggleCamera,
  onToggleSpeaker,
  onSwitchCamera,
}: CallModalProps) {
  const { isEnglish, t } = useLanguage();
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [pipPos, setPipPos] = useState<{ x: number; y: number } | null>(null);
  const [isDraggingPip, setIsDraggingPip] = useState(false);

  const callRootRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pipRef = useRef<HTMLDivElement | null>(null);
  const dragSessionRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    stageWidth: number;
    stageHeight: number;
    pipWidth: number;
    pipHeight: number;
  } | null>(null);

  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const isTerminalPhase = Boolean(
    call &&
      (call.phase === 'ended' ||
        call.phase === 'rejected' ||
        call.phase === 'missed' ||
        call.phase === 'error')
  );

  const shouldEnableImmersive = Boolean(
    call && call.mode === 'active' && call.callType === 'video' && !isTerminalPhase
  );

  // Aktifkan mode layar penuh imersif saat video call aktif agar navigasi HP tersembunyi,
  // lalu kembalikan ke mode normal saat panggilan berakhir atau komponen dilepas.
  useEffect(() => {
    if (!shouldEnableImmersive) {
      setCallImmersiveMode(false);
      return;
    }
    setCallImmersiveMode(true, callRootRef.current);
    return () => {
      setCallImmersiveMode(false);
    };
  }, [shouldEnableImmersive]);

  // Reset posisi PIP ke sudut kanan bawah saat panggilan baru dimulai.
  useEffect(() => {
    setPipPos(null);
    setIsDraggingPip(false);
    dragSessionRef.current = null;
  }, [call?.callId]);

  // Pastikan PIP selalu berada di dalam batas area layar saat ukuran viewport berubah.
  useEffect(() => {
    if (!pipPos || !stageRef.current || !pipRef.current) return;
    const clampCurrent = () => {
      const stageEl = stageRef.current;
      const pipEl = pipRef.current;
      if (!stageEl || !pipEl) return;
      const stageRect = stageEl.getBoundingClientRect();
      const pipRect = pipEl.getBoundingClientRect();
      setPipPos((prev) => {
        if (!prev) return prev;
        const clamped = clampPipPosition(
          prev.x,
          prev.y,
          stageRect.width,
          stageRect.height,
          pipRect.width,
          pipRect.height
        );
        if (clamped.x === prev.x && clamped.y === prev.y) return prev;
        return clamped;
      });
    };

    window.addEventListener('resize', clampCurrent);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(clampCurrent);
      observer.observe(stageRef.current);
    }

    return () => {
      window.removeEventListener('resize', clampCurrent);
      observer?.disconnect();
    };
  }, [pipPos !== null]);

  // Hitung durasi panggilan saat status sudah terhubung.
  useEffect(() => {
    if (!call || call.mode !== 'active' || call.phase !== 'connected') {
      if (
        !call ||
        call.phase === 'calling' ||
        call.phase === 'ringing' ||
        call.phase === 'connecting'
      ) {
        setElapsedSeconds(0);
      }
      return;
    }

    const startedAt = Date.now();
    setElapsedSeconds(0);
    const interval = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);

    return () => window.clearInterval(interval);
  }, [call?.callId, call?.mode, call?.phase]);

  // Putar nada dering & getaran terpusat saat ada panggilan masuk (jika suara diaktifkan).
  useEffect(() => {
    if (!call || call.mode !== 'incoming' || !soundEnabled) {
      stopIncomingCallRingtone();
      return;
    }

    startIncomingCallRingtone(call.callId);
    return () => {
      stopIncomingCallRingtone();
    };
  }, [call?.callId, call?.mode, soundEnabled]);

  // Sambungkan MediaStream lokal ke elemen <video> lokal dan pastikan play ulang saat kamera berganti.
  useEffect(() => {
    const localEl = localVideoRef.current;
    if (!localEl) return;
    localEl.muted = true;
    const nextStream = call?.localStream ?? null;
    if (localEl.srcObject !== nextStream) {
      localEl.srcObject = nextStream;
    }
    if (nextStream) {
      void localEl.play().catch(() => {});
    }
  }, [call?.localStream, call?.isCameraOff, call?.mode, call?.facingMode]);

  useEffect(() => {
    const remoteStream = call?.remoteStream ?? null;
    const isVideoCall = call?.callType === 'video';
    const videoEl = remoteVideoRef.current;
    const audioEl = remoteAudioRef.current;

    const tryPlayRemoteVideo = () => {
      if (!videoEl || !remoteStream) return;
      if (videoEl.srcObject !== remoteStream) {
        videoEl.srcObject = remoteStream;
      }
      videoEl.muted = false;
      videoEl.volume = 1.0;
      void videoEl.play().catch(() => {});
    };

    const tryPlayRemoteAudio = () => {
      if (!audioEl) return;
      if (isVideoCall) {
        // Pada panggilan video, audio diputar langsung oleh elemen <video> (muted={false}) agar tidak ganda.
        audioEl.muted = true;
        if (audioEl.srcObject !== null) {
          audioEl.srcObject = null;
        }
        return;
      }
      if (audioEl.srcObject !== remoteStream) {
        audioEl.srcObject = remoteStream;
      }
      audioEl.volume = 1.0;
      audioEl.muted = false;
      if (remoteStream) {
        void audioEl.play().catch(() => {});
      }
    };

    if (videoEl) {
      if (videoEl.srcObject !== remoteStream) {
        videoEl.srcObject = remoteStream;
      }
      videoEl.muted = false;
      videoEl.volume = 1.0;
      if (remoteStream) {
        tryPlayRemoteVideo();
      }
    }

    tryPlayRemoteAudio();

    const updateRemoteVideoState = () => {
      const tracks = remoteStream?.getVideoTracks() ?? [];
      const hasLiveTrack = tracks.some((t) => t.readyState === 'live' && t.enabled);
      const hasRenderedFrames = Boolean(
        videoEl && videoEl.videoWidth > 0 && videoEl.videoHeight > 0
      );
      setHasRemoteVideo(hasLiveTrack || hasRenderedFrames);
    };

    updateRemoteVideoState();
    if (!remoteStream) {
      setHasRemoteVideo(false);
      return;
    }

    const trackedVideoIds = new Set<string>();
    const handleTrackUnmute = () => {
      updateRemoteVideoState();
      tryPlayRemoteVideo();
    };
    const handleVideoEvent = () => {
      updateRemoteVideoState();
      tryPlayRemoteVideo();
    };
    const handleAudioEvent = () => {
      tryPlayRemoteAudio();
    };

    const attachVideoTrackListeners = (track: MediaStreamTrack) => {
      if (track.kind !== 'video' || trackedVideoIds.has(track.id)) return;
      trackedVideoIds.add(track.id);
      track.addEventListener('unmute', handleTrackUnmute);
      track.addEventListener('mute', updateRemoteVideoState);
      track.addEventListener('ended', updateRemoteVideoState);
    };

    for (const track of remoteStream.getVideoTracks()) {
      attachVideoTrackListeners(track);
    }

    const handleStreamTrackAdded = (event: MediaStreamTrackEvent) => {
      if (event.track) {
        attachVideoTrackListeners(event.track);
      }
      updateRemoteVideoState();
      if (event.track?.kind === 'video') {
        tryPlayRemoteVideo();
      } else {
        tryPlayRemoteAudio();
      }
    };

    remoteStream.addEventListener('addtrack', handleStreamTrackAdded);
    remoteStream.addEventListener('removetrack', updateRemoteVideoState);
    videoEl?.addEventListener('loadedmetadata', handleVideoEvent);
    videoEl?.addEventListener('canplay', handleVideoEvent);
    videoEl?.addEventListener('loadeddata', handleVideoEvent);
    videoEl?.addEventListener('playing', handleVideoEvent);
    videoEl?.addEventListener('resize', updateRemoteVideoState);
    audioEl?.addEventListener('loadedmetadata', handleAudioEvent);
    audioEl?.addEventListener('canplay', handleAudioEvent);

    return () => {
      for (const track of remoteStream.getVideoTracks()) {
        track.removeEventListener('unmute', handleTrackUnmute);
        track.removeEventListener('mute', updateRemoteVideoState);
        track.removeEventListener('ended', updateRemoteVideoState);
      }
      remoteStream.removeEventListener('addtrack', handleStreamTrackAdded);
      remoteStream.removeEventListener('removetrack', updateRemoteVideoState);
      videoEl?.removeEventListener('loadedmetadata', handleVideoEvent);
      videoEl?.removeEventListener('canplay', handleVideoEvent);
      videoEl?.removeEventListener('loadeddata', handleVideoEvent);
      videoEl?.removeEventListener('playing', handleVideoEvent);
      videoEl?.removeEventListener('resize', updateRemoteVideoState);
      audioEl?.removeEventListener('loadedmetadata', handleAudioEvent);
      audioEl?.removeEventListener('canplay', handleAudioEvent);
    };
  }, [call?.remoteStream, call?.remoteStreamRevision, call?.mode, call?.callType, call?.phase]);

  const handlePipPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const stageEl = stageRef.current;
    const pipEl = pipRef.current;
    if (!stageEl || !pipEl) return;

    const stageRect = stageEl.getBoundingClientRect();
    const pipRect = pipEl.getBoundingClientRect();
    const originX = pipPos?.x ?? pipRect.left - stageRect.left;
    const originY = pipPos?.y ?? pipRect.top - stageRect.top;

    dragSessionRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX,
      originY,
      stageWidth: stageRect.width,
      stageHeight: stageRect.height,
      pipWidth: pipRect.width,
      pipHeight: pipRect.height,
    };
    setIsDraggingPip(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Abaikan jika browser tidak mengizinkan pointer capture.
    }
  };

  const handlePipPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const session = dragSessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    const dx = e.clientX - session.startClientX;
    const dy = e.clientY - session.startClientY;
    const next = clampPipPosition(
      session.originX + dx,
      session.originY + dy,
      session.stageWidth,
      session.stageHeight,
      session.pipWidth,
      session.pipHeight
    );
    setPipPos(next);
  };

  const handlePipPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const session = dragSessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    dragSessionRef.current = null;
    setIsDraggingPip(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Abaikan.
    }
  };

  if (!call) return null;

  const statusText = (() => {
    if (call.mode === 'incoming') {
      return call.callType === 'video'
        ? isEnglish
          ? 'Incoming Video Call...'
          : 'Panggilan Video Masuk...'
        : isEnglish
          ? 'Incoming Voice Call...'
          : 'Panggilan Suara Masuk...';
    }
    switch (call.phase) {
      case 'calling':
        return t.callModal.callingTitle;
      case 'ringing':
        return t.callModal.ringingTitle;
      case 'connecting':
        return t.callModal.connectingTitle;
      case 'connected':
        return formatDuration(elapsedSeconds);
      case 'rejected':
        return isEnglish ? 'Call Declined' : 'Panggilan Ditolak';
      case 'missed':
        return t.callModal.noAnswerTitle;
      case 'ended':
        return t.callModal.endedTitle;
      case 'error':
        return t.callModal.errorTitle;
    }
  })();

  if (call.mode === 'incoming') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="incoming-call-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      >
        <div className="w-full max-w-sm overflow-hidden rounded-3xl border border-white/15 bg-gradient-to-b from-[#0A2540] to-[#071D36] p-6 text-center text-white shadow-2xl">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-sky-100">
            {call.callType === 'video' ? (
              <Video className="h-3.5 w-3.5 text-[#38BDF8]" aria-hidden="true" />
            ) : (
              <PhoneIncoming className="h-3.5 w-3.5 text-[#38BDF8]" aria-hidden="true" />
            )}
            <span>
              {call.callType === 'video'
                ? t.callModal.incomingVideoSubtitle
                : t.callModal.incomingAudioSubtitle}
            </span>
          </div>

          <div className="relative mx-auto mt-6 flex h-24 w-24 items-center justify-center">
            <span className="absolute inset-0 animate-ping rounded-full bg-[#00B4F0]/25" />
            <Avatar
              name={call.peerName}
              colorClass={call.peerAvatarColor || 'bg-[#0099E5] text-white'}
              photoUrl={call.peerPhotoUrl}
              size="lg"
            />
          </div>

          <h2 id="incoming-call-title" className="mt-4 truncate text-xl font-bold text-white">
            {call.peerName}
          </h2>
          <p className="mt-1 text-sm text-sky-200">{statusText}</p>

          <div className="mt-8 flex items-center justify-center gap-6">
            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={onRejectIncoming}
                aria-label={t.callModal.declineBtn}
                className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg transition-transform hover:scale-105 hover:bg-rose-700"
              >
                <PhoneOff className="h-6 w-6" aria-hidden="true" />
              </button>
              <span className="text-xs font-medium text-sky-100">{t.callModal.declineBtn}</span>
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={onAcceptIncoming}
                aria-label={t.callModal.acceptBtn}
                className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg transition-transform hover:scale-105 hover:bg-emerald-700"
              >
                {call.callType === 'video' ? (
                  <Video className="h-6 w-6" aria-hidden="true" />
                ) : (
                  <Phone className="h-6 w-6" aria-hidden="true" />
                )}
              </button>
              <span className="text-xs font-medium text-sky-100">{t.callModal.acceptBtn}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={callRootRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="active-call-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#041224] p-0 sm:bg-slate-950/85 sm:p-4 sm:backdrop-blur-xs"
    >
      <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-gradient-to-b from-[#0A2540] via-[#071D36] to-[#041224] text-white shadow-2xl sm:h-[680px] sm:max-h-[92dvh] sm:max-w-lg sm:rounded-3xl sm:border sm:border-white/10">
        {/* Audio element tersembunyi untuk panggilan suara 1-on-1 */}
        {call.callType === 'audio' && (
          <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
        )}

        {/* Header informasi panggilan (hanya ikon + jenis panggilan, tanpa duplikasi nama & status) */}
        <header className="relative z-20 flex items-center justify-between gap-3 bg-gradient-to-b from-[#041224]/90 to-[#041224]/25 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-[#38BDF8]">
              {call.callType === 'video' ? (
                <Video className="h-4 w-4" aria-hidden="true" />
              ) : (
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
            <span className="truncate text-sm font-semibold text-sky-100">
              {call.callType === 'video'
                ? t.callModal.videoTypeLabel
                : t.callModal.audioTypeLabel}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {call.callType === 'video' &&
              hasRemoteVideo &&
              call.phase === 'connected' && (
                <span className="rounded-full bg-[#041224]/60 px-2.5 py-1 text-xs font-semibold text-sky-100 tabular-nums backdrop-blur-xs">
                  {formatDuration(elapsedSeconds)}
                </span>
              )}

            {isTerminalPhase && (
              <button
                type="button"
                onClick={onDismissEnded}
                aria-label={t.callModal.closeWindowBtn}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </header>

        {/* Area Video / Avatar Utama + Stage pembatas PIP */}
        <div
          ref={stageRef}
          className="relative flex flex-1 items-center justify-center overflow-hidden px-4"
        >
          {call.callType === 'video' && (
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              muted={false}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
                hasRemoteVideo &&
                (call.phase === 'connected' || call.phase === 'connecting')
                  ? 'opacity-100'
                  : 'opacity-0'
              }`}
            />
          )}

          {(!hasRemoteVideo ||
            call.callType === 'audio' ||
            (call.phase !== 'connected' && call.phase !== 'connecting')) && (
            <div className="relative z-10 flex flex-col items-center text-center">
              <div className="relative flex h-28 w-28 items-center justify-center">
                {(call.phase === 'calling' ||
                  call.phase === 'ringing' ||
                  call.phase === 'connecting') && (
                  <span className="absolute inset-0 animate-ping rounded-full bg-[#00B4F0]/20" />
                )}
                <Avatar
                  name={call.peerName}
                  colorClass={call.peerAvatarColor || 'bg-[#0099E5] text-white'}
                  photoUrl={call.peerPhotoUrl}
                  size="lg"
                />
              </div>
              <h2
                id="active-call-title"
                className="mt-4 max-w-[280px] truncate text-xl font-bold text-white"
              >
                {call.peerName}
              </h2>
              <p className="mt-1 text-sm font-medium text-sky-200 tabular-nums">
                {statusText}
              </p>

              {call.isOutgoing &&
                (call.phase === 'calling' || call.phase === 'ringing') &&
                typeof call.peerIsOnline === 'boolean' && (
                  <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-sky-100/90 backdrop-blur-xs">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        call.peerIsOnline ? 'bg-emerald-400' : 'bg-amber-400/85'
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      {call.peerIsOnline
                        ? t.callModal.peerActiveStatus
                        : t.callModal.peerOfflineWaiting}
                    </span>
                  </div>
                )}
            </div>
          )}

          {/* Pratinjau kamera lokal (Picture-in-Picture) yang dapat digeser bebas di dalam area panggilan */}
          {call.callType === 'video' && !isTerminalPhase && (
              <div
                ref={pipRef}
                onPointerDown={handlePipPointerDown}
                onPointerMove={handlePipPointerMove}
                onPointerUp={handlePipPointerEnd}
                onPointerCancel={handlePipPointerEnd}
                role="region"
                aria-label={
                  isEnglish
                    ? 'Your camera preview (drag to move)'
                    : 'Pratinjau kamera Anda (geser untuk memindahkan posisi)'
                }
                style={
                  pipPos
                    ? { left: `${pipPos.x}px`, top: `${pipPos.y}px` }
                    : undefined
                }
                className={`absolute z-20 h-36 w-26 touch-none select-none overflow-hidden rounded-2xl border bg-slate-900 shadow-xl transition-shadow sm:h-40 sm:w-28 ${
                  pipPos ? '' : 'right-3 bottom-3'
                } ${
                  isDraggingPip
                    ? 'cursor-grabbing border-[#00D2FF] ring-2 ring-[#00D2FF]/40'
                    : 'cursor-grab border-white/25 hover:border-white/50'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1.5 left-1/2 z-10 h-1 w-7 -translate-x-1/2 rounded-full bg-white/55 shadow-xs"
                />
                {call.localStream && !call.isCameraOff ? (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`pointer-events-none h-full w-full object-cover ${
                      call.facingMode === 'user' ? '-scale-x-100' : ''
                    }`}
                  />
                ) : (
                  <div className="pointer-events-none flex h-full w-full flex-col items-center justify-center gap-1 bg-slate-800 px-2 text-center text-[11px] text-slate-300">
                    <VideoOff className="h-5 w-5 text-slate-400" aria-hidden="true" />
                    <span>{t.callModal.cameraOnLabel}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {call.errorMessage && (
            <div
              role="alert"
              className="mx-4 mb-2 rounded-xl border border-rose-400/40 bg-rose-950/85 px-3.5 py-2.5 text-center text-xs leading-relaxed text-rose-100"
            >
              {mapCallErrorMessage(call.errorMessage, isEnglish)}
            </div>
          )}

          {/* Bilah Kontrol Panggilan */}
          <footer className="relative z-20 flex items-start justify-center gap-2.5 bg-gradient-to-t from-[#041224]/95 via-[#041224]/75 to-transparent px-3 pt-4 pb-[max(1.75rem,env(safe-area-inset-bottom))] sm:gap-4 sm:px-5 sm:pb-6">
            {!isTerminalPhase ? (
              <>
                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleMute}
                    aria-label={call.isMuted ? t.callModal.muteOnAria : t.callModal.muteOffAria}
                    title={call.isMuted ? t.callModal.muteOnAria : t.callModal.muteOffAria}
                    className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors ${
                      call.isMuted
                        ? 'bg-white text-slate-900'
                        : 'bg-white/15 text-white hover:bg-white/25'
                    }`}
                  >
                    {call.isMuted ? (
                      <MicOff className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Mic className="h-5 w-5" aria-hidden="true" />
                    )}
                  </button>
                  <span className="text-[11px] font-medium text-sky-100/90">
                    {call.isMuted ? t.callModal.mutedShortLabel : t.callModal.micShortLabel}
                  </span>
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleSpeaker}
                    aria-label={
                      call.isSpeakerOn
                        ? t.callModal.speakerOnAria
                        : t.callModal.speakerOffAria
                    }
                    title={
                      call.isSpeakerOn
                        ? t.callModal.speakerOnAria
                        : t.callModal.speakerOffAria
                    }
                    className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors ${
                      call.isSpeakerOn
                        ? 'bg-white text-slate-900'
                        : 'bg-white/15 text-white hover:bg-white/25'
                    }`}
                  >
                    {call.isSpeakerOn ? (
                      <Volume2 className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <VolumeX className="h-5 w-5" aria-hidden="true" />
                    )}
                  </button>
                  <span className="text-[11px] font-medium text-sky-100/90">
                    {t.callModal.speakerShortLabel}
                  </span>
                </div>

                {call.callType === 'video' && (
                  <>
                    <div className="flex flex-col items-center gap-1.5">
                      <button
                        type="button"
                        onClick={onToggleCamera}
                        aria-label={
                          call.isCameraOff
                            ? t.callModal.cameraOnAria
                            : t.callModal.cameraOffAria
                        }
                        title={
                          call.isCameraOff
                            ? t.callModal.cameraOnAria
                            : t.callModal.cameraOffAria
                        }
                        className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors ${
                          call.isCameraOff
                            ? 'bg-white text-slate-900'
                            : 'bg-white/15 text-white hover:bg-white/25'
                        }`}
                      >
                        {call.isCameraOff ? (
                          <VideoOff className="h-5 w-5" aria-hidden="true" />
                        ) : (
                          <Video className="h-5 w-5" aria-hidden="true" />
                        )}
                      </button>
                      <span className="text-[11px] font-medium text-sky-100/90">
                        {t.callModal.cameraShortLabel}
                      </span>
                    </div>

                    <div className="flex flex-col items-center gap-1.5">
                      <button
                        type="button"
                        disabled={Boolean(call.isSwitchingCamera)}
                        aria-busy={Boolean(call.isSwitchingCamera)}
                        onClick={onSwitchCamera}
                        aria-label={
                          call.isSwitchingCamera
                            ? isEnglish
                              ? 'Switching camera...'
                              : 'Sedang mengganti kamera...'
                            : t.callModal.switchCameraAria
                        }
                        title={t.callModal.switchCameraLabel}
                        className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors ${
                          call.facingMode === 'environment'
                            ? 'bg-white text-slate-900'
                            : 'bg-white/15 text-white hover:bg-white/25'
                        } disabled:opacity-60`}
                      >
                        {call.isSwitchingCamera ? (
                          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                        ) : (
                          <SwitchCamera className="h-5 w-5" aria-hidden="true" />
                        )}
                      </button>
                      <span className="text-[11px] font-medium text-sky-100/90">
                        {t.callModal.flipShortLabel}
                      </span>
                    </div>
                  </>
                )}

                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onEndCall}
                    aria-label={t.callModal.endCallAria}
                    title={t.callModal.endCallAria}
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg transition-transform hover:scale-105 hover:bg-rose-700"
                  >
                    <PhoneOff className="h-5 w-5" aria-hidden="true" />
                  </button>
                  <span className="text-[11px] font-medium text-rose-200">
                    {t.callModal.endShortLabel}
                  </span>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={onDismissEnded}
                className="min-h-[44px] rounded-full bg-white/15 px-6 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/25"
              >
                {t.common.close}
              </button>
            )}
          </footer>
        </div>
      </div>
    );
  }

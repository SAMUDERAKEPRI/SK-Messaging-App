import {
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  Smartphone,
  SwitchCamera,
  Video,
  VideoOff,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { CallSessionPhase } from '../services/callService';
import type { CallType } from '../types/messaging';
import { Avatar } from './Avatar';

export interface ActiveCallModalView {
  mode: 'incoming' | 'active';
  callId: string;
  callType: CallType;
  peerName: string;
  peerPhotoUrl?: string;
  peerAvatarColor?: string;
  isOutgoing?: boolean;
  phase: CallSessionPhase;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  remoteStreamRevision?: number;
  isMuted: boolean;
  isCameraOff: boolean;
  isSpeakerOn: boolean;
  facingMode: 'user' | 'environment';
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
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);

  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  // Hitung durasi panggilan saat status sudah terhubung.
  useEffect(() => {
    if (!call || call.mode !== 'active' || call.phase !== 'connected') {
      if (!call || call.phase === 'ringing' || call.phase === 'connecting') {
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

  // Nada dering Web Audio API ringan saat ada panggilan masuk (jika suara diaktifkan).
  useEffect(() => {
    if (!call || call.mode !== 'incoming' || !soundEnabled) return;

    let audioCtx: AudioContext | null = null;
    let ringTimer: number | null = null;

    const playPulse = () => {
      try {
        const AudioCtxCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtxCtor) return;
        if (!audioCtx) {
          audioCtx = new AudioCtxCtor();
        }
        if (audioCtx.state === 'suspended') {
          void audioCtx.resume().catch(() => {});
        }
        const now = audioCtx.currentTime;
        const osc1 = audioCtx.createOscillator();
        const osc2 = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc1.type = 'sine';
        osc2.type = 'sine';
        osc1.frequency.setValueAtTime(440, now);
        osc2.frequency.setValueAtTime(554.37, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.06, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(audioCtx.destination);
        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.58);
        osc2.stop(now + 0.58);
      } catch {
        // Abaikan pembatasan autoplay peramban.
      }
    };

    playPulse();
    ringTimer = window.setInterval(playPulse, 2000);

    return () => {
      if (ringTimer !== null) window.clearInterval(ringTimer);
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
      }
    };
  }, [call?.callId, call?.mode, soundEnabled]);

  // Sambungkan MediaStream lokal & jarak jauh ke elemen <video> / <audio>.
  useEffect(() => {
    const localEl = localVideoRef.current;
    if (!localEl) return;
    localEl.srcObject = call?.localStream ?? null;
    if (call?.localStream) {
      void localEl.play().catch(() => {});
    }
  }, [call?.localStream, call?.isCameraOff, call?.mode]);

  useEffect(() => {
    const remoteStream = call?.remoteStream ?? null;
    const videoEl = remoteVideoRef.current;
    const audioEl = remoteAudioRef.current;

    if (videoEl) {
      if (videoEl.srcObject !== remoteStream) {
        videoEl.srcObject = remoteStream;
      }
      if (remoteStream) {
        void videoEl.play().catch(() => {});
      }
    }

    if (audioEl) {
      if (audioEl.srcObject !== remoteStream) {
        audioEl.srcObject = remoteStream;
      }
      audioEl.volume = 1.0;
      audioEl.muted = false;
      if (remoteStream) {
        void audioEl.play().catch(() => {});
      }
    }

    const updateRemoteVideoState = () => {
      const tracks = remoteStream?.getVideoTracks() ?? [];
      const hasLiveTrack = tracks.some((t) => t.readyState === 'live' && t.enabled);
      const hasRenderedFrames = Boolean(videoEl && videoEl.videoWidth > 0 && videoEl.videoHeight > 0);
      setHasRemoteVideo(hasLiveTrack || hasRenderedFrames);
    };

    updateRemoteVideoState();
    if (!remoteStream) {
      setHasRemoteVideo(false);
      return;
    }

    const videoTracks = remoteStream.getVideoTracks();
    for (const track of videoTracks) {
      track.addEventListener('unmute', updateRemoteVideoState);
      track.addEventListener('mute', updateRemoteVideoState);
      track.addEventListener('ended', updateRemoteVideoState);
    }

    const handleVideoEvent = () => {
      updateRemoteVideoState();
      if (videoEl) {
        void videoEl.play().catch(() => {});
      }
    };
    const handleAudioEvent = () => {
      if (audioEl) {
        void audioEl.play().catch(() => {});
      }
    };

    remoteStream.addEventListener('addtrack', updateRemoteVideoState);
    remoteStream.addEventListener('removetrack', updateRemoteVideoState);
    videoEl?.addEventListener('loadedmetadata', handleVideoEvent);
    videoEl?.addEventListener('loadeddata', handleVideoEvent);
    videoEl?.addEventListener('playing', handleVideoEvent);
    videoEl?.addEventListener('resize', updateRemoteVideoState);
    audioEl?.addEventListener('loadedmetadata', handleAudioEvent);

    return () => {
      for (const track of videoTracks) {
        track.removeEventListener('unmute', updateRemoteVideoState);
        track.removeEventListener('mute', updateRemoteVideoState);
        track.removeEventListener('ended', updateRemoteVideoState);
      }
      remoteStream.removeEventListener('addtrack', updateRemoteVideoState);
      remoteStream.removeEventListener('removetrack', updateRemoteVideoState);
      videoEl?.removeEventListener('loadedmetadata', handleVideoEvent);
      videoEl?.removeEventListener('loadeddata', handleVideoEvent);
      videoEl?.removeEventListener('playing', handleVideoEvent);
      videoEl?.removeEventListener('resize', updateRemoteVideoState);
      audioEl?.removeEventListener('loadedmetadata', handleAudioEvent);
    };
  }, [call?.remoteStream, call?.remoteStreamRevision, call?.mode, call?.callType, call?.phase]);

  if (!call) return null;

  const isTerminalPhase =
    call.phase === 'ended' ||
    call.phase === 'rejected' ||
    call.phase === 'missed' ||
    call.phase === 'error';

  const statusText = (() => {
    if (call.mode === 'incoming') {
      return call.callType === 'video'
        ? 'Panggilan Video Masuk...'
        : 'Panggilan Suara Masuk...';
    }
    switch (call.phase) {
      case 'ringing':
        return call.isOutgoing ? 'Memanggil...' : 'Berdering...';
      case 'connecting':
        return 'Menghubungkan...';
      case 'connected':
        return formatDuration(elapsedSeconds);
      case 'rejected':
        return 'Panggilan Ditolak';
      case 'missed':
        return 'Tidak Dijawab';
      case 'ended':
        return 'Panggilan Berakhir';
      case 'error':
        return 'Panggilan Gagal';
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
        <div className="w-full max-w-sm overflow-hidden rounded-3xl border border-white/15 bg-gradient-to-b from-[#083B6B] to-[#06294B] p-6 text-center text-white shadow-2xl">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-sky-100">
            {call.callType === 'video' ? (
              <Video className="h-3.5 w-3.5 text-[#5EEAD4]" aria-hidden="true" />
            ) : (
              <PhoneIncoming className="h-3.5 w-3.5 text-[#5EEAD4]" aria-hidden="true" />
            )}
            <span>
              {call.callType === 'video' ? 'Panggilan Video Masuk' : 'Panggilan Suara Masuk'}
            </span>
          </div>

          <div className="relative mx-auto mt-6 flex h-24 w-24 items-center justify-center">
            <span className="absolute inset-0 animate-ping rounded-full bg-[#5EEAD4]/25" />
            <Avatar
              name={call.peerName}
              colorClass={call.peerAvatarColor || 'bg-[#0B4F8A] text-white'}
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
                aria-label="Tolak panggilan"
                className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg transition-transform hover:scale-105 hover:bg-rose-700"
              >
                <PhoneOff className="h-6 w-6" aria-hidden="true" />
              </button>
              <span className="text-xs font-medium text-sky-100">Tolak</span>
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={onAcceptIncoming}
                aria-label="Terima panggilan"
                className="flex h-14 w-14 items-center justify-center rounded-full bg-[#0D9488] text-white shadow-lg transition-transform hover:scale-105 hover:bg-[#0F766E]"
              >
                {call.callType === 'video' ? (
                  <Video className="h-6 w-6" aria-hidden="true" />
                ) : (
                  <Phone className="h-6 w-6" aria-hidden="true" />
                )}
              </button>
              <span className="text-xs font-medium text-sky-100">Terima</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="active-call-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-0 backdrop-blur-xs sm:p-4"
    >
      <div className="relative flex h-full w-full flex-col overflow-hidden bg-gradient-to-b from-[#062B4E] via-[#07213B] to-slate-950 text-white shadow-2xl sm:h-[640px] sm:max-h-[90dvh] sm:max-w-lg sm:rounded-3xl sm:border sm:border-white/10">
        {/* Audio element tersembunyi untuk memutar suara jarak jauh */}
        <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

        {/* Header informasi panggilan */}
        <header className="relative z-20 flex items-center justify-between gap-3 bg-gradient-to-b from-slate-950/75 to-transparent px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-[#5EEAD4]">
              {call.callType === 'video' ? (
                <Video className="h-4 w-4" aria-hidden="true" />
              ) : (
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <h2 id="active-call-title" className="truncate text-sm font-bold text-white sm:text-base">
                {call.peerName}
              </h2>
              <p className="text-xs font-medium text-sky-200 tabular-nums">{statusText}</p>
            </div>
          </div>

          {isTerminalPhase && (
            <button
              type="button"
              onClick={onDismissEnded}
              aria-label="Tutup layar panggilan"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </header>

        {/* Area Video / Avatar Utama */}
        <div className="relative flex flex-1 items-center justify-center overflow-hidden px-4">
          {call.callType === 'video' && (
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              muted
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
                {(call.phase === 'ringing' || call.phase === 'connecting') && (
                  <span className="absolute inset-0 animate-ping rounded-full bg-[#5EEAD4]/20" />
                )}
                <Avatar
                  name={call.peerName}
                  colorClass={call.peerAvatarColor || 'bg-[#0B4F8A] text-white'}
                  photoUrl={call.peerPhotoUrl}
                  size="lg"
                />
              </div>
              <p className="mt-4 text-lg font-bold text-white">{call.peerName}</p>
              <p className="mt-1 text-sm text-sky-200 tabular-nums">{statusText}</p>
            </div>
          )}

          {/* Pratinjau kamera lokal (Picture-in-Picture) untuk panggilan video */}
          {call.callType === 'video' && !isTerminalPhase && (
            <div className="absolute right-4 bottom-4 z-20 h-36 w-26 overflow-hidden rounded-2xl border border-white/20 bg-slate-900 shadow-xl sm:h-40 sm:w-28">
              {call.localStream && !call.isCameraOff ? (
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`h-full w-full object-cover ${
                    call.facingMode === 'user' ? '-scale-x-100' : ''
                  }`}
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-slate-800 px-2 text-center text-[11px] text-slate-300">
                  <VideoOff className="h-5 w-5 text-slate-400" aria-hidden="true" />
                  <span>Kamera Mati</span>
                </div>
              )}
            </div>
          )}
        </div>

        {call.errorMessage && (
          <div
            role="alert"
            className="mx-4 mb-2 rounded-xl border border-rose-400/40 bg-rose-950/80 px-3.5 py-2.5 text-center text-xs text-rose-100"
          >
            {call.errorMessage}
          </div>
        )}

        {/* Bilah Kontrol Panggilan */}
        <footer className="relative z-20 flex items-center justify-center gap-3.5 bg-gradient-to-t from-slate-950/90 via-slate-950/60 to-transparent px-5 pt-4 pb-6">
          {!isTerminalPhase ? (
            <>
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={call.isMuted ? 'Aktifkan mikrofon' : 'Bisukan mikrofon'}
                title={call.isMuted ? 'Aktifkan Mikrofon' : 'Bisukan Mikrofon'}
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

              <button
                type="button"
                onClick={onToggleSpeaker}
                aria-label={
                  call.isSpeakerOn
                    ? 'Alihkan suara ke earpiece ponsel'
                    : 'Aktifkan speaker panggilan'
                }
                title={call.isSpeakerOn ? 'Speaker Aktif (Ketuk untuk Earpiece)' : 'Mode Earpiece (Ketuk untuk Speaker)'}
                className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors ${
                  call.isSpeakerOn
                    ? 'bg-white text-slate-900'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                {call.isSpeakerOn ? (
                  <Volume2 className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Smartphone className="h-5 w-5" aria-hidden="true" />
                )}
              </button>

              {call.callType === 'video' && (
                <>
                  <button
                    type="button"
                    onClick={onToggleCamera}
                    aria-label={call.isCameraOff ? 'Nyalakan kamera' : 'Matikan kamera'}
                    title={call.isCameraOff ? 'Nyalakan Kamera' : 'Matikan Kamera'}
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

                  <button
                    type="button"
                    onClick={onSwitchCamera}
                    aria-label="Ganti kamera depan atau belakang"
                    title="Ganti Kamera"
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
                  >
                    <SwitchCamera className="h-5 w-5" aria-hidden="true" />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={onEndCall}
                aria-label="Tutup panggilan"
                title="Tutup Panggilan"
                className="flex h-13 w-13 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg transition-transform hover:scale-105 hover:bg-rose-700"
              >
                <PhoneOff className="h-5.5 w-5.5" aria-hidden="true" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onDismissEnded}
              className="min-h-[44px] rounded-full bg-white/15 px-6 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/25"
            >
              Tutup
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}

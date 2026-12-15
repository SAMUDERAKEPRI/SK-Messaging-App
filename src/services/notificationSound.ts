/**
 * Pengelola suara notifikasi pesan masuk dan nada dering panggilan suara/video
 * untuk Browser/PWA maupun jembatan native Android.
 */

let sharedAudioCtx: AudioContext | null = null;
let audioUnlockAttached = false;
let messageAudioEl: HTMLAudioElement | null = null;
let ringtoneAudioEl: HTMLAudioElement | null = null;
let ringtoneIntervalId: number | null = null;
let vibrateIntervalId: number | null = null;
let activeRingtoneCallId: string | null = null;
let outgoingRingbackIntervalId: number | null = null;
let activeRingbackStopFn: (() => void) | null = null;

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function ensureAudioContext(): AudioContext | null {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    try {
      sharedAudioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function prepareOutgoingCallAudioContext(): void {
  if (typeof window === 'undefined') return;
  const ctx = ensureAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

function getMessageAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!messageAudioEl) {
    try {
      messageAudioEl = new Audio('/sounds/sk-message.wav');
      messageAudioEl.preload = 'auto';
      messageAudioEl.volume = 0.85;
    } catch {
      return null;
    }
  }
  return messageAudioEl;
}

function getRingtoneAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!ringtoneAudioEl) {
    try {
      ringtoneAudioEl = new Audio('/sounds/sk-ringtone.wav');
      ringtoneAudioEl.preload = 'auto';
      ringtoneAudioEl.loop = true;
      ringtoneAudioEl.volume = 0.9;
    } catch {
      return null;
    }
  }
  return ringtoneAudioEl;
}

export function setupAudioAutoUnlock(): void {
  if (typeof window === 'undefined' || audioUnlockAttached) return;
  audioUnlockAttached = true;

  const handleUserGesture = () => {
    unlockNotificationAudio();
  };

  window.addEventListener('pointerdown', handleUserGesture, { passive: true });
  window.addEventListener('touchstart', handleUserGesture, { passive: true });
  window.addEventListener('keydown', handleUserGesture, { passive: true });
}

export function unlockNotificationAudio(): void {
  if (typeof window === 'undefined') return;
  const ctx = ensureAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  const msgEl = getMessageAudioElement();
  if (msgEl) {
    try {
      msgEl.load();
    } catch {
      // Abaikan.
    }
  }
  const ringEl = getRingtoneAudioElement();
  if (ringEl) {
    try {
      ringEl.load();
    } catch {
      // Abaikan.
    }
  }
}

function playSynthesizedMessageChime(): void {
  const ctx = ensureAudioContext();
  if (!ctx || ctx.state !== 'running') return;
  try {
    const now = ctx.currentTime;
    const notes = [
      { freq: 1046.5, start: 0, dur: 0.14 },
      { freq: 1318.51, start: 0.09, dur: 0.22 },
    ];
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.start);
      gain.gain.setValueAtTime(0.001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.18, now + note.start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + note.start + note.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.02);
    }
  } catch {
    // Abaikan pembatasan autoplay peramban.
  }
}

function playSynthesizedRingPulse(): void {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  try {
    const now = ctx.currentTime;
    const steps = [
      { f1: 587.33, f2: 880, offset: 0, dur: 0.2 },
      { f1: 659.25, f2: 987.77, offset: 0.22, dur: 0.2 },
      { f1: 783.99, f2: 1174.66, offset: 0.44, dur: 0.34 },
    ];
    for (const step of steps) {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(step.f1, now + step.offset);
      osc2.frequency.setValueAtTime(step.f2, now + step.offset);
      gain.gain.setValueAtTime(0.001, now + step.offset);
      gain.gain.exponentialRampToValueAtTime(0.12, now + step.offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + step.offset + step.dur);
      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc1.start(now + step.offset);
      osc2.start(now + step.offset);
      osc1.stop(now + step.offset + step.dur + 0.02);
      osc2.stop(now + step.offset + step.dur + 0.02);
    }
  } catch {
    // Abaikan pembatasan autoplay peramban.
  }
}

function playOutgoingRingbackPulse(): void {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  activeRingbackStopFn?.();
  activeRingbackStopFn = null;

  try {
    const now = ctx.currentTime;
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const gain = ctx.createGain();
    oscA.type = 'sine';
    oscB.type = 'sine';
    oscA.frequency.setValueAtTime(440, now);
    oscB.frequency.setValueAtTime(480, now);

    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.03);
    gain.gain.setValueAtTime(0.055, now + 0.94);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 1.0);

    oscA.connect(gain);
    oscB.connect(gain);
    gain.connect(ctx.destination);

    let stopped = false;
    const stopNow = () => {
      if (stopped) return;
      stopped = true;
      try {
        const stopAt = ctx.currentTime;
        gain.gain.cancelScheduledValues(stopAt);
        gain.gain.setValueAtTime(0.0005, stopAt);
        oscA.stop(stopAt + 0.01);
        oscB.stop(stopAt + 0.01);
      } catch {
        // Abaikan jika oscillator sudah selesai.
      }
      try {
        gain.disconnect();
      } catch {
        // Abaikan.
      }
    };

    activeRingbackStopFn = stopNow;
    oscA.onended = () => {
      if (activeRingbackStopFn === stopNow) {
        activeRingbackStopFn = null;
      }
    };

    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + 1.02);
    oscB.stop(now + 1.02);
  } catch {
    // Abaikan pembatasan autoplay peramban.
  }
}

export function startOutgoingRingbackTone(): void {
  if (typeof window === 'undefined') return;
  if (outgoingRingbackIntervalId !== null) return;

  stopIncomingCallRingtone();
  playOutgoingRingbackPulse();
  outgoingRingbackIntervalId = window.setInterval(() => {
    playOutgoingRingbackPulse();
  }, 3000);
}

export function stopOutgoingRingbackTone(): void {
  if (outgoingRingbackIntervalId !== null && typeof window !== 'undefined') {
    window.clearInterval(outgoingRingbackIntervalId);
    outgoingRingbackIntervalId = null;
  }
  activeRingbackStopFn?.();
  activeRingbackStopFn = null;
}

export const playRingbackTone = startOutgoingRingbackTone;
export const stopRingbackTone = stopOutgoingRingbackTone;

export function suspendSynthesizedCallAudio(): void {
  stopOutgoingRingbackTone();
  stopIncomingCallRingtone();
  if (sharedAudioCtx && sharedAudioCtx.state === 'running') {
    void sharedAudioCtx.suspend().catch(() => {});
  }
}

export function playMessageNotificationSound(): void {
  if (typeof window === 'undefined') return;

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([120, 60, 120]);
    }
  } catch {
    // Abaikan jika browser memblokir getaran.
  }

  try {
    if (typeof window.SKAndroidAudio?.playMessageSound === 'function') {
      window.SKAndroidAudio.playMessageSound();
      return;
    }
  } catch {
    // Lanjut ke pemutaran audio web.
  }

  const audio = getMessageAudioElement();
  if (audio) {
    try {
      audio.currentTime = 0;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        void playPromise.catch(() => {
          playSynthesizedMessageChime();
        });
      }
      return;
    } catch {
      // Fallback ke Web Audio.
    }
  }

  playSynthesizedMessageChime();
}

export function startIncomingCallRingtone(callId?: string): void {
  if (typeof window === 'undefined') return;
  if (callId && activeRingtoneCallId === callId) {
    return;
  }

  stopOutgoingRingbackTone();
  stopIncomingCallRingtone();
  activeRingtoneCallId = callId ?? '__active_ring__';

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([450, 280, 450, 280, 450]);
      vibrateIntervalId = window.setInterval(() => {
        try {
          navigator.vibrate([450, 280, 450]);
        } catch {
          // Abaikan.
        }
      }, 2400);
    }
  } catch {
    // Abaikan.
  }

  try {
    if (typeof window.SKAndroidAudio?.startIncomingRingtone === 'function') {
      window.SKAndroidAudio.startIncomingRingtone();
      return;
    }
  } catch {
    // Lanjut ke fallback Web Audio / HTMLAudio.
  }

  const audio = getRingtoneAudioElement();
  if (audio) {
    try {
      audio.currentTime = 0;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        void playPromise.catch(() => {
          playSynthesizedRingPulse();
          if (ringtoneIntervalId === null) {
            ringtoneIntervalId = window.setInterval(playSynthesizedRingPulse, 2200);
          }
        });
      }
      return;
    } catch {
      // Fallback ke Web Audio.
    }
  }

  playSynthesizedRingPulse();
  ringtoneIntervalId = window.setInterval(playSynthesizedRingPulse, 2200);
}

export function stopIncomingCallRingtone(): void {
  activeRingtoneCallId = null;

  if (ringtoneIntervalId !== null && typeof window !== 'undefined') {
    window.clearInterval(ringtoneIntervalId);
    ringtoneIntervalId = null;
  }
  if (vibrateIntervalId !== null && typeof window !== 'undefined') {
    window.clearInterval(vibrateIntervalId);
    vibrateIntervalId = null;
  }

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(0);
    }
  } catch {
    // Abaikan.
  }

  try {
    window.SKAndroidAudio?.stopIncomingRingtone?.();
  } catch {
    // Abaikan.
  }

  if (ringtoneAudioEl) {
    try {
      ringtoneAudioEl.pause();
      ringtoneAudioEl.currentTime = 0;
    } catch {
      // Abaikan.
    }
  }
}

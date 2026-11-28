/**
 * Jembatan routing audio Android native (WebView JavascriptInterface) untuk panggilan WebRTC.
 * Mengatur AudioManager.MODE_IN_COMMUNICATION dan perpindahan Speaker / Earpiece.
 */

interface SKAndroidAudioNativeBridge {
  configureCallAudio?: (isVideoCall: boolean, speakerOn: boolean) => void;
  setSpeakerphone?: (enabled: boolean) => void;
  resetCallAudio?: () => void;
  isNativeAudioAvailable?: () => boolean;
}

declare global {
  interface Window {
    SKAndroidAudio?: SKAndroidAudioNativeBridge;
  }
}

export function isAndroidCallAudioSupported(): boolean {
  try {
    return typeof window !== 'undefined' && Boolean(window.SKAndroidAudio?.isNativeAudioAvailable?.());
  } catch {
    return false;
  }
}

export function configureCallAudioRouting(isVideoCall: boolean, speakerOn: boolean): void {
  try {
    window.SKAndroidAudio?.configureCallAudio?.(isVideoCall, speakerOn);
  } catch {
    // Abaikan di browser non-Capacitor.
  }
}

export function setCallSpeakerEnabled(enabled: boolean): void {
  try {
    window.SKAndroidAudio?.setSpeakerphone?.(enabled);
  } catch {
    // Abaikan di browser non-Capacitor.
  }
}

export function resetCallAudioRouting(): void {
  try {
    window.SKAndroidAudio?.resetCallAudio?.();
  } catch {
    // Abaikan di browser non-Capacitor.
  }
}

/**
 * Jembatan routing audio, notifikasi layar kunci, dan layanan latar belakang Android native
 * (WebView JavascriptInterface) untuk SMessaging.
 */

export interface NativeNotificationActionDetail {
  kind?: 'message' | 'call';
  threadId?: string;
  callId?: string;
  action?: 'open' | 'accept' | 'reject';
}

interface SKAndroidAudioNativeBridge {
  configureCallAudio?: (isVideoCall: boolean, speakerOn: boolean) => void;
  setSpeakerphone?: (enabled: boolean) => void;
  resetCallAudio?: () => void;
  isNativeAudioAvailable?: () => boolean;
  setImmersiveMode?: (enabled: boolean) => void;
  saveMediaToDevice?: (base64Data: string, mimeType: string, fileName: string) => string;
  playMessageSound?: () => void;
  startIncomingRingtone?: () => void;
  stopIncomingRingtone?: () => void;
  showIncomingMessageNotification?: (
    messageId: string,
    threadId: string,
    title: string,
    body: string
  ) => boolean;
  showIncomingCallNotification?: (
    callId: string,
    callerName: string,
    callType: string
  ) => boolean;
  cancelIncomingCallNotification?: (callId: string) => void;
  setBackgroundKeepAliveEnabled?: (enabled: boolean) => void;
  isIgnoringBatteryOptimizations?: () => boolean;
  requestIgnoreBatteryOptimizations?: () => void;
  consumePendingNotificationAction?: () => string;
  getPendingShareJson?: () => string;
  clearPendingShare?: (shareId: string) => void;
  readSharedFileChunk?: (fileId: string, offset: number, length: number) => string;
  readSharedFileDataUrl?: (fileId: string) => string;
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

export function isAndroidMediaSaveSupported(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.SKAndroidAudio?.saveMediaToDevice === 'function'
    );
  } catch {
    return false;
  }
}

export function saveMediaViaAndroidBridge(
  base64Data: string,
  mimeType: string,
  fileName: string
): { supported: boolean; ok: boolean; error?: string } {
  try {
    const fn = window.SKAndroidAudio?.saveMediaToDevice;
    if (typeof fn !== 'function') {
      return { supported: false, ok: false };
    }
    const result = fn.call(window.SKAndroidAudio, base64Data, mimeType, fileName);
    if (result === 'ok') {
      return { supported: true, ok: true };
    }
    return {
      supported: true,
      ok: false,
      error:
        typeof result === 'string' && result.startsWith('error:')
          ? result.slice(6).trim() || 'Gagal menyimpan berkas ke perangkat.'
          : 'Gagal menyimpan berkas ke perangkat.',
    };
  } catch (err) {
    return {
      supported: true,
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menyimpan berkas ke perangkat.',
    };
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

export function showNativeIncomingMessageNotification(params: {
  messageId: string;
  threadId: string;
  title: string;
  body: string;
}): boolean {
  try {
    const fn = window.SKAndroidAudio?.showIncomingMessageNotification;
    if (typeof fn !== 'function') return false;
    return Boolean(
      fn.call(
        window.SKAndroidAudio,
        params.messageId,
        params.threadId,
        params.title,
        params.body
      )
    );
  } catch {
    return false;
  }
}

export function showNativeIncomingCallNotification(params: {
  callId: string;
  callerName: string;
  callType: string;
}): boolean {
  try {
    const fn = window.SKAndroidAudio?.showIncomingCallNotification;
    if (typeof fn !== 'function') return false;
    return Boolean(
      fn.call(window.SKAndroidAudio, params.callId, params.callerName, params.callType)
    );
  } catch {
    return false;
  }
}

export function cancelNativeIncomingCallNotification(callId: string): void {
  try {
    window.SKAndroidAudio?.cancelIncomingCallNotification?.(callId);
  } catch {
    // Abaikan di browser non-Capacitor.
  }
}

export function setAndroidBackgroundKeepAlive(enabled: boolean): void {
  try {
    window.SKAndroidAudio?.setBackgroundKeepAliveEnabled?.(enabled);
  } catch {
    // Abaikan di browser non-Capacitor.
  }
}

export function isAndroidBatteryOptimizationIgnored(): boolean | null {
  try {
    const fn = window.SKAndroidAudio?.isIgnoringBatteryOptimizations;
    if (typeof fn !== 'function') return null;
    return Boolean(fn.call(window.SKAndroidAudio));
  } catch {
    return null;
  }
}

export function requestAndroidBatteryOptimizationExemption(): void {
  try {
    window.SKAndroidAudio?.requestIgnoreBatteryOptimizations?.();
  } catch {
    // Abaikan di browser non-Capacitor.
  }
}

export function consumeNativePendingNotificationAction(): NativeNotificationActionDetail | null {
  try {
    const fn = window.SKAndroidAudio?.consumePendingNotificationAction;
    if (typeof fn !== 'function') return null;
    const raw = fn.call(window.SKAndroidAudio);
    if (!raw || typeof raw !== 'string') return null;
    const parsed = JSON.parse(raw) as NativeNotificationActionDetail;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Mengaktifkan atau menonaktifkan mode layar penuh imersif saat panggilan video berlangsung
 * agar bilah navigasi/sistem ponsel tersembunyi dan tidak bertabrakan dengan tombol kontrol panggilan.
 */
export function setCallImmersiveMode(
  enabled: boolean,
  targetElement?: HTMLElement | null
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  try {
    document.documentElement.classList.toggle('sk-call-immersive', enabled);
  } catch {
    // Abaikan jika DOM tidak tersedia.
  }

  let handledByNativeBridge = false;
  try {
    if (typeof window.SKAndroidAudio?.setImmersiveMode === 'function') {
      window.SKAndroidAudio.setImmersiveMode(enabled);
      handledByNativeBridge = true;
    }
  } catch {
    // Abaikan error jembatan native dan lanjutkan fallback browser.
  }

  if (handledByNativeBridge) {
    return;
  }

  try {
    if (enabled) {
      const isCompactViewport =
        window.innerWidth < 768 ||
        (typeof window.matchMedia === 'function' &&
          window.matchMedia('(pointer: coarse)').matches);
      if (
        isCompactViewport &&
        targetElement &&
        typeof targetElement.requestFullscreen === 'function' &&
        !document.fullscreenElement
      ) {
        void Promise.resolve(
          targetElement.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions)
        ).catch(() => {});
      }
    } else if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      void Promise.resolve(document.exitFullscreen()).catch(() => {});
    }
  } catch {
    // Abaikan pembatasan Fullscreen API browser.
  }
}

import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { getStoredUiLanguage } from '../i18n/translations';
import type { CallType } from '../types/messaging';
import {
  cancelNativeIncomingCallNotification,
  consumeNativePendingNotificationAction,
  showNativeIncomingCallNotification,
  showNativeIncomingMessageNotification,
  type NativeNotificationActionDetail,
} from './androidAudioBridge';
import {
  playMessageNotificationSound,
  setupAudioAutoUnlock,
  startIncomingCallRingtone,
  stopIncomingCallRingtone,
  unlockNotificationAudio,
} from './notificationSound';

export const MESSAGE_CHANNEL_ID = 'sk_messages_v2';
export const CALL_CHANNEL_ID = 'sk_calls_v2';

export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export interface CallNotificationActionPayload {
  callId: string;
  action: 'accept' | 'reject' | 'open';
}

let channelsInitialized = false;
let nativeActionListenerRegistered = false;
let webSwMessageListenerRegistered = false;
let nativeWindowActionListenerRegistered = false;
let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

let activeOpenThreadHandler: ((threadId: string) => void) | null = null;
let activeCallActionHandler: ((payload: CallNotificationActionPayload) => void) | null = null;

function hashToNotificationId(seed: string, prefixOffset: number): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const positive = Math.abs(hash) % 900_000_000;
  return prefixOffset + positive;
}

export function getMessageNotificationId(messageId: string): number {
  return hashToNotificationId(messageId, 10_000);
}

export function getCallNotificationId(callId: string): number {
  return hashToNotificationId(callId, 1_000_000_000);
}

export function formatMessageNotificationCopy(params: {
  senderName: string;
  text: string;
  hasAttachment?: boolean;
  threadTitle?: string;
  isGroup?: boolean;
}): { title: string; body: string } {
  const isEn = getStoredUiLanguage() === 'en';
  const rawTitle =
    params.isGroup && params.threadTitle
      ? `${params.senderName} · ${params.threadTitle}`
      : params.senderName;
  const trimmed = params.text.trim();
  const rawBody = params.hasAttachment
    ? trimmed
      ? `${isEn ? 'Photo' : 'Foto'}: ${trimmed}`
      : isEn
        ? 'Sent a photo'
        : 'Mengirim foto'
    : trimmed || (isEn ? 'New message' : 'Pesan baru');

  return {
    title: rawTitle.slice(0, 80) || 'SMessaging',
    body: rawBody.slice(0, 180),
  };
}

export function formatCallNotificationCopy(params: {
  callerName: string;
  callType: CallType;
}): { title: string; body: string } {
  const isEn = getStoredUiLanguage() === 'en';
  const title = isEn
    ? params.callType === 'video'
      ? 'Incoming Video Call'
      : 'Incoming Voice Call'
    : params.callType === 'video'
      ? 'Panggilan Video Masuk'
      : 'Panggilan Suara Masuk';
  const caller = params.callerName.trim() || (isEn ? 'SMessaging Member' : 'Anggota SMessaging');
  const body = isEn
    ? `${caller} is calling you on SMessaging`
    : `${caller} menelepon Anda di SMessaging`;
  return {
    title,
    body: body.slice(0, 160),
  };
}

export function parseNotificationLaunchParams(search: string): {
  threadId?: string;
  callId?: string;
  callAction?: 'accept' | 'reject';
} {
  try {
    const params = new URLSearchParams(search);
    const threadId = params.get('threadId')?.trim() || undefined;
    const callId = params.get('callId')?.trim() || undefined;
    const rawAction = params.get('callAction')?.trim();
    const callAction =
      rawAction === 'accept' || rawAction === 'reject' ? rawAction : undefined;
    return { threadId, callId, callAction };
  } catch {
    return {};
  }
}

function dispatchNotificationActionDetail(detail: NativeNotificationActionDetail | null | undefined): void {
  if (!detail) return;
  if (typeof detail.threadId === 'string' && detail.threadId) {
    activeOpenThreadHandler?.(detail.threadId);
    return;
  }
  if (typeof detail.callId === 'string' && detail.callId) {
    const action =
      detail.action === 'accept' || detail.action === 'reject' ? detail.action : 'open';
    activeCallActionHandler?.({
      callId: detail.callId,
      action,
    });
  }
}

async function getNotificationServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return null;
  }
  if (!('serviceWorker' in navigator)) {
    return null;
  }

  if (swRegistrationPromise) {
    return swRegistrationPromise;
  }

  swRegistrationPromise = (async () => {
    try {
      const existing =
        (await navigator.serviceWorker.getRegistration('/')) ??
        (await navigator.serviceWorker.getRegistration());
      if (existing && existing.active) {
        return existing;
      }

      const registered = await navigator.serviceWorker.register('/sw-notifications.js', {
        scope: '/',
      });
      if (registered.active) {
        return registered;
      }

      const readyReg = await Promise.race<ServiceWorkerRegistration | null>([
        navigator.serviceWorker.ready,
        new Promise<ServiceWorkerRegistration | null>((resolve) => {
          window.setTimeout(() => resolve(registered), 1200);
        }),
      ]);
      return readyReg ?? registered;
    } catch {
      swRegistrationPromise = null;
      return null;
    }
  })();

  return swRegistrationPromise;
}

export async function getNotificationPermissionState(): Promise<NotificationPermissionState> {
  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display === 'granted') return 'granted';
      if (perm.display === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'default';
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    return Notification.permission;
  }
  return 'unsupported';
}

export async function requestNotificationAndSoundPermission(): Promise<NotificationPermissionState> {
  unlockNotificationAudio();

  if (Capacitor.isNativePlatform()) {
    try {
      await ensureCapacitorNotificationChannels();
      const current = await LocalNotifications.checkPermissions();
      if (current.display === 'granted') return 'granted';
      const requested = await LocalNotifications.requestPermissions();
      if (requested.display === 'granted') return 'granted';
      if (requested.display === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'default';
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    try {
      const result = await Notification.requestPermission();
      if (result === 'granted') {
        void getNotificationServiceWorkerRegistration();
      }
      return result;
    } catch {
      return Notification.permission;
    }
  }

  return 'unsupported';
}

async function ensureCapacitorNotificationChannels(): Promise<void> {
  if (!Capacitor.isNativePlatform() || channelsInitialized) return;
  try {
    await LocalNotifications.createChannel({
      id: MESSAGE_CHANNEL_ID,
      name: 'Pesan Masuk SMessaging',
      description: 'Notifikasi suara dan layar kunci untuk pesan pribadi & grup',
      importance: 4,
      visibility: 1,
      vibration: true,
      sound: 'sk_message.wav',
    });
    await LocalNotifications.createChannel({
      id: CALL_CHANNEL_ID,
      name: 'Panggilan Masuk SMessaging',
      description: 'Peringatan layar penuh & nada dering panggilan suara/video',
      importance: 5,
      visibility: 1,
      vibration: true,
      sound: 'sk_ringtone.wav',
    });
    channelsInitialized = true;
  } catch {
    // Abaikan jika channel sudah ada atau gagal dibuat di versi Android lama.
  }
}

export async function initMessagingNotifications(params: {
  onOpenThread?: (threadId: string) => void;
  onCallNotificationAction?: (payload: CallNotificationActionPayload) => void;
  requestPermission?: boolean;
}): Promise<void> {
  if (params.onOpenThread) {
    activeOpenThreadHandler = params.onOpenThread;
  }
  if (params.onCallNotificationAction) {
    activeCallActionHandler = params.onCallNotificationAction;
  }

  setupAudioAutoUnlock();

  if (typeof window !== 'undefined' && !nativeWindowActionListenerRegistered) {
    nativeWindowActionListenerRegistered = true;
    window.addEventListener('sk-native-notification-action', (event) => {
      const custom = event as CustomEvent<NativeNotificationActionDetail>;
      dispatchNotificationActionDetail(custom.detail);
    });
  }

  if (Capacitor.isNativePlatform()) {
    try {
      await ensureCapacitorNotificationChannels();

      if (params.requestPermission) {
        const perm = await LocalNotifications.checkPermissions();
        if (perm.display === 'prompt' || perm.display === 'prompt-with-rationale') {
          await LocalNotifications.requestPermissions();
        }
      }

      if (!nativeActionListenerRegistered) {
        nativeActionListenerRegistered = true;
        await LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
          const extra = action.notification?.extra as
            | { threadId?: unknown; callId?: unknown }
            | undefined;
          if (typeof extra?.threadId === 'string' && extra.threadId) {
            activeOpenThreadHandler?.(extra.threadId);
          } else if (typeof extra?.callId === 'string' && extra.callId) {
            activeCallActionHandler?.({ callId: extra.callId, action: 'open' });
          }
        });
      }

      const pendingNativeAction = consumeNativePendingNotificationAction();
      if (pendingNativeAction) {
        dispatchNotificationActionDetail(pendingNativeAction);
      }
    } catch {
      // Abaikan jika plugin notifikasi belum siap atau ditolak pengguna.
    }
    return;
  }

  if (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator
  ) {
    if (!webSwMessageListenerRegistered) {
      webSwMessageListenerRegistered = true;
      navigator.serviceWorker.addEventListener('message', (event) => {
        const data = event.data as
          | {
              type?: string;
              kind?: 'message' | 'call';
              threadId?: string;
              callId?: string;
              action?: string;
            }
          | undefined;
        if (!data || data.type !== 'SK_NOTIFICATION_ACTION') return;
        dispatchNotificationActionDetail({
          kind: data.kind,
          threadId: data.threadId,
          callId: data.callId,
          action:
            data.action === 'accept' || data.action === 'reject' ? data.action : 'open',
        });
      });
    }

    void getNotificationServiceWorkerRegistration();
  }

  if (
    params.requestPermission &&
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'default'
  ) {
    try {
      await Notification.requestPermission();
    } catch {
      // Peramban seluler mungkin memerlukan ketukan pengguna langsung via banner/pengaturan.
    }
  }
}

async function showWebSystemNotification(params: {
  title: string;
  body: string;
  tag: string;
  requireInteraction?: boolean;
  vibrate?: number[];
  data?: Record<string, unknown>;
  actions?: Array<{ action: string; title: string }>;
  onClickFallback?: () => void;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const reg = await getNotificationServiceWorkerRegistration();
  if (reg && typeof reg.showNotification === 'function') {
    try {
      const options: NotificationOptions & {
        renotify?: boolean;
        vibrate?: number[];
        actions?: Array<{ action: string; title: string }>;
      } = {
        body: params.body,
        icon: '/icon-192.png',
        badge: '/favicon-32x32.png',
        tag: params.tag,
        renotify: true,
        silent: false,
        requireInteraction: Boolean(params.requireInteraction),
        vibrate: params.vibrate,
        data: params.data,
        ...(params.actions ? { actions: params.actions } : {}),
      };
      await reg.showNotification(params.title, options);
      return true;
    } catch {
      // Lanjutkan ke konstruktor Notification desktop jika Service Worker gagal.
    }
  }

  try {
    const notif = new Notification(params.title, {
      body: params.body,
      icon: '/icon-192.png',
      tag: params.tag,
      requireInteraction: Boolean(params.requireInteraction),
    });
    notif.onclick = () => {
      window.focus();
      params.onClickFallback?.();
      notif.close();
    };
    return true;
  } catch {
    // Abaikan di Android Chrome karena konstruktor langsung diblokir tanpa SW.
    return false;
  }
}

export async function notifyIncomingMessage(params: {
  messageId: string;
  threadId: string;
  senderName: string;
  text: string;
  hasAttachment?: boolean;
  threadTitle?: string;
  isGroup?: boolean;
  forceShow?: boolean;
}): Promise<void> {
  const { title, body } = formatMessageNotificationCopy(params);

  if (Capacitor.isNativePlatform()) {
    const postedByNativeBridge = showNativeIncomingMessageNotification({
      messageId: params.messageId,
      threadId: params.threadId,
      title,
      body,
    });
    if (postedByNativeBridge) {
      return;
    }

    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display === 'granted') {
        await ensureCapacitorNotificationChannels();
        await LocalNotifications.schedule({
          notifications: [
            {
              id: getMessageNotificationId(params.messageId),
              channelId: MESSAGE_CHANNEL_ID,
              title,
              body,
              sound: 'sk_message.wav',
              extra: {
                kind: 'message',
                threadId: params.threadId,
                messageId: params.messageId,
              },
            },
          ],
        });
        return;
      }
    } catch {
      // Fallback ke bunyi notifikasi lokal.
    }

    playMessageNotificationSound();
    return;
  }

  playMessageNotificationSound();

  const shouldShowBanner =
    params.forceShow ||
    (typeof document !== 'undefined' && document.hidden);
  if (!shouldShowBanner) return;

  await showWebSystemNotification({
    title,
    body,
    tag: `msg_${params.threadId}`,
    vibrate: [180, 80, 180],
    data: {
      kind: 'message',
      threadId: params.threadId,
      messageId: params.messageId,
    },
    actions: [{ action: 'open', title: 'Buka Chat' }],
    onClickFallback: () => {
      activeOpenThreadHandler?.(params.threadId);
    },
  });
}

export async function notifyIncomingCall(params: {
  callId: string;
  callerName: string;
  callType: CallType;
  forceShow?: boolean;
}): Promise<void> {
  const { title, body } = formatCallNotificationCopy(params);

  if (Capacitor.isNativePlatform()) {
    const postedByNativeBridge = showNativeIncomingCallNotification({
      callId: params.callId,
      callerName: params.callerName,
      callType: params.callType,
    });
    if (postedByNativeBridge) {
      return;
    }

    startIncomingCallRingtone(params.callId);
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display === 'granted') {
        await ensureCapacitorNotificationChannels();
        await LocalNotifications.schedule({
          notifications: [
            {
              id: getCallNotificationId(params.callId),
              channelId: CALL_CHANNEL_ID,
              title,
              body,
              ongoing: true,
              sound: 'sk_ringtone.wav',
              extra: {
                kind: 'call',
                callId: params.callId,
              },
            },
          ],
        });
      }
    } catch {
      // Abaikan error penjadwalan notifikasi panggilan.
    }
    return;
  }

  startIncomingCallRingtone(params.callId);

  const shouldShowBanner =
    params.forceShow ||
    (typeof document !== 'undefined' && document.hidden);
  if (!shouldShowBanner) return;

  await showWebSystemNotification({
    title,
    body,
    tag: `call_${params.callId}`,
    requireInteraction: true,
    vibrate: [500, 250, 500, 250, 500, 250, 500],
    data: {
      kind: 'call',
      callType: params.callType,
      callId: params.callId,
      callerName: params.callerName,
    },
    actions: [
      { action: 'accept', title: 'Terima' },
      { action: 'reject', title: 'Tolak' },
    ],
    onClickFallback: () => {
      activeCallActionHandler?.({ callId: params.callId, action: 'open' });
    },
  });
}

export async function cancelCallNotification(callId: string): Promise<void> {
  stopIncomingCallRingtone();
  if (!callId) return;

  if (Capacitor.isNativePlatform()) {
    cancelNativeIncomingCallNotification(callId);
    const id = getCallNotificationId(callId);
    try {
      await LocalNotifications.cancel({ notifications: [{ id }] });
      await LocalNotifications.removeDeliveredNotificationsById({ ids: [id] });
    } catch {
      // Abaikan jika notifikasi sudah ditutup pengguna.
    }
    return;
  }

  try {
    const reg = await getNotificationServiceWorkerRegistration();
    if (reg && typeof reg.getNotifications === 'function') {
      const existing = await reg.getNotifications({ tag: `call_${callId}` });
      for (const notif of existing) {
        notif.close();
      }
    }
  } catch {
    // Abaikan.
  }
}

export async function sendTestNotificationAndSound(): Promise<{
  permission: NotificationPermissionState;
  shownBanner: boolean;
}> {
  const permission = await requestNotificationAndSoundPermission();
  playMessageNotificationSound();

  const isEn = getStoredUiLanguage() === 'en';
  const testTitle = isEn ? 'SMessaging Notification Test' : 'Uji Notifikasi SMessaging';
  const testBody = isEn
    ? 'Lock-screen alerts and SMessaging message tones are active.'
    : 'Notifikasi layar luar dan nada pesan SMessaging aktif.';

  if (Capacitor.isNativePlatform()) {
    const shownNative = showNativeIncomingMessageNotification({
      messageId: `test_${Date.now()}`,
      threadId: '',
      title: testTitle,
      body: testBody,
    });
    if (shownNative) {
      return { permission, shownBanner: true };
    }
  }

  const shownWeb = await showWebSystemNotification({
    title: testTitle,
    body: testBody,
    tag: 'smessaging_test',
    vibrate: [180, 80, 180],
    data: { kind: 'message', threadId: '' },
  });

  return { permission, shownBanner: shownWeb };
}

import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { CallType } from '../types/messaging';

const MESSAGE_CHANNEL_ID = 'sk_messages';
const CALL_CHANNEL_ID = 'sk_calls';

let channelsInitialized = false;
let actionListenerRegistered = false;
let activeOpenThreadHandler: ((threadId: string) => void) | null = null;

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

export async function initMessagingNotifications(params: {
  onOpenThread?: (threadId: string) => void;
  requestPermission?: boolean;
}): Promise<void> {
  activeOpenThreadHandler = params.onOpenThread ?? null;

  if (Capacitor.isNativePlatform()) {
    try {
      if (!channelsInitialized) {
        await LocalNotifications.createChannel({
          id: MESSAGE_CHANNEL_ID,
          name: 'Pesan Masuk SK Messaging',
          description: 'Notifikasi pesan pribadi dan grup masuk',
          importance: 4,
          visibility: 1,
          vibration: true,
        });
        await LocalNotifications.createChannel({
          id: CALL_CHANNEL_ID,
          name: 'Panggilan Masuk SK Messaging',
          description: 'Peringatan panggilan suara dan video masuk',
          importance: 5,
          visibility: 1,
          vibration: true,
        });
        channelsInitialized = true;
      }

      if (params.requestPermission !== false) {
        const perm = await LocalNotifications.checkPermissions();
        if (perm.display === 'prompt' || perm.display === 'prompt-with-rationale') {
          await LocalNotifications.requestPermissions();
        }
      }

      if (!actionListenerRegistered) {
        actionListenerRegistered = true;
        await LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
          const extra = action.notification?.extra as
            | { threadId?: unknown }
            | undefined;
          if (typeof extra?.threadId === 'string' && extra.threadId) {
            activeOpenThreadHandler?.(extra.threadId);
          }
        });
      }
    } catch {
      // Abaikan jika plugin notifikasi belum siap atau ditolak pengguna.
    }
    return;
  }

  // Fallback web browser saat pengguna memberi izin Notification API.
  if (
    params.requestPermission &&
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'default'
  ) {
    try {
      await Notification.requestPermission();
    } catch {
      // Abaikan jika peramban memblokir permintaan otomatis.
    }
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
}): Promise<void> {
  const title =
    params.isGroup && params.threadTitle
      ? `${params.senderName} · ${params.threadTitle}`
      : params.senderName;
  const trimmed = params.text.trim();
  const body = params.hasAttachment
    ? trimmed
      ? `Foto: ${trimmed}`
      : 'Mengirim foto'
    : trimmed || 'Pesan baru';

  const clippedTitle = title.slice(0, 80);
  const clippedBody = body.slice(0, 180);

  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') return;
      await LocalNotifications.schedule({
        notifications: [
          {
            id: getMessageNotificationId(params.messageId),
            channelId: MESSAGE_CHANNEL_ID,
            title: clippedTitle,
            body: clippedBody,
            extra: {
              kind: 'message',
              threadId: params.threadId,
              messageId: params.messageId,
            },
          },
        ],
      });
    } catch {
      // Abaikan error notifikasi agar tidak mengganggu aliran pesan.
    }
    return;
  }

  if (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted' &&
    document.hidden
  ) {
    try {
      const notif = new Notification(clippedTitle, {
        body: clippedBody,
        tag: `msg_${params.threadId}`,
      });
      notif.onclick = () => {
        window.focus();
        activeOpenThreadHandler?.(params.threadId);
        notif.close();
      };
    } catch {
      // Abaikan jika platform tidak mendukung konstruktor Notification langsung.
    }
  }
}

export async function notifyIncomingCall(params: {
  callId: string;
  callerName: string;
  callType: CallType;
}): Promise<void> {
  const title =
    params.callType === 'video' ? 'Panggilan Video Masuk' : 'Panggilan Suara Masuk';
  const body = `${params.callerName} menelepon Anda di SK Messaging`;

  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') return;
      await LocalNotifications.schedule({
        notifications: [
          {
            id: getCallNotificationId(params.callId),
            channelId: CALL_CHANNEL_ID,
            title,
            body: body.slice(0, 160),
            ongoing: true,
            extra: {
              kind: 'call',
              callId: params.callId,
            },
          },
        ],
      });
    } catch {
      // Abaikan error penjadwalan notifikasi panggilan.
    }
    return;
  }

  if (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted' &&
    document.hidden
  ) {
    try {
      const notif = new Notification(title, {
        body,
        tag: `call_${params.callId}`,
        requireInteraction: true,
      });
      notif.onclick = () => {
        window.focus();
        notif.close();
      };
    } catch {
      // Abaikan.
    }
  }
}

export async function cancelCallNotification(callId: string): Promise<void> {
  if (!callId || !Capacitor.isNativePlatform()) return;
  const id = getCallNotificationId(callId);
  try {
    await LocalNotifications.cancel({ notifications: [{ id }] });
    await LocalNotifications.removeDeliveredNotificationsById({ ids: [id] });
  } catch {
    // Abaikan jika notifikasi sudah ditutup pengguna.
  }
}

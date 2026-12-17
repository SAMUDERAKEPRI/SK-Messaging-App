import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, isFirebaseConfigured } from './firebaseConfig';

let fcmListenersRegistered = false;
let currentUidForToken: string | null = null;
let onOpenThreadCallback: ((threadId: string) => void) | null = null;
let onOpenCallCallback: ((callId: string) => void) | null = null;

function toTokenId(token: string): string {
  // Hash deterministik singkat yang aman sebagai document ID Firestore
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < token.length; i += 1) {
    const c = token.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return 'android_' + h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

async function persistAndroidPushToken(uid: string, token: string): Promise<void> {
  if (!isFirebaseConfigured || !db || !uid || !token || token.length < 10) return;
  const tokenId = toTokenId(token);
  const userAgent =
    typeof navigator !== 'undefined' && navigator.userAgent
      ? navigator.userAgent.slice(0, 180)
      : 'Android Capacitor';

  await setDoc(
    doc(db, 'users', uid, 'pushTokens', tokenId),
    {
      tokenId,
      token: token.slice(0, 1024),
      platform: 'android',
      userAgent,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function registerAndroidFcmPush(params: {
  uid: string;
  onOpenThread?: (threadId: string) => void;
  onOpenCall?: (callId: string) => void;
}): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return;
  }
  if (!isFirebaseConfigured || !db || !params.uid) return;

  currentUidForToken = params.uid;
  onOpenThreadCallback = params.onOpenThread ?? null;
  onOpenCallCallback = params.onOpenCall ?? null;

  try {
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'prompt') {
      perm = await PushNotifications.requestPermissions();
    }
    if (perm.receive !== 'granted') return;

    if (!fcmListenersRegistered) {
      fcmListenersRegistered = true;

      await PushNotifications.addListener('registration', (token) => {
        if (currentUidForToken && token?.value) {
          void persistAndroidPushToken(currentUidForToken, token.value).catch(() => {});
        }
      });

      await PushNotifications.addListener('registrationError', () => {
        // Jangan crash UI jika perangkat belum memiliki Google Play Services
      });

      await PushNotifications.addListener('pushNotificationActionPerformed', (event) => {
        const data = (event?.notification?.data ?? {}) as Record<string, unknown>;
        const callId = typeof data.callId === 'string' ? data.callId : '';
        const threadId = typeof data.threadId === 'string' ? data.threadId : '';
        if (callId && onOpenCallCallback) {
          onOpenCallCallback(callId);
        } else if (threadId && onOpenThreadCallback) {
          onOpenThreadCallback(threadId);
        }
      });
    }

    await PushNotifications.register();
  } catch {
    // Aman diabaikan pada perangkat tanpa dukungan FCM
  }
}
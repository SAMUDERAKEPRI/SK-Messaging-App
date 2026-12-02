import { Capacitor } from '@capacitor/core';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  app,
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
} from '../lib/firebase';

let lastSyncedTokenKey: string | null = null;

function readVapidKey(): string {
  try {
    const val = import.meta.env.VITE_FIREBASE_VAPID_KEY;
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

function buildTokenDocId(token: string): string {
  let hash = 0;
  for (let i = 0; i < token.length; i += 1) {
    hash = (hash * 31 + token.charCodeAt(i)) | 0;
  }
  return `web_${Math.abs(hash).toString(36)}_${token.slice(0, 12).replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

/**
 * Mendaftarkan token Web Push (FCM) ke /users/{uid}/pushTokens/{tokenId}
 * apabila VITE_FIREBASE_VAPID_KEY dikonfigurasi dan pengguna telah mengizinkan notifikasi.
 * Jika VAPID key belum diisi, fungsi ini aman keluar tanpa mengganggu aplikasi.
 */
export async function syncWebPushToken(uid: string): Promise<string | null> {
  if (
    !uid ||
    Capacitor.isNativePlatform() ||
    !isFirebaseConfigured ||
    !app ||
    !db ||
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !('Notification' in window) ||
    !('serviceWorker' in navigator) ||
    Notification.permission !== 'granted'
  ) {
    return null;
  }

  const vapidKey = readVapidKey();
  if (!vapidKey) {
    return null;
  }

  try {
    const messagingMod = await import('firebase/messaging');
    const supported = await messagingMod.isSupported();
    if (!supported) return null;

    const swReg =
      (await navigator.serviceWorker.getRegistration('/')) ??
      (await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
        scope: '/',
      }));

    const messaging = messagingMod.getMessaging(app);
    const token = await messagingMod.getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swReg,
    });

    if (!token) return null;

    const dedupeKey = `${uid}:${token}`;
    if (lastSyncedTokenKey === dedupeKey) {
      return token;
    }

    const tokenId = buildTokenDocId(token);
    const tokenPath = `users/${uid}/pushTokens/${tokenId}`;
    try {
      await setDoc(
        doc(db, 'users', uid, 'pushTokens', tokenId),
        {
          tokenId,
          token,
          platform: 'web',
          userAgent: navigator.userAgent.slice(0, 180),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      lastSyncedTokenKey = dedupeKey;
      return token;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, tokenPath);
    }
  } catch {
    return null;
  }
}

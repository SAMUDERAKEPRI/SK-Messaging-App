import { auth } from '../lib/firebase';

export const DEFAULT_PUSH_NOTIFY_URL =
  'https://api.samuderakepri.co.id/api/push/notify';
const PUSH_NOTIFY_TIMEOUT_MS = 8000;

export interface RemotePushNotificationParams {
  kind: 'message' | 'call';
  recipientUids: string[];
  title?: string;
  body?: string;
  threadId?: string;
  callId?: string;
  callType?: 'audio' | 'video';
}

export function resolvePushNotifyUrl(): string {
  try {
    const configured = import.meta.env.VITE_PUSH_NOTIFY_URL;
    if (typeof configured === 'string') {
      const trimmed = configured.trim();
      if (/^https?:\/\//i.test(trimmed)) {
        return trimmed;
      }
    }
  } catch {
    // Abaikan jika import.meta.env tidak tersedia di runtime test.
  }
  return DEFAULT_PUSH_NOTIFY_URL;
}

export function normalizePushRecipientUids(
  recipientUids: readonly string[],
  excludeUid?: string | null
): string[] {
  const selfUid = typeof excludeUid === 'string' ? excludeUid.trim() : '';
  const unique = new Set<string>();
  for (const rawUid of recipientUids) {
    if (typeof rawUid !== 'string') continue;
    const trimmed = rawUid.trim();
    if (!trimmed || trimmed === selfUid) continue;
    unique.add(trimmed);
  }
  return Array.from(unique);
}

/**
 * Mengirim pemicu push notification ke backend relayer secara non-blocking.
 * Kegagalan jaringan atau auth tidak pernah melempar error agar alur chat/panggilan tetap berjalan.
 */
export async function triggerRemotePushNotification(
  params: RemotePushNotificationParams
): Promise<void> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    const currentUser = auth?.currentUser;
    if (!currentUser || typeof currentUser.getIdToken !== 'function') {
      return;
    }

    const recipients = normalizePushRecipientUids(
      params.recipientUids,
      currentUser.uid
    );
    if (recipients.length === 0) {
      return;
    }

    if (typeof fetch !== 'function') {
      return;
    }

    const idToken = await currentUser.getIdToken();
    if (!idToken) {
      return;
    }

    const endpoint = resolvePushNotifyUrl();
    const controller =
      typeof AbortController !== 'undefined' ? new AbortController() : null;
    if (controller) {
      timeoutId = setTimeout(() => {
        controller.abort();
      }, PUSH_NOTIFY_TIMEOUT_MS);
    }

    const payload: Record<string, unknown> = {
      kind: params.kind,
      recipientUids: recipients,
      ...(params.title && params.title.trim()
        ? { title: params.title.trim().slice(0, 120) }
        : {}),
      ...(params.body && params.body.trim()
        ? { body: params.body.trim().slice(0, 300) }
        : {}),
      ...(params.threadId && params.threadId.trim()
        ? { threadId: params.threadId.trim().slice(0, 128) }
        : {}),
      ...(params.callId && params.callId.trim()
        ? { callId: params.callId.trim().slice(0, 128) }
        : {}),
      ...(params.callType ? { callType: params.callType } : {}),
    };

    await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
      ...(controller ? { signal: controller.signal } : {}),
    });
  } catch {
    // Non-blocking: jangan ganggu pengiriman pesan atau panggilan WebRTC.
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

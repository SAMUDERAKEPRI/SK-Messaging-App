import { off, onDisconnect, onValue, ref, set, type DataSnapshot } from 'firebase/database';
import { isFirebaseConfigured, rtdb } from '../lib/firebase';

export const TYPING_IDLE_DEBOUNCE_MS = 1500;
export const TYPING_STALE_WINDOW_MS = 15_000;

export function sanitizeRtdbKey(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[.#$/[\]\u0000-\u001f\u007f]/g, '_')
    .slice(0, 128);
  return cleaned.length > 0 ? cleaned : 'unknown';
}

export function getRealtimeTypingPath(chatId: string, uid?: string): string {
  const safeChatId = sanitizeRtdbKey(chatId);
  if (!uid) {
    return `typing/${safeChatId}`;
  }
  const safeUid = sanitizeRtdbKey(uid);
  return `typing/${safeChatId}/${safeUid}`;
}

export function extractActiveRtdbTyper(
  rawSnapshotVal: unknown,
  currentUid: string,
  nowMs: number = Date.now()
): { isTyping: boolean; typingUserName?: string } {
  if (!rawSnapshotVal || typeof rawSnapshotVal !== 'object' || Array.isArray(rawSnapshotVal)) {
    return { isTyping: false };
  }

  const safeCurrentUid = sanitizeRtdbKey(currentUid);
  const entries = Object.entries(rawSnapshotVal as Record<string, unknown>);

  for (const [uidKey, value] of entries) {
    if (uidKey === currentUid || uidKey === safeCurrentUid) continue;

    if (value === true) {
      return { isTyping: true };
    }

    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const record = value as Record<string, unknown>;
      if (record.isTyping !== true) continue;

      const updatedAt = record.updatedAt;
      if (typeof updatedAt === 'number' && Number.isFinite(updatedAt)) {
        if (nowMs - updatedAt >= TYPING_STALE_WINDOW_MS) {
          continue;
        }
      }

      const displayName =
        typeof record.displayName === 'string' && record.displayName.trim()
          ? record.displayName.trim().slice(0, 80)
          : undefined;
      return { isTyping: true, typingUserName: displayName };
    }
  }

  return { isTyping: false };
}

export async function setRealtimeTypingStatus(
  chatId: string,
  uid: string,
  displayName: string,
  isTyping: boolean
): Promise<void> {
  if (!isFirebaseConfigured || !rtdb || !chatId || !uid) {
    return;
  }

  const typingRef = ref(rtdb, getRealtimeTypingPath(chatId, uid));
  try {
    if (!isTyping) {
      await set(typingRef, false);
      return;
    }

    await onDisconnect(typingRef).set(false);
    await set(typingRef, {
      isTyping: true,
      displayName: displayName.trim().slice(0, 80) || 'Pengguna SMessaging',
      updatedAt: Date.now(),
    });
  } catch {
    // Non-blocking: indikator mengetik tidak boleh mengganggu pengiriman pesan utama.
  }
}

export function subscribeRealtimeThreadTyping(
  chatId: string,
  currentUid: string,
  onTypingChange: (isTyping: boolean, typingUserName?: string) => void
): () => void {
  if (!isFirebaseConfigured || !rtdb || !chatId || !currentUid) {
    return () => {};
  }

  const chatTypingRef = ref(rtdb, getRealtimeTypingPath(chatId));
  let active = true;

  const handleValue = (snapshot: DataSnapshot) => {
    if (!active) return;
    const result = extractActiveRtdbTyper(snapshot.val(), currentUid);
    onTypingChange(result.isTyping, result.typingUserName);
  };

  const unsubscribe = onValue(
    chatTypingRef,
    handleValue,
    () => {
      if (active) {
        onTypingChange(false);
      }
    }
  );

  return () => {
    active = false;
    try {
      off(chatTypingRef, 'value', handleValue);
    } catch {
      // Abaikan jika referensi sudah dilepas.
    }
    try {
      unsubscribe();
    } catch {
      // Abaikan error unsubscribe ganda.
    }
    onTypingChange(false);
  };
}

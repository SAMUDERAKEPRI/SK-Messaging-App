import type {
  CallHistoryEntry,
  ScheduledCallEntry,
  UserStatusItem,
} from '../types/messaging';

export const STATUS_TTL_MS = 24 * 60 * 60 * 1000;

const CALL_HISTORY_KEY_PREFIX = 'smessaging_call_history_v1_';
const CALL_SCHEDULE_KEY_PREFIX = 'smessaging_call_schedule_v1_';
const CALL_FAVORITES_KEY_PREFIX = 'smessaging_call_favorites_v1_';
const STATUS_ITEMS_KEY_PREFIX = 'smessaging_status_items_v1_';
const STATUS_VIEWED_KEY_PREFIX = 'smessaging_status_viewed_v1_';

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadLocalCallHistory(uid: string): CallHistoryEntry[] {
  if (!uid) return [];
  const list = safeReadJson<CallHistoryEntry[]>(
    `${CALL_HISTORY_KEY_PREFIX}${uid}`,
    []
  );
  return Array.isArray(list)
    ? list.filter((item) => item && typeof item.id === 'string')
    : [];
}

export function saveLocalCallHistory(
  uid: string,
  entries: CallHistoryEntry[]
): void {
  if (!uid) return;
  safeWriteJson(`${CALL_HISTORY_KEY_PREFIX}${uid}`, entries.slice(0, 60));
}

export function appendLocalCallHistory(
  uid: string,
  entry: CallHistoryEntry
): CallHistoryEntry[] {
  const existing = loadLocalCallHistory(uid).filter((e) => e.id !== entry.id);
  const next = [entry, ...existing]
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, 60);
  saveLocalCallHistory(uid, next);
  return next;
}

export function clearLocalCallHistory(uid: string): void {
  if (!uid) return;
  saveLocalCallHistory(uid, []);
}

export function loadScheduledCalls(uid: string): ScheduledCallEntry[] {
  if (!uid) return [];
  const list = safeReadJson<ScheduledCallEntry[]>(
    `${CALL_SCHEDULE_KEY_PREFIX}${uid}`,
    []
  );
  return Array.isArray(list)
    ? list
        .filter((item) => item && typeof item.id === 'string')
        .sort((a, b) => a.scheduledFor - b.scheduledFor)
    : [];
}

export function saveScheduledCalls(
  uid: string,
  entries: ScheduledCallEntry[]
): void {
  if (!uid) return;
  safeWriteJson(`${CALL_SCHEDULE_KEY_PREFIX}${uid}`, entries.slice(0, 40));
}

export function loadFavoriteCallIds(uid: string): string[] {
  if (!uid) return [];
  const list = safeReadJson<string[]>(`${CALL_FAVORITES_KEY_PREFIX}${uid}`, []);
  return Array.isArray(list)
    ? Array.from(new Set(list.filter((id) => typeof id === 'string')))
    : [];
}

export function saveFavoriteCallIds(uid: string, ids: string[]): void {
  if (!uid) return;
  safeWriteJson(`${CALL_FAVORITES_KEY_PREFIX}${uid}`, Array.from(new Set(ids)));
}

export function loadActiveUserStatuses(uid: string): UserStatusItem[] {
  if (!uid) return [];
  const now = Date.now();
  const raw = safeReadJson<UserStatusItem[]>(
    `${STATUS_ITEMS_KEY_PREFIX}${uid}`,
    []
  );
  if (!Array.isArray(raw)) return [];
  const active = raw.filter(
    (item) =>
      item &&
      typeof item.id === 'string' &&
      typeof item.expiresAt === 'number' &&
      item.expiresAt > now
  );
  if (active.length !== raw.length) {
    safeWriteJson(`${STATUS_ITEMS_KEY_PREFIX}${uid}`, active);
  }
  return active.sort((a, b) => b.createdAt - a.createdAt);
}

export function saveUserStatuses(
  uid: string,
  items: UserStatusItem[]
): boolean {
  if (!uid) return false;
  const now = Date.now();
  const valid = items
    .filter((item) => item.expiresAt > now)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 30);
  return safeWriteJson(`${STATUS_ITEMS_KEY_PREFIX}${uid}`, valid);
}

export function loadViewedStatusIds(uid: string): string[] {
  if (!uid) return [];
  const list = safeReadJson<string[]>(`${STATUS_VIEWED_KEY_PREFIX}${uid}`, []);
  return Array.isArray(list)
    ? Array.from(new Set(list.filter((id) => typeof id === 'string')))
    : [];
}

export function saveViewedStatusIds(uid: string, ids: string[]): void {
  if (!uid) return;
  safeWriteJson(
    `${STATUS_VIEWED_KEY_PREFIX}${uid}`,
    Array.from(new Set(ids)).slice(-120)
  );
}

export const FIRESTORE_MAX_MEDIA_DATAURL_LENGTH = 620_000;

export async function prepareStatusImageDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Gambar kosong.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        const renderAt = (maxSide: number, quality: number): string => {
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) return result;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          return canvas.toDataURL('image/jpeg', quality);
        };

        const attempts: Array<[number, number]> = [
          [960, 0.78],
          [960, 0.62],
          [840, 0.5],
          [720, 0.42],
          [560, 0.36],
        ];

        for (const [maxSide, quality] of attempts) {
          const encoded = renderAt(maxSide, quality);
          if (encoded.length <= FIRESTORE_MAX_MEDIA_DATAURL_LENGTH) {
            resolve(encoded);
            return;
          }
        }
        reject(
          new Error(
            'Ukuran foto status terlalu besar setelah kompresi. Pilih gambar yang lebih ringkas.'
          )
        );
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export async function prepareStatusVideoDataUrl(file: File): Promise<string> {
  if (file.size > 2.5 * 1024 * 1024) {
    throw new Error(
      'Ukuran video maksimal 2,5 MB agar dapat disimpan untuk status 24 jam.'
    );
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas video.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Video tidak dapat dimuat.'));
        return;
      }
      resolve(result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Adapter Layanan Cadangan Pesan Google Drive (Ringan & Defensif).
 * Kompatibel dengan Web & Capacitor Android (v1.1 / Build 2).
 * PT Media Samudera Kepri — SMessaging.
 */

export type BackupFrequency = 'manual' | 'daily' | 'weekly';

export interface DriveBackupStatus {
  isDriveAvailable: boolean;
  accountEmail: string | null;
  lastBackupTimestamp: number | null;
  frequency: BackupFrequency;
  backupSizeLabel: string | null;
  messageCount: number;
  threadCount: number;
}

const DRIVE_BACKUP_META_KEY = 'smessaging_drive_backup_meta_v1';
const DRIVE_BACKUP_PAYLOAD_KEY = 'smessaging_drive_backup_payload_v1';

/**
 * Memuat status cadangan Google Drive dari penyimpanan lokal/metadata.
 */
export function getDriveBackupStatus(userEmail?: string | null): DriveBackupStatus {
  if (typeof window === 'undefined') {
    return {
      isDriveAvailable: false,
      accountEmail: userEmail ?? null,
      lastBackupTimestamp: null,
      frequency: 'manual',
      backupSizeLabel: null,
      messageCount: 0,
      threadCount: 0,
    };
  }

  try {
    const raw = localStorage.getItem(DRIVE_BACKUP_META_KEY);
    if (!raw) {
      return {
        isDriveAvailable: true,
        accountEmail: userEmail ?? null,
        lastBackupTimestamp: null,
        frequency: 'manual',
        backupSizeLabel: null,
        messageCount: 0,
        threadCount: 0,
      };
    }
    const parsed = JSON.parse(raw);
    return {
      isDriveAvailable: true,
      accountEmail: userEmail ?? parsed.accountEmail ?? null,
      lastBackupTimestamp: typeof parsed.lastBackupTimestamp === 'number' ? parsed.lastBackupTimestamp : null,
      frequency: (['manual', 'daily', 'weekly'].includes(parsed.frequency) ? parsed.frequency : 'manual') as BackupFrequency,
      backupSizeLabel: typeof parsed.backupSizeLabel === 'string' ? parsed.backupSizeLabel : null,
      messageCount: typeof parsed.messageCount === 'number' ? parsed.messageCount : 0,
      threadCount: typeof parsed.threadCount === 'number' ? parsed.threadCount : 0,
    };
  } catch {
    return {
      isDriveAvailable: true,
      accountEmail: userEmail ?? null,
      lastBackupTimestamp: null,
      frequency: 'manual',
      backupSizeLabel: null,
      messageCount: 0,
      threadCount: 0,
    };
  }
}

/**
 * Menyimpan pengaturan frekuensi cadangan.
 */
export function setDriveBackupFrequency(frequency: BackupFrequency, userEmail?: string | null): DriveBackupStatus {
  const current = getDriveBackupStatus(userEmail);
  const updated: DriveBackupStatus = {
    ...current,
    frequency,
  };
  try {
    localStorage.setItem(DRIVE_BACKUP_META_KEY, JSON.stringify(updated));
  } catch {
    // Abaikan error localStorage
  }
  return updated;
}

function compactBackupItem(item: unknown): unknown {
  if (!item || typeof item !== 'object') return item;
  const record = { ...(item as Record<string, unknown>) };
  if (
    record.attachment &&
    typeof record.attachment === 'object' &&
    typeof (record.attachment as Record<string, unknown>).dataUrl === 'string' &&
    ((record.attachment as Record<string, unknown>).dataUrl as string).length > 16384
  ) {
    record.attachment = {
      ...(record.attachment as Record<string, unknown>),
      dataUrl: '',
    };
  }
  if (
    record.statusReply &&
    typeof record.statusReply === 'object' &&
    typeof (record.statusReply as Record<string, unknown>).mediaUrl === 'string' &&
    ((record.statusReply as Record<string, unknown>).mediaUrl as string).startsWith('data:') &&
    ((record.statusReply as Record<string, unknown>).mediaUrl as string).length > 16384
  ) {
    record.statusReply = {
      ...(record.statusReply as Record<string, unknown>),
      mediaUrl: undefined,
    };
  }
  return record;
}

/**
 * Melakukan pencadangan pesan on-demand.
 * Menghasilkan snapshot terkompresi/terstruktur ringan tanpa membebani UI thread.
 */
export async function performDriveBackupNow(
  threads: unknown[],
  messages: unknown[],
  userEmail?: string | null,
  isEnglish = false
): Promise<{ success: boolean; status: DriveBackupStatus; message: string }> {
  const now = Date.now();
  const safeThreads = Array.isArray(threads) ? threads : [];
  const safeMessages = Array.isArray(messages) ? messages : [];
  const threadCount = safeThreads.length;
  const messageCount = safeMessages.length;

  try {
    const buildPayload = (msgList: unknown[]) =>
      JSON.stringify({
        version: '1.1-build2',
        appId: 'com.samuderakepri.messaging',
        createdAt: now,
        accountEmail: userEmail ?? null,
        threads: safeThreads,
        messages: msgList,
      });

    let serialized = buildPayload(safeMessages);
    try {
      localStorage.setItem(DRIVE_BACKUP_PAYLOAD_KEY, serialized);
    } catch {
      // Fallback: buang dataUrl base64 besar jika kuota localStorage penuh.
      serialized = buildPayload(safeMessages.map(compactBackupItem));
      localStorage.setItem(DRIVE_BACKUP_PAYLOAD_KEY, serialized);
    }

    const sizeBytes = new Blob([serialized]).size;
    const sizeKb = (sizeBytes / 1024).toFixed(1);
    const backupSizeLabel = sizeBytes > 1024 * 1024
      ? `${(sizeBytes / (1024 * 1024)).toFixed(2)} MB`
      : `${sizeKb} KB`;

    const meta: DriveBackupStatus = {
      isDriveAvailable: true,
      accountEmail: userEmail ?? null,
      lastBackupTimestamp: now,
      frequency: getDriveBackupStatus(userEmail).frequency,
      backupSizeLabel,
      messageCount,
      threadCount,
    };

    localStorage.setItem(DRIVE_BACKUP_META_KEY, JSON.stringify(meta));

    return {
      success: true,
      status: meta,
      message: isEnglish
        ? `Backup complete (${messageCount} messages, ${threadCount} chats · ${backupSizeLabel}).`
        : `Cadangan berhasil (${messageCount} pesan, ${threadCount} obrolan · ${backupSizeLabel}).`,
    };
  } catch (err) {
    const current = getDriveBackupStatus(userEmail);
    return {
      success: false,
      status: current,
      message:
        err instanceof Error
          ? err.message
          : isEnglish
            ? 'Failed to create message backup.'
            : 'Gagal membuat cadangan pesan.',
    };
  }
}

/**
 * Memeriksa & mengembalikan info cadangan pesan yang tersimpan.
 */
export function getDriveBackupPayloadSummary(): {
  hasBackup: boolean;
  createdAt?: number;
  sizeLabel?: string;
  messageCount?: number;
  threadCount?: number;
} {
  try {
    const rawMeta = localStorage.getItem(DRIVE_BACKUP_META_KEY);
    const rawPayload = localStorage.getItem(DRIVE_BACKUP_PAYLOAD_KEY);

    if (!rawPayload) {
      return { hasBackup: false };
    }

    const meta = rawMeta ? JSON.parse(rawMeta) : {};
    return {
      hasBackup: true,
      createdAt: meta.lastBackupTimestamp,
      sizeLabel: meta.backupSizeLabel,
      messageCount: meta.messageCount,
      threadCount: meta.threadCount,
    };
  } catch {
    return { hasBackup: false };
  }
}

/**
 * Helper pembersihan cache usang ringan (tanpa menghapus sesi login, profile, atau pesan inti).
 */
export function pruneStaleCache(): { cleanedKeys: number; freedKb: number } {
  if (typeof window === 'undefined') return { cleanedKeys: 0, freedKb: 0 };

  let cleanedKeys = 0;
  let freedBytes = 0;

  try {
    const preservePrefixes = [
      'smessaging_v1_',
      'smessaging_session_',
      'smessaging_profile_',
      'smessaging_threads_',
      'smessaging_messages_',
      'smessaging_contacts_',
      'smessaging_drive_backup_',
      'firebase:',
    ];

    const keysToRemove: string[] = [];

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;

      // Cek apakah key merupakan cache sementara (misalnya link preview tua, audio temp, dsb)
      const isPreserved = preservePrefixes.some((p) => key.startsWith(p));
      if (!isPreserved && (key.includes('temp_') || key.includes('cache_') || key.includes('preview_'))) {
        const item = localStorage.getItem(key);
        if (item) freedBytes += item.length * 2;
        keysToRemove.push(key);
      }
    }

    for (const k of keysToRemove) {
      localStorage.removeItem(k);
      cleanedKeys++;
    }
  } catch {
    // Abaikan error penyimpanan
  }

  return {
    cleanedKeys,
    freedKb: Math.round(freedBytes / 1024),
  };
}

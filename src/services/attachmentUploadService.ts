import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { getStoredUiLanguage } from '../i18n/translations';
import { storage } from '../lib/firebase';
import { sanitizeAttachmentFileName } from '../utils/imageAttachment';

const pendingFilesByTempId = new Map<string, File>();

export function registerPendingAttachmentFile(clientTempId: string, file: File): void {
  pendingFilesByTempId.set(clientTempId, file);
}

export function getPendingAttachmentFile(clientTempId: string): File | undefined {
  return pendingFilesByTempId.get(clientTempId);
}

export function clearPendingAttachmentFile(clientTempId: string): void {
  pendingFilesByTempId.delete(clientTempId);
}

export interface StorageUploadResult {
  downloadUrl: string;
  storagePath: string;
}

export function mapStorageUploadErrorMessage(err: unknown): string {
  const isEn = getStoredUiLanguage() === 'en';
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  if (code === 'storage/unauthorized') {
    return isEn
      ? 'Large file upload access was denied by server storage rules.'
      : 'Akses unggah berkas besar ditolak oleh aturan penyimpanan server.';
  }
  if (code === 'storage/canceled') {
    return isEn ? 'File upload was canceled.' : 'Pengunggahan berkas dibatalkan.';
  }
  if (code === 'storage/retry-limit-exceeded') {
    return isEn
      ? 'Connection lost while uploading file. Tap Resend.'
      : 'Koneksi terputus saat mengunggah berkas. Tekan Kirim Ulang.';
  }
  return err instanceof Error && err.message
    ? err.message
    : isEn
      ? 'Failed to upload file to cloud storage.'
      : 'Gagal mengunggah berkas ke penyimpanan cloud.';
}

export function uploadAttachmentFileToStorage(params: {
  chatId: string;
  senderId: string;
  clientTempId: string;
  file: File;
  fileName: string;
  mimeType: string;
  onProgress?: (percent: number) => void;
}): Promise<StorageUploadResult> {
  if (!storage) {
    const isEn = getStoredUiLanguage() === 'en';
    return Promise.reject(
      new Error(
        isEn
          ? 'Cloud storage for files larger than 450 KB is not configured.'
          : 'Penyimpanan cloud untuk berkas > 450 KB belum dikonfigurasi.'
      )
    );
  }

  const safeName = sanitizeAttachmentFileName(params.fileName, 'zip');
  const safeChatId = params.chatId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  const safeSenderId = params.senderId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  const safeTempId = params.clientTempId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  const storagePath = `chat_attachments/${safeChatId}/${safeSenderId}/${safeTempId}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, params.file, {
      contentType: params.mimeType || 'application/zip',
      contentDisposition: `attachment; filename="${safeName}"`,
    });

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0) {
          const pct = Math.min(
            99,
            Math.max(1, Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100))
          );
          params.onProgress?.(pct);
        }
      },
      (error) => {
        reject(new Error(mapStorageUploadErrorMessage(error)));
      },
      async () => {
        try {
          const downloadUrl = await getDownloadURL(task.snapshot.ref);
          params.onProgress?.(100);
          resolve({ downloadUrl, storagePath });
        } catch (err) {
          reject(new Error(mapStorageUploadErrorMessage(err)));
        }
      }
    );
  });
}

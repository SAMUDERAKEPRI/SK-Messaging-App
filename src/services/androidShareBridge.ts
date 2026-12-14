import { prepareImageAttachment, prepareMessageAttachment, sanitizeAttachmentFileName } from '../utils/imageAttachment';
import type { PreparedMessageAttachmentResult } from '../utils/imageAttachment';

export const ANDROID_SHARE_EVENT_NAME = 'smessaging:share-received';

export interface IncomingSharedFileMeta {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  cachePath?: string;
  inlineDataUrl?: string;
  tooLarge?: boolean;
}

export interface IncomingSharePayload {
  id: string;
  action: 'send' | 'send_multiple';
  subject?: string;
  text?: string;
  receivedAt: number;
  files: IncomingSharedFileMeta[];
}

declare global {
  interface Window {
    __pendingSharePayload?: IncomingSharePayload | null;
    __getPendingShare?: () => IncomingSharePayload | null;
  }
}

export function normalizeIncomingSharePayload(
  raw: unknown
): IncomingSharePayload | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const id =
    typeof obj.id === 'string' && obj.id.trim().length > 0
      ? obj.id.trim()
      : `share_${Date.now()}`;
  const action =
    obj.action === 'send_multiple' ? 'send_multiple' : 'send';
  const subject =
    typeof obj.subject === 'string' ? obj.subject.trim() : '';
  const text = typeof obj.text === 'string' ? obj.text.trim() : '';
  const receivedAt =
    typeof obj.receivedAt === 'number' && Number.isFinite(obj.receivedAt)
      ? obj.receivedAt
      : Date.now();

  const rawFiles = Array.isArray(obj.files) ? obj.files : [];
  const files: IncomingSharedFileMeta[] = [];
  for (const item of rawFiles) {
    if (!item || typeof item !== 'object') continue;
    const f = item as Record<string, unknown>;
    const fileId =
      typeof f.id === 'string' && f.id.trim().length > 0
        ? f.id.trim()
        : `shf_${files.length}`;
    const fileName =
      typeof f.fileName === 'string' && f.fileName.trim().length > 0
        ? f.fileName.trim()
        : 'shared_file.bin';
    const mimeType =
      typeof f.mimeType === 'string' && f.mimeType.trim().length > 0
        ? f.mimeType.trim().toLowerCase()
        : 'application/octet-stream';
    const sizeBytes =
      typeof f.sizeBytes === 'number' && Number.isFinite(f.sizeBytes)
        ? Math.max(0, f.sizeBytes)
        : 0;
    files.push({
      id: fileId,
      fileName,
      mimeType,
      sizeBytes,
      ...(typeof f.cachePath === 'string' && f.cachePath
        ? { cachePath: f.cachePath }
        : {}),
      ...(typeof f.inlineDataUrl === 'string' && f.inlineDataUrl.startsWith('data:')
        ? { inlineDataUrl: f.inlineDataUrl }
        : {}),
      ...(typeof f.tooLarge === 'boolean' ? { tooLarge: f.tooLarge } : {}),
    });
  }

  if (!subject && !text && files.length === 0) {
    return null;
  }

  return {
    id,
    action,
    subject,
    text,
    receivedAt,
    files,
  };
}

export function readPendingShareFromBridge(): IncomingSharePayload | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    if (window.__pendingSharePayload) {
      const normalized = normalizeIncomingSharePayload(
        window.__pendingSharePayload
      );
      if (normalized) return normalized;
    }
    const rawJson = window.SKAndroidAudio?.getPendingShareJson?.();
    if (rawJson && typeof rawJson === 'string' && rawJson.trim().length > 0) {
      const parsed = normalizeIncomingSharePayload(JSON.parse(rawJson));
      if (parsed) {
        window.__pendingSharePayload = parsed;
        return parsed;
      }
    }
  } catch {
    // Abaikan jika JSON share bridge tidak valid.
  }
  return null;
}

export function installPendingShareGetter(): void {
  if (typeof window === 'undefined') {
    return;
  }
  window.__getPendingShare = () => readPendingShareFromBridge();
}

export function getPendingShare(): IncomingSharePayload | null {
  if (typeof window === 'undefined') {
    return null;
  }
  installPendingShareGetter();
  return window.__getPendingShare?.() ?? null;
}

export function clearPendingShare(shareId?: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  window.__pendingSharePayload = null;
  try {
    window.SKAndroidAudio?.clearPendingShare?.(shareId ?? '');
  } catch {
    // Abaikan di browser non-Capacitor.
  }
}

export function composeSharedInitialText(
  subject?: string,
  text?: string
): string {
  const cleanSubject = (subject ?? '').trim();
  const cleanText = (text ?? '').trim();
  if (cleanSubject && cleanText) {
    if (
      cleanText.toLowerCase().includes(cleanSubject.toLowerCase()) ||
      cleanSubject === cleanText
    ) {
      return cleanText;
    }
    return `${cleanSubject}\n${cleanText}`;
  }
  return cleanText || cleanSubject;
}

function decodeBase64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function dataUrlToFile(
  dataUrl: string,
  fileName: string,
  fallbackMime: string
): File {
  const commaIdx = dataUrl.indexOf(',');
  if (!dataUrl.startsWith('data:') || commaIdx === -1) {
    throw new Error('Invalid shared data URL.');
  }
  const meta = dataUrl.slice(5, commaIdx);
  const mime = meta.split(';')[0]?.trim() || fallbackMime || 'application/octet-stream';
  const base64 = dataUrl.slice(commaIdx + 1);
  const bytes = decodeBase64ToUint8Array(base64);
  const buf = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buf).set(bytes);
  return new File([buf], fileName, { type: mime });
}

export async function loadSharedFileAsBrowserFile(
  fileMeta: IncomingSharedFileMeta
): Promise<File> {
  if (fileMeta.tooLarge) {
    throw new Error(`Ukuran berkas "${fileMeta.fileName}" melebihi batas maksimal.`);
  }

  if (fileMeta.inlineDataUrl) {
    return dataUrlToFile(
      fileMeta.inlineDataUrl,
      fileMeta.fileName,
      fileMeta.mimeType
    );
  }

  if (
    typeof window !== 'undefined' &&
    typeof window.SKAndroidAudio?.readSharedFileDataUrl === 'function' &&
    fileMeta.sizeBytes > 0 &&
    fileMeta.sizeBytes <= 1_800_000
  ) {
    const directDataUrl = window.SKAndroidAudio.readSharedFileDataUrl(fileMeta.id);
    if (directDataUrl && directDataUrl.startsWith('data:')) {
      return dataUrlToFile(directDataUrl, fileMeta.fileName, fileMeta.mimeType);
    }
  }

  if (
    typeof window !== 'undefined' &&
    typeof window.SKAndroidAudio?.readSharedFileChunk === 'function'
  ) {
    const chunkBytes = 256 * 1024;
    const blobParts: BlobPart[] = [];
    let offset = 0;
    const maxLoops = 64;
    for (let i = 0; i < maxLoops; i += 1) {
      const b64 = window.SKAndroidAudio.readSharedFileChunk(
        fileMeta.id,
        offset,
        chunkBytes
      );
      if (!b64) break;
      const decoded = decodeBase64ToUint8Array(b64);
      if (decoded.byteLength === 0) break;
      const copy = new ArrayBuffer(decoded.byteLength);
      new Uint8Array(copy).set(decoded);
      blobParts.push(copy);
      offset += decoded.byteLength;
      if (fileMeta.sizeBytes > 0 && offset >= fileMeta.sizeBytes) {
        break;
      }
    }
    if (blobParts.length > 0) {
      const blob = new Blob(blobParts, {
        type: fileMeta.mimeType || 'application/octet-stream',
      });
      return new File([blob], fileMeta.fileName, {
        type: fileMeta.mimeType || 'application/octet-stream',
      });
    }
  }

  throw new Error(`Berkas "${fileMeta.fileName}" tidak dapat dibaca dari perangkat.`);
}

function readBlobAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.length > 0) {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca berkas.'));
      }
    };
    reader.onerror = () => reject(new Error('Berkas tidak dapat dibaca.'));
    reader.readAsDataURL(file);
  });
}

export async function prepareSharedFileForChat(
  file: File,
  options?: { dataSaverMode?: boolean; isEnglish?: boolean }
): Promise<PreparedMessageAttachmentResult> {
  const mime = (file.type || 'application/octet-stream').toLowerCase();

  if (mime.startsWith('image/')) {
    const imgAttachment = await prepareImageAttachment(file, {
      dataSaverMode: options?.dataSaverMode,
    });
    return { attachment: imgAttachment };
  }

  // Coba jalur standar dokumen (.zip, .pdf, .txt, .csv, .doc/.docx, .xls/.xlsx)
  try {
    return await prepareMessageAttachment(file, {
      dataSaverMode: options?.dataSaverMode,
    });
  } catch {
    // Lanjut untuk video / audio / berkas umum hasil share Android
  }

  const maxCloudBytes = 10 * 1024 * 1024;
  if (file.size <= 0) {
    throw new Error(
      options?.isEnglish
        ? 'Shared file is empty.'
        : 'Berkas yang dibagikan kosong.'
    );
  }
  if (file.size > maxCloudBytes) {
    throw new Error(
      options?.isEnglish
        ? 'Shared file exceeds the 10 MB maximum limit.'
        : 'Ukuran berkas melebihi batas maksimal 10 MB.'
    );
  }

  const fallbackExt = mime.startsWith('video/')
    ? 'mp4'
    : mime.startsWith('audio/')
      ? 'mp3'
      : 'bin';
  const safeName = sanitizeAttachmentFileName(file.name, fallbackExt);

  if (file.size <= 450 * 1024) {
    const dataUrl = await readBlobAsDataUrl(file);
    if (dataUrl.length <= 620_000) {
      return {
        attachment: {
          kind: 'file',
          dataUrl,
          mimeType: mime,
          fileName: safeName,
          sizeBytes: file.size,
        },
      };
    }
  }

  return {
    attachment: {
      kind: 'file',
      dataUrl: '',
      mimeType: mime,
      fileName: safeName,
      sizeBytes: file.size,
    },
    pendingFile: file,
  };
}

// Daftarkan window.__getPendingShare sedini mungkin saat modul diimpor
installPendingShareGetter();

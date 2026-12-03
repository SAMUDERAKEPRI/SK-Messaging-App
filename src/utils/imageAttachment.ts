import type { MessageAttachment } from '../types/messaging';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/heic',
  'image/heif',
] as const;

export const MAX_RAW_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB sebelum kompresi
export const MAX_COMPRESSED_ATTACHMENT_BYTES = 450 * 1024; // Batas biner aman agar DataURL Base64 <= 620 KB
export const MAX_ATTACHMENT_DATA_URL_LENGTH = 620_000; // Di bawah batas 650.000 karakter di firestore.rules
export const MAX_IMAGE_DIMENSION = 1280;

const ALLOWED_IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i;

export function normalizeImageMimeType(mimeType?: string): string {
  const clean = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (clean === 'image/jpg' || clean === 'image/pjpeg') {
    return 'image/jpeg';
  }
  return clean;
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(commaIdx + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export function formatFileSizeLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function validateAttachmentFileMeta(
  mimeType: string,
  sizeBytes: number,
  fileName?: string
): { valid: boolean; error?: string } {
  const normalizedMime = normalizeImageMimeType(mimeType);
  const hasAllowedExtension = Boolean(fileName && ALLOWED_IMAGE_EXTENSIONS.test(fileName.trim()));

  if (!normalizedMime) {
    if (!hasAllowedExtension) {
      return {
        valid: false,
        error: 'Format berkas tidak didukung. Pilih file gambar (JPG, PNG, WebP, atau GIF).',
      };
    }
  } else {
    if (!normalizedMime.startsWith('image/')) {
      if (!(normalizedMime === 'application/octet-stream' && hasAllowedExtension)) {
        return {
          valid: false,
          error: 'Format berkas tidak didukung. Pilih file gambar (JPG, PNG, WebP, atau GIF).',
        };
      }
    } else if (
      !ALLOWED_IMAGE_MIME_TYPES.includes(
        normalizedMime as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
      )
    ) {
      return {
        valid: false,
        error: 'Gunakan gambar berformat JPG, PNG, WebP, atau GIF.',
      };
    }
  }

  if (sizeBytes > MAX_RAW_IMAGE_BYTES) {
    return {
      valid: false,
      error: 'Ukuran gambar terlalu besar (maksimal 12 MB sebelum kompresi).',
    };
  }
  return { valid: true };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.length > 0) {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca berkas gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Berkas gambar tidak dapat dibaca.'));
    reader.readAsDataURL(file);
  });
}

async function loadImageElement(src: string): Promise<HTMLImageElement> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Gambar rusak atau tidak dapat diproses.'));
    el.src = src;
  });

  if (typeof img.decode === 'function') {
    try {
      await img.decode();
    } catch {
      // Tetap lanjutkan jika naturalWidth sudah valid setelah onload.
    }
  }

  if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    throw new Error('Dimensi gambar tidak valid atau berkas rusak.');
  }
  return img;
}

async function loadDecodedImageFromFile(file: File): Promise<HTMLImageElement> {
  const canUseObjectUrl =
    typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';

  if (canUseObjectUrl) {
    const objectUrl = URL.createObjectURL(file);
    try {
      return await loadImageElement(objectUrl);
    } catch {
      // Pada sebagian WebView Android, URI content:// lebih stabil dibaca melalui FileReader.
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  const fallbackDataUrl = await readFileAsDataUrl(file);
  return loadImageElement(fallbackDataUrl);
}

/**
 * Memvalidasi dan mengompres gambar di browser/WebView agar tetap ringan untuk localStorage
 * serta sinkronisasi Firestore (DataURL <= 620.000 karakter, biner <= 450 KB).
 */
export async function prepareImageAttachment(
  file: File,
  options?: { dataSaverMode?: boolean }
): Promise<MessageAttachment> {
  const metaCheck = validateAttachmentFileMeta(file.type, file.size, file.name);
  if (!metaCheck.valid) {
    throw new Error(metaCheck.error ?? 'Berkas gambar tidak valid.');
  }

  const safeName = (file.name || 'lampiran.jpg').trim().slice(0, 120);
  const normalizedInputMime = normalizeImageMimeType(file.type);
  const maxBytes = options?.dataSaverMode ? 220 * 1024 : MAX_COMPRESSED_ATTACHMENT_BYTES;
  const maxDataUrlLen = options?.dataSaverMode ? 310_000 : MAX_ATTACHMENT_DATA_URL_LENGTH;
  const maxDimension = options?.dataSaverMode ? 800 : MAX_IMAGE_DIMENSION;

  // Jika GIF berukuran ringan dan panjang DataURL masih di bawah batas Firestore, pertahankan animasinya.
  if (normalizedInputMime === 'image/gif' && file.size <= maxBytes) {
    const dataUrl = await readFileAsDataUrl(file);
    if (dataUrl.length <= maxDataUrlLen) {
      const img = await loadImageElement(dataUrl);
      return {
        kind: 'image',
        dataUrl,
        mimeType: 'image/gif',
        fileName: safeName,
        sizeBytes: estimateDataUrlBytes(dataUrl),
        width: img.naturalWidth || undefined,
        height: img.naturalHeight || undefined,
      };
    }
  }

  const img = await loadDecodedImageFromFile(file);
  const naturalW = Math.max(1, img.naturalWidth);
  const naturalH = Math.max(1, img.naturalHeight);

  let scale = Math.min(1, maxDimension / Math.max(naturalW, naturalH));
  let targetW = Math.max(1, Math.round(naturalW * scale));
  let targetH = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Peramban tidak mendukung pemrosesan gambar.');
  }

  const mimeCandidates =
    normalizedInputMime === 'image/png'
      ? ['image/webp', 'image/jpeg']
      : ['image/jpeg'];
  const qualities = [0.84, 0.72, 0.58, 0.44, 0.34];

  for (let pass = 0; pass < 4; pass += 1) {
    canvas.width = targetW;
    canvas.height = targetH;
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    for (const outMime of mimeCandidates) {
      for (const quality of qualities) {
        const candidateUrl = canvas.toDataURL(outMime, quality);
        if (!candidateUrl.startsWith(`data:${outMime};base64,`)) continue;
        if (candidateUrl.length > maxDataUrlLen) continue;
        const bytes = estimateDataUrlBytes(candidateUrl);
        if (bytes > 0 && bytes <= maxBytes) {
          return {
            kind: 'image',
            dataUrl: candidateUrl,
            mimeType: outMime,
            fileName: safeName,
            sizeBytes: bytes,
            width: targetW,
            height: targetH,
          };
        }
      }
    }

    scale *= 0.68;
    targetW = Math.max(200, Math.round(naturalW * scale));
    targetH = Math.max(200, Math.round(naturalH * scale));
  }

  throw new Error(
    'Ukuran gambar tetap melebihi batas aman 450 KB setelah kompresi. Pilih gambar yang lebih ringkas.'
  );
}

const MIME_TO_EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/pjpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'application/pdf': 'pdf',
};

export function resolveDownloadFileName(fileName?: string, mimeType?: string): string {
  const cleanMime = normalizeImageMimeType(mimeType);
  const expectedExt = MIME_TO_EXTENSION[cleanMime] || 'jpg';
  const rawBase = (fileName || '')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_');

  if (!rawBase) {
    return `smessaging_${Date.now()}.${expectedExt}`;
  }

  if (/\.[a-zA-Z0-9]{2,5}$/.test(rawBase)) {
    return rawBase.slice(0, 120);
  }

  return `${rawBase.slice(0, 112)}.${expectedExt}`;
}

export function decodeDataUrlToBinary(dataUrl: string): {
  bytes: Uint8Array;
  mimeType: string;
  base64: string;
} {
  const commaIdx = dataUrl.indexOf(',');
  if (!dataUrl.startsWith('data:') || commaIdx === -1) {
    throw new Error('Format data media tidak valid.');
  }
  const meta = dataUrl.slice(5, commaIdx);
  const rawData = dataUrl.slice(commaIdx + 1);
  const metaParts = meta.split(';').map((p) => p.trim());
  const rawMime = metaParts[0] && metaParts[0].includes('/') ? metaParts[0] : 'image/jpeg';
  const mimeType = normalizeImageMimeType(rawMime) || 'image/jpeg';
  const isBase64 = metaParts.some((p) => p.toLowerCase() === 'base64');

  if (isBase64) {
    const cleanBase64 = rawData.replace(/\s+/g, '');
    const binary = atob(cleanBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { bytes, mimeType, base64: cleanBase64 };
  }

  const decodedText = decodeURIComponent(rawData);
  const bytes = new TextEncoder().encode(decodedText);
  let binaryStr = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binaryStr += String.fromCharCode(bytes[i]);
  }
  return { bytes, mimeType, base64: btoa(binaryStr) };
}

function blobToBase64String(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const commaIdx = reader.result.indexOf(',');
        resolve(commaIdx >= 0 ? reader.result.slice(commaIdx + 1) : reader.result);
      } else {
        reject(new Error('Gagal membaca data berkas.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal mengonversi berkas untuk disimpan.'));
    reader.readAsDataURL(blob);
  });
}

export interface SaveAttachmentResult {
  ok: boolean;
  fileName: string;
  target: 'android' | 'browser';
  error?: string;
}

/**
 * Mengunduh / menyimpan foto atau berkas lampiran ke penyimpanan perangkat pengguna.
 */
export async function saveAttachmentToDevice(
  attachment: Pick<MessageAttachment, 'dataUrl' | 'fileName' | 'mimeType'>
): Promise<SaveAttachmentResult> {
  const resolvedName = resolveDownloadFileName(attachment.fileName, attachment.mimeType);
  if (!attachment.dataUrl) {
    return {
      ok: false,
      fileName: resolvedName,
      target: 'browser',
      error: 'Sumber media tidak tersedia.',
    };
  }

  try {
    let blob: Blob;
    let resolvedMime = attachment.mimeType || 'image/jpeg';
    let base64Payload: string | null = null;

    if (attachment.dataUrl.startsWith('data:')) {
      const decoded = decodeDataUrlToBinary(attachment.dataUrl);
      resolvedMime = decoded.mimeType || resolvedMime;
      base64Payload = decoded.base64;
      const buffer = new ArrayBuffer(decoded.bytes.byteLength);
      new Uint8Array(buffer).set(decoded.bytes);
      blob = new Blob([buffer], { type: resolvedMime });
    } else {
      const response = await fetch(attachment.dataUrl);
      if (!response.ok) {
        throw new Error('Gagal mengunduh media dari sumber.');
      }
      blob = await response.blob();
      if (blob.type) {
        resolvedMime = blob.type;
      }
    }

    const finalFileName = resolveDownloadFileName(attachment.fileName, resolvedMime);

    if (
      typeof window !== 'undefined' &&
      typeof window.SKAndroidAudio?.saveMediaToDevice === 'function'
    ) {
      const b64 = base64Payload ?? (await blobToBase64String(blob));
      const res = window.SKAndroidAudio.saveMediaToDevice(b64, resolvedMime, finalFileName);
      if (res === 'ok') {
        return { ok: true, fileName: finalFileName, target: 'android' };
      }
      return {
        ok: false,
        fileName: finalFileName,
        target: 'android',
        error: res.startsWith('error:')
          ? res.slice(6).trim() || 'Gagal menyimpan berkas ke penyimpanan perangkat.'
          : 'Gagal menyimpan berkas ke penyimpanan perangkat.',
      };
    }

    if (typeof document === 'undefined' || typeof URL === 'undefined') {
      throw new Error('Peramban tidak mendukung pengunduhan berkas.');
    }

    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = finalFileName;
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 1500);

    return { ok: true, fileName: finalFileName, target: 'browser' };
  } catch (err) {
    return {
      ok: false,
      fileName: resolvedName,
      target: 'browser',
      error: err instanceof Error ? err.message : 'Gagal menyimpan media ke perangkat.',
    };
  }
}

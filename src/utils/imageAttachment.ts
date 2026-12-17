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

export const ALLOWED_DOCUMENT_EXTENSIONS = [
  'zip',
  'pdf',
  'txt',
  'csv',
  'doc',
  'docx',
  'xls',
  'xlsx',
] as const;

export const ALLOWED_ZIP_MIME_TYPES = [
  'application/zip',
  'application/x-zip-compressed',
  'application/x-zip',
  'multipart/x-zip',
] as const;

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  ...ALLOWED_ZIP_MIME_TYPES,
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
] as const;

export const MAX_RAW_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB sebelum kompresi
export const MAX_COMPRESSED_ATTACHMENT_BYTES = 450 * 1024; // Batas biner aman agar DataURL Base64 <= 620 KB
export const MAX_INLINE_FILE_BYTES = 450 * 1024; // Berkas non-gambar <= 450 KB dikirim langsung via Firestore DataURL
export const MAX_CLOUD_FILE_BYTES = 10 * 1024 * 1024; // Berkas .zip & dokumen besar hingga 10 MB via Cloud Storage
export const MAX_ATTACHMENT_DATA_URL_LENGTH = 620_000; // Di bawah batas 650.000 karakter di firestore.rules
export const MAX_IMAGE_DIMENSION = 1280;
export const MAX_AVATAR_DATA_URL_LENGTH = 48_000; // Batas aman avatar di bawah 65.000 karakter firestore.rules
export const MAX_AVATAR_DIMENSION = 256;

const ALLOWED_IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i;

const DOCUMENT_MIME_BY_EXTENSION: Record<string, string> = {
  zip: 'application/zip',
  pdf: 'application/pdf',
  txt: 'text/plain',
  csv: 'text/csv',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

const MIME_TO_EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/pjpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'application/zip': 'zip',
  'application/x-zip-compressed': 'zip',
  'application/x-zip': 'zip',
  'multipart/x-zip': 'zip',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
  'text/csv': 'csv',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};

export function normalizeImageMimeType(mimeType?: string): string {
  const clean = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (clean === 'image/jpg' || clean === 'image/pjpeg') {
    return 'image/jpeg';
  }
  return clean;
}

export function extractFileExtension(fileName?: string): string {
  if (!fileName) return '';
  const baseName = fileName.split(/[\\/]/).pop()?.trim() || '';
  const dotIdx = baseName.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === baseName.length - 1) return '';
  return baseName.slice(dotIdx + 1).toLowerCase();
}

export function normalizeAttachmentMimeType(
  mimeType?: string,
  fileName?: string
): string {
  const clean = normalizeImageMimeType(mimeType);
  if ((ALLOWED_ZIP_MIME_TYPES as readonly string[]).includes(clean)) {
    return 'application/zip';
  }
  const ext = extractFileExtension(fileName);
  if ((!clean || clean === 'application/octet-stream') && ext && DOCUMENT_MIME_BY_EXTENSION[ext]) {
    return DOCUMENT_MIME_BY_EXTENSION[ext];
  }
  return clean;
}

export function isZipAttachment(mimeType?: string, fileName?: string): boolean {
  const norm = normalizeAttachmentMimeType(mimeType, fileName);
  return norm === 'application/zip' || extractFileExtension(fileName) === 'zip';
}

/**
 * Membersihkan nama berkas dari segmen path traversal (../, /, \), karakter kontrol,
 * dan karakter ilegal sistem berkas sebelum disimpan/ditampilkan.
 */
export function sanitizeAttachmentFileName(
  fileName?: string,
  fallbackExtension = 'bin'
): string {
  const rawSegment = (fileName || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .split(/[\\/]/)
    .pop()
    ?.trim() || '';

  const withoutTraversal = rawSegment
    .replace(/\.\.+/g, '.')
    .replace(/^\.+/, '')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_');

  if (!withoutTraversal) {
    return `smessaging_${Date.now()}.${fallbackExtension}`;
  }

  if (withoutTraversal.length <= 120) {
    return withoutTraversal;
  }

  const ext = extractFileExtension(withoutTraversal);
  if (ext && ext.length <= 8) {
    const stemMax = Math.max(12, 120 - ext.length - 1);
    const stem = withoutTraversal.slice(0, withoutTraversal.length - ext.length - 1);
    return `${stem.slice(0, stemMax)}.${ext}`;
  }
  return withoutTraversal.slice(0, 120);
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

export interface AttachmentValidationResult {
  valid: boolean;
  kind?: 'image' | 'file';
  normalizedMime?: string;
  safeFileName?: string;
  requiresCloudUpload?: boolean;
  error?: string;
}

/**
 * Validasi menyeluruh untuk lampiran pesan: gambar (JPG/PNG/WebP/GIF)
 * maupun arsip/dokumen (.zip, .pdf, .doc/.docx, .xls/.xlsx, .txt, .csv).
 */
export function validateMessageAttachmentMeta(
  mimeType: string,
  sizeBytes: number,
  fileName?: string
): AttachmentValidationResult {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return {
      valid: false,
      error: 'Berkas kosong atau rusak tidak dapat dikirim.',
    };
  }

  const ext = extractFileExtension(fileName);
  const normalizedImageMime = normalizeImageMimeType(mimeType);
  const looksLikeImage =
    normalizedImageMime.startsWith('image/') ||
    Boolean(fileName && ALLOWED_IMAGE_EXTENSIONS.test(fileName.trim()));

  if (looksLikeImage) {
    const imageCheck = validateAttachmentFileMeta(mimeType, sizeBytes, fileName);
    if (!imageCheck.valid) {
      return { valid: false, error: imageCheck.error };
    }
    return {
      valid: true,
      kind: 'image',
      normalizedMime: normalizedImageMime || 'image/jpeg',
      safeFileName: sanitizeAttachmentFileName(fileName, 'jpg'),
      requiresCloudUpload: false,
    };
  }

  const normalizedDocMime = normalizeAttachmentMimeType(mimeType, fileName);
  const isAllowedDocExt =
    ext.length > 0 &&
    (ALLOWED_DOCUMENT_EXTENSIONS as readonly string[]).includes(ext);
  const isAllowedDocMime = (ALLOWED_DOCUMENT_MIME_TYPES as readonly string[]).includes(
    normalizedDocMime
  );

  if (!isAllowedDocExt && !isAllowedDocMime) {
    return {
      valid: false,
      error:
        'Format berkas tidak didukung. Gunakan gambar (JPG/PNG/WebP/GIF), arsip ZIP (.zip), PDF, atau dokumen Office/teks.',
    };
  }

  // Jika ekstensi ada namun bukan daftar yang diizinkan (misal malware.exe ber-MIME palsu), tolak tegas.
  if (ext && !isAllowedDocExt) {
    return {
      valid: false,
      error:
        'Ekstensi berkas ini tidak diizinkan demi keamanan. Gunakan gambar, .zip, .pdf, atau dokumen Office.',
    };
  }

  if (sizeBytes > MAX_CLOUD_FILE_BYTES) {
    return {
      valid: false,
      error: 'Ukuran berkas melebihi batas maksimal 10 MB.',
    };
  }

  const resolvedExt = ext || MIME_TO_EXTENSION[normalizedDocMime] || 'zip';
  const resolvedMime =
    normalizedDocMime || DOCUMENT_MIME_BY_EXTENSION[resolvedExt] || 'application/zip';

  return {
    valid: true,
    kind: 'file',
    normalizedMime: resolvedMime,
    safeFileName: sanitizeAttachmentFileName(fileName, resolvedExt),
    requiresCloudUpload: sizeBytes > MAX_INLINE_FILE_BYTES,
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.length > 0) {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca berkas lampiran.'));
      }
    };
    reader.onerror = () => reject(new Error('Berkas lampiran tidak dapat dibaca.'));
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

  const safeName = sanitizeAttachmentFileName(file.name || 'lampiran.jpg', 'jpg');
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

/**
 * Mengompres foto profil (avatar) di browser/WebView menjadi persegi maksimal 256x256 px
 * dengan hasil DataURL ringkas (<= 48.000 karakter) agar aman disimpan di Firestore paket Spark.
 */
export async function prepareProfileAvatar(file: File): Promise<string> {
  const metaCheck = validateAttachmentFileMeta(file.type, file.size, file.name);
  if (!metaCheck.valid) {
    throw new Error(metaCheck.error ?? 'Berkas gambar tidak valid.');
  }

  const img = await loadDecodedImageFromFile(file);
  const naturalW = Math.max(1, img.naturalWidth);
  const naturalH = Math.max(1, img.naturalHeight);

  // Center-crop persegi agar avatar selalu proporsional pada lingkaran profil.
  const cropSide = Math.max(1, Math.min(naturalW, naturalH));
  const sx = Math.max(0, Math.floor((naturalW - cropSide) / 2));
  const sy = Math.max(0, Math.floor((naturalH - cropSide) / 2));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Peramban tidak mendukung pemrosesan gambar.');
  }

  const dimensions = [MAX_AVATAR_DIMENSION, 192, 160, 128];
  const mimeCandidates = ['image/webp', 'image/jpeg'];
  const qualities = [0.84, 0.72, 0.6, 0.48];

  for (const dim of dimensions) {
    canvas.width = dim;
    canvas.height = dim;
    ctx.clearRect(0, 0, dim, dim);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, dim, dim);
    ctx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, dim, dim);

    for (const outMime of mimeCandidates) {
      for (const quality of qualities) {
        const candidateUrl = canvas.toDataURL(outMime, quality);
        if (!candidateUrl.startsWith(`data:${outMime};base64,`)) continue;
        if (candidateUrl.length <= MAX_AVATAR_DATA_URL_LENGTH) {
          return candidateUrl;
        }
      }
    }
  }

  throw new Error(
    'Ukuran foto profil terlalu besar setelah kompresi. Pilih gambar lain yang lebih ringan.'
  );
}

export interface PreparedMessageAttachmentResult {
  attachment: MessageAttachment;
  pendingFile?: File;
}

/**
 * Menyiapkan lampiran gambar maupun berkas arsip/dokumen (.zip, .pdf, dll.).
 * - Berkas <= 450 KB dikemas sebagai DataURL siap kirim via Firestore.
 * - Berkas > 450 KB (hingga 10 MB) dikembalikan bersama `pendingFile` untuk diunggah ke Cloud Storage saat dikirim.
 */
export async function prepareMessageAttachment(
  file: File,
  options?: { dataSaverMode?: boolean }
): Promise<PreparedMessageAttachmentResult> {
  const check = validateMessageAttachmentMeta(file.type, file.size, file.name);
  if (!check.valid || !check.kind) {
    throw new Error(check.error ?? 'Berkas lampiran tidak valid.');
  }

  if (check.kind === 'image') {
    const imageAtt = await prepareImageAttachment(file, options);
    return { attachment: imageAtt };
  }

  const safeName = check.safeFileName || sanitizeAttachmentFileName(file.name, 'zip');
  const safeMime = check.normalizedMime || 'application/zip';

  if (!check.requiresCloudUpload && file.size <= MAX_INLINE_FILE_BYTES) {
    const rawDataUrl = await readFileAsDataUrl(file);
    const commaIdx = rawDataUrl.indexOf(',');
    if (commaIdx === -1) {
      throw new Error('Gagal mengemas isi berkas.');
    }
    const base64Payload = rawDataUrl.slice(commaIdx + 1).replace(/\s+/g, '');
    const normalizedDataUrl = `data:${safeMime};base64,${base64Payload}`;
    if (normalizedDataUrl.length <= MAX_ATTACHMENT_DATA_URL_LENGTH) {
      return {
        attachment: {
          kind: 'file',
          dataUrl: normalizedDataUrl,
          mimeType: safeMime,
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
      mimeType: safeMime,
      fileName: safeName,
      sizeBytes: file.size,
    },
    pendingFile: file,
  };
}

export function resolveDownloadFileName(fileName?: string, mimeType?: string): string {
  const cleanMime = normalizeAttachmentMimeType(mimeType, fileName);
  const expectedExt = MIME_TO_EXTENSION[cleanMime] || 'jpg';
  const baseSegment = (fileName || '')
    .split(/[\\/]/)
    .pop()
    ?.trim() || '';
  const rawBase = baseSegment
    .replace(/\.\.+/g, '.')
    .replace(/^\.+/, '')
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
  const mimeType = normalizeAttachmentMimeType(rawMime) || 'image/jpeg';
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

async function readResponseBlobWithProgress(
  response: Response,
  fallbackMime: string,
  onProgress?: (percent: number) => void
): Promise<Blob> {
  const totalHeader = Number.parseInt(response.headers.get('content-length') || '0', 10);
  const body = response.body;
  if (!body || typeof body.getReader !== 'function' || !Number.isFinite(totalHeader) || totalHeader <= 0) {
    const blob = await response.blob();
    onProgress?.(100);
    return blob;
  }

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      const pct = Math.min(99, Math.max(1, Math.round((loaded / totalHeader) * 100)));
      onProgress?.(pct);
    }
  }
  onProgress?.(100);
  const contentType = response.headers.get('content-type') || fallbackMime;
  const blobParts: BlobPart[] = chunks.map((chunk) => {
    const copy = new ArrayBuffer(chunk.byteLength);
    new Uint8Array(copy).set(chunk);
    return copy;
  });
  return new Blob(blobParts, { type: contentType });
}

export interface SaveAttachmentResult {
  ok: boolean;
  fileName: string;
  target: 'android' | 'browser';
  error?: string;
}

/**
 * Mengunduh / menyimpan foto atau berkas lampiran (.zip, dokumen) ke penyimpanan perangkat pengguna.
 */
export async function saveAttachmentToDevice(
  attachment: Pick<MessageAttachment, 'dataUrl' | 'downloadUrl' | 'fileName' | 'mimeType'> & {
    kind?: MessageAttachment['kind'];
  },
  options?: { onProgress?: (percent: number) => void }
): Promise<SaveAttachmentResult> {
  const resolvedName = resolveDownloadFileName(attachment.fileName, attachment.mimeType);
  const source = (attachment.downloadUrl || attachment.dataUrl || '').trim();
  if (!source) {
    return {
      ok: false,
      fileName: resolvedName,
      target: 'browser',
      error: 'Sumber media tidak tersedia.',
    };
  }

  try {
    let blob: Blob;
    let resolvedMime =
      normalizeAttachmentMimeType(attachment.mimeType, attachment.fileName) ||
      (attachment.kind === 'file' ? 'application/zip' : 'image/jpeg');
    let base64Payload: string | null = null;

    if (source.startsWith('data:')) {
      options?.onProgress?.(35);
      const decoded = decodeDataUrlToBinary(source);
      resolvedMime =
        normalizeAttachmentMimeType(decoded.mimeType, attachment.fileName) || resolvedMime;
      base64Payload = decoded.base64;
      const buffer = new ArrayBuffer(decoded.bytes.byteLength);
      new Uint8Array(buffer).set(decoded.bytes);
      blob = new Blob([buffer], { type: resolvedMime });
      options?.onProgress?.(100);
    } else if (source.startsWith('https://')) {
      const response = await fetch(source);
      if (!response.ok) {
        throw new Error('Gagal mengunduh berkas dari server.');
      }
      blob = await readResponseBlobWithProgress(response, resolvedMime, options?.onProgress);
      if (blob.type && blob.type !== 'application/octet-stream') {
        resolvedMime = normalizeAttachmentMimeType(blob.type, attachment.fileName) || resolvedMime;
      }
    } else {
      throw new Error('Sumber unduhan berkas tidak valid.');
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

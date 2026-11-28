import type { MessageAttachment } from '../types/messaging';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export const MAX_RAW_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB sebelum kompresi
export const MAX_COMPRESSED_ATTACHMENT_BYTES = 480 * 1024; // Batas aman <= 500 KB
export const MAX_IMAGE_DIMENSION = 1280;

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
  sizeBytes: number
): { valid: boolean; error?: string } {
  const normalizedMime = mimeType.toLowerCase().trim();
  if (!normalizedMime.startsWith('image/')) {
    return {
      valid: false,
      error: 'Format berkas tidak didukung. Pilih file gambar (JPG, PNG, WebP, atau GIF).',
    };
  }
  if (
    !ALLOWED_IMAGE_MIME_TYPES.includes(
      normalizedMime as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
    )
  ) {
    return {
      valid: false,
      error: 'Gunakan gambar berformat JPG, PNG, WebP, atau GIF.',
    };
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
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca berkas gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Berkas gambar tidak dapat dibaca.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gambar rusak atau tidak dapat diproses.'));
    img.src = src;
  });
}

/**
 * Memvalidasi dan mengompres gambar di browser agar tetap ringan untuk localStorage
 * serta pengiriman WebSocket (target <= 480 KB).
 */
export async function prepareImageAttachment(
  file: File,
  options?: { dataSaverMode?: boolean }
): Promise<MessageAttachment> {
  const metaCheck = validateAttachmentFileMeta(file.type, file.size);
  if (!metaCheck.valid) {
    throw new Error(metaCheck.error ?? 'Berkas gambar tidak valid.');
  }

  const safeName = (file.name || 'lampiran.jpg').trim().slice(0, 120);
  const maxBytes = options?.dataSaverMode ? 220 * 1024 : MAX_COMPRESSED_ATTACHMENT_BYTES;
  const maxDimension = options?.dataSaverMode ? 800 : MAX_IMAGE_DIMENSION;

  // Jika GIF berukuran ringan, pertahankan langsung agar animasi tidak hilang.
  if (file.type.toLowerCase() === 'image/gif' && file.size <= maxBytes) {
    const dataUrl = await readFileAsDataUrl(file);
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

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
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
      file.type.toLowerCase() === 'image/png'
        ? ['image/webp', 'image/jpeg']
        : ['image/jpeg'];
    const qualities = [0.84, 0.72, 0.58, 0.44];

    for (let pass = 0; pass < 3; pass += 1) {
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      for (const outMime of mimeCandidates) {
        for (const quality of qualities) {
          const candidateUrl = canvas.toDataURL(outMime, quality);
          if (!candidateUrl.startsWith(`data:${outMime}`)) continue;
          const bytes = estimateDataUrlBytes(candidateUrl);
          if (bytes <= maxBytes) {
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

      scale *= 0.72;
      targetW = Math.max(240, Math.round(naturalW * scale));
      targetH = Math.max(240, Math.round(naturalH * scale));
    }

    throw new Error(
      'Ukuran gambar tetap melebihi batas aman 500 KB setelah kompresi. Pilih gambar yang lebih ringkas.'
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

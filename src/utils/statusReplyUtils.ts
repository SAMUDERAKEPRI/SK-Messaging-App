import type {
  ChatMessage,
  MessageStatusReply,
  StatusMediaType,
  UserStatusItem,
} from '../types/messaging';

const LEGACY_STATUS_REPLY_RE =
  /^\[(Membalas Status|Replied to Status):\s*"([^"]*)"\]\s*([\s\S]*)$/i;

export interface ParsedStatusReplyDisplay {
  quotedStatus: MessageStatusReply;
  bodyText: string;
  isLegacyFallback: boolean;
}

function inferLegacyStatusType(summary: string): StatusMediaType {
  const lower = summary.trim().toLowerCase();
  if (lower === 'video status' || lower === 'status video') return 'video';
  if (lower === 'photo status' || lower === 'status foto') return 'image';
  return 'text';
}

/**
 * Mengambil metadata balasan status dari field terstruktur `message.statusReply`
 * atau melakukan fallback parsing untuk pesan lama berformat `[Replied to Status: "..."]`.
 */
export function parseStatusReplyMessage(
  message: Pick<ChatMessage, 'text' | 'statusReply'>,
  fallbackAuthorName: string
): ParsedStatusReplyDisplay | null {
  const trimmedText = (message.text ?? '').trim();
  const legacyMatch = trimmedText.match(LEGACY_STATUS_REPLY_RE);

  if (message.statusReply) {
    const cleanBody = legacyMatch ? legacyMatch[3].trim() : message.text;
    return {
      quotedStatus: {
        ...message.statusReply,
        authorName: message.statusReply.authorName || fallbackAuthorName,
      },
      bodyText: cleanBody,
      isLegacyFallback: false,
    };
  }

  if (!legacyMatch) {
    return null;
  }

  const summary = legacyMatch[2].trim();
  const replyBody = legacyMatch[3].trim();

  return {
    quotedStatus: {
      statusId: '',
      statusType: inferLegacyStatusType(summary),
      ...(summary ? { text: summary } : {}),
      authorName: fallbackAuthorName,
    },
    bodyText: replyBody,
    isLegacyFallback: true,
  };
}

/**
 * Menghapus prefix `[Membalas Status: "..."]` jika ada, untuk pratinjau daftar obrolan.
 */
export function extractStatusReplyBodyText(rawText: string): string {
  const match = rawText.trim().match(LEGACY_STATUS_REPLY_RE);
  if (!match) return rawText.trim();
  return match[3].trim();
}

/**
 * Mendeteksi apakah teks hanya berisi 1 emoji tunggal (mis. ❤️, 😂, 👍🏽)
 * agar bisa ditampilkan dengan ukuran lebih besar dan elegan di bubble chat.
 */
export function isSingleEmojiText(rawText: string): boolean {
  const trimmed = rawText.trim();
  if (!trimmed || trimmed.length > 24 || /\s|[a-zA-Z0-9]/.test(trimmed)) {
    return false;
  }

  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    try {
      const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
      const segments = Array.from(segmenter.segment(trimmed), (s) => s.segment);
      if (segments.length !== 1) return false;
      return /\p{Extended_Pictographic}/u.test(segments[0]);
    } catch {
      // Lanjutkan ke fallback regex di bawah.
    }
  }

  return /^\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*$/u.test(
    trimmed
  );
}

const MAX_STATUS_REPLY_MEDIA_URL_LENGTH = 260_000;

function downscaleImageToThumbnail(dataUrl: string): Promise<string | undefined> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(
      dataUrl.length <= MAX_STATUS_REPLY_MEDIA_URL_LENGTH ? dataUrl : undefined
    );
  }

  return new Promise((resolve) => {
    const img = new Image();
    const timer = window.setTimeout(() => {
      resolve(dataUrl.length <= MAX_STATUS_REPLY_MEDIA_URL_LENGTH ? dataUrl : undefined);
    }, 1000);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(
            dataUrl.length <= MAX_STATUS_REPLY_MEDIA_URL_LENGTH ? dataUrl : undefined
          );
          return;
        }
        const scale = Math.max(size / img.width, size / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        const dx = (size - drawW) / 2;
        const dy = (size - drawH) / 2;
        ctx.drawImage(img, dx, dy, drawW, drawH);
        const jpeg = canvas.toDataURL('image/jpeg', 0.72);
        resolve(jpeg.length <= MAX_STATUS_REPLY_MEDIA_URL_LENGTH ? jpeg : undefined);
      } catch {
        resolve(
          dataUrl.length <= MAX_STATUS_REPLY_MEDIA_URL_LENGTH ? dataUrl : undefined
        );
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(undefined);
    };

    img.src = dataUrl;
  });
}

function captureVideoFrameThumbnail(videoUrl: string): Promise<string | undefined> {
  if (typeof document === 'undefined') {
    return Promise.resolve(undefined);
  }

  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    let settled = false;
    const finish = (result: string | undefined) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.removeAttribute('src');
      video.load();
      resolve(result);
    };

    const timer = window.setTimeout(() => finish(undefined), 1200);

    video.onloadeddata = () => {
      try {
        const size = 128;
        const w = video.videoWidth || size;
        const h = video.videoHeight || size;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(undefined);
          return;
        }
        const scale = Math.max(size / w, size / h);
        const drawW = w * scale;
        const drawH = h * scale;
        ctx.drawImage(video, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
        const jpeg = canvas.toDataURL('image/jpeg', 0.7);
        finish(jpeg.length <= MAX_STATUS_REPLY_MEDIA_URL_LENGTH ? jpeg : undefined);
      } catch {
        finish(undefined);
      }
    };

    video.onerror = () => finish(undefined);
    video.src = videoUrl;
  });
}

export async function buildStructuredStatusReply(
  item: UserStatusItem
): Promise<MessageStatusReply> {
  const snippet = (item.text || item.caption || '').trim().slice(0, 240);
  let mediaUrl: string | undefined;

  if (item.mediaType === 'image' && item.mediaDataUrl) {
    if (/^https?:\/\//i.test(item.mediaDataUrl)) {
      mediaUrl = item.mediaDataUrl.slice(0, 1024);
    } else if (/^data:image\//i.test(item.mediaDataUrl)) {
      mediaUrl = await downscaleImageToThumbnail(item.mediaDataUrl);
    }
  } else if (item.mediaType === 'video' && item.mediaDataUrl) {
    mediaUrl = await captureVideoFrameThumbnail(item.mediaDataUrl);
  }

  return {
    statusId: item.id,
    statusType: item.mediaType,
    ...(snippet ? { text: snippet } : {}),
    ...(mediaUrl ? { mediaUrl } : {}),
    ...(item.bgStyle ? { bgColor: item.bgStyle.slice(0, 64) } : {}),
    authorName: item.authorName.trim().slice(0, 80) || 'SMessaging',
  };
}

const activeStatusRegistry = new Map<string, UserStatusItem>();

export function rememberActiveStatusItem(item: UserStatusItem): void {
  if (!item.id) return;
  if (item.expiresAt <= Date.now()) {
    activeStatusRegistry.delete(item.id);
    return;
  }
  if (activeStatusRegistry.size >= 120) {
    const oldest = activeStatusRegistry.keys().next().value;
    if (oldest) activeStatusRegistry.delete(oldest);
  }
  activeStatusRegistry.set(item.id, item);
}

export function findRememberedActiveStatus(statusId: string): UserStatusItem | null {
  if (!statusId) return null;
  const item = activeStatusRegistry.get(statusId);
  if (!item) return null;
  if (item.expiresAt <= Date.now()) {
    activeStatusRegistry.delete(statusId);
    return null;
  }
  return item;
}

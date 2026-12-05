import { auth, firebaseConfig } from '../lib/firebase';
import type { MessageLinkPreview } from '../types/messaging';
import {
  isBlockedLocalOrPrivateHost,
  isSafeHttpUrl,
} from '../utils/messageText';

const LINK_PREVIEW_STORAGE_KEY = 'smessaging_link_preview_v1';
const MAX_MEMORY_CACHE = 100;
const MAX_STORAGE_CACHE = 60;
const DEFAULT_TIMEOUT_MS = 4500;

const memoryCache = new Map<string, MessageLinkPreview>();
const inFlightRequests = new Map<string, Promise<MessageLinkPreview | null>>();

const KNOWN_SITE_NAMES: Record<string, string> = {
  'samuderakepri.co.id': 'Samudera Kepri',
  'smessaging.web.id': 'SMessaging Portal',
  'app.smessaging.web.id': 'SMessaging Web App',
  'github.com': 'GitHub',
  'youtube.com': 'YouTube',
  'youtu.be': 'YouTube',
  'instagram.com': 'Instagram',
};

function getConfiguredPreviewEndpoint(): string {
  try {
    const custom = import.meta.env.VITE_LINK_PREVIEW_ENDPOINT;
    if (typeof custom === 'string' && custom.trim()) {
      return custom.trim();
    }
  } catch {
    // Abaikan jika import.meta.env tidak tersedia pada environment test Node.
  }
  const projectId = firebaseConfig.projectId || 'com-samuderakepri';
  return `https://asia-southeast1-${projectId}.cloudfunctions.net/fetchLinkPreview`;
}

export function normalizePreviewUrlKey(rawUrl: string): string | null {
  if (!isSafeHttpUrl(rawUrl)) return null;
  try {
    const parsed = new URL(rawUrl);
    if (isBlockedLocalOrPrivateHost(parsed.hostname)) return null;
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return null;
  }
}

function formatReadableSlugTitle(parsed: URL): string {
  const segments = parsed.pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  // Cari segmen non-numerik terpanjang (umumnya slug artikel berita seperti ".../berita-kepri-hari-ini")
  let bestSlug = '';
  for (let i = segments.length - 1; i >= 0; i -= 1) {
    const seg = decodeURIComponentSafe(segments[i]).replace(/\.[a-z0-9]{2,5}$/i, '');
    if (/^\d+$/.test(seg)) continue;
    if (seg.length > bestSlug.length) {
      bestSlug = seg;
    }
  }

  if (bestSlug.length >= 4) {
    const words = bestSlug
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .filter(Boolean)
      .slice(0, 14);
    if (words.length > 0) {
      return words
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ')
        .slice(0, 160);
    }
  }

  const host = parsed.hostname.replace(/^www\./i, '');
  return KNOWN_SITE_NAMES[host] || host;
}

function decodeURIComponentSafe(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function buildFallbackLinkPreview(rawUrl: string): MessageLinkPreview | null {
  const normalizedUrl = normalizePreviewUrlKey(rawUrl);
  if (!normalizedUrl) return null;

  try {
    const parsed = new URL(normalizedUrl);
    const domain = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    const siteName = KNOWN_SITE_NAMES[domain] || domain;
    const title = formatReadableSlugTitle(parsed);
    const hasPath = parsed.pathname && parsed.pathname !== '/';

    return {
      url: normalizedUrl,
      domain,
      title,
      description: hasPath
        ? `Tautan dari ${domain}${parsed.pathname.length > 1 ? ' · Ketuk untuk membuka halaman' : ''}`
        : `Situs web resmi ${domain}`,
      siteName,
      status: 'fallback',
    };
  } catch {
    return null;
  }
}

function sanitizeResolvedPreview(
  raw: unknown,
  fallbackUrl: string
): MessageLinkPreview | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const url =
    typeof record.url === 'string' && normalizePreviewUrlKey(record.url)
      ? normalizePreviewUrlKey(record.url)!
      : fallbackUrl;

  let domain = '';
  try {
    domain = new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return null;
  }

  const rawTitle = typeof record.title === 'string' ? record.title.trim() : '';
  const fallback = buildFallbackLinkPreview(url);
  const title = (rawTitle || fallback?.title || domain).slice(0, 240);
  const description =
    typeof record.description === 'string' && record.description.trim()
      ? record.description.trim().slice(0, 400)
      : fallback?.description;

  let imageUrl: string | undefined;
  if (typeof record.imageUrl === 'string' && record.imageUrl.trim()) {
    const candidate = record.imageUrl.trim();
    if (isSafeHttpUrl(candidate)) {
      try {
        const imgParsed = new URL(candidate);
        if (!isBlockedLocalOrPrivateHost(imgParsed.hostname)) {
          imageUrl = imgParsed.toString().slice(0, 1024);
        }
      } catch {
        imageUrl = undefined;
      }
    }
  }

  const siteName =
    typeof record.siteName === 'string' && record.siteName.trim()
      ? record.siteName.trim().slice(0, 120)
      : fallback?.siteName || domain;

  return {
    url,
    domain,
    title,
    ...(description ? { description } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    ...(siteName ? { siteName } : {}),
    status: imageUrl || rawTitle ? 'ready' : 'fallback',
  };
}

function readPersistedCache(): Record<string, MessageLinkPreview> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(LINK_PREVIEW_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, MessageLinkPreview>;
  } catch {
    return {};
  }
}

function writePersistedCacheEntry(key: string, preview: MessageLinkPreview): void {
  if (memoryCache.size >= MAX_MEMORY_CACHE) {
    const firstKey = memoryCache.keys().next().value;
    if (firstKey) memoryCache.delete(firstKey);
  }
  memoryCache.set(key, preview);

  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const current = readPersistedCache();
    current[key] = preview;
    const keys = Object.keys(current);
    if (keys.length > MAX_STORAGE_CACHE) {
      const dropCount = keys.length - MAX_STORAGE_CACHE;
      for (let i = 0; i < dropCount; i += 1) {
        delete current[keys[i]];
      }
    }
    window.localStorage.setItem(LINK_PREVIEW_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Abaikan kuota localStorage penuh.
  }
}

export function getCachedLinkPreview(rawUrl: string): MessageLinkPreview | null {
  const key = normalizePreviewUrlKey(rawUrl);
  if (!key) return null;

  const inMem = memoryCache.get(key);
  if (inMem) return inMem;

  const stored = readPersistedCache()[key];
  if (stored) {
    const sanitized = sanitizeResolvedPreview(stored, key);
    if (sanitized) {
      memoryCache.set(key, sanitized);
      return sanitized;
    }
  }
  return null;
}

export async function resolveLinkPreview(
  rawUrl: string,
  options?: { signal?: AbortSignal; timeoutMs?: number }
): Promise<MessageLinkPreview | null> {
  const key = normalizePreviewUrlKey(rawUrl);
  if (!key) return null;

  const cached = getCachedLinkPreview(key);
  if (cached && cached.status === 'ready') {
    return cached;
  }

  const existingPromise = inFlightRequests.get(key);
  if (existingPromise) {
    return existingPromise;
  }

  const requestPromise = (async (): Promise<MessageLinkPreview | null> => {
    const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const controller = new AbortController();
    const timer =
      typeof window !== 'undefined'
        ? window.setTimeout(() => controller.abort(), timeoutMs)
        : setTimeout(() => controller.abort(), timeoutMs);

    const onCallerAbort = () => controller.abort();
    options?.signal?.addEventListener('abort', onCallerAbort, { once: true });

    try {
      const endpoint = getConfiguredPreviewEndpoint();
      const headers: Record<string, string> = {
        Accept: 'application/json',
      };

      // Kirim ID token hanya ke endpoint Cloud Function SMessaging tepercaya bila pengguna sudah masuk.
      if (
        endpoint.includes('.cloudfunctions.net/') &&
        auth?.currentUser
      ) {
        try {
          const token = await auth.currentUser.getIdToken();
          if (token) {
            headers.Authorization = `Bearer ${token}`;
          }
        } catch {
          // Lanjutkan tanpa token jika gagal mengambil ID token.
        }
      }

      const targetEndpoint = `${endpoint}?url=${encodeURIComponent(key)}`;
      const response = await fetch(targetEndpoint, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });

      if (response.ok) {
        const json = (await response.json()) as unknown;
        const sanitized = sanitizeResolvedPreview(json, key);
        if (sanitized) {
          writePersistedCacheEntry(key, sanitized);
          return sanitized;
        }
      }
    } catch {
      // Jangan lempar error agar tampilan chat tetap bersih meski preview gagal/timeout.
    } finally {
      if (typeof window !== 'undefined') {
        window.clearTimeout(timer);
      } else {
        clearTimeout(timer);
      }
      options?.signal?.removeEventListener('abort', onCallerAbort);
      inFlightRequests.delete(key);
    }

    const fallback = cached ?? buildFallbackLinkPreview(key);
    if (fallback) {
      writePersistedCacheEntry(key, fallback);
    }
    return fallback;
  })();

  inFlightRequests.set(key, requestPromise);
  return requestPromise;
}

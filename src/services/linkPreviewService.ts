import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { auth } from '../lib/firebase';
import type { MessageLinkPreview } from '../types/messaging';
import {
  isBlockedLocalOrPrivateHost,
  isSafeHttpUrl,
} from '../utils/messageText';

const LINK_PREVIEW_STORAGE_KEY = 'smessaging_link_preview_v1';
const MAX_MEMORY_CACHE = 100;
const MAX_STORAGE_CACHE = 60;
const DEFAULT_TIMEOUT_MS = 6500;
const MAX_HTML_SCAN_BYTES = 260_000;

const memoryCache = new Map<string, MessageLinkPreview>();
const inFlightRequests = new Map<string, Promise<MessageLinkPreview | null>>();

const KNOWN_SITE_NAMES: Record<string, string> = {
  'samuderakepri.co.id': 'Samudera Kepri',
  'samuderakepri.net': 'Samudera Kepri',
  'smessaging.web.id': 'SMessaging Portal',
  'app.smessaging.web.id': 'SMessaging Web App',
  'github.com': 'GitHub',
  'youtube.com': 'YouTube',
  'm.youtube.com': 'YouTube',
  'youtu.be': 'YouTube',
  'instagram.com': 'Instagram',
};

const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
  bull: '•',
  copy: '©',
  reg: '®',
};

function getExplicitPreviewEndpoint(): string | null {
  try {
    const custom = import.meta.env.VITE_LINK_PREVIEW_ENDPOINT;
    if (typeof custom === 'string' && custom.trim()) {
      return custom.trim();
    }
  } catch {
    // Abaikan jika import.meta.env tidak tersedia pada environment test Node.
  }
  return null;
}

export function normalizePreviewUrlKey(rawUrl: string): string | null {
  if (!isSafeHttpUrl(rawUrl)) return null;
  try {
    const parsed = new URL(rawUrl);
    if (isBlockedLocalOrPrivateHost(parsed.hostname)) return null;
    parsed.hash = '';
    const normalized = parsed.toString();
    if (normalized.length < 8 || normalized.length > 1024) return null;
    return normalized;
  } catch {
    return null;
  }
}

function decodeURIComponentSafe(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  return input.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (full, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      if (!Number.isNaN(code) && code > 0 && code <= 0x10ffff) {
        try {
          return String.fromCodePoint(code);
        } catch {
          return full;
        }
      }
      return full;
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      if (!Number.isNaN(code) && code > 0 && code <= 0x10ffff) {
        try {
          return String.fromCodePoint(code);
        } catch {
          return full;
        }
      }
      return full;
    }
    return NAMED_HTML_ENTITIES[entity.toLowerCase()] ?? full;
  });
}

function stripHtmlAndDecode(rawHtml: string): string {
  if (!rawHtml) return '';
  const withoutTags = rawHtml
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  return decodeHtmlEntities(withoutTags)
    .replace(/\[\s*(?:…|\.\.\.)\s*\]/g, '…')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveSafeHttpImageUrl(
  rawImageUrl: unknown,
  basePageUrl: string
): string | undefined {
  if (typeof rawImageUrl !== 'string') return undefined;
  const trimmed = decodeHtmlEntities(rawImageUrl).trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return undefined;
  }

  try {
    const resolved = new URL(trimmed, basePageUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return undefined;
    }
    if (isBlockedLocalOrPrivateHost(resolved.hostname)) {
      return undefined;
    }
    const finalUrl = resolved.toString();
    if (finalUrl.length < 8 || finalUrl.length > 1024) {
      return undefined;
    }
    return finalUrl;
  } catch {
    return undefined;
  }
}

function formatReadableSlugTitle(parsed: URL): string {
  const segments = parsed.pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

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

export function buildFallbackLinkPreview(rawUrl: string): MessageLinkPreview | null {
  const normalizedUrl = normalizePreviewUrlKey(rawUrl);
  if (!normalizedUrl) return null;

  try {
    const parsed = new URL(normalizedUrl);
    const domain = parsed.hostname.replace(/^www\./i, '').toLowerCase().slice(0, 255);
    const siteName = (KNOWN_SITE_NAMES[domain] || domain).slice(0, 120);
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
      : normalizePreviewUrlKey(fallbackUrl);

  if (!url) return null;

  let domain = '';
  try {
    domain = new URL(url).hostname.replace(/^www\./i, '').toLowerCase().slice(0, 255);
  } catch {
    return null;
  }

  const rawTitle =
    typeof record.title === 'string'
      ? decodeHtmlEntities(record.title).replace(/\s+/g, ' ').trim()
      : '';
  const fallback = buildFallbackLinkPreview(url);
  const title = (rawTitle || fallback?.title || domain).slice(0, 240);

  const rawDesc =
    typeof record.description === 'string'
      ? decodeHtmlEntities(record.description).replace(/\s+/g, ' ').trim()
      : '';
  const description = rawDesc ? rawDesc.slice(0, 400) : fallback?.description;

  const imageUrl = resolveSafeHttpImageUrl(record.imageUrl, url);

  const rawSiteName =
    typeof record.siteName === 'string'
      ? decodeHtmlEntities(record.siteName).replace(/\s+/g, ' ').trim()
      : '';
  const siteName = (rawSiteName || fallback?.siteName || domain).slice(0, 120);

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

export function isSamuderaKepriHostname(hostname: string): boolean {
  const clean = hostname.trim().toLowerCase();
  return /^(?:[a-z0-9-]+\.)?samuderakepri\.(?:co\.id|net)$/.test(clean);
}

export function extractWordPressSlug(parsedUrl: URL): string | null {
  const segments = parsedUrl.pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length === 0) return null;

  const first = segments[0].toLowerCase();
  if (
    first === 'wp-admin' ||
    first === 'wp-content' ||
    first === 'wp-includes' ||
    first === 'wp-json' ||
    first === 'category' ||
    first === 'tag' ||
    first === 'author' ||
    first === 'search'
  ) {
    return null;
  }

  const rawLast = decodeURIComponentSafe(segments[segments.length - 1]).replace(
    /\.(?:html?|php)$/i,
    ''
  );
  if (!rawLast || /^\d+$/.test(rawLast)) {
    return null;
  }
  return rawLast;
}

export function parseWordPressPostPreview(
  payload: unknown,
  pageUrl: string
): MessageLinkPreview | null {
  const post = Array.isArray(payload) ? payload[0] : payload;
  if (!post || typeof post !== 'object') return null;

  const record = post as Record<string, unknown>;
  const titleObj = record.title as Record<string, unknown> | undefined;
  const excerptObj = record.excerpt as Record<string, unknown> | undefined;
  const embedded = record._embedded as Record<string, unknown> | undefined;

  const title =
    typeof titleObj?.rendered === 'string' ? stripHtmlAndDecode(titleObj.rendered) : '';
  const description =
    typeof excerptObj?.rendered === 'string'
      ? stripHtmlAndDecode(excerptObj.rendered)
      : '';

  let rawImage: unknown;
  const mediaList = embedded?.['wp:featuredmedia'];
  if (Array.isArray(mediaList) && mediaList.length > 0 && mediaList[0] && typeof mediaList[0] === 'object') {
    const media = mediaList[0] as Record<string, unknown>;
    const mediaDetails = media.media_details as Record<string, unknown> | undefined;
    const sizes = mediaDetails?.sizes as Record<string, Record<string, unknown>> | undefined;
    rawImage =
      sizes?.large?.source_url ??
      sizes?.medium_large?.source_url ??
      sizes?.full?.source_url ??
      media.source_url ??
      sizes?.medium?.source_url;
  }

  if (!title && !rawImage) return null;

  return sanitizeResolvedPreview(
    {
      url: pageUrl,
      title,
      description,
      imageUrl: rawImage,
      siteName: 'Samudera Kepri',
    },
    pageUrl
  );
}

export function parseOpenGraphFromHtml(
  rawHtml: string,
  pageUrl: string
): MessageLinkPreview | null {
  if (!rawHtml || typeof rawHtml !== 'string') return null;

  const headEnd = rawHtml.search(/<\/head>/i);
  const scanSlice =
    headEnd > 0
      ? rawHtml.slice(0, Math.min(headEnd + 512, MAX_HTML_SCAN_BYTES))
      : rawHtml.slice(0, MAX_HTML_SCAN_BYTES);

  const metaValues = new Map<string, string>();
  const metaTagRe = /<meta\b[^>]*>/gi;
  const attrRe = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;

  let metaMatch: RegExpExecArray | null;
  while ((metaMatch = metaTagRe.exec(scanSlice)) !== null) {
    const tag = metaMatch[0];
    let keyName = '';
    let content = '';
    attrRe.lastIndex = 0;
    let attrMatch: RegExpExecArray | null;
    while ((attrMatch = attrRe.exec(tag)) !== null) {
      const attrName = attrMatch[1].toLowerCase();
      const attrValue = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '';
      if (attrName === 'property' || attrName === 'name' || attrName === 'itemprop') {
        if (!keyName) keyName = attrValue.trim().toLowerCase();
      } else if (attrName === 'content') {
        content = attrValue;
      }
    }
    if (keyName && content && !metaValues.has(keyName)) {
      metaValues.set(keyName, decodeHtmlEntities(content).trim());
    }
  }

  let htmlTitle = '';
  const titleMatch = scanSlice.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch?.[1]) {
    htmlTitle = stripHtmlAndDecode(titleMatch[1]);
  }

  const title =
    metaValues.get('og:title') ||
    metaValues.get('twitter:title') ||
    htmlTitle ||
    '';

  const description =
    metaValues.get('og:description') ||
    metaValues.get('twitter:description') ||
    metaValues.get('description') ||
    '';

  const rawImage =
    metaValues.get('og:image:secure_url') ||
    metaValues.get('og:image:url') ||
    metaValues.get('og:image') ||
    metaValues.get('twitter:image:src') ||
    metaValues.get('twitter:image') ||
    metaValues.get('image') ||
    '';

  const siteName =
    metaValues.get('og:site_name') ||
    metaValues.get('application-name') ||
    '';

  const resolvedImage = resolveSafeHttpImageUrl(rawImage, pageUrl);
  if (!title && !resolvedImage && !description) {
    return null;
  }

  return sanitizeResolvedPreview(
    {
      url: pageUrl,
      title,
      description,
      imageUrl: resolvedImage,
      siteName,
    },
    pageUrl
  );
}

export function extractYouTubeVideoId(parsedUrl: URL): string | null {
  const host = parsedUrl.hostname.replace(/^www\./i, '').toLowerCase();
  if (host === 'youtu.be') {
    const id = parsedUrl.pathname.split('/').filter(Boolean)[0];
    return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
  }
  if (host === 'youtube.com' || host === 'm.youtube.com') {
    const vParam = parsedUrl.searchParams.get('v');
    if (vParam && /^[a-zA-Z0-9_-]{6,20}$/.test(vParam)) {
      return vParam;
    }
    const parts = parsedUrl.pathname.split('/').filter(Boolean);
    if (
      parts.length >= 2 &&
      (parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'embed')
    ) {
      const id = parts[1];
      return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
    }
  }
  return null;
}

export function parseNoembedPreview(
  payload: unknown,
  pageUrl: string
): MessageLinkPreview | null {
  if (!payload || typeof payload !== 'object') return null;
  const record = payload as Record<string, unknown>;
  if (typeof record.error === 'string' && record.error) return null;

  const title = typeof record.title === 'string' ? record.title.trim() : '';
  const author = typeof record.author_name === 'string' ? record.author_name.trim() : '';
  const provider =
    typeof record.provider_name === 'string' ? record.provider_name.trim() : 'YouTube';

  let parsedUrl: URL | null = null;
  try {
    parsedUrl = new URL(pageUrl);
  } catch {
    parsedUrl = null;
  }
  const ytId = parsedUrl ? extractYouTubeVideoId(parsedUrl) : null;
  const fallbackThumb = ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : undefined;
  const rawThumb =
    typeof record.thumbnail_url === 'string' && record.thumbnail_url.trim()
      ? record.thumbnail_url.trim()
      : fallbackThumb;

  if (!title && !rawThumb) return null;

  return sanitizeResolvedPreview(
    {
      url: pageUrl,
      title,
      description: author ? `${author} · ${provider}` : provider,
      imageUrl: rawThumb,
      siteName: provider,
    },
    pageUrl
  );
}

export function parseMicrolinkPreview(
  payload: unknown,
  pageUrl: string
): MessageLinkPreview | null {
  if (!payload || typeof payload !== 'object') return null;
  const root = payload as Record<string, unknown>;
  if (root.status !== 'success' || !root.data || typeof root.data !== 'object') {
    return null;
  }
  const data = root.data as Record<string, unknown>;
  const imageObj =
    data.image && typeof data.image === 'object'
      ? (data.image as Record<string, unknown>)
      : undefined;
  const logoObj =
    data.logo && typeof data.logo === 'object'
      ? (data.logo as Record<string, unknown>)
      : undefined;

  const rawImage =
    typeof imageObj?.url === 'string' && imageObj.url.trim()
      ? imageObj.url.trim()
      : typeof logoObj?.url === 'string' &&
          logoObj.url.trim() &&
          !/\.ico(?:$|\?)/i.test(logoObj.url)
        ? logoObj.url.trim()
        : undefined;

  const title = typeof data.title === 'string' ? data.title.trim() : '';
  const description = typeof data.description === 'string' ? data.description.trim() : '';
  const siteName = typeof data.publisher === 'string' ? data.publisher.trim() : '';

  if (!title && !rawImage && !description) return null;

  return sanitizeResolvedPreview(
    {
      url: pageUrl,
      title,
      description,
      imageUrl: rawImage,
      siteName,
    },
    pageUrl
  );
}

function mergePreviews(
  primary: MessageLinkPreview | null,
  secondary: MessageLinkPreview | null
): MessageLinkPreview | null {
  if (!primary) return secondary;
  if (!secondary) return primary;

  const imageUrl = primary.imageUrl || secondary.imageUrl;
  const title =
    primary.status === 'ready' ? primary.title : secondary.title || primary.title;
  const description =
    primary.status === 'ready' && primary.description
      ? primary.description
      : secondary.description || primary.description;
  const siteName = primary.siteName || secondary.siteName;

  return {
    url: primary.url,
    domain: primary.domain,
    title,
    ...(description ? { description } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    ...(siteName ? { siteName } : {}),
    status: primary.status === 'ready' || secondary.status === 'ready' ? 'ready' : 'fallback',
  };
}

function isNativeCapacitor(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

async function fetchJsonSmart(
  url: string,
  signal: AbortSignal,
  timeoutMs: number
): Promise<unknown | null> {
  if (signal.aborted) return null;

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (response.ok) {
      return (await response.json()) as unknown;
    }
  } catch {
    // WebView atau endpoint tanpa header CORS bisa gagal di fetch standar; coba CapacitorHttp di APK.
  }

  if (!signal.aborted && isNativeCapacitor()) {
    try {
      const res = await CapacitorHttp.get({
        url,
        headers: { Accept: 'application/json' },
        connectTimeout: Math.min(timeoutMs, 4000),
        readTimeout: Math.min(timeoutMs, 4000),
      });
      if (res.status >= 200 && res.status < 300) {
        if (typeof res.data === 'string') {
          return JSON.parse(res.data) as unknown;
        }
        return res.data as unknown;
      }
    } catch {
      // Abaikan error native HTTP.
    }
  }

  return null;
}

async function fetchNativeHtmlSmart(
  url: string,
  signal: AbortSignal,
  timeoutMs: number
): Promise<string | null> {
  if (signal.aborted || !isNativeCapacitor()) return null;

  try {
    const res = await CapacitorHttp.get({
      url,
      responseType: 'text',
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'User-Agent': 'SMessaging/1.1 (+https://smessaging.web.id)',
      },
      connectTimeout: Math.min(timeoutMs, 4500),
      readTimeout: Math.min(timeoutMs, 4500),
    });
    if (res.status >= 200 && res.status < 300 && typeof res.data === 'string') {
      return res.data;
    }
  } catch {
    // Abaikan error native HTML fetch.
  }
  return null;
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

export function clearLinkPreviewMemoryCacheForTesting(): void {
  memoryCache.clear();
  inFlightRequests.clear();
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

    let bestPartial: MessageLinkPreview | null = null;

    try {
      const parsed = new URL(key);

      // 1. WordPress REST API untuk artikel Samudera Kepri (foto berita resolusi tajam + judul + ringkasan)
      if (isSamuderaKepriHostname(parsed.hostname)) {
        const slug = extractWordPressSlug(parsed);
        if (slug) {
          const wpPostEndpoint = `https://${parsed.hostname}/wp-json/wp/v2/posts?slug=${encodeURIComponent(slug)}&_embed`;
          const wpJson = await fetchJsonSmart(wpPostEndpoint, controller.signal, timeoutMs);
          const wpPreview = parseWordPressPostPreview(wpJson, key);
          if (wpPreview) {
            if (wpPreview.imageUrl) {
              writePersistedCacheEntry(key, wpPreview);
              return wpPreview;
            }
            bestPartial = mergePreviews(bestPartial, wpPreview);
          }
        }
      }

      // 2. Di APK Android (Capacitor): ambil HTML langsung via CapacitorHttp (bebas CORS) lalu parse tag OG/Twitter
      if (!controller.signal.aborted && isNativeCapacitor()) {
        const html = await fetchNativeHtmlSmart(key, controller.signal, timeoutMs);
        if (html) {
          const ogPreview = parseOpenGraphFromHtml(html, key);
          if (ogPreview) {
            bestPartial = mergePreviews(bestPartial, ogPreview);
            if (bestPartial?.imageUrl && bestPartial.status === 'ready') {
              writePersistedCacheEntry(key, bestPartial);
              return bestPartial;
            }
          }
        }
      }

      // 3. Fallback cepat untuk YouTube lewat noembed.com (bebas CORS di browser & APK)
      const ytId = extractYouTubeVideoId(parsed);
      if (!controller.signal.aborted && ytId) {
        const noembedUrl = `https://noembed.com/embed?url=${encodeURIComponent(key)}`;
        const noembedJson = await fetchJsonSmart(noembedUrl, controller.signal, timeoutMs);
        const noembedPreview = parseNoembedPreview(noembedJson, key);
        if (noembedPreview) {
          bestPartial = mergePreviews(bestPartial, noembedPreview);
          if (bestPartial?.status === 'ready') {
            writePersistedCacheEntry(key, bestPartial);
            return bestPartial;
          }
        }
      }

      // 4. Fallback Browser bebas CORS via Microlink API publik gratis
      if (!controller.signal.aborted) {
        const microlinkUrl = `https://api.microlink.io/?url=${encodeURIComponent(key)}`;
        const microlinkJson = await fetchJsonSmart(microlinkUrl, controller.signal, timeoutMs);
        const microlinkPreview = parseMicrolinkPreview(microlinkJson, key);
        if (microlinkPreview) {
          bestPartial = mergePreviews(bestPartial, microlinkPreview);
          if (bestPartial?.status === 'ready') {
            writePersistedCacheEntry(key, bestPartial);
            return bestPartial;
          }
        }
      }

      // 4b. Fallback WordPress REST API untuk portal WordPress umum bila Microlink belum memuat foto berita
      if (
        !controller.signal.aborted &&
        !isSamuderaKepriHostname(parsed.hostname) &&
        (!bestPartial || !bestPartial.imageUrl)
      ) {
        const genericWpSlug = extractWordPressSlug(parsed);
        if (genericWpSlug) {
          const genericWpUrl = `https://${parsed.hostname}/wp-json/wp/v2/posts?slug=${encodeURIComponent(genericWpSlug)}&_embed`;
          const genericWpJson = await fetchJsonSmart(
            genericWpUrl,
            controller.signal,
            timeoutMs
          );
          const genericWpPreview = parseWordPressPostPreview(genericWpJson, key);
          if (genericWpPreview) {
            bestPartial = mergePreviews(bestPartial, genericWpPreview);
            if (bestPartial?.imageUrl && bestPartial.status === 'ready') {
              writePersistedCacheEntry(key, bestPartial);
              return bestPartial;
            }
          }
        }
      }

      // 5. Endpoint opsional kustom jika dikonfigurasi lewat environment variable
      const explicitEndpoint = getExplicitPreviewEndpoint();
      if (!controller.signal.aborted && explicitEndpoint) {
        const headers: Record<string, string> = { Accept: 'application/json' };
        if (explicitEndpoint.includes('.cloudfunctions.net/') && auth?.currentUser) {
          try {
            const token = await auth.currentUser.getIdToken();
            if (token) headers.Authorization = `Bearer ${token}`;
          } catch {
            // Lanjutkan tanpa token jika gagal mengambil ID token.
          }
        }
        const response = await fetch(
          `${explicitEndpoint}?url=${encodeURIComponent(key)}`,
          { method: 'GET', headers, signal: controller.signal }
        );
        if (response.ok) {
          const json = (await response.json()) as unknown;
          const sanitized = sanitizeResolvedPreview(json, key);
          if (sanitized) {
            bestPartial = mergePreviews(bestPartial, sanitized);
          }
        }
      }

      if (bestPartial && bestPartial.status === 'ready') {
        writePersistedCacheEntry(key, bestPartial);
        return bestPartial;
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

    const fallback = bestPartial ?? cached ?? buildFallbackLinkPreview(key);
    if (fallback) {
      writePersistedCacheEntry(key, fallback);
    }
    return fallback;
  })();

  inFlightRequests.set(key, requestPromise);
  return requestPromise;
}

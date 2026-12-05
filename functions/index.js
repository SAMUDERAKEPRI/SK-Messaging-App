const dns = require('node:dns').promises;
const net = require('node:net');
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { onRequest } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');

initializeApp();

const DATABASE_ID = 'ai-studio-remixsk-de5d571e-1996-4bb6-975d-6236693b371c';

const ALLOWED_PREVIEW_ORIGINS = new Set([
  'https://app.smessaging.web.id',
  'https://smessaging.web.id',
  'https://www.smessaging.web.id',
  'https://com-samuderakepri.web.app',
  'https://com-samuderakepri.firebaseapp.com',
  'https://smessaging-info.web.app',
  'https://smessaging-info.firebaseapp.com',
  'https://localhost',
  'http://localhost',
  'http://localhost:3000',
  'capacitor://localhost',
]);

function getAppDb() {
  return getFirestore(DATABASE_ID);
}

async function collectTokensForUsers(uids) {
  const db = getAppDb();
  const tokens = [];
  const tokenRefs = [];

  for (const uid of uids) {
    if (!uid) continue;
    const snap = await db.collection('users').doc(uid).collection('pushTokens').get();
    for (const docSnap of snap.docs) {
      const token = docSnap.get('token');
      if (typeof token === 'string' && token.length > 10) {
        tokens.push(token);
        tokenRefs.push(docSnap.ref);
      }
    }
  }
  return { tokens, tokenRefs };
}

async function cleanupInvalidTokens(batchResponse, tokenRefs) {
  if (!batchResponse || !Array.isArray(batchResponse.responses)) return;
  const deletions = [];
  batchResponse.responses.forEach((res, idx) => {
    if (res.success) return;
    const code = res.error?.code || '';
    if (
      code === 'messaging/registration-token-not-registered' ||
      code === 'messaging/invalid-registration-token'
    ) {
      deletions.push(tokenRefs[idx].delete().catch(() => {}));
    }
  });
  await Promise.all(deletions);
}

function isPrivateOrReservedIpv4(ip) {
  const parts = ip.split('.').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateOrReservedIp(ip) {
  const cleanIp = String(ip || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  const version = net.isIP(cleanIp);
  if (version === 4) {
    return isPrivateOrReservedIpv4(cleanIp);
  }
  if (version === 6) {
    if (cleanIp === '::1' || cleanIp === '::') return true;
    if (cleanIp.startsWith('::ffff:')) {
      return isPrivateOrReservedIpv4(cleanIp.slice(7));
    }
    if (
      cleanIp.startsWith('fc') ||
      cleanIp.startsWith('fd') ||
      cleanIp.startsWith('fe8') ||
      cleanIp.startsWith('fe9') ||
      cleanIp.startsWith('fea') ||
      cleanIp.startsWith('feb') ||
      cleanIp.startsWith('ff')
    ) {
      return true;
    }
    return false;
  }
  return true;
}

function isDisallowedHostnameLiteral(hostname) {
  const host = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home.arpa')
  ) {
    return true;
  }
  if (net.isIP(host)) {
    return isPrivateOrReservedIp(host);
  }
  return false;
}

async function validateAndResolvePublicUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || rawUrl.length === 0 || rawUrl.length > 1024) {
    throw new Error('URL tidak valid.');
  }
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Format URL tidak valid.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Hanya protokol http dan https yang diizinkan.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URL dengan kredensial tertanam ditolak.');
  }
  if (isDisallowedHostnameLiteral(parsed.hostname)) {
    throw new Error('Host tujuan tidak diizinkan.');
  }

  if (!net.isIP(parsed.hostname)) {
    const records = await dns.lookup(parsed.hostname, { all: true });
    if (!Array.isArray(records) || records.length === 0) {
      throw new Error('DNS host tidak ditemukan.');
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        throw new Error('Alamat IP tujuan tidak diizinkan.');
      }
    }
  }
  return parsed;
}

async function fetchHtmlWithSafeRedirects(startUrl, timeoutMs = 4500) {
  let currentUrl = startUrl;
  const maxRedirects = 3;

  for (let step = 0; step <= maxRedirects; step += 1) {
    const validated = await validateAndResolvePublicUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(validated.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
          'User-Agent': 'SMessagingLinkPreview/1.0 (+https://smessaging.web.id)',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error('Redirect tanpa lokasi tujuan.');
        }
        currentUrl = new URL(location, validated.toString()).toString();
        continue;
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
        return {
          finalUrl: validated.toString(),
          html: '',
        };
      }

      const reader = response.body?.getReader ? response.body.getReader() : null;
      let html = '';
      if (reader) {
        const decoder = new TextDecoder('utf-8', { fatal: false });
        let receivedBytes = 0;
        const maxBytes = 512 * 1024;
        while (receivedBytes < maxBytes) {
          const { value, done } = await reader.read();
          if (done || !value) break;
          receivedBytes += value.byteLength;
          html += decoder.decode(value, { stream: true });
          if (html.toLowerCase().includes('</head>')) {
            break;
          }
        }
        html += decoder.decode();
        try {
          await reader.cancel();
        } catch {
          // Abaikan pembatalan stream.
        }
      } else {
        html = (await response.text()).slice(0, 512 * 1024);
      }

      return {
        finalUrl: validated.toString(),
        html,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Terlalu banyak pengalihan URL.');
}

function decodeHtmlEntities(input) {
  if (!input) return '';
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number.parseInt(num, 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMetaContent(html, attrNames) {
  const metaTagRe = /<meta\b[^>]*>/gi;
  let match;
  while ((match = metaTagRe.exec(html)) !== null) {
    const tag = match[0];
    const keyMatch = tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i);
    if (!keyMatch) continue;
    const key = keyMatch[1].trim().toLowerCase();
    if (!attrNames.includes(key)) continue;
    const contentMatch = tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i);
    if (contentMatch && contentMatch[1].trim()) {
      return decodeHtmlEntities(contentMatch[1]);
    }
  }
  return '';
}

function extractTitleTag(html) {
  const m = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  return m && m[1] ? decodeHtmlEntities(m[1]) : '';
}

function extractIconHref(html) {
  const linkTagRe = /<link\b[^>]*>/gi;
  let match;
  while ((match = linkTagRe.exec(html)) !== null) {
    const tag = match[0];
    const relMatch = tag.match(/\brel\s*=\s*["']([^"']+)["']/i);
    if (!relMatch) continue;
    const rel = relMatch[1].toLowerCase();
    if (!rel.includes('icon')) continue;
    const hrefMatch = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i);
    if (hrefMatch && hrefMatch[1].trim()) {
      return decodeHtmlEntities(hrefMatch[1]);
    }
  }
  return '';
}

function sanitizeResolvedImageUrl(rawImage, baseUrl) {
  if (!rawImage) return '';
  try {
    const resolved = new URL(rawImage, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return '';
    }
    if (isDisallowedHostnameLiteral(resolved.hostname)) {
      return '';
    }
    return resolved.toString().slice(0, 1024);
  } catch {
    return '';
  }
}

exports.fetchLinkPreview = onRequest(
  {
    region: 'asia-southeast1',
    timeoutSeconds: 10,
    memory: '256MiB',
  },
  async (req, res) => {
    const origin = req.headers.origin;
    if (origin && ALLOWED_PREVIEW_ORIGINS.has(origin)) {
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Vary', 'Origin');
    }
    res.set('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept');
    res.set('Cache-Control', 'public, max-age=300');

    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }

    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Metode tidak didukung.' });
      return;
    }

    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Parameter url wajib diisi.' });
      return;
    }

    try {
      const { finalUrl, html } = await fetchHtmlWithSafeRedirects(rawUrl, 4500);
      const parsedFinal = new URL(finalUrl);
      const domain = parsedFinal.hostname.replace(/^www\./i, '').toLowerCase();

      const title = (
        extractMetaContent(html, ['og:title', 'twitter:title']) ||
        extractTitleTag(html) ||
        domain
      ).slice(0, 240);

      const description = extractMetaContent(html, [
        'og:description',
        'twitter:description',
        'description',
      ]).slice(0, 400);

      const rawImage =
        extractMetaContent(html, ['og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src']) ||
        extractIconHref(html);
      const imageUrl = sanitizeResolvedImageUrl(rawImage, finalUrl);

      const siteName = (
        extractMetaContent(html, ['og:site_name', 'application-name']) || domain
      ).slice(0, 120);

      res.status(200).json({
        url: finalUrl,
        domain,
        title,
        ...(description ? { description } : {}),
        ...(imageUrl ? { imageUrl } : {}),
        siteName,
        status: 'ready',
      });
    } catch {
      res.status(422).json({ error: 'Pratinjau tautan tidak tersedia.' });
    }
  }
);

exports.notifyOnNewMessage = onDocumentCreated(
  {
    document: 'chats/{chatId}/messages/{messageId}',
    database: DATABASE_ID,
    region: 'asia-southeast1',
  },
  async (event) => {
    const data = event.data?.data();
    if (!data) return;

    const senderId = String(data.senderId || '');
    const senderName = String(data.senderName || 'Anggota SMessaging');
    const participantIds = Array.isArray(data.participantIds) ? data.participantIds : [];
    const recipients = participantIds.filter((uid) => typeof uid === 'string' && uid !== senderId);
    if (recipients.length === 0) return;

    const { tokens, tokenRefs } = await collectTokensForUsers(recipients);
    if (tokens.length === 0) return;

    const text = typeof data.text === 'string' ? data.text.trim() : '';
    const isFileAttachment = data.attachment && data.attachment.kind === 'file';
    const attName =
      data.attachment && typeof data.attachment.fileName === 'string'
        ? data.attachment.fileName
        : 'Berkas';
    const body = data.attachment
      ? isFileAttachment
        ? text
          ? `Berkas (${attName}): ${text}`
          : `Mengirim berkas: ${attName}`
        : text
          ? `Foto: ${text}`
          : 'Mengirim foto'
      : text || 'Pesan baru';

    const chatId = event.params.chatId;
    const messageId = event.params.messageId;

    const resp = await getMessaging().sendEachForMulticast({
      tokens,
      notification: {
        title: senderName.slice(0, 80),
        body: body.slice(0, 180),
      },
      data: {
        kind: 'message',
        threadId: chatId,
        messageId,
        title: senderName.slice(0, 80),
        body: body.slice(0, 180),
      },
      android: {
        priority: 'high',
        notification: {
          channelId: 'sk_messages_v2',
          sound: 'sk_message',
          visibility: 'PUBLIC',
        },
      },
      webpush: {
        headers: {
          Urgency: 'high',
          TTL: '120',
        },
        notification: {
          title: senderName.slice(0, 80),
          body: body.slice(0, 180),
          icon: '/icon-192.png',
          badge: '/favicon-32x32.png',
          tag: `msg_${chatId}`,
          renotify: true,
        },
      },
    });

    await cleanupInvalidTokens(resp, tokenRefs);
  }
);

exports.notifyOnIncomingCall = onDocumentCreated(
  {
    document: 'calls/{callId}',
    database: DATABASE_ID,
    region: 'asia-southeast1',
  },
  async (event) => {
    const data = event.data?.data();
    if (!data || data.status !== 'ringing') return;

    const calleeId = String(data.calleeId || '');
    if (!calleeId) return;

    const { tokens, tokenRefs } = await collectTokensForUsers([calleeId]);
    if (tokens.length === 0) return;

    const callId = event.params.callId;
    const callType = data.callType === 'video' ? 'video' : 'audio';
    const callerName = String(data.callerName || 'Anggota SMessaging');
    const title = callType === 'video' ? 'Panggilan Video Masuk' : 'Panggilan Suara Masuk';
    const body = `${callerName} menelepon Anda di SMessaging`;

    const resp = await getMessaging().sendEachForMulticast({
      tokens,
      data: {
        kind: 'call',
        callId,
        callType,
        callerName,
        title,
        body,
      },
      android: {
        priority: 'high',
        ttl: 45000,
        notification: {
          channelId: 'sk_calls_v2',
          sound: 'sk_ringtone',
          visibility: 'PUBLIC',
        },
      },
      webpush: {
        headers: {
          Urgency: 'high',
          TTL: '45',
        },
        notification: {
          title,
          body,
          icon: '/icon-192.png',
          badge: '/favicon-32x32.png',
          tag: `call_${callId}`,
          renotify: true,
          requireInteraction: true,
        },
      },
    });

    await cleanupInvalidTokens(resp, tokenRefs);
  }
);

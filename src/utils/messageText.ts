/**
 * Utilitas normalisasi teks copy-paste, pendeteksian URL (termasuk yang menempel
 * setelah tanda baca seperti "sini:https://..."), dan parser formatting aman (*bold*).
 */

export type MessageToken =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'link'; value: string; href: string };

const INVISIBLE_FORMAT_AND_CONTROL_RE =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

const NON_BREAKING_AND_EXOTIC_SPACES_RE =
  /[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g;

const URL_CANDIDATE_RE =
  /(?:https?:\/\/[^\s<>"'`]+|www\.[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+(?:\/[^\s<>"'`]*)?)/gi;

/**
 * Menormalkan teks saat ditempel (paste) maupun saat diketik sebelum dikirim:
 * - Menyatukan CRLF/CR menjadi LF (\n) tanpa memangkas baris atau huruf.
 * - Mengubah non-breaking space / exotic spaces menjadi spasi standar agar wrapping rapi.
 * - Menghapus karakter kontrol/zero-width tak terlihat yang merusak deteksi tautan & layout.
 */
export function normalizePastedOrDraftText(rawText: string): string {
  if (!rawText) return '';
  return rawText
    .replace(/\r\n?/g, '\n')
    .replace(NON_BREAKING_AND_EXOTIC_SPACES_RE, ' ')
    .replace(INVISIBLE_FORMAT_AND_CONTROL_RE, '');
}

export function sanitizeOutgoingMessageText(rawText: string, maxLength = 4000): string {
  const normalized = normalizePastedOrDraftText(rawText);
  const trimmedLines = normalized
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''));
  return trimmedLines.join('\n').trim().slice(0, maxLength);
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    if (!parsed.hostname || parsed.hostname.length > 255) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function isBlockedLocalOrPrivateHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (host === '::1' || host === '::' || host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) {
    return true;
  }

  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  return false;
}

function splitUrlAndTrailingPunctuation(rawCandidate: string): {
  urlText: string;
  trailing: string;
} {
  let urlText = rawCandidate;
  let trailing = '';

  while (urlText.length > 0) {
    const lastChar = urlText[urlText.length - 1];
    if (/[.,;:!?"'”’\]}]/.test(lastChar)) {
      trailing = lastChar + trailing;
      urlText = urlText.slice(0, -1);
      continue;
    }
    if (lastChar === ')') {
      const openCount = (urlText.match(/\(/g) ?? []).length;
      const closeCount = (urlText.match(/\)/g) ?? []).length;
      if (closeCount > openCount) {
        trailing = lastChar + trailing;
        urlText = urlText.slice(0, -1);
        continue;
      }
    }
    break;
  }

  return { urlText, trailing };
}

function normalizeCandidateHref(urlText: string): string | null {
  const candidate = urlText.toLowerCase().startsWith('www.')
    ? `https://${urlText}`
    : urlText;
  if (!isSafeHttpUrl(candidate)) return null;
  try {
    return new URL(candidate).toString();
  } catch {
    return null;
  }
}

function isWordBoundaryBefore(char: string | undefined): boolean {
  if (char === undefined) return true;
  return /[\s(\[{"'“‘\-:/]/.test(char);
}

function isWordBoundaryAfter(char: string | undefined): boolean {
  if (char === undefined) return true;
  return /[\s.,;:!?)\]}"'”’\-/]/.test(char);
}

/**
 * Mem-parsing satu baris teks non-URL menjadi token `text` dan `bold` (*teks*)
 * secara aman tanpa menghilangkan karakter atau meninggalkan artefak rusak
 * ketika tanda `*` tidak berpasangan (misal rumus `2 * 3`).
 */
function parseBoldInPlainSegment(segment: string): MessageToken[] {
  if (!segment.includes('*')) {
    return segment ? [{ type: 'text', value: segment }] : [];
  }

  const lines = segment.split('\n');
  const tokens: MessageToken[] = [];

  const pushText = (val: string) => {
    if (!val) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === 'text') {
      prev.value += val;
    } else {
      tokens.push({ type: 'text', value: val });
    }
  };

  lines.forEach((line, lineIndex) => {
    if (lineIndex > 0) {
      pushText('\n');
    }
    let cursor = 0;

    while (cursor < line.length) {
      const openIdx = line.indexOf('*', cursor);
      if (openIdx === -1) {
        pushText(line.slice(cursor));
        break;
      }

      const prevChar = openIdx > 0 ? line[openIdx - 1] : undefined;
      const afterOpen = openIdx + 1 < line.length ? line[openIdx + 1] : undefined;

      if (!isWordBoundaryBefore(prevChar) || !afterOpen || /\s|\*/.test(afterOpen)) {
        pushText(line.slice(cursor, openIdx + 1));
        cursor = openIdx + 1;
        continue;
      }

      // Cari penutup `*` yang valid di baris yang sama
      let searchFrom = openIdx + 2;
      let closeIdx = -1;
      while (searchFrom < line.length) {
        const candidateClose = line.indexOf('*', searchFrom);
        if (candidateClose === -1) break;
        const beforeClose = line[candidateClose - 1];
        const afterClose =
          candidateClose + 1 < line.length ? line[candidateClose + 1] : undefined;
        if (
          beforeClose &&
          !/\s/.test(beforeClose) &&
          isWordBoundaryAfter(afterClose)
        ) {
          closeIdx = candidateClose;
          break;
        }
        searchFrom = candidateClose + 1;
      }

      if (closeIdx === -1) {
        pushText(line.slice(cursor, openIdx + 1));
        cursor = openIdx + 1;
        continue;
      }

      if (openIdx > cursor) {
        pushText(line.slice(cursor, openIdx));
      }

      const boldContent = line.slice(openIdx + 1, closeIdx);
      if (boldContent) {
        tokens.push({ type: 'bold', value: boldContent });
      }
      cursor = closeIdx + 1;
    }
  });

  return tokens;
}

/**
 * Mengubah teks pesan menjadi array token terstruktur (`text`, `bold`, `link`).
 * Aman dari XSS karena tidak pernah menghasilkan HTML mentah (`dangerouslySetInnerHTML`).
 */
export function parseMessageTokens(rawText: string): MessageToken[] {
  const normalized = normalizePastedOrDraftText(rawText);
  if (!normalized) return [];

  const tokens: MessageToken[] = [];
  const pushPlain = (plain: string) => {
    if (!plain) return;
    const parsed = parseBoldInPlainSegment(plain);
    for (const token of parsed) {
      const prev = tokens[tokens.length - 1];
      if (prev && prev.type === 'text' && token.type === 'text') {
        prev.value += token.value;
      } else {
        tokens.push(token);
      }
    }
  };

  URL_CANDIDATE_RE.lastIndex = 0;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = URL_CANDIDATE_RE.exec(normalized)) !== null) {
    const matchStart = match.index;
    const rawCandidate = match[0];

    // Pastikan `www.` tidak berada di tengah identifier seperti `foo.www.bar`
    if (
      rawCandidate.toLowerCase().startsWith('www.') &&
      matchStart > 0 &&
      /[a-zA-Z0-9_-]/.test(normalized[matchStart - 1])
    ) {
      continue;
    }

    const { urlText, trailing } = splitUrlAndTrailingPunctuation(rawCandidate);
    const href = normalizeCandidateHref(urlText);
    if (!href) {
      continue;
    }

    if (matchStart > lastIndex) {
      pushPlain(normalized.slice(lastIndex, matchStart));
    }

    tokens.push({ type: 'link', value: urlText, href });
    if (trailing) {
      pushPlain(trailing);
    }
    lastIndex = matchStart + rawCandidate.length;
  }

  if (lastIndex < normalized.length) {
    pushPlain(normalized.slice(lastIndex));
  }

  return tokens;
}

/**
 * Mengekstrak URL publik pertama (https/http) dari teks pesan untuk pratinjau tautan.
 */
export function extractPrimaryUrlFromText(rawText: string): string | null {
  const tokens = parseMessageTokens(rawText);
  for (const token of tokens) {
    if (token.type !== 'link') continue;
    try {
      const parsed = new URL(token.href);
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        !isBlockedLocalOrPrivateHost(parsed.hostname)
      ) {
        return parsed.toString();
      }
    } catch {
      continue;
    }
  }
  return null;
}

function normalizeUrlComparisonKey(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    parsed.hash = '';
    return parsed.toString().replace(/\/+$/, '').toLowerCase();
  } catch {
    return rawUrl.trim().replace(/\/+$/, '').toLowerCase();
  }
}

/**
 * Menghapus URL mentah yang berdiri sendiri (satu-satunya isi pesan atau satu baris penuh)
 * ketika Kartu Link Preview sudah menampilkannya, agar gelembung chat tetap bersih dan rapi.
 */
export function stripRedundantPreviewUrl(
  rawText: string,
  preview?: { url: string; title?: string; status?: 'ready' | 'fallback' | 'failed' } | null
): string {
  if (
    !rawText ||
    !preview?.url ||
    (preview.status && preview.status !== 'ready' && preview.status !== 'fallback')
  ) {
    return rawText;
  }
  const targetKey = normalizeUrlComparisonKey(preview.url);
  if (!targetKey) return rawText;

  const lines = normalizePastedOrDraftText(rawText).split('\n');
  let removedAny = false;

  const keptLines = lines.filter((line) => {
    const trimmed = line.trim();
    if (!trimmed) return true;
    const tokens = parseMessageTokens(trimmed);
    const linkTokens = tokens.filter((t) => t.type === 'link');
    if (linkTokens.length !== 1) return true;
    const nonLinkText = tokens
      .filter((t) => t.type !== 'link')
      .map((t) => t.value)
      .join('')
      .trim();
    if (nonLinkText) return true;
    if (normalizeUrlComparisonKey(linkTokens[0].href) === targetKey) {
      removedAny = true;
      return false;
    }
    return true;
  });

  if (!removedAny) return rawText;

  const collapsed = keptLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!collapsed) return '';

  if (
    preview.status === 'ready' &&
    preview.title &&
    collapsed.replace(/\s+/g, ' ').toLowerCase() ===
      preview.title.trim().replace(/\s+/g, ' ').toLowerCase()
  ) {
    return '';
  }

  return collapsed;
}

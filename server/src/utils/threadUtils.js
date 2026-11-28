/**
 * Utilitas murni untuk format status kehadiran (Online / Terakhir dilihat)
 * dan validasi input pembuatan grup di server SK.
 */

export function formatServerLastSeenLabel(isOnline, lastSeenAt) {
  if (isOnline) return 'Online';
  if (!lastSeenAt) return 'Offline';
  const date = new Date(lastSeenAt);
  if (Number.isNaN(date.getTime())) return 'Offline';

  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfTarget = new Date(date);
  startOfTarget.setHours(0, 0, 0, 0);
  const diffDays = Math.round((startOfToday.getTime() - startOfTarget.getTime()) / 86_400_000);

  const timeStr = date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  if (diffDays === 0) {
    return `Terakhir dilihat ${timeStr}`;
  }
  if (diffDays === 1) {
    return `Terakhir dilihat Kemarin ${timeStr}`;
  }
  const dateStr = date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
  });
  return `Terakhir dilihat ${dateStr} ${timeStr}`;
}

export function formatGroupPresenceLabel(participantCount, onlineCount) {
  const count = Math.max(1, Number(participantCount) || 1);
  const online = Math.max(0, Number(onlineCount) || 0);
  return online > 0
    ? `${count} anggota · ${online} online`
    : `${count} anggota aktif`;
}

export function normalizeGroupCreationPayload(body, normalizePhoneFn) {
  const rawTitle = typeof body?.title === 'string' ? body.title.trim().slice(0, 80) : '';
  if (rawTitle.length < 2) {
    return { valid: false, error: 'Nama grup wajib diisi (minimal 2 karakter).' };
  }

  const rawPhones = Array.isArray(body?.phones) ? body.phones : [];
  if (rawPhones.length === 0) {
    return { valid: false, error: 'Masukkan minimal 1 nomor HP anggota grup.' };
  }

  const normalizedPhones = [];
  const seen = new Set();
  const invalidPhones = [];

  for (const item of rawPhones) {
    if (typeof item !== 'string' || !item.trim()) continue;
    const normalized = normalizePhoneFn(item);
    if (!normalized) {
      invalidPhones.push(item.trim());
      continue;
    }
    if (!seen.has(normalized)) {
      seen.add(normalized);
      normalizedPhones.push(normalized);
    }
  }

  if (invalidPhones.length > 0) {
    return {
      valid: false,
      error: `Format nomor HP tidak valid: ${invalidPhones.slice(0, 3).join(', ')}.`,
    };
  }

  if (normalizedPhones.length === 0) {
    return { valid: false, error: 'Masukkan minimal 1 nomor HP anggota grup yang valid.' };
  }

  const subtitle =
    typeof body?.subtitle === 'string' && body.subtitle.trim()
      ? body.subtitle.trim().slice(0, 120)
      : undefined;

  return {
    valid: true,
    title: rawTitle,
    phones: normalizedPhones,
    subtitle,
  };
}

const ALLOWED_SERVER_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const MAX_SERVER_ATTACHMENT_DATAURL_CHARS = 740_000;

export function validateIncomingAttachment(raw) {
  if (raw === undefined || raw === null) {
    return { valid: true, attachment: null };
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Format lampiran pesan tidak valid.' };
  }
  if (raw.kind !== 'image') {
    return { valid: false, error: 'Jenis lampiran yang didukung saat ini hanya gambar.' };
  }
  if (typeof raw.dataUrl !== 'string' || !raw.dataUrl.startsWith('data:image/')) {
    return { valid: false, error: 'Data gambar lampiran tidak valid.' };
  }
  if (raw.dataUrl.length > MAX_SERVER_ATTACHMENT_DATAURL_CHARS) {
    return {
      valid: false,
      error: 'Ukuran lampiran gambar melebihi batas maksimal server (500 KB).',
    };
  }

  const mimeHeaderMatch = raw.dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,/i);
  const detectedMime = mimeHeaderMatch ? mimeHeaderMatch[1].toLowerCase() : '';
  if (!ALLOWED_SERVER_IMAGE_MIMES.has(detectedMime)) {
    return {
      valid: false,
      error: 'Format gambar harus JPG, PNG, WebP, atau GIF.',
    };
  }

  const fileName =
    typeof raw.fileName === 'string' && raw.fileName.trim()
      ? raw.fileName.trim().slice(0, 120)
      : 'lampiran.jpg';

  const sizeBytes =
    typeof raw.sizeBytes === 'number' && Number.isFinite(raw.sizeBytes) && raw.sizeBytes >= 0
      ? Math.round(raw.sizeBytes)
      : Math.round((raw.dataUrl.length * 3) / 4);

  return {
    valid: true,
    attachment: {
      kind: 'image',
      dataUrl: raw.dataUrl,
      mimeType: detectedMime,
      fileName,
      sizeBytes,
      ...(typeof raw.width === 'number' && Number.isFinite(raw.width)
        ? { width: Math.round(raw.width) }
        : {}),
      ...(typeof raw.height === 'number' && Number.isFinite(raw.height)
        ? { height: Math.round(raw.height) }
        : {}),
    },
  };
}


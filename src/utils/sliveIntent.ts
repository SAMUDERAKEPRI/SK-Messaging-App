import type { FirestoreUserDirectoryEntry } from '../services/firestoreChatService';
import type { ChatThread, ContactEntry } from '../types/messaging';
import { normalizePastedOrDraftText } from './messageText';
import { isSamePhoneNumber } from './validation';

export const SLIVE_INTENT_STORAGE_KEY = 'pending_slive_intent';

export interface PendingSliveIntent {
  to: string;
  text: string;
  source?: string;
  createdAt: number;
}

export type SliveTargetMatch =
  | { kind: 'thread'; thread: ChatThread }
  | { kind: 'directory_user'; user: FirestoreUserDirectoryEntry }
  | { kind: 'none'; normalizedTo: string };

function normalizeHandleToken(value: string | undefined | null): string {
  return (value ?? '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '');
}

function normalizeCompactHandle(value: string | undefined | null): string {
  return normalizeHandleToken(value).replace(/[\s_.-]+/g, '');
}

export function parseSliveIntentFromSearch(search: string): PendingSliveIntent | null {
  if (!search || !search.trim()) return null;

  try {
    const params = new URLSearchParams(search);
    const rawTo = params.get('to') ?? '';
    const rawText = params.get('text') ?? '';
    const rawSource = params.get('source') ?? '';

    const to = rawTo.trim().slice(0, 120);
    const text = normalizePastedOrDraftText(rawText).slice(0, 4000);
    const source = rawSource.trim().slice(0, 60) || undefined;

    if (!to && !text.trim()) {
      return null;
    }

    return {
      to,
      text,
      ...(source ? { source } : {}),
      createdAt: Date.now(),
    };
  } catch {
    return null;
  }
}

export function savePendingSliveIntent(intent: PendingSliveIntent): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SLIVE_INTENT_STORAGE_KEY, JSON.stringify(intent));
  } catch {
    // Abaikan jika sessionStorage dibatasi.
  }
}

export function readPendingSliveIntent(): PendingSliveIntent | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SLIVE_INTENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingSliveIntent> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    const to = typeof parsed.to === 'string' ? parsed.to.trim().slice(0, 120) : '';
    const text =
      typeof parsed.text === 'string'
        ? normalizePastedOrDraftText(parsed.text).slice(0, 4000)
        : '';
    if (!to && !text.trim()) {
      window.sessionStorage.removeItem(SLIVE_INTENT_STORAGE_KEY);
      return null;
    }
    const source =
      typeof parsed.source === 'string' && parsed.source.trim()
        ? parsed.source.trim().slice(0, 60)
        : undefined;
    const createdAt =
      typeof parsed.createdAt === 'number' && Number.isFinite(parsed.createdAt)
        ? parsed.createdAt
        : Date.now();
    return {
      to,
      text,
      ...(source ? { source } : {}),
      createdAt,
    };
  } catch {
    return null;
  }
}

export function clearPendingSliveIntent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(SLIVE_INTENT_STORAGE_KEY);
  } catch {
    // Abaikan jika sessionStorage dibatasi.
  }
}

export function captureSliveIntentFromWindow(): PendingSliveIntent | null {
  if (typeof window === 'undefined') return null;
  const fromUrl = parseSliveIntentFromSearch(window.location.search);
  if (fromUrl) {
    savePendingSliveIntent(fromUrl);
    try {
      window.history.replaceState({}, '', window.location.pathname);
    } catch {
      // Abaikan jika history API dibatasi.
    }
    return fromUrl;
  }
  return readPendingSliveIntent();
}

export function findSliveTargetMatch(params: {
  to: string;
  currentUserId: string;
  directoryUsers: FirestoreUserDirectoryEntry[];
  threads: ChatThread[];
  contacts?: Record<string, ContactEntry>;
}): SliveTargetMatch {
  const cleanTo = params.to.trim();
  if (!cleanTo) {
    return { kind: 'none', normalizedTo: '' };
  }

  const targetLower = normalizeHandleToken(cleanTo);
  const targetCompact = normalizeCompactHandle(cleanTo);
  const contacts = params.contacts ?? {};

  const activeUsers = params.directoryUsers.filter((u) => u.status === 'active');
  const peerUsers = activeUsers.filter((u) => u.uid !== params.currentUserId);
  const candidateUsers = peerUsers.length > 0 ? peerUsers : activeUsers;

  const matchUserScore = (user: FirestoreUserDirectoryEntry): number => {
    if (user.uid === cleanTo) return 100;
    if (user.uid.toLowerCase() === targetLower) return 95;

    const usernameLower = normalizeHandleToken(user.username);
    const handleLower = normalizeHandleToken(user.handle);
    if (
      (usernameLower && usernameLower === targetLower) ||
      (handleLower && handleLower === targetLower)
    ) {
      return 92;
    }

    const emailLower = (user.email ?? '').trim().toLowerCase();
    const emailLocal = emailLower.includes('@') ? emailLower.split('@')[0] : '';
    if (emailLower && emailLower === targetLower) return 90;
    if (emailLocal && emailLocal === targetLower) return 85;

    if (user.phoneNumber && isSamePhoneNumber(user.phoneNumber, cleanTo)) {
      return 88;
    }

    const displayLower = normalizeHandleToken(user.displayName);
    if (displayLower && displayLower === targetLower) return 84;

    const displayCompact = normalizeCompactHandle(user.displayName);
    const usernameCompact = normalizeCompactHandle(user.username);
    const handleCompact = normalizeCompactHandle(user.handle);
    if (
      targetCompact.length >= 2 &&
      ((usernameCompact && usernameCompact === targetCompact) ||
        (handleCompact && handleCompact === targetCompact) ||
        (displayCompact && displayCompact === targetCompact))
    ) {
      return 80;
    }

    if (
      targetLower.length >= 3 &&
      ((usernameLower && usernameLower.includes(targetLower)) ||
        (handleLower && handleLower.includes(targetLower)) ||
        (displayLower && displayLower.includes(targetLower)))
    ) {
      return 55;
    }

    return 0;
  };

  let bestUser: FirestoreUserDirectoryEntry | null = null;
  let bestScore = 0;
  for (const user of activeUsers) {
    let score = matchUserScore(user);
    if (score > 0 && user.uid === params.currentUserId && candidateUsers !== activeUsers) {
      score = Math.min(score, 40);
    }
    if (score > bestScore) {
      bestScore = score;
      bestUser = user;
    }
  }

  if (bestUser && bestScore >= 55) {
    const existingPeerThread = params.threads.find(
      (t) =>
        t.type === 'private' &&
        (t.peerUserId === bestUser.uid ||
          (t.participantIds?.includes(bestUser.uid) &&
            (bestUser.uid === params.currentUserId
              ? t.participantIds.length === 1
              : true)))
    );
    if (existingPeerThread) {
      return { kind: 'thread', thread: existingPeerThread };
    }
    return { kind: 'directory_user', user: bestUser };
  }

  // Cek kontak tersimpan (nickname / originalName / phoneNumber)
  for (const contact of Object.values(contacts)) {
    const nickLower = normalizeHandleToken(contact.nickname);
    const origLower = normalizeHandleToken(contact.originalName);
    const matchesContact =
      contact.contactUid === cleanTo ||
      (nickLower && nickLower === targetLower) ||
      (origLower && origLower === targetLower) ||
      (contact.phoneNumber && isSamePhoneNumber(contact.phoneNumber, cleanTo));

    if (matchesContact) {
      const dirUser = activeUsers.find((u) => u.uid === contact.contactUid);
      const existingThread = params.threads.find(
        (t) =>
          t.type === 'private' &&
          (t.peerUserId === contact.contactUid ||
            t.participantIds?.includes(contact.contactUid))
      );
      if (existingThread) {
        return { kind: 'thread', thread: existingThread };
      }
      if (dirUser) {
        return { kind: 'directory_user', user: dirUser };
      }
    }
  }

  // Cek thread obrolan yang sudah ada (termasuk thread tujuan SLive yang pernah dibuat)
  const existingThread = params.threads.find((t) => {
    if (t.id === cleanTo || t.peerUserId === cleanTo) return true;
    const titleLower = normalizeHandleToken(t.title);
    const origTitleLower = normalizeHandleToken(t.originalTitle);
    const subtitleLower = normalizeHandleToken(t.subtitle);
    if (
      titleLower === targetLower ||
      origTitleLower === targetLower ||
      (subtitleLower && subtitleLower === targetLower)
    ) {
      return true;
    }
    const titleCompact = normalizeCompactHandle(t.title);
    const origCompact = normalizeCompactHandle(t.originalTitle);
    return (
      targetCompact.length >= 2 &&
      (titleCompact === targetCompact || origCompact === targetCompact)
    );
  });

  if (existingThread) {
    return { kind: 'thread', thread: existingThread };
  }

  return { kind: 'none', normalizedTo: cleanTo };
}

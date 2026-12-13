import {
  AlertTriangle,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  ImagePlus,
  Megaphone,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  SendHorizontal,
  Sparkles,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNowTick } from '../hooks/useNowTick';
import { useLanguage } from '../i18n/LanguageContext';
import type { AppTranslations } from '../i18n/translations';
import { auth } from '../lib/firebase';
import {
  deleteFirestoreStatus,
  publishFirestoreStatus,
  saveUserSyncSettingsFirestore,
  subscribeActiveStatuses,
  subscribeUserSyncSettings,
} from '../services/firebaseSyncService';
import { subscribeActiveAnnouncements } from '../services/adminService';
import type { FirestoreUserDirectoryEntry } from '../services/firestoreChatService';
import {
  loadActiveUserStatuses,
  loadViewedStatusIds,
  prepareStatusImageDataUrl,
  prepareStatusVideoDataUrl,
  saveUserStatuses,
  saveViewedStatusIds,
  STATUS_TTL_MS,
} from '../storage/callsAndStatusRepository';
import type {
  ChatThread,
  ConnectionMode,
  ContactEntry,
  GlobalAnnouncement,
  UserProfile,
  UserStatusItem,
} from '../types/messaging';
import { admobService } from '../services/admobService';
import { formatThreadTimestamp } from '../utils/validation';
import { useRegisterBackOverlay } from '../utils/androidBackHandler';
import { AdMobSlot } from './AdMobSlot';
import { Avatar } from './Avatar';

interface StatusViewProps {
  profile: UserProfile;
  connectionMode: ConnectionMode;
  threads: ChatThread[];
  directoryUsers: FirestoreUserDirectoryEntry[];
  contacts: Record<string, ContactEntry>;
  onReplyToStatus: (params: {
    authorId: string;
    authorName: string;
    authorAvatarColor: string;
    statusSummary: string;
    replyText: string;
  }) => Promise<void> | void;
  adEligible?: boolean;
}

const TEXT_STATUS_BACKGROUNDS = [
  { id: 'navy', labelId: 'Navy SMessaging', labelEn: 'SMessaging Navy', className: 'bg-gradient-to-br from-[#0A2540] via-[#0E3A63] to-[#0088CC]' },
  { id: 'cyan', labelId: 'Biru Global', labelEn: 'Global Blue', className: 'bg-gradient-to-br from-[#00B4F0] to-[#0077B6]' },
  { id: 'emerald', labelId: 'Hijau Zamrud', labelEn: 'Emerald Green', className: 'bg-gradient-to-br from-[#047857] to-[#10B981]' },
  { id: 'indigo', labelId: 'Indigo Malam', labelEn: 'Midnight Indigo', className: 'bg-gradient-to-br from-[#312E81] to-[#6366F1]' },
  { id: 'rose', labelId: 'Merah Marun', labelEn: 'Crimson Rose', className: 'bg-gradient-to-br from-[#9F1239] to-[#F43F5E]' },
];

interface GroupedStatusFeed {
  authorId: string;
  authorName: string;
  authorAvatarColor: string;
  authorPhotoUrl?: string;
  items: UserStatusItem[];
  latestAt: number;
  hasUnviewed: boolean;
}

function getBgClass(bgId?: string): string {
  return (
    TEXT_STATUS_BACKGROUNDS.find((b) => b.id === bgId)?.className ??
    TEXT_STATUS_BACKGROUNDS[0].className
  );
}

function formatRemaining24h(expiresAt: number, now: number, t: AppTranslations): string {
  const diffMs = Math.max(0, expiresAt - now);
  const hours = Math.floor(diffMs / 3_600_000);
  const mins = Math.floor((diffMs % 3_600_000) / 60_000);
  if (hours >= 1) return t.status.remainingHours(hours);
  return t.status.remainingMinutes(Math.max(1, mins));
}

export function StatusView({
  profile,
  connectionMode,
  threads,
  directoryUsers,
  contacts,
  onReplyToStatus,
  adEligible = false,
}: StatusViewProps) {
  const now = useNowTick();
  const { language, isEnglish, t } = useLanguage();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [ownStatuses, setOwnStatuses] = useState<UserStatusItem[]>(() =>
    loadActiveUserStatuses(profile.id)
  );
  const [remoteStatuses, setRemoteStatuses] = useState<UserStatusItem[]>([]);
  const [announcements, setAnnouncements] = useState<GlobalAnnouncement[]>([]);
  const [statusSyncNotice, setStatusSyncNotice] = useState<string | null>(null);
  const [viewedIds, setViewedIds] = useState<string[]>(() =>
    loadViewedStatusIds(profile.id)
  );

  // Composer modals
  const [composerMode, setComposerMode] = useState<'text' | 'media' | null>(null);
  const [textDraft, setTextDraft] = useState('');
  const [textBgId, setTextBgId] = useState(TEXT_STATUS_BACKGROUNDS[0].id);

  const [mediaPreviewUrl, setMediaPreviewUrl] = useState<string | null>(null);
  const [mediaKind, setMediaKind] = useState<'image' | 'video'>('image');
  const [mediaCaption, setMediaCaption] = useState('');
  const [composerError, setComposerError] = useState<string | null>(null);
  const [isPreparingMedia, setIsPreparingMedia] = useState(false);

  // Status viewer modal state
  const [viewerFeed, setViewerFeed] = useState<GroupedStatusFeed | null>(null);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [viewerPaused, setViewerPaused] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replySentNotice, setReplySentNotice] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useRegisterBackOverlay(searchOpen, () => {
    setSearchOpen(false);
    setSearchQuery('');
  });
  useRegisterBackOverlay(composerMode !== null, () => setComposerMode(null));
  useRegisterBackOverlay(Boolean(viewerFeed), () => setViewerFeed(null));

  const hasStatusOverlay = Boolean(composerMode !== null || viewerFeed !== null);
  useEffect(() => {
    admobService.setOverlaySuppression('status_overlay', hasStatusOverlay);
    return () => {
      admobService.setOverlaySuppression('status_overlay', false);
    };
  }, [hasStatusOverlay]);

  useEffect(() => {
    setOwnStatuses(loadActiveUserStatuses(profile.id));
    setViewedIds(loadViewedStatusIds(profile.id));
    setStatusSyncNotice(null);

    if (
      connectionMode !== 'firebase' ||
      !profile.id ||
      auth?.currentUser?.uid !== profile.id
    ) {
      setRemoteStatuses([]);
      setAnnouncements([]);
      return;
    }

    const unsubStatuses = subscribeActiveStatuses(
      profile.id,
      (items) => {
        setRemoteStatuses(items);
        const ownRemote = items.filter((item) => item.authorId === profile.id);
        if (ownRemote.length > 0) {
          setOwnStatuses((prev) => {
            const mergedMap = new Map<string, UserStatusItem>();
            for (const item of ownRemote) mergedMap.set(item.id, item);
            for (const item of prev) {
              if (!mergedMap.has(item.id) && item.expiresAt > Date.now()) {
                mergedMap.set(item.id, item);
              }
            }
            const merged = Array.from(mergedMap.values()).sort(
              (a, b) => b.createdAt - a.createdAt
            );
            saveUserStatuses(profile.id, merged);
            return merged;
          });
        }
      },
      () => {}
    );

    const unsubAnnouncements = subscribeActiveAnnouncements(
      (items) => {
        setAnnouncements(items);
      },
      () => {}
    );

    const unsubSettings = subscribeUserSyncSettings(
      profile.id,
      (settings) => {
        if (settings.viewedStatusIds && settings.viewedStatusIds.length > 0) {
          setViewedIds((prev) => {
            const merged = Array.from(
              new Set([...prev, ...settings.viewedStatusIds!])
            ).slice(-200);
            saveViewedStatusIds(profile.id, merged);
            return merged;
          });
        }
      },
      () => {}
    );

    return () => {
      unsubStatuses();
      unsubAnnouncements();
      unsubSettings();
    };
  }, [profile.id, connectionMode]);

  // Bersihkan otomatis status yang telah melewati batas 24 jam
  const activeOwnStatuses = useMemo(() => {
    const mergedMap = new Map<string, UserStatusItem>();
    if (connectionMode === 'firebase') {
      for (const item of remoteStatuses) {
        if (item.authorId === profile.id && item.expiresAt > now) {
          mergedMap.set(item.id, item);
        }
      }
    }
    for (const item of ownStatuses) {
      if (item.expiresAt > now && !mergedMap.has(item.id)) {
        mergedMap.set(item.id, item);
      }
    }
    return Array.from(mergedMap.values()).sort(
      (a, b) => b.createdAt - a.createdAt
    );
  }, [ownStatuses, remoteStatuses, connectionMode, profile.id, now]);

  // Daftar pembaruan TERBARU pengguna/kontak yang masih aktif dalam 24 jam
  const contactStatusFeed = useMemo<GroupedStatusFeed[]>(() => {
    const q = searchQuery.trim().toLowerCase();

    if (connectionMode === 'firebase') {
      const privatePeerIds = new Set<string>();
      for (const t of threads) {
        if (t.type !== 'private') continue;
        const peerId =
          t.peerUserId ?? t.participantIds?.find((id) => id !== profile.id);
        if (peerId && peerId !== profile.id) {
          privatePeerIds.add(peerId);
        }
      }

      const dirMap = new Map(directoryUsers.map((u) => [u.uid, u]));
      const groupedMap = new Map<string, GroupedStatusFeed>();

      for (const item of remoteStatuses) {
        if (item.authorId === profile.id || item.expiresAt <= now) continue;
        if (!contacts[item.authorId] && !privatePeerIds.has(item.authorId)) {
          continue;
        }
        const dirUser = dirMap.get(item.authorId);
        const resolvedName =
          contacts[item.authorId]?.nickname?.trim() ||
          dirUser?.displayName ||
          item.authorName;
        if (q && !resolvedName.toLowerCase().includes(q)) continue;

        const isViewed = viewedIds.includes(item.id);
        const normalizedItem: UserStatusItem = {
          ...item,
          authorName: resolvedName,
          authorAvatarColor: dirUser?.avatarColor || item.authorAvatarColor,
          authorPhotoUrl: dirUser?.photoURL || item.authorPhotoUrl,
          isOwn: false,
          viewedByMe: isViewed,
        };

        const existingGroup = groupedMap.get(item.authorId);
        if (!existingGroup) {
          groupedMap.set(item.authorId, {
            authorId: item.authorId,
            authorName: resolvedName,
            authorAvatarColor: normalizedItem.authorAvatarColor,
            authorPhotoUrl: normalizedItem.authorPhotoUrl,
            items: [normalizedItem],
            latestAt: normalizedItem.createdAt,
            hasUnviewed: !isViewed,
          });
        } else {
          existingGroup.items.push(normalizedItem);
          existingGroup.latestAt = Math.max(
            existingGroup.latestAt,
            normalizedItem.createdAt
          );
          if (!isViewed) existingGroup.hasUnviewed = true;
        }
      }

      return Array.from(groupedMap.values())
        .map((group) => ({
          ...group,
          items: group.items.sort((a, b) => a.createdAt - b.createdAt),
        }))
        .sort((a, b) => {
          if (a.hasUnviewed !== b.hasUnviewed) return a.hasUnviewed ? -1 : 1;
          return b.latestAt - a.latestAt;
        });
    }

    const basePeers: Array<{
      uid: string;
      name: string;
      avatarColor: string;
      photoUrl?: string;
    }> = [];

    for (const t of threads) {
      if (t.type !== 'private') continue;
      const peerId = t.peerUserId ?? t.id;
      if (peerId === profile.id) continue;
      basePeers.push({
        uid: peerId,
        name: contacts[peerId]?.nickname?.trim() || t.title,
        avatarColor: t.avatarColor,
      });
    }

    const groups: GroupedStatusFeed[] = [];

    basePeers.slice(0, 6).forEach((peer, index) => {
      if (q && !peer.name.toLowerCase().includes(q)) return;
      const offsetMinutes = [18, 52, 135, 240, 410, 620][index % 6];
      const createdAt = now - offsetMinutes * 60_000;
      const sampleTexts = isEnglish
        ? [
            t.status.sampleStatus1,
            t.status.sampleStatus2,
            'Global Connection active — ready to connect anytime across Android & Web.',
            'Sharing a quick update today. Send a direct message anytime.',
          ]
        : [
            'Koordinasi pagi berjalan lancar bersama tim di lapangan. Selamat beraktivitas!',
            'Sedang siaga untuk panggilan video dan pembaruan laporan hari ini.',
            'Global Connection aktif — siap terhubung kapan saja dari Android maupun Web.',
            'Berbagi momen singkat hari ini. Kirim pesan langsung bila butuh diskusi cepat.',
          ];
      const bgIds = ['cyan', 'navy', 'emerald', 'indigo'];
      const statusId = `peer_status_${peer.uid}_${index}`;
      const isViewed = viewedIds.includes(statusId);

      const item: UserStatusItem = {
        id: statusId,
        authorId: peer.uid,
        authorName: peer.name,
        authorAvatarColor: peer.avatarColor,
        authorPhotoUrl: peer.photoUrl,
        mediaType: 'text',
        text: sampleTexts[index % sampleTexts.length],
        bgStyle: bgIds[index % bgIds.length],
        createdAt,
        expiresAt: createdAt + STATUS_TTL_MS,
        isOwn: false,
        viewedByMe: isViewed,
      };

      groups.push({
        authorId: peer.uid,
        authorName: peer.name,
        authorAvatarColor: peer.avatarColor,
        authorPhotoUrl: peer.photoUrl,
        items: [item],
        latestAt: createdAt,
        hasUnviewed: !isViewed,
      });
    });

    return groups.sort((a, b) => {
      if (a.hasUnviewed !== b.hasUnviewed) return a.hasUnviewed ? -1 : 1;
      return b.latestAt - a.latestAt;
    });
  }, [
    connectionMode,
    remoteStatuses,
    directoryUsers,
    threads,
    contacts,
    profile.id,
    searchQuery,
    now,
    viewedIds,
    isEnglish,
    t.status.sampleStatus1,
    t.status.sampleStatus2,
  ]);

  const markItemViewed = (statusId: string) => {
    if (viewedIds.includes(statusId)) return;
    const next = [...viewedIds, statusId].slice(-200);
    setViewedIds(next);
    saveViewedStatusIds(profile.id, next);
    if (connectionMode === 'firebase') {
      void saveUserSyncSettingsFirestore(profile.id, {
        viewedStatusIds: next,
      }).catch(() => {});
    }
  };

  const openViewer = (feed: GroupedStatusFeed, startIndex = 0) => {
    setViewerFeed(feed);
    setViewerIndex(startIndex);
    setViewerPaused(false);
    setReplyText('');
    setReplySentNotice(false);
    const first = feed.items[startIndex];
    if (first && !first.isOwn) {
      markItemViewed(first.id);
    }
  };

  useEffect(() => {
    if (!viewerFeed || viewerPaused) return;
    const currentItem = viewerFeed.items[viewerIndex];
    if (!currentItem) return;
    if (!currentItem.isOwn) {
      markItemViewed(currentItem.id);
    }
    if (currentItem.mediaType === 'video') {
      return;
    }
    const timer = window.setTimeout(() => {
      if (viewerIndex + 1 < viewerFeed.items.length) {
        setViewerIndex((i) => i + 1);
      } else {
        setViewerFeed(null);
      }
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [viewerFeed, viewerIndex, viewerPaused]);

  const handlePublishTextStatus = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = textDraft.trim();
    if (!cleaned) return;
    const createdAt = Date.now();
    const newItem: UserStatusItem = {
      id: `status_${createdAt}`,
      authorId: profile.id,
      authorName: profile.displayName,
      authorAvatarColor: profile.avatarColor,
      authorPhotoUrl: profile.photoURL,
      mediaType: 'text',
      text: cleaned.slice(0, 280),
      bgStyle: textBgId,
      createdAt,
      expiresAt: createdAt + STATUS_TTL_MS,
      isOwn: true,
    };

    const next = [newItem, ...activeOwnStatuses];
    const saved = saveUserStatuses(profile.id, next);
    if (!saved) {
      setComposerError(
        isEnglish
          ? 'Local storage is full. Please delete older statuses first.'
          : 'Penyimpanan lokal penuh. Hapus status lama terlebih dahulu.'
      );
      return;
    }
    setOwnStatuses(next);
    setTextDraft('');
    setComposerMode(null);
    setComposerError(null);
    setStatusSyncNotice(null);

    if (connectionMode === 'firebase') {
      void publishFirestoreStatus(newItem).catch(() => {});
    }
  };

  const handleSelectMediaFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setComposerError(null);
    setIsPreparingMedia(true);
    try {
      if (file.type.startsWith('video/')) {
        const dataUrl = await prepareStatusVideoDataUrl(file);
        setMediaKind('video');
        setMediaPreviewUrl(dataUrl);
      } else if (file.type.startsWith('image/')) {
        const dataUrl = await prepareStatusImageDataUrl(file);
        setMediaKind('image');
        setMediaPreviewUrl(dataUrl);
      } else {
        setComposerError(
          isEnglish
            ? 'Please choose a photo (JPG/PNG/WebP) or video (MP4/WebM) file.'
            : 'Pilih berkas foto (JPG/PNG/WebP) atau video (MP4/WebM).'
        );
      }
    } catch (err) {
      setComposerError(
        err instanceof Error
          ? err.message
          : isEnglish
            ? 'Failed to process status media.'
            : 'Gagal memproses media status.'
      );
    } finally {
      setIsPreparingMedia(false);
    }
  };

  const handlePublishMediaStatus = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mediaPreviewUrl) return;
    const createdAt = Date.now();
    const newItem: UserStatusItem = {
      id: `status_${createdAt}`,
      authorId: profile.id,
      authorName: profile.displayName,
      authorAvatarColor: profile.avatarColor,
      authorPhotoUrl: profile.photoURL,
      mediaType: mediaKind,
      mediaDataUrl: mediaPreviewUrl,
      caption: mediaCaption.trim().slice(0, 180) || undefined,
      createdAt,
      expiresAt: createdAt + STATUS_TTL_MS,
      isOwn: true,
    };

    const next = [newItem, ...activeOwnStatuses];
    const saved = saveUserStatuses(profile.id, next);
    if (!saved) {
      setComposerError(
        isEnglish
          ? 'Media size exceeds browser local storage quota. Choose a smaller photo or video.'
          : 'Ukuran media melebihi kuota penyimpanan lokal peramban. Pilih foto atau video yang lebih ringkas.'
      );
      return;
    }
    setOwnStatuses(next);
    setMediaPreviewUrl(null);
    setMediaCaption('');
    setComposerMode(null);
    setComposerError(null);
    setStatusSyncNotice(null);

    if (connectionMode === 'firebase') {
      void publishFirestoreStatus(newItem)
        .then((res) => {
          if (!res.synced && res.reason === 'media_too_large') {
            setStatusSyncNotice(
              isEnglish
                ? 'Status media saved on this device (file exceeds the 620 KB cloud sync limit).'
                : 'Media status tersimpan di perangkat ini (ukuran video/foto melebihi batas sinkronisasi cloud 620 KB).'
            );
          }
        })
        .catch(() => {});
    }
  };

  const handleDeleteOwnStatus = (statusId: string) => {
    const next = activeOwnStatuses.filter((item) => item.id !== statusId);
    setOwnStatuses(next);
    saveUserStatuses(profile.id, next);
    if (connectionMode === 'firebase') {
      void deleteFirestoreStatus(profile.id, statusId).catch(() => {});
    }
    if (viewerFeed && viewerFeed.authorId === profile.id) {
      if (next.length === 0) {
        setViewerFeed(null);
      } else {
        setViewerFeed({
          ...viewerFeed,
          items: next,
        });
        setViewerIndex((idx) => Math.max(0, Math.min(idx, next.length - 1)));
      }
    }
  };

  const handleSendStatusReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewerFeed) return;
    const currentItem = viewerFeed.items[viewerIndex];
    const cleanReply = replyText.trim();
    if (!currentItem || !cleanReply) return;

    const statusSummary =
      currentItem.text ||
      currentItem.caption ||
      (currentItem.mediaType === 'video'
        ? isEnglish
          ? 'Video status'
          : 'Status video'
        : isEnglish
          ? 'Photo status'
          : 'Status foto');

    await onReplyToStatus({
      authorId: viewerFeed.authorId,
      authorName: viewerFeed.authorName,
      authorAvatarColor: viewerFeed.authorAvatarColor,
      statusSummary,
      replyText: cleanReply,
    });
    setReplyText('');
    setReplySentNotice(true);
    window.setTimeout(() => setReplySentNotice(false), 2200);
  };

  const ownGroupedFeed: GroupedStatusFeed | null =
    activeOwnStatuses.length > 0
      ? {
          authorId: profile.id,
          authorName: t.status.myStatusCardLabel,
          authorAvatarColor: profile.avatarColor,
          authorPhotoUrl: profile.photoURL,
          items: activeOwnStatuses,
          latestAt: activeOwnStatuses[0].createdAt,
          hasUnviewed: false,
        }
      : null;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-white">
      {/* Header Status */}
      <div className="flex items-center justify-between gap-2 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-2.5">
        <div>
          <h1 className="font-display text-lg font-extrabold text-[#0A2540]">
            {t.status.title}
          </h1>
          <p className="text-[11px] text-[#52667A]">
            {t.status.subtitle}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setSearchOpen((prev) => !prev);
              if (searchOpen) setSearchQuery('');
            }}
            aria-label={
              searchOpen
                ? t.common.close
                : isEnglish
                  ? 'Search contact status'
                  : 'Cari status kontak'
            }
            title={isEnglish ? 'Search Status' : 'Cari Status'}
            className={`flex h-9.5 w-9.5 items-center justify-center rounded-full transition-colors ${
              searchOpen
                ? 'bg-[#E0F2FE] text-[#0099E5]'
                : 'text-[#0A2540] hover:bg-sky-50'
            }`}
          >
            <Search className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setComposerError(null);
              setComposerMode('text');
            }}
            aria-label={t.status.addAria}
            title={t.status.addAria}
            className="flex h-9.5 w-9.5 items-center justify-center rounded-full text-[#0099E5] transition-colors hover:bg-sky-50"
          >
            <Pencil className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {searchOpen && (
        <div className="border-b border-sky-100 px-4 pb-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52667A]"
              aria-hidden="true"
            />
            <input
              type="search"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isEnglish
                  ? 'Search contact status updates...'
                  : 'Cari pembaruan status kontak...'
              }
              className="min-h-[40px] w-full rounded-full bg-[#F4FAFF] pr-9 pl-10 text-sm text-[#0A2540] ring-1 ring-sky-200/70 placeholder:text-[#52667A]/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/35"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={t.chats.clearSearch}
                className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-sky-100"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Konten Utama Halaman Status */}
      <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto px-4 pt-2 pb-20">
        {statusSyncNotice && (
          <div className="flex items-start justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
            <span>{statusSyncNotice}</span>
            <button
              type="button"
              onClick={() => setStatusSyncNotice(null)}
              aria-label={t.common.close}
              className="shrink-0 text-amber-700 hover:text-amber-950"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {announcements.length > 0 && (
          <section aria-label={t.status.announcementSectionTitle} className="space-y-2">
            <h2 className="px-0.5 text-[11px] font-bold tracking-wider text-[#52667A] uppercase">
              {t.status.announcementSectionTitle}
            </h2>
            <div className="space-y-2">
              {announcements.map((item) => {
                const isWarning = item.type === 'warning';
                const isRelease = item.type === 'release';
                const cardClasses = isWarning
                  ? 'border-amber-200 bg-amber-50/90'
                  : isRelease
                    ? 'border-emerald-200 bg-emerald-50/85'
                    : 'border-sky-200 bg-[#F4FAFF]';
                const badgeClasses = isWarning
                  ? 'bg-amber-100 text-amber-900'
                  : isRelease
                    ? 'bg-emerald-100 text-emerald-900'
                    : 'bg-[#E0F2FE] text-[#0369A1]';
                const badgeLabel = isWarning
                  ? t.status.announcementTypeWarning
                  : isRelease
                    ? t.status.announcementTypeRelease
                    : t.status.announcementOfficialBadge;
                const iconBoxClasses = isWarning
                  ? 'bg-amber-100 text-amber-700'
                  : isRelease
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-[#E0F2FE] text-[#0099E5]';
                const createdMs = Date.parse(item.createdAt ?? '');

                return (
                  <article
                    key={item.id}
                    className={`rounded-2xl border p-3 shadow-2xs ${cardClasses}`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${iconBoxClasses}`}
                      >
                        {isWarning ? (
                          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                        ) : isRelease ? (
                          <Sparkles className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Megaphone className="h-4 w-4" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeClasses}`}
                          >
                            {badgeLabel}
                          </span>
                          {Number.isFinite(createdMs) && (
                            <span className="text-[10.5px] font-medium text-[#52667A] tabular-nums">
                              {formatThreadTimestamp(createdMs, now, language)}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs font-bold text-[#0A2540]">
                          {item.title}
                        </p>
                        <p className="mt-0.5 whitespace-pre-line text-[11.5px] leading-relaxed text-[#334155]">
                          {item.body}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Bagian 1: Status Saya */}
        <section aria-label={t.status.myStatusCardLabel}>
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-sky-100 bg-[#F4FAFF]/75 p-3">
            <button
              type="button"
              onClick={() => {
                if (ownGroupedFeed) {
                  openViewer(ownGroupedFeed, 0);
                } else {
                  setComposerError(null);
                  setComposerMode('text');
                }
              }}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
            >
              <div className="relative shrink-0">
                <div
                  className={`rounded-full p-0.5 ${
                    activeOwnStatuses.length > 0
                      ? 'ring-2 ring-[#00B4F0]'
                      : 'ring-1 ring-sky-200'
                  }`}
                >
                  <Avatar
                    name={profile.displayName}
                    colorClass={profile.avatarColor}
                    photoUrl={profile.photoURL}
                    size="md"
                  />
                </div>
                <span className="absolute -right-0.5 -bottom-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-[#00B4F0] text-white shadow-xs">
                  <Plus className="h-3 w-3" aria-hidden="true" />
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[#0A2540]">
                  {t.status.myStatusCardLabel}
                </p>
                <p className="mt-0.5 truncate text-xs text-[#52667A]">
                  {activeOwnStatuses.length > 0
                    ? `${t.status.statusCountMeta(
                        activeOwnStatuses.length,
                        formatThreadTimestamp(activeOwnStatuses[0].createdAt, now, language)
                      )} · ${formatRemaining24h(activeOwnStatuses[0].expiresAt, now, t)}`
                    : t.status.emptyMyStatus}
                </p>
              </div>
            </button>

            {activeOwnStatuses.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setComposerError(null);
                  setComposerMode('media');
                }}
                aria-label={
                  isEnglish
                    ? 'Add photo or video to status'
                    : 'Tambah foto atau video ke status'
                }
                title={isEnglish ? 'Add Photo / Video' : 'Tambah Foto / Video'}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-sky-200 bg-white text-[#0099E5] hover:bg-sky-50"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </section>

        <AdMobSlot
          slotKey="updates_native"
          page="updates"
          eligible={adEligible && !hasStatusOverlay}
        />

        {/* Bagian 2: Panel Bagikan status */}
        <section
          aria-label={isEnglish ? 'Share status' : 'Bagikan status'}
          className="rounded-2xl border border-sky-200/80 bg-white p-3.5 shadow-2xs"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0A2540]">
                {isEnglish ? 'Share status' : 'Bagikan status'}
              </h2>
              <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#52667A]">
                <Clock className="h-3.5 w-3.5 shrink-0 text-[#0099E5]" aria-hidden="true" />
                <span>{t.status.privacyFooter}</span>
              </p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setComposerError(null);
                setComposerMode('text');
              }}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-sky-200 bg-[#F4FAFF] px-3 py-2 text-xs font-semibold text-[#0A2540] transition-colors hover:bg-[#E0F2FE]"
            >
              <Type className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
              <span>{isEnglish ? 'Text status' : 'Status teks'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setComposerError(null);
                setMediaPreviewUrl(null);
                setMediaCaption('');
                setComposerMode('media');
              }}
              className="btn-sk-primary flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-white shadow-xs"
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              <span>{isEnglish ? 'Photo & video' : 'Foto dan video'}</span>
            </button>
          </div>
        </section>

        {/* Bagian 3: Daftar TERBARU pengguna */}
        <section aria-label={t.status.sectionUnseen}>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[11px] font-bold tracking-wider text-[#52667A] uppercase">
              {t.status.sectionUnseen}
            </h2>
            <span className="text-[11px] text-[#52667A]">
              {isEnglish
                ? `${contactStatusFeed.length} ${contactStatusFeed.length === 1 ? 'update' : 'updates'}`
                : `${contactStatusFeed.length} pembaruan`}
            </span>
          </div>

          {contactStatusFeed.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-sky-200 px-4 py-8 text-center">
              <p className="text-xs font-semibold text-[#0A2540]">
                {searchQuery ? t.common.noResults : t.status.emptyFeed}
              </p>
              <p className="mt-1 text-[11px] text-[#52667A]">
                {t.status.emptyFeedHint}
              </p>
            </div>
          ) : (
            <ul role="list" className="divide-y divide-slate-100/90">
              {contactStatusFeed.map((feed) => {
                const latest = feed.items[0];
                return (
                  <li key={feed.authorId}>
                    <button
                      type="button"
                      onClick={() => openViewer(feed, 0)}
                      className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:bg-slate-50/70"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div
                          className={`shrink-0 rounded-full p-0.5 ${
                            feed.hasUnviewed
                              ? 'ring-2 ring-[#00B4F0]'
                              : 'ring-2 ring-slate-200'
                          }`}
                        >
                          <Avatar
                            name={feed.authorName}
                            colorClass={feed.authorAvatarColor}
                            photoUrl={feed.authorPhotoUrl}
                            size="md"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-[#0A2540]">
                            {feed.authorName}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-[#52667A]">
                            {formatThreadTimestamp(feed.latestAt, now, language)} ·{' '}
                            {formatRemaining24h(latest.expiresAt, now, t)}
                          </p>
                        </div>
                      </div>

                      {latest.mediaType === 'image' && latest.mediaDataUrl ? (
                        <img
                          src={latest.mediaDataUrl}
                          alt={latest.caption || `Status ${feed.authorName}`}
                          className="h-10 w-10 shrink-0 rounded-xl border border-sky-100 object-cover shadow-2xs"
                        />
                      ) : latest.mediaType === 'video' ? (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0A2540] text-[#00D2FF] shadow-2xs">
                          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                        </div>
                      ) : (
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl p-1 text-center text-[8px] leading-tight font-semibold text-white shadow-2xs ${getBgClass(latest.bgStyle)}`}
                        >
                          <span className="line-clamp-2">{latest.text}</span>
                        </div>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Modal Buat Status Teks */}
      {composerMode === 'text' && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setComposerMode(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071D36]/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-3xl border border-sky-100 bg-white shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-sky-100 bg-[#0A2540] px-4 py-3.5 text-white">
              <div className="flex items-center gap-2">
                <Type className="h-4.5 w-4.5 text-[#00D2FF]" aria-hidden="true" />
                <h3 className="font-display text-sm font-bold text-white">
                  {t.status.composerTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setComposerMode(null)}
                aria-label={t.common.close}
                className="flex h-8 w-8 items-center justify-center rounded-full text-sky-200 hover:bg-white/10"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>

            <form onSubmit={handlePublishTextStatus} className="space-y-3.5 p-4">
              <div
                className={`flex min-h-[160px] items-center justify-center rounded-2xl p-5 text-center text-white shadow-inner ${getBgClass(textBgId)}`}
              >
                <textarea
                  rows={4}
                  maxLength={280}
                  autoFocus
                  value={textDraft}
                  onChange={(e) => setTextDraft(e.target.value)}
                  placeholder={t.status.textPlaceholder}
                  className="w-full resize-none bg-transparent text-center text-base font-semibold text-white placeholder:text-white/65 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#52667A]">
                  {t.status.bgColorLabel}:
                </span>
                <div className="flex items-center gap-2">
                  {TEXT_STATUS_BACKGROUNDS.map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => setTextBgId(bg.id)}
                      aria-label={isEnglish ? bg.labelEn : bg.labelId}
                      className={`h-7 w-7 rounded-full ${bg.className} ${
                        textBgId === bg.id
                          ? 'ring-2 ring-[#0A2540] ring-offset-2'
                          : 'opacity-80 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {composerError && (
                <p className="text-xs font-medium text-rose-600">{composerError}</p>
              )}

              <p className="text-[11px] text-[#52667A]">
                {t.status.subtitle}
              </p>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setComposerMode(null)}
                  className="min-h-[42px] flex-1 rounded-full border border-slate-200 text-xs font-semibold text-[#52667A]"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={!textDraft.trim()}
                  className="btn-sk-primary min-h-[42px] flex-1 rounded-full text-xs font-semibold text-white disabled:opacity-50"
                >
                  {t.status.publishTextBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Buat Status Foto & Video */}
      {composerMode === 'media' && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setComposerMode(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071D36]/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-3xl border border-sky-100 bg-white shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-sky-100 bg-[#0A2540] px-4 py-3.5 text-white">
              <div className="flex items-center gap-2">
                <ImagePlus className="h-4.5 w-4.5 text-[#00D2FF]" aria-hidden="true" />
                <h3 className="font-display text-sm font-bold text-white">
                  {isEnglish ? 'Photo & Video Status (24h)' : 'Status Foto & Video (24 Jam)'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setComposerMode(null)}
                aria-label={t.common.close}
                className="flex h-8 w-8 items-center justify-center rounded-full text-sky-200 hover:bg-white/10"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>

            <form onSubmit={handlePublishMediaStatus} className="space-y-3.5 p-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*"
                onChange={(e) => void handleSelectMediaFile(e)}
                className="hidden"
              />

              {mediaPreviewUrl ? (
                <div className="relative overflow-hidden rounded-2xl bg-[#071D36]">
                  {mediaKind === 'video' ? (
                    <video
                      src={mediaPreviewUrl}
                      controls
                      playsInline
                      className="max-h-64 w-full object-contain"
                    />
                  ) : (
                    <img
                      src={mediaPreviewUrl}
                      alt={isEnglish ? 'Status preview' : 'Pratinjau status'}
                      className="max-h-64 w-full object-contain"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute right-3 bottom-3 rounded-full bg-[#0A2540]/85 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-xs hover:bg-[#0A2540]"
                  >
                    {isEnglish ? 'Change Media' : 'Ganti Media'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isPreparingMedia}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex min-h-[160px] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-sky-200 bg-[#F4FAFF] p-6 text-center transition-colors hover:bg-sky-50"
                >
                  <Camera className="h-8 w-8 text-[#0099E5]" aria-hidden="true" />
                  <p className="text-xs font-bold text-[#0A2540]">
                    {isPreparingMedia
                      ? isEnglish
                        ? 'Processing media...'
                        : 'Memproses media...'
                      : isEnglish
                        ? 'Select Short Photo or Video'
                        : 'Pilih Foto atau Video Singkat'}
                  </p>
                  <p className="text-[11px] text-[#52667A]">
                    {isEnglish
                      ? 'Supports JPG, PNG, WebP, or MP4 (max 2.5 MB) · Active for 24h'
                      : 'Mendukung JPG, PNG, WebP, atau MP4 (maks. 2,5 MB) · Berlaku 24 jam'}
                  </p>
                </button>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0A2540]">
                  {isEnglish ? 'Caption (Optional)' : 'Keterangan (Opsional)'}
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={mediaCaption}
                  onChange={(e) => setMediaCaption(e.target.value)}
                  placeholder={t.status.captionPlaceholder}
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-sky-200 bg-[#F4FAFF]/60 px-3 text-sm text-[#0A2540] focus:border-[#00B4F0] focus:bg-white focus:outline-none"
                />
              </div>

              {composerError && (
                <p className="text-xs font-medium text-rose-600">{composerError}</p>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setComposerMode(null)}
                  className="min-h-[42px] flex-1 rounded-full border border-slate-200 text-xs font-semibold text-[#52667A]"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={!mediaPreviewUrl || isPreparingMedia}
                  className="btn-sk-primary min-h-[42px] flex-1 rounded-full text-xs font-semibold text-white disabled:opacity-50"
                >
                  {t.status.publishTextBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Penampil Status (Status Viewer) */}
      {viewerFeed && viewerFeed.items[viewerIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071D36]/95 p-0 sm:p-4"
        >
          <div className="relative flex h-full w-full max-w-md flex-col overflow-hidden bg-[#071D36] text-white sm:h-[88dvh] sm:rounded-3xl sm:border sm:border-sky-400/20">
            {/* Bar Progres Atas */}
            <div className="flex items-center gap-1 px-3 pt-3">
              {viewerFeed.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="h-1 flex-1 overflow-hidden rounded-full bg-white/25"
                >
                  <div
                    className={`h-full rounded-full bg-[#00D2FF] transition-all duration-300 ${
                      idx <= viewerIndex ? 'w-full' : 'w-0'
                    }`}
                  />
                </div>
              ))}
            </div>

            {/* Header Penampil */}
            <div className="flex items-center justify-between gap-2 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar
                  name={viewerFeed.authorName}
                  colorClass={viewerFeed.authorAvatarColor}
                  photoUrl={viewerFeed.authorPhotoUrl}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-white">
                    {viewerFeed.authorName}
                  </p>
                  <p className="text-[11px] text-sky-200/80">
                    {formatThreadTimestamp(
                      viewerFeed.items[viewerIndex].createdAt,
                      now,
                      language
                    )}{' '}
                    ·{' '}
                    {formatRemaining24h(
                      viewerFeed.items[viewerIndex].expiresAt,
                      now,
                      t
                    )}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setViewerPaused((p) => !p)}
                  aria-label={
                    viewerPaused
                      ? isEnglish
                        ? 'Resume'
                        : 'Lanjutkan'
                      : isEnglish
                        ? 'Pause'
                        : 'Jeda'
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-full text-sky-100 hover:bg-white/10"
                >
                  {viewerPaused ? (
                    <Play className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Pause className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                {viewerFeed.authorId === profile.id && (
                  <button
                    type="button"
                    onClick={() =>
                      handleDeleteOwnStatus(viewerFeed.items[viewerIndex].id)
                    }
                    aria-label={t.status.deleteStatusAria}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-rose-300 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewerFeed(null)}
                  aria-label={t.common.close}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-sky-100 hover:bg-white/10"
                >
                  <X className="h-4.5 w-4.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Konten Status */}
            <div className="relative flex flex-1 items-center justify-center overflow-hidden p-5">
              {viewerFeed.items[viewerIndex].mediaType === 'text' ? (
                <div
                  className={`flex h-full w-full items-center justify-center rounded-2xl p-6 text-center ${getBgClass(viewerFeed.items[viewerIndex].bgStyle)}`}
                >
                  <p className="text-lg leading-relaxed font-semibold text-white sm:text-xl">
                    {viewerFeed.items[viewerIndex].text}
                  </p>
                </div>
              ) : viewerFeed.items[viewerIndex].mediaType === 'video' ? (
                <div className="flex w-full flex-col items-center gap-3">
                  <video
                    src={viewerFeed.items[viewerIndex].mediaDataUrl}
                    controls
                    autoPlay
                    playsInline
                    className="max-h-[60dvh] w-full rounded-2xl object-contain"
                  />
                  {viewerFeed.items[viewerIndex].caption && (
                    <p className="text-center text-sm text-sky-100">
                      {viewerFeed.items[viewerIndex].caption}
                    </p>
                  )}
                </div>
              ) : (
                <div className="flex w-full flex-col items-center gap-3">
                  <img
                    src={viewerFeed.items[viewerIndex].mediaDataUrl}
                    alt={
                      viewerFeed.items[viewerIndex].caption ||
                      (isEnglish ? 'Photo status' : 'Status foto')
                    }
                    className="max-h-[60dvh] w-full rounded-2xl object-contain"
                  />
                  {viewerFeed.items[viewerIndex].caption && (
                    <p className="text-center text-sm text-sky-100">
                      {viewerFeed.items[viewerIndex].caption}
                    </p>
                  )}
                </div>
              )}

              {/* Tombol Prev / Next jika status lebih dari 1 */}
              {viewerFeed.items.length > 1 && (
                <>
                  <button
                    type="button"
                    disabled={viewerIndex === 0}
                    onClick={() => setViewerIndex((i) => Math.max(0, i - 1))}
                    aria-label={t.status.prevStatusAria}
                    className="absolute top-1/2 left-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white disabled:opacity-20"
                  >
                    <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={viewerIndex >= viewerFeed.items.length - 1}
                    onClick={() =>
                      setViewerIndex((i) =>
                        Math.min(viewerFeed.items.length - 1, i + 1)
                      )
                    }
                    aria-label={t.status.nextStatusAria}
                    className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white disabled:opacity-20"
                  >
                    <ChevronRight className="h-5 w-5" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            {/* Balas Status (untuk status kontak) */}
            {viewerFeed.authorId !== profile.id && (
              <div className="border-t border-white/10 bg-[#0A2540] p-3">
                {replySentNotice && (
                  <p className="mb-2 text-center text-xs font-semibold text-emerald-300">
                    {t.status.replySentNotice}
                  </p>
                )}
                <form
                  onSubmit={(e) => void handleSendStatusReply(e)}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={t.status.replyPlaceholder(viewerFeed.authorName)}
                    className="min-h-[40px] flex-1 rounded-full border border-white/15 bg-white/10 px-4 text-xs text-white placeholder:text-sky-200/70 focus:border-[#00D2FF] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!replyText.trim()}
                    aria-label={t.status.sendReplyAria}
                    className="btn-sk-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-50"
                  >
                    <SendHorizontal className="h-4 w-4" aria-hidden="true" />
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

import {
  AlertTriangle,
  Camera,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Megaphone,
  Pencil,
  Play,
  Plus,
  Search,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNowTick } from '../hooks/useNowTick';
import { useLanguage } from '../i18n/LanguageContext';
import type { AppTranslations } from '../i18n/translations';
import { auth } from '../lib/firebase';
import { subscribeActiveAnnouncements } from '../services/adminService';
import { admobService } from '../services/admobService';
import {
  deleteFirestoreStatus,
  publishFirestoreStatus,
  saveUserSyncSettingsFirestore,
  subscribeActiveStatuses,
  subscribeUserSyncSettings,
} from '../services/firebaseSyncService';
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
  MessageStatusReply,
  StatusFontStyle,
  UserProfile,
  UserStatusItem,
} from '../types/messaging';
import { useRegisterBackOverlay } from '../utils/androidBackHandler';
import { rememberActiveStatusItem } from '../utils/statusReplyUtils';
import { formatThreadTimestamp } from '../utils/validation';
import { AdMobSlot } from './AdMobSlot';
import { Avatar } from './Avatar';
import {
  type GroupedStatusFeed,
  StatusViewerModal,
  TEXT_STATUS_BACKGROUNDS,
  TEXT_STATUS_FONT_OPTIONS,
  getAdaptiveStatusTextSizeClass,
  getStatusBgClass,
  getStatusFontFamilyClass,
} from './StatusViewerModal';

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
    statusReply: MessageStatusReply;
  }) => Promise<void> | void;
  adEligible?: boolean;
}

function formatRemaining24h(
  expiresAt: number,
  now: number,
  t: AppTranslations
): string {
  const diffMs = Math.max(0, expiresAt - now);
  const hours = Math.floor(diffMs / 3_600_000);
  const mins = Math.floor((diffMs % 3_600_000) / 60_000);
  if (hours >= 1) return t.status.remainingHours(hours);
  return t.status.remainingMinutes(Math.max(1, mins));
}

interface SegmentedStatusRingProps {
  items: UserStatusItem[];
  viewedIds: string[];
  isOwn?: boolean;
  name: string;
  avatarColor: string;
  photoUrl?: string;
}

function SegmentedStatusRing({
  items,
  viewedIds,
  isOwn = false,
  name,
  avatarColor,
  photoUrl,
}: SegmentedStatusRingProps) {
  const radius = 24;
  const center = 27;
  const circumference = 2 * Math.PI * radius;
  const displayItems = items.slice(0, 16);
  const count = displayItems.length;
  const gapLen = count > 1 ? Math.min(5, circumference / (count * 3)) : 0;
  const segLen = count > 0 ? Math.max(3, (circumference - count * gapLen) / count) : 0;

  return (
    <div className="relative flex h-[54px] w-[54px] shrink-0 items-center justify-center">
      <svg
        viewBox="0 0 54 54"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        {count === 0 ? (
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="#CBD5E1"
            strokeWidth={1.6}
          />
        ) : count === 1 ? (
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={
              isOwn || !viewedIds.includes(displayItems[0].id)
                ? '#00B4F0'
                : '#CBD5E1'
            }
            strokeWidth={2.5}
          />
        ) : (
          displayItems.map((item, idx) => {
            const startAngle = -90 + (idx * 360) / count;
            const isUnseen = isOwn || !viewedIds.includes(item.id);
            return (
              <circle
                key={item.id}
                cx={center}
                cy={center}
                r={radius}
                fill="none"
                stroke={isUnseen ? '#00B4F0' : '#CBD5E1'}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeDasharray={`${segLen} ${circumference}`}
                transform={`rotate(${startAngle} ${center} ${center})`}
              />
            );
          })
        )}
      </svg>
      <Avatar name={name} colorClass={avatarColor} photoUrl={photoUrl} size="md" />
    </div>
  );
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
  const [viewedSectionOpen, setViewedSectionOpen] = useState(false);
  const [viewedToggleTouched, setViewedToggleTouched] = useState(false);

  // Composer modals
  const [composerMode, setComposerMode] = useState<'text' | 'media' | null>(null);
  const [textDraft, setTextDraft] = useState('');
  const [textBgId, setTextBgId] = useState<string>(TEXT_STATUS_BACKGROUNDS[0].id);
  const [textFontStyle, setTextFontStyle] = useState<StatusFontStyle>('sans');

  const [mediaPreviewUrl, setMediaPreviewUrl] = useState<string | null>(null);
  const [mediaKind, setMediaKind] = useState<'image' | 'video'>('image');
  const [mediaCaption, setMediaCaption] = useState('');
  const [composerError, setComposerError] = useState<string | null>(null);
  const [isPreparingMedia, setIsPreparingMedia] = useState(false);

  // Status viewer session (derived live dari feed agar hapus/views selalu sinkron)
  const [viewerSession, setViewerSession] = useState<{
    authorId: string;
    initialIndex: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useRegisterBackOverlay(searchOpen, () => {
    setSearchOpen(false);
    setSearchQuery('');
  });
  useRegisterBackOverlay(composerMode !== null, () => setComposerMode(null));

  useEffect(() => {
    const initialOwn = loadActiveUserStatuses(profile.id);
    initialOwn.forEach(rememberActiveStatusItem);
    setOwnStatuses(initialOwn);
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
        items.forEach(rememberActiveStatusItem);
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

  // Daftar pembaruan status kontak yang aktif dalam 24 jam
  const contactStatusFeed = useMemo<GroupedStatusFeed[]>(() => {
    const q = searchQuery.trim().toLowerCase();

    if (connectionMode === 'firebase') {
      const privatePeerIds = new Set<string>();
      for (const thread of threads) {
        if (thread.type !== 'private') continue;
        const peerId =
          thread.peerUserId ??
          thread.participantIds?.find((id) => id !== profile.id);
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

    for (const thread of threads) {
      if (thread.type !== 'private') continue;
      const peerId = thread.peerUserId ?? thread.id;
      if (peerId === profile.id) continue;
      basePeers.push({
        uid: peerId,
        name: contacts[peerId]?.nickname?.trim() || thread.title,
        avatarColor: thread.avatarColor,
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

      rememberActiveStatusItem(item);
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

  const unviewedFeeds = useMemo(
    () => contactStatusFeed.filter((feed) => feed.hasUnviewed),
    [contactStatusFeed]
  );
  const viewedFeeds = useMemo(
    () => contactStatusFeed.filter((feed) => !feed.hasUnviewed),
    [contactStatusFeed]
  );

  // Jika belum ada pembaruan terbaru, buka bagian yang telah dilihat secara otomatis kecuali pengguna menutupnya manual
  const isViewedListVisible = viewedToggleTouched
    ? viewedSectionOpen
    : unviewedFeeds.length === 0 && viewedFeeds.length > 0;

  const ownGroupedFeed: GroupedStatusFeed | null = useMemo(
    () =>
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
        : null,
    [
      activeOwnStatuses,
      profile.id,
      profile.avatarColor,
      profile.photoURL,
      t.status.myStatusCardLabel,
    ]
  );

  const activeViewerFeed = useMemo(() => {
    if (!viewerSession) return null;
    if (viewerSession.authorId === profile.id) {
      return ownGroupedFeed;
    }
    return (
      contactStatusFeed.find((f) => f.authorId === viewerSession.authorId) ??
      null
    );
  }, [viewerSession, profile.id, ownGroupedFeed, contactStatusFeed]);

  const hasStatusOverlay = Boolean(
    composerMode !== null || activeViewerFeed !== null
  );
  useEffect(() => {
    admobService.setOverlaySuppression('status_overlay', hasStatusOverlay);
    return () => {
      admobService.setOverlaySuppression('status_overlay', false);
    };
  }, [hasStatusOverlay]);

  const markItemViewed = useCallback(
    (statusId: string) => {
      setViewedIds((prev) => {
        if (prev.includes(statusId)) return prev;
        const next = [...prev, statusId].slice(-200);
        saveViewedStatusIds(profile.id, next);
        if (connectionMode === 'firebase') {
          void saveUserSyncSettingsFirestore(profile.id, {
            viewedStatusIds: next,
          }).catch(() => {});
        }
        return next;
      });
    },
    [profile.id, connectionMode]
  );

  const openViewer = (feed: GroupedStatusFeed) => {
    const firstUnseenIdx =
      feed.authorId === profile.id
        ? 0
        : feed.items.findIndex((item) => !viewedIds.includes(item.id));
    const startIndex = firstUnseenIdx >= 0 ? firstUnseenIdx : 0;
    setViewerSession({ authorId: feed.authorId, initialIndex: startIndex });
  };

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
      fontStyle: textFontStyle,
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
    rememberActiveStatusItem(newItem);
    setOwnStatuses(next);
    setTextDraft('');
    setTextFontStyle('sans');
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
    rememberActiveStatusItem(newItem);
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

  const handleDeleteOwnStatus = useCallback(
    (statusId: string) => {
      const next = activeOwnStatuses.filter((item) => item.id !== statusId);
      setOwnStatuses(next);
      saveUserStatuses(profile.id, next);
      if (connectionMode === 'firebase') {
        void deleteFirestoreStatus(profile.id, statusId).catch(() => {});
      }
      if (next.length === 0 && viewerSession?.authorId === profile.id) {
        setViewerSession(null);
      }
    },
    [activeOwnStatuses, profile.id, connectionMode, viewerSession]
  );

  const renderFeedRow = (feed: GroupedStatusFeed) => {
    const latest = feed.items[feed.items.length - 1] ?? feed.items[0];
    return (
      <li key={feed.authorId}>
        <button
          type="button"
          onClick={() => openViewer(feed)}
          className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:bg-slate-50/75"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <SegmentedStatusRing
              items={feed.items}
              viewedIds={viewedIds}
              name={feed.authorName}
              avatarColor={feed.authorAvatarColor}
              photoUrl={feed.authorPhotoUrl}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[#0A2540]">
                {feed.authorName}
              </p>
              <p className="mt-0.5 truncate text-xs text-[#52667A] tabular-nums">
                {formatThreadTimestamp(feed.latestAt, now, language)}
                {feed.items.length > 1 ? ` · ${feed.items.length} status` : ''}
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
              className={`flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl p-1 text-center text-[8px] leading-tight text-white shadow-2xs ${getStatusBgClass(latest.bgStyle)} ${getStatusFontFamilyClass(latest.fontStyle)}`}
            >
              <span className="line-clamp-2">{latest.text}</span>
            </div>
          )}
        </button>
      </li>
    );
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-white">
      {/* Header Status */}
      <div className="flex items-center justify-between gap-2 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-2.5">
        <div>
          <h1 className="font-display text-lg font-extrabold text-[#0A2540]">
            {t.status.title}
          </h1>
          <p className="text-[11px] text-[#52667A]">{t.status.subtitle}</p>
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
              setTextFontStyle('sans');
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
          <section
            aria-label={t.status.announcementSectionTitle}
            className="space-y-2"
          >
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

        {/* Bagian 1: Status Saya (Kompak + Aksi Cepat Teks & Foto/Video) */}
        <section aria-label={t.status.myStatusCardLabel}>
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-sky-100 bg-[#F4FAFF]/80 px-3 py-2.5">
            <button
              type="button"
              onClick={() => {
                if (ownGroupedFeed) {
                  openViewer(ownGroupedFeed);
                } else {
                  setComposerError(null);
                  setTextFontStyle('sans');
                  setComposerMode('text');
                }
              }}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              <div className="relative shrink-0">
                <SegmentedStatusRing
                  items={activeOwnStatuses}
                  viewedIds={viewedIds}
                  isOwn
                  name={profile.displayName}
                  avatarColor={profile.avatarColor}
                  photoUrl={profile.photoURL}
                />
                <span className="absolute right-0 bottom-0 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-[#00B4F0] text-white shadow-xs">
                  <Plus className="h-3 w-3" aria-hidden="true" />
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] font-bold text-[#0A2540]">
                  {t.status.myStatusCardLabel}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-[#52667A] tabular-nums">
                  {activeOwnStatuses.length > 0
                    ? `${activeOwnStatuses.length} status · ${formatThreadTimestamp(
                        activeOwnStatuses[0].createdAt,
                        now,
                        language
                      )}`
                    : isEnglish
                      ? 'Tap to add update'
                      : 'Ketuk untuk tambah'}
                </p>
              </div>
            </button>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setComposerError(null);
                  setTextFontStyle('sans');
                  setComposerMode('text');
                }}
                aria-label={isEnglish ? 'Create text status' : 'Buat status teks'}
                className="flex min-h-[36px] items-center gap-1 rounded-xl border border-sky-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0A2540] transition-colors hover:bg-sky-50"
              >
                <Type className="h-3.5 w-3.5 shrink-0 text-[#0099E5]" aria-hidden="true" />
                <span>{isEnglish ? 'Text' : 'Teks'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setComposerError(null);
                  setMediaPreviewUrl(null);
                  setMediaCaption('');
                  setComposerMode('media');
                }}
                aria-label={
                  isEnglish ? 'Create photo or video status' : 'Buat status foto atau video'
                }
                className="btn-sk-primary flex min-h-[36px] items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-xs"
              >
                <ImagePlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{isEnglish ? 'Photo/Video' : 'Foto/Video'}</span>
              </button>
            </div>
          </div>
        </section>

        <AdMobSlot
          slotKey="updates_native"
          page="updates"
          eligible={adEligible && !hasStatusOverlay}
        />

        {/* Bagian 2: Pembaruan Terbaru */}
        <section aria-label={t.status.sectionUnseen}>
          <div className="mb-1.5 flex items-center justify-between">
            <h2 className="text-[11px] font-bold tracking-wider text-[#52667A] uppercase">
              {t.status.sectionUnseen}
            </h2>
            {unviewedFeeds.length > 0 && (
              <span className="text-[11px] text-[#52667A] tabular-nums">
                {unviewedFeeds.length}
              </span>
            )}
          </div>

          {unviewedFeeds.length === 0 && viewedFeeds.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-sky-200 px-4 py-8 text-center">
              <p className="text-xs font-semibold text-[#0A2540]">
                {searchQuery ? t.common.noResults : t.status.emptyFeed}
              </p>
              <p className="mt-1 text-[11px] text-[#52667A]">
                {t.status.emptyFeedHint}
              </p>
            </div>
          ) : unviewedFeeds.length === 0 ? (
            <p className="py-2 text-xs text-[#52667A]">
              {isEnglish
                ? 'All recent contact status updates have been viewed.'
                : 'Semua pembaruan status terbaru telah dilihat.'}
            </p>
          ) : (
            <ul role="list" className="divide-y divide-slate-100/90">
              {unviewedFeeds.map(renderFeedRow)}
            </ul>
          )}
        </section>

        {/* Bagian 3: Pembaruan yang Telah Dilihat (Dapat Diciutkan) */}
        {viewedFeeds.length > 0 && (
          <section
            aria-label={
              isEnglish ? 'Viewed updates' : 'Pembaruan yang telah dilihat'
            }
          >
            <button
              type="button"
              onClick={() => {
                setViewedToggleTouched(true);
                setViewedSectionOpen(!isViewedListVisible);
              }}
              aria-expanded={isViewedListVisible}
              className="flex min-h-[38px] w-full items-center justify-between py-1 text-left"
            >
              <span className="text-[11px] font-bold tracking-wider text-[#52667A] uppercase">
                {isEnglish
                  ? 'Viewed updates'
                  : 'Pembaruan yang telah dilihat'}{' '}
                ({viewedFeeds.length})
              </span>
              <span className="flex h-7 w-7 items-center justify-center rounded-full text-[#52667A] hover:bg-slate-100">
                {isViewedListVisible ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
            </button>

            {isViewedListVisible && (
              <ul role="list" className="mt-1 divide-y divide-slate-100/90">
                {viewedFeeds.map(renderFeedRow)}
              </ul>
            )}
          </section>
        )}
      </div>

      {/* Modal Buat Status Teks (dengan pemilih gaya font & ukuran adaptif) */}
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
                className={`flex min-h-[190px] items-center justify-center rounded-2xl p-5 text-center text-white shadow-inner ${getStatusBgClass(textBgId)}`}
              >
                <textarea
                  rows={4}
                  maxLength={280}
                  autoFocus
                  value={textDraft}
                  onChange={(e) => setTextDraft(e.target.value)}
                  placeholder={t.status.textPlaceholder}
                  className={`w-full resize-none bg-transparent text-center text-white placeholder:text-base placeholder:font-medium placeholder:text-white/65 focus:outline-none ${getStatusFontFamilyClass(textFontStyle)} ${
                    textDraft.trim()
                      ? getAdaptiveStatusTextSizeClass(textDraft)
                      : 'text-xl leading-snug'
                  }`}
                />
              </div>

              {/* Pemilih Warna Latar */}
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

              {/* Pemilih Gaya Font */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#52667A]">
                  {isEnglish ? 'Font:' : 'Gaya Teks:'}
                </span>
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  {TEXT_STATUS_FONT_OPTIONS.map((fontOpt) => {
                    const selected = textFontStyle === fontOpt.id;
                    return (
                      <button
                        key={fontOpt.id}
                        type="button"
                        onClick={() => setTextFontStyle(fontOpt.id)}
                        className={`min-h-[32px] rounded-xl px-2.5 py-1 text-xs transition-colors ${fontOpt.className} ${
                          selected
                            ? 'bg-[#0A2540] text-white shadow-2xs'
                            : 'border border-slate-200 bg-slate-50 text-[#0A2540] hover:bg-sky-50'
                        }`}
                      >
                        {isEnglish ? fontOpt.labelEn : fontOpt.labelId}
                      </button>
                    );
                  })}
                </div>
              </div>

              {composerError && (
                <p className="text-xs font-medium text-rose-600">{composerError}</p>
              )}

              <p className="text-[11px] text-[#52667A]">{t.status.subtitle}</p>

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
                  {isEnglish
                    ? 'Photo & Video Status (24h)'
                    : 'Status Foto & Video (24 Jam)'}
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

      {/* Penampil Status Layar Penuh */}
      <StatusViewerModal
        feed={activeViewerFeed}
        initialIndex={viewerSession?.initialIndex ?? 0}
        profile={profile}
        connectionMode={connectionMode}
        now={now}
        formatRemaining24h={(expiresAt) => formatRemaining24h(expiresAt, now, t)}
        onMarkViewed={markItemViewed}
        onDeleteOwnStatus={handleDeleteOwnStatus}
        onReplyToStatus={onReplyToStatus}
        onClose={() => setViewerSession(null)}
      />
    </div>
  );
}

import { Capacitor } from '@capacitor/core';
import {
  ArrowLeft,
  Bug,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  HelpCircle,
  Info,
  Lightbulb,
  Lock,
  Megaphone,
  MessageSquarePlus,
  PhoneCall,
  Send,
  Share2,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  SMESSAGING_ANDROID_APK_FILENAME,
  SMESSAGING_ANDROID_APK_URL,
} from '../config/appLinks';
import { useLanguage } from '../i18n/LanguageContext';
import { auth } from '../lib/firebase';
import {
  clearOwnFeedbackFirestore,
  submitFeedbackFirestore,
  subscribeOwnFeedback,
} from '../services/firebaseSyncService';
import type {
  AppGlobalConfig,
  ConnectionMode,
  FeedbackEntry,
  UserProfile,
} from '../types/messaging';
import { BrandWordmark } from './BrandLogo';
import { LegalDocumentModalContent } from './LegalDocumentView';

export type HelpAboutModalTopic =
  | 'help'
  | 'feedback'
  | 'policy'
  | 'about'
  | 'licenses'
  | 'sponsor'
  | null;

interface HelpAndAboutModalsProps {
  topic: HelpAboutModalTopic;
  profile: UserProfile;
  connectionMode?: ConnectionMode;
  appConfig?: AppGlobalConfig;
  isEnglish?: boolean;
  onSelectTopic: (topic: HelpAboutModalTopic) => void;
  onClose: () => void;
}

const FEEDBACK_STORAGE_KEY = 'smessaging_feedback_v1';
const APP_VERSION_LABEL = '1.0.0';
const APP_BUILD_LABEL = '1';

const OPEN_SOURCE_LICENSES: Array<{
  name: string;
  version: string;
  license: string;
  summaryId: string;
  summaryEn: string;
}> = [
  {
    name: 'React & React DOM',
    version: '19.0.1',
    license: 'MIT',
    summaryId: 'Pustaka antarmuka pengguna deklaratif untuk Web dan WebView.',
    summaryEn: 'Declarative user interface library for Web and WebView.',
  },
  {
    name: 'TypeScript',
    version: '7.0.2',
    license: 'Apache-2.0',
    summaryId: 'Pemeriksaan tipe statis untuk keandalan kode aplikasi.',
    summaryEn: 'Static type checking for reliable application code.',
  },
  {
    name: 'Tailwind CSS',
    version: '4.3.3',
    license: 'MIT',
    summaryId: 'Kerangka utilitas CSS responsif dan sistem desain.',
    summaryEn: 'Responsive utility-first CSS framework and design system.',
  },
  {
    name: 'Vite & Vite Plugin PWA',
    version: '8.3.0 / 2.0.0',
    license: 'MIT',
    summaryId: 'Alat build modern, bundler, serta dukungan Progressive Web App.',
    summaryEn: 'Modern build tooling, bundler, and Progressive Web App support.',
  },
  {
    name: 'Firebase Web SDK',
    version: '13.4.0',
    license: 'Apache-2.0',
    summaryId:
      'Layanan autentikasi pengguna, sinkronisasi pesan Cloud Firestore, dan pensinyalan.',
    summaryEn:
      'User authentication, Cloud Firestore message sync, and signaling services.',
  },
  {
    name: 'Capacitor & Capacitor Android',
    version: '8.6.3',
    license: 'MIT',
    summaryId: 'Runtime jembatan aplikasi native Android dan akses kapabilitas perangkat.',
    summaryEn: 'Native Android bridge runtime and device capability access.',
  },
  {
    name: 'Capacitor Local Notifications',
    version: '8.3.1',
    license: 'MIT',
    summaryId: 'Pengelolaan notifikasi pesan dan panggilan lokal di perangkat Android.',
    summaryEn: 'Local message and call notification handling on Android devices.',
  },
  {
    name: 'Lucide React',
    version: '0.546.0',
    license: 'ISC',
    summaryId: 'Koleksi ikon vektor ringan untuk navigasi dan kontrol aplikasi.',
    summaryEn: 'Lightweight vector icon collection for app navigation and controls.',
  },
  {
    name: 'Motion',
    version: '12.23.24',
    license: 'MIT',
    summaryId: 'Pustaka transisi dan animasi antarmuka.',
    summaryEn: 'UI animation and transition library.',
  },
];

function loadSavedFeedback(): FeedbackEntry[] {
  try {
    const raw = window.localStorage.getItem(FEEDBACK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveFeedbackList(entries: FeedbackEntry[]): void {
  try {
    window.localStorage.setItem(
      FEEDBACK_STORAGE_KEY,
      JSON.stringify(entries.slice(0, 20))
    );
  } catch {
    // Abaikan jika penyimpanan lokal penuh.
  }
}

async function copyText(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback ke execCommand.
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function formatFeedbackReport(entry: FeedbackEntry, english: boolean): string {
  const kindLabel =
    entry.kind === 'bug'
      ? english
        ? 'Bug / Issue Report'
        : 'Laporan Bug / Kendala'
      : english
        ? 'Feature Suggestion'
        : 'Saran Fitur';
  return [
    `[SMessaging - ${kindLabel}]`,
    `${english ? 'Title' : 'Judul'}: ${entry.title}`,
    `${english ? 'Details' : 'Detail'}: ${entry.details}`,
    `${english ? 'Reporter' : 'Pelapor'}: ${entry.reporterName}`,
    `${english ? 'App Version' : 'Versi Aplikasi'}: ${entry.appVersion}`,
    `Platform: ${entry.platform}`,
    `${english ? 'Time' : 'Waktu'}: ${new Date(entry.createdAt).toLocaleString(english ? 'en-US' : 'id-ID')}`,
  ].join('\n');
}

export function HelpAndAboutModals({
  topic,
  profile,
  connectionMode = 'simulasi_lokal',
  appConfig,
  isEnglish,
  onSelectTopic,
  onClose,
}: HelpAndAboutModalsProps) {
  const { isEnglish: ctxIsEnglish, t } = useLanguage();
  const english = isEnglish !== undefined ? isEnglish : ctxIsEnglish;
  const [policyTab, setPolicyTab] = useState<'privacy' | 'terms'>('privacy');
  const [feedbackKind, setFeedbackKind] = useState<'bug' | 'suggestion'>('bug');
  const [feedbackTitle, setFeedbackTitle] = useState('');
  const [feedbackDetails, setFeedbackDetails] = useState('');
  const [savedEntries, setSavedEntries] = useState<FeedbackEntry[]>(() =>
    loadSavedFeedback()
  );
  const [lastSubmitted, setLastSubmitted] = useState<FeedbackEntry | null>(null);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

  useEffect(() => {
    if (topic === 'feedback') {
      setSavedEntries(loadSavedFeedback());
      setFeedbackNotice(null);
      setLastSubmitted(null);
    }
    if (topic === 'policy') {
      setPolicyTab('privacy');
    }

    if (
      topic !== 'feedback' ||
      connectionMode !== 'firebase' ||
      !profile.id ||
      auth?.currentUser?.uid !== profile.id
    ) {
      return;
    }

    const unsub = subscribeOwnFeedback(
      profile.id,
      (remoteEntries) => {
        setSavedEntries((prev) => {
          const map = new Map<string, FeedbackEntry>();
          for (const item of remoteEntries) {
            map.set(item.id, item);
          }
          for (const localItem of prev) {
            if (!map.has(localItem.id) && !localItem.syncedToFirebase) {
              map.set(localItem.id, localItem);
            }
          }
          const merged = Array.from(map.values())
            .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
            .slice(0, 20);
          saveFeedbackList(merged);
          return merged;
        });
      },
      () => {}
    );

    return () => unsub();
  }, [topic, connectionMode, profile.id]);

  if (!topic) return null;

  const platformLabel = Capacitor.isNativePlatform() ? 'Android (Capacitor)' : 'Web';
  const defaultVersionFullLabel = `${APP_VERSION_LABEL} (Build ${APP_BUILD_LABEL})`;
  const customVersionLabel = appConfig?.apkVersionLabel?.trim() || '';
  const versionFullLabel =
    customVersionLabel && customVersionLabel !== 'v1.0.0 (Build 1)'
      ? customVersionLabel
      : defaultVersionFullLabel;
  const rawApkUrl = appConfig?.apkDownloadUrl?.trim() || '';
  const resolvedApkUrl = /^https:\/\//i.test(rawApkUrl)
    ? rawApkUrl
    : SMESSAGING_ANDROID_APK_URL;
  const resolvedApkFilename =
    resolvedApkUrl === SMESSAGING_ANDROID_APK_URL
      ? SMESSAGING_ANDROID_APK_FILENAME
      : resolvedApkUrl.split('/').pop()?.split('?')[0] ||
        SMESSAGING_ANDROID_APK_FILENAME;
  const isDirectApkFile = /\.apk($|\?)/i.test(resolvedApkUrl);

  const sponsorConfig = appConfig?.sponsorConfig;
  const customSponsorTitle = sponsorConfig?.title?.trim() || '';
  const customSponsorDesc = sponsorConfig?.description?.trim() || '';
  const customSponsorCtaLabel =
    sponsorConfig?.ctaLabel?.trim() ||
    (english ? 'Visit Partner' : 'Kunjungi Mitra');
  const rawSponsorUrl = sponsorConfig?.ctaUrl?.trim() || '';
  const safeSponsorCtaUrl = /^https?:\/\//i.test(rawSponsorUrl)
    ? rawSponsorUrl
    : '';

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = feedbackTitle.trim();
    const cleanDetails = feedbackDetails.trim();
    if (!cleanTitle || !cleanDetails) return;

    const entry: FeedbackEntry = {
      id: `fb_${Date.now()}`,
      kind: feedbackKind,
      title: cleanTitle,
      details: cleanDetails,
      createdAt: new Date().toISOString(),
      reporterUid: profile.id,
      reporterName:
        profile.displayName ||
        profile.email ||
        profile.phoneNumber ||
        profile.id,
      appVersion: versionFullLabel,
      platform: platformLabel,
      syncedToFirebase: false,
    };

    let syncedToFirebase = false;
    if (connectionMode === 'firebase') {
      try {
        syncedToFirebase = await submitFeedbackFirestore(profile.id, entry);
      } catch {
        syncedToFirebase = false;
      }
    }

    const finalizedEntry: FeedbackEntry = {
      ...entry,
      syncedToFirebase,
    };

    const nextEntries = [finalizedEntry, ...savedEntries].slice(0, 20);
    setSavedEntries(nextEntries);
    saveFeedbackList(nextEntries);
    setLastSubmitted(finalizedEntry);
    setFeedbackTitle('');
    setFeedbackDetails('');

    const formatted = formatFeedbackReport(finalizedEntry, english);
    const copied = await copyText(formatted);
    if (syncedToFirebase) {
      setFeedbackNotice(
        copied
          ? english
            ? 'Feedback synced to Firebase and copied to clipboard.'
            : 'Masukan tersinkronisasi ke Firebase dan disalin ke papan klip.'
          : english
            ? 'Feedback synced to Firebase.'
            : 'Masukan berhasil disimpan dan disinkronkan ke Firebase.'
      );
    } else {
      setFeedbackNotice(
        copied
          ? english
            ? 'Feedback saved locally and copied to clipboard for reporting.'
            : 'Masukan tersimpan di perangkat dan otomatis disalin ke papan klip.'
          : english
            ? 'Feedback saved on this device. Use Copy or Share below to send it.'
            : 'Masukan tersimpan di perangkat. Gunakan tombol Salin atau Bagikan di bawah.'
      );
    }
  };

  const handleCopyReport = async (entry: FeedbackEntry) => {
    const ok = await copyText(formatFeedbackReport(entry, english));
    setFeedbackNotice(
      ok
        ? english
          ? 'Feedback report copied to clipboard.'
          : 'Laporan masukan disalin ke papan klip.'
        : english
          ? 'Failed to copy report.'
          : 'Gagal menyalin laporan.'
    );
  };

  const handleShareReport = async (entry: FeedbackEntry) => {
    const text = formatFeedbackReport(entry, english);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: english
            ? `SMessaging Feedback: ${entry.title}`
            : `Masukan SMessaging: ${entry.title}`,
          text,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }
    const ok = await copyText(text);
    setFeedbackNotice(
      ok
        ? english
          ? 'Share sheet unavailable; report copied to clipboard.'
          : 'Menu berbagi tidak tersedia; laporan disalin ke papan klip.'
        : english
          ? 'Unable to share report on this device.'
          : 'Perangkat belum mendukung berbagi langsung.'
    );
  };

  const handleClearSavedFeedback = () => {
    setSavedEntries([]);
    setLastSubmitted(null);
    saveFeedbackList([]);
    if (connectionMode === 'firebase') {
      void clearOwnFeedbackFirestore(profile.id).catch(() => {});
    }
    setFeedbackNotice(
      english
        ? 'Feedback history cleared.'
        : 'Riwayat masukan dibersihkan.'
    );
  };

  const helpItems = english
    ? [
        {
          icon: Send,
          title: 'Messaging, Replies & Sharing',
          body: 'Send text or photos, react with emojis, swipe/tap a message to quote-reply, copy text, or forward/share messages to other chats or external apps.',
        },
        {
          icon: PhoneCall,
          title: 'Voice & Video Calls',
          body: 'Tap the phone or video icon inside an active 1-on-1 chat. Allow camera, microphone, and notification permissions on Android for clear calls.',
        },
        {
          icon: Users,
          title: 'Contacts & Groups',
          body: 'Use the Contacts tab to edit local contact nicknames or delete contacts. Create groups via New Chat; only group creators or active Admins can delete a group.',
        },
        {
          icon: ShieldCheck,
          title: 'Account Approval & Sync',
          body: 'New accounts remain pending until verified by an active Admin. Refresh local cache in Settings if chat lists need re-syncing without signing out.',
        },
      ]
    : [
        {
          icon: Send,
          title: 'Pesan, Kutipan & Berbagi',
          body: 'Kirim teks atau lampiran foto, beri reaksi emoji, ketuk pesan untuk balas kutipan, salin teks, atau tekan Bagikan untuk meneruskan ke obrolan lain maupun aplikasi luar.',
        },
        {
          icon: PhoneCall,
          title: 'Panggilan Suara & Video HD',
          body: 'Ketuk ikon telepon atau kamera di ruang obrolan privat aktif. Pastikan izin mikrofon, kamera, serta notifikasi aktif di Android agar suara dan video tampil optimal.',
        },
        {
          icon: Users,
          title: 'Kontak & Grup',
          body: 'Buka tab Kontak untuk mengubah nama panggilan lokal atau menghapus kontak. Buat grup lewat tombol obrolan baru; hanya pembuat grup atau Admin aktif yang dapat menghapus grup.',
        },
        {
          icon: ShieldCheck,
          title: 'Persetujuan Akun & Sinkronisasi',
          body: 'Akun baru menunggu verifikasi Admin sebelum aktif. Gunakan Segarkan Penyimpanan Lokal jika ingin memuat ulang cache perangkat tanpa keluar dari akun.',
        },
      ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-about-modal-title"
      onClick={onClose}
      className="absolute inset-0 z-30 flex items-center justify-center bg-[#071D36]/65 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-sky-100 bg-white shadow-2xl"
      >
        <header className="flex items-center justify-between gap-2 border-b border-sky-100 bg-[#0A2540] px-4 py-3.5 text-white">
          <div className="flex min-w-0 items-center gap-2">
            {topic === 'licenses' && (
              <button
                type="button"
                onClick={() => onSelectTopic('about')}
                aria-label={english ? 'Back to App Info' : 'Kembali ke Info Aplikasi'}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sky-200 hover:bg-white/10 hover:text-white"
              >
                <ArrowLeft className="h-4.5 w-4.5" aria-hidden="true" />
              </button>
            )}
            <div className="flex min-w-0 items-center gap-2">
              {topic === 'help' && <HelpCircle className="h-4.5 w-4.5 shrink-0 text-[#00D2FF]" aria-hidden="true" />}
              {topic === 'feedback' && <MessageSquarePlus className="h-4.5 w-4.5 shrink-0 text-[#00D2FF]" aria-hidden="true" />}
              {topic === 'policy' && <Lock className="h-4.5 w-4.5 shrink-0 text-[#00D2FF]" aria-hidden="true" />}
              {topic === 'about' && <Info className="h-4.5 w-4.5 shrink-0 text-[#00D2FF]" aria-hidden="true" />}
              {topic === 'licenses' && <FileCode2 className="h-4.5 w-4.5 shrink-0 text-[#00D2FF]" aria-hidden="true" />}
              {topic === 'sponsor' && <Megaphone className="h-4.5 w-4.5 shrink-0 text-[#00D2FF]" aria-hidden="true" />}
              <h3
                id="help-about-modal-title"
                className="font-display truncate text-base font-bold text-white"
              >
                {topic === 'help' && (english ? 'Help Center' : 'Pusat Bantuan')}
                {topic === 'feedback' && (english ? 'Send Feedback' : 'Kirim Masukan')}
                {topic === 'policy' &&
                  (english
                    ? 'Privacy Policy & Terms'
                    : 'Kebijakan Privasi & Ketentuan')}
                {topic === 'about' && (english ? 'App Info & Licenses' : 'Info Aplikasi & Lisensi')}
                {topic === 'licenses' &&
                  (english ? 'Open-Source Licenses' : 'Lisensi Open-Source')}
                {topic === 'sponsor' && t.sponsor.modalTitle}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={english ? 'Close modal' : 'Tutup jendela'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sky-200 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </header>

        <div className="custom-scrollbar flex-1 overflow-y-auto p-4 sm:p-5">
          {topic === 'help' && (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-[#52667A]">
                {english
                  ? 'Quick guide to using messaging, voice/video calls, groups, and account verification on SMessaging.'
                  : 'Panduan singkat penggunaan pesan, panggilan suara/video, kontak & grup, serta persetujuan akun SMessaging.'}
              </p>

              {helpItems.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-sky-100 bg-[#F4FAFF]/75 p-3.5"
                  >
                    <div className="flex items-center gap-2 text-sm font-bold text-[#0A2540]">
                      <Icon className="h-4 w-4 shrink-0 text-[#0099E5]" aria-hidden="true" />
                      <span>{item.title}</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#52667A]">
                      {item.body}
                    </p>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => onSelectTopic('feedback')}
                className="flex w-full items-center justify-center gap-2 rounded-full border border-sky-200 bg-white px-4 py-2.5 text-xs font-semibold text-[#0099E5] transition-colors hover:bg-sky-50"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {english
                    ? 'Still need help? Send Feedback'
                    : 'Menemukan kendala? Kirim Masukan'}
                </span>
              </button>
            </div>
          )}

          {topic === 'feedback' && (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-[#52667A]">
                {english
                  ? 'Report a bug or suggest a feature improvement. Reports are saved locally and automatically copied so you can paste or share them directly with the team.'
                  : 'Laporkan kendala teknis atau tulis saran fitur baru. Laporan otomatis tersimpan di perangkat dan disalin agar mudah dibagikan ke tim dukungan resmi.'}
              </p>

              <form onSubmit={(e) => void handleSubmitFeedback(e)} className="space-y-3">
                <div>
                  <span className="block text-xs font-semibold text-[#0A2540]">
                    {english ? 'Feedback Type' : 'Jenis Masukan'}
                  </span>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFeedbackKind('bug')}
                      aria-pressed={feedbackKind === 'bug'}
                      className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                        feedbackKind === 'bug'
                          ? 'border-[#00B4F0] bg-[#E0F2FE] text-[#0A2540]'
                          : 'border-sky-100 bg-[#F4FAFF]/70 text-[#52667A] hover:bg-sky-50'
                      }`}
                    >
                      <Bug className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
                      <span>{english ? 'Bug / Issue' : 'Bug / Kendala'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFeedbackKind('suggestion')}
                      aria-pressed={feedbackKind === 'suggestion'}
                      className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                        feedbackKind === 'suggestion'
                          ? 'border-[#00B4F0] bg-[#E0F2FE] text-[#0A2540]'
                          : 'border-sky-100 bg-[#F4FAFF]/70 text-[#52667A] hover:bg-sky-50'
                      }`}
                    >
                      <Lightbulb className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                      <span>{english ? 'Suggestion' : 'Saran Fitur'}</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="feedback-title"
                    className="block text-xs font-semibold text-[#0A2540]"
                  >
                    {english ? 'Short Summary' : 'Judul Singkat'}
                  </label>
                  <input
                    id="feedback-title"
                    type="text"
                    required
                    maxLength={80}
                    value={feedbackTitle}
                    onChange={(e) => setFeedbackTitle(e.target.value)}
                    placeholder={
                      english
                        ? 'Example: Video call audio delay on cellular network'
                        : 'Contoh: Suara panggilan video terputus saat berpindah jaringan'
                    }
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-sky-200 bg-[#F4FAFF]/60 px-3 text-sm text-[#0A2540] focus:border-[#00B4F0] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="feedback-details"
                    className="block text-xs font-semibold text-[#0A2540]"
                  >
                    {english ? 'Details & Reproduction Steps' : 'Detail & Langkah Kejadian'}
                  </label>
                  <textarea
                    id="feedback-details"
                    rows={4}
                    required
                    maxLength={1000}
                    value={feedbackDetails}
                    onChange={(e) => setFeedbackDetails(e.target.value)}
                    placeholder={
                      english
                        ? 'Describe what happened, expected behavior, and device model...'
                        : 'Jelaskan kendala yang dialami, langkah kejadian, atau saran perbaikan...'
                    }
                    className="mt-1 w-full resize-none rounded-xl border border-sky-200 bg-[#F4FAFF]/60 px-3 py-2 text-sm text-[#0A2540] focus:border-[#00B4F0] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20"
                  />
                </div>

                <div className="rounded-xl border border-sky-100 bg-[#F4FAFF] px-3 py-2 text-[11px] text-[#52667A]">
                  {english ? 'Auto info:' : 'Info otomatis:'}{' '}
                  <strong className="text-[#0A2540]">SMessaging v{versionFullLabel}</strong> ·{' '}
                  {platformLabel}
                </div>

                <button
                  type="submit"
                  disabled={!feedbackTitle.trim() || !feedbackDetails.trim()}
                  className="btn-sk-primary flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-white shadow-xs disabled:opacity-50"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>{english ? 'Save & Copy Report' : 'Simpan & Salin Masukan'}</span>
                </button>
              </form>

              {feedbackNotice && (
                <div
                  role="status"
                  className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900"
                >
                  <div className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                    <span className="font-medium">{feedbackNotice}</span>
                  </div>
                  {lastSubmitted && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyReport(lastSubmitted)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100/60"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{english ? 'Copy Again' : 'Salin Ulang'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleShareReport(lastSubmitted)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100/60"
                      >
                        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{english ? 'Share Report' : 'Bagikan Laporan'}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {savedEntries.length > 0 && (
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-[#0A2540]">
                      {english
                        ? `Saved Feedback (${savedEntries.length})`
                        : `Riwayat Masukan Tersimpan (${savedEntries.length})`}
                    </p>
                    <button
                      type="button"
                      onClick={handleClearSavedFeedback}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>{english ? 'Clear' : 'Bersihkan'}</span>
                    </button>
                  </div>
                  <div className="space-y-2">
                    {savedEntries.slice(0, 3).map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-sky-100 bg-[#F4FAFF]/60 p-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#0A2540]">
                              {item.kind === 'bug'
                                ? '[Bug] '
                                : english
                                  ? '[Suggestion] '
                                  : '[Saran] '}
                              {item.title}
                            </p>
                            <p className="mt-0.5 line-clamp-2 text-[11px] text-[#52667A]">
                              {item.details}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleCopyReport(item)}
                            aria-label={english ? 'Copy this report' : 'Salin laporan ini'}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-sky-200 bg-white text-[#0099E5] hover:bg-sky-50"
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {topic === 'policy' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#F4FAFF] p-1">
                <button
                  type="button"
                  onClick={() => setPolicyTab('privacy')}
                  aria-pressed={policyTab === 'privacy'}
                  className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold transition-colors ${
                    policyTab === 'privacy'
                      ? 'bg-white text-[#0A2540] shadow-xs'
                      : 'text-[#52667A] hover:text-[#0A2540]'
                  }`}
                >
                  {english ? 'Privacy Policy' : 'Kebijakan Privasi'}
                </button>
                <button
                  type="button"
                  onClick={() => setPolicyTab('terms')}
                  aria-pressed={policyTab === 'terms'}
                  className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold transition-colors ${
                    policyTab === 'terms'
                      ? 'bg-white text-[#0A2540] shadow-xs'
                      : 'text-[#52667A] hover:text-[#0A2540]'
                  }`}
                >
                  {english ? 'Terms of Service' : 'Ketentuan Layanan'}
                </button>
              </div>

              <LegalDocumentModalContent
                initialType={policyTab}
                isEnglish={english}
              />
            </div>
          )}

          {topic === 'about' && (
            <div className="space-y-4 text-center">
              <div className="rounded-3xl border border-sky-100 bg-[#F4FAFF] px-5 py-6">
                <BrandWordmark size="lg" showMark showTagline />
                <div className="mt-3 inline-flex items-center rounded-full border border-sky-200 bg-white px-3 py-1 text-xs font-semibold text-[#0A2540] tabular-nums">
                  {english ? 'Version' : 'Versi'} {versionFullLabel}
                </div>
                <p className="mt-3 text-xs leading-relaxed text-[#52667A]">
                  {english
                    ? 'Real-time messaging, group collaboration, and HD voice/video calling platform across Web & Android.'
                    : 'Aplikasi komunikasi real-time untuk pesan instan, grup, berbagi media, serta panggilan suara & video HD lintas Web dan Android.'}
                </p>
              </div>

              <div className="rounded-2xl border border-sky-100 bg-white p-3.5 text-left text-xs text-[#52667A]">
                <div className="flex items-center justify-between py-1">
                  <span>{english ? 'Application Name' : 'Nama Aplikasi'}</span>
                  <span className="font-semibold text-[#0A2540]">SMessaging</span>
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 py-1.5">
                  <span>Tagline</span>
                  <span className="font-semibold text-[#0099E5]">Global Connection</span>
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 py-1.5">
                  <span>{english ? 'Version & Build' : 'Versi / Build'}</span>
                  <span className="font-semibold text-[#0A2540] tabular-nums">
                    {versionFullLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 py-1.5">
                  <span>{english ? 'Publisher' : 'Penerbit'}</span>
                  <span className="font-semibold text-[#0A2540]">
                    PT Media Samudera Kepri
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-slate-100 py-1.5">
                  <span>{english ? 'Official Website' : 'Situs Resmi'}</span>
                    <a
                    href="https://smessaging.web.id"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="truncate font-mono font-semibold text-[#0099E5] hover:underline"
                  >
                    smessaging.web.id
                  </a>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-slate-100 py-1.5">
                  <span>{english ? 'Web App' : 'Aplikasi Web'}</span>
                  <a
                    href="https://app.smessaging.web.id"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="truncate font-mono font-semibold text-[#0099E5] hover:underline"
                  >
                    app.smessaging.web.id
                  </a>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-slate-100 py-1.5">
                  <span>{english ? 'Android APK' : 'Unduh APK Android'}</span>
                  <a
                    href={resolvedApkUrl}
                    download={isDirectApkFile ? resolvedApkFilename : undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="truncate font-mono font-semibold text-[#0099E5] hover:underline"
                  >
                    {resolvedApkFilename}
                  </a>
                </div>
              </div>

              <a
                href={resolvedApkUrl}
                download={isDirectApkFile ? resolvedApkFilename : undefined}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-sk-primary flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white shadow-xs"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>
                  {english
                    ? `Download ${resolvedApkFilename}`
                    : `Unduh ${resolvedApkFilename}`}
                </span>
              </a>

              <button
                type="button"
                onClick={() => onSelectTopic('policy')}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full border border-sky-200 bg-white px-4 py-2 text-xs font-semibold text-[#52667A] transition-colors hover:bg-slate-50"
              >
                <Lock className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                <span>{english ? 'Privacy Policy & Terms' : 'Kebijakan Privasi & Ketentuan'}</span>
              </button>

              <div className="space-y-2.5 pt-2 text-left">
                <div className="flex items-center gap-2">
                  <FileCode2 className="h-4 w-4 shrink-0 text-[#0099E5]" aria-hidden="true" />
                  <h4 className="text-xs font-bold tracking-wide text-[#0A2540] uppercase">
                    {english ? 'Open-Source Licenses' : 'Lisensi Open-Source'}
                  </h4>
                </div>
                <p className="text-[11px] leading-relaxed text-[#52667A]">
                  {english
                    ? 'SMessaging uses the following third-party open-source packages:'
                    : 'SMessaging dibangun menggunakan pustaka dan komponen open-source pihak ketiga berikut:'}
                </p>
                <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-sky-100 bg-white">
                  {OPEN_SOURCE_LICENSES.map((pkg) => (
                    <div key={pkg.name} className="p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-[#0A2540]">
                          {pkg.name}{' '}
                          <span className="font-normal text-[#52667A] tabular-nums">
                            v{pkg.version}
                          </span>
                        </p>
                        <span className="shrink-0 rounded-full bg-[#E0F2FE] px-2 py-0.5 text-[10px] font-bold text-[#0A2540]">
                          {pkg.license}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#52667A]">
                        {english ? pkg.summaryEn : pkg.summaryId}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {topic === 'licenses' && (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-[#52667A]">
                {english
                  ? 'SMessaging uses the following third-party open-source packages:'
                  : 'SMessaging dibangun menggunakan pustaka dan komponen open-source pihak ketiga berikut:'}
              </p>

              <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-sky-100 bg-white">
                {OPEN_SOURCE_LICENSES.map((pkg) => (
                  <div key={pkg.name} className="p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#0A2540]">
                        {pkg.name}{' '}
                        <span className="font-normal text-[#52667A] tabular-nums">
                          v{pkg.version}
                        </span>
                      </p>
                      <span className="shrink-0 rounded-full bg-[#E0F2FE] px-2 py-0.5 text-[10px] font-bold text-[#0A2540]">
                        {pkg.license}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#52667A]">
                      {english ? pkg.summaryEn : pkg.summaryId}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {topic === 'sponsor' && (
            <div className="space-y-4">
              {(customSponsorTitle || customSponsorDesc || safeSponsorCtaUrl) && (
                <div className="rounded-2xl border border-sky-200 bg-gradient-to-br from-[#F4FAFF] to-[#ECFEFF]/70 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-white px-2 py-0.5 text-[10px] font-bold text-[#0369A1]">
                      <Megaphone className="h-3 w-3" aria-hidden="true" />
                      <span>{t.sponsor.adBadge}</span>
                    </span>
                    <span className="text-[11px] font-medium text-[#52667A]">
                      {t.sponsor.verifiedPartner}
                    </span>
                  </div>
                  <h4 className="mt-2.5 text-sm font-bold text-[#0A2540]">
                    {customSponsorTitle || t.sponsor.title}
                  </h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#52667A]">
                    {customSponsorDesc || t.sponsor.description}
                  </p>
                  {safeSponsorCtaUrl && (
                    <a
                      href={safeSponsorCtaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-sk-primary mt-3 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-white"
                    >
                      <span>{customSponsorCtaLabel}</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              )}

              <div className="rounded-2xl border border-sky-100 bg-[#F4FAFF] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[10px] font-bold text-[#0369A1]">
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    <span>{t.sponsor.modalBadge}</span>
                  </span>
                  <span className="text-[11px] font-medium text-[#52667A]">
                    {t.sponsor.modalSubtitle}
                  </span>
                </div>
                <h4 className="mt-2.5 text-sm font-bold text-[#0A2540]">
                  {t.sponsor.modalHeadline}
                </h4>
                <p className="mt-1.5 text-xs leading-relaxed text-[#52667A]">
                  {t.sponsor.modalBody1}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#52667A]">
                  {t.sponsor.modalBody2}
                </p>
                <p className="mt-2.5 text-[11px] font-semibold text-[#0A2540]">
                  {t.sponsor.modalPublisherLabel}
                </p>
              </div>

              <div className="rounded-2xl border border-sky-100 bg-white p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-[#0A2540]">
                  <Lock className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                  <span>{t.sponsor.modalTransparencyTitle}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#52667A]">
                  {t.sponsor.modalTransparencyBody}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onSelectTopic('policy')}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full border border-sky-200 bg-white px-4 py-2 text-xs font-semibold text-[#0099E5] transition-colors hover:bg-sky-50"
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.sponsor.modalOpenPolicy}</span>
              </button>
            </div>
          )}
        </div>

        <footer className="border-t border-slate-100 bg-[#F4FAFF]/60 px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={onClose}
            className="btn-sk-primary w-full rounded-full py-2.5 text-sm font-semibold text-white"
          >
            {english ? 'Close' : 'Tutup'}
          </button>
        </footer>
      </div>
    </div>
  );
}

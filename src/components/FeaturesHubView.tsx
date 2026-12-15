import {
  Check,
  ChevronRight,
  Megaphone,
  QrCode,
  Settings,
  Share2,
  Tv,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { SMESSAGING_WEB_APP_URL } from '../config/appLinks';
import { useLanguage } from '../i18n/LanguageContext';
import type { FirestoreUserDirectoryEntry } from '../services/firestoreChatService';
import type {
  ChatThread,
  ConnectionMode,
  ContactEntry,
  UserAppPreferences,
  UserProfile,
} from '../types/messaging';
import { Avatar } from './Avatar';
import { BroadcastModal } from './BroadcastModal';
import { ProfileQrModal } from './ProfileQrModal';
import { SamuderaMediaModal } from './SamuderaMediaModal';
import type { ForwardTarget } from './ShareMessageModal';
import { CompactBrandFooter } from './SiteFooter';

interface FeaturesHubViewProps {
  profile: UserProfile;
  connectionMode?: ConnectionMode;
  threads?: ChatThread[];
  directoryUsers?: FirestoreUserDirectoryEntry[];
  contacts?: Record<string, ContactEntry>;
  preferences?: UserAppPreferences;
  onOpenProfile?: () => void;
  onOpenSettings: () => void;
  onSendBroadcast?: (targets: ForwardTarget[], text: string) => Promise<number>;
  onShareApp?: () => void;
}

export function FeaturesHubView({
  profile,
  connectionMode = 'simulasi_lokal',
  threads = [],
  directoryUsers = [],
  contacts = {},
  preferences,
  onOpenProfile,
  onOpenSettings,
  onSendBroadcast,
  onShareApp,
}: FeaturesHubViewProps) {
  const { t } = useLanguage();
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showOnlineStatus = preferences?.showOnlineStatus ?? true;

  const accountSubtitle =
    profile.email ||
    profile.phoneNormalized ||
    profile.phoneNumber ||
    profile.bio ||
    t.features.profileFallbackBio;

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  const handleShare = async () => {
    if (onShareApp) {
      onShareApp();
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: t.features.shareInviteTitle,
          text: t.features.shareInviteText,
          url: SMESSAGING_WEB_APP_URL,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(
          `${t.features.shareInviteText} ${SMESSAGING_WEB_APP_URL}`
        );
        showToast(t.features.shareCopiedToast);
      } catch {
        // Abaikan pembatalan clipboard
      }
    }
  };

  const featureItems = [
    {
      id: 'broadcast',
      icon: Megaphone,
      title: t.features.broadcastTitle,
      description: t.features.broadcastDesc,
      onClick: () => setBroadcastOpen(true),
    },
    {
      id: 'qr',
      icon: QrCode,
      title: t.features.qrTitle,
      description: t.features.qrDesc,
      onClick: () => setQrOpen(true),
    },
    {
      id: 'media',
      icon: Tv,
      title: t.features.mediaTitle,
      description: t.features.mediaDesc,
      onClick: () => setMediaOpen(true),
    },
    {
      id: 'settings',
      icon: Settings,
      title: t.features.settingsTitle,
      description: t.features.settingsDesc,
      onClick: onOpenSettings,
    },
    {
      id: 'share',
      icon: Share2,
      title: t.features.shareTitle,
      description: t.features.shareDesc,
      onClick: () => void handleShare(),
    },
  ];

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-[#F8FAFC]">
      {/* Header Minimalis + Pintasan Pengaturan Pojok Kanan Atas */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200/70 bg-white px-4 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3">
        <div className="min-w-0">
          <h1 className="font-display text-lg font-extrabold text-[#0A2540]">
            {t.features.title}
          </h1>
          <p className="truncate text-[11.5px] text-[#52667A]">
            {t.features.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label={t.features.settingsShortcutAria}
          title={t.features.settingsShortcutAria}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[#0A2540] transition-colors hover:bg-slate-100 active:scale-[0.97]"
        >
          <Settings className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </header>

      <div className="custom-scrollbar min-h-0 flex-1 space-y-3.5 overflow-y-auto px-3.5 pt-3.5 pb-6 sm:px-4">
        {/* Kartu Profil */}
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5">
          <button
            type="button"
            onClick={() => (onOpenProfile ? onOpenProfile() : onOpenSettings())}
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
          >
            <Avatar
              name={profile.displayName}
              colorClass={profile.avatarColor}
              photoUrl={profile.photoURL}
              size="md"
              isOnline={showOnlineStatus}
              showPresence={showOnlineStatus}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[#0A2540]">
                {profile.displayName}
              </p>
              <p className="truncate text-xs text-[#52667A]">
                {accountSubtitle}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => (onOpenProfile ? onOpenProfile() : onOpenSettings())}
            className="inline-flex min-h-[36px] shrink-0 items-center justify-center rounded-full border border-sky-200 bg-[#F4FAFF] px-3.5 py-1 text-xs font-semibold text-[#0088CC] transition-colors hover:bg-sky-100/70"
          >
            {t.features.profileButton}
          </button>
        </div>

        {/* Daftar Fitur Bersih & Datar dengan Garis Pemisah Halus */}
        <section
          aria-label={t.features.title}
          className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white divide-y divide-slate-100"
        >
          {featureItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className="flex min-h-[62px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50/90 active:bg-slate-100/70"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100/80 text-[#0A2540]">
                    <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-semibold text-[#0A2540]">
                      {item.title}
                    </p>
                    <p className="mt-0.5 truncate text-[12px] text-[#52667A]">
                      {item.description}
                    </p>
                  </div>
                </div>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-slate-400"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </section>

        {/* Footer resmi dengan logo */}
        <CompactBrandFooter className="pt-2 pb-1" />
      </div>

      {/* Toast Umpan Balik Ringkas */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute right-4 bottom-3 left-4 z-20 flex justify-center"
        >
          <div className="inline-flex max-w-full items-center gap-2 rounded-full bg-[#0A2540] px-4 py-2 text-xs font-medium text-white shadow-lg">
            <Check className="h-3.5 w-3.5 shrink-0 text-[#00D2FF]" aria-hidden="true" />
            <span className="truncate">{toastMessage}</span>
          </div>
        </div>
      )}

      {/* Modal Siaran Pesan (Broadcast) */}
      <BroadcastModal
        open={broadcastOpen}
        currentUserId={profile.id}
        connectionMode={connectionMode}
        threads={threads}
        directoryUsers={directoryUsers}
        contacts={contacts}
        onClose={() => setBroadcastOpen(false)}
        onSend={async (targets, text) => {
          if (!onSendBroadcast) return 0;
          return onSendBroadcast(targets, text);
        }}
        onSuccess={(count) => showToast(t.features.broadcastModal.successToast(count))}
        onError={(msg) => showToast(msg)}
      />

      {/* Modal Tautan & Kode QR Profil */}
      <ProfileQrModal
        open={qrOpen}
        profile={profile}
        onClose={() => setQrOpen(false)}
        onNotifyToast={showToast}
      />

      {/* Modal Berita & TV Samudera Kepri */}
      <SamuderaMediaModal
        open={mediaOpen}
        onClose={() => setMediaOpen(false)}
      />
    </div>
  );
}

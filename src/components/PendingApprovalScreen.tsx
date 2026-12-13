import { Clock, LogOut, RefreshCw, ShieldAlert, Wrench } from 'lucide-react';
import { useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import type { UserProfile } from '../types/messaging';
import { BrandWordmark } from './BrandLogo';

interface PendingApprovalScreenProps {
  profile: UserProfile;
  reason: 'pending' | 'suspended' | 'maintenance';
  onRefreshStatus: () => Promise<void>;
  onLogout: () => void;
}

/**
 * Layar tunggu & pembatasan akses untuk akun berstatus pending/suspended
 * atau saat mode pemeliharaan aktif bagi non-admin.
 */
export function PendingApprovalScreen({
  profile,
  reason,
  onRefreshStatus,
  onLogout,
}: PendingApprovalScreenProps) {
  const { isEnglish, t } = useLanguage();
  const [checking, setChecking] = useState(false);

  const handleRefresh = async () => {
    setChecking(true);
    try {
      await onRefreshStatus();
    } finally {
      setChecking(false);
    }
  };

  const isPending = reason === 'pending';
  const isSuspended = reason === 'suspended';

  return (
    <div className="bg-hero-gradient flex min-h-[100dvh] w-full flex-col justify-between overflow-x-hidden px-4 py-8 text-[#0A2540] sm:px-8">
      <header className="mx-auto flex w-full max-w-md items-center justify-center pt-2">
        <BrandWordmark size="lg" showMark showTagline />
      </header>

      <main className="mx-auto my-auto w-full max-w-md py-6">
        <div className="rounded-3xl border border-sky-100 bg-white p-6 text-center shadow-[0_20px_50px_-12px_rgba(10,37,64,0.08)] sm:p-8">
          <div
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${
              isSuspended
                ? 'bg-rose-50 text-rose-600'
                : isPending
                  ? 'bg-sky-50 text-[#0099E5]'
                  : 'bg-amber-50 text-amber-600'
            }`}
          >
            {isSuspended ? (
              <ShieldAlert className="h-7 w-7" aria-hidden="true" />
            ) : isPending ? (
              <Clock className="h-7 w-7" aria-hidden="true" />
            ) : (
              <Wrench className="h-7 w-7" aria-hidden="true" />
            )}
          </div>

          <h1 className="font-display mt-4 text-xl font-extrabold tracking-tight text-[#0A2540]">
            {isPending
              ? t.pending.titlePending
              : isSuspended
                ? t.pending.titleSuspended
                : t.pending.titleMaintenance}
          </h1>

          <p className="mt-2 text-sm leading-relaxed text-[#52667A]">
            {isPending
              ? t.pending.descPending
              : isSuspended
                ? t.pending.descSuspended
                : t.pending.descMaintenance}
          </p>

          <div className="mt-5 space-y-1.5 rounded-2xl border border-sky-100 bg-[#F4FAFF] px-4 py-3 text-left text-xs text-[#52667A]">
            <div className="flex items-center justify-between gap-2">
              <span>{t.pending.accountNameLabel}</span>
              <span className="truncate font-semibold text-[#0A2540]">
                {profile.displayName}
              </span>
            </div>
            {profile.email && (
              <div className="flex items-center justify-between gap-2">
                <span>Email</span>
                <span className="truncate font-medium text-[#0A2540]">
                  {profile.email}
                </span>
              </div>
            )}
            {profile.phoneNumber && (
              <div className="flex items-center justify-between gap-2">
                <span>{t.auth.phoneLabel}</span>
                <span className="truncate font-medium text-[#0A2540]">
                  {profile.phoneNumber}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <span>{t.pending.accountStatusLabel}</span>
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  isSuspended
                    ? 'bg-rose-100 text-rose-800'
                    : isPending
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-sky-100 text-[#0A2540]'
                }`}
              >
                {isPending
                  ? t.pending.statusPending
                  : isSuspended
                    ? t.pending.statusSuspended
                    : t.pending.badgeMaintenance}
              </span>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            {reason !== 'suspended' && (
              <button
                type="button"
                disabled={checking}
                onClick={() => void handleRefresh()}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full border border-sky-200 bg-white px-4 py-2 text-sm font-semibold text-[#0A2540] transition-colors hover:bg-sky-50 disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-4 w-4 text-[#0099E5] ${checking ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{checking ? t.pending.refreshingBtn : t.pending.refreshBtn}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onLogout}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>{t.pending.logoutBtn}</span>
            </button>
          </div>
        </div>
      </main>

      <footer className="pb-2 text-center">
        <p className="text-xs font-semibold text-[#0A2540]">
          SMessaging — Global Connection
        </p>
        <p className="mt-0.5 text-[11px] text-[#52667A]">
          {isEnglish ? 'Real-time communication app' : 'Aplikasi komunikasi real-time'}
        </p>
      </footer>
    </div>
  );
}

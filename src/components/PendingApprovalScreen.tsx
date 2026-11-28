import { Clock, LogOut, RefreshCw, ShieldAlert, Wrench } from 'lucide-react';
import { useState } from 'react';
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
    <div className="flex min-h-[100dvh] w-full flex-col justify-between overflow-x-hidden bg-[#F4F7FB] px-4 py-8 text-slate-900 sm:px-8">
      <header className="mx-auto flex w-full max-w-md items-center justify-center pt-2">
        <BrandWordmark size="lg" />
      </header>

      <main className="mx-auto my-auto w-full max-w-md py-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs sm:p-8">
          <div
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${
              isSuspended
                ? 'bg-rose-50 text-rose-600'
                : isPending
                  ? 'bg-sky-50 text-[#0B4F8A]'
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

          <h1 className="mt-4 text-xl font-bold tracking-tight text-slate-900">
            {isPending
              ? 'Menunggu Persetujuan Admin'
              : isSuspended
                ? 'Akses Akun Dinonaktifkan'
                : 'Sistem Sedang Pemeliharaan'}
          </h1>

          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {isPending
              ? 'Pendaftaran Anda sedang menunggu persetujuan Admin redaksi.'
              : isSuspended
                ? 'Akun Anda saat ini berstatus nonaktif atau ditolak oleh Admin redaksi. Hubungi Admin PT Media Samudera Kepri untuk informasi lebih lanjut.'
                : 'SK Messaging sedang dalam mode pemeliharaan oleh Admin redaksi. Silakan coba kembali beberapa saat lagi.'}
          </p>

          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left text-xs text-slate-600 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Nama Lengkap</span>
              <span className="font-semibold text-slate-900 truncate">
                {profile.displayName}
              </span>
            </div>
            {profile.email && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Email</span>
                <span className="font-medium text-slate-800 truncate">
                  {profile.email}
                </span>
              </div>
            )}
            {profile.phoneNumber && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Telepon / WhatsApp</span>
                <span className="font-medium text-slate-800 truncate">
                  {profile.phoneNumber}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Status Akun</span>
              <span
                className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  isSuspended
                    ? 'bg-rose-100 text-rose-800'
                    : isPending
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-sky-100 text-[#083B6B]'
                }`}
              >
                {isPending
                  ? 'Menunggu Persetujuan'
                  : isSuspended
                    ? 'Nonaktif'
                    : 'Pemeliharaan'}
              </span>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            {reason !== 'suspended' && (
              <button
                type="button"
                disabled={checking}
                onClick={() => void handleRefresh()}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-[#083B6B] transition-colors hover:bg-slate-50 disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{checking ? 'Memeriksa...' : 'Periksa Status'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onLogout}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </main>

      <footer className="pb-2 text-center">
        <p className="text-xs font-medium text-slate-500">
          Oleh PT Media Samudera Kepri
        </p>
        <p className="mt-0.5 text-[11px] text-slate-400">
          Aplikasi komunikasi real-time
        </p>
      </footer>
    </div>
  );
}

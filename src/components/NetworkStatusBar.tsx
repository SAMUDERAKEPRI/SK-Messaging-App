import { RefreshCw, Server, Wifi, WifiOff } from 'lucide-react';
import type { ConnectionMode, NetworkState } from '../types/messaging';

interface NetworkStatusBarProps {
  networkState: NetworkState;
  connectionMode: ConnectionMode;
  queuedCount: number;
  notice?: string | null;
  onChangeNetworkState: (next: NetworkState) => void;
  onOpenSettings: () => void;
}

const NETWORK_OPTIONS: {
  value: NetworkState;
  label: string;
  shortLabel: string;
}[] = [
  { value: 'online', label: 'Terhubung', shortLabel: 'Online' },
  { value: 'reconnecting', label: 'Menghubungkan Ulang', shortLabel: 'Ulang' },
  { value: 'offline', label: 'Offline', shortLabel: 'Offline' },
];

export function NetworkStatusBar({
  networkState,
  connectionMode,
  queuedCount,
  notice,
  onChangeNetworkState,
  onOpenSettings,
}: NetworkStatusBarProps) {
  const statusTextColor =
    networkState === 'online'
      ? 'text-[#0D9488]'
      : networkState === 'reconnecting'
        ? 'text-amber-700'
        : 'text-rose-700';

  const StatusIcon =
    networkState === 'online'
      ? Wifi
      : networkState === 'reconnecting'
        ? RefreshCw
        : WifiOff;

  const statusText =
    networkState === 'online'
      ? 'Terhubung'
      : networkState === 'reconnecting'
        ? 'Menghubungkan Ulang'
        : 'Offline';

  return (
    <div className="border-b border-slate-200 bg-white px-3 py-1.5 md:px-5 md:py-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap ${statusTextColor}`}
          >
            <StatusIcon
              className={`h-3.5 w-3.5 ${
                networkState === 'reconnecting' ? 'animate-spin' : ''
              }`}
              aria-hidden="true"
            />
            <span>{statusText}</span>
          </span>

          <button
            type="button"
            onClick={onOpenSettings}
            className="hidden sm:inline-flex items-center gap-1.5 text-slate-600 transition-colors hover:text-[#083B6B] whitespace-nowrap"
          >
            <span aria-hidden="true" className="text-slate-300">·</span>
            <Server className="h-3.5 w-3.5 text-[#0B4F8A]/70" aria-hidden="true" />
            <span>
              {connectionMode === 'firebase' ? 'Cloud Firestore' : 'Simulasi Lokal'}
            </span>
          </button>

          {queuedCount > 0 && (
            <span className="font-medium text-amber-700 tabular-nums whitespace-nowrap">
              · {queuedCount} antrean
            </span>
          )}

          {notice && (
            <span className="hidden lg:inline max-w-md truncate text-slate-600">
              · {notice}
            </span>
          )}
        </div>

        <div
          role="group"
          aria-label="Simulasi kondisi jaringan"
          className="inline-flex shrink-0 items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5"
        >
          {NETWORK_OPTIONS.map((opt) => {
            const active = networkState === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeNetworkState(opt.value)}
                aria-pressed={active}
                aria-label={opt.label}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap sm:px-2.5 sm:text-xs ${
                  active
                    ? 'bg-[#0B4F8A] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span className="sm:hidden">{opt.shortLabel}</span>
                <span className="hidden sm:inline">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {notice && (
        <p className="mt-1 text-xs text-slate-600 lg:hidden">{notice}</p>
      )}
    </div>
  );
}

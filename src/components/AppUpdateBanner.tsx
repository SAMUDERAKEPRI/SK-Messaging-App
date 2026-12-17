import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { Download, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';

interface RemoteVersionInfo {
  version: string;
  build: number;
  downloadUrl: string;
  releasePageUrl?: string;
  notesId?: string;
  notesEn?: string;
}

const DISMISS_STORAGE_KEY = 'smessaging_dismissed_update_build';

export function AppUpdateBanner() {
  const { language } = useLanguage();
  const english = language === 'en';
  const [updateInfo, setUpdateInfo] = useState<RemoteVersionInfo | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function checkForUpdate() {
      try {
        if (!Capacitor.isNativePlatform()) return;
        const appInfo = await CapacitorApp.getInfo();
        const installedBuild = Number.parseInt(String(appInfo.build || '0'), 10);
        if (!Number.isFinite(installedBuild) || installedBuild <= 0) return;

        const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const remote = (await res.json()) as Partial<RemoteVersionInfo>;
        const remoteBuild = Number(remote.build);
        if (
          !remote.version ||
          !Number.isFinite(remoteBuild) ||
          !remote.downloadUrl ||
          !/^https?:\/\//i.test(remote.downloadUrl)
        ) {
          return;
        }

        if (remoteBuild <= installedBuild) return;

        try {
          const dismissed = Number.parseInt(
            window.localStorage.getItem(DISMISS_STORAGE_KEY) || '0',
            10
          );
          if (dismissed === remoteBuild) return;
        } catch {
          // Ignore storage access errors
        }

        if (!cancelled) {
          setUpdateInfo({
            version: String(remote.version),
            build: remoteBuild,
            downloadUrl: remote.downloadUrl,
            releasePageUrl: remote.releasePageUrl,
            notesId: remote.notesId,
            notesEn: remote.notesEn,
          });
        }
      } catch {
        // Silent no-op when offline or check fails
      }
    }

    void checkForUpdate();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!updateInfo) return null;

  const handleDismiss = () => {
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, String(updateInfo.build));
    } catch {
      // Ignore storage access errors
    }
    setUpdateInfo(null);
  };

  const notes = english ? updateInfo.notesEn || updateInfo.notesId : updateInfo.notesId || updateInfo.notesEn;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-3 right-3 z-[90] mx-auto max-w-md rounded-2xl border border-cyan-400/40 bg-[#0A2540] p-4 text-white shadow-2xl"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300">
          <Download className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold leading-tight text-white">
              {english
                ? `SMessaging v${updateInfo.version} is available`
                : `Pembaruan SMessaging v${updateInfo.version} tersedia`}
            </p>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label={english ? 'Dismiss update notice' : 'Tutup pemberitahuan pembaruan'}
              className="rounded-lg p-1 text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-200">
            {notes ||
              (english
                ? `Build ${updateInfo.build} is ready to download.`
                : `Build ${updateInfo.build} siap diunduh.`)}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <a
              href={updateInfo.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0099E5] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#0082C8]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {english ? 'Download APK' : 'Unduh APK'}
            </a>
            <button
              type="button"
              onClick={handleDismiss}
              className="rounded-xl px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
            >
              {english ? 'Later' : 'Nanti'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

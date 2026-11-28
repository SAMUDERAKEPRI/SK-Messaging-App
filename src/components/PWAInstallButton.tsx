import { Download, Share, Smartphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card' | 'pill';
}

/**
 * Tombol dan panduan pemasangan aplikasi samuderakepri ke layar utama HP (PWA).
 * Otomatis tersembunyi jika aplikasi sudah berjalan dalam mode standalone (terpasang).
 */
export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);

  useEffect(() => {
    if (!showGuideModal) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowGuideModal(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [showGuideModal]);

  if (isInstalled) {
    return null;
  }

  const handleAction = async () => {
    if (isInstallable) {
      setIsInstalling(true);
      try {
        await install();
      } finally {
        setIsInstalling(false);
      }
      return;
    }
    setShowGuideModal(true);
  };

  // Untuk header & pill: tampilkan jika browser mendukung prompt langsung atau perangkat mobile (iOS/Android)
  if (variant === 'header') {
    if (!isInstallable && !isIOS && !isAndroid) {
      return null;
    }
    return (
      <>
        <button
          type="button"
          onClick={() => void handleAction()}
          disabled={isInstalling}
          aria-label="Pasang aplikasi samuderakepri di HP"
          title="Pasang di HP"
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#0B4F8A]/25 bg-[#E0F2FE]/80 px-2.5 py-1 text-xs font-semibold text-[#083B6B] transition-colors hover:bg-[#BAE6FD] disabled:opacity-60 whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5 text-[#0B4F8A]" aria-hidden="true" />
          <span>Pasang</span>
        </button>

        {showGuideModal && (
          <InstallGuideModal
            isIOS={isIOS}
            onClose={() => setShowGuideModal(false)}
          />
        )}
      </>
    );
  }

  if (variant === 'pill') {
    if (!isInstallable && !isIOS && !isAndroid) {
      return null;
    }
    return (
      <>
        <button
          type="button"
          onClick={() => void handleAction()}
          disabled={isInstalling}
          className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-full border border-[#0B4F8A]/25 bg-white px-4 py-1.5 text-xs font-semibold text-[#083B6B] shadow-2xs transition-colors hover:bg-[#E0F2FE]/60 disabled:opacity-60"
        >
          <Smartphone className="h-3.5 w-3.5 text-[#0B4F8A]" aria-hidden="true" />
          <span>{isInstallable ? 'Pasang Aplikasi di HP' : 'Cara Pasang di Layar Utama'}</span>
        </button>

        {showGuideModal && (
          <InstallGuideModal
            isIOS={isIOS}
            onClose={() => setShowGuideModal(false)}
          />
        )}
      </>
    );
  }

  // Variant 'card' selalu tersedia di menu Pengaturan & Profil agar pengguna dapat memasang kapan saja.
  return (
    <>
      <section className="px-5 py-4 sm:px-6">
        <div className="rounded-2xl border border-[#BAE6FD] bg-gradient-to-br from-[#F0F9FF] to-white p-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0B4F8A] text-white shadow-xs">
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-bold text-[#083B6B]">
                Pasang samuderakepri di HP
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                {isInstallable
                  ? 'Pasang langsung ke layar utama HP agar terbuka penuh seperti aplikasi native dan tetap siap saat offline.'
                  : isIOS
                    ? 'Tambahkan ke layar utama iPhone / iPad melalui menu Bagikan Safari.'
                    : 'Pasang sebagai aplikasi layar penuh di Android Chrome atau desktop agar cepat dibuka.'}
              </p>

              <button
                type="button"
                onClick={() => void handleAction()}
                disabled={isInstalling}
                className="mt-3 inline-flex min-h-[38px] items-center gap-2 rounded-xl bg-[#0B4F8A] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#083B6B] disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {isInstalling
                    ? 'Memasang...'
                    : isInstallable
                      ? 'Pasang Sekarang'
                      : 'Lihat Cara Pasang di HP'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {showGuideModal && (
        <InstallGuideModal
          isIOS={isIOS}
          onClose={() => setShowGuideModal(false)}
        />
      )}
    </>
  );
}

function InstallGuideModal({
  isIOS,
  onClose,
}: {
  isIOS: boolean;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-guide-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#083B6B]">
              {isIOS ? (
                <Share className="h-4.5 w-4.5" aria-hidden="true" />
              ) : (
                <Smartphone className="h-4.5 w-4.5" aria-hidden="true" />
              )}
            </div>
            <h3
              id="pwa-install-guide-title"
              className="text-base font-bold text-slate-900"
            >
              {isIOS ? 'Pasang di iPhone / iPad' : 'Pasang di HP Android'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan pasang aplikasi"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {isIOS ? (
          <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-slate-700">
            <li>
              1. Pastikan halaman dibuka lewat <strong>Safari</strong>.
            </li>
            <li>
              2. Ketuk tombol <strong>Bagikan (Share)</strong> di bilah bawah/atas Safari.
            </li>
            <li>
              3. Gulir ke bawah lalu pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>, kemudian ketuk <strong>Tambah</strong>.
            </li>
          </ol>
        ) : (
          <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-slate-700">
            <li>
              1. Buka tautan aplikasi ini di <strong>Google Chrome</strong> atau <strong>Edge</strong> (bukan di pratinjau dalam iframe).
            </li>
            <li>
              2. Ketuk ikon menu <strong>⋮</strong> di pojok kanan atas browser.
            </li>
            <li>
              3. Pilih <strong>Tambahkan ke layar utama</strong> atau <strong>Instal aplikasi</strong>, lalu konfirmasi <strong>Instal</strong>.
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-5 min-h-[42px] w-full rounded-xl bg-[#0B4F8A] py-2 text-sm font-semibold text-white transition-colors hover:bg-[#083B6B]"
        >
          Mengerti
        </button>
      </div>
    </div>
  );
}

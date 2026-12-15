import { Check, Copy, QrCode, Share2, X } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { SMESSAGING_WEB_APP_URL } from '../config/appLinks';
import { useLanguage } from '../i18n/LanguageContext';
import type { UserProfile } from '../types/messaging';
import { Avatar } from './Avatar';

interface ProfileQrModalProps {
  open: boolean;
  profile: UserProfile;
  onClose: () => void;
  onNotifyToast: (message: string) => void;
}

export function ProfileQrModal({
  open,
  profile,
  onClose,
  onNotifyToast,
}: ProfileQrModalProps) {
  const { isEnglish, t } = useLanguage();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const shareUrl = SMESSAGING_WEB_APP_URL;

  useEffect(() => {
    if (!open) {
      setCopied(false);
      return;
    }

    let cancelled = false;
    void QRCode.toDataURL(shareUrl, {
      width: 420,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0A2540',
        light: '#FFFFFF',
      },
    })
      .then((dataUrl) => {
        if (!cancelled) {
          setQrDataUrl(dataUrl);
        }
      })
      .catch(() => {
        // Abaikan jika gagal membuat gambar QR
      });

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, shareUrl, onClose]);

  if (!open) return null;

  const accountMeta =
    profile.phoneNormalized ||
    profile.phoneNumber ||
    profile.email ||
    t.features.profileFallbackBio;

  const handleCopy = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setCopied(true);
        onNotifyToast(t.features.shareCopiedToast);
        window.setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // Abaikan error clipboard
    }
  };

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: t.features.shareInviteTitle,
          text: isEnglish
            ? `Connect with ${profile.displayName} on SMessaging:`
            : `Terhubung dengan ${profile.displayName} di SMessaging:`,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }
    await handleCopy();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-qr-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#071D36]/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-sm flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl"
      >
        <header className="flex items-center justify-between bg-[#0A2540] px-4 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <QrCode
              className="h-4.5 w-4.5 text-[#00D2FF]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <h3
              id="profile-qr-modal-title"
              className="font-display text-base font-bold text-white"
            >
              {t.features.qrModal.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.features.qrModal.closeAria}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-sky-200 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </header>

        <div className="custom-scrollbar overflow-y-auto p-5">
          <div className="flex items-center gap-3">
            <Avatar
              name={profile.displayName}
              colorClass={profile.avatarColor}
              photoUrl={profile.photoURL}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[#0A2540]">
                {profile.displayName}
              </p>
              <p className="truncate text-xs text-[#52667A]">{accountMeta}</p>
            </div>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[#52667A]">
            {t.features.qrModal.subtitle}
          </p>

          <div className="mt-4 flex flex-col items-center rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={t.features.qrModal.title}
                  className="h-48 w-48 object-contain"
                />
              ) : (
                <div className="flex h-48 w-48 items-center justify-center">
                  <QrCode
                    className="h-12 w-12 text-slate-300"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                </div>
              )}
            </div>
            <p className="mt-2.5 text-center text-[11px] font-medium text-[#52667A]">
              {t.features.qrModal.scanHint}
            </p>
          </div>

          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <p className="text-[10.5px] font-semibold tracking-wide text-[#52667A] uppercase">
              {t.features.qrModal.linkLabel}
            </p>
            <p className="mt-0.5 truncate font-mono text-xs font-medium text-[#0A2540]">
              {shareUrl}
            </p>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0A2540] transition-colors hover:bg-slate-50"
            >
              {copied ? (
                <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4 text-[#0088CC]" aria-hidden="true" />
              )}
              <span>
                {copied
                  ? t.features.qrModal.copiedButton
                  : t.features.qrModal.copyButton}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleShare()}
              className="btn-sk-primary flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-white"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              <span>{t.features.qrModal.shareButton}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

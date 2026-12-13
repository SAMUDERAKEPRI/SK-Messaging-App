import {
  CheckCircle2,
  Clock,
  LogOut,
  MailCheck,
  PhoneCall,
  RefreshCw,
  Send,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getCountryDisplayName } from '../data/countryCodes';
import { useLanguage } from '../i18n/LanguageContext';
import { auth } from '../lib/firebase';
import { authService } from '../services/authService';
import type { UserProfile } from '../types/messaging';
import { isValidNormalizedPhone, normalizePhoneNumber } from '../utils/phoneUtils';
import { detectCountryCodeForPhoneInput, validatePhoneInput } from '../utils/validation';
import { BrandWordmark } from './BrandLogo';
import { InternationalPhoneField } from './InternationalPhoneField';

interface PendingApprovalScreenProps {
  profile: UserProfile;
  reason: 'pending' | 'suspended' | 'maintenance';
  onRefreshStatus: () => Promise<void>;
  onProfileUpdated?: (profile: UserProfile) => void;
  onLogout: () => void;
}

/**
 * Layar verifikasi email, pelengkapan nomor WhatsApp/HP internasional, serta layar tunggu persetujuan Admin
 * untuk akun baru berstatus pending/suspended atau saat mode pemeliharaan aktif.
 * Akun aktif lama (status === 'active') tidak pernah diarahkan ke layar ini.
 */
export function PendingApprovalScreen({
  profile,
  reason,
  onRefreshStatus,
  onProfileUpdated,
  onLogout,
}: PendingApprovalScreenProps) {
  const { language, isEnglish, t } = useLanguage();
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);

  const [countryCode, setCountryCode] = useState<string>(profile.countryCode || '+62');
  const [phoneInput, setPhoneInput] = useState<string>('');
  const [savingPhone, setSavingPhone] = useState(false);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  const liveFirebaseEmailVerified = Boolean(
    (auth?.currentUser && auth.currentUser.uid === profile.id
      ? auth.currentUser.emailVerified
      : undefined) ??
      profile.emailVerified ??
      profile.authProvider === 'google'
  );

  const needsEmailVerification =
    reason === 'pending' &&
    profile.authProvider === 'email' &&
    !liveFirebaseEmailVerified;

  const needsPhoneCompletion =
    reason === 'pending' &&
    !needsEmailVerification &&
    !isValidNormalizedPhone(profile.phoneNumber);

  const isPending = reason === 'pending' && !needsEmailVerification && !needsPhoneCompletion;
  const isSuspended = reason === 'suspended';

  const handleRefresh = async () => {
    setFeedback(null);
    setChecking(true);
    try {
      await onRefreshStatus();
    } finally {
      setChecking(false);
    }
  };

  const handleCheckEmailVerification = async () => {
    setFeedback(null);
    setChecking(true);
    try {
      const res = await authService.checkEmailVerificationAndSync(profile.id);
      if (res.profile) {
        onProfileUpdated?.(res.profile);
      }
      if (res.verified) {
        setFeedback({
          type: 'success',
          message: t.pending.emailVerifiedActiveNotice,
        });
      } else {
        setFeedback({
          type: 'info',
          message: t.pending.emailStillUnverifiedNotice,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : t.pending.emailStillUnverifiedNotice,
      });
    } finally {
      setChecking(false);
    }
  };

  const handleResendVerificationEmail = async () => {
    if (cooldownSeconds > 0 || resending) return;
    setFeedback(null);
    setResending(true);
    try {
      await authService.resendVerificationEmail();
      setCooldownSeconds(60);
      setFeedback({
        type: 'success',
        message: t.pending.resendEmailSuccess,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : isEnglish
              ? 'Failed to resend verification email.'
              : 'Gagal mengirim ulang email verifikasi.',
      });
    } finally {
      setResending(false);
    }
  };

  const handleCompletePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const check = validatePhoneInput(countryCode, phoneInput, language);
    if (!check.valid) {
      setFeedback({
        type: 'error',
        message: check.error ?? t.auth.errorPhoneInvalid,
      });
      return;
    }

    const standardizedPhone =
      normalizePhoneNumber(check.normalized, countryCode) || check.normalized;
    const resolvedCountryCode = detectCountryCodeForPhoneInput(
      countryCode,
      standardizedPhone
    );
    const resolvedCountryName =
      getCountryDisplayName(resolvedCountryCode, language) ?? resolvedCountryCode;

    setSavingPhone(true);
    try {
      const updated = await authService.completePendingPhoneProfile(profile.id, {
        phoneNumber: standardizedPhone,
        countryCode: resolvedCountryCode,
        countryName: resolvedCountryName,
      });
      onProfileUpdated?.(updated);
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : isEnglish
              ? 'Failed to save phone number.'
              : 'Gagal menyimpan nomor telepon.',
      });
    } finally {
      setSavingPhone(false);
    }
  };

  const renderIcon = () => {
    if (isSuspended) {
      return (
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <ShieldAlert className="h-7 w-7" aria-hidden="true" />
        </div>
      );
    }
    if (needsEmailVerification) {
      return (
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 text-[#0099E5]">
          <MailCheck className="h-7 w-7" aria-hidden="true" />
        </div>
      );
    }
    if (needsPhoneCompletion) {
      return (
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
          <PhoneCall className="h-7 w-7" aria-hidden="true" />
        </div>
      );
    }
    if (isPending) {
      return (
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 text-[#0099E5]">
          <Clock className="h-7 w-7" aria-hidden="true" />
        </div>
      );
    }
    return (
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
        <Wrench className="h-7 w-7" aria-hidden="true" />
      </div>
    );
  };

  return (
    <div className="bg-hero-gradient flex min-h-[100dvh] w-full flex-col justify-between overflow-x-hidden px-4 py-8 text-[#0A2540] sm:px-8">
      <header className="mx-auto flex w-full max-w-md items-center justify-center pt-2">
        <BrandWordmark size="lg" showMark showTagline />
      </header>

      <main className="mx-auto my-auto w-full max-w-md py-6">
        <div className="rounded-3xl border border-sky-100 bg-white p-6 text-center shadow-[0_20px_50px_-12px_rgba(10,37,64,0.08)] sm:p-8">
          {renderIcon()}

          <h1 className="font-display mt-4 text-xl font-extrabold tracking-tight text-[#0A2540]">
            {isSuspended
              ? t.pending.titleSuspended
              : needsEmailVerification
                ? t.pending.titleEmailVerify
                : needsPhoneCompletion
                  ? t.pending.titleCompletePhone
                  : isPending
                    ? t.pending.titlePending
                    : t.pending.titleMaintenance}
          </h1>

          <p className="mt-2 text-sm leading-relaxed text-[#52667A]">
            {isSuspended
              ? t.pending.descSuspended
              : needsEmailVerification
                ? t.pending.descEmailVerify(profile.email || '-')
                : needsPhoneCompletion
                  ? t.pending.descCompletePhone
                  : isPending
                    ? t.pending.descPending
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
                <span>{t.pending.accountEmailLabel}</span>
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
                    : needsEmailVerification
                      ? 'bg-sky-100 text-[#0369A1]'
                      : isPending || needsPhoneCompletion
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-sky-100 text-[#0A2540]'
                }`}
              >
                {isSuspended
                  ? t.pending.statusSuspended
                  : needsEmailVerification
                    ? t.pending.statusEmailUnverified
                    : isPending || needsPhoneCompletion
                      ? t.pending.statusPending
                      : t.pending.badgeMaintenance}
              </span>
            </div>
          </div>

          {feedback && (
            <div
              role="status"
              className={`mt-4 rounded-2xl border px-3.5 py-2.5 text-left text-xs leading-relaxed ${
                feedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : feedback.type === 'error'
                    ? 'border-rose-200 bg-rose-50 text-rose-800'
                    : 'border-sky-200 bg-sky-50 text-[#0369A1]'
              }`}
            >
              {feedback.message}
            </div>
          )}

          {needsPhoneCompletion && (
            <form
              onSubmit={(e) => void handleCompletePhoneSubmit(e)}
              className="mt-5 space-y-4 text-left"
            >
              <InternationalPhoneField
                id="pending-complete-phone"
                label={t.auth.phoneLabel}
                countryCode={countryCode}
                phoneInput={phoneInput}
                disabled={savingPhone}
                onChangeCountryCode={setCountryCode}
                onChangePhoneInput={setPhoneInput}
              />

              <button
                type="submit"
                disabled={savingPhone}
                className="btn-sk-primary flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)] disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>{savingPhone ? t.pending.savingPhoneBtn : t.pending.savePhoneBtn}</span>
              </button>
            </form>
          )}

          {needsEmailVerification && (
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                disabled={checking}
                onClick={() => void handleCheckEmailVerification()}
                className="btn-sk-primary flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)] disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>
                  {checking
                    ? t.pending.checkingEmailVerifiedBtn
                    : t.pending.checkEmailVerifiedBtn}
                </span>
              </button>

              <button
                type="button"
                disabled={resending || cooldownSeconds > 0}
                onClick={() => void handleResendVerificationEmail()}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-sky-200 bg-white px-4 py-2 text-sm font-semibold text-[#0A2540] transition-colors hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Send className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                <span>
                  {cooldownSeconds > 0
                    ? t.pending.resendEmailCooldownBtn(cooldownSeconds)
                    : t.pending.resendEmailBtn}
                </span>
              </button>
            </div>
          )}

          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
            {reason !== 'suspended' && !needsEmailVerification && !needsPhoneCompletion && (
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

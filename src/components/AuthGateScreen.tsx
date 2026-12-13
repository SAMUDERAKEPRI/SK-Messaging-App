import {
  ArrowLeft,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getCountryDisplayName } from '../data/countryCodes';
import type { LegalDocumentType } from '../data/legalDocuments';
import { useLanguage } from '../i18n/LanguageContext';
import { isFirebaseConfigured, missingFirebaseEnvVars } from '../lib/firebase';
import { authService } from '../services/authService';
import type { AppGlobalConfig, AuthSession, UserProfile } from '../types/messaging';
import { normalizePhoneNumber } from '../utils/phoneUtils';
import {
  detectCountryCodeForPhoneInput,
  validateEmailInput,
  validatePhoneInput,
} from '../utils/validation';
import { BrandWordmark } from './BrandLogo';
import { InternationalPhoneField } from './InternationalPhoneField';
import { LegalDocumentModalContent } from './LegalDocumentView';

interface AuthGateScreenProps {
  appConfig: AppGlobalConfig;
  onAuthenticated: (session: AuthSession, profile: UserProfile) => void;
  onBackToLanding?: () => void;
}

type AuthTab = 'login' | 'register';

function GoogleGlyph() {
  return (
    <svg className="h-4.5 w-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.51 5.51 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.57-5.15 3.57-8.65Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.3a7.21 7.21 0 0 1 0-4.6V6.6H1.28a12 12 0 0 0 0 10.8l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.6 4.58 1.79l3.44-3.44C17.94 1.19 15.23 0 12 0A12 12 0 0 0 1.28 6.6l4 3.1C6.23 6.86 8.88 4.75 12 4.75Z"
      />
    </svg>
  );
}

/**
 * Layar masuk & pendaftaran anggota baru SMessaging — Global Connection:
 * - Tab "Masuk": Email & Kata Sandi + Google Sign-In
 * - Tab "Daftar Akun": Nama Lengkap, Email, Nomor Telepon / WhatsApp Global E.164, dan Kata Sandi
 */
export function AuthGateScreen({
  appConfig,
  onAuthenticated,
  onBackToLanding,
}: AuthGateScreenProps) {
  const { language, isEnglish, t } = useLanguage();
  const [activeTab, setActiveTab] = useState<AuthTab>('login');

  const [loginEmail, setLoginEmail] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');

  const [fullName, setFullName] = useState<string>('');
  const [registerEmail, setRegisterEmail] = useState<string>('');
  const [countryCode, setCountryCode] = useState<string>('+62');
  const [phoneInput, setPhoneInput] = useState<string>('');
  const [registerPassword, setRegisterPassword] = useState<string>('');

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [legalModalType, setLegalModalType] = useState<LegalDocumentType | null>(null);

  const isRegistrationOpen =
    appConfig.allowRegistration && appConfig.registrationMode !== 'closed';
  const isAutoVerifiedMode =
    appConfig.registrationMode === 'auto_after_email_verification';

  useEffect(() => {
    if (!legalModalType) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLegalModalType(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [legalModalType]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const emailCheck = validateEmailInput(loginEmail, language);
    if (!emailCheck.valid) {
      setErrorMessage(emailCheck.error ?? t.auth.errorEmailInvalid);
      return;
    }
    if (loginPassword.length < 6) {
      setErrorMessage(t.auth.errorPasswordMin);
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await authService.signInWithEmail(
        emailCheck.normalized,
        loginPassword
      );
      onAuthenticated(result.session, result.profile);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : isEnglish
            ? 'Failed to sign in to SMessaging.'
            : 'Gagal masuk ke akun SMessaging.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setIsGoogleSubmitting(true);
    try {
      const result = await authService.signInWithGoogle();
      onAuthenticated(result.session, result.profile);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : isEnglish
            ? 'Failed to sign in with Google.'
            : 'Gagal masuk menggunakan akun Google.'
      );
    } finally {
      setIsGoogleSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!isRegistrationOpen) {
      setErrorMessage(t.auth.errorRegistrationClosed);
      return;
    }

    const cleanedName = fullName.trim().replace(/\s+/g, ' ');
    if (cleanedName.length < 2) {
      setErrorMessage(t.auth.errorFullNameMin);
      return;
    }

    const emailCheck = validateEmailInput(registerEmail, language);
    if (!emailCheck.valid) {
      setErrorMessage(emailCheck.error ?? t.auth.errorEmailInvalid);
      return;
    }

    const phoneCheck = validatePhoneInput(countryCode, phoneInput, language);
    if (!phoneCheck.valid) {
      setErrorMessage(phoneCheck.error ?? t.auth.errorPhoneInvalid);
      return;
    }

    const standardizedPhone =
      normalizePhoneNumber(phoneCheck.normalized, countryCode) || phoneCheck.normalized;
    const resolvedCountryCode = detectCountryCodeForPhoneInput(
      countryCode,
      standardizedPhone
    );
    const resolvedCountryName =
      getCountryDisplayName(resolvedCountryCode, language) ?? resolvedCountryCode;

    if (registerPassword.length < 6) {
      setErrorMessage(t.auth.errorPasswordMin);
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await authService.registerWithEmail({
        displayName: cleanedName,
        email: emailCheck.normalized,
        phoneNumber: standardizedPhone,
        countryCode: resolvedCountryCode,
        countryName: resolvedCountryName,
        password: registerPassword,
      });
      onAuthenticated(result.session, result.profile);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : isEnglish
            ? 'Failed to register new account.'
            : 'Pendaftaran anggota baru gagal.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const busy = isSubmitting || isGoogleSubmitting;

  return (
    <div className="bg-hero-gradient flex min-h-[100dvh] w-full flex-col justify-between overflow-x-hidden px-4 py-6 text-[#0A2540] sm:px-8 sm:py-8">
      <header className="mx-auto flex w-full max-w-md items-center justify-between gap-3 pt-1">
        {onBackToLanding ? (
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-sky-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0A2540] shadow-2xs transition-colors hover:bg-sky-50"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#0369A1]" aria-hidden="true" />
            <span>{isEnglish ? 'Home' : 'Beranda'}</span>
          </button>
        ) : (
          <span className="w-16" aria-hidden="true" />
        )}

        <BrandWordmark size="lg" showMark showTagline />

        <span className="w-16" aria-hidden="true" />
      </header>

      <main className="mx-auto my-auto w-full max-w-md py-5">
        <div className="rounded-3xl border border-sky-100 bg-white p-6 shadow-[0_20px_50px_-12px_rgba(10,37,64,0.08)] sm:p-8">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="font-display text-xl font-extrabold tracking-tight text-[#0A2540] sm:text-2xl">
                {activeTab === 'login' ? t.auth.title : t.auth.tabRegister}
              </h1>
              <p className="mt-1.5 text-sm text-[#475569]">
                {activeTab === 'login'
                  ? t.auth.subtitle
                  : isAutoVerifiedMode
                    ? t.auth.autoVerifiedNotice
                    : t.auth.pendingNotice}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-sky-100 bg-[#F4FAFF] p-2.5 text-center">
            <div className="rounded-xl bg-white px-2 py-2 shadow-2xs">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-sky-100 text-[11px] font-bold text-[#0369A1]">
                1
              </span>
              <p className="mt-1 text-[11px] font-semibold text-[#0A2540]">
                {isEnglish ? 'Account Info' : 'Isi Data Akun'}
              </p>
            </div>
            <div className="rounded-xl bg-white px-2 py-2 shadow-2xs">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-sky-100 text-[11px] font-bold text-[#0369A1]">
                2
              </span>
              <p className="mt-1 text-[11px] font-semibold text-[#0A2540]">
                {isEnglish ? 'Verify Email' : 'Verifikasi Email'}
              </p>
            </div>
            <div className="rounded-xl bg-white px-2 py-2 shadow-2xs">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-sky-100 text-[11px] font-bold text-[#0369A1]">
                3
              </span>
              <p className="mt-1 text-[11px] font-semibold text-[#0A2540]">
                {isEnglish ? 'Start Chatting' : 'Mulai Mengobrol'}
              </p>
            </div>
          </div>

          {appConfig.maintenanceMode && (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <p>
                <span className="font-semibold">
                  {isEnglish ? 'Maintenance Mode Active:' : 'Mode Pemeliharaan Aktif:'}
                </span>{' '}
                {isEnglish
                  ? 'Chat room access is temporarily restricted to administrators.'
                  : 'Akses ruang obrolan sementara dibatasi khusus untuk pengelola.'}
              </p>
            </div>
          )}

          {!isFirebaseConfigured && (
            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
              <p className="font-semibold">
                {isEnglish ? 'Connection service inactive' : 'Layanan koneksi belum aktif'}
              </p>
              <p className="mt-0.5">
                {isEnglish
                  ? `Server configuration (${missingFirebaseEnvVars[0] ?? 'VITE_FIREBASE_*'}) must be provided first.`
                  : `Konfigurasi server (${missingFirebaseEnvVars[0] ?? 'VITE_FIREBASE_*'}) perlu dilengkapi terlebih dahulu.`}
              </p>
            </div>
          )}

          <div
            role="tablist"
            aria-label={isEnglish ? 'SMessaging member authentication' : 'Autentikasi anggota SMessaging'}
            className="mt-5 grid grid-cols-2 gap-1 rounded-2xl border border-sky-100 bg-[#F4FAFF] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'login'}
              disabled={busy}
              onClick={() => {
                setActiveTab('login');
                setErrorMessage(null);
              }}
              className={`min-h-[40px] rounded-xl px-2 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'login'
                  ? 'bg-white text-[#0A2540] shadow-xs'
                  : 'text-[#475569] hover:text-[#0A2540]'
              }`}
            >
              {t.auth.tabLogin}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'register'}
              disabled={busy}
              onClick={() => {
                setActiveTab('register');
                setErrorMessage(null);
              }}
              className={`min-h-[40px] rounded-xl px-2 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'register'
                  ? 'bg-white text-[#0A2540] shadow-xs'
                  : 'text-[#475569] hover:text-[#0A2540]'
              }`}
            >
              {t.auth.tabRegister}
            </button>
          </div>

          {activeTab === 'login' ? (
            <form onSubmit={(e) => void handleLoginSubmit(e)} className="mt-5 space-y-3.5">
              <div>
                <label
                  htmlFor="auth-login-email"
                  className="block text-sm font-medium text-[#0A2540]"
                >
                  {t.auth.loginEmailLabel}
                </label>
                <div className="relative mt-1.5">
                  <Mail
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52667A]"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-login-email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder={t.auth.loginEmailPlaceholder}
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    disabled={busy}
                    className="min-h-[46px] w-full rounded-2xl border border-sky-200 bg-white pr-3.5 pl-10 text-sm text-[#0A2540] placeholder:text-slate-600 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-login-password"
                  className="block text-sm font-medium text-[#0A2540]"
                >
                  {t.auth.passwordLabel}
                </label>
                <div className="relative mt-1.5">
                  <Lock
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52667A]"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-login-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    placeholder={t.auth.loginPasswordPlaceholder}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    disabled={busy}
                    className="min-h-[46px] w-full rounded-2xl border border-sky-200 bg-white pr-3.5 pl-10 text-sm text-[#0A2540] placeholder:text-slate-600 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20"
                  />
                </div>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
                >
                  {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={busy || !isFirebaseConfigured}
                className="btn-sk-primary flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>{isSubmitting ? t.auth.submittingLogin : t.auth.submitLogin}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleRegisterSubmit(e)} className="mt-5 space-y-3.5">
              {!isRegistrationOpen && (
                <div
                  role="status"
                  className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900"
                >
                  {t.auth.registrationClosedBanner}
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-register-fullname"
                  className="block text-sm font-medium text-[#0A2540]"
                >
                  {t.auth.fullNameLabel}
                </label>
                <div className="relative mt-1.5">
                  <User
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52667A]"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-register-fullname"
                    type="text"
                    autoComplete="name"
                    required
                    maxLength={80}
                    placeholder={t.auth.fullNamePlaceholder}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    disabled={busy || !isRegistrationOpen}
                    className="min-h-[46px] w-full rounded-2xl border border-sky-200 bg-white pr-3.5 pl-10 text-sm text-[#0A2540] placeholder:text-slate-600 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20 disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-register-email"
                  className="block text-sm font-medium text-[#0A2540]"
                >
                  {t.auth.registerEmailLabel}
                </label>
                <div className="relative mt-1.5">
                  <Mail
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52667A]"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-register-email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder={t.auth.registerEmailPlaceholder}
                    value={registerEmail}
                    onChange={(e) => setRegisterEmail(e.target.value)}
                    disabled={busy || !isRegistrationOpen}
                    className="min-h-[46px] w-full rounded-2xl border border-sky-200 bg-white pr-3.5 pl-10 text-sm text-[#0A2540] placeholder:text-slate-600 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20 disabled:bg-slate-50"
                  />
                </div>
              </div>

              <InternationalPhoneField
                id="auth-register-phone"
                label={t.auth.phoneLabel}
                countryCode={countryCode}
                phoneInput={phoneInput}
                disabled={busy || !isRegistrationOpen}
                onChangeCountryCode={setCountryCode}
                onChangePhoneInput={setPhoneInput}
              />

              <div>
                <label
                  htmlFor="auth-register-password"
                  className="block text-sm font-medium text-[#0A2540]"
                >
                  {t.auth.passwordLabel}
                </label>
                <div className="relative mt-1.5">
                  <Lock
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52667A]"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-register-password"
                    type="password"
                    autoComplete="new-password"
                    required
                    placeholder={t.auth.registerPasswordPlaceholder}
                    value={registerPassword}
                    onChange={(e) => setRegisterPassword(e.target.value)}
                    disabled={busy || !isRegistrationOpen}
                    className="min-h-[46px] w-full rounded-2xl border border-sky-200 bg-white pr-3.5 pl-10 text-sm text-[#0A2540] placeholder:text-slate-600 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20 disabled:bg-slate-50"
                  />
                </div>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
                >
                  {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={busy || !isFirebaseConfigured || !isRegistrationOpen}
                className="btn-sk-primary flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isSubmitting ? t.auth.submittingRegister : t.auth.submitRegister}
                </span>
              </button>
            </form>
          )}

          <div className="my-4 flex items-center gap-3">
            <div className="h-px flex-1 bg-sky-100" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              {t.auth.orDivider}
            </span>
            <div className="h-px flex-1 bg-sky-100" />
          </div>

          <button
            type="button"
            disabled={busy || !isFirebaseConfigured}
            onClick={() => void handleGoogleSignIn()}
            className="flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-[#0A2540] shadow-2xs transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <GoogleGlyph />
            <span>
              {isGoogleSubmitting ? t.auth.submittingGoogle : t.auth.continueWithGoogle}
            </span>
          </button>

          <div className="mt-5 space-y-2 border-t border-sky-100 pt-4 text-center text-[11px] font-medium text-[#475569]">
            <div className="flex items-center justify-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#0369A1]" aria-hidden="true" />
              <span>
                {isEnglish
                  ? 'Secure & verified connection · SMessaging'
                  : 'Koneksi aman & terverifikasi · SMessaging'}
              </span>
            </div>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setLegalModalType('privacy')}
                className="font-semibold text-[#0369A1] hover:underline"
              >
                {t.auth.privacyLink}
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setLegalModalType('terms')}
                className="font-semibold text-[#0369A1] hover:underline"
              >
                {t.auth.termsLink}
              </button>
            </div>
          </div>
        </div>
      </main>

      <footer className="pb-2 text-center">
        <p className="text-xs font-semibold text-[#0A2540]">
          SMessaging — Global Connection
        </p>
        <p className="mt-0.5 text-[11px] text-[#475569]">
          {isEnglish ? 'Real-time communication platform' : 'Aplikasi komunikasi real-time'}
        </p>
      </footer>

      {legalModalType && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-legal-modal-title"
          onClick={() => setLegalModalType(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071D36]/65 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-sky-100 bg-white shadow-2xl"
          >
            <header className="flex items-center justify-between gap-2 bg-[#0A2540] px-4 py-3.5 text-white">
              <h2
                id="auth-legal-modal-title"
                className="font-display text-base font-bold text-white"
              >
                {legalModalType === 'privacy'
                  ? isEnglish
                    ? 'SMessaging Privacy Policy'
                    : 'Kebijakan Privasi SMessaging'
                  : isEnglish
                    ? 'SMessaging Terms of Service'
                    : 'Ketentuan Layanan SMessaging'}
              </h2>
              <button
                type="button"
                onClick={() => setLegalModalType(null)}
                aria-label={t.common.close}
                className="flex h-8 w-8 items-center justify-center rounded-full text-sky-200 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4.5 w-4.5" aria-hidden="true" />
              </button>
            </header>

            <div className="custom-scrollbar flex-1 overflow-y-auto p-4 sm:p-5">
              <div className="mb-3 grid grid-cols-2 gap-2 rounded-2xl bg-[#F4FAFF] p-1">
                <button
                  type="button"
                  onClick={() => setLegalModalType('privacy')}
                  aria-pressed={legalModalType === 'privacy'}
                  className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold transition-colors ${
                    legalModalType === 'privacy'
                      ? 'bg-white text-[#0A2540] shadow-xs'
                      : 'text-[#52667A] hover:text-[#0A2540]'
                  }`}
                >
                  {isEnglish ? 'Privacy Policy' : 'Kebijakan Privasi'}
                </button>
                <button
                  type="button"
                  onClick={() => setLegalModalType('terms')}
                  aria-pressed={legalModalType === 'terms'}
                  className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold transition-colors ${
                    legalModalType === 'terms'
                      ? 'bg-white text-[#0A2540] shadow-xs'
                      : 'text-[#52667A] hover:text-[#0A2540]'
                  }`}
                >
                  {isEnglish ? 'Terms of Service' : 'Ketentuan Layanan'}
                </button>
              </div>

              <LegalDocumentModalContent
                initialType={legalModalType}
                isEnglish={isEnglish}
              />
            </div>

            <footer className="border-t border-slate-100 bg-[#F4FAFF]/60 px-4 py-3">
              <button
                type="button"
                onClick={() => setLegalModalType(null)}
                className="btn-sk-primary w-full rounded-full py-2.5 text-sm font-semibold text-white"
              >
                {t.common.close}
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}

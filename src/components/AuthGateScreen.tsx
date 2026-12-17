import {
  ArrowLeft,
  Eye,
  EyeOff,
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
import {
  authService,
  isNativeCapacitorRuntime,
} from '../services/authService';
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
 * - Tab "Daftar Akun": Nama Lengkap, Email, Nomor Telepon Internasional (E.164), dan Kata Sandi
 */
export function AuthGateScreen({
  appConfig,
  onAuthenticated,
  onBackToLanding,
}: AuthGateScreenProps) {
  const { language, isEnglish, setLanguage, t } = useLanguage();
  const [activeTab, setActiveTab] = useState<AuthTab>('login');

  const [loginEmail, setLoginEmail] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [showLoginPassword, setShowLoginPassword] = useState<boolean>(false);

  const [fullName, setFullName] = useState<string>('');
  const [registerEmail, setRegisterEmail] = useState<string>('');
  const [countryCode, setCountryCode] = useState<string>('+62');
  const [phoneInput, setPhoneInput] = useState<string>('');
  const [registerPassword, setRegisterPassword] = useState<string>('');
  const [showRegisterPassword, setShowRegisterPassword] = useState<boolean>(false);

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [isResettingPassword, setIsResettingPassword] = useState<boolean>(false);
  const [showForgotForm, setShowForgotForm] = useState<boolean>(false);
  const [resetEmail, setResetEmail] = useState<string>('');
  const [legalModalType, setLegalModalType] = useState<LegalDocumentType | null>(null);

  const openForgotPasswordForm = () => {
    setErrorMessage(null);
    setResetNotice(null);
    setResetEmail(loginEmail.trim());
    setShowForgotForm(true);
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setResetNotice(null);
    const trimmed = resetEmail.trim();
    if (!trimmed) {
      setErrorMessage(
        isEnglish
          ? 'Please enter your registered email address.'
          : 'Masukkan alamat email terdaftar Anda.'
      );
      return;
    }
    setIsResettingPassword(true);
    try {
      await authService.sendPasswordReset(trimmed);
      setResetNotice(
        isEnglish
          ? 'Password reset link sent to ' + trimmed + '. Please check your inbox or Spam folder.'
          : 'Tautan atur ulang kata sandi telah dikirim ke ' + trimmed + '. Silakan periksa kotak masuk atau folder Spam Anda.'
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : isEnglish
            ? 'Could not send reset email. Please try again.'
            : 'Gagal mengirim email atur ulang kata sandi. Silakan coba lagi.'
      );
    } finally {
      setIsResettingPassword(false);
    }
  };
  const isNativeApp = isNativeCapacitorRuntime();
  const isRegistrationOpen =
    appConfig.allowRegistration && appConfig.registrationMode !== 'closed';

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
    if (isNativeApp) {
      setActiveTab('login');
      setShowForgotForm(false);
      setErrorMessage(
        isEnglish
          ? 'Please sign in directly with Email & Password in the Android app. If you created your account with Google on Web, tap "Forgot password?" to set a password.'
          : 'Silakan masuk langsung dengan Email & Kata Sandi di aplikasi Android. Jika akun dibuat lewat Google di Web, klik "Lupa kata sandi?" untuk membuat kata sandi.'
      );
      return;
    }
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
    <div className="bg-hero-gradient flex min-h-[100dvh] w-full flex-col justify-center overflow-x-hidden px-4 py-4 text-[#0A2540] sm:px-6 sm:py-6">
      <header className="mx-auto flex w-full max-w-md items-center justify-between gap-2 pt-1 pb-2">
        {onBackToLanding ? (
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-sky-200 bg-white px-3 py-1 text-xs font-semibold text-[#0A2540] shadow-2xs transition-colors hover:bg-sky-50"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#0369A1]" aria-hidden="true" />
            <span>{isEnglish ? 'Home' : 'Beranda'}</span>
          </button>
        ) : (
          <div className="w-[72px]" aria-hidden="true" />
        )}

        <BrandWordmark size="md" showMark />

        <div
          role="group"
          aria-label={isEnglish ? 'Select language' : 'Pilih bahasa'}
          className="inline-flex shrink-0 items-center rounded-full border border-sky-200/90 bg-white/95 p-0.5 shadow-2xs"
        >
          <button
            type="button"
            onClick={() => setLanguage('id')}
            aria-pressed={language === 'id'}
            className={`min-h-[28px] min-w-[28px] rounded-full px-2.5 text-xs font-bold transition-colors ${
              language === 'id'
                ? 'bg-[#00B4F0] text-white shadow-2xs'
                : 'text-[#52667A] hover:text-[#0A2540]'
            }`}
          >
            ID
          </button>
          <span className="text-slate-200 select-none" aria-hidden="true">
            |
          </span>
          <button
            type="button"
            onClick={() => setLanguage('en')}
            aria-pressed={language === 'en'}
            className={`min-h-[28px] min-w-[28px] rounded-full px-2.5 text-xs font-bold transition-colors ${
              language === 'en'
                ? 'bg-[#00B4F0] text-white shadow-2xs'
                : 'text-[#52667A] hover:text-[#0A2540]'
            }`}
          >
            EN
          </button>
        </div>
      </header>

      <main className="mx-auto my-auto w-full max-w-md py-2 sm:py-4">
        <div className="rounded-3xl border border-sky-100 bg-white p-5 shadow-[0_20px_50px_-12px_rgba(10,37,64,0.08)] sm:p-7">
          <div>
            <h1 className="font-display text-xl font-extrabold tracking-tight text-[#0A2540] sm:text-2xl">
              {activeTab === 'login'
                ? isEnglish
                  ? 'Sign In'
                  : 'Masuk'
                : isEnglish
                  ? 'Create Account'
                  : 'Daftar Akun'}
            </h1>
            <p className="mt-1 text-xs text-[#52667A] sm:text-sm">
              {activeTab === 'login'
                ? isEnglish
                  ? 'Sign in to continue chatting.'
                  : 'Masuk untuk lanjut mengobrol.'
                : isEnglish
                  ? 'Sign up for instant access.'
                  : 'Daftar dan langsung aktif tanpa menunggu.'}
            </p>
          </div>

          {appConfig.maintenanceMode && (
            <div className="mt-3.5 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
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
            <div className="mt-3.5 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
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
            className="mt-4 grid grid-cols-2 gap-1 rounded-2xl border border-sky-100 bg-[#F4FAFF] p-1"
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
              className={`min-h-[38px] rounded-xl px-2 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'login'
                  ? 'bg-white text-[#0A2540] shadow-xs'
                  : 'text-[#52667A] hover:text-[#0A2540]'
              }`}
            >
              {isEnglish ? 'Sign In' : 'Masuk'}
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
              className={`min-h-[38px] rounded-xl px-2 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'register'
                  ? 'bg-white text-[#0A2540] shadow-xs'
                  : 'text-[#52667A] hover:text-[#0A2540]'
              }`}
            >
              {isEnglish ? 'Sign Up' : 'Daftar Akun'}
            </button>
          </div>

          {activeTab === 'login' ? (
            showForgotForm ? (
              <form onSubmit={(e) => void handleForgotPasswordSubmit(e)} className="mt-4 space-y-3">
                <div className="rounded-2xl border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 text-xs text-[#2B4358]">
                  <p className="font-semibold text-[#0A2540]">
                    {isEnglish ? 'Reset your password' : 'Atur ulang kata sandi'}
                  </p>
                  <p className="mt-0.5">
                    {isEnglish
                      ? 'Enter your registered email address and we will send you a password reset link.'
                      : 'Masukkan alamat email terdaftar Anda, kami akan mengirimkan tautan untuk membuat kata sandi baru.'}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="auth-reset-email"
                    className="block text-xs font-medium text-[#0A2540] sm:text-sm"
                  >
                    {isEnglish ? 'Email Address' : 'Alamat Email'}
                  </label>
                  <div className="relative mt-1">
                    <Mail
                      className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52667A]"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-reset-email"
                      type="email"
                      autoComplete="email"
                      required
                      placeholder={isEnglish ? 'name@example.com' : 'nama@email.com'}
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      disabled={isResettingPassword}
                      className="min-h-[44px] w-full rounded-2xl border border-sky-200 bg-white pr-3.5 pl-10 text-sm text-[#0A2540] placeholder:text-slate-400 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20"
                    />
                  </div>
                </div>

                {resetNotice && (
                  <div
                    role="status"
                    className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800"
                  >
                    {resetNotice}
                  </div>
                )}

                {errorMessage && (
                  <div
                    role="alert"
                    className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800"
                  >
                    {errorMessage}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isResettingPassword || !isFirebaseConfigured}
                  className="btn-sk-primary flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-[0_10px_25px_-5px_rgba(0,180,240,0.35)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span>
                    {isResettingPassword
                      ? isEnglish
                        ? 'Sending...'
                        : 'Mengirim...'
                      : isEnglish
                        ? 'Send Reset Link'
                        : 'Kirim Tautan Reset'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowForgotForm(false);
                    setErrorMessage(null);
                    setResetNotice(null);
                  }}
                  className="w-full py-1.5 text-center text-xs font-medium text-[#008EC4] hover:underline"
                >
                  {isEnglish ? '← Back to Sign In' : '← Kembali ke Masuk'}
                </button>
              </form>
            ) : (
            <form onSubmit={(e) => void handleLoginSubmit(e)} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="auth-login-email"
                  className="block text-xs font-medium text-[#0A2540] sm:text-sm"
                >
                  {isEnglish ? 'Email Address' : 'Email Terdaftar'}
                </label>
                <div className="relative mt-1">
                  <Mail
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52667A]"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-login-email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="nama@email.com"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    disabled={busy}
                    className="min-h-[44px] w-full rounded-2xl border border-sky-200 bg-white pr-3.5 pl-10 text-sm text-[#0A2540] placeholder:text-slate-400 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="auth-login-password"
                    className="block text-xs font-medium text-[#0A2540] sm:text-sm"
                  >
                    {isEnglish ? 'Password' : 'Kata Sandi'}
                  </label>
                  <button
                    type="button"
                    onClick={openForgotPasswordForm}
                    disabled={busy || isResettingPassword || !isFirebaseConfigured}
                    className="text-xs font-medium text-[#008EC4] hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isResettingPassword
                      ? isEnglish
                        ? 'Sending...'
                        : 'Mengirim...'
                      : isEnglish
                        ? 'Forgot password?'
                        : 'Lupa kata sandi?'}
                  </button>
                </div>
                <div className="relative mt-1">
                  <Lock
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52667A]"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-login-password"
                    type={showLoginPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    placeholder={isEnglish ? 'Enter your password' : 'Masukkan kata sandi'}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    disabled={busy}
                    className="min-h-[44px] w-full rounded-2xl border border-sky-200 bg-white pr-11 pl-10 text-sm text-[#0A2540] placeholder:text-slate-400 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((prev) => !prev)}
                    disabled={busy}
                    aria-pressed={showLoginPassword}
                    aria-label={
                      showLoginPassword
                        ? isEnglish
                          ? 'Hide password'
                          : 'Sembunyikan kata sandi'
                        : isEnglish
                          ? 'Show password'
                          : 'Tampilkan kata sandi'
                    }
                    className="absolute inset-y-0 right-1.5 flex w-9 items-center justify-center rounded-xl text-[#52667A] transition-colors hover:text-[#0A2540] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00B4F0]/40 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {showLoginPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {resetNotice && (
                <div
                  role="status"
                  className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800"
                >
                  {resetNotice}
                </div>
              )}

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800"
                >
                  {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={busy || !isFirebaseConfigured}
                className="btn-sk-primary flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-[0_10px_25px_-5px_rgba(0,180,240,0.35)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>
                  {isSubmitting
                    ? isEnglish
                      ? 'Verifying...'
                      : 'Memverifikasi...'
                    : isEnglish
                      ? 'Sign In Now'
                      : 'Masuk Sekarang'}
                </span>
              </button>
            </form>
            )
          ) : (
            <form onSubmit={(e) => void handleRegisterSubmit(e)} className="mt-4 space-y-3">
              {!isRegistrationOpen && (
                <div
                  role="status"
                  className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs leading-relaxed text-amber-900"
                >
                  {isEnglish
                    ? 'New member registration is temporarily paused by the administrator. Please sign in if you already have an account.'
                    : 'Pendaftaran anggota baru sedang ditutup sementara oleh pengelola. Silakan masuk jika Anda sudah memiliki akun.'}
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-register-fullname"
                  className="block text-xs font-medium text-[#0A2540] sm:text-sm"
                >
                  {isEnglish ? 'Full Name' : 'Nama Lengkap'}
                </label>
                <div className="relative mt-1">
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
                    placeholder={isEnglish ? 'Your full name' : 'Nama lengkap Anda'}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    disabled={busy || !isRegistrationOpen}
                    className="min-h-[44px] w-full rounded-2xl border border-sky-200 bg-white pr-3.5 pl-10 text-sm text-[#0A2540] placeholder:text-slate-400 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20 disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-register-email"
                  className="block text-xs font-medium text-[#0A2540] sm:text-sm"
                >
                  {isEnglish ? 'Email Address' : 'Alamat Email'}
                </label>
                <div className="relative mt-1">
                  <Mail
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52667A]"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-register-email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="nama@email.com"
                    value={registerEmail}
                    onChange={(e) => setRegisterEmail(e.target.value)}
                    disabled={busy || !isRegistrationOpen}
                    className="min-h-[44px] w-full rounded-2xl border border-sky-200 bg-white pr-3.5 pl-10 text-sm text-[#0A2540] placeholder:text-slate-400 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20 disabled:bg-slate-50"
                  />
                </div>
              </div>

              <InternationalPhoneField
                id="auth-register-phone"
                label={isEnglish ? 'Phone Number' : 'Nomor Telepon / HP'}
                countryCode={countryCode}
                phoneInput={phoneInput}
                disabled={busy || !isRegistrationOpen}
                onChangeCountryCode={setCountryCode}
                onChangePhoneInput={setPhoneInput}
              />

              <div>
                <label
                  htmlFor="auth-register-password"
                  className="block text-xs font-medium text-[#0A2540] sm:text-sm"
                >
                  {isEnglish ? 'Password' : 'Kata Sandi'}
                </label>
                <div className="relative mt-1">
                  <Lock
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52667A]"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-register-password"
                    type={showRegisterPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    placeholder={isEnglish ? 'At least 6 characters' : 'Minimal 6 karakter'}
                    value={registerPassword}
                    onChange={(e) => setRegisterPassword(e.target.value)}
                    disabled={busy || !isRegistrationOpen}
                    className="min-h-[44px] w-full rounded-2xl border border-sky-200 bg-white pr-11 pl-10 text-sm text-[#0A2540] placeholder:text-slate-400 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20 disabled:bg-slate-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegisterPassword((prev) => !prev)}
                    disabled={busy || !isRegistrationOpen}
                    aria-pressed={showRegisterPassword}
                    aria-label={
                      showRegisterPassword
                        ? isEnglish
                          ? 'Hide password'
                          : 'Sembunyikan kata sandi'
                        : isEnglish
                          ? 'Show password'
                          : 'Tampilkan kata sandi'
                    }
                    className="absolute inset-y-0 right-1.5 flex w-9 items-center justify-center rounded-xl text-[#52667A] transition-colors hover:text-[#0A2540] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00B4F0]/40 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {showRegisterPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {resetNotice && (
                <div
                  role="status"
                  className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800"
                >
                  {resetNotice}
                </div>
              )}

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800"
                >
                  {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={busy || !isFirebaseConfigured || !isRegistrationOpen}
                className="btn-sk-primary flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-[0_10px_25px_-5px_rgba(0,180,240,0.35)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isSubmitting
                    ? isEnglish
                      ? 'Creating account...'
                      : 'Mendaftarkan akun...'
                    : isEnglish
                      ? 'Create SMessaging Account'
                      : 'Buat Akun SMessaging'}
                </span>
              </button>
            </form>
          )}

          <div className="my-3 flex items-center gap-3">
            <div className="h-px flex-1 bg-sky-100" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              {isEnglish ? 'OR' : 'ATAU'}
            </span>
            <div className="h-px flex-1 bg-sky-100" />
          </div>

          {isNativeApp ? (
            <div className="rounded-2xl border border-sky-200/90 bg-[#F4FAFF] px-3.5 py-3 text-left text-xs leading-relaxed text-[#2B4358]">
              <p className="font-semibold text-[#0A2540]">
                {isEnglish
                  ? 'Direct Email & Password Sign-In (Android App)'
                  : 'Masuk Langsung Email & Kata Sandi (Aplikasi Android)'}
              </p>
              <p className="mt-1">
                {isEnglish
                  ? 'To keep your session stable without browser OAuth redirects, sign in using Email & Password above. Registered via Google on Web? Set a password via "Forgot password?" using the same Gmail address.'
                  : 'Agar sesi tetap aman tanpa redirect browser, silakan masuk dengan Email & Kata Sandi di atas. Jika sebelumnya daftar via Google di Web, buat kata sandi lewat "Lupa kata sandi?" dengan email yang sama.'}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {activeTab !== 'login' || showForgotForm ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('login');
                      setShowForgotForm(false);
                      setErrorMessage(null);
                    }}
                    className="font-semibold text-[#008EC4] hover:underline"
                  >
                    {isEnglish
                      ? 'Go to Email Sign In →'
                      : 'Masuk dengan Email & Kata Sandi →'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy || !isFirebaseConfigured}
                    onClick={openForgotPasswordForm}
                    className="font-semibold text-[#008EC4] hover:underline disabled:opacity-60"
                  >
                    {isEnglish
                      ? 'Set password for Google account →'
                      : 'Buat kata sandi untuk akun Google →'}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy || !isFirebaseConfigured}
              onClick={() => void handleGoogleSignIn()}
              className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-[#0A2540] shadow-2xs transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <GoogleGlyph />
              <span>
                {isGoogleSubmitting
                  ? isEnglish
                    ? 'Connecting Google...'
                    : 'Menghubungkan Google...'
                  : isEnglish
                    ? 'Continue with Google'
                    : 'Lanjutkan dengan Google'}
              </span>
            </button>
          )}

          <div className="mt-4 border-t border-sky-100/80 pt-3 text-center text-[11px] font-medium text-[#475569]">
            <div className="flex items-center justify-center gap-1.5 text-sky-700">
              <ShieldCheck className="h-3.5 w-3.5 text-[#0369A1]" aria-hidden="true" />
              <span>
                {isEnglish
                  ? 'End-to-End Encrypted & Verified'
                  : 'Koneksi aman & terenkripsi E2EE'}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setLegalModalType('privacy')}
                className="font-semibold text-[#0369A1] hover:underline"
              >
                {isEnglish ? 'Privacy Policy' : 'Kebijakan Privasi'}
              </button>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <button
                type="button"
                onClick={() => setLegalModalType('terms')}
                className="font-semibold text-[#0369A1] hover:underline"
              >
                {isEnglish ? 'Terms of Service' : 'Ketentuan Layanan'}
              </button>
            </div>
          </div>
        </div>
      </main>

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

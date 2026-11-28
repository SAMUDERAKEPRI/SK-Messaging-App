import { Lock, Mail, UserCheck, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { isFirebaseConfigured, missingFirebaseEnvVars } from '../lib/firebase';
import { authService } from '../services/authService';
import type { AuthSession, UserProfile } from '../types/messaging';
import { validateEmailInput } from '../utils/validation';
import { BrandWordmark } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthGateScreenProps {
  onAuthenticated: (session: AuthSession, profile: UserProfile) => void;
}

type AuthTab = 'google_guest' | 'email';

/**
 * Layar masuk SK Messaging terintegrasi dengan Firebase Authentication:
 * - Masuk dengan Google (signInWithPopup)
 * - Masuk / Daftar menggunakan Email & Kata Sandi
 * - Masuk Cepat sebagai Tamu (Anonymous Auth dengan displayName valid)
 * - Fallback Mode Pratinjau Lokal apabila variabel VITE_FIREBASE_* belum diisi
 */
export function AuthGateScreen({ onAuthenticated }: AuthGateScreenProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>('google_guest');
  const [guestName, setGuestName] = useState<string>('');

  const [emailMode, setEmailMode] = useState<'login' | 'register'>('login');
  const [registerName, setRegisterName] = useState<string>('');
  const [emailInput, setEmailInput] = useState<string>('');
  const [passwordInput, setPasswordInput] = useState<string>('');

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const result = await authService.signInWithGoogle();
      onAuthenticated(result.session, result.profile);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal masuk dengan Google.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGuestOrAnonymousSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const cleanedName = guestName.trim();
    if (cleanedName.length < 2) {
      setErrorMessage('Masukkan nama tampilan minimal 2 karakter.');
      return;
    }

    if (!isFirebaseConfigured) {
      const previewResult = authService.signInLocalPreview(cleanedName);
      onAuthenticated(previewResult.session, previewResult.profile);
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await authService.signInAnonymouslyWithName(cleanedName);
      onAuthenticated(result.session, result.profile);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal masuk sebagai tamu Firebase.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const emailCheck = validateEmailInput(emailInput);
    if (!emailCheck.valid) {
      setErrorMessage(emailCheck.error ?? 'Format email tidak valid.');
      return;
    }
    if (passwordInput.length < 6) {
      setErrorMessage('Kata sandi minimal 6 karakter.');
      return;
    }
    if (emailMode === 'register' && registerName.trim().length < 2) {
      setErrorMessage('Masukkan nama tampilan minimal 2 karakter.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result =
        emailMode === 'register'
          ? await authService.registerWithEmail(
              registerName,
              emailCheck.normalized,
              passwordInput
            )
          : await authService.signInWithEmail(emailCheck.normalized, passwordInput);
      onAuthenticated(result.session, result.profile);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Autentikasi email gagal.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] w-full flex-col justify-between overflow-x-hidden bg-[#F4F7FB] px-4 py-8 text-slate-900 sm:px-8">
      <header className="mx-auto flex w-full max-w-md items-center justify-center pt-2">
        <BrandWordmark size="lg" />
      </header>

      <main className="mx-auto my-auto w-full max-w-md py-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Masuk ke samuderakepri
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            {isFirebaseConfigured
              ? 'Terhubung langsung ke Firebase Authentication & Cloud Firestore.'
              : 'Masuk untuk mengakses ruang komunikasi real-time SK Messaging.'}
          </p>

          {!isFirebaseConfigured && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
              <p className="font-semibold">Konfigurasi Firebase belum diisi</p>
              <p className="mt-0.5">
                Salin <code className="font-mono">.env.example</code> menjadi{' '}
                <code className="font-mono">.env.local</code> dan isi{' '}
                <code className="font-mono">{missingFirebaseEnvVars[0] ?? 'VITE_FIREBASE_*'}</code>.
                Sementara itu Anda tetap dapat masuk lewat Mode Pratinjau Lokal di bawah.
              </p>
            </div>
          )}

          <div
            role="tablist"
            aria-label="Metode masuk SK Messaging"
            className="mt-5 grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'google_guest'}
              disabled={isSubmitting}
              onClick={() => {
                setActiveTab('google_guest');
                setErrorMessage(null);
              }}
              className={`min-h-[38px] rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'google_guest'
                  ? 'bg-white text-[#083B6B] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Google & Masuk Cepat
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'email'}
              disabled={isSubmitting}
              onClick={() => {
                setActiveTab('email');
                setErrorMessage(null);
              }}
              className={`min-h-[38px] rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'email'
                  ? 'bg-white text-[#083B6B] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Email & Sandi
            </button>
          </div>

          {activeTab === 'google_guest' ? (
            <div className="mt-5 space-y-5">
              <button
                type="button"
                disabled={isSubmitting || !isFirebaseConfigured}
                onClick={() => void handleGoogleLogin()}
                className="flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-55"
              >
                <svg className="h-4.5 w-4.5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>Masuk dengan Google</span>
              </button>

              <div className="relative flex items-center py-0.5">
                <span className="h-px flex-1 bg-slate-200" />
                <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {isFirebaseConfigured ? 'Atau Masuk Cepat (Anonim)' : 'Atau Pratinjau Lokal'}
                </span>
                <span className="h-px flex-1 bg-slate-200" />
              </div>

              <form onSubmit={(e) => void handleGuestOrAnonymousSubmit(e)} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="auth-guest-name"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Nama Tampilan Pengirim
                  </label>
                  <input
                    id="auth-guest-name"
                    type="text"
                    maxLength={60}
                    placeholder="Contoh: Ardiansyah Putra"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    disabled={isSubmitting}
                    className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4F8A] focus:outline-none focus:ring-2 focus:ring-[#0B4F8A]/20"
                  />
                </div>

                {errorMessage && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
                  >
                    {errorMessage}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0B4F8A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#083B6B] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <UserCheck className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isSubmitting
                      ? 'Menghubungkan...'
                      : isFirebaseConfigured
                        ? 'Masuk sebagai Tamu Firebase'
                        : 'Masuk Mode Pratinjau Lokal'}
                  </span>
                </button>
              </form>
            </div>
          ) : (
            <form onSubmit={(e) => void handleEmailSubmit(e)} className="mt-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">
                  {emailMode === 'login' ? 'Masuk Akun Terdaftar' : 'Buat Akun Baru'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode((m) => (m === 'login' ? 'register' : 'login'));
                    setErrorMessage(null);
                  }}
                  className="text-xs font-semibold text-[#0B4F8A] hover:underline"
                >
                  {emailMode === 'login' ? 'Daftar akun baru' : 'Sudah punya akun? Masuk'}
                </button>
              </div>

              {emailMode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-register-name"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Nama Tampilan
                  </label>
                  <input
                    id="auth-register-name"
                    type="text"
                    maxLength={60}
                    placeholder="Contoh: Nadia Kusuma"
                    value={registerName}
                    onChange={(e) => setRegisterName(e.target.value)}
                    disabled={isSubmitting}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4F8A] focus:outline-none focus:ring-2 focus:ring-[#0B4F8A]/20"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email-input"
                  className="block text-sm font-medium text-slate-700"
                >
                  Email
                </label>
                <div className="relative mt-1.5">
                  <Mail
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-email-input"
                    type="email"
                    autoComplete="email"
                    placeholder="nama@samuderakepri.co.id"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    disabled={isSubmitting}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4F8A] focus:outline-none focus:ring-2 focus:ring-[#0B4F8A]/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-password-input"
                  className="block text-sm font-medium text-slate-700"
                >
                  Kata Sandi
                </label>
                <div className="relative mt-1.5">
                  <Lock
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-password-input"
                    type="password"
                    autoComplete={emailMode === 'login' ? 'current-password' : 'new-password'}
                    placeholder="Minimal 6 karakter"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    disabled={isSubmitting}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4F8A] focus:outline-none focus:ring-2 focus:ring-[#0B4F8A]/20"
                  />
                </div>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
                >
                  {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting || !isFirebaseConfigured}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0B4F8A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#083B6B] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {emailMode === 'register' && (
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {isSubmitting
                    ? 'Memproses...'
                    : emailMode === 'login'
                      ? 'Masuk dengan Email'
                      : 'Daftar & Masuk'}
                </span>
              </button>
            </form>
          )}
        </div>
      </main>

      <footer className="flex flex-col items-center gap-3 pb-2 text-center">
        <PWAInstallButton variant="pill" />
        <p className="text-xs font-medium text-slate-500">
          Oleh PT Media Samudera Kepri
        </p>
      </footer>
    </div>
  );
}

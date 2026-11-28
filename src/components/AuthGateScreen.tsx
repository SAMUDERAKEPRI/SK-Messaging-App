import { Lock, Mail, Phone, ShieldAlert, User, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { isFirebaseConfigured, missingFirebaseEnvVars } from '../lib/firebase';
import { authService } from '../services/authService';
import type { AppGlobalConfig, AuthSession, UserProfile } from '../types/messaging';
import {
  COUNTRY_CODES,
  validateEmailInput,
  validatePhoneInput,
} from '../utils/validation';
import { BrandWordmark } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthGateScreenProps {
  appConfig: AppGlobalConfig;
  onAuthenticated: (session: AuthSession, profile: UserProfile) => void;
}

type AuthTab = 'login' | 'register';

/**
 * Layar masuk & pendaftaran anggota baru SK Messaging:
 * - Tab "Masuk": Email & Kata Sandi
 * - Tab "Daftar Anggota Baru": Nama Lengkap, Email, Nomor Telepon / WhatsApp wajib diisi, dan Kata Sandi
 */
export function AuthGateScreen({ appConfig, onAuthenticated }: AuthGateScreenProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>('login');

  const [loginEmail, setLoginEmail] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');

  const [fullName, setFullName] = useState<string>('');
  const [registerEmail, setRegisterEmail] = useState<string>('');
  const [countryCode, setCountryCode] = useState<string>('+62');
  const [phoneInput, setPhoneInput] = useState<string>('');
  const [registerPassword, setRegisterPassword] = useState<string>('');

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const emailCheck = validateEmailInput(loginEmail);
    if (!emailCheck.valid) {
      setErrorMessage(emailCheck.error ?? 'Format email tidak valid.');
      return;
    }
    if (loginPassword.length < 6) {
      setErrorMessage('Kata sandi minimal 6 karakter.');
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
        err instanceof Error ? err.message : 'Gagal masuk ke akun SK Messaging.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!appConfig.allowRegistration) {
      setErrorMessage(
        'Pendaftaran anggota baru sedang ditutup sementara oleh Admin redaksi.'
      );
      return;
    }

    const cleanedName = fullName.trim().replace(/\s+/g, ' ');
    if (cleanedName.length < 2) {
      setErrorMessage('Nama lengkap wajib diisi minimal 2 karakter.');
      return;
    }

    const emailCheck = validateEmailInput(registerEmail);
    if (!emailCheck.valid) {
      setErrorMessage(emailCheck.error ?? 'Format alamat email tidak valid.');
      return;
    }

    const phoneCheck = validatePhoneInput(countryCode, phoneInput);
    if (!phoneCheck.valid) {
      setErrorMessage(
        phoneCheck.error ?? 'Nomor telepon / WhatsApp wajib diisi dengan benar.'
      );
      return;
    }

    if (registerPassword.length < 6) {
      setErrorMessage('Kata sandi minimal 6 karakter.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await authService.registerWithEmail({
        displayName: cleanedName,
        email: emailCheck.normalized,
        phoneNumber: phoneCheck.normalized,
        password: registerPassword,
      });
      onAuthenticated(result.session, result.profile);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Pendaftaran anggota baru gagal.'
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
            {activeTab === 'login' ? 'Masuk ke samuderakepri' : 'Daftar Anggota Baru'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            {activeTab === 'login'
              ? 'Masuk menggunakan email dan kata sandi akun redaksi Anda.'
              : 'Lengkapi data anggota. Akun baru akan diverifikasi oleh Admin redaksi.'}
          </p>

          {appConfig.maintenanceMode && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <p>
                <span className="font-semibold">Mode Pemeliharaan Aktif:</span> Akses ruang obrolan sementara dibatasi khusus untuk Admin redaksi.
              </p>
            </div>
          )}

          {!isFirebaseConfigured && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
              <p className="font-semibold">Konfigurasi Firebase belum lengkap</p>
              <p className="mt-0.5">
                Lengkapi variabel <code className="font-mono">{missingFirebaseEnvVars[0] ?? 'VITE_FIREBASE_*'}</code> terlebih dahulu.
              </p>
            </div>
          )}

          <div
            role="tablist"
            aria-label="Autentikasi anggota SK Messaging"
            className="mt-5 grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'login'}
              disabled={isSubmitting}
              onClick={() => {
                setActiveTab('login');
                setErrorMessage(null);
              }}
              className={`min-h-[38px] rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'login'
                  ? 'bg-white text-[#083B6B] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'register'}
              disabled={isSubmitting}
              onClick={() => {
                setActiveTab('register');
                setErrorMessage(null);
              }}
              className={`min-h-[38px] rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'register'
                  ? 'bg-white text-[#083B6B] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Daftar Anggota Baru
            </button>
          </div>

          {activeTab === 'login' ? (
            <form onSubmit={(e) => void handleLoginSubmit(e)} className="mt-5 space-y-3.5">
              <div>
                <label
                  htmlFor="auth-login-email"
                  className="block text-sm font-medium text-slate-700"
                >
                  Alamat Email
                </label>
                <div className="relative mt-1.5">
                  <Mail
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-login-email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="nama@samuderakepri.co.id"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    disabled={isSubmitting}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4F8A] focus:outline-none focus:ring-2 focus:ring-[#0B4F8A]/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-login-password"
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
                    id="auth-login-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    placeholder="Masukkan kata sandi"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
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
                <span>{isSubmitting ? 'Memeriksa akun...' : 'Masuk'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleRegisterSubmit(e)} className="mt-5 space-y-3.5">
              {!appConfig.allowRegistration && (
                <div
                  role="status"
                  className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900"
                >
                  Pendaftaran anggota baru sedang ditutup sementara oleh Admin redaksi.
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-register-fullname"
                  className="block text-sm font-medium text-slate-700"
                >
                  Nama Lengkap
                </label>
                <div className="relative mt-1.5">
                  <User
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-register-fullname"
                    type="text"
                    autoComplete="name"
                    required
                    maxLength={80}
                    placeholder="Contoh: Ardiansyah Putra"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    disabled={isSubmitting || !appConfig.allowRegistration}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4F8A] focus:outline-none focus:ring-2 focus:ring-[#0B4F8A]/20 disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-register-email"
                  className="block text-sm font-medium text-slate-700"
                >
                  Alamat Email
                </label>
                <div className="relative mt-1.5">
                  <Mail
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-register-email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="nama@samuderakepri.co.id"
                    value={registerEmail}
                    onChange={(e) => setRegisterEmail(e.target.value)}
                    disabled={isSubmitting || !appConfig.allowRegistration}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4F8A] focus:outline-none focus:ring-2 focus:ring-[#0B4F8A]/20 disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-register-phone"
                  className="block text-sm font-medium text-slate-700"
                >
                  Nomor Telepon / WhatsApp
                </label>
                <div className="mt-1.5 flex gap-2">
                  <label htmlFor="auth-register-country" className="sr-only">
                    Kode negara telepon
                  </label>
                  <select
                    id="auth-register-country"
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    disabled={isSubmitting || !appConfig.allowRegistration}
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-medium text-slate-800 focus:border-[#0B4F8A] focus:outline-none focus:ring-2 focus:ring-[#0B4F8A]/20 disabled:bg-slate-50"
                  >
                    {COUNTRY_CODES.map((item) => (
                      <option key={item.code} value={item.code}>
                        {item.code}
                      </option>
                    ))}
                  </select>
                  <div className="relative min-w-0 flex-1">
                    <Phone
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-register-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      required
                      placeholder="812 3456 7890"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      disabled={isSubmitting || !appConfig.allowRegistration}
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4F8A] focus:outline-none focus:ring-2 focus:ring-[#0B4F8A]/20 disabled:bg-slate-50"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-register-password"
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
                    id="auth-register-password"
                    type="password"
                    autoComplete="new-password"
                    required
                    placeholder="Minimal 6 karakter"
                    value={registerPassword}
                    onChange={(e) => setRegisterPassword(e.target.value)}
                    disabled={isSubmitting || !appConfig.allowRegistration}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4F8A] focus:outline-none focus:ring-2 focus:ring-[#0B4F8A]/20 disabled:bg-slate-50"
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
                disabled={
                  isSubmitting || !isFirebaseConfigured || !appConfig.allowRegistration
                }
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0B4F8A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#083B6B] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isSubmitting ? 'Mendaftarkan akun...' : 'Daftar Anggota Baru'}
                </span>
              </button>
            </form>
          )}
        </div>
      </main>

      <footer className="flex flex-col items-center gap-3 pb-2 text-center">
        <PWAInstallButton variant="pill" />
        <div>
          <p className="text-xs font-medium text-slate-500">
            Oleh PT Media Samudera Kepri
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Aplikasi komunikasi real-time
          </p>
        </div>
      </footer>
    </div>
  );
}

import {
  ArrowLeft,
  ChevronDown,
  Lock,
  Mail,
  Phone,
  Search,
  ShieldAlert,
  ShieldCheck,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { isFirebaseConfigured, missingFirebaseEnvVars } from '../lib/firebase';
import { authService } from '../services/authService';
import type { AppGlobalConfig, AuthSession, UserProfile } from '../types/messaging';
import { normalizePhoneNumber } from '../utils/phoneUtils';
import {
  COUNTRY_CODES,
  validateEmailInput,
  validatePhoneInput,
} from '../utils/validation';
import type { LegalDocumentType } from '../data/legalDocuments';
import { BrandWordmark } from './BrandLogo';
import { LegalDocumentModalContent } from './LegalDocumentView';

interface AuthGateScreenProps {
  appConfig: AppGlobalConfig;
  onAuthenticated: (session: AuthSession, profile: UserProfile) => void;
  onBackToLanding?: () => void;
}

type AuthTab = 'login' | 'register';

/**
 * Layar masuk & pendaftaran anggota baru SMessaging — Global Connection:
 * - Tab "Masuk": Email & Kata Sandi
 * - Tab "Daftar Anggota Baru": Nama Lengkap, Email, Nomor Telepon / WhatsApp wajib diisi, dan Kata Sandi
 */
export function AuthGateScreen({
  appConfig,
  onAuthenticated,
  onBackToLanding,
}: AuthGateScreenProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>('login');

  const [loginEmail, setLoginEmail] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');

  const [fullName, setFullName] = useState<string>('');
  const [registerEmail, setRegisterEmail] = useState<string>('');
  const [countryCode, setCountryCode] = useState<string>('+62');
  const [countryPickerOpen, setCountryPickerOpen] = useState<boolean>(false);
  const [countrySearch, setCountrySearch] = useState<string>('');
  const [phoneInput, setPhoneInput] = useState<string>('');
  const [registerPassword, setRegisterPassword] = useState<string>('');

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [legalModalType, setLegalModalType] = useState<LegalDocumentType | null>(null);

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

  const selectedCountry = useMemo(
    () => COUNTRY_CODES.find((c) => c.code === countryCode) ?? COUNTRY_CODES[0],
    [countryCode]
  );

  const filteredCountries = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return COUNTRY_CODES;
    return COUNTRY_CODES.filter(
      (item) =>
        item.code.toLowerCase().includes(q) ||
        item.label.toLowerCase().includes(q) ||
        item.short.toLowerCase().includes(q)
    );
  }, [countrySearch]);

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
        err instanceof Error ? err.message : 'Gagal masuk ke akun SMessaging.'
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
        'Pendaftaran anggota baru sedang ditutup sementara oleh pengelola.'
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

    const standardizedPhone =
      normalizePhoneNumber(phoneCheck.normalized, countryCode) || phoneCheck.normalized;

    if (registerPassword.length < 6) {
      setErrorMessage('Kata sandi minimal 6 karakter.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await authService.registerWithEmail({
        displayName: cleanedName,
        email: emailCheck.normalized,
        phoneNumber: standardizedPhone,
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
    <div className="bg-hero-gradient flex min-h-[100dvh] w-full flex-col justify-between overflow-x-hidden px-4 py-6 text-[#0A2540] sm:px-8 sm:py-8">
      <header className="mx-auto flex w-full max-w-md items-center justify-between gap-3 pt-1">
        {onBackToLanding ? (
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-sky-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0A2540] shadow-2xs transition-colors hover:bg-sky-50"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#0369A1]" aria-hidden="true" />
            <span>Beranda</span>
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
                {activeTab === 'login' ? 'Masuk ke SMessaging' : 'Daftar Anggota Baru'}
              </h1>
              <p className="mt-1.5 text-sm text-[#475569]">
                {activeTab === 'login'
                  ? 'Masuk dengan email dan kata sandi akun Anda untuk langsung terhubung.'
                  : 'Lengkapi data diri Anda. Akun baru akan diperiksa pengelola sebelum aktif.'}
              </p>
            </div>
          </div>

          {/* 3 Langkah Ringkas untuk Pengguna Umum */}
          <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-sky-100 bg-[#F4FAFF] p-2.5 text-center">
            <div className="rounded-xl bg-white px-2 py-2 shadow-2xs">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-sky-100 text-[11px] font-bold text-[#0369A1]">
                1
              </span>
              <p className="mt-1 text-[11px] font-semibold text-[#0A2540]">
                Isi Data Akun
              </p>
            </div>
            <div className="rounded-xl bg-white px-2 py-2 shadow-2xs">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-sky-100 text-[11px] font-bold text-[#0369A1]">
                2
              </span>
              <p className="mt-1 text-[11px] font-semibold text-[#0A2540]">
                Verifikasi Akses
              </p>
            </div>
            <div className="rounded-xl bg-white px-2 py-2 shadow-2xs">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-sky-100 text-[11px] font-bold text-[#0369A1]">
                3
              </span>
              <p className="mt-1 text-[11px] font-semibold text-[#0A2540]">
                Mulai Mengobrol
              </p>
            </div>
          </div>

          {appConfig.maintenanceMode && (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <p>
                <span className="font-semibold">Mode Pemeliharaan Aktif:</span> Akses ruang obrolan sementara dibatasi khusus untuk pengelola.
              </p>
            </div>
          )}

          {!isFirebaseConfigured && (
            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
              <p className="font-semibold">Layanan koneksi belum aktif</p>
              <p className="mt-0.5">
                Konfigurasi server ({missingFirebaseEnvVars[0] ?? 'VITE_FIREBASE_*'}) perlu dilengkapi terlebih dahulu.
              </p>
            </div>
          )}

          <div
            role="tablist"
            aria-label="Autentikasi anggota SMessaging"
            className="mt-5 grid grid-cols-2 gap-1 rounded-2xl border border-sky-100 bg-[#F4FAFF] p-1"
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
              className={`min-h-[40px] rounded-xl px-2 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'login'
                  ? 'bg-white text-[#0A2540] shadow-xs'
                  : 'text-[#475569] hover:text-[#0A2540]'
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
              className={`min-h-[40px] rounded-xl px-2 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'register'
                  ? 'bg-white text-[#0A2540] shadow-xs'
                  : 'text-[#475569] hover:text-[#0A2540]'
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
                  className="block text-sm font-medium text-[#0A2540]"
                >
                  Alamat Email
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
                    placeholder="nama@email.com"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    disabled={isSubmitting}
                    className="min-h-[46px] w-full rounded-2xl border border-sky-200 bg-white pr-3.5 pl-10 text-sm text-[#0A2540] placeholder:text-slate-600 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-login-password"
                  className="block text-sm font-medium text-[#0A2540]"
                >
                  Kata Sandi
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
                    placeholder="Masukkan kata sandi"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    disabled={isSubmitting}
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
                disabled={isSubmitting || !isFirebaseConfigured}
                className="btn-sk-primary flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>{isSubmitting ? 'Memeriksa akun...' : 'Masuk'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleRegisterSubmit(e)} className="mt-5 space-y-3.5">
              {!appConfig.allowRegistration && (
                <div
                  role="status"
                  className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900"
                >
                  Pendaftaran anggota baru sedang ditutup sementara oleh pengelola.
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-register-fullname"
                  className="block text-sm font-medium text-[#0A2540]"
                >
                  Nama Lengkap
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
                    placeholder="Contoh: Ardiansyah Putra"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    disabled={isSubmitting || !appConfig.allowRegistration}
                    className="min-h-[46px] w-full rounded-2xl border border-sky-200 bg-white pr-3.5 pl-10 text-sm text-[#0A2540] placeholder:text-slate-600 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20 disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-register-email"
                  className="block text-sm font-medium text-[#0A2540]"
                >
                  Alamat Email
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
                    placeholder="nama@email.com"
                    value={registerEmail}
                    onChange={(e) => setRegisterEmail(e.target.value)}
                    disabled={isSubmitting || !appConfig.allowRegistration}
                    className="min-h-[46px] w-full rounded-2xl border border-sky-200 bg-white pr-3.5 pl-10 text-sm text-[#0A2540] placeholder:text-slate-600 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20 disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div className="relative">
                <label
                  htmlFor="auth-register-phone"
                  className="block text-sm font-medium text-[#0A2540]"
                >
                  Nomor Telepon / WhatsApp
                </label>
                <div className="mt-1.5 flex gap-2">
                  <button
                    type="button"
                    disabled={isSubmitting || !appConfig.allowRegistration}
                    onClick={() => setCountryPickerOpen((prev) => !prev)}
                    aria-expanded={countryPickerOpen}
                    className="inline-flex min-h-[46px] shrink-0 items-center gap-1.5 rounded-2xl border border-sky-200 bg-[#F4FAFF] px-3 text-sm font-semibold text-[#0A2540] transition-colors hover:bg-sky-50 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20 disabled:opacity-60"
                  >
                    <span className="sr-only">Pilih kode negara telepon: </span>
                    <span>{selectedCountry.short} </span>
                    <span className="text-[#0369A1]">{selectedCountry.code}</span>
                    <ChevronDown className="h-3.5 w-3.5 text-[#475569]" aria-hidden="true" />
                  </button>
                  <div className="relative min-w-0 flex-1">
                    <Phone
                      className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52667A]"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-register-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      required
                      placeholder="0812 3456 7890"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      disabled={isSubmitting || !appConfig.allowRegistration}
                      className="min-h-[46px] w-full rounded-2xl border border-sky-200 bg-white pr-3.5 pl-10 text-sm text-[#0A2540] placeholder:text-slate-600 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20 disabled:bg-slate-50"
                    />
                  </div>
                </div>
                {phoneInput.trim() && (
                  <p className="mt-1 text-[11px] text-[#475569]">
                    Format standar akun:{' '}
                    <span className="font-semibold text-[#0369A1]">
                      {normalizePhoneNumber(phoneInput, countryCode) || phoneInput.trim()}
                    </span>
                  </p>
                )}

                {countryPickerOpen && (
                  <div className="absolute right-0 left-0 z-30 mt-2 overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-xl">
                    <div className="border-b border-sky-100 bg-[#F4FAFF] p-2">
                      <div className="relative">
                        <Search
                          className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#52667A]"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={countrySearch}
                          onChange={(e) => setCountrySearch(e.target.value)}
                          placeholder="Cari negara atau kode (+62, +65, +1)..."
                          className="min-h-[36px] w-full rounded-xl border border-sky-200 bg-white pr-3 pl-8 text-xs text-[#0A2540] placeholder:text-slate-600 focus:border-[#00B4F0] focus:outline-none"
                        />
                      </div>
                    </div>
                    <ul className="custom-scrollbar max-h-44 divide-y divide-slate-100 overflow-y-auto">
                      {filteredCountries.length === 0 ? (
                        <li className="px-3.5 py-3 text-center text-xs text-[#52667A]">
                          Kode negara tidak ditemukan
                        </li>
                      ) : (
                        filteredCountries.map((item) => (
                          <li key={item.code}>
                            <button
                              type="button"
                              onClick={() => {
                                setCountryCode(item.code);
                                setCountryPickerOpen(false);
                                setCountrySearch('');
                              }}
                              className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-sky-50 ${
                                item.code === countryCode
                                  ? 'bg-[#E0F2FE] font-bold text-[#0A2540]'
                                  : 'text-[#0A2540]'
                              }`}
                            >
                              <span>{item.label}</span>
                              <span className="font-mono text-[11px] text-[#52667A]">
                                {item.short}
                              </span>
                            </button>
                          </li>
                        ))
                      )}
                    </ul>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="auth-register-password"
                  className="block text-sm font-medium text-[#0A2540]"
                >
                  Kata Sandi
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
                    placeholder="Minimal 6 karakter"
                    value={registerPassword}
                    onChange={(e) => setRegisterPassword(e.target.value)}
                    disabled={isSubmitting || !appConfig.allowRegistration}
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
                disabled={
                  isSubmitting || !isFirebaseConfigured || !appConfig.allowRegistration
                }
                className="btn-sk-primary flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isSubmitting ? 'Mendaftarkan akun...' : 'Daftar Anggota Baru'}
                </span>
              </button>
            </form>
          )}

          <div className="mt-5 space-y-2 border-t border-sky-100 pt-4 text-center text-[11px] font-medium text-[#475569]">
            <div className="flex items-center justify-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#0369A1]" aria-hidden="true" />
              <span>Koneksi aman &amp; terverifikasi · SMessaging</span>
            </div>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setLegalModalType('privacy')}
                className="font-semibold text-[#0369A1] hover:underline"
              >
                Kebijakan Privasi
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setLegalModalType('terms')}
                className="font-semibold text-[#0369A1] hover:underline"
              >
                Ketentuan Layanan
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
          Aplikasi komunikasi real-time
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
                  ? 'Kebijakan Privasi SMessaging'
                  : 'Ketentuan Layanan SMessaging'}
              </h2>
              <button
                type="button"
                onClick={() => setLegalModalType(null)}
                aria-label="Tutup"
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
                  Kebijakan Privasi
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
                  Ketentuan Layanan
                </button>
              </div>

              <LegalDocumentModalContent initialType={legalModalType} />
            </div>

            <footer className="border-t border-slate-100 bg-[#F4FAFF]/60 px-4 py-3">
              <button
                type="button"
                onClick={() => setLegalModalType(null)}
                className="btn-sk-primary w-full rounded-full py-2.5 text-sm font-semibold text-white"
              >
                Tutup
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}

import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCheck,
  Download,
  Globe,
  Lock,
  Menu,
  SendHorizontal,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BrandMark, BrandWordmark } from './BrandLogo';

interface LandingPageProps {
  onEnterWebApp: () => void;
}

interface DemoChatMessage {
  id: string;
  senderName: string;
  senderLocation?: string;
  initial: string;
  isOwn: boolean;
  text: string;
  time: string;
  status?: 'sent' | 'read';
}

type ActiveModalType = 'web' | 'apk' | 'info' | null;

const INITIAL_DEMO_MESSAGES: DemoChatMessage[] = [
  {
    id: 'demo-1',
    senderName: 'Rizky Pratama',
    senderLocation: 'Tanjungpinang',
    initial: 'R',
    isOwn: false,
    text: 'Halo tim! Sinkronisasi aplikasi Android SMessaging dengan versi Web berjalan sangat mulus.',
    time: '08:30',
  },
  {
    id: 'demo-2',
    senderName: 'Anda',
    initial: 'A',
    isOwn: true,
    text: 'Mantap! Notifikasi pesan dan panggilan langsung masuk tanpa jeda. Coba ketik pesan di bawah ini.',
    time: '08:31',
    status: 'read',
  },
];

const DEMO_AUTO_REPLIES = [
  'Pesan diterima secara real-time melalui SMessaging! Siap digunakan di Web maupun Android.',
  'Keren! Sinkronisasi antar perangkat Android dan peramban berjalan mulus.',
  'Terima kasih telah mencoba pratinjau interaktif SMessaging — Global Connection.',
];

function getNowClock(): string {
  try {
    return new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '08:32';
  }
}

export function LandingPage({ onEnterWebApp }: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveModalType>(null);
  const [infoModalContent, setInfoModalContent] = useState<{
    title: string;
    body: string;
  }>({ title: '', body: '' });

  const [demoMessages, setDemoMessages] = useState<DemoChatMessage[]>(INITIAL_DEMO_MESSAGES);
  const [demoInput, setDemoInput] = useState('');
  const [demoTyping, setDemoTyping] = useState(false);

  const demoListRef = useRef<HTMLDivElement | null>(null);
  const replyIndexRef = useRef(0);
  const demoTimersRef = useRef<number[]>([]);

  useEffect(() => {
    const el = demoListRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [demoMessages.length, demoTyping]);

  useEffect(() => {
    return () => {
      for (const id of demoTimersRef.current) {
        window.clearTimeout(id);
      }
      demoTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!activeModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveModal(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeModal]);

  const openInfoModal = (title: string, body: string) => {
    setInfoModalContent({ title, body });
    setActiveModal('info');
  };

  const handleSendDemoMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const text = demoInput.trim();
    if (!text) return;

    const msgId = `demo-${Date.now()}`;
    const timeStr = getNowClock();

    setDemoMessages((prev) => [
      ...prev,
      {
        id: msgId,
        senderName: 'Anda',
        initial: 'A',
        isOwn: true,
        text,
        time: timeStr,
        status: 'sent',
      },
    ]);
    setDemoInput('');

    const t1 = window.setTimeout(() => {
      setDemoMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, status: 'read' } : m))
      );
      setDemoTyping(true);
    }, 450);

    const t2 = window.setTimeout(() => {
      setDemoTyping(false);
      const replyText =
        DEMO_AUTO_REPLIES[replyIndexRef.current % DEMO_AUTO_REPLIES.length];
      replyIndexRef.current += 1;
      setDemoMessages((prev) => [
        ...prev,
        {
          id: `demo-reply-${Date.now()}`,
          senderName: 'Nadia',
          senderLocation: 'Global Connection',
          initial: 'N',
          isOwn: false,
          text: replyText,
          time: getNowClock(),
        },
      ]);
    }, 1350);

    demoTimersRef.current.push(t1, t2);
  };

  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden bg-[#F4FAFF] text-[#0A2540]">
      {/* Header Navigasi */}
      <header className="sticky top-0 z-40 w-full border-b border-sky-100/80 bg-[#F4FAFF]/92 backdrop-blur-md">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <a
            href="#beranda"
            className="group flex items-center gap-3 focus:outline-none"
          >
            <BrandMark
              size="lg"
              className="transition-transform duration-300 group-hover:scale-105"
            />
            <BrandWordmark size="md" showTagline />
          </a>

          <nav
            aria-label="Navigasi landing page"
            className="hidden items-center gap-8 text-[15px] font-medium text-[#0A2540]/85 lg:flex"
          >
            <a href="#fitur" className="py-2 transition-colors hover:text-[#00B4F0]">
              Fitur
            </a>
            <a href="#keamanan" className="py-2 transition-colors hover:text-[#00B4F0]">
              Keamanan
            </a>
            <a href="#unduh" className="py-2 transition-colors hover:text-[#00B4F0]">
              Unduh Android
            </a>
            <a href="#unduh" className="py-2 transition-colors hover:text-[#00B4F0]">
              Web App
            </a>
            <a href="#tentang" className="py-2 transition-colors hover:text-[#00B4F0]">
              Tentang Kami
            </a>
          </nav>

          <div className="hidden items-center gap-3 sm:flex">
            <button
              type="button"
              onClick={() => setActiveModal('web')}
              className="btn-sk-outline flex items-center gap-2 rounded-full border border-[#0A2540]/20 bg-white px-4 py-2.5 text-sm font-semibold text-[#0A2540] shadow-xs hover:border-[#00B4F0]"
            >
              <span>Buka SMessaging Web</span>
              <ArrowUpRight className="h-4 w-4 text-[#00B4F0]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setActiveModal('apk')}
              className="btn-sk-primary flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)]"
            >
              <span>Unduh APK</span>
              <Download className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Tutup Menu' : 'Buka Menu'}
            aria-expanded={mobileMenuOpen}
            className="rounded-xl border border-sky-100 bg-white p-2.5 text-[#0A2540] hover:bg-sky-50 focus:outline-none lg:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-6 w-6" aria-hidden="true" />
            ) : (
              <Menu className="h-6 w-6" aria-hidden="true" />
            )}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="border-b border-sky-100 bg-white px-4 pt-3 pb-6 shadow-xl lg:hidden">
            <nav className="mb-5 flex flex-col space-y-2 text-base font-medium text-[#0A2540]">
              <a
                href="#fitur"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 hover:bg-sky-50"
              >
                Fitur
              </a>
              <a
                href="#keamanan"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 hover:bg-sky-50"
              >
                Keamanan
              </a>
              <a
                href="#unduh"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 hover:bg-sky-50"
              >
                Unduh Android
              </a>
              <a
                href="#unduh"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 hover:bg-sky-50"
              >
                Web App
              </a>
              <a
                href="#tentang"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 hover:bg-sky-50"
              >
                Tentang Kami
              </a>
            </nav>

            <div className="grid grid-cols-1 gap-3">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onEnterWebApp();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-full border border-[#0A2540]/20 bg-[#F4FAFF] py-3 text-sm font-semibold text-[#0A2540]"
              >
                <span>Buka SMessaging Web</span>
                <ArrowUpRight className="h-4 w-4 text-[#00B4F0]" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setActiveModal('apk');
                }}
                className="btn-sk-primary flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-semibold text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)]"
              >
                <span>Unduh APK Android</span>
                <Download className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="beranda">
        {/* Hero Section */}
        <section className="px-4 pt-4 pb-12 sm:px-6 sm:pt-6 lg:px-8">
          <div className="bg-hero-gradient relative mx-auto max-w-7xl overflow-hidden rounded-3xl border border-sky-200/70 shadow-[0_20px_50px_-12px_rgba(10,37,64,0.08)]">
            <div className="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full bg-[#00BFFF]/15 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-sky-300/15 blur-3xl" />

            <div className="relative z-10 grid grid-cols-1 items-center gap-10 px-6 py-12 sm:px-12 sm:py-16 lg:grid-cols-12 lg:gap-8 lg:px-16 lg:py-20">
              <div className="space-y-6 text-left lg:col-span-6">
                <div className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-[#0A2540] shadow-2xs sm:text-sm">
                  <ShieldCheck className="h-4 w-4 text-[#00B4F0]" aria-hidden="true" />
                  <span>SMessaging • Global Connection</span>
                </div>

                <h1 className="font-display text-3xl leading-[1.12] font-extrabold tracking-tight text-[#0A2540] sm:text-5xl lg:text-[52px]">
                  Kirim pesan secara pribadi, cepat, dan{' '}
                  <span className="bg-gradient-to-r from-[#00B4F0] to-[#0088CC] bg-clip-text text-transparent">
                    terhubung global.
                  </span>
                </h1>

                <p className="max-w-xl text-base leading-relaxed text-[#52667A] sm:text-lg">
                  Aplikasi komunikasi real-time SMessaging — Global Connection. Ringan, aman dengan akun terverifikasi, serta mendukung panggilan suara dan video di Android maupun Web.
                </p>

                <div className="flex flex-col items-stretch gap-3.5 pt-2 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={() => setActiveModal('apk')}
                    className="btn-sk-primary flex items-center justify-center gap-2.5 rounded-full px-7 py-4 text-base font-semibold text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)]"
                  >
                    <Smartphone className="h-5 w-5" aria-hidden="true" />
                    <span>Unduh untuk Android</span>
                  </button>

                  <button
                    type="button"
                    onClick={onEnterWebApp}
                    className="btn-sk-outline flex items-center justify-center gap-2 rounded-full border border-[#0A2540]/20 bg-white px-7 py-4 text-base font-semibold text-[#0A2540] shadow-sm hover:bg-sky-50"
                  >
                    <span>Masuk via Web</span>
                    <ArrowRight className="h-4 w-4 text-[#00B4F0]" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 text-xs font-medium text-[#52667A]">
                  <span className="flex items-center gap-1.5">
                    <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                    Akun Terverifikasi Admin
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                    Panggilan Suara & Video
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                    Sinkronisasi Web & Android
                  </span>
                </div>
              </div>

              {/* Demo Chat Interaktif */}
              <div className="relative lg:col-span-6">
                <div className="animate-float absolute -top-5 -left-4 z-20 hidden items-center gap-3 rounded-2xl border border-sky-100 bg-white/95 px-4 py-3 shadow-lg backdrop-blur-md sm:flex">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-[#00B4F0]">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#0A2540]">
                      Sesi Terenkripsi & Terverifikasi
                    </p>
                    <p className="text-[11px] text-[#52667A]">
                      Koneksi Real-Time: Aktif & Stabil
                    </p>
                  </div>
                </div>

                <div className="mx-auto max-w-lg overflow-hidden rounded-3xl border border-sky-100 bg-white shadow-2xl">
                  <div className="flex items-center justify-between bg-[#0A2540] px-5 py-4 text-white">
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <div className="font-display flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-tr from-[#00B4F0] to-[#7AE7FF] text-sm font-bold text-[#0A2540]">
                          SM
                        </div>
                        <span className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-[#0A2540] bg-emerald-400" />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h2 className="text-sm font-semibold sm:text-base">
                            Grup Koordinasi Global
                          </h2>
                          <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                            Resmi
                          </span>
                        </div>
                        <p className="flex items-center gap-1.5 text-xs text-emerald-300">
                          <span>Online • 14 anggota aktif</span>
                        </p>
                      </div>
                    </div>
                    <span className="hidden rounded-full bg-white/10 px-2.5 py-1 text-[11px] text-sky-200 sm:inline-block">
                      Demo Interaktif
                    </span>
                  </div>

                  <div
                    ref={demoListRef}
                    className="custom-scrollbar h-72 space-y-3.5 overflow-y-auto bg-[#F4FAFF]/70 p-4 sm:h-80 sm:p-5"
                  >
                    <div className="text-center">
                      <span className="inline-block rounded-full bg-sky-100/80 px-3 py-1 text-[11px] font-medium text-[#0A2540]/80">
                        Percakapan dilindungi dengan akses terverifikasi & sinkronisasi otomatis
                      </span>
                    </div>

                    {demoMessages.map((msg) =>
                      msg.isOwn ? (
                        <div
                          key={msg.id}
                          className="ml-auto flex max-w-[85%] flex-col items-end"
                        >
                          <div className="rounded-2xl rounded-br-sm bg-gradient-to-br from-[#00B8F5] to-[#0095D9] p-3.5 text-white shadow-sm">
                            <p className="text-xs leading-relaxed sm:text-sm">
                              {msg.text}
                            </p>
                            <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-sky-100">
                              <span>{msg.time}</span>
                              {msg.status === 'read' ? (
                                <CheckCheck className="h-3.5 w-3.5 text-white" aria-hidden="true" />
                              ) : (
                                <Check className="h-3.5 w-3.5 text-sky-100" aria-hidden="true" />
                              )}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div
                          key={msg.id}
                          className="flex max-w-[85%] items-end gap-2.5"
                        >
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0A2540] text-xs font-bold text-[#00D2FF]">
                            {msg.initial}
                          </div>
                          <div className="rounded-2xl rounded-bl-sm border border-sky-100 bg-white p-3.5 shadow-2xs">
                            <p className="mb-0.5 text-[11px] font-bold text-[#0099E5]">
                              {msg.senderName}
                              {msg.senderLocation ? ` • ${msg.senderLocation}` : ''}
                            </p>
                            <p className="text-xs leading-relaxed text-[#0A2540] sm:text-sm">
                              {msg.text}
                            </p>
                            <span className="mt-1 block text-right text-[10px] text-[#52667A]">
                              {msg.time}
                            </span>
                          </div>
                        </div>
                      )
                    )}
                  </div>

                  {demoTyping && (
                    <div className="flex items-center gap-2 border-t border-sky-100/60 bg-[#F4FAFF] px-5 py-1.5 text-xs text-[#52667A]">
                      <div className="flex items-center gap-1 rounded-full border border-sky-100 bg-white px-2.5 py-1.5">
                        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[#00B4F0]" />
                        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[#00B4F0]" />
                        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[#00B4F0]" />
                      </div>
                      <span>Nadia sedang mengetik...</span>
                    </div>
                  )}

                  <form
                    onSubmit={handleSendDemoMessage}
                    className="flex items-center gap-2 border-t border-sky-100 bg-white p-3"
                  >
                    <label htmlFor="hero-demo-input" className="sr-only">
                      Ketik pesan percobaan di SMessaging
                    </label>
                    <input
                      id="hero-demo-input"
                      type="text"
                      value={demoInput}
                      onChange={(e) => setDemoInput(e.target.value)}
                      placeholder="Ketik pesan percobaan di SMessaging..."
                      autoComplete="off"
                      className="flex-1 rounded-full border border-sky-200/80 bg-[#F4FAFF] px-4 py-2.5 text-xs text-[#0A2540] placeholder:text-[#52667A]/70 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20 sm:text-sm"
                    />
                    <button
                      type="submit"
                      aria-label="Kirim Pesan Demo"
                      className="btn-sk-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white shadow-sm"
                    >
                      <SendHorizontal className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </form>
                </div>

                <div className="animate-float-delayed absolute -right-3 -bottom-4 z-20 hidden items-center gap-2.5 rounded-2xl border border-sky-100 bg-white/95 px-4 py-2.5 shadow-lg backdrop-blur-md sm:flex">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#00BFFF]" />
                  <span className="text-xs font-semibold text-[#0A2540]">
                    Notifikasi Lokal & Panggilan Aktif
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Global Sync Diagram Section */}
        <section className="px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="mx-auto max-w-5xl text-center">
            <div className="relative mb-8 flex items-center justify-center overflow-hidden py-6">
              <svg
                viewBox="0 0 800 160"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="h-auto w-full max-w-3xl"
                aria-hidden="true"
              >
                <path
                  d="M20 95 C 180 25, 310 145, 400 80 C 490 15, 620 135, 780 65"
                  stroke="url(#waveGradLanding)"
                  strokeWidth="3"
                  strokeDasharray="6 6"
                  strokeLinecap="round"
                />
                <path
                  d="M40 115 C 210 155, 330 30, 440 95 C 550 155, 660 40, 760 95"
                  stroke="#BAE6FD"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle cx="150" cy="68" r="7" fill="#00BFFF" />
                <circle cx="150" cy="68" r="15" fill="#00BFFF" fillOpacity="0.18" />
                <circle cx="400" cy="80" r="9" fill="#0A2540" />
                <circle cx="400" cy="80" r="20" fill="#00B4F0" fillOpacity="0.22" />
                <circle cx="645" cy="92" r="7" fill="#00BFFF" />
                <circle cx="645" cy="92" r="15" fill="#00BFFF" fillOpacity="0.18" />

                <g transform="translate(105, 12)">
                  <rect
                    x="0"
                    y="0"
                    width="94"
                    height="34"
                    rx="17"
                    fill="#FFFFFF"
                    stroke="#BAE6FD"
                    strokeWidth="2"
                  />
                  <circle cx="24" cy="17" r="4" fill="#00BFFF" />
                  <rect x="35" y="13" width="42" height="8" rx="4" fill="#E0F2FE" />
                </g>

                <g transform="translate(345, 18)">
                  <rect x="0" y="0" width="112" height="38" rx="19" fill="#0A2540" />
                  <text
                    x="56"
                    y="23"
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="12"
                    fontFamily="Inter, sans-serif"
                    fontWeight="600"
                  >
                    Global Sync
                  </text>
                </g>

                <g transform="translate(595, 28)">
                  <rect
                    x="0"
                    y="0"
                    width="98"
                    height="34"
                    rx="17"
                    fill="#E0F7FF"
                    stroke="#7DD3FC"
                    strokeWidth="2"
                  />
                  <path
                    d="M22 17l4 4 8-8"
                    stroke="#0099E5"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <rect x="42" y="13" width="38" height="8" rx="4" fill="#7DD3FC" />
                </g>

                <defs>
                  <linearGradient
                    id="waveGradLanding"
                    x1="20"
                    y1="80"
                    x2="780"
                    y2="80"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop offset="0%" stopColor="#7DD3FC" />
                    <stop offset="50%" stopColor="#00BFFF" />
                    <stop offset="100%" stopColor="#0A2540" />
                  </linearGradient>
                </defs>
              </svg>
            </div>

            <h2 className="font-display mx-auto max-w-4xl text-2xl leading-[1.22] font-bold tracking-tight text-[#0A2540] sm:text-4xl lg:text-[42px]">
              Dengan SMessaging, Anda mendapatkan layanan komunikasi cepat, sederhana, dan aman di seluruh dunia.
            </h2>
            <p className="mx-auto mt-5 max-w-2xl text-base text-[#52667A] sm:text-lg">
              Menghubungkan kepulauan Indonesia hingga jaringan global dengan pengiriman pesan instan, panggilan suara dan video jernih, serta efisiensi data tinggi.
            </p>
          </div>
        </section>

        {/* Zig-Zag Feature Sections */}
        <div id="fitur" className="space-y-8 sm:space-y-12">
          {/* Feature 1: Komunikasi Instan */}
          <section className="px-4 py-12 sm:px-6 sm:py-20 lg:px-8">
            <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-16">
              <div className="space-y-5 lg:col-span-5">
                <span className="inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-bold tracking-wider text-[#0088CC] uppercase">
                  Komunikasi Instan
                </span>
                <h3 className="font-display text-3xl leading-tight font-extrabold text-[#0A2540] sm:text-4xl">
                  Tetap terhubung dengan tim dan keluarga.
                </h3>
                <p className="text-base leading-relaxed text-[#52667A] sm:text-lg">
                  Mulai percakapan langsung atau buat ruang obrolan grup untuk koordinasi kerja maupun keluarga. Dilengkapi indikator mengetik, panggilan suara dan video, serta status <strong className="text-[#0A2540]">Online</strong> dan <strong className="text-[#0A2540]">Terakhir dilihat</strong> secara real-time.
                </p>
                <div className="pt-2">
                  <a
                    href="#unduh"
                    className="inline-flex items-center gap-2 border-b-2 border-[#00BFFF] pb-1 font-semibold text-[#0A2540] transition-colors hover:text-[#0099E5]"
                  >
                    <span>Mulai gunakan SMessaging</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                </div>
              </div>

              <div className="lg:col-span-7">
                <div className="relative rounded-3xl border border-sky-100 bg-white p-6 shadow-[0_10px_30px_-5px_rgba(7,29,54,0.06)] sm:p-8">
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between rounded-2xl border border-sky-200/80 bg-[#F4FAFF] p-4 shadow-2xs">
                      <div className="flex items-center gap-3.5">
                        <div className="relative">
                          <div className="font-display flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#00C6FF] to-[#0072FF] font-bold text-white">
                            TIM
                          </div>
                          <span className="absolute -right-0.5 -bottom-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-500" />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-[#0A2540] sm:text-base">
                            Tim Operasional Batam &amp; Bintan
                          </h4>
                          <p className="text-xs font-medium text-[#0099E5] sm:text-sm">
                            Andi sedang mengetik...
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="block text-xs font-semibold text-[#0099E5]">
                          Baru saja
                        </span>
                        <span className="mt-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#00BFFF] text-[11px] font-bold text-white">
                          3
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-4">
                      <div className="flex items-center gap-3.5">
                        <div className="relative">
                          <div className="font-display flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-100 font-bold text-[#0A2540]">
                            SA
                          </div>
                          <span className="absolute -right-0.5 -bottom-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-500" />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-[#0A2540] sm:text-base">
                            Siti Aminah (Keluarga)
                          </h4>
                          <p className="max-w-[180px] truncate text-xs text-[#52667A] sm:max-w-xs sm:text-sm">
                            ✓✓ Sampai jumpa akhir pekan nanti di Tanjungpinang!
                          </p>
                        </div>
                      </div>
                      <span className="text-xs text-[#52667A]">Online</span>
                    </div>

                    <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-4">
                      <div className="flex items-center gap-3.5">
                        <div className="font-display flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 font-bold text-[#52667A]">
                          BH
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-[#0A2540] sm:text-base">
                            Budi Hartono
                          </h4>
                          <p className="max-w-[180px] truncate text-xs text-[#52667A] sm:max-w-xs sm:text-sm">
                            Dokumen laporan sudah diterima dengan baik.
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="block text-[11px] text-[#52667A]">
                          Terakhir dilihat
                        </span>
                        <span className="text-[11px] text-[#52667A]/80">08:15</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Feature 2: Keamanan & Privasi (Dark Navy Section #071D36) */}
          <section
            id="keamanan"
            className="bg-[#071D36] px-4 py-16 text-white sm:px-6 sm:py-24 lg:px-8"
          >
            <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-16">
              <div className="order-2 lg:order-1 lg:col-span-6">
                <div className="relative overflow-hidden rounded-3xl border border-sky-400/20 bg-[#0D2B4E] p-6 shadow-2xl sm:p-9">
                  <div className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-[#00BFFF]/15 blur-2xl" />

                  <div className="mb-6 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#00BFFF]/40 bg-[#00BFFF]/20 text-[#00D2FF]">
                        <Lock className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <h4 className="font-display text-base font-bold text-white sm:text-lg">
                          Autentikasi &amp; Persetujuan Akun
                        </h4>
                        <p className="text-xs text-sky-300">
                          Perlindungan Akses Berlapis
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full border border-emerald-400/30 bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
                      Terverifikasi
                    </span>
                  </div>

                  <div className="space-y-4 rounded-2xl border border-sky-400/15 bg-[#071D36]/90 p-5">
                    <div className="flex items-center justify-between text-xs text-sky-200">
                      <span>Akses Anggota Terverifikasi</span>
                      <span className="font-mono text-[#00D2FF]">HTTPS Aman</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2.5 text-center">
                      <div className="rounded-xl border border-[#00BFFF]/60 bg-[#0D2B4E] p-3">
                        <p className="text-xs font-bold text-white">1. Daftar</p>
                        <p className="mt-0.5 text-[11px] text-sky-200">Email &amp; No. HP</p>
                      </div>
                      <div className="rounded-xl border border-[#00BFFF]/60 bg-[#0D2B4E] p-3">
                        <p className="text-xs font-bold text-white">2. Verifikasi</p>
                        <p className="mt-0.5 text-[11px] text-sky-200">Persetujuan Admin</p>
                      </div>
                      <div className="rounded-xl border border-[#00D2FF] bg-[#0D2B4E] p-3">
                        <p className="text-xs font-bold text-[#00D2FF]">3. Terhubung</p>
                        <p className="mt-0.5 text-[11px] text-sky-200">Pesan &amp; Panggilan</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-1 text-[11px] text-sky-300/80">
                      <span>• Aturan akses data ketat</span>
                      <span>• Penyimpanan aman perangkat</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="order-1 space-y-5 lg:order-2 lg:col-span-6">
                <span className="inline-block rounded-full border border-[#00BFFF]/30 bg-[#00BFFF]/15 px-3 py-1 text-xs font-bold tracking-wider text-[#00D2FF] uppercase">
                  Keamanan &amp; Privasi
                </span>
                <h3 className="font-display text-3xl leading-tight font-extrabold text-white sm:text-4xl lg:text-[42px]">
                  Privasi Anda adalah{' '}
                  <span className="text-[#00D2FF]">prioritas utama.</span>
                </h3>
                <p className="text-base leading-relaxed text-sky-100/80 sm:text-lg">
                  Setiap anggota yang bergabung melewati verifikasi akun dan persetujuan pengelola resmi, dilengkapi koneksi HTTPS terenkripsi serta kendali penuh atas daftar kontak pribadi Anda.
                </p>
                <ul className="space-y-2.5 pt-1 text-sm text-sky-200">
                  <li className="flex items-center gap-2.5">
                    <Check className="h-5 w-5 shrink-0 text-[#00D2FF]" aria-hidden="true" />
                    <span>Autentikasi aman dengan verifikasi pengelola resmi</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="h-5 w-5 shrink-0 text-[#00D2FF]" aria-hidden="true" />
                    <span>Koneksi HTTPS penuh untuk pesan dan panggilan suara/video</span>
                  </li>
                </ul>
              </div>
            </div>
          </section>

          {/* Feature 3: Lintas Perangkat */}
          <section className="px-4 py-12 sm:px-6 sm:py-20 lg:px-8">
            <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-16">
              <div className="space-y-5 lg:col-span-5">
                <span className="inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-bold tracking-wider text-[#0088CC] uppercase">
                  Lintas Perangkat
                </span>
                <h3 className="font-display text-3xl leading-tight font-extrabold text-[#0A2540] sm:text-4xl">
                  Beralih mulus antara HP Android dan Browser.
                </h3>
                <p className="text-base leading-relaxed text-[#52667A] sm:text-lg">
                  Gunakan aplikasi Android (
                  <span className="rounded border border-sky-200 bg-white px-2 py-0.5 font-mono text-xs text-[#0A2540] sm:text-sm">
                    com.samuderakepri.messaging
                  </span>
                  ) dengan dukungan <strong className="text-[#0A2540]">notifikasi lokal real-time</strong>, atau lanjutkan pekerjaan di komputer melalui SMessaging Web tanpa hambatan.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={onEnterWebApp}
                    className="inline-flex items-center gap-2 border-b-2 border-[#00BFFF] pb-1 font-semibold text-[#0A2540] transition-colors hover:text-[#0099E5]"
                  >
                    <span>Coba SMessaging Web sekarang</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7">
                <div className="relative flex flex-col items-center justify-center gap-5 rounded-3xl border border-sky-100 bg-white p-6 shadow-[0_10px_30px_-5px_rgba(7,29,54,0.06)] sm:flex-row sm:p-8">
                  <div className="w-full rounded-2xl border border-sky-200/80 bg-white p-4 shadow-md sm:w-3/5">
                    <div className="mb-3 flex items-center gap-1.5 border-b border-slate-100 pb-3">
                      <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                      <span className="ml-2 truncate font-mono text-[10px] text-[#52667A]">
                        com-samuderakepri.web.app
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      <div className="rounded-xl bg-[#F4FAFF] p-2.5 text-xs text-[#0A2540]">
                        Laporan harian sudah saya unggah ke grup ya.
                      </div>
                      <div className="ml-6 rounded-xl bg-gradient-to-br from-[#00B8F5] to-[#0095D9] p-2.5 text-xs text-white">
                        Siap, langsung terbaca di layar laptop!
                      </div>
                    </div>
                  </div>

                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0A2540] text-[#00D2FF] shadow-lg">
                    <ArrowRight className="h-5 w-5" aria-hidden="true" />
                  </div>

                  <div className="w-full rounded-2xl border-2 border-sky-300/30 bg-[#0A2540] p-4 text-white shadow-lg sm:w-2/5">
                    <div className="mb-3 flex items-center justify-between text-[10px] text-sky-300">
                      <span>Android App</span>
                      <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-300">
                        Tersinkron
                      </span>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/10 p-3">
                      <div className="mb-1 flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-[#00D2FF]" />
                        <span className="text-[11px] font-bold">Notifikasi Baru</span>
                      </div>
                      <p className="text-[11px] leading-snug text-sky-100">
                        Pesan &amp; panggilan baru tersinkronisasi otomatis ke perangkat Android Anda.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Feature 4: Buku Kontak & Nama Panggilan */}
          <section className="px-4 py-12 sm:px-6 sm:py-20 lg:px-8">
            <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-16">
              <div className="order-2 lg:order-1 lg:col-span-7">
                <div className="rounded-3xl border border-sky-100 bg-white p-6 shadow-[0_10px_30px_-5px_rgba(7,29,54,0.06)] sm:p-8">
                  <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-4">
                    <div>
                      <h4 className="font-display text-base font-bold text-[#0A2540] sm:text-lg">
                        Buku Kontak &amp; Nama Panggilan
                      </h4>
                      <p className="text-xs text-[#52667A]">
                        Atur nama panggilan personal agar mudah dicari
                      </p>
                    </div>
                    <span className="rounded-full border border-sky-200 bg-[#F4FAFF] px-3 py-1.5 text-xs font-semibold text-[#0088CC]">
                      + Kelola Kontak
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div className="flex items-start gap-3 rounded-2xl border border-sky-200/70 bg-[#F4FAFF] p-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#00B4F0] text-sm font-bold text-white">
                        DW
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#0A2540]">
                          Pak Dimas (Koordinator)
                        </p>
                        <p className="text-xs font-medium text-[#0088CC]">
                          Panggilan: Dimas Kepri
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-[#52667A]">
                          +62 813-7200-1122
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 rounded-2xl border border-sky-200/70 bg-[#F4FAFF] p-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0A2540] text-sm font-bold text-[#00D2FF]">
                        NL
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#0A2540]">
                          Nadia Lestari
                        </p>
                        <p className="text-xs font-medium text-[#0088CC]">
                          Panggilan: Nadia Desain
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-[#52667A]">
                          +62 821-6900-4455
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="order-1 space-y-5 lg:order-2 lg:col-span-5">
                <span className="inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-bold tracking-wider text-[#0088CC] uppercase">
                  Organisasi Rapi
                </span>
                <h3 className="font-display text-3xl leading-tight font-extrabold text-[#0A2540] sm:text-4xl">
                  Kelola kontak lebih rapi dan personal.
                </h3>
                <p className="text-base leading-relaxed text-[#52667A] sm:text-lg">
                  Atur <strong className="text-[#0A2540]">nama panggilan (nickname)</strong> khusus sesuai kebutuhan Anda tanpa mengubah profil asli lawan bicara, serta temukan utas percakapan penting secepat kilat.
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Unduh & Akses Web */}
        <section id="unduh" className="px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="mx-auto max-w-6xl">
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <span className="mb-3 inline-block rounded-full bg-sky-100 px-3.5 py-1 text-xs font-bold tracking-wider text-[#0088CC] uppercase">
                Mulai Sekarang
              </span>
              <h2 className="font-display text-3xl font-extrabold text-[#0A2540] sm:text-4xl">
                Gunakan SMessaging di Perangkat Anda
              </h2>
              <p className="mt-3 text-base text-[#52667A]">
                Pilih platform yang paling nyaman untuk aktivitas komunikasi harian Anda.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:gap-8">
              <div className="flex flex-col justify-between rounded-3xl border border-sky-100 bg-white p-8 shadow-[0_20px_50px_-12px_rgba(10,37,64,0.08)] transition-all hover:border-[#00B4F0]/50 sm:p-10">
                <div>
                  <div className="mb-6 flex items-center justify-between gap-2">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-200 bg-sky-50 text-[#0099E5]">
                      <Smartphone className="h-7 w-7" aria-hidden="true" />
                    </div>
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                      Aplikasi Android
                    </span>
                  </div>

                  <h3 className="font-display mb-2 text-2xl font-bold text-[#0A2540]">
                    SMessaging untuk Android
                  </h3>
                  <p className="mb-4 text-sm leading-relaxed text-[#52667A]">
                    Aplikasi ringan dan responsif dengan paket resmi{' '}
                    <span className="rounded bg-[#F4FAFF] px-2 py-0.5 font-mono text-xs text-[#0A2540]">
                      com.samuderakepri.messaging
                    </span>
                    . Dilengkapi notifikasi lokal instan dan koneksi HTTPS aman.
                  </p>
                </div>

                <div className="pt-4">
                  <button
                    type="button"
                    onClick={() => setActiveModal('apk')}
                    className="btn-sk-primary flex w-full items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)] sm:text-base"
                  >
                    <span>Unduh APK &amp; Lihat Panduan</span>
                    <Download className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-3xl border border-sky-100 bg-white p-8 shadow-[0_20px_50px_-12px_rgba(10,37,64,0.08)] transition-all hover:border-[#00B4F0]/50 sm:p-10">
                <div>
                  <div className="mb-6 flex items-center justify-between gap-2">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0A2540] text-[#00D2FF]">
                      <Globe className="h-7 w-7" aria-hidden="true" />
                    </div>
                    <span className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-[#0088CC]">
                      Akses Peramban
                    </span>
                  </div>

                  <h3 className="font-display mb-2 text-2xl font-bold text-[#0A2540]">
                    SMessaging Web
                  </h3>
                  <p className="mb-4 text-sm leading-relaxed text-[#52667A]">
                    Akses langsung dari peramban desktop maupun seluler melalui{' '}
                    <span className="rounded bg-[#F4FAFF] px-2 py-0.5 font-mono text-xs text-[#0A2540]">
                      https://com-samuderakepri.web.app
                    </span>{' '}
                    tanpa perlu instalasi tambahan.
                  </p>
                </div>

                <div className="pt-4">
                  <button
                    type="button"
                    onClick={onEnterWebApp}
                    className="btn-sk-outline flex w-full items-center justify-center gap-2 rounded-full bg-[#0A2540] px-6 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-[#11365C] sm:text-base"
                  >
                    <span>Buka SMessaging Web</span>
                    <ArrowRight className="h-4 w-4 text-[#00D2FF]" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer Gelap #071D36 */}
      <footer
        id="tentang"
        className="border-t border-sky-400/15 bg-[#071D36] px-4 pt-16 pb-12 text-white sm:px-6 lg:px-8"
      >
        <div className="mx-auto max-w-7xl">
          <div className="grid grid-cols-1 gap-10 border-b border-white/10 pb-12 md:grid-cols-2 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-5">
              <a href="#beranda" className="inline-flex items-center gap-3">
                <BrandMark size="lg" className="ring-white/20" />
                <BrandWordmark size="lg" inverted showTagline />
              </a>

              <p className="max-w-sm text-sm leading-relaxed text-sky-200/80">
                Platform komunikasi real-time modern <strong className="text-white">SMessaging — Global Connection</strong> untuk menghubungkan tim, komunitas, dan keluarga secara cepat, aman, dan andal.
              </p>

              <div>
                <button
                  type="button"
                  onClick={() => setActiveModal('apk')}
                  className="btn-sk-primary inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)]"
                >
                  <span>Unduh Aplikasi</span>
                  <Download className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="space-y-3 lg:col-span-2">
              <h4 className="text-xs font-bold tracking-wider text-sky-300 uppercase">
                Produk
              </h4>
              <ul className="space-y-2.5 text-sm text-sky-100/85">
                <li>
                  <a href="#fitur" className="transition-colors hover:text-[#00D2FF]">
                    Fitur Utama
                  </a>
                </li>
                <li>
                  <a href="#keamanan" className="transition-colors hover:text-[#00D2FF]">
                    Keamanan Akun
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveModal('apk')}
                    className="transition-colors hover:text-[#00D2FF]"
                  >
                    Aplikasi Android
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={onEnterWebApp}
                    className="transition-colors hover:text-[#00D2FF]"
                  >
                    SMessaging Web
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-3 lg:col-span-2">
              <h4 className="text-xs font-bold tracking-wider text-sky-300 uppercase">
                Layanan
              </h4>
              <ul className="space-y-2.5 text-sm text-sky-100/85">
                <li>
                  <a href="#tentang" className="transition-colors hover:text-[#00D2FF]">
                    SMessaging Global
                  </a>
                </li>
                <li>
                  <a href="#unduh" className="transition-colors hover:text-[#00D2FF]">
                    Platform Web &amp; Android
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      openInfoModal(
                        'Pusat Bantuan SMessaging',
                        'Butuh bantuan terkait pendaftaran akun, persetujuan akses, atau panggilan suara & video? Hubungi tim dukungan SMessaging melalui kanal resmi di com-samuderakepri.web.app.'
                      )
                    }
                    className="text-left transition-colors hover:text-[#00D2FF]"
                  >
                    Bantuan
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-3 lg:col-span-3">
              <h4 className="text-xs font-bold tracking-wider text-sky-300 uppercase">
                Legal &amp; Privasi
              </h4>
              <ul className="space-y-2.5 text-sm text-sky-100/85">
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      openInfoModal(
                        'Kebijakan Privasi',
                        'SMessaging menghormati privasi pengguna. Email dan nomor telepon Anda hanya digunakan untuk verifikasi identitas anggota dan koneksi komunikasi resmi di dalam aplikasi.'
                      )
                    }
                    className="text-left transition-colors hover:text-[#00D2FF]"
                  >
                    Kebijakan Privasi
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      openInfoModal(
                        'Syarat Layanan',
                        'Dengan menggunakan layanan SMessaging (Android & Web), pengguna setuju untuk berkomunikasi secara bertanggung jawab dan mematuhi hukum yang berlaku.'
                      )
                    }
                    className="text-left transition-colors hover:text-[#00D2FF]"
                  >
                    Syarat Layanan
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="flex flex-col items-center justify-between gap-4 pt-8 text-xs text-sky-300/80 sm:flex-row sm:text-sm">
            <p>© 2026 SMessaging — Global Connection. Seluruh hak cipta dilindungi.</p>
            <div className="flex items-center gap-4 font-mono text-xs text-sky-300/70">
              <span>com.samuderakepri.messaging</span>
              <span>•</span>
              <span>Global Connection</span>
            </div>
          </div>
        </div>
      </footer>

      {/* Modal Popups */}
      {activeModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071D36]/75 p-4 backdrop-blur-xs"
        >
          {activeModal === 'web' && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md rounded-3xl border border-sky-100 bg-white p-6 shadow-2xl sm:p-8"
            >
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Tutup"
                className="absolute top-5 right-5 flex h-9 w-9 items-center justify-center rounded-full bg-[#F4FAFF] text-[#0A2540] hover:bg-sky-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-100 text-[#0099E5]">
                <Globe className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="font-display mb-2 text-2xl font-bold text-[#0A2540]">
                Masuk ke SMessaging Web
              </h3>
              <p className="mb-5 text-sm leading-relaxed text-[#52667A]">
                Anda akan masuk ke aplikasi web resmi{' '}
                <strong className="text-[#0A2540]">SMessaging</strong>. Masuk menggunakan email dan kata sandi atau daftar sebagai anggota baru.
              </p>
              <div className="mb-6 flex items-center justify-between gap-2 rounded-2xl border border-sky-200/80 bg-[#F4FAFF] p-3.5">
                <span className="truncate font-mono text-xs text-[#0A2540]">
                  https://com-samuderakepri.web.app
                </span>
                <span className="shrink-0 rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  HTTPS Aman
                </span>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    onEnterWebApp();
                  }}
                  className="btn-sk-primary flex flex-1 items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)]"
                >
                  <span>Lanjutkan ke Web App</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="rounded-full border border-slate-200 px-5 py-3 text-sm font-semibold text-[#52667A] hover:bg-slate-50"
                >
                  Batal
                </button>
              </div>
            </div>
          )}

          {activeModal === 'apk' && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md rounded-3xl border border-sky-100 bg-white p-6 shadow-2xl sm:p-8"
            >
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Tutup"
                className="absolute top-5 right-5 flex h-9 w-9 items-center justify-center rounded-full bg-[#F4FAFF] text-[#0A2540] hover:bg-sky-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
              <h3 className="font-display mb-1 text-2xl font-bold text-[#0A2540]">
                Unduh SMessaging Android
              </h3>
              <p className="mb-4 font-mono text-xs text-[#0088CC]">
                ID Paket: com.samuderakepri.messaging
              </p>

              <div className="mb-5 flex flex-col items-center gap-4 rounded-2xl border border-sky-200/80 bg-[#F4FAFF] p-5 sm:flex-row">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-sky-200 bg-white p-2">
                  <BrandMark size="lg" />
                </div>
                <div className="space-y-1.5 text-xs text-[#52667A]">
                  <p className="text-sm font-bold text-[#0A2540]">
                    Panduan Instalasi Cepat:
                  </p>
                  <p>
                    1. Unduh aplikasi resmi SMessaging dari portal distribusi resmi kami.
                  </p>
                  <p>
                    2. Masuk dengan akun terdaftar Anda untuk langsung tersinkronisasi.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    onEnterWebApp();
                  }}
                  className="btn-sk-primary flex flex-1 items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)]"
                >
                  <span>Gunakan Versi Web Sekarang</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="rounded-full border border-slate-200 px-5 py-3 text-sm font-semibold text-[#52667A] hover:bg-slate-50"
                >
                  Tutup
                </button>
              </div>
            </div>
          )}

          {activeModal === 'info' && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md rounded-3xl border border-sky-100 bg-white p-6 shadow-2xl sm:p-8"
            >
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Tutup"
                className="absolute top-5 right-5 flex h-9 w-9 items-center justify-center rounded-full bg-[#F4FAFF] text-[#0A2540] hover:bg-sky-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
              <h3 className="font-display mb-3 text-xl font-bold text-[#0A2540]">
                {infoModalContent.title}
              </h3>
              <p className="mb-6 text-sm leading-relaxed text-[#52667A]">
                {infoModalContent.body}
              </p>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="btn-sk-primary w-full rounded-full py-3 text-sm font-semibold text-white"
              >
                Mengerti
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import {
  ArrowUpRight,
  Check,
  Copy,
  Database,
  FileCode2,
  Flame,
  FolderGit2,
  Rocket,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  DEPLOY_STEPS,
  FIRESTORE_COLLECTIONS,
  SK_APP_FILES,
  SK_FIREBASE_FILES,
  formatExportGuideMarkdown,
} from '../config/exportGuide';
import { BrandWordmark } from './BrandLogo';

interface ServerRoadmapModalProps {
  open: boolean;
  onClose: () => void;
}

type ModalTab = 'export' | 'roadmap';

const FIREBASE_ARCH_HIGHLIGHTS = [
  {
    number: '01.',
    title: 'Firebase Authentication & Persetujuan Admin',
    horizon: 'Email · Sandi · Telepon',
    icon: ShieldCheck,
    summary:
      'Setiap pengirim mendaftar dengan Email, Kata Sandi, dan Nomor Telepon / WhatsApp, lalu tersimpan di koleksi users dengan role member dan status pending hingga disetujui Admin.',
    deliverables: [
      'Login dengan Email & Kata Sandi serta pendaftaran anggota baru dengan Nomor Telepon wajib.',
      'Status persetujuan (pending, active, suspended) dan role (admin, member) dikelola lewat Panel Admin.',
      'Status online dan lastSeen otomatis diperbarui saat sesi aktif maupun saat tab ditutup.',
    ],
  },
  {
    number: '02.',
    title: 'Cloud Firestore Real-Time (Tanpa Server Node.js)',
    horizon: 'onSnapshot · addDoc · serverTimestamp',
    icon: Database,
    summary:
      'Seluruh percakapan privat dan grup disinkronkan secara instan pada koleksi chats dan subkoleksi messages.',
    deliverables: [
      'Daftar obrolan memakai query(collection(db, "chats"), where("participantIds", "array-contains", uid), orderBy("lastMessageAt", "desc")).',
      'Pengiriman pesan instan via addDoc + serverTimestamp() pada /chats/{chatId}/messages.',
      'Aturan keamanan firestore.rules memastikan hanya pengguna terautentikasi (request.auth != null) yang dapat membaca dan menulis.',
    ],
  },
  {
    number: '03.',
    title: 'Siap Deploy ke Firebase Hosting (com-samuderakepri)',
    horizon: 'dist/ + SPA Rewrite',
    icon: Rocket,
    summary:
      'Konfigurasi firebase.json, .firebaserc (com-samuderakepri), dan firestore.rules siap dibangun dengan npm run build dan langsung dideploy.',
    deliverables: [
      'Variabel VITE_FIREBASE_* dibaca langsung lewat import.meta.env pada src/lib/firebase.ts.',
      'Proyek default .firebaserc telah ditetapkan ke "com-samuderakepri".',
      'Jalankan npm run build lalu firebase deploy untuk memublikasikan aplikasi.',
    ],
  },
];

export function ServerRoadmapModal({ open, onClose }: ServerRoadmapModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('export');
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleCopySummary = async () => {
    const text = formatExportGuideMarkdown();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', 'true');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }

    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 2500);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="roadmap-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-6 backdrop-blur-[2px]"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <BrandWordmark size="sm" />
                <span aria-hidden="true" className="text-slate-300">·</span>
                <h2
                  id="roadmap-modal-title"
                  className="text-base font-bold tracking-tight text-slate-900 sm:text-lg"
                >
                  Panduan Integrasi & Deploy Firebase
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Oleh PT Media Samudera Kepri · Firebase Hosting + Authentication + Cloud Firestore tanpa backend terpisah.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panduan Firebase"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Bagian panduan deployment Firebase"
            className="mt-4 grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'export'}
              onClick={() => setActiveTab('export')}
              className={`min-h-[36px] rounded-lg px-2 py-1.5 text-center text-xs font-semibold transition-colors sm:px-3 ${
                activeTab === 'export'
                  ? 'bg-white text-[#083B6B] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Berkas & Skema Firestore
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'roadmap'}
              onClick={() => setActiveTab('roadmap')}
              className={`min-h-[36px] rounded-lg px-2 py-1.5 text-center text-xs font-semibold transition-colors sm:px-3 ${
                activeTab === 'roadmap'
                  ? 'bg-white text-[#083B6B] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Arsitektur & Deploy
            </button>
          </div>
        </div>

        <div className="custom-scrollbar flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
          {activeTab === 'export' ? (
            <>
              <section aria-label="Struktur file Firebase">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FolderGit2 className="h-4 w-4 text-[#0B4F8A]" aria-hidden="true" />
                    <h3 className="text-sm font-bold text-slate-900">
                      Berkas Aplikasi & Konfigurasi Firebase
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopySummary()}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#0B4F8A]/30 bg-[#0B4F8A]/5 px-3 py-1.5 text-xs font-semibold text-[#0B4F8A] transition-colors hover:bg-[#0B4F8A]/10 whitespace-nowrap"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        <span className="text-emerald-700">Ringkasan Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Salin Ringkasan</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <p className="font-mono text-xs font-bold text-[#083B6B]">
                      src/ (Frontend React + Firebase SDK)
                    </p>
                    <ul className="mt-2.5 space-y-2 text-xs">
                      {SK_APP_FILES.map((file) => (
                        <li key={file.path} className="flex items-start gap-2">
                          <FileCode2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0B4F8A]"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <code className="font-mono font-semibold text-slate-900">
                              {file.path}
                            </code>
                            <p className="text-slate-600 leading-relaxed">{file.purpose}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <p className="font-mono text-xs font-bold text-[#083B6B]">
                      Root Konfigurasi Firebase Hosting & Rules
                    </p>
                    <ul className="mt-2.5 space-y-2 text-xs">
                      {SK_FIREBASE_FILES.map((file) => (
                        <li key={file.path} className="flex items-start gap-2">
                          <Flame
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <code className="font-mono font-semibold text-slate-900">
                              {file.path}
                            </code>
                            <p className="text-slate-600 leading-relaxed">{file.purpose}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </section>

              <section aria-label="Struktur Koleksi Cloud Firestore" className="border-t border-slate-100 pt-5">
                <div className="flex items-center gap-2">
                  <Database className="h-4 w-4 text-[#0B4F8A]" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Struktur Koleksi Cloud Firestore
                  </h3>
                </div>
                <div className="mt-3 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
                  {FIRESTORE_COLLECTIONS.map((item) => (
                    <div
                      key={item.target}
                      className="flex flex-col gap-1 px-3.5 py-2.5 sm:flex-row sm:items-baseline sm:gap-3"
                    >
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="inline-flex min-w-[78px] justify-center rounded-md bg-[#0B4F8A]/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#083B6B]">
                          {item.methodOrEvent}
                        </span>
                        <code className="font-mono text-xs font-semibold text-slate-900">
                          {item.target}
                        </code>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-600">
                        {item.summary}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              <section aria-label="Langkah Build dan Deploy Firebase" className="border-t border-slate-100 pt-5">
                <div className="flex items-center gap-2">
                  <Rocket className="h-4 w-4 text-[#0B4F8A]" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Langkah Cepat Deploy ke Firebase Hosting
                  </h3>
                </div>
                <div className="mt-3 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
                  {DEPLOY_STEPS.map((step) => (
                    <div
                      key={step.methodOrEvent}
                      className="flex flex-col gap-1 px-3.5 py-2.5 sm:flex-row sm:items-baseline sm:gap-3"
                    >
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#083B6B]">
                          {step.methodOrEvent}
                        </span>
                        <code className="font-mono text-xs font-semibold text-slate-900">
                          {step.target}
                        </code>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-600">
                        {step.summary}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            </>
          ) : (
            FIREBASE_ARCH_HIGHLIGHTS.map((phase) => {
              const Icon = phase.icon;
              return (
                <section
                  key={phase.number}
                  className="border-b border-slate-100 pb-6 last:border-b-0 last:pb-0"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0B4F8A]/10 text-[#0B4F8A]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="text-base font-semibold text-slate-900">
                          {phase.number} {phase.title}
                        </h3>
                        <span className="text-xs font-medium text-[#0B4F8A]">
                          {phase.horizon}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                        {phase.summary}
                      </p>
                      <ul className="mt-3 space-y-1.5 text-sm text-slate-700">
                        {phase.deliverables.map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <ArrowUpRight
                              className="mt-1 h-3.5 w-3.5 shrink-0 text-[#0B4F8A]"
                              aria-hidden="true"
                            />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </section>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5 sm:px-6">
          <p className="text-xs text-slate-500">
            Oleh PT Media Samudera Kepri · Variabel Firebase di{' '}
            <code className="font-mono">.env.example</code>
          </p>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl bg-[#0B4F8A] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#083B6B] whitespace-nowrap"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

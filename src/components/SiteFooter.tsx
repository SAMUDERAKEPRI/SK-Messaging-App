import { Download, Globe } from 'lucide-react';
import {
  SMESSAGING_ADMIN_EMAIL,
  SMESSAGING_ANDROID_APK_FILENAME,
  SMESSAGING_ANDROID_APK_URL,
  SMESSAGING_ANDROID_RELEASE_URL,
  SMESSAGING_LEGAL_NIB,
  SMESSAGING_LEGAL_PSE,
  SMESSAGING_OPERATOR_FULL,
  SMESSAGING_RELEASE_STATUS_EN,
  SMESSAGING_RELEASE_STATUS_ID,
  SMESSAGING_SUPPORT_EMAIL,
  SMESSAGING_WEB_APP_URL,
} from '../config/appLinks';
import type { LegalDocumentType, PublicLanguage } from '../data/legalDocuments';
import { BrandMark, BrandWordmark } from './BrandLogo';
import { SocialLinksBar } from './SocialLinksBar';

export type LandingSectionId =
  | 'fitur'
  | 'keamanan'
  | 'perangkat'
  | 'komunitas';

interface SiteFooterProps {
  language: PublicLanguage;
  onChangeLanguage: (lang: PublicLanguage) => void;
  onNavigateHome: () => void;
  onNavigateSection: (sectionId: LandingSectionId) => void;
  onOpenApk?: () => void;
  onOpenHelp: () => void;
  onOpenWebApp: () => void;
  onOpenLegal: (type: LegalDocumentType) => void;
}

const FOOTER_COPY: Record<
  PublicLanguage,
  {
    descriptionBeforeBrand: string;
    descriptionAfterBrand: string;
    statusLabel: string;
    betaNoticeBefore: string;
    betaNoticeAfter: string;
    socialHeading: string;
    downloadApp: string;
    colProduct: string;
    linkFeatures: string;
    linkSecurity: string;
    linkAndroid: string;
    linkRelease: string;
    linkWeb: string;
    linkWebExternal: string;
    colSupport: string;
    linkDevices: string;
    linkCommunity: string;
    linkHelp: string;
    supportEmailLabel: string;
    adminEmailLabel: string;
    colLegal: string;
    linkPrivacy: string;
    linkTerms: string;
    legalRegisteredLabel: string;
    copyright: string;
    versionText: string;
    languageLabel: string;
  }
> = {
  id: {
    descriptionBeforeBrand: 'Platform komunikasi real-time ',
    descriptionAfterBrand: ` yang dikelola resmi oleh ${SMESSAGING_OPERATOR_FULL} untuk menghubungkan tim, komunitas, dan keluarga secara cepat, aman, dan andal.`,
    statusLabel: `Status: ${SMESSAGING_RELEASE_STATUS_ID}`,
    betaNoticeBefore:
      'SMessaging — Platform Komunikasi Real-Time Resmi PT Media Samudera Kepri. Kirimkan masukan atau permintaan bantuan langsung ke ',
    betaNoticeAfter: '.',
    socialHeading: 'Kanal & Media Sosial Resmi',
    downloadApp: 'Unduh APK Android v1.2',
    colProduct: 'Produk & Akses',
    linkFeatures: 'Fitur Utama',
    linkSecurity: 'Keamanan Akun',
    linkAndroid: 'Unduh APK Android (v1.2)',
    linkRelease: 'Rilis Resmi GitHub v1.2',
    linkWeb: 'Masuk SMessaging Web',
    linkWebExternal: 'Buka Aplikasi Web',
    colSupport: 'Dukungan Resmi',
    linkDevices: 'Perangkat Didukung',
    linkCommunity: 'Komunitas & Tautan Resmi',
    linkHelp: 'Pusat Bantuan',
    supportEmailLabel: 'Bantuan & Dukungan:',
    adminEmailLabel: 'Administrasi:',
    colLegal: 'Legal & Privasi',
    linkPrivacy: 'Kebijakan Privasi',
    linkTerms: 'Ketentuan Layanan',
    legalRegisteredLabel: `NIB ${SMESSAGING_LEGAL_NIB} · Terdaftar PSE Lingkup Privat: ${SMESSAGING_LEGAL_PSE}`,
    copyright: `© 2026 SMessaging — Global Connection · ${SMESSAGING_OPERATOR_FULL}`,
    versionText: 'v1.2 (Build 3)',
    languageLabel: 'Pilih bahasa halaman',
  },
  en: {
    descriptionBeforeBrand: 'Real-time communication platform ',
    descriptionAfterBrand: ` officially operated by ${SMESSAGING_OPERATOR_FULL} connecting teams, communities, and families fast, securely, and reliably.`,
    statusLabel: `Status: ${SMESSAGING_RELEASE_STATUS_EN}`,
    betaNoticeBefore:
      'SMessaging — Official Real-Time Communication Platform by PT Media Samudera Kepri. Send feedback or support inquiries directly to ',
    betaNoticeAfter: '.',
    socialHeading: 'Official Channels & Social Media',
    downloadApp: 'Download Android APK v1.2',
    colProduct: 'Product & Access',
    linkFeatures: 'Key Features',
    linkSecurity: 'Account Security',
    linkAndroid: 'Download Android APK (v1.2)',
    linkRelease: 'Official GitHub Release v1.2',
    linkWeb: 'Launch SMessaging Web',
    linkWebExternal: 'Open Web App',
    colSupport: 'Official Support',
    linkDevices: 'Supported Devices',
    linkCommunity: 'Community & Official Links',
    linkHelp: 'Help Center',
    supportEmailLabel: 'Support & Inquiries:',
    adminEmailLabel: 'Administration:',
    colLegal: 'Legal & Privacy',
    linkPrivacy: 'Privacy Policy',
    linkTerms: 'Terms of Service',
    legalRegisteredLabel: `NIB ${SMESSAGING_LEGAL_NIB} · Private PSE Registered: ${SMESSAGING_LEGAL_PSE}`,
    copyright: `© 2026 SMessaging — Global Connection · ${SMESSAGING_OPERATOR_FULL}`,
    versionText: 'v1.2 (Build 3)',
    languageLabel: 'Select page language',
  },
};

export function SiteFooter({
  language,
  onChangeLanguage,
  onNavigateHome,
  onNavigateSection,
  onOpenHelp,
  onOpenWebApp,
  onOpenLegal,
}: SiteFooterProps) {
  const copy = FOOTER_COPY[language];

  return (
    <footer
      id="tentang"
      className="border-t border-sky-400/15 bg-[#071D36] px-4 pt-16 pb-12 text-white sm:px-6 lg:px-8"
    >
      <div className="mx-auto max-w-7xl">
        <div className="grid grid-cols-1 gap-10 border-b border-white/10 pb-12 sm:grid-cols-2 lg:grid-cols-12">
          {/* Identitas Brand & Kanal Resmi */}
          <div className="space-y-5 sm:col-span-2 lg:col-span-4">
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-3 text-left focus:outline-none"
            >
              <BrandMark size="lg" className="ring-white/20" />
              <BrandWordmark size="lg" inverted showTagline />
            </button>

            <p className="max-w-sm text-sm leading-relaxed text-sky-200">
              {copy.descriptionBeforeBrand}
              <strong className="text-white">
                SMessaging — Global Connection
              </strong>
              {copy.descriptionAfterBrand}
            </p>

            <div className="space-y-1.5 text-xs leading-relaxed text-sky-200">
              <p className="font-semibold text-[#00D2FF]">{copy.statusLabel}</p>
              <p>
                {copy.betaNoticeBefore}
                <a
                  href={`mailto:${SMESSAGING_SUPPORT_EMAIL}`}
                  className="font-semibold text-white underline decoration-sky-400/60 underline-offset-2 transition-colors hover:text-[#00D2FF]"
                >
                  {SMESSAGING_SUPPORT_EMAIL}
                </a>
                {copy.betaNoticeAfter}
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              <p className="text-xs font-bold tracking-wide text-sky-300">
                {copy.socialHeading}
              </p>
              <SocialLinksBar language={language} variant="footer" />
            </div>

            <div>
              <a
                href={SMESSAGING_ANDROID_APK_URL}
                download={SMESSAGING_ANDROID_APK_FILENAME}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-sk-primary inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white whitespace-nowrap shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)]"
              >
                <span>{copy.downloadApp}</span>
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Kolom Produk & Akses */}
          <div className="space-y-3 lg:col-span-3">
            <h4 className="text-xs font-bold tracking-wide text-sky-300">
              {copy.colProduct}
            </h4>
            <ul className="space-y-2.5 text-sm text-sky-100">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateSection('fitur')}
                  className="block w-full text-left transition-colors hover:text-[#00D2FF]"
                >
                  {copy.linkFeatures}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateSection('keamanan')}
                  className="block w-full text-left transition-colors hover:text-[#00D2FF]"
                >
                  {copy.linkSecurity}
                </button>
              </li>
              <li>
                <a
                  href={SMESSAGING_WEB_APP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full text-left transition-colors hover:text-[#00D2FF]"
                >
                  {copy.linkWebExternal}
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenWebApp}
                  className="block w-full text-left transition-colors hover:text-[#00D2FF]"
                >
                  {copy.linkWeb}
                </button>
              </li>
              <li>
                <a
                  href={SMESSAGING_ANDROID_RELEASE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full text-left transition-colors hover:text-[#00D2FF]"
                >
                  {copy.linkRelease}
                </a>
              </li>
              <li>
                <a
                  href={SMESSAGING_ANDROID_APK_URL}
                  download={SMESSAGING_ANDROID_APK_FILENAME}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full text-left transition-colors hover:text-[#00D2FF]"
                >
                  {copy.linkAndroid}
                </a>
              </li>
            </ul>
          </div>

          {/* Kolom Dukungan Resmi */}
          <div className="space-y-3 lg:col-span-2">
            <h4 className="text-xs font-bold tracking-wide text-sky-300">
              {copy.colSupport}
            </h4>
            <ul className="space-y-2.5 text-sm text-sky-100">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateSection('perangkat')}
                  className="block w-full text-left transition-colors hover:text-[#00D2FF]"
                >
                  {copy.linkDevices}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateSection('komunitas')}
                  className="block w-full text-left transition-colors hover:text-[#00D2FF]"
                >
                  {copy.linkCommunity}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenHelp}
                  className="block w-full text-left transition-colors hover:text-[#00D2FF]"
                >
                  {copy.linkHelp}
                </button>
              </li>
              <li className="pt-1">
                <span className="block text-[11px] text-sky-300">
                  {copy.supportEmailLabel}
                </span>
                <a
                  href={`mailto:${SMESSAGING_SUPPORT_EMAIL}`}
                  className="block break-all text-xs font-semibold text-white transition-colors hover:text-[#00D2FF]"
                >
                  {SMESSAGING_SUPPORT_EMAIL}
                </a>
              </li>
              <li>
                <span className="block text-[11px] text-sky-300">
                  {copy.adminEmailLabel}
                </span>
                <a
                  href={`mailto:${SMESSAGING_ADMIN_EMAIL}`}
                  className="block break-all text-xs font-semibold text-white transition-colors hover:text-[#00D2FF]"
                >
                  {SMESSAGING_ADMIN_EMAIL}
                </a>
              </li>
            </ul>
          </div>

          {/* Kolom Legal & Privasi */}
          <div className="space-y-3 lg:col-span-3">
            <h4 className="text-xs font-bold tracking-wide text-sky-300">
              {copy.colLegal}
            </h4>
            <ul className="space-y-2.5 text-sm text-sky-100">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal('privacy')}
                  className="block w-full text-left transition-colors hover:text-[#00D2FF]"
                >
                  {copy.linkPrivacy}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal('terms')}
                  className="block w-full text-left transition-colors hover:text-[#00D2FF]"
                >
                  {copy.linkTerms}
                </button>
              </li>
            </ul>
            <div className="space-y-1.5 border-t border-white/10 pt-3 text-xs leading-relaxed text-sky-200">
              <p className="font-semibold text-white">
                {SMESSAGING_OPERATOR_FULL}
              </p>
              <p className="font-mono text-[11px] text-sky-200">
                NIB {SMESSAGING_LEGAL_NIB}
              </p>
              <p className="font-mono text-[11px] text-sky-200">
                PSE Lingkup Privat: {SMESSAGING_LEGAL_PSE}
              </p>
            </div>
          </div>
        </div>

        {/* Baris Bawah: Copyright, Legalitas, Info Paket/Versi & Pengalih Bahasa ID / EN */}
        <div className="flex flex-col items-start justify-between gap-4 pt-8 text-xs text-sky-200 lg:flex-row lg:items-center">
          <div className="space-y-1">
            <p className="leading-relaxed">{copy.copyright}</p>
            <p className="font-mono text-[11px] text-sky-200">
              {copy.legalRegisteredLabel}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-sky-200">
              <BrandMark size="xs" className="ring-white/20" />
              <span>SMessaging · PT Media Samudera Kepri · {copy.versionText}</span>
            </div>

            <div
              role="group"
              aria-label={copy.languageLabel}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-sky-300/35 bg-[#0D2B4E] p-1 shadow-sm"
            >
              <Globe
                className="mr-0.5 ml-1.5 h-3.5 w-3.5 shrink-0 text-[#00D2FF]"
                aria-hidden="true"
              />
              <button
                type="button"
                onClick={() => onChangeLanguage('id')}
                aria-pressed={language === 'id'}
                aria-label="ID — Bahasa Indonesia"
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-[#00D2FF] focus-visible:outline-none ${
                  language === 'id'
                    ? 'bg-[#00B4F0] text-[#071D36] shadow-xs'
                    : 'text-sky-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                ID
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('en')}
                aria-pressed={language === 'en'}
                aria-label="EN — English"
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-[#00D2FF] focus-visible:outline-none ${
                  language === 'en'
                    ? 'bg-[#00B4F0] text-[#071D36] shadow-xs'
                    : 'text-sky-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

interface CompactBrandFooterProps {
  showLogo?: boolean;
  className?: string;
}

/**
 * Footer ringkas resmi di dalam aplikasi dengan ikon logo SMessaging yang jelas
 * tepat di atas teks identitas SMessaging · PT Media Samudera Kepri · v1.2 (Build 3).
 */
export function CompactBrandFooter({
  showLogo = true,
  className = '',
}: CompactBrandFooterProps) {
  return (
    <footer
      className={`flex flex-col items-center justify-center gap-2 pt-4 pb-2 text-center ${className}`}
    >
      {showLogo && <BrandMark size="sm" className="ring-sky-200/70" />}
      <p className="text-[11px] font-medium text-[#52667A]/85 tabular-nums">
        SMessaging · PT Media Samudera Kepri · v1.2 (Build 3)
      </p>
    </footer>
  );
}

import { Download, Globe } from 'lucide-react';
import {
  SMESSAGING_ANDROID_APK_FILENAME,
  SMESSAGING_ANDROID_APK_URL,
} from '../config/appLinks';
import type { LegalDocumentType, PublicLanguage } from '../data/legalDocuments';
import { BrandMark, BrandWordmark } from './BrandLogo';

export type LandingSectionId = 'fitur' | 'keamanan' | 'perangkat';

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
    downloadApp: string;
    colProduct: string;
    linkFeatures: string;
    linkSecurity: string;
    linkAndroid: string;
    linkWeb: string;
    colSupport: string;
    linkDevices: string;
    linkHelp: string;
    colLegal: string;
    linkPrivacy: string;
    linkTerms: string;
    copyright: string;
    versionText: string;
    languageLabel: string;
  }
> = {
  id: {
    descriptionBeforeBrand: 'Platform komunikasi real-time ',
    descriptionAfterBrand:
      ' oleh PT Media Samudera Kepri untuk menghubungkan tim, komunitas, dan keluarga secara cepat, aman, dan andal.',
    downloadApp: 'Unduh Aplikasi',
    colProduct: 'Produk',
    linkFeatures: 'Fitur Utama',
    linkSecurity: 'Keamanan Akun',
    linkAndroid: 'SMessaging untuk Android',
    linkWeb: 'SMessaging Web',
    colSupport: 'Dukungan',
    linkDevices: 'Perangkat Didukung',
    linkHelp: 'Pusat Bantuan',
    colLegal: 'Legal & Privasi',
    linkPrivacy: 'Kebijakan Privasi',
    linkTerms: 'Ketentuan Layanan',
    copyright: '© 2026 SMessaging — Global Connection · PT Media Samudera Kepri',
    versionText: 'Versi 1.0.0 (Build 1)',
    languageLabel: 'Pilih bahasa halaman',
  },
  en: {
    descriptionBeforeBrand: 'Real-time communication platform ',
    descriptionAfterBrand:
      ' by PT Media Samudera Kepri connecting teams, communities, and families fast, securely, and reliably.',
    downloadApp: 'Download App',
    colProduct: 'Product',
    linkFeatures: 'Key Features',
    linkSecurity: 'Account Security',
    linkAndroid: 'SMessaging for Android',
    linkWeb: 'SMessaging Web',
    colSupport: 'Support',
    linkDevices: 'Supported Devices',
    linkHelp: 'Help Center',
    colLegal: 'Legal & Privacy',
    linkPrivacy: 'Privacy Policy',
    linkTerms: 'Terms of Service',
    copyright: '© 2026 SMessaging — Global Connection · PT Media Samudera Kepri',
    versionText: 'Version 1.0.0 (Build 1)',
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
          {/* Identitas Brand */}
          <div className="space-y-5 sm:col-span-2 lg:col-span-4">
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-3 text-left focus:outline-none"
            >
              <BrandMark size="lg" className="ring-white/20" />
              <BrandWordmark size="lg" inverted showTagline />
            </button>

            <p className="max-w-sm text-sm leading-relaxed text-sky-200/80">
              {copy.descriptionBeforeBrand}
              <strong className="text-white">
                SMessaging — Global Connection
              </strong>
              {copy.descriptionAfterBrand}
            </p>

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

          {/* Kolom Produk */}
          <div className="space-y-3 lg:col-span-3">
            <h4 className="text-xs font-bold tracking-wide text-sky-300">
              {copy.colProduct}
            </h4>
            <ul className="space-y-2.5 text-sm text-sky-100/85">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateSection('fitur')}
                  className="block w-full text-left whitespace-nowrap transition-colors hover:text-[#00D2FF]"
                >
                  {copy.linkFeatures}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateSection('keamanan')}
                  className="block w-full text-left whitespace-nowrap transition-colors hover:text-[#00D2FF]"
                >
                  {copy.linkSecurity}
                </button>
              </li>
              <li>
                <a
                  href={SMESSAGING_ANDROID_APK_URL}
                  download={SMESSAGING_ANDROID_APK_FILENAME}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full text-left whitespace-nowrap transition-colors hover:text-[#00D2FF]"
                >
                  {copy.linkAndroid}
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenWebApp}
                  className="block w-full text-left whitespace-nowrap transition-colors hover:text-[#00D2FF]"
                >
                  {copy.linkWeb}
                </button>
              </li>
            </ul>
          </div>

          {/* Kolom Dukungan */}
          <div className="space-y-3 lg:col-span-2">
            <h4 className="text-xs font-bold tracking-wide text-sky-300">
              {copy.colSupport}
            </h4>
            <ul className="space-y-2.5 text-sm text-sky-100/85">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateSection('perangkat')}
                  className="block w-full text-left whitespace-nowrap transition-colors hover:text-[#00D2FF]"
                >
                  {copy.linkDevices}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenHelp}
                  className="block w-full text-left whitespace-nowrap transition-colors hover:text-[#00D2FF]"
                >
                  {copy.linkHelp}
                </button>
              </li>
            </ul>
          </div>

          {/* Kolom Legal & Privasi */}
          <div className="space-y-3 lg:col-span-3">
            <h4 className="text-xs font-bold tracking-wide text-sky-300">
              {copy.colLegal}
            </h4>
            <ul className="space-y-2.5 text-sm text-sky-100/85">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal('privacy')}
                  className="block w-full text-left whitespace-nowrap transition-colors hover:text-[#00D2FF]"
                >
                  {copy.linkPrivacy}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal('terms')}
                  className="block w-full text-left whitespace-nowrap transition-colors hover:text-[#00D2FF]"
                >
                  {copy.linkTerms}
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Baris Bawah: Copyright, Info Paket/Versi & Pengalih Bahasa ID / EN */}
        <div className="flex flex-col items-start justify-between gap-4 pt-8 text-xs text-sky-300/85 lg:flex-row lg:items-center">
          <p className="leading-relaxed">{copy.copyright}</p>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-sky-200/75">
              <span>com.samuderakepri.messaging</span>
              <span aria-hidden="true">·</span>
              <span>{copy.versionText}</span>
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
                aria-label="Bahasa Indonesia"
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
                aria-label="English"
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

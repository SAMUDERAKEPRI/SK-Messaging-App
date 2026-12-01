import { ArrowLeft, ArrowRight, FileText, Lock } from 'lucide-react';
import { useEffect } from 'react';
import {
  getLegalDocument,
  type LegalDocumentType,
  type PublicLanguage,
} from '../data/legalDocuments';
import { BrandMark, BrandWordmark } from './BrandLogo';
import { type LandingSectionId, SiteFooter } from './SiteFooter';

interface LegalDocumentPageProps {
  documentType: LegalDocumentType;
  language?: PublicLanguage;
  onChangeLanguage?: (lang: PublicLanguage) => void;
  onChangeDocument: (nextType: LegalDocumentType) => void;
  onBackToHome: () => void;
  onEnterWebApp: () => void;
  onNavigateSection?: (sectionId: LandingSectionId) => void;
  onOpenApk?: () => void;
  onOpenHelp?: () => void;
}

const LEGAL_UI_COPY: Record<
  PublicLanguage,
  {
    navAriaLabel: string;
    home: string;
    privacy: string;
    terms: string;
    openWebApp: string;
    backToHome: string;
    updatedLabel: string;
    tocAriaLabel: string;
    sectionsCountLabel: string;
    readPrefix: string;
  }
> = {
  id: {
    navAriaLabel: 'Navigasi dokumen legal',
    home: 'Beranda',
    privacy: 'Kebijakan Privasi',
    terms: 'Ketentuan Layanan',
    openWebApp: 'Buka SMessaging Web',
    backToHome: 'Kembali ke Beranda SMessaging',
    updatedLabel: 'Diperbarui',
    tocAriaLabel: 'Navigasi bagian dokumen',
    sectionsCountLabel: 'Daftar Bagian',
    readPrefix: 'Baca',
  },
  en: {
    navAriaLabel: 'Legal document navigation',
    home: 'Home',
    privacy: 'Privacy Policy',
    terms: 'Terms of Service',
    openWebApp: 'Open SMessaging Web',
    backToHome: 'Back to SMessaging Home',
    updatedLabel: 'Updated',
    tocAriaLabel: 'Document section navigation',
    sectionsCountLabel: 'Sections',
    readPrefix: 'Read',
  },
};

export function LegalDocumentPage({
  documentType,
  language = 'id',
  onChangeLanguage,
  onChangeDocument,
  onBackToHome,
  onEnterWebApp,
  onNavigateSection,
  onOpenApk,
  onOpenHelp,
}: LegalDocumentPageProps) {
  const ui = LEGAL_UI_COPY[language];
  const doc = getLegalDocument(documentType, language);
  const companionType: LegalDocumentType =
    documentType === 'privacy' ? 'terms' : 'privacy';
  const companionDoc = getLegalDocument(companionType, language);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [documentType]);

  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden bg-[#F4FAFF] text-[#0A2540]">
      {/* Header selaras dengan identitas SMessaging */}
      <header className="sticky top-0 z-40 w-full border-b border-sky-100 bg-[#F4FAFF]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:h-20 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex shrink-0 items-center gap-2.5 text-left whitespace-nowrap focus:outline-none"
          >
            <BrandMark size="md" />
            <BrandWordmark size="sm" showBetaBadge />
          </button>

          <nav
            aria-label={ui.navAriaLabel}
            className="hidden items-center gap-6 text-sm font-medium text-[#52667A] md:flex"
          >
            <button
              type="button"
              onClick={onBackToHome}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0A2540]"
            >
              {ui.home}
            </button>
            <button
              type="button"
              onClick={() => onChangeDocument('privacy')}
              aria-current={documentType === 'privacy' ? 'page' : undefined}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                documentType === 'privacy'
                  ? 'border-b-2 border-[#00B4F0] pb-0.5 font-semibold text-[#0A2540]'
                  : 'hover:text-[#0A2540]'
              }`}
            >
              {ui.privacy}
            </button>
            <button
              type="button"
              onClick={() => onChangeDocument('terms')}
              aria-current={documentType === 'terms' ? 'page' : undefined}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                documentType === 'terms'
                  ? 'border-b-2 border-[#00B4F0] pb-0.5 font-semibold text-[#0A2540]'
                  : 'hover:text-[#0A2540]'
              }`}
            >
              {ui.terms}
            </button>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onBackToHome}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-sky-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0A2540] whitespace-nowrap transition-colors hover:bg-sky-50 md:hidden"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{ui.home}</span>
            </button>
            <button
              type="button"
              onClick={onEnterWebApp}
              className="btn-sk-primary inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shadow-xs sm:px-5 sm:text-sm"
            >
              <span>{ui.openWebApp}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        {/* Tajuk Dokumen */}
        <div className="mb-8 rounded-3xl border border-sky-200/80 bg-white p-6 shadow-xs sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={onBackToHome}
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#0099E5] transition-colors hover:text-[#0A2540]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{ui.backToHome}</span>
            </button>

            <div className="inline-flex items-center gap-1 rounded-xl bg-[#F4FAFF] p-1">
              <button
                type="button"
                onClick={() => onChangeDocument('privacy')}
                className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                  documentType === 'privacy'
                    ? 'bg-white text-[#0A2540] shadow-xs'
                    : 'text-[#52667A] hover:text-[#0A2540]'
                }`}
              >
                {ui.privacy}
              </button>
              <button
                type="button"
                onClick={() => onChangeDocument('terms')}
                className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                  documentType === 'terms'
                    ? 'bg-white text-[#0A2540] shadow-xs'
                    : 'text-[#52667A] hover:text-[#0A2540]'
                }`}
              >
                {ui.terms}
              </button>
            </div>
          </div>

          <div className="mt-6 flex items-start gap-4">
            <div className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0A2540] text-[#00D2FF] sm:flex">
              {documentType === 'privacy' ? (
                <Lock className="h-5 w-5" aria-hidden="true" />
              ) : (
                <FileText className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[#52667A]">
                {doc.subtitle} · {doc.publisher} · {ui.updatedLabel}{' '}
                {doc.lastUpdated}
              </p>
              <h1 className="font-display mt-2 text-2xl leading-tight font-extrabold tracking-tight text-[#0A2540] sm:text-4xl">
                {doc.title}
              </h1>
              <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#52667A] sm:text-base">
                {doc.intro}
              </p>
            </div>
          </div>
        </div>

        {/* Konten & Navigasi Bagian */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <aside aria-label={ui.tocAriaLabel} className="lg:col-span-4">
            <div className="rounded-2xl border border-sky-100 bg-white p-5 lg:sticky lg:top-24">
              <p className="text-xs font-bold text-[#0A2540]">
                {ui.sectionsCountLabel} ({doc.sections.length})
              </p>
              <nav className="mt-3 space-y-1">
                {doc.sections.map((section) => (
                  <a
                    key={section.id}
                    href={`#${section.id}`}
                    className="flex items-baseline gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#52667A] transition-colors hover:bg-[#F4FAFF] hover:text-[#0A2540]"
                  >
                    <span className="font-mono text-[11px] font-semibold text-[#0099E5] tabular-nums">
                      {section.number}.
                    </span>
                    <span className="leading-snug">{section.title}</span>
                  </a>
                ))}
              </nav>

              <div className="mt-5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => onChangeDocument(companionType)}
                  className="flex w-full items-center justify-between rounded-xl border border-sky-100 bg-[#F4FAFF] px-3.5 py-2.5 text-left text-xs font-semibold text-[#0A2540] transition-colors hover:bg-sky-100/70"
                >
                  <span>
                    {ui.readPrefix} {companionDoc.title}
                  </span>
                  <ArrowRight
                    className="h-3.5 w-3.5 text-[#0099E5]"
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>
          </aside>

          <article className="space-y-5 lg:col-span-8">
            {doc.sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                className="scroll-mt-24 rounded-2xl border border-sky-100 bg-white p-5 sm:p-7"
              >
                <h2 className="font-display text-lg font-bold text-[#0A2540] sm:text-xl">
                  <span className="mr-2 font-mono text-base font-semibold text-[#0099E5] tabular-nums">
                    {section.number}.
                  </span>
                  {section.title}
                </h2>
                <div className="mt-3 space-y-2.5 text-sm leading-relaxed text-[#52667A] sm:text-[15px]">
                  {section.paragraphs.map((paragraph, idx) => (
                    <p key={idx}>{paragraph}</p>
                  ))}
                </div>
                {section.bullets && section.bullets.length > 0 && (
                  <ul className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-sm leading-relaxed text-[#52667A]">
                    {section.bullets.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#00B4F0]"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </article>
        </div>
      </main>

      {/* Footer Konsisten dengan Landing Page */}
      <div className="mt-12">
        <SiteFooter
          language={language}
          onChangeLanguage={onChangeLanguage ?? (() => {})}
          onNavigateHome={onBackToHome}
          onNavigateSection={(sectionId) => {
            if (onNavigateSection) {
              onNavigateSection(sectionId);
            } else {
              onBackToHome();
            }
          }}
          onOpenApk={() => {
            if (onOpenApk) {
              onOpenApk();
            } else {
              onBackToHome();
            }
          }}
          onOpenHelp={() => {
            if (onOpenHelp) {
              onOpenHelp();
            } else {
              onBackToHome();
            }
          }}
          onOpenWebApp={onEnterWebApp}
          onOpenLegal={onChangeDocument}
        />
      </div>
    </div>
  );
}

interface LegalDocumentModalContentProps {
  initialType?: LegalDocumentType;
  isEnglish?: boolean;
}

/**
 * Konten tersinkronisasi untuk modal Kebijakan Privasi & Ketentuan Layanan di dalam aplikasi,
 * bersumber langsung dari LEGAL_DOCUMENTS_BY_LANG.
 */
export function LegalDocumentModalContent({
  initialType = 'privacy',
  isEnglish = false,
}: LegalDocumentModalContentProps) {
  const language: PublicLanguage = isEnglish ? 'en' : 'id';
  const doc = getLegalDocument(initialType, language);

  return (
    <div className="space-y-3">
      <p className="text-[11px] font-medium text-[#52667A]">
        {doc.subtitle} · {isEnglish ? 'Updated' : 'Diperbarui'} {doc.lastUpdated}
      </p>
      <p className="text-xs leading-relaxed text-[#52667A]">{doc.intro}</p>

      {/* Navigasi bagian cepat di dalam modal */}
      <nav
        aria-label={
          isEnglish ? 'Policy section navigation' : 'Navigasi bagian kebijakan'
        }
        className="flex flex-wrap gap-1.5 border-y border-slate-100 py-2.5"
      >
        {doc.sections.map((section) => (
          <a
            key={section.id}
            href={`#modal-${section.id}`}
            className="rounded-lg bg-[#F4FAFF] px-2.5 py-1 text-[11px] font-semibold text-[#0A2540] transition-colors hover:bg-sky-100"
          >
            {section.number}. {section.title}
          </a>
        ))}
      </nav>

      <div className="space-y-3">
        {doc.sections.map((section) => (
          <section
            key={section.id}
            id={`modal-${section.id}`}
            className="rounded-2xl border border-sky-100 bg-[#F4FAFF]/60 p-3.5"
          >
            <h4 className="text-xs font-bold text-[#0A2540]">
              <span className="mr-1.5 font-mono text-[#0099E5] tabular-nums">
                {section.number}.
              </span>
              {section.title}
            </h4>
            <div className="mt-1.5 space-y-1.5 text-xs leading-relaxed text-[#52667A]">
              {section.paragraphs.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>
            {section.bullets && section.bullets.length > 0 && (
              <ul className="mt-2 space-y-1 text-[11.5px] leading-relaxed text-[#52667A]">
                {section.bullets.map((bullet, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#00B4F0]"
                    />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

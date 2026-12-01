import {
  SMESSAGING_ANDROID_RELEASE_URL,
  SMESSAGING_FACEBOOK_URL,
  SMESSAGING_INSTAGRAM_URL,
  SMESSAGING_YOUTUBE_URL,
} from '../config/appLinks';
import type { PublicLanguage } from '../data/legalDocuments';

interface SocialLinkItem {
  id: 'youtube' | 'instagram' | 'facebook' | 'github';
  name: string;
  handle: string;
  href: string;
  ariaLabelId: string;
  ariaLabelEn: string;
}

const OFFICIAL_SOCIAL_LINKS: SocialLinkItem[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    handle: 'SMessaging Official',
    href: SMESSAGING_YOUTUBE_URL,
    ariaLabelId: 'Kunjungi kanal YouTube resmi SMessaging (buka di tab baru)',
    ariaLabelEn: 'Visit official SMessaging YouTube channel (opens in new tab)',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    handle: '@smessaging.indonesia',
    href: SMESSAGING_INSTAGRAM_URL,
    ariaLabelId:
      'Kunjungi akun Instagram resmi SMessaging Indonesia (buka di tab baru)',
    ariaLabelEn:
      'Visit official SMessaging Indonesia Instagram account (opens in new tab)',
  },
  {
    id: 'facebook',
    name: 'Facebook',
    handle: 'SMessaging Indonesia',
    href: SMESSAGING_FACEBOOK_URL,
    ariaLabelId:
      'Kunjungi halaman Facebook resmi SMessaging (buka di tab baru)',
    ariaLabelEn: 'Visit official SMessaging Facebook page (opens in new tab)',
  },
  {
    id: 'github',
    name: 'GitHub Release',
    handle: 'v1.0.0-beta Build 1',
    href: SMESSAGING_ANDROID_RELEASE_URL,
    ariaLabelId:
      'Buka halaman rilis GitHub SMessaging v1.0.0 Beta (buka di tab baru)',
    ariaLabelEn:
      'Open SMessaging v1.0.0 Beta GitHub release page (opens in new tab)',
  },
];

function SocialBrandSvg({ id }: { id: SocialLinkItem['id'] }) {
  switch (id) {
    case 'youtube':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          className="h-5 w-5 shrink-0"
          aria-hidden="true"
        >
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-5 w-5 shrink-0"
          aria-hidden="true"
        >
          <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
        </svg>
      );
    case 'facebook':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          className="h-5 w-5 shrink-0"
          aria-hidden="true"
        >
          <path d="M22.675 0H1.325C.593 0 0 .593 0 1.325v21.351C0 23.407.593 24 1.325 24H12.82v-9.294H9.692v-3.622h3.128V8.413c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12V24h6.116c.73 0 1.323-.593 1.323-1.325V1.325C24 .593 23.407 0 22.675 0z" />
        </svg>
      );
    case 'github':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          className="h-5 w-5 shrink-0"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z"
          />
        </svg>
      );
  }
}

interface SocialLinksBarProps {
  language: PublicLanguage;
  variant: 'footer' | 'cards';
}

export function SocialLinksBar({ language, variant }: SocialLinksBarProps) {
  if (variant === 'footer') {
    return (
      <div className="flex flex-wrap items-center gap-2.5">
        {OFFICIAL_SOCIAL_LINKS.map((item) => {
          const ariaLabel =
            language === 'en' ? item.ariaLabelEn : item.ariaLabelId;
          return (
            <a
              key={item.id}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={ariaLabel}
              title={item.name}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/20 bg-[#0D2B4E] text-sky-200 transition-colors hover:border-[#00D2FF] hover:bg-[#00B4F0]/15 hover:text-[#00D2FF] focus-visible:ring-2 focus-visible:ring-[#00D2FF] focus-visible:outline-none"
            >
              <SocialBrandSvg id={item.id} />
            </a>
          );
        })}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {OFFICIAL_SOCIAL_LINKS.map((item) => {
        const ariaLabel =
          language === 'en' ? item.ariaLabelEn : item.ariaLabelId;
        return (
          <a
            key={item.id}
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={ariaLabel}
            className="group flex min-h-[60px] items-center gap-3.5 rounded-2xl border border-sky-200/80 bg-[#F4FAFF] px-4 py-3 text-left transition-colors hover:border-[#00B4F0] hover:bg-white focus-visible:ring-2 focus-visible:ring-[#00B4F0] focus-visible:outline-none"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0A2540] text-[#00D2FF] transition-colors group-hover:bg-[#0099E5] group-hover:text-white">
              <SocialBrandSvg id={item.id} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-[#0A2540]">
                {item.name}
              </span>
              <span className="block truncate text-xs text-[#52667A]">
                {item.handle}
              </span>
            </span>
          </a>
        );
      })}
    </div>
  );
}

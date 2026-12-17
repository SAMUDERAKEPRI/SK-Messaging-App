import {
  ArrowRight,
  Check,
  CheckCheck,
  Download,
  ExternalLink,
  Globe,
  Lock,
  Mail,
  Menu,
  SendHorizontal,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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
  SMESSAGING_WEBSITE_URL,
} from '../config/appLinks';
import {
  LEGAL_DOCUMENTS,
  readSavedPublicLanguage,
  resolveLegalDocumentFromLocation,
  savePublicLanguage,
  type LegalDocumentType,
  type PublicLanguage,
} from '../data/legalDocuments';
import { useLanguage } from '../i18n/LanguageContext';
import { useRegisterBackOverlay } from '../utils/androidBackHandler';
import { BrandMark, BrandWordmark } from './BrandLogo';
import { LegalDocumentPage } from './LegalDocumentView';
import { type LandingSectionId, SiteFooter } from './SiteFooter';
import { SocialLinksBar } from './SocialLinksBar';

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

type ActiveModalType = 'web' | 'apk' | 'help' | null;

const INITIAL_DEMO_MESSAGES_BY_LANG: Record<PublicLanguage, DemoChatMessage[]> = {
  id: [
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
  ],
  en: [
    {
      id: 'demo-1',
      senderName: 'Rizky Pratama',
      senderLocation: 'Tanjungpinang',
      initial: 'R',
      isOwn: false,
      text: 'Hi team! Syncing the SMessaging Android app with the Web version runs smoothly.',
      time: '08:30',
    },
    {
      id: 'demo-2',
      senderName: 'You',
      initial: 'Y',
      isOwn: true,
      text: 'Awesome! Message and call notifications arrive instantly. Try typing a message below.',
      time: '08:31',
      status: 'read',
    },
  ],
};

const DEMO_AUTO_REPLIES_BY_LANG: Record<PublicLanguage, string[]> = {
  id: [
    'Pesan diterima secara real-time melalui SMessaging! Siap digunakan di Web maupun Android.',
    'Keren! Sinkronisasi antar perangkat Android dan peramban berjalan mulus.',
    'Terima kasih telah mencoba pratinjau interaktif SMessaging — Global Connection.',
  ],
  en: [
    'Message received in real time via SMessaging! Ready on both Web and Android.',
    'Great! Sync across Android devices and desktop browsers works seamlessly.',
    'Thanks for trying the interactive SMessaging — Global Connection preview.',
  ],
};

const LANDING_COPY: Record<
  PublicLanguage,
  {
    nav: {
      ariaLabel: string;
      features: string;
      security: string;
      faq: string;
      devices: string;
      devicesMobile: string;
      privacy: string;
      terms: string;
      openWeb: string;
      downloadAndroid: string;
      openMenu: string;
      closeMenu: string;
    };
    hero: {
      eyebrow: string;
      titlePrefix: string;
      titleHighlight: string;
      description: string;
      ctaWeb: string;
      ctaAndroid: string;
      directWebLinkLabel: string;
      releaseLinkLabel: string;
      metaSummary: string;
    };
    demo: {
      groupTitle: string;
      onlineStatus: string;
      previewBadge: string;
      securityNotice: string;
      typingLabel: string;
      inputLabel: string;
      inputPlaceholder: string;
      sendAria: string;
      ownSender: string;
    };
    network: {
      svgBadge: string;
      heading: string;
      description: string;
    };
    feature1: {
      eyebrow: string;
      title: string;
      descBefore: string;
      descHighlight: string;
      descAfter: string;
      cta: string;
      teamName: string;
      teamTyping: string;
      justNow: string;
      sitiMsg: string;
      online: string;
      budiMsg: string;
      lastSeen: string;
    };
    feature2: {
      cardTitle: string;
      cardSubtitle: string;
      verifiedBadge: string;
      flowLabel: string;
      httpsBadge: string;
      step1Title: string;
      step1Desc: string;
      step2Title: string;
      step2Desc: string;
      step3Title: string;
      step3Desc: string;
      cardFooter: string;
      eyebrow: string;
      titlePrefix: string;
      titleHighlight: string;
      description: string;
      bullet1: string;
      bullet2: string;
    };
    feature3: {
      eyebrow: string;
      title: string;
      descPart1: string;
      descHighlight: string;
      descPart2: string;
      cta: string;
      browserLabel: string;
      msgIncoming: string;
      msgOutgoing: string;
      androidLabel: string;
      syncedBadge: string;
      notifTitle: string;
      notifDesc: string;
    };
    feature4: {
      cardTitle: string;
      cardSubtitle: string;
      tabLabel: string;
      contact1Role: string;
      contact1Nick: string;
      contact2Nick: string;
      eyebrow: string;
      title: string;
      descPart1: string;
      descHighlight: string;
      descPart2: string;
    };
    devicesSection: {
      eyebrow: string;
      title: string;
      subtitle: string;
      androidBadge: string;
      androidTitle: string;
      androidDescBefore: string;
      androidDescAfter: string;
      androidDownloadBtn: string;
      androidReleaseLink: string;
      androidCta: string;
      webBadge: string;
      webTitle: string;
      webDescBefore: string;
      webDescAfter: string;
      webCta: string;
      webExternalLink: string;
    };
    communitySection: {
      eyebrow: string;
      title: string;
      betaNoteBefore: string;
      betaNoteStrong: string;
      betaNoteMiddle: string;
      betaNoteAfter: string;
      identityTitle: string;
      labelProduct: string;
      labelStatus: string;
      statusValue: string;
      labelOperator: string;
      labelLegality: string;
      legalityValue: string;
      ctaOpenWebBeta: string;
      ctaDownloadBetaRelease: string;
      ctaDirectApk: string;
      supportTitle: string;
      supportDesc: string;
      supportBugLabel: string;
      supportAdminLabel: string;
      socialTitle: string;
      socialSubtitle: string;
    };
    modals: {
      closeLabel: string;
      webTitle: string;
      webDescBefore: string;
      webDescAfter: string;
      httpsSafe: string;
      webContinue: string;
      cancel: string;
      apkTitle: string;
      apkMeta: string;
      apkGuideTitle: string;
      apkStep1: string;
      apkStep2: string;
      apkReleaseLink: string;
      apkUseWeb: string;
      close: string;
      helpTitle: string;
      helpP1: string;
      helpP2Before: string;
      helpP2Highlight: string;
      helpP2After: string;
      helpBetaContactLabel: string;
      helpOpenWeb: string;
      helpAck: string;
    };
  }
> = {
  id: {
    nav: {
      ariaLabel: 'Navigasi landing page',
      features: 'Fitur',
      security: 'Keamanan',
      faq: 'FAQ & Moderasi',
      devices: 'Perangkat',
      devicesMobile: 'Perangkat Android & Web',
      privacy: 'Kebijakan Privasi',
      terms: 'Ketentuan Layanan',
      openWeb: 'Buka SMessaging Web',
      downloadAndroid: 'Unduh untuk Android',
      openMenu: 'Buka Menu',
      closeMenu: 'Tutup Menu',
    },
    hero: {
      eyebrow: `SMessaging — Platform Komunikasi Real-Time Resmi PT Media Samudera Kepri · ${SMESSAGING_RELEASE_STATUS_ID}`,
      titlePrefix: 'Kirim pesan secara privat, cepat, dan ',
      titleHighlight: 'terhubung global.',
      description:
        'Aplikasi komunikasi real-time untuk obrolan individu, koordinasi grup tim, pengelolaan kontak pribadi, serta panggilan suara dan video HD di Android maupun peramban Web.',
      ctaWeb: 'Buka Aplikasi Web',
      ctaAndroid: 'Unduh APK Android v1.2',
      directWebLinkLabel: 'Akses langsung app.smessaging.web.id',
      releaseLinkLabel: 'Halaman Rilis Resmi GitHub v1.2',
      metaSummary: `${SMESSAGING_OPERATOR_FULL} · NIB ${SMESSAGING_LEGAL_NIB} · PSE ${SMESSAGING_LEGAL_PSE}`,
    },
    demo: {
      groupTitle: 'Grup Koordinasi Global',
      onlineStatus: 'Online · 14 anggota aktif',
      previewBadge: 'Pratinjau Interaktif',
      securityNotice:
        'Percakapan dilindungi dengan akses terverifikasi & sinkronisasi otomatis',
      typingLabel: 'Nadia sedang mengetik...',
      inputLabel: 'Ketik pesan percobaan di SMessaging',
      inputPlaceholder: 'Ketik pesan percobaan...',
      sendAria: 'Kirim Pesan Demo',
      ownSender: 'Anda',
    },
    network: {
      svgBadge: 'Global Sync',
      heading:
        'Satu ruang komunikasi cepat, privat, dan andal lintas perangkat.',
      description:
        'Menghubungkan anggota tim, mitra, dan keluarga dari Kepulauan Riau hingga jaringan global dengan pesan instan, berbagi media, dan panggilan suara/video yang jernih.',
    },
    feature1: {
      eyebrow: '01. Obrolan & Tim',
      title: 'Tetap terhubung dengan tim dan keluarga.',
      descBefore:
        'Mulai percakapan langsung atau buat grup koordinasi dengan balasan kutipan, reaksi cepat, lampiran foto, fitur ',
      descHighlight: 'Bagikan pesan',
      descAfter:
        ' ke kontak lain maupun keluar aplikasi, serta panggilan suara dan video HD.',
      cta: 'Lihat cara pakai di perangkat',
      teamName: 'Tim Operasional Batam & Bintan',
      teamTyping: 'Andi sedang mengetik...',
      justNow: 'Baru saja',
      sitiMsg: '✓✓ Sampai jumpa akhir pekan nanti di Tanjungpinang!',
      online: 'Online',
      budiMsg: 'Dokumen laporan sudah diteruskan ke grup proyek.',
      lastSeen: 'Terakhir dilihat',
    },
    feature2: {
      cardTitle: 'Aktivasi Instan & Enkripsi End-to-End',
      cardSubtitle: 'Kunci Privat Perangkat (ECDH P-256 + AES-256-GCM)',
      verifiedBadge: 'E2EE Aktif',
      flowLabel: 'Alur Aktivasi & Keamanan',
      httpsBadge: 'E2EE + HTTPS/TLS',
      step1Title: '1. Daftar',
      step1Desc: 'Email & No. HP',
      step2Title: '2. Aktivasi Instan',
      step2Desc: 'Langsung Aktif',
      step3Title: '3. Chat & Panggilan',
      step3Desc: 'Privat & Terenkripsi',
      cardFooter:
        'Kunci privat tersimpan lokal di perangkat · Pesan teks 1-ke-1 terenkripsi · Panggilan WebRTC DTLS-SRTP',
      eyebrow: '02. Privasi & Enkripsi Perangkat',
      titlePrefix: 'Privasi Anda adalah ',
      titleHighlight: 'prioritas utama.',
      description:
        'Daftar dengan email dan langsung mulai mengobrol tanpa antrean persetujuan. Pesan teks 1-ke-1 diamankan dengan enkripsi end-to-end di perangkat (ECDH P-256 + AES-256-GCM) sehingga Admin maupun server tidak dapat membaca isi pesan terenkripsi, dilengkapi HTTPS/TLS serta panggilan WebRTC DTLS-SRTP.',
      bullet1: 'Aktivasi instan dengan kunci kriptografi lokal di perangkat',
      bullet2: 'Enkripsi 1-ke-1 ECDH P-256 + AES-256-GCM & panggilan WebRTC DTLS-SRTP',
    },
    feature3: {
      eyebrow: '03. Sinkronisasi HP Android & Browser',
      title: 'Beralih mulus antara HP Android dan Browser.',
      descPart1: 'Gunakan aplikasi Android (',
      descHighlight: 'notifikasi pesan & panggilan',
      descPart2:
        ', atau lanjutkan percakapan dari browser desktop tanpa perlu instalasi tambahan.',
      cta: 'Coba SMessaging Web sekarang',
      browserLabel: 'Browser Web',
      msgIncoming: 'Laporan harian sudah saya unggah ke grup ya.',
      msgOutgoing: 'Siap, langsung terbaca di HP dan laptop!',
      androidLabel: 'Android App',
      syncedBadge: 'Tersinkron',
      notifTitle: 'Notifikasi Real-Time',
      notifDesc:
        'Pesan dan panggilan baru tersinkronisasi otomatis ke perangkat Android Anda.',
    },
    feature4: {
      cardTitle: 'Daftar Kontak & Nama Panggilan',
      cardSubtitle: 'Edit nama panggilan pribadi atau hapus kontak dengan mudah',
      tabLabel: 'Tab Kontak',
      contact1Role: 'Pak Dimas (Koordinator)',
      contact1Nick: 'Nama panggilan: Dimas Kepri',
      contact2Nick: 'Nama panggilan: Nadia Desain',
      eyebrow: '04. Pengelolaan Kontak & Grup',
      title: 'Kelola kontak dan grup secara rapi dan personal.',
      descPart1: 'Ubah ',
      descHighlight: 'nama panggilan kontak',
      descPart2:
        ' sesuai kebutuhan Anda tanpa mengubah profil asli lawan bicara, hapus kontak dari daftar kapan saja, serta kelola nama dan anggota grup dengan kontrol akses aman.',
    },
    devicesSection: {
      eyebrow: '05. Akses Resmi & Unduhan Aplikasi',
      title: 'Gunakan SMessaging di Perangkat Anda',
      subtitle:
        'Pilih aplikasi Android v1.2 maupun Web App resmi sesuai kebutuhan aktivitas harian Anda.',
      androidBadge: 'Rilis Resmi · Android APK',
      androidTitle: 'SMessaging untuk Android',
      androidDescBefore: 'Aplikasi ringan dan responsif dengan ID paket ',
      androidDescAfter:
        '. Dilengkapi notifikasi pesan & panggilan instan serta koneksi HTTPS aman.',
      androidDownloadBtn: 'Unduh APK Android v1.2',
      androidReleaseLink: 'Lihat Rilis Resmi GitHub v1.2',
      androidCta: 'Panduan Instalasi APK',
      webBadge: 'Aplikasi Web Resmi',
      webTitle: 'SMessaging Web',
      webDescBefore: 'Akses langsung dari peramban desktop maupun ponsel melalui ',
      webDescAfter: ' tanpa perlu instalasi tambahan.',
      webCta: 'Masuk Web App Sekarang',
      webExternalLink: 'Buka Aplikasi Web di Tab Baru',
    },
    communitySection: {
      eyebrow: '06. Portal Resmi & Dukungan Layanan',
      title: 'Identitas Resmi, Komunitas & Layanan Pelanggan',
      betaNoteBefore: 'Aplikasi tersedia resmi dalam ',
      betaNoteStrong: SMESSAGING_RELEASE_STATUS_ID,
      betaNoteMiddle:
        ' dan pengguna dapat mengirimkan masukan, saran fitur, atau permintaan bantuan langsung ke ',
      betaNoteAfter: '.',
      identityTitle: 'Identitas, Status & Legalitas Resmi',
      labelProduct: 'Nama Produk',
      labelStatus: 'Status Rilis',
      statusValue: SMESSAGING_RELEASE_STATUS_ID,
      labelOperator: 'Pengelola Resmi',
      labelLegality: 'Legalitas Terdaftar',
      legalityValue: `NIB ${SMESSAGING_LEGAL_NIB} | Terdaftar PSE Lingkup Privat: ${SMESSAGING_LEGAL_PSE}`,
      ctaOpenWebBeta: 'Buka Aplikasi Web',
      ctaDownloadBetaRelease: 'Unduh APK Android v1.2',
      ctaDirectApk: `Unduh Langsung Berkas ${SMESSAGING_ANDROID_APK_FILENAME}`,
      supportTitle: 'Kontak & Dukungan Resmi',
      supportDesc:
        'Membutuhkan bantuan teknis, informasi layanan, atau verifikasi akun? Hubungi tim resmi kami melalui email berikut.',
      supportBugLabel: 'Email Bantuan & Dukungan Resmi',
      supportAdminLabel: 'Email Administrasi',
      socialTitle: 'Media Sosial & Kanal Resmi',
      socialSubtitle:
        'Ikuti pembaruan resmi, panduan penggunaan, dan catatan rilis terbaru SMessaging — Global Connection.',
    },
    modals: {
      closeLabel: 'Tutup',
      webTitle: 'Masuk ke SMessaging Web',
      webDescBefore: 'Anda akan masuk ke aplikasi web resmi ',
      webDescAfter:
        '. Masuk menggunakan email dan kata sandi atau daftar sebagai anggota baru.',
      httpsSafe: 'HTTPS Aman',
      webContinue: 'Lanjutkan ke Web App',
      cancel: 'Batal',
      apkTitle: 'Unduh SMessaging Android',
      apkMeta: 'ID Paket: com.samuderakepri.messaging · v1.2 (Build 3)',
      apkGuideTitle: 'Panduan Instalasi Cepat:',
      apkStep1:
        '1. Unduh berkas APK resmi SMessaging v1.2 melalui tombol unduh langsung atau halaman GitHub Release.',
      apkStep2:
        '2. Masuk dengan akun terdaftar Anda untuk langsung tersinkronisasi dengan versi Web.',
      apkReleaseLink: 'Buka Halaman GitHub Release v1.2',
      apkUseWeb: 'Gunakan Versi Web Sekarang',
      close: 'Tutup',
      helpTitle: 'Pusat Bantuan & Dukungan Resmi',
      helpP1:
        'SMessaging — Platform Komunikasi Real-Time Resmi PT Media Samudera Kepri (v1.2 Build 3). Pengguna dapat mengirimkan masukan, laporan kendala, atau pertanyaan pendaftaran langsung ke tim dukungan resmi.',
      helpP2Before:
        'Setelah masuk ke aplikasi Web atau Android, Anda juga dapat membuka menu ',
      helpP2Highlight: 'Profil & Pengaturan → Bantuan, Info & Legal',
      helpP2After: ' untuk panduan penggunaan dan pelaporan kendala.',
      helpBetaContactLabel: 'Kontak Resmi Dukungan & Administrasi:',
      helpOpenWeb: 'Buka Aplikasi Web',
      helpAck: 'Mengerti',
    },
  },
  en: {
    nav: {
      ariaLabel: 'Landing page navigation',
      features: 'Features',
      security: 'Security',
      faq: 'FAQ & Moderation',
      devices: 'Devices',
      devicesMobile: 'Android & Web Devices',
      privacy: 'Privacy Policy',
      terms: 'Terms of Service',
      openWeb: 'Open SMessaging Web',
      downloadAndroid: 'Download for Android',
      openMenu: 'Open Menu',
      closeMenu: 'Close Menu',
    },
    hero: {
      eyebrow: `SMessaging — Official Real-Time Communication Platform by PT Media Samudera Kepri · ${SMESSAGING_RELEASE_STATUS_EN}`,
      titlePrefix: 'Message privately, fast, and ',
      titleHighlight: 'connected globally.',
      description:
        'Real-time communication app for direct chats, team group coordination, personal contact management, and HD voice & video calls on Android and Web browsers.',
      ctaWeb: 'Open Web App',
      ctaAndroid: 'Download Android APK v1.2',
      directWebLinkLabel: 'Direct URL: app.smessaging.web.id',
      releaseLinkLabel: 'Official GitHub Release v1.2',
      metaSummary: `${SMESSAGING_OPERATOR_FULL} · NIB ${SMESSAGING_LEGAL_NIB} · PSE ${SMESSAGING_LEGAL_PSE}`,
    },
    demo: {
      groupTitle: 'Global Coordination Group',
      onlineStatus: 'Online · 14 active members',
      previewBadge: 'Interactive Preview',
      securityNotice:
        'Conversations are protected with verified access & automatic sync',
      typingLabel: 'Nadia is typing...',
      inputLabel: 'Type a test message in SMessaging',
      inputPlaceholder: 'Type a test message...',
      sendAria: 'Send Demo Message',
      ownSender: 'You',
    },
    network: {
      svgBadge: 'Global Sync',
      heading:
        'One fast, private, and reliable communication space across devices.',
      description:
        'Connecting team members, partners, and families from Riau Islands to a global network with instant messaging, media sharing, and crystal-clear voice/video calls.',
    },
    feature1: {
      eyebrow: '01. Chats & Teams',
      title: 'Stay connected with your team and family.',
      descBefore:
        'Start direct conversations or create coordination groups with quote replies, quick reactions, photo attachments, ',
      descHighlight: 'Share message',
      descAfter:
        ' to other contacts or external apps, plus HD voice and video calls.',
      cta: 'See how it works on devices',
      teamName: 'Batam & Bintan Operations Team',
      teamTyping: 'Andi is typing...',
      justNow: 'Just now',
      sitiMsg: '✓✓ See you this weekend in Tanjungpinang!',
      online: 'Online',
      budiMsg: 'Report document has been forwarded to the project group.',
      lastSeen: 'Last seen',
    },
    feature2: {
      cardTitle: 'Instant Activation & End-to-End Encryption',
      cardSubtitle: 'On-Device Keys (ECDH P-256 + AES-256-GCM)',
      verifiedBadge: 'E2EE Ready',
      flowLabel: 'Activation & Security Flow',
      httpsBadge: 'E2EE + HTTPS/TLS',
      step1Title: '1. Sign Up',
      step1Desc: 'Email & Phone',
      step2Title: '2. Instant Activation',
      step2Desc: 'Active Immediately',
      step3Title: '3. Private Chats & Calls',
      step3Desc: 'E2EE & WebRTC',
      cardFooter:
        'Private keys stay on your device · 1-to-1 encrypted text · WebRTC DTLS-SRTP calls',
      eyebrow: '02. Privacy & Device Encryption',
      titlePrefix: 'Your privacy is our ',
      titleHighlight: 'top priority.',
      description:
        'Sign up with email and start messaging right away without mandatory approval delays. 1-to-1 text messages are encrypted on-device using ECDH P-256 and AES-256-GCM so Admins cannot read encrypted contents, backed by HTTPS/TLS and WebRTC DTLS-SRTP calls.',
      bullet1: 'Instant activation with locally stored device cryptographic keys',
      bullet2: '1-to-1 ECDH P-256 + AES-256-GCM encryption & WebRTC DTLS-SRTP calls',
    },
    feature3: {
      eyebrow: '03. Android & Browser Sync',
      title: 'Switch smoothly between Android and Web Browser.',
      descPart1: 'Use the Android app (',
      descHighlight: 'message & call notifications',
      descPart2:
        ', or continue conversations from any desktop browser without extra installation.',
      cta: 'Try SMessaging Web now',
      browserLabel: 'Web Browser',
      msgIncoming: 'I have uploaded the daily report to the group.',
      msgOutgoing: 'Got it, instantly visible on mobile and laptop!',
      androidLabel: 'Android App',
      syncedBadge: 'Synced',
      notifTitle: 'Real-Time Notifications',
      notifDesc:
        'New messages and incoming calls sync automatically to your Android device.',
    },
    feature4: {
      cardTitle: 'Contact List & Custom Nicknames',
      cardSubtitle: 'Edit personal nicknames or remove contacts anytime',
      tabLabel: 'Contacts Tab',
      contact1Role: 'Mr. Dimas (Coordinator)',
      contact1Nick: 'Nickname: Dimas Kepri',
      contact2Nick: 'Nickname: Nadia Design',
      eyebrow: '04. Contact & Group Management',
      title: 'Organize contacts and groups cleanly and personally.',
      descPart1: 'Customize ',
      descHighlight: 'contact nicknames',
      descPart2:
        ' for your own view without altering the other person’s original profile, remove contacts anytime, and manage group names and members with secure access controls.',
    },
    devicesSection: {
      eyebrow: '05. Official Access & App Downloads',
      title: 'Use SMessaging on Your Devices',
      subtitle:
        'Choose the Android v1.2 app or official Web App to match your daily communication workflow.',
      androidBadge: 'Official Release · Android APK',
      androidTitle: 'SMessaging for Android',
      androidDescBefore: 'Lightweight, responsive app with package ID ',
      androidDescAfter:
        '. Includes instant message & call notifications and secure HTTPS connectivity.',
      androidDownloadBtn: 'Download Android APK v1.2',
      androidReleaseLink: 'View Official GitHub Release v1.2',
      androidCta: 'APK Installation Guide',
      webBadge: 'Official Web App',
      webTitle: 'SMessaging Web',
      webDescBefore: 'Access directly from desktop or mobile browsers at ',
      webDescAfter: ' with no additional installation needed.',
      webCta: 'Launch Web App Now',
      webExternalLink: 'Open Web App in New Tab',
    },
    communitySection: {
      eyebrow: '06. Official Portal & Customer Support',
      title: 'Official Identity, Community & Support Services',
      betaNoteBefore: 'This application is officially available in ',
      betaNoteStrong: SMESSAGING_RELEASE_STATUS_EN,
      betaNoteMiddle:
        ' and users can send feedback, suggestions, or support inquiries directly to ',
      betaNoteAfter: '.',
      identityTitle: 'Official Identity, Status & Licensing',
      labelProduct: 'Product Name',
      labelStatus: 'Release Status',
      statusValue: SMESSAGING_RELEASE_STATUS_EN,
      labelOperator: 'Official Operator',
      labelLegality: 'Legal Registration',
      legalityValue: `NIB ${SMESSAGING_LEGAL_NIB} | Private PSE Registered: ${SMESSAGING_LEGAL_PSE}`,
      ctaOpenWebBeta: 'Open Web App',
      ctaDownloadBetaRelease: 'Download Android APK v1.2',
      ctaDirectApk: `Direct Download ${SMESSAGING_ANDROID_APK_FILENAME}`,
      supportTitle: 'Official Support & Contacts',
      supportDesc:
        'Need technical assistance, service details, or account verification? Reach our official team via email below.',
      supportBugLabel: 'Support & Assistance Email',
      supportAdminLabel: 'Administration Email',
      socialTitle: 'Official Social Media & Channels',
      socialSubtitle:
        'Follow official updates, usage guides, and release announcements for SMessaging — Global Connection.',
    },
    modals: {
      closeLabel: 'Close',
      webTitle: 'Sign In to SMessaging Web',
      webDescBefore: 'You are about to open the official ',
      webDescAfter:
        ' web application. Sign in with your email and password or register as a new member.',
      httpsSafe: 'Secure HTTPS',
      webContinue: 'Continue to Web App',
      cancel: 'Cancel',
      apkTitle: 'Download SMessaging Android',
      apkMeta: 'Package ID: com.samuderakepri.messaging · v1.2 (Build 3)',
      apkGuideTitle: 'Quick Installation Guide:',
      apkStep1:
        '1. Download the official SMessaging v1.2 APK via direct download or the GitHub Release page.',
      apkStep2:
        '2. Sign in with your registered account to sync instantly with the Web app.',
      apkReleaseLink: 'Open GitHub Release v1.2 Page',
      apkUseWeb: 'Use Web Version Now',
      close: 'Close',
      helpTitle: 'SMessaging Help & Official Support',
      helpP1:
        'SMessaging — Official Real-Time Communication Platform by PT Media Samudera Kepri (v1.2 Build 3). Users can send feedback, issue reports, or registration inquiries directly to our official support team.',
      helpP2Before:
        'Once signed in to SMessaging Web or Android, you can also open ',
      helpP2Highlight: 'Profile & Settings → Help, Info & Legal',
      helpP2After: ' for user guides and the issue reporting form.',
      helpBetaContactLabel: 'Official Support & Administration Contacts:',
      helpOpenWeb: 'Open Web App',
      helpAck: 'Got It',
    },
  },
};

function getNowClock(lang: PublicLanguage): string {
  try {
    return new Date().toLocaleTimeString(lang === 'en' ? 'en-US' : 'id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return '08:32';
  }
}

export function LandingPage({ onEnterWebApp }: LandingPageProps) {
  const { language: ctxLanguage, setLanguage: setCtxLanguage } = useLanguage();
  const [language, setLanguage] = useState<PublicLanguage>(() =>
    ctxLanguage ?? readSavedPublicLanguage()
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveModalType>(null);
  const [activeLegalDoc, setActiveLegalDoc] = useState<LegalDocumentType | null>(
    () => resolveLegalDocumentFromLocation()
  );

  useRegisterBackOverlay(mobileMenuOpen, () => setMobileMenuOpen(false));
  useRegisterBackOverlay(Boolean(activeLegalDoc), () => closeLegalDocument());
  useRegisterBackOverlay(Boolean(activeModal), () => setActiveModal(null));

  const [hasCustomDemo, setHasCustomDemo] = useState(false);
  const [demoMessages, setDemoMessages] = useState<DemoChatMessage[]>(
    () => INITIAL_DEMO_MESSAGES_BY_LANG[ctxLanguage ?? readSavedPublicLanguage()]
  );
  const [demoInput, setDemoInput] = useState('');
  const [demoTyping, setDemoTyping] = useState(false);

  const demoListRef = useRef<HTMLDivElement | null>(null);
  const replyIndexRef = useRef(0);
  const demoTimersRef = useRef<number[]>([]);
  const pendingSectionRef = useRef<LandingSectionId | null>(null);

  useEffect(() => {
    setLanguage(ctxLanguage);
  }, [ctxLanguage]);

  const copy = LANDING_COPY[language];

  const handleChangeLanguage = (nextLang: PublicLanguage) => {
    setLanguage(nextLang);
    savePublicLanguage(nextLang);
    setCtxLanguage(nextLang);
    if (!hasCustomDemo) {
      setDemoMessages(INITIAL_DEMO_MESSAGES_BY_LANG[nextLang]);
    }
  };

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
    const syncFromUrl = () => {
      setActiveLegalDoc(resolveLegalDocumentFromLocation());
    };
    window.addEventListener('hashchange', syncFromUrl);
    window.addEventListener('popstate', syncFromUrl);
    return () => {
      window.removeEventListener('hashchange', syncFromUrl);
      window.removeEventListener('popstate', syncFromUrl);
    };
  }, []);

  useEffect(() => {
    if (!activeLegalDoc && pendingSectionRef.current) {
      const targetId = pendingSectionRef.current;
      pendingSectionRef.current = null;
      const timer = window.setTimeout(() => {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        }
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [activeLegalDoc]);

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

  const openLegalDocument = (type: LegalDocumentType) => {
    setMobileMenuOpen(false);
    setActiveModal(null);
    setActiveLegalDoc(type);
    try {
      const targetHash = LEGAL_DOCUMENTS[type].hash;
      if (window.location.hash !== targetHash) {
        window.history.pushState(null, '', targetHash);
      }
    } catch {
      // Abaikan jika history API tidak tersedia.
    }
  };

  const closeLegalDocument = () => {
    setActiveLegalDoc(null);
    try {
      if (
        window.location.hash === '#kebijakan-privasi' ||
        window.location.hash === '#ketentuan-layanan' ||
        window.location.pathname.includes('privacy-policy') ||
        window.location.pathname.includes('terms')
      ) {
        window.history.pushState(null, '', '/');
      }
    } catch {
      // Abaikan jika history API tidak tersedia.
    }
  };

  const handleNavigateHome = () => {
    setMobileMenuOpen(false);
    if (activeLegalDoc) {
      closeLegalDocument();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateSection = (sectionId: LandingSectionId) => {
    setMobileMenuOpen(false);
    if (activeLegalDoc) {
      pendingSectionRef.current = sectionId;
      closeLegalDocument();
      return;
    }
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleEnterWebFromLegal = () => {
    closeLegalDocument();
    onEnterWebApp();
  };

  const handleSendDemoMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const text = demoInput.trim();
    if (!text) return;

    const currentLang = language;
    const msgId = `demo-${Date.now()}`;
    const timeStr = getNowClock(currentLang);

    setHasCustomDemo(true);
    setDemoMessages((prev) => [
      ...prev,
      {
        id: msgId,
        senderName: LANDING_COPY[currentLang].demo.ownSender,
        initial: currentLang === 'en' ? 'Y' : 'A',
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
      const replies = DEMO_AUTO_REPLIES_BY_LANG[currentLang];
      const replyText = replies[replyIndexRef.current % replies.length];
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
          time: getNowClock(currentLang),
        },
      ]);
    }, 1350);

    demoTimersRef.current.push(t1, t2);
  };

  if (activeLegalDoc) {
    return (
      <LegalDocumentPage
        documentType={activeLegalDoc}
        language={language}
        onChangeLanguage={handleChangeLanguage}
        onChangeDocument={openLegalDocument}
        onBackToHome={closeLegalDocument}
        onEnterWebApp={handleEnterWebFromLegal}
        onNavigateSection={handleNavigateSection}
        onOpenApk={() => {
          closeLegalDocument();
          setActiveModal('apk');
        }}
        onOpenHelp={() => {
          closeLegalDocument();
          setActiveModal('help');
        }}
      />
    );
  }

  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden bg-[#F4FAFF] text-[#0A2540]">
      {/* Header Navigasi 3 Zona */}
      <header className="sticky top-0 z-40 w-full border-b border-sky-100/90 bg-[#F4FAFF]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:h-20 sm:px-6 lg:px-8">
          <a
            href="#beranda"
            className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap focus:outline-none"
          >
            <BrandMark size="md" />
            <BrandWordmark size="md" />
          </a>

          <nav
            aria-label={copy.nav.ariaLabel}
            className="hidden items-center gap-6 text-sm font-medium text-[#0A2540] lg:flex"
          >
            <a
              href="#fitur"
              className="whitespace-nowrap shrink-0 py-1.5 transition-colors hover:text-[#0369A1] hover:underline hover:underline-offset-4"
            >
              {copy.nav.features}
            </a>
            <a
              href="#keamanan"
              className="whitespace-nowrap shrink-0 py-1.5 transition-colors hover:text-[#0369A1] hover:underline hover:underline-offset-4"
            >
              {copy.nav.security}
            </a>
            <a
              href="#faq"
              className="whitespace-nowrap shrink-0 py-1.5 transition-colors hover:text-[#0369A1] hover:underline hover:underline-offset-4"
            >
              {copy.nav.faq}
            </a>
            <a
              href="#perangkat"
              className="whitespace-nowrap shrink-0 py-1.5 transition-colors hover:text-[#0369A1] hover:underline hover:underline-offset-4"
            >
              {copy.nav.devices}
            </a>
            <button
              type="button"
              onClick={() => openLegalDocument('privacy')}
              className="whitespace-nowrap shrink-0 py-1.5 transition-colors hover:text-[#0369A1] hover:underline hover:underline-offset-4"
            >
              {copy.nav.privacy}
            </button>
            <button
              type="button"
              onClick={() => openLegalDocument('terms')}
              className="whitespace-nowrap shrink-0 py-1.5 transition-colors hover:text-[#0369A1] hover:underline hover:underline-offset-4"
            >
              {copy.nav.terms}
            </button>
          </nav>

          <div className="hidden shrink-0 items-center sm:flex">
            <button
              type="button"
              onClick={() => setActiveModal('web')}
              className="btn-sk-primary inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold text-white whitespace-nowrap shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)]"
            >
              <span>{copy.nav.openWeb}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={
              mobileMenuOpen ? copy.nav.closeMenu : copy.nav.openMenu
            }
            aria-expanded={mobileMenuOpen}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-sky-100 bg-white text-[#0A2540] hover:bg-sky-50 focus:outline-none lg:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="border-b border-sky-100 bg-white px-4 pt-3 pb-6 shadow-xl lg:hidden">
            <nav className="mb-5 flex flex-col space-y-1 text-base font-medium text-[#0A2540]">
              <a
                href="#fitur"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 hover:bg-sky-50"
              >
                {copy.nav.features}
              </a>
              <a
                href="#keamanan"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 hover:bg-sky-50"
              >
                {copy.nav.security}
              </a>
              <a
                href="#faq"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 hover:bg-sky-50"
              >
                {copy.nav.faq}
              </a>
              <a
                href="#perangkat"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 hover:bg-sky-50"
              >
                {copy.nav.devicesMobile}
              </a>
              <button
                type="button"
                onClick={() => openLegalDocument('privacy')}
                className="rounded-xl px-3 py-2.5 text-left hover:bg-sky-50"
              >
                {copy.nav.privacy}
              </button>
              <button
                type="button"
                onClick={() => openLegalDocument('terms')}
                className="rounded-xl px-3 py-2.5 text-left hover:bg-sky-50"
              >
                {copy.nav.terms}
              </button>
            </nav>

            <div className="grid grid-cols-1 gap-3">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onEnterWebApp();
                }}
                className="btn-sk-primary flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-semibold text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)]"
              >
                <span>{copy.nav.openWeb}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <a
                href={SMESSAGING_ANDROID_APK_URL}
                download={SMESSAGING_ANDROID_APK_FILENAME}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-[#0A2540]/20 bg-[#F4FAFF] py-3 text-sm font-semibold text-[#0A2540]"
              >
                <Download
                  className="h-4 w-4 text-[#0369A1]"
                  aria-hidden="true"
                />
                <span>{copy.nav.downloadAndroid}</span>
              </a>
            </div>
          </div>
        )}
      </header>

      <main id="beranda">
        {/* Hero Utama */}
        <section className="px-4 pt-4 pb-12 sm:px-6 sm:pt-6 lg:px-8">
          <div className="bg-hero-gradient relative mx-auto max-w-7xl overflow-hidden rounded-3xl border border-sky-200/70 shadow-[0_20px_50px_-12px_rgba(10,37,64,0.08)]">
            <div className="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full bg-[#00BFFF]/15 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-sky-300/15 blur-3xl" />

            <div className="relative z-10 grid grid-cols-1 items-center gap-10 px-6 py-12 sm:px-12 sm:py-16 lg:grid-cols-12 lg:gap-10 lg:px-16 lg:py-20">
              <div className="space-y-6 text-left lg:col-span-6">
                <p className="text-xs font-semibold tracking-wide text-[#0369A1] sm:text-sm">
                  {copy.hero.eyebrow}
                </p>

                <h1 className="font-display max-w-xl text-3xl leading-[1.12] font-extrabold tracking-tight text-balance text-[#0A2540] sm:text-5xl lg:text-[52px]">
                  {copy.hero.titlePrefix}
                  <span className="bg-gradient-to-r from-[#0369A1] to-[#005F99] bg-clip-text text-transparent">
                    {copy.hero.titleHighlight}
                  </span>
                </h1>

                <p className="max-w-xl text-base leading-relaxed text-[#475569] sm:text-lg">
                  {copy.hero.description}
                </p>

                <div className="flex flex-col items-stretch gap-3.5 pt-2 sm:flex-row sm:flex-wrap sm:items-center">
                  <button
                    type="button"
                    onClick={onEnterWebApp}
                    className="btn-sk-primary flex min-h-[48px] items-center justify-center gap-2 rounded-full px-7 py-3.5 text-base font-semibold text-white whitespace-nowrap shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)]"
                  >
                    <span>{copy.hero.ctaWeb}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <a
                    href={SMESSAGING_ANDROID_APK_URL}
                    download={SMESSAGING_ANDROID_APK_FILENAME}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-sk-outline flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-[#0A2540]/20 bg-white px-7 py-3.5 text-base font-semibold text-[#0A2540] whitespace-nowrap shadow-sm hover:bg-sky-50"
                  >
                    <Smartphone
                      className="h-5 w-5 text-[#0369A1]"
                      aria-hidden="true"
                    />
                    <span>{copy.hero.ctaAndroid}</span>
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs font-semibold text-[#0369A1]">
                  <a
                    href={SMESSAGING_WEB_APP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:underline"
                  >
                    <span>{copy.hero.directWebLinkLabel}</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <a
                    href={SMESSAGING_ANDROID_RELEASE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:underline"
                  >
                    <span>{copy.hero.releaseLinkLabel}</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>

                <p className="pt-1 text-xs font-medium text-[#475569] sm:text-sm">
                  {copy.hero.metaSummary}
                </p>
              </div>

              {/* Demo Chat Interaktif */}
              <div className="relative lg:col-span-6">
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
                        <h2 className="text-sm font-semibold sm:text-base">
                          {copy.demo.groupTitle}
                        </h2>
                        <p className="text-xs text-sky-200">
                          {copy.demo.onlineStatus}
                        </p>
                      </div>
                    </div>
                    <span className="hidden text-xs font-medium text-sky-200 sm:inline-block">
                      {copy.demo.previewBadge}
                    </span>
                  </div>

                  <div
                    ref={demoListRef}
                    className="custom-scrollbar h-72 space-y-3.5 overflow-y-auto bg-[#F4FAFF]/70 p-4 sm:h-80 sm:p-5"
                  >
                    <p className="text-center text-[11px] font-medium text-[#475569]">
                      {copy.demo.securityNotice}
                    </p>

                    {demoMessages.map((msg) =>
                      msg.isOwn ? (
                        <div
                          key={msg.id}
                          className="ml-auto flex max-w-[85%] flex-col items-end"
                        >
                          <div className="rounded-2xl rounded-br-sm bg-gradient-to-br from-[#0077B6] to-[#005F99] p-3.5 text-white shadow-sm">
                            <p className="text-xs leading-relaxed sm:text-sm">
                              {msg.text}
                            </p>
                            <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-white tabular-nums">
                              <span>{msg.time}</span>
                              {msg.status === 'read' ? (
                                <CheckCheck
                                  className="h-3.5 w-3.5 text-white"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Check
                                  className="h-3.5 w-3.5 text-white"
                                  aria-hidden="true"
                                />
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
                            <p className="mb-0.5 text-[11px] font-bold text-[#0369A1]">
                              {msg.senderName}
                              {msg.senderLocation
                                ? ` · ${msg.senderLocation}`
                                : ''}
                            </p>
                            <p className="text-xs leading-relaxed text-[#0A2540] sm:text-sm">
                              {msg.text}
                            </p>
                            <span className="mt-1 block text-right text-[10px] text-[#475569] tabular-nums">
                              {msg.time}
                            </span>
                          </div>
                        </div>
                      )
                    )}
                  </div>

                  {demoTyping && (
                    <div className="flex items-center gap-2 border-t border-sky-100/60 bg-[#F4FAFF] px-5 py-1.5 text-xs text-[#475569]">
                      <div className="flex items-center gap-1 rounded-full border border-sky-100 bg-white px-2.5 py-1.5">
                        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[#0077B6]" />
                        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[#0077B6]" />
                        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[#0077B6]" />
                      </div>
                      <span>{copy.demo.typingLabel}</span>
                    </div>
                  )}

                  <form
                    onSubmit={handleSendDemoMessage}
                    className="flex items-center gap-2 border-t border-sky-100 bg-white p-3"
                  >
                    <label htmlFor="hero-demo-input" className="sr-only">
                      {copy.demo.inputLabel}
                    </label>
                    <input
                      id="hero-demo-input"
                      type="text"
                      value={demoInput}
                      onChange={(e) => setDemoInput(e.target.value)}
                      placeholder={copy.demo.inputPlaceholder}
                      autoComplete="off"
                      className="min-h-[42px] flex-1 rounded-full border border-sky-200/80 bg-[#F4FAFF] px-4 py-2 text-xs text-[#0A2540] placeholder:text-slate-600 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20 sm:text-sm"
                    />
                    <button
                      type="submit"
                      aria-label={copy.demo.sendAria}
                      className="btn-sk-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white shadow-sm"
                    >
                      <SendHorizontal className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Info Terkini / Release Notes Strip */}
        <section className="px-4 pb-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl rounded-3xl border border-sky-200/80 bg-white p-6 shadow-sm sm:p-8">
            <div className="mb-4 flex items-center justify-between">
              <span className="inline-flex items-center gap-2 rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-[#0369A1]">
                <span className="h-2 w-2 rounded-full bg-[#00BFFF]" />
                {language === 'en' ? 'Latest Release Updates' : 'Pembaruan Rilis Terbaru'}
              </span>
              <span className="font-mono text-xs font-semibold text-slate-500">v1.2 (Build 3)</span>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-sky-100 bg-[#F4FAFF] p-4.5">
                <p className="text-xs font-bold text-[#0369A1]">v1.2 (Build 3)</p>
                <h4 className="mt-1 text-sm font-bold text-[#0A2540]">
                  {language === 'en' ? 'Instant Activation & 1-to-1 E2EE' : 'Aktivasi Instan & E2EE 1-Lawan-1'}
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  {language === 'en'
                    ? 'Registrations are now instantly active without admin approval queues, featuring local end-to-end encryption (ECDH P-256 + AES-256-GCM) for maximum privacy.'
                    : 'Pendaftaran kini langsung aktif tanpa antrean approval admin, dengan enkripsi end-to-end lokal (ECDH P-256 + AES-256-GCM) untuk privasi maksimal.'}
                </p>
              </div>
              <div className="rounded-2xl border border-sky-100 bg-[#F4FAFF] p-4.5">
                <p className="text-xs font-bold text-[#0369A1]">
                  {language === 'en' ? 'Sync & Moderation' : 'Sinkronisasi & Moderasi'}
                </p>
                <h4 className="mt-1 text-sm font-bold text-[#0A2540]">
                  {language === 'en' ? 'Android Sync & Moderation Center' : 'Sinkronisasi Android & Pusat Moderasi'}
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  {language === 'en'
                    ? 'Refined real-time message sync, E.164 phone number contact search, and admin Security & Moderation Center for user protection.'
                    : 'Penyempurnaan sinkronisasi pesan real-time, pencarian nomor kontak E.164, serta Pusat Keamanan & Moderasi admin untuk perlindungan pengguna.'}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Bagian Ringkasan Jaringan Global */}
        <section className="px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="mx-auto max-w-5xl text-center">
            <div className="relative mb-6 flex items-center justify-center overflow-hidden py-4">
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
                <circle
                  cx="150"
                  cy="68"
                  r="15"
                  fill="#00BFFF"
                  fillOpacity="0.18"
                />
                <circle cx="400" cy="80" r="9" fill="#0A2540" />
                <circle
                  cx="400"
                  cy="80"
                  r="20"
                  fill="#00B4F0"
                  fillOpacity="0.22"
                />
                <circle cx="645" cy="92" r="7" fill="#00BFFF" />
                <circle
                  cx="645"
                  cy="92"
                  r="15"
                  fill="#00BFFF"
                  fillOpacity="0.18"
                />

                <g transform="translate(345, 18)">
                  <rect
                    x="0"
                    y="0"
                    width="112"
                    height="38"
                    rx="19"
                    fill="#0A2540"
                  />
                  <text
                    x="56"
                    y="23"
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="12"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                    fontWeight="600"
                  >
                    {copy.network.svgBadge}
                  </text>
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

            <h2 className="font-display mx-auto max-w-4xl text-2xl leading-[1.22] font-bold tracking-tight text-balance text-[#0A2540] sm:text-4xl lg:text-[40px]">
              {copy.network.heading}
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-[#52667A] sm:text-lg">
              {copy.network.description}
            </p>
          </div>
        </section>

        {/* Bagian Fitur & Keunggulan Utama */}
        <div id="fitur" className="space-y-6 sm:space-y-10">
          {/* 01. Obrolan & Tim */}
          <section className="px-4 py-10 sm:px-6 sm:py-16 lg:px-8">
            <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
              <div className="space-y-5 lg:col-span-5">
                <p className="text-xs font-bold tracking-wide text-[#0369A1]">
                  {copy.feature1.eyebrow}
                </p>
                <h3 className="font-display text-3xl leading-tight font-extrabold text-balance text-[#0A2540] sm:text-4xl">
                  {copy.feature1.title}
                </h3>
                <p className="text-base leading-relaxed text-[#475569] sm:text-lg">
                  {copy.feature1.descBefore}
                  <strong className="text-[#0A2540]">
                    {copy.feature1.descHighlight}
                  </strong>
                  {copy.feature1.descAfter}
                </p>
                <div className="pt-1">
                  <a
                    href="#perangkat"
                    className="inline-flex items-center gap-2 border-b-2 border-[#0369A1] pb-1 font-semibold text-[#0A2540] transition-colors hover:text-[#0369A1]"
                  >
                    <span>{copy.feature1.cta}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                </div>
              </div>

              <div className="lg:col-span-7">
                <div className="rounded-3xl border border-sky-100 bg-white p-6 shadow-[0_10px_30px_-5px_rgba(7,29,54,0.06)] sm:p-8">
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between rounded-2xl border border-sky-200/80 bg-[#F4FAFF] p-4">
                      <div className="flex items-center gap-3.5">
                        <div className="font-display flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0077B6] to-[#005F99] font-bold text-white">
                          TIM
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-[#0A2540] sm:text-base">
                            {copy.feature1.teamName}
                          </h4>
                          <p className="text-xs font-medium text-[#0369A1] sm:text-sm">
                            {copy.feature1.teamTyping}
                          </p>
                        </div>
                      </div>
                      <div className="text-right tabular-nums">
                        <span className="block text-xs font-semibold text-[#0369A1]">
                          {copy.feature1.justNow}
                        </span>
                        <span className="mt-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#006B9E] text-[11px] font-bold text-white">
                          3
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-4">
                      <div className="flex items-center gap-3.5">
                        <div className="font-display flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-100 font-bold text-[#0A2540]">
                          SA
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-[#0A2540] sm:text-base">
                            Siti Aminah
                          </h4>
                          <p className="max-w-[190px] truncate text-xs text-[#475569] sm:max-w-xs sm:text-sm">
                            {copy.feature1.sitiMsg}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-emerald-700">
                        {copy.feature1.online}
                      </span>
                    </div>

                    <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-4">
                      <div className="flex items-center gap-3.5">
                        <div className="font-display flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-100 font-bold text-[#475569]">
                          BH
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-[#0A2540] sm:text-base">
                            Budi Hartono
                          </h4>
                          <p className="max-w-[190px] truncate text-xs text-[#475569] sm:max-w-xs sm:text-sm">
                            {copy.feature1.budiMsg}
                          </p>
                        </div>
                      </div>
                      <div className="text-right tabular-nums">
                        <span className="block text-[11px] text-[#475569]">
                          {copy.feature1.lastSeen}
                        </span>
                        <span className="text-[11px] text-[#475569]">
                          08:15
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 02. Privasi & Keamanan Akun */}
          <section
            id="keamanan"
            className="bg-[#071D36] px-4 py-16 text-white sm:px-6 sm:py-24 lg:px-8"
          >
            <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-16">
              <div className="order-2 lg:order-1 lg:col-span-6">
                <div className="relative overflow-hidden rounded-3xl border border-sky-400/20 bg-[#0D2B4E] p-6 shadow-2xl sm:p-9">
                  <div className="mb-6 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#00BFFF]/40 bg-[#00BFFF]/20 text-[#00D2FF]">
                        <Lock className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <h4 className="font-display text-base font-bold text-white sm:text-lg">
                          {copy.feature2.cardTitle}
                        </h4>
                        <p className="text-xs text-sky-300">
                          {copy.feature2.cardSubtitle}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-emerald-300">
                      {copy.feature2.verifiedBadge}
                    </span>
                  </div>

                  <div className="space-y-4 rounded-2xl border border-sky-400/15 bg-[#071D36]/90 p-5">
                    <div className="flex items-center justify-between text-xs text-sky-200">
                      <span>{copy.feature2.flowLabel}</span>
                      <span className="font-mono text-[#00D2FF]">
                        {copy.feature2.httpsBadge}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2.5 text-center">
                      <div className="rounded-xl border border-[#00BFFF]/50 bg-[#0D2B4E] p-3">
                        <p className="text-xs font-bold text-white">
                          {copy.feature2.step1Title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-sky-200">
                          {copy.feature2.step1Desc}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#00BFFF]/50 bg-[#0D2B4E] p-3">
                        <p className="text-xs font-bold text-white">
                          {copy.feature2.step2Title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-sky-200">
                          {copy.feature2.step2Desc}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#00D2FF] bg-[#0D2B4E] p-3">
                        <p className="text-xs font-bold text-[#00D2FF]">
                          {copy.feature2.step3Title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-sky-200">
                          {copy.feature2.step3Desc}
                        </p>
                      </div>
                    </div>
                    <p className="pt-1 text-[11px] text-sky-200">
                      {copy.feature2.cardFooter}
                    </p>
                  </div>
                </div>
              </div>

              <div className="order-1 space-y-5 lg:order-2 lg:col-span-6">
                <p className="text-xs font-bold tracking-wide text-[#00D2FF]">
                  {copy.feature2.eyebrow}
                </p>
                <h3 className="font-display text-3xl leading-tight font-extrabold text-balance text-white sm:text-4xl lg:text-[42px]">
                  {copy.feature2.titlePrefix}
                  <span className="text-[#00D2FF]">
                    {copy.feature2.titleHighlight}
                  </span>
                </h3>
                <p className="text-base leading-relaxed text-sky-100 sm:text-lg">
                  {copy.feature2.description}
                </p>
                <ul className="space-y-2.5 pt-1 text-sm text-sky-200">
                  <li className="flex items-center gap-2.5">
                    <Check
                      className="h-5 w-5 shrink-0 text-[#00D2FF]"
                      aria-hidden="true"
                    />
                    <span>{copy.feature2.bullet1}</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check
                      className="h-5 w-5 shrink-0 text-[#00D2FF]"
                      aria-hidden="true"
                    />
                    <span>{copy.feature2.bullet2}</span>
                  </li>
                </ul>
              </div>
            </div>
          </section>

          {/* FAQ & Moderasi Section */}
          <section id="faq" className="px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
            <div className="mx-auto max-w-4xl">
              <div className="text-center mb-12">
                <p className="text-xs font-bold tracking-wide text-[#0369A1]">
                  {language === 'en' ? '03. FAQ & Security Transparency' : '03. Tanya Jawab & Transparansi Keamanan'}
                </p>
                <h3 className="font-display mt-2 text-3xl font-extrabold text-[#0A2540] sm:text-4xl">
                  {language === 'en' ? 'FAQ, Privacy & Moderation Center' : 'FAQ, Privasi & Pusat Moderasi'}
                </h3>
              </div>

              <div className="space-y-4">
                {[
                  {
                    qId: 'Apakah akun baru memerlukan persetujuan admin?',
                    aId: 'Tidak. Mulai v1.2 (Build 3), akun baru langsung aktif (status \'active\') setelah pendaftaran email & verifikasi, tanpa antrean approval manual.',
                    qEn: 'Do new accounts require admin approval?',
                    aEn: 'No. Starting v1.2 (Build 3), new accounts are instantly active upon registration and email validation, without manual approval queues.',
                  },
                  {
                    qId: 'Bagaimana cara kerja Enkripsi End-to-End (E2EE) 1-ke-1?',
                    aId: 'Obrolan privat 1-ke-1 dienkripsi langsung di perangkat Anda menggunakan standar kriptografi Web Crypto API (ECDH P-256 + AES-256-GCM). Kunci privat disimpan secara lokal di perangkat Anda (IndexedDB/localStorage) dan tidak pernah dikirim ke server. Admin tidak dapat membaca atau memulihkan isi pesan terenkripsi 1-ke-1 Anda.',
                    qEn: 'How does 1-to-1 End-to-End Encryption (E2EE) work?',
                    aEn: '1-to-1 private chats are encrypted directly on your device using Web Crypto API standards (ECDH P-256 + AES-256-GCM). Your private key remains securely on your local device (IndexedDB/localStorage) and is never transmitted to servers. Admins cannot read or recover your encrypted 1-to-1 messages.',
                  },
                  {
                    qId: 'Mengapa obrolan grup dan panggilan menggunakan HTTPS/WebRTC?',
                    aId: 'Obrolan grup dan panggilan suara/video menggunakan protokol pengiriman aman HTTPS/TLS serta DTLS-SRTP WebRTC terenkripsi dalam transit untuk memastikan latensi rendah dan koordinasi multi-anggota yang andal.',
                    qEn: 'Why do group chats and calls use HTTPS/WebRTC?',
                    aEn: 'Group chats and voice/video calls utilize secure HTTPS/TLS in transit and encrypted WebRTC DTLS-SRTP for low latency and reliable multi-member coordination.',
                  },
                  {
                    qId: 'Bagaimana sistem moderasi dan pelaporan spam bekerja?',
                    aId: 'Pusat Keamanan & Moderasi admin hanya menangani pelaporan spam, penyalahgunaan, atau akun yang melanggar ketentuan layanan (sesuai kepatuhan PSE Lingkup Privat NIB 9120508773813) tanpa mengakses isi chat privat E2EE. Pengguna juga dapat memblokir kontak kapan saja.',
                    qEn: 'How do moderation and spam reporting work?',
                    aEn: 'The admin Security & Moderation Center only processes reports for spam, abuse, or terms violations (in compliance with Private PSE NIB 9120508773813) without accessing private E2EE chat contents. Users can also block contacts anytime.',
                  },
                  {
                    qId: 'Tips notifikasi untuk pengguna Android (APK)?',
                    aId: 'Pastikan Anda memberikan izin notifikasi dan mengecualikan SMessaging dari penghemat baterai agresif (battery optimization) agar notifikasi pesan dan panggilan masuk tanpa jeda.',
                    qEn: 'Android notification and battery optimization tip?',
                    aEn: 'Please grant notification permissions and exclude SMessaging from aggressive battery optimization to ensure message and call notifications arrive without delay.',
                  },
                ].map((item, idx) => (
                  <div
                    key={idx}
                    className="overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-2xs"
                  >
                    <details className="group">
                      <summary className="flex cursor-pointer items-center justify-between gap-4 p-5 text-sm font-bold text-[#0A2540] hover:bg-sky-50/50 sm:text-base">
                        <span>{language === 'en' ? item.qEn : item.qId}</span>
                        <span className="shrink-0 transition-transform group-open:rotate-180">
                          ↓
                        </span>
                      </summary>
                      <div className="border-t border-sky-100/60 p-5 pt-4 text-xs leading-relaxed text-[#475569] sm:text-sm">
                        {language === 'en' ? item.aEn : item.aId}
                      </div>
                    </details>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 03. Sinkronisasi HP Android & Browser */}
          <section className="px-4 py-12 sm:px-6 sm:py-20 lg:px-8">
            <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
              <div className="space-y-5 lg:col-span-5">
                <p className="text-xs font-bold tracking-wide text-[#0369A1]">
                  {copy.feature3.eyebrow}
                </p>
                <h3 className="font-display text-3xl leading-tight font-extrabold text-balance text-[#0A2540] sm:text-4xl">
                  {copy.feature3.title}
                </h3>
                <p className="text-base leading-relaxed text-[#475569] sm:text-lg">
                  {copy.feature3.descPart1}
                  <span className="rounded border border-sky-200 bg-white px-2 py-0.5 font-mono text-xs text-[#0A2540] sm:text-sm">
                    com.samuderakepri.messaging
                  </span>
                  {language === 'en' ? ') with ' : ') dengan dukungan '}
                  <strong className="text-[#0A2540]">
                    {copy.feature3.descHighlight}
                  </strong>
                  {copy.feature3.descPart2}
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={onEnterWebApp}
                    className="inline-flex items-center gap-2 border-b-2 border-[#0369A1] pb-1 font-semibold text-[#0A2540] transition-colors hover:text-[#0369A1]"
                  >
                    <span>{copy.feature3.cta}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7">
                <div className="flex flex-col items-center justify-center gap-5 rounded-3xl border border-sky-100 bg-white p-6 shadow-[0_10px_30px_-5px_rgba(7,29,54,0.06)] sm:flex-row sm:p-8">
                  <div className="w-full rounded-2xl border border-sky-200/80 bg-white p-4 sm:w-3/5">
                    <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5 text-[11px] text-[#475569]">
                      <span className="font-semibold text-[#0A2540]">
                        {copy.feature3.browserLabel}
                      </span>
                      <span className="truncate font-mono">
                        app.smessaging.web.id
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      <div className="rounded-xl bg-[#F4FAFF] p-2.5 text-xs text-[#0A2540]">
                        {copy.feature3.msgIncoming}
                      </div>
                      <div className="ml-6 rounded-xl bg-gradient-to-br from-[#0077B6] to-[#005F99] p-2.5 text-xs text-white">
                        {copy.feature3.msgOutgoing}
                      </div>
                    </div>
                  </div>

                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0A2540] text-[#00D2FF]">
                    <ArrowRight className="h-5 w-5" aria-hidden="true" />
                  </div>

                  <div className="w-full rounded-2xl bg-[#0A2540] p-4 text-white sm:w-2/5">
                    <div className="mb-3 flex items-center justify-between text-[11px] text-sky-300">
                      <span>{copy.feature3.androidLabel}</span>
                      <span className="font-semibold text-emerald-300">
                        {copy.feature3.syncedBadge}
                      </span>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/10 p-3">
                      <p className="mb-1 text-[11px] font-bold text-white">
                        {copy.feature3.notifTitle}
                      </p>
                      <p className="text-[11px] leading-snug text-sky-100">
                        {copy.feature3.notifDesc}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 04. Pengelolaan Kontak & Grup */}
          <section className="px-4 py-12 sm:px-6 sm:py-20 lg:px-8">
            <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
              <div className="order-2 lg:order-1 lg:col-span-7">
                <div className="rounded-3xl border border-sky-100 bg-white p-6 shadow-[0_10px_30px_-5px_rgba(7,29,54,0.06)] sm:p-8">
                  <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-4">
                    <div>
                      <h4 className="font-display text-base font-bold text-[#0A2540] sm:text-lg">
                        {copy.feature4.cardTitle}
                      </h4>
                      <p className="text-xs text-[#475569]">
                        {copy.feature4.cardSubtitle}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#0369A1]">
                      {copy.feature4.tabLabel}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div className="flex items-start gap-3 rounded-2xl border border-sky-200/70 bg-[#F4FAFF] p-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#006B9E] text-sm font-bold text-white">
                        DW
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#0A2540]">
                          {copy.feature4.contact1Role}
                        </p>
                        <p className="text-xs font-medium text-[#0369A1]">
                          {copy.feature4.contact1Nick}
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-[#475569] tabular-nums">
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
                        <p className="text-xs font-medium text-[#0369A1]">
                          {copy.feature4.contact2Nick}
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-[#475569] tabular-nums">
                          +62 821-6900-4455
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="order-1 space-y-5 lg:order-2 lg:col-span-5">
                <p className="text-xs font-bold tracking-wide text-[#0369A1]">
                  {copy.feature4.eyebrow}
                </p>
                <h3 className="font-display text-3xl leading-tight font-extrabold text-balance text-[#0A2540] sm:text-4xl">
                  {copy.feature4.title}
                </h3>
                <p className="text-base leading-relaxed text-[#475569] sm:text-lg">
                  {copy.feature4.descPart1}
                  <strong className="text-[#0A2540]">
                    {copy.feature4.descHighlight}
                  </strong>
                  {copy.feature4.descPart2}
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Bagian Penggunaan di Perangkat */}
        <section id="perangkat" className="px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="mx-auto max-w-6xl">
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <p className="mb-2 text-xs font-bold tracking-wide text-[#0369A1]">
                {copy.devicesSection.eyebrow}
              </p>
              <h2 className="font-display text-3xl font-extrabold text-balance text-[#0A2540] sm:text-4xl">
                {copy.devicesSection.title}
              </h2>
              <p className="mt-3 text-base text-[#475569]">
                {copy.devicesSection.subtitle}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:gap-8">
              <div className="flex flex-col justify-between rounded-3xl border border-sky-100 bg-white p-8 shadow-[0_20px_50px_-12px_rgba(10,37,64,0.08)] transition-colors hover:border-[#00B4F0]/50 sm:p-10">
                <div>
                  <div className="mb-6 flex items-center justify-between gap-2">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-200 bg-sky-50 text-[#0369A1]">
                      <Smartphone className="h-7 w-7" aria-hidden="true" />
                    </div>
                    <span className="text-xs font-semibold text-emerald-700">
                      {copy.devicesSection.androidBadge}
                    </span>
                  </div>

                  <h3 className="font-display mb-2 text-2xl font-bold text-[#0A2540]">
                    {copy.devicesSection.androidTitle}
                  </h3>
                  <p className="mb-4 text-sm leading-relaxed text-[#475569]">
                    {copy.devicesSection.androidDescBefore}
                    <span className="rounded bg-[#F4FAFF] px-2 py-0.5 font-mono text-xs text-[#0A2540]">
                      com.samuderakepri.messaging
                    </span>
                    {copy.devicesSection.androidDescAfter}
                  </p>
                </div>

                <div className="space-y-2.5 pt-4">
                  <a
                    href={SMESSAGING_ANDROID_APK_URL}
                    download={SMESSAGING_ANDROID_APK_FILENAME}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-sk-primary flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)] sm:text-base"
                  >
                    <span>{copy.devicesSection.androidDownloadBtn}</span>
                    <Download className="h-4 w-4" aria-hidden="true" />
                  </a>
                  <a
                    href={SMESSAGING_ANDROID_RELEASE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-sky-200 bg-[#F4FAFF] px-5 py-2.5 text-xs font-semibold text-[#0A2540] transition-colors hover:border-[#00B4F0] hover:bg-sky-50 sm:text-sm"
                  >
                    <span>{copy.devicesSection.androidReleaseLink}</span>
                    <ExternalLink className="h-3.5 w-3.5 text-[#0369A1]" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setActiveModal('apk')}
                    className="w-full py-1 text-center text-xs font-semibold text-[#0369A1] hover:underline"
                  >
                    {copy.devicesSection.androidCta}
                  </button>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-3xl border border-sky-100 bg-white p-8 shadow-[0_20px_50px_-12px_rgba(10,37,64,0.08)] transition-colors hover:border-[#00B4F0]/50 sm:p-10">
                <div>
                  <div className="mb-6 flex items-center justify-between gap-2">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0A2540] text-[#00D2FF]">
                      <Globe className="h-7 w-7" aria-hidden="true" />
                    </div>
                    <span className="text-xs font-semibold text-[#0369A1]">
                      {copy.devicesSection.webBadge}
                    </span>
                  </div>

                  <h3 className="font-display mb-2 text-2xl font-bold text-[#0A2540]">
                    {copy.devicesSection.webTitle}
                  </h3>
                  <p className="mb-3 text-sm leading-relaxed text-[#475569]">
                    {copy.devicesSection.webDescBefore}
                    <a
                      href={SMESSAGING_WEB_APP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded bg-[#F4FAFF] px-2 py-0.5 font-mono text-xs text-[#0369A1] hover:underline"
                    >
                      {SMESSAGING_WEB_APP_URL}
                    </a>
                    {copy.devicesSection.webDescAfter}
                  </p>
                  <p className="mb-4 text-xs text-[#475569]">
                    {language === 'en' ? 'Official portal: ' : 'Portal resmi: '}
                    <a
                      href={SMESSAGING_WEBSITE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono font-semibold text-[#0A2540] hover:text-[#0369A1] hover:underline"
                    >
                      {SMESSAGING_WEBSITE_URL}
                    </a>
                  </p>
                </div>

                <div className="space-y-2.5 pt-4">
                  <button
                    type="button"
                    onClick={onEnterWebApp}
                    className="btn-sk-outline flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#0A2540] px-6 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-[#11365C] sm:text-base"
                  >
                    <span>{copy.devicesSection.webCta}</span>
                    <ArrowRight
                      className="h-4 w-4 text-[#00D2FF]"
                      aria-hidden="true"
                    />
                  </button>
                  <a
                    href={SMESSAGING_WEB_APP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-sky-200 bg-[#F4FAFF] px-5 py-2.5 text-xs font-semibold text-[#0A2540] transition-colors hover:border-[#00B4F0] hover:bg-sky-50 sm:text-sm"
                  >
                    <span>{copy.devicesSection.webExternalLink}</span>
                    <ExternalLink className="h-3.5 w-3.5 text-[#0369A1]" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bagian Tautan Resmi, Komunitas & Dukungan Layanan */}
        <section
          id="komunitas"
          className="border-t border-sky-100/90 bg-white/80 px-4 py-16 sm:px-6 sm:py-24 lg:px-8"
        >
          <div className="mx-auto max-w-6xl space-y-8">
            <div className="mx-auto max-w-3xl text-center">
              <p className="mb-2 text-xs font-bold tracking-wide text-[#0369A1]">
                {copy.communitySection.eyebrow}
              </p>
              <h2 className="font-display text-3xl font-extrabold text-balance text-[#0A2540] sm:text-4xl">
                {copy.communitySection.title}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#475569] sm:text-base">
                {copy.communitySection.betaNoteBefore}
                <strong className="text-[#0A2540]">
                  {copy.communitySection.betaNoteStrong}
                </strong>
                {copy.communitySection.betaNoteMiddle}
                <a
                  href={`mailto:${SMESSAGING_SUPPORT_EMAIL}`}
                  className="font-semibold text-[#0369A1] underline decoration-sky-300 underline-offset-2 hover:text-[#0A2540]"
                >
                  {SMESSAGING_SUPPORT_EMAIL}
                </a>
                {copy.communitySection.betaNoteAfter}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
              {/* Identitas, Status, Legalitas & Akses Utama */}
              <div className="flex flex-col justify-between rounded-3xl border border-sky-100 bg-white p-6 shadow-[0_14px_40px_-12px_rgba(10,37,64,0.06)] sm:p-8 lg:col-span-7">
                <div>
                  <h3 className="font-display text-xl font-bold text-[#0A2540] sm:text-2xl">
                    {copy.communitySection.identityTitle}
                  </h3>

                  <dl className="mt-5 divide-y divide-sky-100 text-sm">
                    <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3 sm:gap-4">
                      <dt className="font-medium text-[#475569]">
                        {copy.communitySection.labelProduct}
                      </dt>
                      <dd className="font-bold text-[#0A2540] sm:col-span-2">
                        SMessaging — Global Connection
                      </dd>
                    </div>
                    <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3 sm:gap-4">
                      <dt className="font-medium text-[#475569]">
                        {copy.communitySection.labelStatus}
                      </dt>
                      <dd className="font-semibold text-[#0369A1] sm:col-span-2">
                        {copy.communitySection.statusValue}
                      </dd>
                    </div>
                    <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3 sm:gap-4">
                      <dt className="font-medium text-[#475569]">
                        {copy.communitySection.labelOperator}
                      </dt>
                      <dd className="font-semibold text-[#0A2540] sm:col-span-2">
                        {SMESSAGING_OPERATOR_FULL}
                      </dd>
                    </div>
                    <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3 sm:gap-4">
                      <dt className="font-medium text-[#475569]">
                        {copy.communitySection.labelLegality}
                      </dt>
                      <dd className="font-mono text-xs leading-relaxed font-semibold text-[#0A2540] sm:col-span-2 sm:text-[13px]">
                        {copy.communitySection.legalityValue}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-6 space-y-3 border-t border-sky-100 pt-5">
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <a
                      href={SMESSAGING_WEB_APP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-sk-primary flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white whitespace-nowrap shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)]"
                    >
                      <span>{copy.communitySection.ctaOpenWebBeta}</span>
                      <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </a>
                    <a
                      href={SMESSAGING_ANDROID_APK_URL}
                      download={SMESSAGING_ANDROID_APK_FILENAME}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full border border-[#0A2540]/20 bg-[#F4FAFF] px-5 py-3 text-sm font-semibold text-[#0A2540] whitespace-nowrap transition-colors hover:border-[#00B4F0] hover:bg-sky-50"
                    >
                      <Download className="h-4 w-4 shrink-0 text-[#0369A1]" aria-hidden="true" />
                      <span>{copy.communitySection.ctaDownloadBetaRelease}</span>
                    </a>
                  </div>
                  <div className="text-center sm:text-left">
                    <a
                      href={SMESSAGING_ANDROID_APK_URL}
                      download={SMESSAGING_ANDROID_APK_FILENAME}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0369A1] hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{copy.communitySection.ctaDirectApk}</span>
                    </a>
                  </div>
                </div>
              </div>

              {/* Kontak & Dukungan Resmi */}
              <div className="flex flex-col justify-between rounded-3xl border border-sky-400/20 bg-[#071D36] p-6 text-white shadow-xl sm:p-8 lg:col-span-5">
                <div className="space-y-4">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[#00D2FF]/35 bg-[#0D2B4E] text-[#00D2FF]">
                    <Mail className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-xl font-bold text-white sm:text-2xl">
                    {copy.communitySection.supportTitle}
                  </h3>
                  <p className="text-sm leading-relaxed text-sky-100">
                    {copy.communitySection.supportDesc}
                  </p>
                </div>

                <div className="mt-6 space-y-3">
                  <a
                    href={`mailto:${SMESSAGING_SUPPORT_EMAIL}`}
                    className="block rounded-2xl border border-sky-400/20 bg-[#0D2B4E] p-4 transition-colors hover:border-[#00D2FF]"
                  >
                    <span className="block text-xs font-medium text-sky-300">
                      {copy.communitySection.supportBugLabel}
                    </span>
                    <span className="mt-1 block break-all font-mono text-sm font-bold text-white">
                      {SMESSAGING_SUPPORT_EMAIL}
                    </span>
                  </a>

                  <a
                    href={`mailto:${SMESSAGING_ADMIN_EMAIL}`}
                    className="block rounded-2xl border border-sky-400/20 bg-[#0D2B4E] p-4 transition-colors hover:border-[#00D2FF]"
                  >
                    <span className="block text-xs font-medium text-sky-300">
                      {copy.communitySection.supportAdminLabel}
                    </span>
                    <span className="mt-1 block break-all font-mono text-sm font-bold text-white">
                      {SMESSAGING_ADMIN_EMAIL}
                    </span>
                  </a>
                </div>
              </div>
            </div>

            {/* Media Sosial & Kanal Resmi */}
            <div className="rounded-3xl border border-sky-100 bg-white p-6 shadow-[0_14px_40px_-12px_rgba(10,37,64,0.06)] sm:p-8">
              <div className="mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#0A2540] sm:text-xl">
                    {copy.communitySection.socialTitle}
                  </h3>
                  <p className="mt-1 text-xs text-[#52667A] sm:text-sm">
                    {copy.communitySection.socialSubtitle}
                  </p>
                </div>
              </div>
              <SocialLinksBar language={language} variant="cards" />
            </div>
          </div>
        </section>
      </main>

      {/* Footer Gelap Konsisten #071D36 */}
      <SiteFooter
        language={language}
        onChangeLanguage={handleChangeLanguage}
        onNavigateHome={handleNavigateHome}
        onNavigateSection={handleNavigateSection}
        onOpenApk={() => setActiveModal('apk')}
        onOpenHelp={() => setActiveModal('help')}
        onOpenWebApp={onEnterWebApp}
        onOpenLegal={openLegalDocument}
      />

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
                aria-label={copy.modals.closeLabel}
                className="absolute top-5 right-5 flex h-9 w-9 items-center justify-center rounded-full bg-[#F4FAFF] text-[#0A2540] hover:bg-sky-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-100 text-[#0369A1]">
                <Globe className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="font-display mb-2 text-2xl font-bold text-[#0A2540]">
                {copy.modals.webTitle}
              </h3>
              <p className="mb-5 text-sm leading-relaxed text-[#475569]">
                {copy.modals.webDescBefore}
                <strong className="text-[#0A2540]">SMessaging</strong>
                {copy.modals.webDescAfter}
              </p>
              <div className="mb-6 space-y-2 rounded-2xl border border-sky-200/80 bg-[#F4FAFF] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <a
                    href="https://app.smessaging.web.id"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="truncate font-mono text-xs font-semibold text-[#0A2540] hover:text-[#0369A1] hover:underline"
                  >
                    https://app.smessaging.web.id
                  </a>
                  <span className="shrink-0 text-[11px] font-bold text-emerald-700">
                    {copy.modals.httpsSafe}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-sky-200/60 pt-2">
                  <span className="text-[11px] text-[#475569]">
                    {language === 'en' ? 'Official portal' : 'Portal resmi'}
                  </span>
                  <a
                    href="https://smessaging.web.id"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="truncate font-mono text-[11px] font-semibold text-[#0369A1] hover:underline"
                  >
                    https://smessaging.web.id
                  </a>
                </div>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    onEnterWebApp();
                  }}
                  className="btn-sk-primary flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)]"
                >
                  <span>{copy.modals.webContinue}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="min-h-[44px] rounded-full border border-slate-200 px-5 py-3 text-sm font-semibold text-[#475569] hover:bg-slate-50"
                >
                  {copy.modals.cancel}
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
                aria-label={copy.modals.closeLabel}
                className="absolute top-5 right-5 flex h-9 w-9 items-center justify-center rounded-full bg-[#F4FAFF] text-[#0A2540] hover:bg-sky-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
              <h3 className="font-display mb-1 text-2xl font-bold text-[#0A2540]">
                {copy.modals.apkTitle}
              </h3>
              <p className="mb-4 font-mono text-xs text-[#0369A1]">
                {copy.modals.apkMeta}
              </p>

              <div className="mb-5 flex flex-col items-center gap-4 rounded-2xl border border-sky-200/80 bg-[#F4FAFF] p-5 sm:flex-row">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-sky-200 bg-white p-2">
                  <BrandMark size="lg" />
                </div>
                <div className="space-y-1.5 text-xs text-[#475569]">
                  <p className="text-sm font-bold text-[#0A2540]">
                    {copy.modals.apkGuideTitle}
                  </p>
                  <p>{copy.modals.apkStep1}</p>
                  <p>{copy.modals.apkStep2}</p>
                </div>
              </div>

              <div className="flex flex-col gap-2.5">
                <a
                  href={SMESSAGING_ANDROID_APK_URL}
                  download={SMESSAGING_ANDROID_APK_FILENAME}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-sk-primary flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white shadow-[0_12px_30px_-6px_rgba(0,180,240,0.35)]"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {language === 'en'
                      ? `Download ${SMESSAGING_ANDROID_APK_FILENAME}`
                      : `Unduh ${SMESSAGING_ANDROID_APK_FILENAME}`}
                  </span>
                </a>
                <a
                  href={SMESSAGING_ANDROID_RELEASE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full border border-sky-200 bg-[#F4FAFF] px-5 py-2.5 text-xs font-semibold text-[#0A2540] hover:bg-sky-50"
                >
                  <span>{copy.modals.apkReleaseLink}</span>
                  <ExternalLink className="h-3.5 w-3.5 text-[#0369A1]" aria-hidden="true" />
                </a>
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal(null);
                      onEnterWebApp();
                    }}
                    className="flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full border border-[#0A2540]/20 bg-[#F4FAFF] px-5 py-2.5 text-xs font-semibold text-[#0A2540] hover:bg-sky-50"
                  >
                    <span>{copy.modals.apkUseWeb}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="min-h-[42px] rounded-full border border-slate-200 px-5 py-2.5 text-xs font-semibold text-[#475569] hover:bg-slate-50"
                  >
                    {copy.modals.close}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeModal === 'help' && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md rounded-3xl border border-sky-100 bg-white p-6 shadow-2xl sm:p-8"
            >
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label={copy.modals.closeLabel}
                className="absolute top-5 right-5 flex h-9 w-9 items-center justify-center rounded-full bg-[#F4FAFF] text-[#0A2540] hover:bg-sky-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="mb-3 flex items-center gap-2 text-[#0369A1]">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                <span className="text-xs font-bold">
                  SMessaging — Global Connection
                </span>
              </div>
              <h3 className="font-display mb-3 text-xl font-bold text-[#0A2540]">
                {copy.modals.helpTitle}
              </h3>
              <div className="mb-5 space-y-2.5 text-sm leading-relaxed text-[#475569]">
                <p>{copy.modals.helpP1}</p>
                <p>
                  {copy.modals.helpP2Before}
                  <strong className="text-[#0A2540]">
                    {copy.modals.helpP2Highlight}
                  </strong>
                  {copy.modals.helpP2After}
                </p>
              </div>
              <div className="mb-6 space-y-1.5 rounded-2xl border border-sky-200/80 bg-[#F4FAFF] p-3.5 text-xs">
                <p className="font-semibold text-[#0A2540]">
                  {copy.modals.helpBetaContactLabel}
                </p>
                <p>
                  <a
                    href={`mailto:${SMESSAGING_SUPPORT_EMAIL}`}
                    className="font-mono font-semibold text-[#0369A1] hover:underline"
                  >
                    {SMESSAGING_SUPPORT_EMAIL}
                  </a>
                </p>
                <p>
                  <a
                    href={`mailto:${SMESSAGING_ADMIN_EMAIL}`}
                    className="font-mono font-semibold text-[#0A2540] hover:text-[#0369A1] hover:underline"
                  >
                    {SMESSAGING_ADMIN_EMAIL}
                  </a>
                </p>
              </div>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    onEnterWebApp();
                  }}
                  className="btn-sk-primary flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white"
                >
                  <span>{copy.modals.helpOpenWeb}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="min-h-[44px] rounded-full border border-slate-200 px-5 py-2.5 text-sm font-semibold text-[#52667A] hover:bg-slate-50"
                >
                  {copy.modals.helpAck}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

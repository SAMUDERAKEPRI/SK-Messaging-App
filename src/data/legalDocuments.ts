export type LegalDocumentType = 'privacy' | 'terms';
export type PublicLanguage = 'id' | 'en';

export interface LegalDocumentSection {
  id: string;
  number: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalDocumentData {
  type: LegalDocumentType;
  slug: string;
  hash: string;
  title: string;
  subtitle: string;
  lastUpdated: string;
  publisher: string;
  intro: string;
  sections: LegalDocumentSection[];
}

import {
  getStoredUiLanguage,
  setStoredUiLanguage,
} from '../i18n/translations';

export function readSavedPublicLanguage(): PublicLanguage {
  return getStoredUiLanguage();
}

export function savePublicLanguage(lang: PublicLanguage): void {
  setStoredUiLanguage(lang);
}

export const LEGAL_DOCUMENTS_BY_LANG: Record<
  PublicLanguage,
  Record<LegalDocumentType, LegalDocumentData>
> = {
  id: {
    privacy: {
      type: 'privacy',
      slug: '/privacy-policy',
      hash: '#kebijakan-privasi',
      title: 'Kebijakan Privasi SMessaging',
      subtitle: 'SMessaging — Global Connection',
      lastUpdated: '29 November 2026',
      publisher: 'PT Media Samudera Kepri',
      intro:
        'Kebijakan Privasi ini menjelaskan bagaimana SMessaging (aplikasi Android com.samuderakepri.messaging, portal resmi https://smessaging.web.id, dan aplikasi web https://app.smessaging.web.id / https://com-samuderakepri.web.app) mengumpulkan, menggunakan, menyimpan, dan melindungi data akun serta aktivitas komunikasi Anda.',
      sections: [
        {
          id: 'privasi-01',
          number: '01',
          title: 'Informasi yang Kami Kumpulkan',
          paragraphs: [
            'Untuk menyediakan layanan komunikasi real-time yang terverifikasi, SMessaging hanya memproses data yang diperlukan saat Anda mendaftar dan menggunakan aplikasi.',
          ],
          bullets: [
            'Identitas akun: nama tampilan, alamat email, nomor telepon internasional, foto profil opsional, serta bio singkat yang Anda isi.',
            'Daftar kontak & nama panggilan: catatan kontak pribadi dan label nama panggilan lokal yang Anda simpan untuk mempermudah pencarian kontak.',
            'Konten percakapan & media: pesan teks, balasan kutipan, reaksi emoji, serta lampiran gambar yang Anda kirim di obrolan privat maupun grup.',
            'Data teknis & pensinyalan panggilan: status kehadiran online/terakhir dilihat, penanda antrean pesan offline, serta metadata sesi panggilan suara/video WebRTC.',
          ],
        },
        {
          id: 'privasi-02',
          number: '02',
          title: 'Cara Kami Menggunakan Informasi',
          paragraphs: [
            'Seluruh data digunakan secara terbatas untuk mengoperasikan fitur inti komunikasi SMessaging dan menjaga keamanan ekosistem pengguna.',
          ],
          bullets: [
            'Mengautentikasi identitas akun secara langsung dan menyediakan aktivasi instan untuk pengguna baru sesuai kebijakan layanan.',
            'Mengirimkan dan menyinkronkan pesan, foto, daftar obrolan, serta grup secara real-time antara perangkat Android dan browser Web.',
            'Menghubungkan panggilan suara dan video secara aman serta menampilkan notifikasi pesan atau panggilan masuk.',
            'Menangani laporan masukan dan kendala teknis yang secara sadar Anda kirim atau salin melalui menu Bantuan & Masukan.',
          ],
        },
        {
          id: 'privasi-03',
          number: '03',
          title: 'Privasi Kontak, Nama Panggilan & Bagikan Pesan',
          paragraphs: [
            'Perubahan nama panggilan kontak yang Anda buat hanya berlaku untuk tampilan daftar kontak dan obrolan pribadi Anda sendiri. Pengubahan atau penghapusan kontak di akun Anda tidak mengubah nama profil asli milik pengguna lain.',
            'Saat Anda menggunakan fitur Bagikan pada suatu pesan untuk meneruskan ke obrolan lain di SMessaging atau keluar aplikasi (melalui Web Share API maupun salin papan klip), isi pesan hanya dibagikan ke tujuan yang secara langsung Anda pilih.',
          ],
        },
        {
          id: 'privasi-04',
          number: '04',
          title: 'Keamanan Data, Enkripsi End-to-End & Penyimpanan Perangkat',
          paragraphs: [
            'Pesan teks pribadi 1-ke-1 antara dua pengguna yang mendukung enkripsi dienkripsi langsung di perangkat pengirim menggunakan pertukaran kunci ECDH P-256 dan AES-256-GCM sebelum dikirim ke basis data. Kunci privat hanya disimpan secara lokal di perangkat Anda dan tidak pernah diunggah ke server, sehingga pengelola maupun Admin tidak dapat membaca isi pesan terenkripsi.',
            'Seluruh lalu lintas antara aplikasi Web, Android, layanan autentikasi, dan basis data real-time dikirim melalui jalur HTTPS/TLS yang aman, sementara panggilan suara dan video WebRTC dilindungi enkripsi media DTLS-SRTP. SMessaging juga menyimpan cache percakapan dan preferensi lokal di perangkat.',
          ],
        },
        {
          id: 'privasi-05',
          number: '05',
          title: 'Hak & Kendali Pengguna',
          paragraphs: [
            'Anda memegang kendali penuh atas preferensi privasi dan informasi profil akun Anda di dalam aplikasi.',
          ],
          bullets: [
            'Memperbarui nama tampilan dan bio singkat kapan saja melalui menu Profil & Pengaturan.',
            'Mengatur visibilitas status online/terakhir dilihat, notifikasi & suara, serta mode hemat data.',
            'Menghapus pesan, mengedit atau menghapus kontak pribadi, serta menghapus grup (bagi pembuat grup atau Admin aktif).',
            'Menyegarkan cache lokal perangkat tanpa keluar akun, atau keluar akun untuk mengakhiri sesi di perangkat.',
          ],
        },
        {
          id: 'privasi-06',
          number: '06',
          title: 'Kontak Pengelola & Pembaruan Kebijakan',
          paragraphs: [
            'Kebijakan Privasi ini dapat diperbarui sewaktu-waktu seiring penyempurnaan fitur atau penyesuaian regulasi. Tanggal pembaruan terbaru selalu dicantumkan pada bagian atas dokumen ini.',
            'Untuk pertanyaan terkait privasi atau permintaan bantuan akun, hubungi tim pengelola PT Media Samudera Kepri melalui situs resmi https://www.samuderakepri.co.id/ atau kanal dukungan di https://com-samuderakepri.web.app.',
          ],
        },
      ],
    },
    terms: {
      type: 'terms',
      slug: '/terms-of-service',
      hash: '#ketentuan-layanan',
      title: 'Ketentuan Layanan SMessaging',
      subtitle: 'SMessaging — Global Connection',
      lastUpdated: '29 November 2026',
      publisher: 'PT Media Samudera Kepri',
      intro:
        'Ketentuan Layanan ini mengatur penggunaan platform komunikasi SMessaging pada situs resmi (https://smessaging.web.id), aplikasi Web (https://app.smessaging.web.id / https://com-samuderakepri.web.app), dan aplikasi Android (com.samuderakepri.messaging) yang dikelola oleh PT Media Samudera Kepri.',
      sections: [
        {
          id: 'ketentuan-01',
          number: '01',
          title: 'Penerimaan Ketentuan',
          paragraphs: [
            'Dengan membuat akun, masuk ke aplikasi, atau menggunakan layanan SMessaging di Web maupun perangkat Android, Anda menyatakan telah membaca, memahami, dan menyetujui untuk terikat pada Ketentuan Layanan ini serta Kebijakan Privasi SMessaging.',
          ],
        },
        {
          id: 'ketentuan-02',
          number: '02',
          title: 'Pendaftaran, Verifikasi & Status Akun',
          paragraphs: [
            'Setiap pengguna wajib memberikan informasi pendaftaran yang benar dan menjaga kerahasiaan kata sandi maupun sesi perangkat masing-masing.',
          ],
          bullets: [
            'Akun baru yang memenuhi syarat pendaftaran diaktifkan secara instan (active), kecuali pendaftaran ditutup sementara oleh pengelola untuk pencegahan spam.',
            'Pengelola berhak menonaktifkan atau menangguhkan akun (suspended) apabila ditemukan pelanggaran keamanan, penyalahgunaan akses, spam, atau identitas palsu.',
            'Pengguna bertanggung jawab penuh atas seluruh aktivitas pesan dan panggilan yang dilakukan melalui akun miliknya.',
          ],
        },
        {
          id: 'ketentuan-03',
          number: '03',
          title: 'Etika Komunikasi, Grup & Berbagi Konten',
          paragraphs: [
            'SMessaging ditujukan untuk komunikasi privat, koordinasi tim, dan komunitas secara aman dan produktif.',
          ],
          bullets: [
            'Dilarang mengirim konten melanggar hukum Republik Indonesia, ujaran kebencian, spam massal, penipuan, atau berkas berbahaya.',
            'Pengelolaan nama grup dapat dilakukan oleh anggota grup sesuai ketentuan, sedangkan penghapusan grup permanen hanya dapat dilakukan oleh pembuat grup atau Admin yang berstatus aktif.',
            'Pengguna wajib menghormati hak privasi penerima saat meneruskan atau membagikan pesan ke ruang obrolan lain maupun keluar aplikasi.',
          ],
        },
        {
          id: 'ketentuan-04',
          number: '04',
          title: 'Panggilan Suara, Video & Ketersediaan Layanan',
          paragraphs: [
            'Fitur panggilan suara dan video memerlukan koneksi internet yang memadai serta persetujuan izin mikrofon, kamera, dan notifikasi pada perangkat Anda.',
            'Kami berupaya menjaga keandalan layanan secara berkelanjutan, namun pengelola dapat melakukan pemeliharaan sistem terjadwal untuk pembaruan keamanan maupun peningkatan performa.',
          ],
        },
        {
          id: 'ketentuan-05',
          number: '05',
          title: 'Kekayaan Intelektual & Lisensi Open-Source',
          paragraphs: [
            'Nama SMessaging, identitas visual Global Connection, serta materi merek terkait merupakan milik PT Media Samudera Kepri dan dilindungi oleh ketentuan hak kekayaan intelektual yang berlaku.',
            'Aplikasi ini juga memanfaatkan komponen perangkat lunak open-source pihak ketiga sesuai lisensi masing-masing yang tercantum pada halaman Info Aplikasi > Lisensi.',
          ],
        },
        {
          id: 'ketentuan-06',
          number: '06',
          title: 'Perubahan Ketentuan & Hukum yang Berlaku',
          paragraphs: [
            'PT Media Samudera Kepri dapat memperbarui Ketentuan Layanan ini sewaktu-waktu sesuai kebutuhan operasional dan peraturan perundang-undangan. Penggunaan berkelanjutan atas layanan setelah pembaruan dianggap sebagai persetujuan Anda terhadap ketentuan terbaru.',
            'Ketentuan Layanan ini tunduk pada dan ditafsirkan berdasarkan hukum yang berlaku di Negara Kesatuan Republik Indonesia.',
          ],
        },
      ],
    },
  },
  en: {
    privacy: {
      type: 'privacy',
      slug: '/privacy-policy',
      hash: '#kebijakan-privasi',
      title: 'SMessaging Privacy Policy',
      subtitle: 'SMessaging — Global Connection',
      lastUpdated: 'November 29, 2026',
      publisher: 'PT Media Samudera Kepri',
      intro:
        'This Privacy Policy explains how SMessaging (Android application com.samuderakepri.messaging, official portal https://smessaging.web.id, and web app https://app.smessaging.web.id / https://com-samuderakepri.web.app) collects, uses, stores, and protects your account data and communication activity.',
      sections: [
        {
          id: 'privasi-01',
          number: '01',
          title: 'Information We Collect',
          paragraphs: [
            'To deliver verified real-time communication services, SMessaging only processes data required when you register and use the application.',
          ],
          bullets: [
            'Account identity: display name, email address, international phone number, optional profile photo, and short bio you provide.',
            'Contacts & nicknames: personal contact records and local nickname labels you save to make finding contacts easier.',
            'Conversation content & media: text messages, quote replies, emoji reactions, and image attachments you send in private or group chats.',
            'Technical & call signaling data: online/last-seen presence status, offline message queue markers, and WebRTC voice/video call session metadata.',
          ],
        },
        {
          id: 'privasi-02',
          number: '02',
          title: 'How We Use Information',
          paragraphs: [
            'All data is used strictly to operate SMessaging core communication features and maintain a safe user ecosystem.',
          ],
          bullets: [
            'Authenticating user accounts directly and providing instant activation for eligible new registrations.',
            'Delivering and synchronizing messages, photos, chat lists, and groups in real time between Android devices and Web browsers.',
            'Connecting voice and video calls securely and displaying incoming message or call notifications.',
            'Handling feedback and technical issue reports that you intentionally submit or copy via the Help & Feedback menu.',
          ],
        },
        {
          id: 'privasi-03',
          number: '03',
          title: 'Contact Privacy, Nicknames & Message Sharing',
          paragraphs: [
            'Custom contact nicknames you create apply only to your own contact list and private chat view. Editing or deleting a contact in your account does not alter another user’s original profile name.',
            'When you use the Share action on a message to forward it to another SMessaging chat or outside the app (via Web Share API or clipboard copy), the message content is shared only with the destination you explicitly choose.',
          ],
        },
        {
          id: 'privasi-04',
          number: '04',
          title: 'Data Security, End-to-End Encryption & Device Storage',
          paragraphs: [
            '1-to-1 private text messages between supported users are encrypted directly on the sender’s device using ECDH P-256 key exchange and AES-256-GCM before being transmitted to the database. Private keys are stored locally on your device only and are never uploaded to servers, meaning Admins cannot read encrypted message contents.',
            'All traffic between the Web app, Android app, authentication service, and real-time database travels over HTTPS/TLS, while WebRTC voice and video calls use DTLS-SRTP media encryption. SMessaging also stores local preferences and message caches on your device.',
          ],
        },
        {
          id: 'privasi-05',
          number: '05',
          title: 'Your Rights & Controls',
          paragraphs: [
            'You retain full control over your privacy preferences and account profile information inside the app.',
          ],
          bullets: [
            'Update your display name and short bio anytime via the Profile & Settings menu.',
            'Manage online/last-seen visibility, notifications & sounds, and data saver mode.',
            'Delete messages, edit or remove personal contacts, and delete groups (for group creators or active Admins).',
            'Refresh local device cache without signing out, or sign out to end your session on the device.',
          ],
        },
        {
          id: 'privasi-06',
          number: '06',
          title: 'Administrator Contact & Policy Updates',
          paragraphs: [
            'This Privacy Policy may be updated from time to time alongside feature improvements or regulatory adjustments. The latest update date is always shown at the top of this document.',
            'For privacy inquiries or account assistance, contact PT Media Samudera Kepri via our official website at https://www.samuderakepri.co.id/ or support portal at https://com-samuderakepri.web.app.',
          ],
        },
      ],
    },
    terms: {
      type: 'terms',
      slug: '/terms-of-service',
      hash: '#ketentuan-layanan',
      title: 'SMessaging Terms of Service',
      subtitle: 'SMessaging — Global Connection',
      lastUpdated: 'November 29, 2026',
      publisher: 'PT Media Samudera Kepri',
      intro:
        'These Terms of Service govern your use of the SMessaging communication platform on our official portal (https://smessaging.web.id), Web app (https://app.smessaging.web.id / https://com-samuderakepri.web.app), and Android application (com.samuderakepri.messaging) operated by PT Media Samudera Kepri.',
      sections: [
        {
          id: 'ketentuan-01',
          number: '01',
          title: 'Acceptance of Terms',
          paragraphs: [
            'By creating an account, signing in, or using SMessaging services on the Web or Android devices, you acknowledge that you have read, understood, and agree to be bound by these Terms of Service and the SMessaging Privacy Policy.',
          ],
        },
        {
          id: 'ketentuan-02',
          number: '02',
          title: 'Registration, Verification & Account Status',
          paragraphs: [
            'Every user must provide accurate registration details and keep their password and device sessions confidential.',
          ],
          bullets: [
            'Eligible new accounts activate immediately (active) upon registration unless sign-ups are temporarily paused by administrators for anti-spam protection.',
            'Administrators reserve the right to disable or suspend accounts if security violations, spam, unauthorized access, or false identities are detected.',
            'Users are fully responsible for all messaging and calling activities carried out through their account.',
          ],
        },
        {
          id: 'ketentuan-03',
          number: '03',
          title: 'Communication Conduct, Groups & Content Sharing',
          paragraphs: [
            'SMessaging is designed for safe and productive private communication, team coordination, and community collaboration.',
          ],
          bullets: [
            'You may not send content that violates the laws of the Republic of Indonesia, hate speech, mass spam, fraud, or malicious files.',
            'Group names may be managed by group members according to workspace rules, while permanent group deletion is strictly restricted to the group creator or an active Admin.',
            'Users must respect recipient privacy rights when forwarding or sharing messages to other chats or external apps.',
          ],
        },
        {
          id: 'ketentuan-04',
          number: '04',
          title: 'Voice, Video Calls & Service Availability',
          paragraphs: [
            'Voice and video calling features require an adequate internet connection as well as microphone, camera, and notification permissions on your device.',
            'We strive to maintain continuous service reliability, though administrators may perform scheduled maintenance for security updates and performance enhancements.',
          ],
        },
        {
          id: 'ketentuan-05',
          number: '05',
          title: 'Intellectual Property & Open-Source Licenses',
          paragraphs: [
            'The SMessaging name, Global Connection visual identity, and related brand materials belong to PT Media Samudera Kepri and are protected under applicable intellectual property laws.',
            'This application also incorporates third-party open-source software components governed by their respective licenses listed in App Info > Licenses.',
          ],
        },
        {
          id: 'ketentuan-06',
          number: '06',
          title: 'Changes to Terms & Governing Law',
          paragraphs: [
            'PT Media Samudera Kepri may update these Terms of Service at any time to reflect operational needs and applicable regulations. Continued use of the service after updates constitutes acceptance of the revised terms.',
            'These Terms of Service are governed by and construed in accordance with the laws of the Republic of Indonesia.',
          ],
        },
      ],
    },
  },
};

export const LEGAL_DOCUMENTS: Record<LegalDocumentType, LegalDocumentData> =
  LEGAL_DOCUMENTS_BY_LANG.id;

export function getLegalDocument(
  type: LegalDocumentType,
  language: PublicLanguage = 'id'
): LegalDocumentData {
  return LEGAL_DOCUMENTS_BY_LANG[language][type];
}

export function resolveLegalDocumentFromLocation(): LegalDocumentType | null {
  if (typeof window === 'undefined') return null;
  try {
    const pathname = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();

    if (
      pathname.includes('privacy-policy') ||
      pathname.includes('kebijakan-privasi') ||
      hash === '#kebijakan-privasi' ||
      hash === '#privacy-policy'
    ) {
      return 'privacy';
    }

    if (
      pathname.includes('terms') ||
      pathname.includes('ketentuan-layanan') ||
      pathname.includes('syarat-layanan') ||
      hash === '#ketentuan-layanan' ||
      hash === '#syarat-layanan' ||
      hash === '#terms'
    ) {
      return 'terms';
    }
  } catch {
    // Abaikan jika window.location tidak tersedia.
  }
  return null;
}

/**
 * Ringkasan spesifikasi integrasi & deployment Firebase untuk aplikasi SMessaging
 * (Global Connection — Proyek com-samuderakepri).
 */

export interface RepoFileItem {
  path: string;
  purpose: string;
}

export interface ApiContractItem {
  methodOrEvent: string;
  target: string;
  summary: string;
}

export const SK_APP_FILES: RepoFileItem[] = [
  { path: 'src/lib/firebase.ts', purpose: 'Inisialisasi modular Firebase App, getAuth(app), dan getFirestore(app) dari import.meta.env.VITE_FIREBASE_*' },
  { path: 'src/services/authService.ts', purpose: 'Autentikasi Firebase Email/Kata Sandi & Google, pendaftaran Nomor Telepon (aktivasi instan role: member, status: active), & sinkronisasi kunci publik E2EE' },
  { path: 'src/services/e2eeService.ts', purpose: 'Enkripsi End-to-End 1-ke-1 berbasis Web Crypto API (ECDH P-256 + AES-256-GCM) dengan penyimpanan kunci privat lokal di perangkat' },
  { path: 'src/services/adminService.ts', purpose: 'Pusat Keamanan & Moderasi Admin (penangguhan akun, kontrol anti-spam registrasi, pemantauan adopsi E2EE, & settings/app_config)' },
  { path: 'src/services/firestoreChatService.ts', purpose: 'Query & listener real-time Cloud Firestore (onSnapshot, addDoc, orderBy, serverTimestamp) pada koleksi chats & subkoleksi messages' },
  { path: 'src/services/callService.ts', purpose: 'Persinyalan panggilan suara & video WebRTC real-time pada koleksi calls dan subkoleksi candidates' },
  { path: 'src/services/messageTransport.ts', purpose: 'FirestoreTransport real-time dengan enkripsi/dekripsi E2EE on-device & LocalSimulatedTransport untuk pratinjau lokal' },
  { path: 'src/App.tsx', purpose: 'Orkestrasi sesi Firebase Auth, listener percakapan real-time, antrean offline, dan UI responsif' },
  { path: 'src/storage/chatRepository.ts', purpose: 'Cache lokal (smessaging_chat_v1) dengan sanitasi, migrasi otomatis, dan fallback aman' },
  { path: 'src/utils/imageAttachment.ts', purpose: 'Validasi & kompresi lampiran gambar client-side (<= 480 KB)' },
];

export const SK_FIREBASE_FILES: RepoFileItem[] = [
  { path: 'firebase.json', purpose: 'Konfigurasi Firebase Hosting (public: dist, SPA rewrite -> /index.html) & Firestore rules/indexes' },
  { path: '.firebaserc', purpose: 'Pemetaan project default Firebase ("default": "com-samuderakepri")' },
  { path: 'firestore.rules', purpose: 'Aturan keamanan Cloud Firestore: akses obrolan khusus status active & pengelolaan role/config khusus admin' },
  { path: 'firestore.indexes.json', purpose: 'Indeks komposit Firestore untuk query chats (participantIds + lastMessageAt DESC)' },
  { path: 'firebase-blueprint.json', purpose: 'Cetak biru skema entitas User, AppConfig, Chat, ChatMessage, dan TypingStatus' },
  { path: '.env.example', purpose: 'Daftar variabel lingkungan VITE_FIREBASE_* untuk proyek com-samuderakepri' },
];

export const FIRESTORE_COLLECTIONS: ApiContractItem[] = [
  {
    methodOrEvent: 'COLLECTION',
    target: '/users/{uid}',
    summary: 'Profil anggota (uid, displayName, email, phoneNumber, role, status, online, lastSeen).',
  },
  {
    methodOrEvent: 'DOCUMENT',
    target: '/settings/app_config',
    summary: 'Pengaturan global Admin (allowRegistration, maintenanceMode, updatedAt).',
  },
  {
    methodOrEvent: 'COLLECTION',
    target: '/chats/{chatId}',
    summary: 'Metadata ruang obrolan privat/grup dengan participantIds dan lastMessageAt.',
  },
  {
    methodOrEvent: 'SUBCOL',
    target: '/chats/{chatId}/messages/{messageId}',
    summary: 'Pesan real-time dengan clientTempId, senderId, text, replyToId, attachment, reactions, createdAt.',
  },
  {
    methodOrEvent: 'SUBCOL',
    target: '/chats/{chatId}/typing/{uid}',
    summary: 'Status indikator sedang mengetik milik anggota ruang obrolan.',
  },
  {
    methodOrEvent: 'COLLECTION',
    target: '/calls/{callId}',
    summary: 'Persinyalan panggilan suara & video WebRTC (callerId, calleeId, callType, status, offer, answer).',
  },
  {
    methodOrEvent: 'SUBCOL',
    target: '/calls/{callId}/candidates/{candidateId}',
    summary: 'Pertukaran ICE candidate WebRTC antara pemanggil dan penerima.',
  },
];

export const DEPLOY_STEPS: ApiContractItem[] = [
  {
    methodOrEvent: 'STEP 1',
    target: '.env.local & VITE_FIREBASE_*',
    summary: 'Pastikan seluruh variabel VITE_FIREBASE_* proyek com-samuderakepri aktif di environment build.',
  },
  {
    methodOrEvent: 'STEP 2',
    target: '.firebaserc',
    summary: 'Proyek default telah diarahkan ke "com-samuderakepri".',
  },
  {
    methodOrEvent: 'STEP 3',
    target: 'npm run build',
    summary: 'Bangun bundel produksi Vite ke direktori dist/ tanpa error TypeScript.',
  },
  {
    methodOrEvent: 'STEP 4',
    target: 'firebase deploy',
    summary: 'Deploy Firebase Hosting (dist/), firestore.rules, dan firestore.indexes.json ke com-samuderakepri.',
  },
];

export function formatExportGuideMarkdown(): string {
  const lines: string[] = [
    '# Panduan Integrasi & Deploy Firebase — SMessaging (com-samuderakepri)',
    'SMessaging — Global Connection',
    '',
    '## 1. Berkas Aplikasi (Client React + Vite + TypeScript)',
    ...SK_APP_FILES.map((f) => `- ${f.path}: ${f.purpose}`),
    '',
    '## 2. Konfigurasi Firebase Hosting & Cloud Firestore',
    ...SK_FIREBASE_FILES.map((f) => `- ${f.path}: ${f.purpose}`),
    '',
    '## 3. Struktur Koleksi Cloud Firestore',
    ...FIRESTORE_COLLECTIONS.map((c) => `- ${c.methodOrEvent} ${c.target} — ${c.summary}`),
    '',
    '## 4. Langkah Build & Deploy',
    ...DEPLOY_STEPS.map((s) => `- ${s.methodOrEvent}: ${s.target} — ${s.summary}`),
  ];

  return lines.join('\n');
}

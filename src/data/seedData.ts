import type { ChatMessage, ChatThread } from '../types/messaging';

/**
 * Data awal deterministik aplikasi SK (Oleh PT Media Samudera Kepri)
 * untuk pengalaman siap pakai di mode simulasi lokal.
 * Setiap kali "Reset Data Awal" dijalankan, state kembali bersih ke daftar percakapan ini.
 */
export function createSeedData(now = Date.now()): {
  threads: ChatThread[];
  messages: ChatMessage[];
} {
  const m = 60_000;
  const h = 3_600_000;

  const threads: ChatThread[] = [
    {
      id: 'thread-tim-produk',
      type: 'group',
      title: 'Tim Produk SK',
      subtitle: 'PT Media Samudera Kepri · Koordinasi rilis & arsitektur',
      participantCount: 8,
      avatarColor: 'bg-[#0B4F8A] text-white',
      isOnline: true,
      isTyping: false,
      lastSeenLabel: '8 anggota aktif',
      unreadCount: 2,
      lastMessageAt: now - 4 * m,
      roleTag: 'grup-produk',
    },
    {
      id: 'thread-nadia',
      type: 'private',
      title: 'Nadia Kusuma',
      subtitle: 'Product Lead · Batam',
      avatarColor: 'bg-sky-700 text-white',
      isOnline: true,
      isTyping: false,
      lastSeenLabel: 'Online',
      unreadCount: 1,
      lastMessageAt: now - 16 * m,
      roleTag: 'nadia',
    },
    {
      id: 'thread-raka',
      type: 'private',
      title: 'Raka Pratama',
      subtitle: 'Backend & Realtime Engineer',
      avatarColor: 'bg-slate-700 text-white',
      isOnline: false,
      isTyping: false,
      lastSeenLabel: 'Terakhir dilihat 09.15',
      unreadCount: 0,
      lastMessageAt: now - 2 * h,
      roleTag: 'raka',
    },
    {
      id: 'thread-lapangan-kepri',
      type: 'group',
      title: 'Koordinasi Liputan Kepri',
      subtitle: 'Redaksi & kontributor Kepulauan Riau',
      participantCount: 14,
      avatarColor: 'bg-amber-700 text-white',
      isOnline: true,
      isTyping: false,
      lastSeenLabel: '14 anggota · 3 aktif',
      unreadCount: 0,
      lastMessageAt: now - 5 * h,
      roleTag: 'grup-lapangan',
    },
    {
      id: 'thread-siti',
      type: 'private',
      title: 'Siti Rahmawati',
      subtitle: 'Operasional · PT Media Samudera Kepri',
      avatarColor: 'bg-emerald-700 text-white',
      isOnline: false,
      isTyping: false,
      lastSeenLabel: 'Terakhir dilihat kemarin',
      unreadCount: 0,
      lastMessageAt: now - 26 * h,
      roleTag: 'siti',
    },
  ];

  const messages: ChatMessage[] = [
    {
      id: 'msg-tp-1',
      clientTempId: 'seed-tp-1',
      threadId: 'thread-tim-produk',
      senderId: 'contact-raka',
      senderName: 'Raka Pratama',
      text: 'Aturan keamanan Cloud Firestore (firestore.rules) dan indeks komposit threads sudah saya rapikan agar listener onSnapshot berjalan real-time.',
      timestamp: now - 42 * m,
      status: 'read',
    },
    {
      id: 'msg-tp-2',
      clientTempId: 'seed-tp-2',
      threadId: 'thread-tim-produk',
      senderId: 'contact-nadia',
      senderName: 'Nadia Kusuma',
      text: 'Mantap Raka! Pastikan juga clientTempId tetap disimpan supaya antrean offline tidak memunculkan pesan ganda saat kembali online.',
      timestamp: now - 18 * m,
      status: 'read',
      replyToId: 'msg-tp-1',
    },
    {
      id: 'msg-tp-3',
      clientTempId: 'seed-tp-3',
      threadId: 'thread-tim-produk',
      senderId: 'contact-dimas',
      senderName: 'Dimas Wijaya',
      text: 'Untuk tampilan ponsel di bawah 768px, transisi daftar ke ruang obrolan sudah mulus tanpa scroll horizontal.',
      timestamp: now - 7 * m,
      status: 'delivered',
    },
    {
      id: 'msg-tp-4',
      clientTempId: 'seed-tp-4',
      threadId: 'thread-tim-produk',
      senderId: 'contact-nadia',
      senderName: 'Nadia Kusuma',
      text: 'Siap, sore ini kita uji coba mode offline ke online bersama tim QA ya.',
      timestamp: now - 4 * m,
      status: 'delivered',
    },
    {
      id: 'msg-nadia-1',
      clientTempId: 'seed-nadia-1',
      threadId: 'thread-nadia',
      senderId: 'contact-nadia',
      senderName: 'Nadia Kusuma',
      text: 'Halo! Apakah login Google dan email di Firebase Authentication sudah aktif untuk tim redaksi?',
      timestamp: now - 16 * m,
      status: 'delivered',
    },
    {
      id: 'msg-raka-1',
      clientTempId: 'seed-raka-1',
      threadId: 'thread-raka',
      senderId: 'contact-raka',
      senderName: 'Raka Pratama',
      text: 'Kalau mau langsung deploy ke Firebase Hosting, cukup isi variabel VITE_FIREBASE_* di .env.local lalu jalankan npm run build dan firebase deploy.',
      timestamp: now - 2 * h - 10 * m,
      status: 'read',
    },
    {
      id: 'msg-raka-2',
      clientTempId: 'seed-raka-2',
      threadId: 'thread-raka',
      senderId: 'self-demo',
      senderName: 'Anda',
      text: 'Siap, struktur transport sudah menggunakan FirestoreTransport dengan onSnapshot dan addDoc.',
      timestamp: now - 2 * h,
      status: 'read',
      replyToId: 'msg-raka-1',
    },
    {
      id: 'msg-kepri-1',
      clientTempId: 'seed-kepri-1',
      threadId: 'thread-lapangan-kepri',
      senderId: 'contact-agus',
      senderName: 'Agus Mahendra',
      text: 'Rekap laporan lapangan dari Batam dan Tanjungpinang sudah masuk ke meja redaksi PT Media Samudera Kepri.',
      timestamp: now - 5 * h,
      status: 'read',
    },
    {
      id: 'msg-siti-1',
      clientTempId: 'seed-siti-1',
      threadId: 'thread-siti',
      senderId: 'contact-siti',
      senderName: 'Siti Rahmawati',
      text: 'Terima kasih, laporan kendala OTP pengguna email sudah ditandai selesai di tiket #418.',
      timestamp: now - 26 * h,
      status: 'read',
    },
  ];

  return { threads, messages };
}

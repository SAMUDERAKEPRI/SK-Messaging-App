import type { ChatMessage, ChatThread } from '../types/messaging';

/**
 * Data awal deterministik aplikasi SMessaging — Global Connection
 * untuk pengalaman siap pakai di mode pratinjau lokal.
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
      title: 'Tim Produk SMessaging',
      subtitle: 'SMessaging · Koordinasi rilis & layanan',
      participantCount: 8,
      avatarColor: 'bg-[#0A2540] text-white',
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
      avatarColor: 'bg-[#0099E5] text-white',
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
      subtitle: 'Realtime & Mobile Engineer',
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
      title: 'Komunitas Global SMessaging',
      subtitle: 'Anggota & koordinator wilayah',
      participantCount: 14,
      avatarColor: 'bg-sky-700 text-white',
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
      subtitle: 'Operasional · SMessaging',
      avatarColor: 'bg-cyan-700 text-white',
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
      text: 'Sinkronisasi ruang obrolan dan panggilan HD di SMessaging sudah diuji untuk jaringan seluler maupun Wi-Fi.',
      timestamp: now - 42 * m,
      status: 'read',
    },
    {
      id: 'msg-tp-2',
      clientTempId: 'seed-tp-2',
      threadId: 'thread-tim-produk',
      senderId: 'contact-nadia',
      senderName: 'Nadia Kusuma',
      text: 'Mantap Raka! Pastikan pesan yang ditulis saat sinyal lemah tetap tersimpan aman dan terkirim otomatis begitu koneksi pulih.',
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
      text: 'Tampilan baru SMessaging di ponsel dan desktop sudah seragam, ringan, dan nyaman dibaca.',
      timestamp: now - 7 * m,
      status: 'delivered',
    },
    {
      id: 'msg-tp-4',
      clientTempId: 'seed-tp-4',
      threadId: 'thread-tim-produk',
      senderId: 'contact-nadia',
      senderName: 'Nadia Kusuma',
      text: 'Siap, sore ini kita lanjutkan koordinasi bersama seluruh anggota tim di grup ini ya.',
      timestamp: now - 4 * m,
      status: 'delivered',
    },
    {
      id: 'msg-nadia-1',
      clientTempId: 'seed-nadia-1',
      threadId: 'thread-nadia',
      senderId: 'contact-nadia',
      senderName: 'Nadia Kusuma',
      text: 'Halo! Pendaftaran anggota baru di SMessaging sekarang sudah terhubung langsung dengan verifikasi pengelola.',
      timestamp: now - 16 * m,
      status: 'delivered',
    },
    {
      id: 'msg-raka-1',
      clientTempId: 'seed-raka-1',
      threadId: 'thread-raka',
      senderId: 'contact-raka',
      senderName: 'Raka Pratama',
      text: 'Selamat pagi, file laporan dan foto dokumentasi sudah saya kirim ke ruang koordinasi utama.',
      timestamp: now - 2 * h - 10 * m,
      status: 'read',
    },
    {
      id: 'msg-raka-2',
      clientTempId: 'seed-raka-2',
      threadId: 'thread-raka',
      senderId: 'self-demo',
      senderName: 'Anda',
      text: 'Siap, terima kasih Raka! Pesan dan lampirannya langsung masuk secara real-time.',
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
      text: 'Rekap pembaruan dari seluruh tim wilayah sudah masuk ke ruang koordinasi SMessaging.',
      timestamp: now - 5 * h,
      status: 'read',
    },
    {
      id: 'msg-siti-1',
      clientTempId: 'seed-siti-1',
      threadId: 'thread-siti',
      senderId: 'contact-siti',
      senderName: 'Siti Rahmawati',
      text: 'Terima kasih, aktivasi akun anggota baru di SMessaging sudah selesai diproses pagi ini.',
      timestamp: now - 26 * h,
      status: 'read',
    },
  ];

  return { threads, messages };
}

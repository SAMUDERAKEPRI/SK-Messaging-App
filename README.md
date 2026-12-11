# SMessaging — Platform Komunikasi Real-Time Resmi PT Media Samudera Kepri

**SMessaging — Privat, Cepat & Terhubung Global** (`v1.0.0`) adalah platform komunikasi real-time komersial resmi yang dikelola oleh **PT Media Samudera Kepri** (`com.samuderakepri.messaging`, `https://smessaging.web.id/`, dan `https://app.smessaging.web.id`).

## Fitur Utama

- **Pesan Instan & Obrolan Grup**: Percakapan privat dan grup real-time dengan balasan kutipan, reaksi emoji, indikator mengetik, status terkirim/dibaca, lampiran gambar terkompresi, serta berbagi pesan.
- **Panggilan Suara & Video HD**: Panggilan suara dan video WebRTC langsung antar anggota dengan dukungan audio routing native di Android.
- **Autentikasi & Persetujuan Anggota**: Pendaftaran dan login terverifikasi melalui Firebase Authentication dengan manajemen persetujuan Admin.
- **Lintas Platform Web, PWA & Android**: Sinkronisasi otomatis antara aplikasi Web (`https://app.smessaging.web.id`), Progressive Web App (PWA), dan aplikasi Android (`com.samuderakepri.messaging`).

## Arsitektur Proyek

- **Frontend Web & PWA (`src/`, `index.html`, `vite.config.ts`)**: Dibangun menggunakan React 19, TypeScript, Vite, dan Tailwind CSS.
  - `src/components/`: Antarmuka pengguna (`LandingPage`, `AuthGateScreen`, `ChatSidebar`, `ChatRoomView`, `MessageBubble`, `MessageComposer`, `CallOverlay`, `ProfileSettingsDrawer`, `AdminPanel`, `HelpAndAboutModals`).
  - `src/services/`: Integrasi Firebase Authentication, Cloud Firestore real-time (`onSnapshot`), pensinyalan panggilan WebRTC, dan notifikasi.
  - `src/storage/`: Penyimpanan cache lokal aman dan manajemen antrean offline.
- **Aplikasi Android (`android/`, `capacitor.config.ts`)**: Proyek Capacitor Android (`com.samuderakepri.messaging`, HTTPS penuh).

## Menjalankan & Memvalidasi Secara Lokal

```bash
npm install
npm run dev
```

### Validasi Tipe, Build & Pengujian

```bash
npm run lint
npm run build
npm test
```

### Build Aplikasi Android (Capacitor & Android Studio)

- Sinkronisasi aset web ke proyek Android:
  ```bash
  npm run cap:sync
  ```
- Buka proyek di Android Studio:
  ```bash
  npm run cap:open
  ```

## Penerbit Resmi

- **Perusahaan**: PT Media Samudera Kepri (Tanjungpinang, Kepulauan Riau)
- **Portal Resmi**: https://smessaging.web.id/
- **Aplikasi Web**: https://app.smessaging.web.id/
- **Dukungan Resmi**: `support@smessaging.web.id` · `admin@smessaging.web.id`

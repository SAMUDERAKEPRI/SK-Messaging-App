# SK

Aplikasi web komunikasi real-time berbahasa Indonesia **Oleh PT Media Samudera Kepri** dalam satu paket monorepo siap ekspor ke GitHub dan siap deploy ke server produksi (Google Cloud / VPS).

## Struktur Monorepo

- **Root (`src/`, `index.html`, `package.json`)**: Frontend SK berbasis React + Vite + TypeScript + Tailwind CSS.
  - `src/components/`: UI modular (`BrandLogo`, `SplashScreen`, `AuthGateScreen`, `ChatSidebar`, `ChatRoomView`, `MessageBubble`, `MessageComposer`, `NewDirectChatModal`, `NetworkStatusBar`, `ProfileSettingsDrawer`, `ServerRoadmapModal`, `ConfirmDialog`).
  - `src/services/`: `RemoteAuthService` / `AuthService`, `RemoteChatApi`, serta `LocalSimulatedTransport` dan `RemoteWsTransport`.
  - `src/storage/chatRepository.ts`: Persistensi lokal aman (`sk_chat_v3`).
- **`server/`**: Backend produksi Node.js + Express + WebSocket (`ws`) + PostgreSQL (`pg`).
  - `server/src/config/env.js`: Validasi variabel lingkungan wajib dan konfigurasi penyedia OTP.
  - `server/src/db/pool.js` & `server/src/db/schema.sql`: Pool PostgreSQL & skema tabel (`users`, `otp_challenges`, `threads`, `thread_members`, `messages`).
  - `server/src/middleware/auth.js` & `server/src/middleware/rateLimit.js`: Autentikasi Bearer JWT serta pembatas laju IP & aturan cooldown/kuota OTP per nomor HP (HTTP 429).
  - `server/src/services/otpSender.js`: Pengirim OTP terpisah (`dev` untuk log lokal, atau `webhook` / `sms_gateway` via HTTP POST Bearer timeout 8 detik).
  - `server/src/utils/threadUtils.js`: Format status kehadiran (`Online` / `Terakhir dilihat`) dan validasi payload grup.
  - `server/src/routes/auth.js`: `POST /v1/auth/otp/request`, `POST /v1/auth/otp/verify`, `PATCH /v1/auth/profile`.
  - `server/src/routes/threads.js`: `GET /v1/threads`, `POST /v1/threads/direct`, `POST /v1/threads/group`, `GET /v1/threads/:threadId/messages`.
  - `server/src/realtime/wsGateway.js`: WebSocket `/v1/realtime` (`message.send`, `message.new`, `message.ack`, `message.read`, `presence.typing`, `presence.update`).
  - `server/src/server.js` & `server/Dockerfile`: Server HTTP + WS (`GET /health`) siap kontainerisasi.

## 1. Menjalankan Secara Lokal di PC

### A. Menjalankan Frontend SK (Mode Simulasi Lokal)
```bash
cp .env.example .env.local
npm install
npm run dev
```

### B. Menjalankan Backend SK + PostgreSQL
1. Buat database PostgreSQL lalu jalankan skema:
   ```bash
   psql "$DATABASE_URL" -f server/src/db/schema.sql
   ```
2. Konfigurasi dan jalankan server:
   ```bash
   cd server
   cp .env.example .env
   npm install
   npm run dev
   ```
   Untuk pengujian lokal tanpa gateway SMS, set `OTP_PROVIDER=dev` dan `EXPOSE_DEV_OTP=true` pada `.env` lokal. Untuk produksi, pertahankan `EXPOSE_DEV_OTP=false` dan isi `OTP_PROVIDER=webhook` atau `sms_gateway` beserta `OTP_PROVIDER_URL` dan `OTP_PROVIDER_API_KEY`.
3. Untuk menguji koneksi penuh dari frontend ke server lokal, ubah `.env.local` di root:
   ```env
   VITE_API_BASE_URL="http://localhost:8080/v1"
   VITE_WS_BASE_URL="ws://localhost:8080/v1/realtime"
   VITE_CONNECTION_MODE="server_nyata"
   ```

## 2. Pengujian Logika Frontend & Server

```bash
npx --yes tsx --test src/utils/validation.test.ts src/utils/messagingLogic.test.ts src/config/exportGuide.test.ts src/services/authService.test.ts
node --test server/src/services/otpSender.test.js server/src/middleware/rateLimit.test.js server/src/utils/threadUtils.test.js
```

## 3. Push ke GitHub

Pastikan berkas `.env` dan `node_modules/` tidak ikut terunggah (sudah dilindungi oleh `.gitignore`):
```bash
git init
git add .
git commit -m "Pembaruan pengirim OTP & rate limiting pada monorepo SK oleh PT Media Samudera Kepri"
git branch -M main
git remote add origin https://github.com/<akun-anda>/<repo-sk>.git
git push -u origin main
```

## 4. Langkah Deploy Server & Database (Google Cloud / VPS)

1. **Siapkan PostgreSQL**: Gunakan Cloud SQL for PostgreSQL (Google Cloud) atau PostgreSQL terkelola / di VPS, lalu terapkan `server/src/db/schema.sql`.
2. **Deploy `server/`**:
   - **Google Cloud Run**: Bangun dari `server/Dockerfile`, lalu atur variabel lingkungan produksi (`NODE_ENV=production`, `DATABASE_URL`, `PGSSL=true`, `JWT_SECRET` minimal 32 karakter, `OTP_PROVIDER=sms_gateway`, `OTP_PROVIDER_URL`, `OTP_PROVIDER_API_KEY`, `OTP_COOLDOWN_SECONDS=60`, `OTP_MAX_PER_HOUR=5`, `EXPOSE_DEV_OTP=false`, `CORS_ORIGIN=https://app.domain-anda.co.id`).
   - **VPS (Ubuntu + PM2/Systemd + Nginx)**: Jalankan `npm install --omit=dev` di folder `server/`, aktifkan reverse proxy Nginx untuk HTTP dan upgrade WebSocket pada `/v1/realtime`, serta verifikasi `GET /health`.
3. **Deploy Frontend**: Jalankan `npm run build` di root dengan `VITE_API_BASE_URL`, `VITE_WS_BASE_URL`, dan `VITE_CONNECTION_MODE=server_nyata` mengarah ke domain produksi `https://` dan `wss://`.

## 5. Build Aplikasi Android (Capacitor & Android Studio)

- **Identitas Proyek Android**: `appId` `com.samuderakepri.messaging`, `appName` `SK Messaging`, terhubung ke `https://com-samuderakepri.web.app` (HTTPS penuh, *cleartext* nonaktif).
- **Sinkronisasi proyek setelah perubahan konfigurasi atau web**:
  ```bash
  npm run cap:sync
  ```
- **Buka proyek di Android Studio**:
  ```bash
  npm run cap:open
  ```
  *(Atau buka langsung folder `android/` lewat menu **File > Open** di Android Studio).*
- **Build APK / AAB**:
  1. Tunggu **Gradle Sync** selesai di Android Studio.
  2. Untuk uji coba cepat: **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
  3. Untuk rilis Google Play Store: **Build > Generate Signed Bundle / APK > Android App Bundle (AAB)** menggunakan keystore rilis resmi.


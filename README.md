# MyRuang
Aplikasi pantau & booking ruangan kosong Telkom University (tugas IMPAL).
Mahasiswa memakai aplikasi **mobile** (cari ruangan, status real-time, booking, check-in/out dengan QR, lapor, jadwal); admin memakai **web** (ruangan + QR, moderasi, akun, kalender, laporan pemanfaatan, audit log).

| Bagian | Folder | Menjalankan |
|---|---|---|
| Mobile (Flutter) | `mobile/` | `flutter pub get && flutter run` (API: `--dart-define=API_BASE_URL=http://<host>:3000`) |
| Backend (Node/TS, Fastify, Prisma) | `backend/` | `cp .env.example .env && npm i && npx prisma migrate deploy && npm run prisma:seed && npm run dev` |
| Admin (React) | `admin/` | `npm i && npm run dev` (http://localhost:5173) |
| Database (PostgreSQL 16) | `infra/` | `cp .env.example .env && docker compose up -d db` |
| E2E (Playwright, Chrome) | `e2e/` | `npm i && npm test` |
| Load test (504 koneksi WS) | `loadtest/` | `npm i && node ws500.mjs` |

## Menjalankan dari nol (hari H)
Prasyarat: Git, Docker Desktop, Node.js 20+, Flutter (untuk aplikasi mobile). Perintah di PowerShell.

```powershell
git clone https://github.com/vivaldi-rasyid/myruang.git
cd myruang

# 1) Database (PostgreSQL 16)
cd infra
copy .env.example .env          # POSTGRES_PASSWORD harus SAMA dengan yang ada di DATABASE_URL backend
docker compose up -d db

# 2) Backend  -> http://localhost:3000  (dokumentasi API: /docs)
cd ..\backend
copy .env.example .env          # sesuaikan password di DATABASE_URL (default "change_me" sudah cocok dengan infra/.env.example)
npm i
npx prisma migrate deploy
npm run prisma:seed             # data demo relatif terhadap waktu seed
npm run dev

# 3) Admin web (terminal baru)  -> http://localhost:5173
cd ..\admin
npm i
npm run dev
```

- **Akun admin:** `admin.demo@telkomuniversity.ac.id`; **mahasiswa:** `aulia.rahma@student.telkomuniversity.ac.id`. Kata sandi = `SEED_PASSWORD` di `backend/.env` (default dev: `MyRuang-Dev-2026!`).
- **Mobile (Android):** `cd mobile; flutter pub get; flutter run --dart-define=API_BASE_URL=http://<IP-laptop>:3000` (emulator: `http://10.0.2.2:3000`, bawaan). Untuk HP fisik, gunakan APK/`flutter run` mode **debug** dan izinkan port 3000 di firewall.
- Seed dijalankan ulang di hari H agar status/jadwal tampak "hari ini": `npx prisma migrate reset` (menghapus semua data dev) lalu `npm run prisma:seed`.
- Docker gagal start? Hapus `%LOCALAPPDATA%\docker-secrets-engine\engine.sock*` lalu mulai ulang Docker Desktop.
- Skrip demo per use case: [`docs/DEMO.md`](docs/DEMO.md).

## Dokumen
- **Demo:** [`docs/DEMO.md`](docs/DEMO.md) — persiapan, akun, skrip ±10 menit per use case, rencana cadangan.
- **SKPL & DPPL final:** [`docs/final/`](docs/final/) (`.md` dan `.docx`).
- **Progres, keputusan, bug:** [`PROJECT_PROGRESS.md`](PROJECT_PROGRESS.md); roadmap `docs/04_MASTER_ROADMAP.md`; RTM `docs/03_RTM.md`.
- **Desain:** Figma (lihat `docs/design/figma-index.md`), ERD `docs/design/erd.md`, konvensi API `docs/design/api-conventions.md`, kontrak mesin `docs/api/openapi.json`, logo `docs/design/logo/`.
- **Laporan pengujian:** `docs/test/` (unit, API/widget, E2E, NFR, paket SUS).

## Pengujian cepat
```powershell
cd backend; npm test            # 246 tes (butuh Postgres + migrasi + seed)
cd ..\admin; npx vitest run      # 78 tes
cd ..\mobile; flutter test       # 110 tes
cd ..\e2e; npm test              # 19 skenario E2E (use case UC1–UC10)
```

## Batasan yang diketahui
Push FCM dan Google Calendar belum diuji ke layanan nyata (butuh kredensial; tersedia adapter + mode tiruan); UI mobile belum diuji pada perangkat/emulator nyata; SUS belum diukur; TLS dipasang saat deployment. Rincian: laporan `docs/test/9.4-nfr-test-report.md`.

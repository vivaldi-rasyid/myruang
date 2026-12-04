Lanjutkan project MyRuang di D:\MyRuang_IMPAL_FINALE. Kamu melanjutkan sesi sebelumnya; jangan minta saya menjelaskan ulang konteks. Jawab saya dalam Bahasa Indonesia.

## LANGKAH PERTAMA (wajib, sebelum mengerjakan apa pun)
Baca berurutan:
1. PROJECT_PROGRESS.md — sumber kebenaran (status fase, keputusan, daftar "Belum teruji", catatan Unit 9.1–9.4 dan 10.1–10.2). Jika berbeda dengan ringkasan ini, ikuti file.
2. docs/DEMO.md (persiapan + skrip demo ±10 menit per use case) dan README.md.
3. docs/final/ (SKPL_MyRuang_final.md/.docx, DPPL_MyRuang_final.md/.docx) — dokumen final untuk dikumpulkan.
4. docs/test/ (laporan 9.1–9.4 + sus-kit.md) dan docs/03_RTM.md, docs/04_MASTER_ROADMAP.md (Fase 10).
5. Bila perlu kode/desain: backend/{src,tests,prisma}, admin/src, mobile/{lib,test,integration_real}, e2e/, loadtest/, docs/design/ (figma-index, erd, api-conventions, code-connect-map, logo/), docs/api/openapi.json.
Catatan: docs/source/*.txt berencoding Windows-1252 — hanya dibaca (iconv), jangan di-Edit/Write. File Word asli milik saya (D:\Kuliah\...\SKPL.docx/DPPL.docx) hasil konversi PDF — TIDAK dipakai sebagai template (saya memilih skip).

## Konteks project
MyRuang (sebelumnya "Tempat-In"): aplikasi pantau & booking ruangan kosong Telkom University — **tugas besar mata kuliah IMPAL (penilaian utama: use case UC1–UC10, SKPL/DPPL, demo)**; jangan over-engineer. Mahasiswa pakai app MOBILE (Flutter): cari, status real-time, crowdsourcing, booking, check-in/out QR, lapor, jadwal. Admin pakai WEB (React): ruangan+QR, moderasi, akun, kalender, laporan pemanfaatan, audit log. Tim: Salman Baihaqi, Muhammad Vivaldi Rasyid, Dzikra Langit Nandiasa. UI & pesan error berbahasa Indonesia.

## Teknologi (FINAL)
Flutter + Riverpod/go_router/Dio (mobile) · Node.js 20+ + TypeScript + Fastify 5 + Zod 4 + Prisma 6 (dipin; Prisma 7 sengaja dihindari) + Socket.IO (backend, prefix `/api/v1`) · PostgreSQL 16 (Docker Compose, `infra/`) · React 19 + Vite 8 + TS + Tailwind v4 + TanStack Query + React Router 7 + Recharts (admin) · FCM & Google Calendar lewat adapter (mock/log; belum diuji ke layanan nyata) · Playwright (e2e/, Chrome sistem) · Figma fileKey uKXOoA496iPIR123daqVIQ (Starter, tanpa Code Connect). Warna brand merah Telkom #B6252A; status Available #16A34A / Reserved #F59E0B / Occupied #DC2626 (selalu ikon+label); Danger = outline merah tua; font Plus Jakarta Sans + Inter.

## Status — JANGAN DIULANG
- **Fase 0–9 ✅ DITUTUP & disetujui.** Fase 5 backend, 6 Flutter, 7 admin, 8 integrasi (3 bug diperbaiki), 9 testing: 9.1 unit/DB, 9.2 kontrak API + a11y (+bug #4 tanggal mustahil diperbaiki), 9.3 E2E (Playwright 19/19 UC1–UC10; UI Flutter utuh↔backend nyata; bug #7 ganti-sandi-paksa diperbaiki), 9.4 NFR versi ringkas (504 koneksi WS, propagasi p99 55 ms, REST p99 <0,9 dtk @200 koneksi; CSP build admin; npm audit backend 6 temuan transitif Prisma/exceljs = risiko diterima; Edge 19/19; paket SUS siap, SUS BELUM diukur).
- Hasil tes terakhir: backend 246, mobile 110, admin 78, E2E 19 — semua lulus.
- **Fase 10:** 10.1 ✅ SKPL & DPPL final (.md + .docx, `docs/final/`, dibangun ulang dengan `cd docs/final/build && npm run build`; dicek lewat docx-preview, BELUM dibuka di Word asli). 10.2 ✅ versi ringkas: audit "Tempat-In" bersih; seed relatif waktu (`SEED_NOW` opsional); `docs/DEMO.md`; README baru; APK debug & release dibangun (`mobile/build/app/outputs/flutter-apk/`; demo lokal wajib APK **debug** karena HTTP polos hanya di build debug). **Status 10.1/10.2: menunggu persetujuan akhir saya.**

## Pekerjaan terakhir
Konversi SKPL/DPPL ke .docx, audit nama, perapian seed (kode saja), DEMO.md, README, build APK. Saya menunda: seed ulang/reset DB dev ("nanti saja"), slide presentasi, video demo.

## Pekerjaan berikutnya (tanya saya dulu mana yang dipilih; jangan mulai tanpa jawaban)
1. Minta persetujuan 10.1/10.2 → tutup Fase 10 (perbarui PROJECT_PROGRESS).
2. (Opsional, bila saya minta) slide presentasi/ video demo; gladi demo.
3. **Seed ulang DB dev** — `npx prisma migrate reset` + `npm run prisma:seed` MENGHAPUS semua data dev: butuh persetujuan eksplisit saya; sebaiknya sehari sebelum presentasi.
4. (Opsional) ukur SUS dgn ≥5 responden (`docs/test/sus-kit.md`, skor: `node docs/test/sus-score.mjs file.csv`); uji APK di HP/emulator nyata; pasang kredensial FCM/Google bila tersedia.

## Cara kerja & batasan teknis
- Windows (Git Bash + PowerShell). Python tidak dapat diandalkan (pakai node/perl/sed); hindari backtick/`$` di string shell bernilai dobel-kutip (merusak teks) — pakai Edit/Write untuk berkas. Skrip sementara di scratchpad. Sistem berkas tak peka huruf besar-kecil; pubspec.yaml CRLF.
- Backend: `cd backend && npm run dev` (3000); DB `cd infra && docker compose up -d db` (Docker kadang gagal start: hapus `%LOCALAPPDATA%\docker-secrets-engine\engine.sock*`). `backend/.env` gitignored (membacanya/mematikan proses lain ditolak sistem izin kecuali saya izinkan — minta dulu, jangan siasati). Akun seed: admin `admin.demo@telkomuniversity.ac.id`, mahasiswa mis. `aulia.rahma@student.telkomuniversity.ac.id`; sandi = SEED_PASSWORD (default dev `MyRuang-Dev-2026!`).
- Migrasi Prisma yang diterapkan JANGAN diedit; `prisma migrate reset` butuh persetujuan eksplisit saya. Waktu API = UTC; UI = WIB.
- Tes: backend `npm test` (butuh Postgres+seed); mobile `flutter analyze` + `flutter test`; admin `npx tsc -b`, `npx vitest run`; E2E `cd e2e && npm test` (data bertanda "E2E-", dibersihkan teardown / `backend/scripts/purge-e2e.ts`); mobile nyata `flutter test integration_real/app_e2e_test.dart --dart-define=API_BASE_URL=http://localhost:3000`.
- Perubahan pada fase yang sudah ditutup (backend/mobile) harus dicatat eksplisit & minta izin dulu bila bukan perbaikan bug hasil pengujian; konfirmasi dulu sebelum hal sulit dibatalkan (hapus massal, reset DB, upgrade paket).
- Setiap unit selesai: perbarui PROJECT_PROGRESS.md + dokumen terkait, verifikasi, laporkan jujur termasuk yang belum teruji, lalu minta persetujuan. Beri tahu saya bila konteks chat sudah panjang dan perbarui file ini.

## File & folder relevan
PROJECT_PROGRESS.md · README.md · docs/{01_ANALISIS_KEBUTUHAN,03_RTM,04_MASTER_ROADMAP,CONTINUATION_PROMPT,DEMO}.md · docs/final/{SKPL,DPPL}_MyRuang_final.{md,docx} + build/ · docs/test/{9.1…9.4 laporan, sus-kit.md, sus-score.mjs} · docs/design/ · docs/api/openapi.json · docs/source/ · backend/{src,prisma,tests,scripts} · admin/src · mobile/{lib,test,integration_real,assets} · e2e/ · loadtest/ · infra/.

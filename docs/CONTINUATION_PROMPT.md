Lanjutkan project MyRuang di D:\MyRuang_IMPAL_FINALE. Kamu melanjutkan sesi sebelumnya; jangan minta saya menjelaskan ulang konteks. Jawab saya dalam Bahasa Indonesia.

## LANGKAH PERTAMA (wajib, sebelum mengerjakan apa pun)
Baca berurutan:
1. PROJECT_PROGRESS.md — sumber kebenaran (status fase, keputusan, daftar "Belum teruji"). Jika berbeda dengan ringkasan ini, ikuti file.
2. README.md (langkah menjalankan dari nol) dan docs/DEMO.md (persiapan + skrip peragaan ±10 menit per use case).
3. Bila perlu: docs/final/ (SKPL & DPPL final), docs/test/ (laporan 9.1–9.4), docs/03_RTM.md, docs/04_MASTER_ROADMAP.md.
4. Kode hanya bila dibutuhkan: mobile/{lib,test,integration_real,android}, backend/{src,prisma,tests}, admin/src, e2e/, infra/.
Catatan: docs/source/*.txt berencoding Windows-1252 — hanya dibaca (iconv), jangan di-Edit/Write.

## Konteks project
MyRuang: aplikasi pantau & booking ruangan kosong Telkom University. Mahasiswa memakai app MOBILE (Flutter): cari, status real-time, crowdsourcing, booking, check-in/out QR, lapor, jadwal. Admin memakai WEB (React): ruangan + QR, moderasi, akun, kalender, laporan pemanfaatan, audit log. Tim: Salman Baihaqi, Muhammad Vivaldi Rasyid, Dzikra Langit Nandiasa. UI & pesan error berbahasa Indonesia. Jangan over-engineer. README dibuat bernuansa produk profesional (tanpa kata "tugas/IMPAL/presentasi") — pertahankan gaya itu bila mengubah README/DEMO.

## Teknologi (FINAL)
Flutter + Riverpod/go_router/Dio (mobile; Flutter 3.38.5, Dart 3.10.4, minSdk 29) · Node.js + TypeScript + Fastify 5 + Zod 4 + Prisma 6 (dipin) + Socket.IO (backend, prefix `/api/v1`) · PostgreSQL 16 (Docker Compose, `infra/`) · React 19 + Vite + Tailwind v4 + TanStack Query + Recharts (admin) · FCM & Google Calendar lewat adapter mock/log (belum diuji ke layanan nyata) · Playwright (e2e/). Warna brand merah #B6252A.

## Status — JANGAN DIULANG
- **Fase 0–10 ✅ SEMUA DITUTUP & disetujui** (analisis, Figma, backend, Flutter, admin, integrasi, testing 9.1–9.4, finalisasi 10.1–10.2). Hasil tes terakhir: backend 246, mobile 110, admin 78, E2E 19 — semua lulus.
- **GitHub:** repo publik https://github.com/vivaldi-rasyid/myruang (branch main, remote origin). Commit dibuat atas nama `vivaldi-rasyid <178479761+vivaldi-rasyid@users.noreply.github.com>` TANPA baris Co-Authored-By Claude — permintaan eksplisit user agar Claude tidak muncul di Contributors. Pakai pola yang sama: `git -c user.name="vivaldi-rasyid" -c user.email="178479761+vivaldi-rasyid@users.noreply.github.com" commit ...`, tanpa trailer. Push hanya bila user meminta.
- Keputusan user: TIDAK perlu slide, video demo, SUS; seed ulang DB dev ditunda ("nanti saja", butuh persetujuan eksplisit karena menghapus semua data dev).

## Pekerjaan terakhir
Push ke GitHub, README ditulis ulang (profesional), DEMO.md dirapikan. Aplikasi mobile sempat dicoba di Chrome (Flutter web, port 5200, backend kedua port 3001 untuk CORS) lalu dimatikan — itu hanya untuk melihat tampilan; versi web bukan target. **Aplikasi mobile belum pernah dijalankan di emulator/HP nyata** (belum ada AVD; SDK Android 36.1 ada).

## Pekerjaan berikutnya (fokus sesi ini)
User ingin **menjalankan project untuk presentasi memakai Android Studio**:
1. Periksa lingkungan: `flutter doctor`, Android SDK, Android Studio, lisensi, `flutter emulators`.
2. Bantu membuat AVD (Pixel, Android 14+; unduhan image 1–2 GB — minta izin dulu) ATAU memakai HP Android via USB; pilih yang cocok dengan user.
3. Jalankan DB (`cd infra && docker compose up -d db`; bila Docker gagal: hapus `%LOCALAPPDATA%\docker-secrets-engine\engine.sock*`), backend (`cd backend && npm run dev`), admin (`cd admin && npm run dev`), lalu app: `cd mobile && flutter run` (emulator: API bawaan http://10.0.2.2:3000; HP fisik: `--dart-define=API_BASE_URL=http://<IP-laptop>:3000`, firewall port 3000, build DEBUG).
4. Perbaiki masalah yang muncul di perangkat nyata (tata letak, izin kamera/foto, secure storage, build Gradle). Itu perubahan di fase yang sudah ditutup: catat eksplisit di PROJECT_PROGRESS.md dan minta izin bila bukan perbaikan bug jelas.
5. Gladi alur demo UC1–UC10 mengikuti docs/DEMO.md; laporkan jujur apa yang berhasil/gagal. Kamera QR di emulator tidak bisa memindai layar — gunakan kode manual `MRQ-…` dari dialog QR admin.
6. Seed ulang DB dev hanya bila user menyetujui (`cd backend && npx prisma migrate reset`, lalu seed otomatis); sebaiknya beberapa jam sebelum tampil.

## Cara kerja & batasan teknis
- Windows (Git Bash + PowerShell). Python tidak dapat diandalkan (pakai node/perl/sed); hindari backtick/`$` di string shell bernilai dobel-kutip — pakai Edit/Write untuk berkas. Skrip sementara di scratchpad. pubspec.yaml CRLF.
- `backend/.env` gitignored (membacanya/mematikan proses yang bukan milik sesi ditolak sistem izin — minta dulu, jangan siasati). Proses Vite lama di port 5173 bukan milik sesi (jangan dimatikan tanpa izin). Akun seed: admin `admin.demo@telkomuniversity.ac.id`, mahasiswa `aulia.rahma@student.telkomuniversity.ac.id`; sandi = SEED_PASSWORD (default dev `MyRuang-Dev-2026!`).
- Migrasi Prisma yang diterapkan JANGAN diedit; `prisma migrate reset` butuh persetujuan eksplisit. Waktu API = UTC; UI = WIB.
- Tes: backend `npm test` (butuh Postgres+seed); mobile `flutter analyze` + `flutter test`; admin `npx tsc -b`, `npx vitest run`; E2E `cd e2e && npm test`.
- Konfirmasi dulu sebelum hal sulit dibatalkan (hapus massal, reset DB, upgrade paket, unduhan besar, push).
- Setiap unit selesai: perbarui PROJECT_PROGRESS.md, verifikasi, laporkan jujur termasuk yang belum teruji, lalu minta persetujuan.

## File & folder relevan
PROJECT_PROGRESS.md · README.md · docs/{DEMO,03_RTM,04_MASTER_ROADMAP,CONTINUATION_PROMPT}.md · docs/final/ · docs/test/ · docs/design/ · mobile/{lib,test,integration_real,android,assets} · backend/{src,prisma,tests,scripts} · admin/src · e2e/ · loadtest/ · infra/.

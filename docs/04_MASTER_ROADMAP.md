# 04 — Master Execution Roadmap MyRuang

Aturan: satu **unit** = satu sesi (≤ ~3 jam kerja). Selesai unit → perbarui `PROJECT_PROGRESS.md`. Jangan lompat fase. Setiap unit menghasilkan artefak yang bisa diverifikasi.

## Ringkasan Fase
| Fase | Isi | Unit | Dependensi |
|---|---|---|---|
| 0 | Analisis SKPL/DPPL, RTM, roadmap | 0.1 ✅ | — |
| 1 | Persetujuan keputusan + scaffold repo/infra | 1.1, 1.2 | 0 + persetujuan |
| 2 | Figma: file, design system, token, komponen | 2.1, 2.2, 2.3 | 1.1 |
| 3 | High-fidelity UI | 3.1–3.5 | 2 |
| 4 | Database & backend setup | 4.1, 4.2 | 1.2 (paralel dgn 2–3 boleh) |
| 5 | Backend API | 5A–5E | 4 |
| 6 | Flutter | 6A–6E | 3 (layar terkait) + 5 (API terkait) |
| 7 | Admin dashboard | 7A–7D | 3.5 + 5 |
| 8 | Integrasi & Code Connect | 8.1, 8.2 | 5,6,7 |
| 9 | Testing & bug fixing | 9.1–9.4 | 8 |
| 10 | Finalisasi & dokumentasi | 10.1, 10.2 | 9 |

## Detail Unit
### Fase 1 — Fondasi
- **1.1 Keputusan & revisi dokumen.** Kerja: finalisasi keputusan ⚠ A-1, A-2, palet (A/B), pilihan DB; buat `docs/CHANGELOG_RENAME.md` (daftar edit SKPL/DPPL→MyRuang). Output: keputusan tercatat di PROGRESS. Selesai bila: semua ⚠ punya jawaban.
- **1.2 Scaffold.** `flutter create`, backend TS + Prisma init, admin Vite, `infra/docker-compose.yml`, `.env.example`, lint/format, README. Selesai: `docker compose up` jalan, 3 proyek build kosong sukses.

### Fase 2 — Figma & Design System
- **2.1** Buat file Figma "MyRuang – Design", halaman: Cover, Foundations, Components, Mobile, Admin, Prototype. Variabel: color (light/dark), spacing, radius, typography. Selesai: `get_variable_defs` menampilkan token; URL dicatat.
- **2.2** Komponen mobile (button, input, chip, badge, RoomCard, nav, dialog, toast, skeleton, empty/error).
- **2.3** Komponen admin (sidebar, topbar, table, form, stat card, chart frame, modal).

### Fase 3 — Desain High-Fidelity (frame light; dark pada komponen kunci)
- **3.1** Auth & onboarding: Splash, Onboarding, Login (+error/loading), Home (P002).
- **3.2** Search & Detail: P001, Filter sheet, hasil/kosong, P003 (semua state status), peta, saved.
- **3.3** Aksi: Booking, QR scan, P004 Check-in/out (countdown, early, auto-out), P005 Report (+sukses), notifikasi.
- **3.4** Schedule P006 (+popup kalender gagal), My bookings, Profil/Pengaturan, Customer service, See-all.
- **3.5** Admin: login, dashboard, P007, P008, P009, P010, kalender settings, audit log + prototype alur utama.
- Selesai fase: semua layar di §10 doc 01 ada; checklist state (loading/empty/error/success); Anda menyetujui.

### Fase 4 — Database & Backend setup
- **4.1** Skema Prisma/SQL: semua entitas §8 doc 01, constraint, index, exclusion anti-overlap, seed (gedung, ruangan, fasilitas, user, histori sintetis). ERD `docs/design/erd.md`. Tes: migrasi + seed bersih, tes constraint.
- **4.2** Kerangka API: struktur modul, config env, error handler, logger, Zod, OpenAPI, health check, test harness.

### Fase 5 — Backend API
- **5A** Auth (login, refresh, logout, me), RBAC, adapter SSO, user admin CRUD (FR-A03).
- **5B** Rooms, buildings, facilities, search/filter (FR-U01), admin CRUD (FR-A01), saved & search history, upload foto.
- **5C** Status engine turunan + crowdsourcing (FR-U02/U03), check-in/out + booking (FR-U04), Socket.IO realtime, resolusi konflik.
- **5D** Reports & moderasi (FR-U05, FR-A02), notifikasi in-app.
- **5E** Kalender (FR-U06), scheduler (reminder, auto-checkout), FCM, analytics + export Excel (FR-A04), prediksi/anomali/rekomendasi (FR-X01–03).
- Tiap unit: endpoint + tes API + OpenAPI diperbarui.

### Fase 6 — Flutter
- **6A** Setup arsitektur, tema dari token Figma, widget reusable, router, API client, secure storage, env.
- **6B** Splash/Onboarding/Login/logout/profil.
- **6C** Home, Search, Filter, Room card, Saved, rekomendasi, riwayat pencarian.
- **6D** Detail, status realtime, Saya Masuk/Keluar/Confirm, Booking, QR scan, Check-in/out, push & reminder.
- **6E** Report, Schedule/kalender, My bookings, notifikasi, prediksi, customer service, polish state & a11y.
- Tiap unit: widget test + `flutter analyze` bersih.

### Fase 7 — Admin
- **7A** Setup, layout, login, guard role. **7B** Rooms (P007) + generator QR. **7C** Moderasi (P008) + Users (P009). **7D** Utilization (P010) + dashboard grafik + export + kalender settings.

### Fase 8 — Integrasi
- **8.1** Hubungkan semua klien ke API nyata, hapus mock, uji alur end-to-end manual (emulator + admin).
- **8.2** Code Connect Figma↔Flutter, sinkron token, perbaikan gap desain.

### Fase 9 — Testing
- **9.1** Unit (backend & Flutter) + DB test. **9.2** API & widget test. **9.3** Integration/E2E (Flutter integration_test + Playwright) memetakan seluruh use case. **9.4** NFR: load test 500, keamanan dasar, SUS, kompatibilitas; bug fixing; laporan uji `docs/test/`.

### Fase 10 — Finalisasi
- **10.1** Revisi SKPL/DPPL final (nama MyRuang, stack baru, RTM final), manual pengguna/admin. **10.2** Build APK, seed demo, skrip demo, README, video/slide presentasi, audit "tidak ada sisa Tempat-In".

## Template Prompt Sesi Lanjutan
```
Lanjutkan project MyRuang di D:\MyRuang_IMPAL_FINALE.
1) Baca PROJECT_PROGRESS.md, lalu docs/01_ANALISIS_KEBUTUHAN.md, 03_RTM.md, 04_MASTER_ROADMAP.md (hanya bagian yang relevan).
2) Kerjakan HANYA unit <ID UNIT>: <tujuan>. Jangan ulangi pekerjaan fase selesai; jangan mulai unit lain.
3) Patuhi keputusan teknis di PROJECT_PROGRESS.md. Jangan hilangkan fitur SKPL/DPPL. Tanpa hardcode credential.
4) Verifikasi hasil (jalankan test/build). Perbarui PROJECT_PROGRESS.md dan RTM statusnya.
5) Akhiri dengan: ringkasan, file diubah, hasil uji, yang belum selesai, risiko, dan prompt sesi berikutnya.
```

## Prompt Siap Salin — Sesi Berikutnya (Unit 1.1 + 1.2)
```
Lanjutkan project MyRuang (dulu Tempat-In) di D:\MyRuang_IMPAL_FINALE. Baca PROJECT_PROGRESS.md dan docs/01_ANALISIS_KEBUTUHAN.md (bagian 11) dulu.
Keputusan saya untuk Unit 1.1:
- A-1 (auth): <setuju usulan / ubah ke ...>
- A-2 (booking): <setuju auto-confirm + admin override / pakai approval admin>
- Palet: <A Indigo / B Merah Tel-U>
- Database: <PostgreSQL / MySQL>
- Admin dashboard: <React+Vite / Flutter Web>
- Sisa item A-3..A-18: <setuju semua / pengecualian: ...>
Kerjakan Unit 1.1 (catat keputusan + docs/CHANGELOG_RENAME.md) lalu Unit 1.2 (scaffold mobile/, backend/, admin/, infra/ dengan docker-compose + .env.example, pastikan semua build kosong sukses). Jangan masuk Fase 2. Perbarui PROJECT_PROGRESS.md dan akhiri dengan laporan serta prompt untuk Unit 2.1.
```

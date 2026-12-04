# 02 — Rekomendasi Tech Stack, Status Figma, Arah Desain

## A. Rekomendasi Technology Stack
| Lapisan | Pilihan | Alasan teknis |
|---|---|---|
| Mobile | **Flutter 3.x + Dart**, Riverpod (state), go_router, Dio, freezed/json_serializable, socket_io_client, firebase_messaging, mobile_scanner (QR), flutter_local_notifications | Wajib dari Anda. Clean architecture ringan: `presentation / domain / data` per fitur |
| Backend/API | **Node.js 20 + TypeScript + Fastify** (atau Express), Zod (validasi), Prisma ORM, Socket.IO, node-cron/BullMQ-lite, exceljs, firebase-admin, googleapis | Satu bahasa dengan admin (TS), ekosistem WebSocket matang, sesuai SKPL ("Node.js"), mudah dipelajari mahasiswa, performa cukup untuk 500 user |
| Database | **PostgreSQL 16** | Relasional + constraint kuat: `EXCLUDE USING gist` mencegah double-booking, CHECK, partial index, materialized view untuk laporan, JSONB. Alternatif: tetap MySQL 8 (SKPL) bila dosen mensyaratkan — Prisma mendukung keduanya, tetapi anti-overlap harus di level aplikasi |
| Admin Dashboard | **React + Vite + TypeScript**, TanStack Query/Table, Tailwind + shadcn/ui, Recharts | Tabel moderasi fleksibel & grafik (SKPL 4.1.4) jauh lebih cepat dibangun dibanding Flutter Web; berbagi tipe API dengan backend |
| Realtime | Socket.IO (WebSocket, fallback polling) | SKPL 4.4.1; room channel per ruangan → ≤1 dtk |
| Push | Firebase Cloud Messaging | SKPL 4.2.2 |
| Auth | JWT access (15 mnt) + refresh (rotasi), bcrypt/argon2, RBAC, `AuthProvider` adapter (lokal / OIDC SSO) | A-1 |
| Infra dev | Docker Compose (postgres, api, admin), `.env` per layanan, `.env.example` | Tidak ada credential hardcode |
| Test | Flutter: `flutter_test`, `integration_test`, mocktail · API: Vitest + Supertest + Testcontainers · Admin: Vitest + Playwright · Load: k6 | Sesuai Bab E |
| CI (opsional) | GitHub Actions | lint+test |

Struktur repo (monorepo):
```
MyRuang_IMPAL_FINALE/
├─ PROJECT_PROGRESS.md
├─ docs/                 (analisis, RTM, roadmap, design, API docs, test report)
├─ mobile/               (Flutter: lib/core, lib/features/*, lib/shared)
├─ backend/              (src/modules/*, prisma/, tests/)
├─ admin/                (React dashboard)
└─ infra/                (docker-compose.yml, .env.example)
```
**Arsitektur:** Flutter/React → REST + Socket.IO → API (modul auth, rooms, status, reservations, reports, analytics, notifications, calendar, intelligence) → PostgreSQL; job scheduler (auto-checkout, reminder, kalender sync, anomali) berjalan di proses API/worker.
Prinsip: status ruangan = **fungsi turunan** (lihat A-8), bukan kolom yang ditimpa.

## B. Status Integrasi Figma (diverifikasi sesi ini)
| Pertanyaan | Jawaban |
|---|---|
| 1. Integrasi Figma tersedia? | **Ya.** Figma MCP resmi terhubung di sesi ini. Verifikasi: panggilan `whoami` berhasil mengembalikan akun `val` (valdikecil08@gmail.com), plan "Muhammad Vivaldi Rasyid's team", seat **Full**, role admin. |
| 2. Akses buat/edit file langsung? | Tool tulis tersedia (`create_new_file`, `use_figma`, `send_code_to_figma`, `upload_assets`, `generate_diagram`). Seat Full memungkinkan membuat file. **Belum diuji tulis nyata** — dibuktikan dengan membuat file "MyRuang – Design" di awal Phase 2 (belum saya lakukan karena Anda minta tidak mengeksekusi apa pun dulu). |
| 3. Bisa mendesain otomatis? | Secara kapabilitas ya: `use_figma` menjalankan Plugin API (frame, auto-layout, komponen, variabel/token, teks). Keterbatasan: gambar foto/ilustrasi dibuat terpisah (generate_image/vector tersedia); kompleksitas dikerjakan per halaman bertahap. Kualitas akhir tetap perlu Anda review di Figma. |
| 4. Langkah jika belum terhubung | Tidak diperlukan sekarang. Bila di PC lain/sesi lain terputus: (1) Claude Desktop → Settings → Connectors → tambah **Figma** → Connect; (2) login akun Figma & Allow akses; (3) ulangi dengan memanggil `whoami`; (4) bila tool tidak muncul, restart aplikasi/sesi. Alternatif CLI: `claude mcp add --transport http figma https://mcp.figma.com/mcp` lalu `/mcp` → Authenticate. |
| 5. Perlu Plugin? | **Tidak**, cukup Figma MCP server (remote). Plugin Figma tidak wajib. Opsional: instal Figma Desktop agar bisa membuka file & dev mode; "Code Connect" dipakai di fase integrasi (memetakan komponen Figma ↔ widget Flutter). |

Rencana Phase 2: `create_new_file` → `create_session` → buat variabel (color/spacing/radius/typography) → komponen → halaman. Semua node dicatat di `docs/design/figma-index.md` (URL file + node id per layar).

## C. Konsep Visual & Arah UI/UX MyRuang
**Karakter:** "kampus yang tenang & cepat" — informasi status terbaca sekilas, aksi utama satu sentuhan.
- **Warna (usulan A, direkomendasikan):** Primary *Merah Telkom* `#B6252A` (aksi, nav aktif; REVISI user 2026-12-04, menggantikan Indigo `#4F46E5`) · Secondary *Slate ink* `#0F172A` (judul) · Surface `#F8FAFC`/putih · Status: **Available** hijau `#16A34A`, **Reserved** amber `#F59E0B`, **Occupied** merah `#DC2626` (selalu dengan ikon + label teks agar tidak bergantung warna saja, WCAG AA). Mode terang + gelap.
  *Usulan B:* Primary merah Tel-U `#C8102E`; konsekuensi: merah bentrok dengan status Occupied sehingga status memakai bentuk/ikon lebih dominan. DPPL menyebut filter aktif berwarna merah — jika ingin setia pada itu, pilih B.
- **Tipografi:** *Plus Jakarta Sans* (judul, 600–700) + *Inter* (isi, 400–500); skala 12/14/16/20/24/32; line-height 1.4–1.5.
- **Spacing:** grid 4/8 (4,8,12,16,24,32,48). **Radius:** 8 (input), 12 (tombol), 16 (kartu), 24 (sheet), full (chip). **Shadow:** 3 level lembut (sm/md/lg), tanpa hitam pekat. **Ikon:** Lucide/Phosphor outline 24px, stroke 1.75.
- **Komponen inti:** StatusBadge/Dot, RoomCard (foto, nama, gedung, kapasitas, fasilitas ikon, status), OneTapActionButton (besar, ditempel bawah), FilterChip, SearchBar, BottomNav (Home/Search/Calendar/Profile), CalendarMonth, ReportCard, StatCard, DataTable, EmptyState/ErrorState/Skeleton/Toast/Dialog konfirmasi.
- **Pola UX:** Home = sapaan + peta/daftar "Kosong sekarang" + rekomendasi cerdas; kartu menampilkan *pulse* saat status berubah realtime; check-in via FAB "Scan QR"; countdown checkout dengan progress ring; semua form dengan validasi inline; offline banner; target sentuh ≥ 48px; kontras ≥ 4.5:1; dukung text scaling.
- **Admin:** sidebar + topbar, dashboard KPI + grafik, tabel dengan filter/sort/pagination, panel detail samping untuk moderasi (foto bukti + Valid/Invalid), dialog konfirmasi destruktif.
- **Cakupan desain (≈45 frame mobile + ≈20 frame admin)**, termasuk state loading/empty/error/success, 3 ukuran layar (360, 390, 430) dan admin 1440 + 1024.

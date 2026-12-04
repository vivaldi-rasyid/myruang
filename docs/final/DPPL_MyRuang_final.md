# DOKUMEN DESKRIPSI PERANCANGAN PERANGKAT LUNAK (DPPL)
## MyRuang: Aplikasi Pantau dan Booking Ruangan Kosong
_(sebelumnya "Tempat-In")_

**Dipersiapkan oleh:** Salman Baihaqi (103012400008) · Muhammad Vivaldi Rasyid (103012400249) · Dzikra Langit Nandiasa (103012430053)
Program Studi S1 Informatika · Fakultas Informatika · Universitas Telkom · **Revisi B (final) — 4 Desember 2026**

## Daftar Perubahan
| Revisi | Tanggal | Deskripsi |
|---|---|---|
| A | 2025 | DPPL awal "Tempat-In" (Laravel/MySQL, antarmuka rancangan). |
| B | 4 Des 2026 | **Versi final** yang mencerminkan sistem yang dibangun: nama MyRuang; arsitektur Flutter + React + Fastify + PostgreSQL; rancangan basis data 20 tabel + 1 view; sequence diagram dan kelas disusun dari kode; rancangan layar mengacu desain Figma; algoritma disesuaikan (kueri berparameter, status turunan); RTM final dan referensi pengujian. Penyimpangan dari revisi A: Lampiran A. |

---

## 1 Pendahuluan
### 1.1 Tujuan Penulisan Dokumen
Dokumen ini menjelaskan rancangan perangkat lunak MyRuang yang **telah diimplementasikan**: arsitektur, rancangan antarmuka, rancangan kelas dan basis data, serta alur interaksi tiap use case. Pembaca: pengembang, penguji, dan pemelihara. Pasangan dokumen: SKPL MyRuang (final).

### 1.2 Lingkup Masalah
Aplikasi mobile bagi mahasiswa (cari, status real-time, booking, check-in/out dengan QR, lapor, jadwal) dan aplikasi web bagi admin (kelola ruangan + QR, moderasi, akun, kalender, laporan pemanfaatan, audit log) di lingkungan Telkom University.

### 1.3 Definisi dan Istilah
Mengikuti SKPL §1.3 (crowdsourcing, check-in/out, TTL, QR ruangan, status turunan, WIB). Tambahan: **DTO** = bentuk data yang dikirim API; **Adapter** = lapisan penghubung ke layanan eksternal (kalender, push, SSO) yang dapat diganti; **Soft delete** = penghapusan dengan menandai `deleted_at` sehingga riwayat tetap utuh.

### 1.4 Referensi
SKPL MyRuang (final); `docs/design/erd.md`; `docs/design/api-conventions.md`; `docs/api/openapi.json`; `docs/design/figma-index.md` (desain Figma `uKXOoA496iPIR123daqVIQ`); `docs/design/code-connect-map.md`; `docs/03_RTM.md`; laporan uji `docs/test/`.

---

## 2 Perancangan Global
### 2.1 Rencana Lingkungan Implementasi
Arsitektur **client–server** tiga lapis dengan kanal real-time:
- **Klien mobile (Flutter, Dart)** — Riverpod (state), go_router (navigasi), Dio (HTTP + penyegar token otomatis), socket_io_client, mobile_scanner (QR), firebase_messaging (push), penyimpanan token di secure storage.
- **Klien web admin (React 19, TypeScript, Vite, Tailwind v4, TanStack Query, React Router 7, Recharts)**.
- **Server (Node.js 20+, TypeScript, Fastify 5, Zod 4, Prisma 6, Socket.IO)** — REST `/api/v1`, validasi skema Zod yang sekaligus menghasilkan kontrak OpenAPI; pekerjaan terjadwal (sweeper auto-checkout/no-show tiap 60 detik, pengingat, sinkron kalender, deteksi anomali).
- **Basis data PostgreSQL 16** (constraint `EXCLUDE` untuk mencegah double-booking, trigger append-only untuk audit log).
- **Layanan eksternal lewat adapter:** Google Calendar / kalender tiruan, FCM (push), penyedia autentikasi lokal (adapter OIDC SSO disiapkan).
- Infrastruktur pengembangan: Docker Compose (PostgreSQL), kontrak API terotomasi (`docs/api/openapi.json`).

```mermaid
flowchart LR
  subgraph Klien
    MOB[Aplikasi Mobile Flutter]
    WEB[Aplikasi Web Admin React]
  end
  subgraph Server["Server Node.js (Fastify)"]
    API[REST API /api/v1]
    RT[Socket.IO Realtime]
    JOB[Scheduler & Sweeper]
    SVC[Modul layanan]
  end
  DB[(PostgreSQL 16)]
  CAL[(Google Calendar / Mock)]
  FCM[(Firebase Cloud Messaging)]
  MOB -- HTTPS JSON --> API
  WEB -- HTTPS JSON --> API
  MOB <-. room:status, notification:new .-> RT
  WEB <-. notification:new .-> RT
  API --> SVC
  RT --> SVC
  JOB --> SVC
  SVC --> DB
  SVC --> CAL
  SVC --> FCM
```

### 2.2 Deskripsi Arsitektur Perangkat Lunak (komponen)
| No | Komponen | Keterangan | Lokasi kode |
|---|---|---|---|
| 1 | Client Mobile App | Cari, status, booking, check-in/out QR, lapor, jadwal, notifikasi | `mobile/lib/features/*` |
| 2 | Client Web App (Admin) | Ruangan, moderasi, akun, laporan, kalender, audit | `admin/src/features/*` |
| 3 | Authentication Module | Login, penyegar token berotasi, RBAC, ganti sandi, adapter penyedia identitas | `backend/src/modules/auth`, `plugins/auth` |
| 4 | User Admin Module | CRUD akun, reset sandi, nonaktif/hapus | `modules/users` |
| 5 | Room Management Module | Ruangan, gedung, fasilitas, foto, QR, simpan, riwayat cari | `modules/rooms` |
| 6 | Booking & Check-in Module | Reservasi, ketersediaan, check-in/out, sweeper | `modules/reservations`, `modules/checkins`, `lib/sweeper.ts` |
| 7 | Status & Crowdsourcing Module | Status turunan, input manual, override admin, siaran real-time | `modules/status`, `lib/room-status.ts`, `plugins/realtime.ts` |
| 8 | Report & Moderation Module | Laporan + foto, tinjauan, anomali | `modules/reports`, `lib/anomaly.ts` |
| 9 | Notification Module | In-app, push FCM, pengingat | `modules/notifications`, `lib/notify.ts`, `lib/push.ts`, `lib/reminders.ts` |
| 10 | Calendar Integration Module | Konfigurasi kalender, sinkron, jadwal gabungan, fallback | `modules/calendar` |
| 11 | Reporting & Analytics Module | KPI, grafik, heatmap, ekspor | `modules/analytics` |
| 12 | Insights Module | Prediksi, rekomendasi | `modules/insights` |
| 13 | Audit Module | Pencatatan dan pembacaan audit log | `modules/audit`, `lib/audit.ts` |
| 14 | Database System | 20 tabel + 1 view | `backend/prisma` |

---

## 3 Perancangan Rinci
### 3.1 Realisasi Use Case
| No | Use Case | FR | Layar (kode DPPL awal) | Modul server |
|---|---|---|---|---|
| UC1 | Mencari Ruangan | FR-U01 | P001 Cari + Filter (mobile) | rooms |
| UC2 | Melihat Status Ketersediaan | FR-U02 | P002 Beranda, P003 Detail | status, rooms, realtime |
| UC3 | Memperbarui Status Manual | FR-U03 | P003 Detail (Saya masuk/keluar/masih terisi) | status |
| UC4 | Booking & Check-in/out | FR-U04 | P003 Detail → Booking → Sukses; P004 Scan QR & Sesi aktif; Pesanan saya | reservations, checkins |
| UC5 | Melaporkan Ketidaksesuaian | FR-U05 | P005 Lapor | reports |
| UC6 | Jadwal / Integrasi Kalender | FR-U06 | P006 Kalender (mobile); Pengaturan Kalender (admin) | calendar |
| UC7 | Mengelola Data Ruangan | FR-A01 | P007 Ruangan (admin) | rooms (admin) |
| UC8 | Moderasi & Validasi | FR-A02 | P008 Moderasi (admin) | reports (moderation) |
| UC9 | Mengelola Akun | FR-A03 | P009 Akun (admin) | users |
| UC10 | Laporan Pemanfaatan | FR-A04 | P010 Laporan (admin) + Dashboard | analytics |
Kode layar P001–P010 mengikuti DPPL revisi A; label P007/P008 yang sebelumnya tertukar telah dikoreksi. Layar tambahan: Splash, Onboarding, Login, Ubah kata sandi, Profil, Pengaturan, Tersimpan, Notifikasi, Customer service (mobile); Login, Dashboard, Audit log (admin).

### 3.2 Rancangan Antarmuka (ringkas)
Rancangan visual lengkap berada di Figma (`uKXOoA496iPIR123daqVIQ`; halaman Mobile dan Admin, 100+ frame, tiap layar punya varian loading/kosong/galat). Tabel berikut meringkas objek UI utama dan padanannya di kode.

**Mobile**
| Layar | Objek UI utama | Berkas |
|---|---|---|
| Login | Email, Kata sandi (tampil/sembunyi), Masuk, banner galat | `auth/presentation/login_page.dart` |
| Beranda (P002) | Sapaan, pintasan sesi aktif, daftar "Kosong sekarang", rekomendasi | `rooms/presentation/home_page.dart` |
| Cari (P001) | Kolom pencarian, riwayat, chip filter, Filter sheet (gedung/kapasitas/fasilitas), hasil + infinite scroll | `search_page.dart`, `filter_sheet.dart` |
| Detail (P003) | Carousel foto, badge status real-time, lokasi, prediksi keramaian, Saya masuk/keluar/Masih terisi, Check-in dengan QR, Pesan sekarang, Lapor | `reservations/presentation/room_detail_page.dart` |
| Booking | Pemilih tanggal, slot 30 menit (penuh dicoret), durasi, tujuan, Pesan | `booking_page.dart`, `booking_success_page.dart` |
| Scan/Sesi (P004) | Pemindai QR, kode manual, "Check-in tanpa QR", hitung mundur, Check Out | `checkin/presentation/*` |
| Lapor (P005) | Jenis masalah, status benar, catatan, foto, Kirim | `reports/presentation/report_page.dart` |
| Kalender (P006) | Kalender bulanan, jadwal harian, ruangan tersedia, peringatan STALE | `schedule/presentation/*` |
| Pesanan saya | Tab Mendatang/Selesai/Dibatalkan, Batalkan, Check-in | `bookings/presentation/bookings_page.dart` |
| Notifikasi, Profil, Pengaturan, Tersimpan, Customer service | daftar terkelompok + badge; tema; FAQ + hubungi admin | `notifications`, `profile`, `rooms/saved_page.dart`, `support` |

**Admin web**
| Layar | Objek UI utama | Berkas |
|---|---|---|
| Login | Email kampus, Kata sandi, Masuk | `auth/login-page.tsx` |
| Dashboard | 4 KPI, tren 7 hari, laporan terbaru | `dashboard/dashboard-page.tsx` |
| Ruangan (P007) | Pencarian + filter + urut, tabel, Tambah/Edit (form + foto + fasilitas), QR, Hapus (konfirmasi) | `rooms/*` |
| Moderasi (P008) | Tab Crowdsourcing/Riwayat/Anomali, panel detail + foto, Valid/Tidak valid | `moderation/*` |
| Akun (P009) | Tab peran, cari, tambah/edit, nonaktifkan, reset sandi, hapus, dialog sandi sementara | `accounts/*` |
| Laporan (P010) | Filter, KPI, grafik, heatmap, tabel, ekspor | `reports/*` |
| Kalender, Audit log | kartu kalender + pemetaan + sinkron; tabel audit + detail sebelum/sesudah | `calendar/*`, `audit/*` |

### 3.3 Rancangan Data
#### 3.3.1 ERD (ringkas)
**(a) Inti ruangan, reservasi, status, dan laporan**
```mermaid
erDiagram
  direction LR
  buildings ||--o{ rooms : berisi
  rooms ||--o{ room_facilities : punya
  facilities ||--o{ room_facilities : dipakai
  rooms ||--o{ room_images : foto
  rooms ||--o{ room_status_events : status
  rooms ||--o{ reservations : dipesan
  users ||--o{ reservations : membuat
  reservations ||--o{ anomaly_flags : ditandai
  rooms ||--o{ reports : dilaporkan
  users ||--o{ reports : melapor
```
**(b) Pengguna, kalender, dan pendukung**
```mermaid
erDiagram
  direction LR
  users ||--o{ saved_rooms : menyimpan
  users ||--o{ search_history : riwayat
  users ||--o{ notifications : menerima
  users ||--o{ device_tokens : perangkat
  users ||--o{ refresh_tokens : sesi
  users ||--o{ audit_logs : aktor
  calendar_configs ||--o{ calendar_mappings : memetakan
  calendar_configs ||--o{ calendar_events : acara
  rooms ||--o{ calendar_mappings : dipetakan
  rooms ||--o{ saved_rooms : disimpan
```
Tabel (20 + 1 view): users, refresh_tokens, buildings, rooms, facilities, room_facilities, room_images, room_status_events, reservations, calendar_configs, calendar_mappings, calendar_events, reports, saved_rooms, search_history, notifications, device_tokens, audit_logs, anomaly_flags, settings; view `room_usage_daily`. Uraian kolom dan constraint: `docs/design/erd.md`.

**Constraint penting:** tidak ada double-booking (`EXCLUDE USING gist` pada ruangan + rentang waktu untuk status CONFIRMED/CHECKED_IN); `ends_at > starts_at`, durasi ≤ 4 jam; kapasitas > 0; email huruf kecil; laporan non-PENDING wajib punya waktu tinjau; `audit_logs` menolak UPDATE/DELETE/TRUNCATE (trigger).

#### 3.3.2 Algoritma Status Ruangan (menggantikan "update status" revisi A)
Status **tidak disimpan di kolom ruangan**; dihitung (`lib/room-status.ts`, `deriveStatuses`) dari sumber berprioritas — yang tertinggi menang:
1. **Admin** override (prioritas tertinggi; hingga dihapus/berakhir)
2. **Check-in aktif** (sesi CHECKED_IN sejak `checkedInAt`) → Terisi
3. **Manual** crowdsourcing (prioritas 60, berlaku `expires_at` = 30 menit) → Terisi
4. **Reservasi CONFIRMED** yang sedang berlangsung, atau **acara kalender** → Dipesan
5. Selain itu → **Tersedia**
Setiap perubahan memicu `roomChanged(roomId)`: status dihitung ulang, disiarkan `room:status` ke channel `room:<id>` dan `rooms:all`, dan timer ditanam untuk menyiarkan ulang saat status berbatas waktu habis. Kueri berparameter (Prisma/SQL) — tidak ada penyambungan string (memperbaiki rancangan revisi A).

### 3.4 Rancangan Per Use Case (sequence diagram dan kelas)
Notasi: `M` mobile, `A` web admin, `API` Fastify, `Svc` kelas layanan, `DB` PostgreSQL, `RT` Realtime. Semua panggilan melalui `/api/v1` dengan bearer token kecuali login.

#### 3.4.1 UC1 Mencari Ruangan
```mermaid
sequenceDiagram
  actor U as Mahasiswa
  participant M as Mobile (SearchPage)
  participant API as GET /rooms
  participant S as RoomService
  participant DB as PostgreSQL
  U->>M: kata kunci + filter, kirim
  M->>API: ?q&building&minCapacity&facilities&onlyAvailable&page
  API->>S: search(userId, query)
  S->>DB: findMany(rooms aktif, filter, paginasi) + riwayat cari
  S->>S: deriveStatuses(roomIds) lalu filter onlyAvailable
  S-->>API: {data[RoomCard], meta}
  API-->>M: 200
  M-->>U: daftar + status (ikon + label)
```
Kelas: `SearchPage`, `RoomRepository`, `RoomService`, `RoomCardDto`, `RoomFilter`; tabel `rooms`, `facilities`, `search_history`.

#### 3.4.2 UC2 Melihat Status (real-time)
```mermaid
sequenceDiagram
  participant M as Mobile (HomePage/Detail)
  participant RT as Socket.IO (plugin realtime)
  participant S as Svc (status/reservasi/sweeper)
  participant DB as PostgreSQL
  M->>RT: connect(auth.token) , rooms:watch-all
  S->>DB: peristiwa status / check-in / TTL habis
  S->>RT: roomChanged(roomId)
  RT->>DB: deriveStatuses([roomId])
  RT-->>M: room:status {roomId, status, at}
  M->>M: liveStatusProvider memperbarui badge
```
Kelas: `SocketService`, `liveStatusProvider`, `Realtime`, `deriveStatuses`.

#### 3.4.3 UC3 Memperbarui Status Manual
```mermaid
sequenceDiagram
  actor U as Mahasiswa
  participant M as Mobile (RoomDetailPage)
  participant API as POST /rooms/:id/status
  participant S as StatusService
  participant DB as PostgreSQL
  participant RT as Realtime
  U->>M: "Saya masuk"
  M->>API: {action: enter}
  API->>S: act(roomId, user, enter)
  S->>DB: insert room_status_events (MANUAL, prioritas 60, expires +30m)
  S->>RT: roomChanged(roomId)
  S-->>API: {status, effective}
  API-->>M: 200 (effective=false bila kalah prioritas)
  RT-->>M: room:status
```
Kelas: `StatusService`, `ReservationRepository.statusAction` (klien), tabel `room_status_events`.

#### 3.4.4 UC4 Booking dan Check-in/out
```mermaid
sequenceDiagram
  actor U as Mahasiswa
  participant M as Mobile
  participant API as REST API
  participant R as ReservationService
  participant C as CheckinService
  participant DB as PostgreSQL
  participant RT as Realtime
  U->>M: pilih slot, Pesan
  M->>API: POST /reservations {roomId, startsAt, durationMinutes}
  API->>R: create()
  R->>DB: validasi + INSERT (constraint EXCLUDE menolak bentrok)
  R-->>M: 201 {id, code, checkInOpensAt} / 409 SLOT_TAKEN
  U->>M: Check-in dengan QR (pindai)
  M->>API: POST /checkins {qrCode, reservationId?, durationMinutes?}
  API->>C: checkIn()
  C->>DB: cocokkan QR, jendela waktu, bentrok , set CHECKED_IN (verified)
  C->>RT: roomChanged(roomId)
  C-->>M: 201 sesi aktif (remainingSeconds)
  Note over C,DB: Sweeper tiap 60 dtk: pengingat 10 mnt, auto check-out, no-show
  U->>M: Check Out (konfirmasi)
  M->>API: POST /checkins/:id/checkout
  C->>DB: set COMPLETED , roomChanged
```
Kelas: `ReservationService` (create, cancel, availability), `CheckinService`, `findBlock`, `newReservationCode`, `sweep`, `sendReminders`; layar `BookingPage`, `ScanPage`, `ActiveSessionPage`; tabel `reservations`.

#### 3.4.5 UC5 Melaporkan Ketidaksesuaian
```mermaid
sequenceDiagram
  actor U as Mahasiswa
  participant M as Mobile (ReportPage)
  participant API as POST /reports (multipart)
  participant S as ReportService
  participant DB as PostgreSQL
  participant N as notifyAdmins
  U->>M: isi jenis, catatan, foto , Kirim
  M->>API: multipart roomId, category, claimedStatus?, description?, photo?
  API->>S: create()
  S->>S: validasi (kategori, batas 5 menunggu, magic-bytes foto, <=5 MB)
  S->>DB: insert reports (PENDING) + simpan foto
  S->>N: notifikasi in-app ke semua admin
  S-->>M: 201 {code RP-xxxx}
```
Kelas: `ReportService`, `lib/uploads.ts`, `ReportRepository`; tabel `reports`.

#### 3.4.6 UC6 Jadwal / Integrasi Kalender
```mermaid
sequenceDiagram
  actor A as Admin
  participant W as Web (Kalender)
  participant API as REST API
  participant K as CalendarAdminService
  participant P as Adapter (Google/Mock)
  participant DB as PostgreSQL
  A->>W: Hubungkan kalender, petakan ruangan, Sinkronkan
  W->>API: POST /admin/calendars , PUT /:id/mappings , POST /:id/sync
  API->>K: create / setMappings / syncNow
  K->>P: ambil acara
  P-->>K: acara (atau galat)
  K->>DB: upsert calendar_events , gagal → syncStatus FAILED, data lama tetap
  actor U as Mahasiswa
  participant M as Mobile (Kalender)
  U->>M: pilih tanggal
  M->>API: GET /schedule?date
  API->>DB: reservasi + acara kalender (ScheduleService)
  API-->>M: items + calendar{state OK/STALE, warning}
```
Kelas: `CalendarAdminService`, `ScheduleService`, `syncCalendar`, `runDueSyncs`, `encryptSecret/decryptSecret`; tabel `calendar_configs/_mappings/_events`.

#### 3.4.7 UC7 Mengelola Data Ruangan
```mermaid
sequenceDiagram
  actor A as Admin
  participant W as Web (RoomsPage, RoomFormDialog)
  participant API as /admin/rooms
  participant S as RoomAdminService
  participant DB as PostgreSQL
  A->>W: Tambah ruangan (form)
  W->>W: validasi klien
  W->>API: POST /admin/rooms
  API->>S: create()
  S->>DB: insert + fasilitas + kode QR unik , audit room.create
  S-->>W: 201 detail (qrCode)
  A->>W: Hapus → konfirmasi
  W->>API: DELETE /admin/rooms/:id
  S->>DB: soft delete + batalkan booking mendatang , audit room.delete
```
Kelas: `RoomAdminService`, `writeAudit`, `qr-dialog.tsx` (pembuat QR di klien dengan pustaka `qrcode`).

#### 3.4.8 UC8 Moderasi dan Validasi
```mermaid
sequenceDiagram
  actor A as Admin
  participant W as Web (ModerationPage)
  participant API as /admin/moderation, /admin/reports/:id
  participant S as ModerationService
  participant DB as PostgreSQL
  participant RT as Realtime
  A->>W: buka antrean
  W->>API: GET /admin/moderation?tab=pending
  A->>W: Valid / Tidak valid(alasan)
  W->>API: POST /admin/reports/:id/valid | /invalid
  API->>S: review()
  S->>DB: klaim atomik (hanya jika PENDING) + audit
  S->>DB: bila VALID & STATUS_MISMATCH: event status ADMIN (TTL)
  S->>RT: roomChanged , notifyUser(pelapor)
  S-->>W: {report, statusApplied}
```
Kelas: `ModerationService`, `notifyUser`, `detectAnomalies`; tabel `reports`, `anomaly_flags`.

#### 3.4.9 UC9 Mengelola Akun
```mermaid
sequenceDiagram
  actor A as Admin
  participant W as Web (AccountsPage)
  participant API as /admin/users
  participant S as UserAdminService
  participant DB as PostgreSQL
  A->>W: Tambah akun
  W->>API: POST /admin/users {name,email,role}
  API->>S: create()
  S->>S: validasi domain email, buat sandi sementara (bcrypt)
  S->>DB: insert users (mustChangePassword) + audit
  S-->>W: 201 {user, temporaryPassword} (sekali)
  A->>W: Nonaktifkan → konfirmasi
  W->>API: PATCH /admin/users/:id/active {isActive:false}
  S->>DB: nonaktif + cabut sesi + batalkan booking mendatang , audit
```
Kelas: `UserAdminService`, `AuthService` (login, refresh berotasi), `LocalAuthProvider`, `generateTemporaryPassword`.

#### 3.4.10 UC10 Laporan Pemanfaatan
```mermaid
sequenceDiagram
  actor A as Admin
  participant W as Web (ReportsPage)
  participant API as /admin/reports/utilization
  participant S as AnalyticsService
  participant DB as PostgreSQL
  A->>W: atur rentang, gedung, ruangan
  W->>API: GET /admin/reports/utilization?from&to&buildingId&roomId
  API->>S: utilization(resolveRange)
  S->>DB: agregasi sesi terpakai (zona WIB)
  S-->>W: KPI, byRoom, byDay, heatmap, table
  A->>W: Ekspor Excel/CSV
  W->>API: GET .../export?format=xlsx|csv
  S-->>W: berkas (CSV dinetralkan dari formula injection)
```
Kelas: `AnalyticsService`, `resolveRange`, ExcelJS, `ChartFrame`, `charts.tsx`.

### 3.5 Diagram Kelas Keseluruhan (sisi server dan klien)
**(a) Autentikasi, akun, notifikasi, audit**
```mermaid
classDiagram
  direction LR
  class AuthService { +login() +refresh() +logout() +me() +changePassword() }
  class AuthProvider { +verify() }
  <<interface>> AuthProvider
  AuthProvider <|.. LocalAuthProvider
  AuthProvider <|.. OidcAuthProvider
  AuthService --> AuthProvider
  class UserAdminService { +list() +getOne() +create() +update() +setActive() +resetPassword() +remove() }
  class NotificationService { +list() +unreadCount() +markRead() +markAllRead() +registerDevice() }
  class AuditService { +list() }
  UserAdminService --> AuditService
```
**(b) Ruangan, status, booking, dan real-time**
```mermaid
classDiagram
  direction LR
  class RoomService { +search() +getOne() +listSaved() +save() +unsave() +history() }
  class RoomAdminService { +list() +create() +update() +remove() +addImage() }
  class ReservationService { +create() +mine() +cancel() +availability() +adminList() }
  class CheckinService { +checkIn() +active() +checkOut() }
  class StatusService { +get() +act() +adminSet() +adminClear() }
  class Realtime { +roomChanged() +pushNotification() }
  class RoomStatusDeriver { +deriveStatuses() +busySlots() }
  class Sweeper { +sweep() }
  class Scheduler { +runJobs() }
  ReservationService --> Realtime
  CheckinService --> Realtime
  StatusService --> Realtime
  Realtime --> RoomStatusDeriver
  RoomService --> RoomStatusDeriver
  Scheduler --> Sweeper
```
**(c) Laporan, kalender, analitik, dan wawasan**
```mermaid
classDiagram
  direction LR
  class ReportService { +create() +mine() +cancel() }
  class ModerationService { +list() +review() +anomalies() +resolveAnomaly() }
  class CalendarAdminService { +create() +update() +setMappings() +syncNow() +remove() }
  class ScheduleService { +day() +month() }
  class AnalyticsService { +utilization() +crowdsourcing() +dashboard() +export() }
  class InsightsService { +prediction() +recommendations() }
  class Realtime { +roomChanged() }
  class RoomStatusDeriver { +deriveStatuses() }
  ModerationService --> Realtime
  ScheduleService --> RoomStatusDeriver
  InsightsService --> RoomStatusDeriver
  CalendarAdminService ..> ScheduleService : data acara
```
Klien mobile: `MyRuangApp` → `GoRouter` (`resolveRedirect` mengatur sesi/onboarding/ganti sandi) → halaman fitur; Riwayat data melalui `*Repository` (Dio + parser) dan `*Provider` (Riverpod); `SocketService` untuk real-time; `PushRegistrar`. Klien admin: `Providers` (QueryClient + AuthProvider) → halaman fitur → `*-api.ts` (hook TanStack Query) → `request()` (penyegar token tunggal-penerbangan).

### 3.6 Rancangan Antarmuka API
Seluruh rute, skema, dan kode galat tercantum pada `docs/api/openapi.json` (63 path) dan `docs/design/api-conventions.md`. Konvensi: awalan `/api/v1`; galat `{error:{code,message,details[],requestId}}` berbahasa Indonesia; daftar `{data, meta}`; waktu API UTC ISO-8601 (UI memakai WIB); autentikasi `Authorization: Bearer`; setiap kontrak diuji terhadap respons nyata (Bab 5).

### 3.7 Rancangan Keamanan dan Keandalan
Kata sandi bcrypt + kebijakan (8–72 karakter, huruf dan angka); token akses 15 menit + token penyegar opak 14 hari yang dirotasi dan dideteksi pemakaian ulangnya; pembatasan percobaan login; RBAC per rute (mahasiswa/admin) dan pengecekan akun aktif pada setiap permintaan; validasi masukan Zod; kueri berparameter; unggahan divalidasi magic-bytes dan ukuran; kredensial kalender dienkripsi AES-256-GCM; header keamanan (HSTS, nosniff, X-Frame-Options) dan CSP pada build admin; audit log append-only. Kegagalan layanan eksternal tidak menghentikan sistem (fallback + peringatan).

---

## 4 Matriks Kerunutan (RTM Final)
| Kebutuhan | UC | Layar | Modul server | Endpoint utama | Pengujian |
|---|---|---|---|---|---|
| FR-U01 | UC1 | P001 Cari, Filter | rooms | `GET /rooms`, `/buildings`, `/facilities`, `/me/saved-rooms`, `/me/search-history` | `rooms.test.ts`; widget `rooms_test.dart`; E2E (cari) |
| FR-U02 | UC2 | P002, P003 | status, realtime | `GET /rooms/:id`, `GET /rooms/:id/status`, WS `room:status` | `status.test.ts`, `realtime.test.ts`; E2E real-time (Flutter) |
| FR-U03 | UC3 | P003 | status | `POST /rooms/:id/status` | `status.test.ts`; E2E |
| FR-U04 | UC4 | P003, Booking, P004, Pesanan saya | reservations, checkins | `/reservations*`, `/rooms/:id/availability`, `/checkins*` | `reservations.test.ts`, `checkins.test.ts`, constraint DB; E2E |
| FR-U05 | UC5 | P005 | reports | `POST/GET/DELETE /reports*` | `reports.test.ts`; E2E (multipart + foto) |
| FR-U06 | UC6 | P006; Pengaturan Kalender | calendar | `/schedule*`, `/admin/calendars*` | `calendar.test.ts`; E2E |
| FR-A01 | UC7 | P007 | rooms (admin) | `/admin/rooms*` | `admin-rooms.test.ts`; `rooms.test.tsx`; E2E |
| FR-A02 | UC8 | P008 | reports (moderasi) | `/admin/moderation`, `/admin/reports/*`, `/admin/anomalies*` | `reports.test.ts`; `moderation.test.tsx`; E2E |
| FR-A03 | UC9 | P009 | users | `/admin/users*` | `admin-users.test.ts`; `accounts.test.tsx`; E2E |
| FR-A04 | UC10 | P010, Dashboard | analytics | `/admin/reports/*`, `/admin/dashboard` | `analytics.test.ts`; `reports.test.tsx`; E2E |
| FR-X01–X03 | UC2/UC8 | Detail, Beranda, Moderasi | insights, anomaly | `/rooms/:id/prediction`, `/rooms/recommendations`, `/admin/anomalies` | `insights.test.ts` |
| FR-S01–S03 | semua | Login, Profil, Notifikasi, Audit | auth, notifications, audit | `/auth/*`, `/notifications*`, `/me/devices`, `/admin/audit-logs` | `auth.test.ts`, `notifications.test.ts`, `audit.test.ts` |
| NFR-P01, SC01 | – | – | realtime, rooms | WS + REST | Load test: 504 koneksi, p99 propagasi 55 ms |
| NFR-S01 | – | – | auth/plugins | semua rute terlindungi | tes kontrak (401/403), CSP |
| NFR-C01 | – | – | – | – | E2E Chrome + Edge |
| NFR-U01 | – | – | – | – | Paket SUS (belum diukur) |
Matriks lengkap pada tingkat tes ada di `docs/03_RTM.md`.

---

## 5 Pengujian (ringkas)
| Tingkat | Hasil |
|---|---|
| Unit + basis data (9.1) | Backend 224 tes, cakupan baris 97,8%; mobile 93 tes |
| API + widget + a11y (9.2) | Kontrak API vs OpenAPI tanpa penyimpangan; backend 246 tes (cabang 90,1%), mobile 110, admin 78 (termasuk axe-core) |
| E2E (9.3) | Playwright 19/19 (UC1–UC10, Chrome dan Edge) + skenario UI Flutter utuh ↔ backend nyata |
| NFR (9.4) | 504 koneksi WS; propagasi status p99 55 ms; REST p99 < 0,9 dtk @200 koneksi; CSP admin; `npm audit` ditinjau |
Bug yang ditemukan dan diperbaiki selama pengujian: CORS metode non-GET, label grafik, header Content-Type tanpa body (mobile), validasi tanggal mustahil, target sentuh riwayat pencarian, urutan heading/header tabel admin, **layar ganti sandi paksa tidak keluar setelah berhasil**. Laporan: `docs/test/9.1`–`9.4`.

---

## Lampiran A: Penyimpangan terhadap DPPL Revisi A
| DPPL A | Final | Alasan |
|---|---|---|
| Laravel/Node + MySQL, web+mobile hybrid | Fastify + PostgreSQL; Flutter (mobile) dan React (admin) | Teknologi final disetujui |
| Autentikasi SSO | Email kampus + kata sandi; titik ekstensi SSO | SSO tak dapat diakses |
| Algoritma pencarian: hanya `status='Available'`, kueri dengan penyambungan string, fasilitas `LIKE` | Kueri berparameter, fasilitas ternormalisasi, semua status ditampilkan + filter "hanya tersedia" | Keamanan (SQL injection) dan kegunaan |
| Sinkron kalender menimpa status ke Available | Status turunan berprioritas; kalender tidak menimpa | Konsistensi (A-8) |
| Tabel identifikasi objek #8 dan #10 menyalin #7/#9; label P007/P008 tertukar | Dikoreksi (3.1, 3.4) | Kesalahan penulisan revisi A |
| Fitur cerdas tak ada dalam DPPL | Modul insights/anomali (3.3, 3.4) | SKPL 4.5 |
| Peta digital | Tidak dibuat | Tak ada data geospasial |
| Ekspor Excel/PDF | Excel + CSV | PDF tidak dibutuhkan fungsi inti |
| Admin menerima notifikasi (kanal tak jelas) | Notifikasi in-app + real-time | Kejelasan kanal |
Keputusan terperinci A-1 s.d. A-18: `docs/01_ANALISIS_KEBUTUHAN.md` §11 dan SKPL Lampiran A.

## Lampiran B: Keterbatasan Diketahui
UI mobile belum diuji pada perangkat/emulator nyata (kamera QR, FCM, izin OS); FCM dan Google Calendar belum pernah berkomunikasi dengan layanan asli (membutuhkan kredensial); SUS belum diukur; Firefox/Safari belum diuji; TLS dan `frame-ancestors` dikonfigurasi saat deployment; satu instance server (multi-instance membutuhkan adapter Redis dan penguncian scheduler).

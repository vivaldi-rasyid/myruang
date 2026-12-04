# ERD — MyRuang (Unit 4.1)

Sumber kebenaran: `backend/prisma/schema.prisma` + bagian RAW SQL di `backend/prisma/migrations/20261204094240_init/migration.sql`. PostgreSQL 16. Waktu disimpan sebagai `timestamp(3)` = **UTC** (tampilkan WIB di klien).

```mermaid
erDiagram
  users ||--o{ reservations : "memesan"
  users ||--o{ reports : "melapor"
  users ||--o{ reports : "meninjau (admin)"
  users ||--o{ saved_rooms : ""
  users ||--o{ search_history : ""
  users ||--o{ notifications : ""
  users ||--o{ device_tokens : ""
  users ||--o{ room_status_events : "crowdsourcing"
  users ||--o{ audit_logs : "aktor"
  buildings ||--o{ rooms : ""
  rooms ||--o{ room_facilities : ""
  facilities ||--o{ room_facilities : ""
  rooms ||--o{ room_images : ""
  rooms ||--o{ room_status_events : ""
  rooms ||--o{ reservations : ""
  rooms ||--o{ reports : ""
  rooms ||--o{ saved_rooms : ""
  rooms ||--o{ anomaly_flags : ""
  reservations ||--o{ anomaly_flags : ""
  calendar_configs ||--o{ calendar_mappings : ""
  rooms ||--o{ calendar_mappings : ""
  calendar_configs ||--o{ calendar_events : ""
  rooms ||--o{ calendar_events : ""
```

## Tabel (20) + 1 view
| Tabel | Keterangan |
|---|---|
| users | role STUDENT/ADMIN, `is_active` (nonaktif), `deleted_at` (soft delete, A-4), `must_change_password` |
| buildings, rooms, facilities, room_facilities, room_images | inventaris; `rooms.qr_code` unik (HW-1); `rooms.deleted_at` soft delete |
| room_status_events | log status per sumber + `priority` + `expires_at` (TTL status manual, A-5). Status akhir = fungsi turunan (A-8), tidak ada kolom status di `rooms` |
| reservations | booking & walk-in; `check_in_verified` (QR, A-12), `auto_checked_out`, `purpose` (A-15) |
| calendar_configs, calendar_mappings, calendar_events | integrasi kalender (A-17); kredensial OAuth hanya terenkripsi (`credentials_enc`) |
| reports | laporan ketidaksesuaian + moderasi PENDING/VALID/INVALID |
| saved_rooms, search_history, notifications, device_tokens | fitur pendukung mobile |
| audit_logs | append-only (trigger) |
| anomaly_flags | FR-X02 deteksi anomali |
| settings | key/value runtime (TTL status manual 30 mnt, check-in dibuka 15 mnt sebelum, durasi maks 240 mnt, reminder 10 mnt) |
| **view** room_usage_daily | sesi & jam pemakaian per ruangan per hari (WIB) untuk P010 |

## Constraint penting (dites di `backend/tests/constraints.test.ts`)
| Aturan | Mekanisme |
|---|---|
| Tidak ada double-booking | `EXCLUDE USING gist (room_id WITH =, tsrange(starts_at, ends_at,'[)') WITH &&) WHERE status IN (CONFIRMED, CHECKED_IN)` (ekstensi `btree_gist`) — reservasi bersebelahan boleh, CANCELLED/NO_SHOW/COMPLETED tidak memblokir |
| Waktu valid | `ends_at > starts_at`; durasi ≤ 4 jam (A-6); `checked_out_at ≥ checked_in_at` |
| Ruangan | `capacity > 0`, `floor` −2…50, `UNIQUE(building_id, number)` |
| Email | huruf kecil semua (`users_email_lowercase`) |
| Laporan | status ≠ PENDING wajib punya `reviewed_at`; PENDING tidak boleh punya peninjau |
| Audit | trigger menolak UPDATE/DELETE/TRUNCATE |
| FK | `Restrict` untuk gedung→ruangan, ruangan/user→reservasi/laporan (riwayat tidak hilang); `Cascade` untuk data turunan (fasilitas, gambar, saved, notifikasi) |

## Catatan keputusan
- Soft delete ruangan tetap menahan `(building, number)` (restore, bukan buat ulang). Jika butuh pakai ulang nomor: ganti ke partial unique index di migrasi berikutnya.
- Prioritas status (`priority`): ADMIN 100 · CHECKIN 80 · MANUAL 60 · RESERVATION 40 · CALENDAR 30; logika turunan ada di service Fase 5/6, bukan di DB.
- Seed (`npm run prisma:seed`): 4 gedung, 8 fasilitas, 20 ruangan, 3 admin + 40 mahasiswa (1 nonaktif), ±830 reservasi 30 hari terakhir (tanpa tumpang-tindih), 15 laporan (7 menunggu), kalender tiruan, audit, anomali. Deterministik; jalankan pada DB bersih. Kata sandi seed dari `SEED_PASSWORD` di `backend/.env` (dev saja).

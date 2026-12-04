# 03 — Requirements Traceability Matrix (RTM)

Kolom: kebutuhan → use case/layar DPPL → entitas/kelas → modul backend → endpoint (rencana) → layar Flutter/Admin → test case → fase.
Status semua: ⬜ belum (akan diperbarui di PROJECT_PROGRESS.md).

## 1. Fungsional
| Req | Use Case / Layar | Entitas / Kelas | Backend (modul · endpoint) | UI | Test | Fase |
|---|---|---|---|---|---|---|
| FR-U01 | UC1 · P001 | rooms, facilities, search_history | rooms · `GET /rooms?building&floor&minCapacity&facilities[]&q&onlyAvailable`, `GET /rooms/:id`, `GET /buildings`, `GET /facilities`, `GET/PUT/DELETE /me/saved-rooms`, `GET/DELETE /me/search-history` | M: Search, Filter sheet, Room card | TC-U01-01..06 (hasil, kosong→pesan, kombinasi filter, SQLi, perf<2s) — ✅ backend 5B (`tests/api/rooms.test.ts`); UI ⬜ | 5B ✅, 6C ⬜ |
| FR-U02 | UC2 · P002 | rooms, room_status (derived), reservations, calendar_events | status · `GET /rooms/:id/status`, WS `room:status` | M: Home, Detail, badge realtime | TC-U02-01..05 (update tanpa refresh ≤1s, Reserved+rentang, 500 klien) — ✅ backend 5C (`status.test.ts`, `realtime.test.ts`; 500 klien = Fase 9) | 5C ✅, 6D ⬜ |
| FR-U03 | UC3 · P003 | room_status_events | status · `POST /rooms/:id/status` {action: enter/leave/confirm} | M: Detail (Saya Masuk/Keluar/Confirm Occupied) | TC-U03-01..05 (timestamp, confirm, TTL, konflik, admin priority) — ✅ backend 5C (`status.test.ts`); + `PUT/DELETE /admin/rooms/:id/status` | 5C ✅, 6D ⬜ |
| FR-U04 | UC4 · P004 | reservations, notifications, device_tokens | checkin · `POST /checkins`, `GET /checkins/active`, `POST /checkins/:id/checkout`; booking: `POST /reservations`, `GET /reservations/mine`, `GET /reservations/:id`, `POST /reservations/:id/cancel`, `GET /rooms/:id/availability`, `GET /admin/reservations`, `POST /admin/reservations/:id/cancel`; job sweeper (auto-checkout, no-show); reminder = 5E | M: Check-in/out, QR scan, countdown | TC-U04-01..07 (normal, early out membatalkan reminder, auto-out, push) — ✅ backend 5C+5E (`checkins.test.ts`, `push-reminders.test.ts`); push FCM belum diuji ke FCM sungguhan | 5C ✅, 5E ✅, 6D ⬜ |
| FR-U05 | UC5 · P005 | reports | reports · `POST /reports` (multipart foto), `GET /reports/mine`, `GET /reports/:id`, `DELETE /reports/:id`; notifikasi: `GET /notifications`, `…/unread-count`, `POST …/read`, `POST …/read-all` | M: Report page, popup sukses, batal | TC-U05-01..04 — ✅ backend 5D (`reports.test.ts`) | 5D ✅, 6E ⬜ |
| FR-U06 | UC6 · P006 | calendar_events, calendar_configs | calendar · `GET /schedule?date`, `GET /schedule/month`, `/admin/calendars` (CRUD, pemetaan, sync), job sync, merge service | M: Schedule page, popup gagal-kalender | TC-U06-01..05 (merge, API gagal→fallback+peringatan, tanpa config) — ✅ backend 5E (`calendar.test.ts`; adapter Google belum diuji ke Google sungguhan) | 5E ✅, 6E ⬜ |
| FR-A01 | UC7 · P007 | rooms, buildings, facilities, audit_logs | rooms-admin · `GET/POST/PUT/DELETE /admin/rooms`, `POST/DELETE /admin/rooms/:id/images` | A: Rooms list/form/hapus-konfirmasi | TC-A01-01..05 (validasi, konfirmasi, tercermin di app) — ✅ backend 5B (`tests/api/admin-rooms.test.ts`); konfirmasi hapus = klien — ✅ UI 7B (`admin/src/features/rooms/rooms.test.tsx`, 17 tes) | 5B ✅, 7B ✅ |
| FR-A02 | UC8 · P008 | reports, room_status_events, anomaly_flags, notifications | moderation · `GET /admin/moderation`, `POST /admin/reports/:id/{valid,invalid}`, validasi check-in | A: Moderasi (tab, kartu, foto, Valid/Invalid, kosong) | TC-A02-01..05 — ✅ backend 5D (`reports.test.ts`, `notifications.test.ts`); + `GET /admin/reports/:id`, `GET /admin/anomalies`, `POST /admin/anomalies/:id/resolve` | 5D ✅, 7C ✅ (UI: `admin/src/features/moderation/moderation.test.tsx`, 7 tes) |
| FR-A03 | UC9 · P009 | users, audit_logs | users · `GET/POST/PUT/DELETE /admin/users`, `PATCH …/active` | A: User management | TC-A03-01..06 (tambah, ubah, nonaktifkan→tak bisa login, hapus konfirmasi) | 5A ✅, 7C ✅ (UI: `admin/src/features/accounts/accounts.test.tsx`, 10 tes) |
| FR-A04 | UC10 · P010 | reservations, room_usage_stats | analytics · `GET /admin/reports/utilization`, `…/utilization/export?format=xlsx|csv`, `GET /admin/reports/crowdsourcing`, `GET /admin/dashboard` | A: Utilization (filter, tabel, grafik, Export) | TC-A04-01..05 (filter, kosong, xlsx valid) — ✅ backend 5E (`analytics.test.ts`); PDF tidak dibuat | 5E ✅, 7D ✅ (UI: `admin/src/features/reports/reports.test.tsx` 5 tes + `dashboard.test.tsx` 3 tes; ekspor Excel/CSV, PDF tidak ada) |

## 2. Non-Fungsional
| Req | Implementasi | Verifikasi | Fase |
|---|---|---|---|
| NFR-U01 | Design system konsisten, responsif, a11y | SUS ≥80 (≥5 responden), audit kontras | 3, 9 |
| NFR-P01 | Index DB, cache status, WS broadcast | k6: p95 <2 s REST; latensi WS ≤1 s | 9 |
| NFR-S01 | HTTPS/TLS≥1.2 (reverse proxy), JWT, RBAC, rate-limit, Helmet, validasi Zod | Tes 401/403, scan header, tes SQLi/XSS dasar | 5A, 9 |
| NFR-C01 | Flutter minSdk 29 / iOS 13; admin evergreen browser | Uji emulator & browser | 6A, 9 |
| NFR-SC01 | Stateless API, pooling, Socket.IO adapter-ready | k6 500 VU/ koneksi | 9 |

## 3. Kebutuhan Bab 4 SKPL (diturunkan)
| ID | Kebutuhan | Implementasi | Test | Fase |
|---|---|---|---|---|
| UI-1/UI-2 | <1 s & one-tap | Tombol aksi tunggal besar di Detail | widget test + ukur | 6D |
| UI-3 | Filter multi-dimensi | Filter sheet | TC-U01 | 6C |
| UI-4 | Dashboard grafik + tabel fleksibel | Recharts + TanStack Table | e2e Playwright | 7D |
| HW-1 | QR/Barcode scan | `mobile_scanner`; QR berisi `myruang://room/{id}`; admin dapat cetak QR | TC-U04-QR | 6D ✅, 7B ✅ (generator QR: tampil/unduh PNG/cetak; isi QR = kode `MRQ-…` ruangan, bukan `myruang://room/{id}`, sesuai kontrak backend 5C) |
| HW-2 | Push notification | FCM + local notif | TC-U04-push | 5E, 6D |
| SW-1 | Google Calendar OAuth2 | adapter (refresh token; **belum diuji ke Google**) + mock ✅ | TC-U06 | 5E ✅ |
| COM-1 | WebSocket | Socket.IO ✅ (`plugins/realtime.ts`) | TC-U02 | 5C ✅ |
| COM-2 | TLS≥1.2 | konfigurasi deploy | NFR-S01 | 9 |
| COM-3 | Konflik timestamp + prioritas admin | resolver status ✅ (`lib/room-status.ts`) | TC-U03-04 | 5C ✅ |
| FR-X01 (AI-1) | Prediksi keterisian | agregasi historis jam×hari → probabilitas; `GET /rooms/:id/prediction` | ✅ `insights.test.ts` (unit + integrasi) | 5E ✅, 6E ⬜ |
| FR-X02 (AI-2) | Deteksi anomali | aturan durasi/frekuensi → `anomaly_flags` → antrean moderasi | ✅ `insights.test.ts` | 5E ✅ |
| FR-X03 (AI-3) | Rekomendasi cerdas | skoring (preferensi, riwayat, kapasitas, jarak, ketersediaan); `GET /rooms/recommendations` | ✅ `insights.test.ts` | 5E ✅, 6C ⬜ |

## 4. Pendukung dari tabel UI DPPL (tanpa FR eksplisit)
Riwayat pencarian (P001) · Saved/bookmark (P002/P006) · Customer service (P002) · Carousel foto & peta (P003) · Booking Book Now (P003→P004) · Login/logout/profil (kelas User.login/logout/updateProfil) · Notifikasi in-app · Audit log.

## 5. Cakupan kelas DPPL 3.3
User(C01)→users · Admin(C02)→users.role · Ruangan(C03)→rooms · Reservasi(C04)→reservations · Laporan(C05)→reports · RuanganController(C06)→rooms/status modul · ReservasiController(C07) · AdminController(C08) · RuanganView(C09)/ReservasiView(C10) → layar Flutter. Operasi cariRuangan/lihatStatusRuangan/checkIn/checkOut/moderasiData/generateLaporan/validasiData/kelolaAkunUser/kirimLaporan/validasiLaporan/buatReservasi/batalkanReservasi → semua terpetakan di tabel §1.

# 01 — Analisis SKPL & DPPL (Phase 0)

Sumber: `SKPL.pdf` (34 hlm) dan `DPPL.pdf` (52 hlm). Teks mentah hasil ekstraksi ada di `docs/source/*.txt`.
Catatan: gambar mockup UI & sequence/class diagram di PDF tidak terbaca sebagai teks; yang dianalisis adalah tabel deskripsi objek UI + teks. Mockup bergambar perlu dicek manual oleh tim saat Phase 3 (lihat Risiko R-1).

## 1. Perubahan Nama: Tempat-In → MyRuang
| Lokasi | Perubahan |
|---|---|
| Judul SKPL/DPPL, header/footer (`SKPL-TEMPAT-IN`, `DPPL-TEMPATIN`) | `SKPL-MYRUANG`, `DPPL-MYRUANG` |
| Semua teks "Tempat-In", "Tempatin", "Tempat-in" (SKPL 1.1, 1.3, 2.1, 2.2, 2.4, 2.5, 3.2.1.6 langkah 3; DPPL 1.1, 1.2, 1.4, 2.1) | "MyRuang" |
| Kode: nama package/app, `applicationId` (`id.myruang.app`), title, splash, README, nama DB (`myruang`), env, Docker, repo | MyRuang |
| Dokumen revisi | Tulis di Daftar Perubahan: "Rev B – Rename Tempat-In → MyRuang; ganti stack" |
| Pengecualian | Hanya `PROJECT_PROGRESS.md` / dokumen ini yang boleh menyebut "Tempat-In" (riwayat) |
Verifikasi akhir: `grep -ri "tempat-in\|tempatin"` harus kosong selain file riwayat.

## 2. Teknologi Lama yang Diganti
| Dokumen lama | Keputusan baru |
|---|---|
| "Web & mobile hybrid" (SKPL 2.4, DPPL 2.1) | Mobile **Flutter** (Android 10+/iOS 13+); admin = web dashboard terpisah |
| Backend Node.js **atau** Laravel (SKPL 2.4) | Node.js + TypeScript (lihat doc 02) |
| MySQL (SKPL 2.4, DPPL 2.2 #11) | PostgreSQL (doc 02) |
| Client Web App untuk mahasiswa (DPPL komponen #2) | Opsional via Flutter Web build (prioritas rendah); admin web wajib |
Yang **tidak** berubah: REST API, WebSocket/server push, HTTPS/TLS ≥1.2, SSO (via adapter), Google Calendar OAuth2, FCM push, QR scan, semua FR/NFR.

## 3. Aktor & Hak Akses
| Aktor | Platform | Hak akses |
|---|---|---|
| Mahasiswa (User) | Flutter app | login; cari ruangan; lihat status; update status manual (Saya Masuk/Keluar/Confirm Occupied); check-in/out (+QR); booking; lapor ketidaksesuaian; lihat jadwal/kalender; simpan ruangan; notifikasi; profil |
| Admin (staf fasilitas) | Web dashboard | CRUD ruangan; moderasi laporan & validasi check-in (Valid/Invalid); kelola akun (tambah/ubah/nonaktifkan/hapus); laporan pemanfaatan + ekspor Excel; update status dengan prioritas lebih tinggi |
| Sistem | background | auto check-out, push reminder, sync kalender, deteksi anomali, prediksi |
| Google Calendar (eksternal) | OAuth 2.0 | sumber reservasi organisasi |
| Layanan SSO Tel-U (eksternal) | — | autentikasi (lihat A-1) |

## 4. Kebutuhan Fungsional (SKPL 3.1.1)
| Kode | Kebutuhan | Use case / Layar |
|---|---|---|
| FR-U01 | Cari ruangan real-time by lokasi, kapasitas, fasilitas | UC1 / P001 |
| FR-U02 | Status Available/Occupied(/Reserved) real-time tanpa refresh | UC2 / P002 |
| FR-U03 | Crowdsourcing "Saya Masuk/Saya Keluar/Confirm Occupied" | UC3 / P003 |
| FR-U04 | Check-in/out, catat waktu, reminder otomatis (mis. 10 mnt sebelum), auto check-out | UC4 / P004 |
| FR-U05 | Lapor ketidaksesuaian (jenis, catatan, foto) | UC5 / P005 |
| FR-U06 | Integrasi kalender organisasi, merge dengan reservasi internal, fallback jika gagal | UC6 / P006 |
| FR-A01 | CRUD data ruangan (nomor, gedung, kapasitas, fasilitas) + konfirmasi hapus + validasi | UC7 / P007 |
| FR-A02 | Moderasi laporan & validasi check-in (Setujui/Tolak), notifikasi ke user | UC8 / P008 |
| FR-A03 | Kelola akun user (tambah, ubah, nonaktifkan, hapus; konfirmasi) | UC9 / P009 |
| FR-A04 | Laporan pemanfaatan (filter tanggal & ruangan, tabel, grafik, ekspor Excel) | UC10 / P010 |

## 5. Kebutuhan Non-Fungsional
| Kode | Target | Cara verifikasi |
|---|---|---|
| NFR-U01 | Intuitif, konsisten, responsif mobile+desktop; SUS ≥ 80 | Uji usability + kuesioner SUS (≥5 responden) |
| NFR-P01 | Tampil status ≤ 2 dtk; sinkron real-time ≤ 1 dtk (SKPL 4.1: muat < 1 dtk) | k6/autocannon + ukur latensi WebSocket |
| NFR-S01 | HTTPS/TLS ≥1.2; data hanya untuk user terautentikasi | Config TLS, tes tanpa token → 401 |
| NFR-C01 | Browser Chrome/Firefox/Edge/Safari 2022+; Android 10+; iOS 13+ | minSdk 29, iOS target 13.0, uji browser admin |
| NFR-SC01 | ≥ 500 pengguna aktif bersamaan | Load test 500 koneksi WS + REST |

## 6. Kebutuhan Lain (SKPL Bab 4) — **tidak punya kode FR, tapi bersifat wajib ("harus")**
| ID (usulan) | Isi | Sumber |
|---|---|---|
| UI-1 | Muat status < 1 dtk | 4.1.1 |
| UI-2 | Aksi status **one-tap**, tombol mencolok | 4.1.2 |
| UI-3 | Filter multi-dimensi (lokasi, kapasitas, peralatan) | 4.1.3 |
| UI-4 | Dashboard admin: grafik pemanfaatan + tabel moderasi fleksibel | 4.1.4 |
| HW-1 | **Scan QR/Barcode** ruangan untuk identifikasi & mulai check-in | 4.2.1 |
| HW-2 | **Push notification** peringatan checkout | 4.2.2 |
| SW-1 | Google Calendar via OAuth 2.0 (baca & impor reservasi) | 4.3.1 |
| COM-1 | WebSocket / Server Push | 4.4.1 |
| COM-2 | TLS ≥ 1.2 | 4.4.2 |
| COM-3 | Resolusi konflik: timestamp + **prioritas Admin** | 4.4.3 |
| AI-1 | **Prediksi** probabilitas keterisian ruangan di waktu mendatang | 4.5.1 |
| AI-2 | **Deteksi anomali** (mis. durasi check-in tak wajar) → flag ke admin | 4.5.2 |
| AI-3 | **Rekomendasi ruangan** berdasar riwayat & preferensi | 4.5.3 |

## 7. Alur Bisnis Utama
1. Login (SSO/adapter) → Home: daftar/peta ruangan + status real-time.
2. Cari (lokasi/kapasitas/fasilitas) → hasil daftar; kosong → pesan "Pencarian tidak menemukan hasil. Mohon ubah kriteria."
3. Detail ruangan → status (Available/Occupied/Reserved + rentang waktu) → "Saya Masuk"/"Saya Keluar"/"Confirm Occupied"/Book Now/Lapor.
4. Check-in (QR atau tombol) → hitung waktu check-out asumsi → jadwalkan push (10 mnt sebelum) → check-out manual / early / **auto check-out** (+ notif opsional).
5. Lapor → admin moderasi (Valid/Invalid) → status ruangan diperbaiki → notifikasi ke pelapor.
6. Status final = merge(status manual/check-in, reservasi internal, event Google Calendar); kalender gagal → fallback internal + peringatan "Data kalender organisasi tidak dapat dimuat." Kalender tidak dikonfigurasi → jalan normal tanpa data eksternal.
7. Admin: CRUD ruangan, kelola user, moderasi, laporan + Excel ("Laporan berhasil diekspor."; kosong: "Pencarian tidak menemukan hasil.").

## 8. Entitas & Database (turunan SKPL class diagram + DPPL 3.3)
DPPL hanya mendaftar: User, Admin, Ruangan, Reservasi, Laporan. Hasil analisis menambah (diperlukan agar fitur jalan):
`users(role)`, `buildings`, `rooms`, `facilities`, `room_facilities`, `room_images`, `room_status_events` (log crowdsourcing: manual/checkin/calendar/admin + timestamp + source priority), `reservations` (booking & walk-in; waktu_mulai/selesai/checkin/checkout/purpose/status), `calendar_events`, `calendar_configs`, `reports` (jenis, deskripsi, foto, status pending/valid/invalid, admin_id), `saved_rooms`, `search_history`, `notifications`, `device_tokens`, `audit_logs`, `anomaly_flags`, `room_usage_stats` (opsional/materialized view). Constraint: FK, CHECK kapasitas>0, UNIQUE room(number,building), exclusion constraint anti-overlap reservasi, soft-delete user.

## 9. Arsitektur Komponen (DPPL 2.2) → Implementasi
| Komponen DPPL | Implementasi MyRuang |
|---|---|
| Client Mobile | Flutter app |
| Client Web | Admin dashboard (React) + (opsional) Flutter Web |
| Authentication Module | auth module (JWT access+refresh, RBAC, SSO adapter) |
| Room Management | rooms/buildings/facilities module |
| Booking & Check-in | reservations/checkin module + scheduler (auto checkout) |
| Crowdsourcing & Validation | status events + reports/moderation module |
| Reporting & Analytics | analytics module + exceljs export |
| Notification | FCM + in-app notifications + jobs |
| Calendar Integration | Google Calendar adapter + sync job + merge service |
| Backend API Server | Node.js REST + Socket.IO |
| Database | PostgreSQL |

## 10. Daftar Layar (DPPL P001–P010 + hasil analisis)
**Mobile (mahasiswa):** P001 Searching (search, filter, riwayat, filter tag, room card) · P002 Home (rekomendasi, saved, customer service, nav) · P003 Detail Ruangan (carousel, fasilitas, peta, report, Book Now, tombol status) · P004 Check-in/out (waktu, tombol Check Out) · P005 Report Room (dropdown, deskripsi, foto, Send Report, popup sukses) · P006 Schedule (kalender bulanan, Available Room, See all, popup gagal kalender).
**Tambahan wajib hasil analisis:** Splash/Onboarding, Login, Filter sheet, Booking form (waktu, tujuan), QR Scanner, Peta digital kampus (SKPL 2.2), Saved rooms, My bookings/riwayat, Notifikasi, Profil & pengaturan (+logout), Customer Service, See-all list, empty/loading/error/success states.
**Admin (web):** Login, Dashboard (grafik), P007 Manajemen Ruangan (list/search/filter/edit/form/hapus-konfirmasi), P008 Moderasi (tab Crowdsourcing, kartu laporan, foto, Valid/Invalid, detail), P009 User Management (tab User/Room, tambah/edit/hapus/nonaktif), P010 Room Utilization (tab Utilization/Crowdsourcing, filter, Export Excel), Pengaturan kalender, Audit log.

## 11. Ketidakjelasan / Inkonsistensi & Keputusan yang Diusulkan
> Perlu persetujuan Anda (ditandai ⚠). Sisanya saya terapkan sebagai default yang aman.

| # | Masalah di dokumen | Usulan keputusan |
|---|---|---|
| A-1 ⚠ | SSO Tel-U tidak bisa diakses mahasiswa umum | Auth berlapis: `AuthProvider` interface; implementasi default = email kampus (`@student.telkomuniversity.ac.id`/`@telkomuniversity.ac.id`) + password (bcrypt) + JWT; adapter OIDC SSO siap dipasang (mock di dev). Admin menambah akun dengan password (sesuai UC9 step 5) |
| A-2 ⚠ | Judul "Booking" & P003 "Book Now→P004", tetapi tak ada FR booking; definisi Admin "menyetujui pemesanan" | Implementasi booking mandiri (auto-confirmed bila tak bentrok) + admin dapat membatalkan/override. Approval manual = fitur opsional (flag konfigurasi) |
| A-3 | Istilah status campur: Available/Occupied/Reserved vs Tersedia/Digunakan/Dipesan; "Occupied (Manual)" | 1 enum: `AVAILABLE`, `OCCUPIED` (+`source`: manual/checkin/admin), `RESERVED`; label UI Indonesia |
| A-4 | FR-A03 hanya aktif/nonaktif, UC9 tambah/ubah/nonaktif/hapus; DPPL P009 ada Remove | Implementasi semua; hapus = soft delete + audit |
| A-5 | Crowdsourced status tidak punya masa berlaku | TTL: status manual kedaluwarsa (default 30 mnt tanpa "Confirm Occupied") → kembali ke turunan reservasi/kalender; konfigurable |
| A-6 | Durasi "waktu check-out asumsi" tak ditentukan | User pilih durasi saat check-in (default 60 mnt, maks 4 jam); reminder 10 mnt sebelum |
| A-7 | Algoritma DPPL 3.4.1: hanya `status='Available'` & string concat (SQL injection), fasilitas `LIKE` pada satu kolom | Parameterized query; fasilitas tabel ternormalisasi; hasil menampilkan semua status dengan filter "hanya tersedia" |
| A-8 | 3.4.3: sync kalender menimpa status ke Available bila di luar event | Status diturunkan (derived) dari prioritas: Admin > check-in aktif > manual > kalender/reservasi > default Available; tidak menimpa langsung |
| A-9 | DPPL: label layar P007/P008 tertukar ("Pencarian Ruangan Real-Time" utk Manajemen Ruangan; "Tampilan Status" utk Moderasi); tabel identifikasi #8 & #10 menyalin #7/#9 | Gunakan nama fungsional benar: P007 Manajemen Ruangan, P008 Moderasi & Validasi |
| A-10 | Form laporan DPPL punya kategori fasilitas (AC rusak, lampu mati, kebersihan) + foto, SKPL: "status tidak sesuai" | Kategori gabungan: Status tidak sesuai, AC/Lampu rusak, Kebersihan, Lainnya; foto opsional |
| A-11 | SKPL 4.5 (prediksi, anomali, rekomendasi) tak ada di FR/DPPL/RTM | Dimasukkan sebagai FR turunan **FR-X01–X03** dengan heuristik/statistik sederhana (bukan ML berat): frekuensi historis per jam-hari; aturan durasi (>3σ / >4 jam / <2 mnt); skor skor kecocokan |
| A-12 | Prasyarat check-in "berada secara fisik" tak ada mekanisme | QR scan ruangan sebagai bukti (SKPL 4.2.1); tombol manual tetap tersedia, ditandai `verified=false` bila tanpa QR |
| A-13 | Fitur UI di tabel DPPL tanpa FR: riwayat pencarian, saved/bookmark, customer service, carousel foto, peta | Diimplementasikan sebagai fitur pendukung (customer service = halaman FAQ + kontak/mailto) |
| A-14 | Konflik update bersamaan | Server timestamp + optimistic ordering; prioritas Admin; semua event di-log |
| A-15 | Tabel P010 "digunakan untuk apa" | Field `purpose` pada reservasi/check-in |
| A-16 | Dashboard SKPL 4.1.4 minta grafik, UC10 hanya tabel | Tabel + grafik (bar per ruangan, line per hari, heatmap jam) |
| A-17 | Kalender: "Google Calendar" vs "kalender digital organisasi (jika ada)" | Adapter Google Calendar; admin memetakan kalender→ruangan; mock calendar untuk dev/demo |
| A-18 | Dokumen sebut "Admin menerima notifikasi" tanpa kanal | Notifikasi in-app dashboard (badge) + WebSocket |

## 12. Risiko
- **R-1** Mockup bergambar di PDF tak terbaca otomatis → desain baru dibuat dari tabel objek UI; tim diminta konfirmasi visual awal.
- **R-2** Google Calendar OAuth & FCM butuh akun/kunci Google (tidak boleh di-hardcode) → disiapkan mock + panduan konfigurasi.
- **R-3** Load test 500 user pada mesin lokal terbatas → ukur relatif, dokumentasikan.
- **R-4** Cakupan besar vs usage limit → roadmap dipecah ≤ 1 sesi/unit (doc 04).

# Panduan & Skrip Demo MyRuang (±10 menit)

Dirancang untuk presentasi tugas IMPAL: menunjukkan **use case UC1–UC10** dari SKPL/DPPL secara berurutan. Semua langkah sudah diuji otomatis (E2E 9.3), tetapi **gladi bersih sekali** sebelum tampil.

## 1. Persiapan (sekali, ±10 menit)
```powershell
# 1) Database
cd infra; copy .env.example .env     # isi POSTGRES_PASSWORD
docker compose up -d db
# 2) Backend
cd ..\backend; copy .env.example .env  # isi DATABASE_URL (sesuai infra/.env), JWT secret, SEED_PASSWORD
npm i
npx prisma migrate deploy
npm run prisma:seed                    # data demo RELATIF terhadap waktu seed (status/jadwal = "hari ini")
npm run dev                            # http://localhost:3000  (dokumentasi API: /docs)
# 3) Admin web
cd ..\admin; npm i; npm run dev        # http://localhost:5173
```
- **Data segar untuk tiap presentasi:** seed membuat reservasi/laporan/status relatif terhadap waktu seed. Bila sudah beberapa hari, buat DB baru (`npx prisma migrate reset` — menghapus semua data dev, butuh keputusan Anda) lalu seed ulang.
- **Akun:** admin `admin.demo@telkomuniversity.ac.id`; mahasiswa mis. `aulia.rahma@student.telkomuniversity.ac.id` — kata sandi = nilai `SEED_PASSWORD` (default dev jika tak diisi: lihat `backend/prisma/seed.ts`).
- **Aplikasi mobile (gunakan APK *debug* untuk demo lokal):** Android hanya mengizinkan HTTP polos (tanpa TLS) pada build debug; APK *release* hanya bisa menghubungi server HTTPS.
  - **Emulator Android:** `cd mobile; flutter build apk --debug` → `build/app/outputs/flutter-apk/app-debug.apk` (alamat bawaan `http://10.0.2.2:3000` = host dari emulator). Instal: `adb install -r app-debug.apk`.
  - **HP fisik:** bangun dengan alamat laptop di jaringan yang sama: `flutter build apk --debug --dart-define=API_BASE_URL=http://192.168.1.10:3000`, lalu izinkan firewall port 3000. Atau `flutter run --dart-define=API_BASE_URL=http://<IP>:3000` dengan HP tersambung USB.
  - **APK release (HTTPS):** `flutter build apk --release --dart-define=API_BASE_URL=https://<domain-server>` — setelah backend dipasang di balik HTTPS. Penandatanganan memakai kunci debug (belum ada keystore rilis).
  - Tanpa perangkat: tampilkan **video rekaman** atau jalankan `flutter test integration_real/app_e2e_test.dart` (UI utuh ↔ backend nyata) sebagai bukti.
- **QR untuk check-in:** di admin → Ruangan → ikon QR pada ruangan yang akan dipakai → **tampilkan di layar kedua / cetak**; HP memindainya.
- **Push notification (FCM) dan Google Calendar nyata tidak aktif** (butuh kredensial); demo memakai notifikasi in-app dan kalender tiruan — sebutkan ini secara terbuka.

## 2. Skenario (urutan disarankan)
| Menit | Use case | Peran | Langkah | Yang ditunjukkan / jawaban bila ditanya |
|---|---|---|---|---|
| 0:00 | Pengantar | – | Slide: masalah (cari ruangan 30–60 mnt), solusi, arsitektur 1 gambar | DPPL §2.1 |
| 1:00 | Autentikasi | Admin (web) | Login `admin.demo` → Dashboard | Hanya admin yang bisa masuk web; akun dibuat admin (tanpa registrasi mandiri) |
| 1:30 | **UC9** Kelola akun | Admin | Akun → Tambah akun mahasiswa baru → tampilkan **sandi sementara** | Sandi tampil sekali; wajib ganti saat login pertama |
| 2:30 | Login pertama | Mahasiswa (HP) | Login dengan sandi sementara → layar **ganti sandi** → Beranda | Bug yang ditemukan E2E (9.3) dan sudah diperbaiki |
| 3:30 | **UC7** Kelola ruangan | Admin | Ruangan → Tambah ruangan → **QR** → tampilkan | QR berisi kode `MRQ-…`; hapus butuh konfirmasi |
| 4:30 | **UC1** Cari | Mahasiswa | Tab Cari → filter kapasitas/fasilitas → hasil dengan status ikon+label | Pencarian berfilter + riwayat |
| 5:00 | **UC2** Status real-time | Mahasiswa + Admin | Buka Detail ruangan di HP; di web admin ubah status → badge HP berubah **tanpa refresh** | Latensi terukur p99 55 ms (load test 504 koneksi) |
| 5:45 | **UC3** Crowdsourcing | Mahasiswa | "Saya masuk" → Terisi → "Saya keluar" | TTL 30 menit; admin berprioritas lebih tinggi |
| 6:15 | **UC4** Booking + Check-in | Mahasiswa | Pesan slot → konflik ditolak → **Check-in dengan QR** (pindai QR dari layar admin) → sesi aktif → Check Out | Tanpa double-booking (constraint DB); pengingat 10 mnt, auto check-out |
| 7:30 | **UC5** Lapor | Mahasiswa | Lapor "status tidak sesuai" + foto | Kategori + foto opsional |
| 8:00 | **UC8** Moderasi | Admin | Moderasi → buka laporan → **Valid** (status ruangan terkoreksi) atau Tidak valid + alasan → notifikasi muncul di HP | Pelapor diberi tahu; audit log mencatat |
| 8:45 | **UC6** Kalender | Admin → Mahasiswa | Kalender → sinkron kalender tiruan → HP: tab Kalender menampilkan jadwal | Fallback "STALE" bila sinkron gagal |
| 9:15 | **UC10** Laporan | Admin | Laporan → KPI, grafik, heatmap → **Ekspor Excel** | Excel/CSV (tanpa PDF) |
| 9:45 | Penutup | – | Slide: pengujian (246+110+78 tes, E2E 19/19, 504 koneksi), keterbatasan | Jujur soal: FCM/Google belum dengan layanan asli, SUS belum diukur |

## 3. Cadangan bila ada masalah
| Masalah | Tindakan |
|---|---|
| Backend tak bisa terhubung ke DB | `docker compose up -d db` (Docker kadang gagal start: hapus file stale `%LOCALAPPDATA%\docker-secrets-engine\engine.sock*`, mulai ulang Docker Desktop) |
| HP tak bisa mencapai backend | Cek IP laptop, firewall port 3000, dan `--dart-define=API_BASE_URL` pada build |
| Kamera QR bermasalah | Gunakan **kode manual** pada layar scan (salin `MRQ-…` dari dialog QR admin) |
| Data demo sudah "basi" | Seed ulang (lihat §1) atau tunjukkan fitur dengan data yang dibuat langsung di demo |
| Semua gagal | Putar rekaman demo; tunjukkan hasil `npm test`, `npx playwright test` (folder `e2e/`) sebagai bukti |

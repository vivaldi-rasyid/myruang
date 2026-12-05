# MyRuang

Aplikasi untuk memantau dan memesan ruangan kosong di Telkom University secara real-time.

Mencari ruang kelas atau ruang belajar yang kosong biasanya berarti berkeliling gedung. MyRuang menampilkan status setiap ruangan (**Tersedia**, **Dipesan**, **Terisi**) yang diperbarui langsung dari kombinasi data kalender, pemesanan, check-in, dan laporan pengguna.

## Fitur

**Aplikasi mobile (mahasiswa)**
- Pencarian ruangan dengan filter gedung, kapasitas, dan fasilitas
- Status ruangan real-time dan prediksi keramaian per jam
- Pemesanan ruangan tanpa bentrok jadwal
- Check-in dan check-out dengan QR code atau kode manual
- Pelaporan status ruangan yang tidak sesuai, lengkap dengan foto
- Jadwal terpadu dengan kalender, notifikasi, dan ruangan tersimpan

**Dasbor web (admin)**
- Pengelolaan ruangan, pembuatan dan pencetakan QR code
- Moderasi laporan pengguna dan antrean anomali
- Pengelolaan akun, sinkronisasi kalender, dan audit log
- Laporan pemanfaatan ruangan dengan grafik, heatmap, dan ekspor Excel/CSV

## Tampilan

**Aplikasi mobile (mahasiswa)**

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/mobile-03-beranda.png" width="180" alt="Beranda"><br><sub>Beranda</sub></td>
    <td align="center"><img src="docs/screenshots/mobile-04-cari.png" width="180" alt="Pencarian dengan filter"><br><sub>Cari + filter</sub></td>
    <td align="center"><img src="docs/screenshots/mobile-05-detail.png" width="180" alt="Detail ruangan"><br><sub>Detail ruangan</sub></td>
    <td align="center"><img src="docs/screenshots/mobile-06-booking.png" width="180" alt="Pemesanan ruangan"><br><sub>Pemesanan</sub></td>
    <td align="center"><img src="docs/screenshots/mobile-07-jadwal.png" width="180" alt="Jadwal terpadu"><br><sub>Jadwal</sub></td>
  </tr>
</table>

**Dasbor web (admin)**

<table>
  <tr>
    <td><img src="docs/screenshots/admin-01-dashboard.png" alt="Dashboard admin"><br><sub>Dashboard</sub></td>
    <td><img src="docs/screenshots/admin-02-ruangan.png" alt="Pengelolaan ruangan"><br><sub>Pengelolaan ruangan dan QR</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/admin-03-moderasi.png" alt="Moderasi laporan"><br><sub>Moderasi laporan</sub></td>
    <td><img src="docs/screenshots/admin-04-laporan.png" alt="Laporan pemanfaatan"><br><sub>Laporan pemanfaatan</sub></td>
  </tr>
</table>

## Teknologi

| Bagian | Teknologi |
|---|---|
| Mobile | Flutter, Riverpod, go_router, Dio |
| Backend | Node.js 20+, TypeScript, Fastify 5, Zod, Prisma 6, Socket.IO |
| Admin web | React 19, Vite, TypeScript, Tailwind CSS v4, TanStack Query, Recharts |
| Database | PostgreSQL 16 (Docker Compose) |
| Pengujian | Vitest, Flutter test, Playwright |

## Struktur repositori

| Folder | Isi |
|---|---|
| `mobile/` | Aplikasi Flutter |
| `backend/` | REST API dan WebSocket (`/api/v1`), skema database, seed |
| `admin/` | Dasbor web admin |
| `infra/` | Docker Compose untuk PostgreSQL |
| `e2e/` | Pengujian end-to-end (Playwright) |
| `loadtest/` | Uji beban WebSocket |
| `docs/` | Dokumentasi, desain, dan laporan pengujian |

## Memulai

Prasyarat: Git, Docker Desktop, Node.js 20+, dan Flutter (untuk aplikasi mobile). Perintah di bawah memakai PowerShell.

```powershell
git clone https://github.com/vivaldi-rasyid/myruang.git
cd myruang
```

### Cara tercepat (Windows)

Klik dua kali **`run-demo.bat`** (atau jalankan `.\run-demo.ps1` di PowerShell). Skrip ini menyiapkan semuanya sendiri: menyalakan Docker dan database, membuat berkas `.env` bila belum ada, memasang dependensi, menyiapkan data demo (tanggal tetap 26 Des 2026), membangun versi web aplikasi mobile bila perlu, menyalakan backend dan dasbor admin, lalu membuka Chrome. Sandi dan alamat ditampilkan di akhir.

| Perintah | Fungsi |
|---|---|
| `.\run-demo.ps1` | Menjalankan semuanya (bertanya apakah data demo di-reset) |
| `.\run-demo.ps1 -Reset` | Selalu mulai dari data awal, tanpa bertanya |
| `.\run-demo.ps1 -NoReset` | Memakai data yang ada |
| `.\run-demo.ps1 -Stop` atau `stop-demo.bat` | Mematikan backend, admin, dan database |

Prasyarat tetap: Git, Docker Desktop, Node.js 20+, dan Flutter (hanya untuk membangun versi web mobile satu kali). Langkah manual di bawah ini untuk yang ingin menjalankan setiap bagian sendiri.

**1. Database**
```powershell
cd infra
copy .env.example .env     # sandi database harus sama dengan DATABASE_URL di backend
docker compose up -d db
```

**2. Backend** — http://localhost:3000, dokumentasi API di `/docs`
```powershell
cd ..\backend
copy .env.example .env
npm i
npx prisma migrate deploy
npm run prisma:seed        # data contoh, relatif terhadap waktu seed dijalankan
npm run dev
```

**3. Dasbor admin** (terminal baru) — http://localhost:5173
```powershell
cd ..\admin
npm i
npm run dev
```

**4. Aplikasi mobile** (terminal baru)
```powershell
cd ..\mobile
flutter pub get
flutter run --dart-define=API_BASE_URL=http://<IP-komputer>:3000
```
Emulator Android memakai alamat bawaan `http://10.0.2.2:3000`, jadi `--dart-define` tidak perlu diisi. Untuk HP fisik, gunakan IP komputer di jaringan yang sama, izinkan port 3000 di firewall, dan jalankan dalam mode debug (koneksi HTTP tanpa TLS hanya diizinkan pada build debug).

### Akun contoh

| Peran | Email |
|---|---|
| Admin | `admin.demo@telkomuniversity.ac.id` |
| Mahasiswa | `aulia.rahma@student.telkomuniversity.ac.id` |

Kata sandi mengikuti `SEED_PASSWORD` di `backend/.env` (nilai bawaan `.env.example`: `MyRuang-Dev-2026!`). Dasbor web hanya dapat diakses oleh admin.

### Mode demo (tanggal tetap)

Untuk peragaan, jalankan backend dengan jam yang dikunci ke **26 Desember 2026 pukul 10.00 WIB** agar data contoh tidak pernah basi dan tidak perlu di-seed ulang setiap kali:

```powershell
cd backend
npm run demo:reset   # sekali: menghapus SELURUH data lokal lalu seed untuk 26 Des 2026
npm run demo         # menggantikan `npm run dev`
```

Aplikasi mobile versi web dapat dibuka langsung di Chrome tanpa emulator: bangun sekali dengan `cd mobile; flutter build web`, lalu buka http://localhost:3000 (backend menyajikannya dari alamat yang sama). Kamera tidak tersedia di browser, jadi check-in memakai kode manual.

Mode normal (`npm run dev`) memakai jam sungguhan, dan data contohnya dibuat dengan `npm run prisma:seed` (relatif terhadap waktu seed dijalankan).

### Mereset data contoh
```powershell
cd backend
npm run demo:reset         # data tanggal demo; atau: npx prisma migrate reset (jam sungguhan)
```
Keduanya menghapus **seluruh data** di database lokal. Hentikan backend terlebih dahulu.

### Pemecahan masalah
- **Docker gagal start:** hapus `%LOCALAPPDATA%\docker-secrets-engine\engine.sock*`, lalu mulai ulang Docker Desktop.
- **Aplikasi mobile tidak terhubung ke backend:** periksa `API_BASE_URL`, IP komputer, dan firewall port 3000.
- **Kamera QR tidak berfungsi:** gunakan kode manual `MRQ-…` yang tampil di dialog QR pada dasbor admin.

## Pengujian

```powershell
cd backend; npm test            # 250 tes (membutuhkan PostgreSQL yang sudah di-migrasi dan di-seed)
cd ..\admin; npx vitest run     # 78 tes
cd ..\mobile; flutter test      # 110 tes
cd ..\e2e; npm test             # 19 skenario end-to-end
```

Uji beban: 504 koneksi WebSocket bersamaan tanpa galat, propagasi status p99 55 ms, REST p99 di bawah 0,9 detik pada 200 koneksi.

## Dokumentasi

- [Panduan demo](docs/DEMO.md): persiapan dan alur penggunaan per fitur
- [Spesifikasi dan desain perangkat lunak](docs/final/) (`.md` dan `.docx`)
- [Konvensi API](docs/design/api-conventions.md), [ERD](docs/design/erd.md), [kontrak OpenAPI](docs/api/openapi.json)
- [Laporan pengujian](docs/test/)
- [Catatan pengembangan dan keputusan teknis](PROJECT_PROGRESS.md)

## Batasan saat ini

- Notifikasi push (FCM) dan sinkronisasi Google Calendar tersedia sebagai adapter dengan mode tiruan; keduanya belum diuji ke layanan sebenarnya karena membutuhkan kredensial.
- Aplikasi mobile sudah dijalankan di emulator Android dan di Chrome (versi web), tetapi belum diuji di HP fisik. Pemindaian QR lewat kamera belum diuji ke QR sungguhan.
- Untuk produksi, backend perlu dipasang di belakang HTTPS.

## Tim

Salman Baihaqi, Muhammad Vivaldi Rasyid, Dzikra Langit Nandiasa.

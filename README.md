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

### Mereset data contoh
```powershell
cd backend
npx prisma migrate reset   # menghapus SELURUH data di database lokal, lalu menjalankan seed
```

### Pemecahan masalah
- **Docker gagal start:** hapus `%LOCALAPPDATA%\docker-secrets-engine\engine.sock*`, lalu mulai ulang Docker Desktop.
- **Aplikasi mobile tidak terhubung ke backend:** periksa `API_BASE_URL`, IP komputer, dan firewall port 3000.
- **Kamera QR tidak berfungsi:** gunakan kode manual `MRQ-…` yang tampil di dialog QR pada dasbor admin.

## Pengujian

```powershell
cd backend; npm test            # 246 tes (membutuhkan PostgreSQL yang sudah di-migrasi dan di-seed)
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
- Aplikasi mobile baru diuji melalui pengujian otomatis dan koneksi ke backend nyata; belum diuji di perangkat fisik.
- Untuk produksi, backend perlu dipasang di belakang HTTPS.

## Tim

Salman Baihaqi, Muhammad Vivaldi Rasyid, Dzikra Langit Nandiasa.

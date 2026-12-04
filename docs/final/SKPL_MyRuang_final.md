# SPESIFIKASI KEBUTUHAN PERANGKAT LUNAK (SKPL)
## MyRuang: Aplikasi Pantau dan Booking Ruangan Kosong
_(sebelumnya "Tempat-In")_

**untuk:** Mahasiswa dan Admin Fasilitas Telkom University

**Dipersiapkan oleh:**
| Nama | NIM |
|---|---|
| Salman Baihaqi | 103012400008 |
| Muhammad Vivaldi Rasyid | 103012400249 |
| Dzikra Langit Nandiasa | 103012430053 |

Program Studi S1 Informatika · Fakultas Informatika · Universitas Telkom · **Revisi B (final) — 4 Desember 2026**

---

## 1. Daftar Perubahan
| Revisi | Tanggal | Deskripsi |
|---|---|---|
| A | 2025 | SKPL awal, nama aplikasi "Tempat-In". |
| B | 4 Des 2026 | **Versi final** setelah implementasi dan pengujian. Perubahan utama: (1) nama menjadi **MyRuang**; (2) teknologi: Flutter (mobile), React (admin web), Node.js + Fastify, PostgreSQL 16 (menggantikan Laravel/MySQL); (3) autentikasi: akun email kampus + kata sandi (menggantikan SSO yang tak dapat diakses); (4) booking mandiri langsung terkonfirmasi, admin dapat membatalkan; (5) FR turunan FR-X01–X03 (fitur sistem cerdas) dan fitur pendukung dimasukkan ke dalam kebutuhan; (6) setiap use case ditulis ulang sesuai perilaku sistem yang diuji; (7) status pemenuhan NFR dilaporkan dengan hasil ukur (Bab 5). Rincian keputusan: Lampiran A. |

## 2. Daftar Isi
1 Pendahuluan · 2 Deskripsi Global · 3 Deskripsi Rinci (kebutuhan, use case) · 4 Kebutuhan Lain-lain · 5 Status Pemenuhan Kebutuhan Non-Fungsional · Lampiran A (Keputusan & Penyimpangan) · Lampiran B (Model Analisis)

---

## 1. Pendahuluan
### 1.1 Tujuan Penulisan Dokumen
Dokumen ini menjelaskan kebutuhan sistem **MyRuang** sebagaimana **telah dibangun dan diuji**, sebagai acuan pengembang, penguji, dan pihak terkait dalam pemeliharaan aplikasi. Dokumen disusun untuk menyelesaikan tugas besar mata kuliah Analisis Perancangan Perangkat Lunak (APPL/IMPAL).

### 1.2 Ruang Lingkup
Dokumen mencakup deskripsi umum sistem, kebutuhan fungsional dan non-fungsional, skenario use case, peran pengguna (mahasiswa dan admin), serta antarmuka sistem. Sistem difokuskan pada pemantauan dan peminjaman **ruang kelas/ruang belajar** di Telkom University; peminjaman fasilitas lain (laboratorium khusus, dsb.) di luar ruang lingkup.

### 1.3 Definisi, Singkatan, dan Akronim
| Istilah | Arti |
|---|---|
| MyRuang | Sistem pemantauan dan booking ruangan kosong (mobile untuk mahasiswa, web untuk admin). |
| Crowdsourcing | Pengumpulan data status ruangan dari kontribusi banyak pengguna ("Saya masuk", "Saya keluar", "Masih terisi"). |
| Mahasiswa | Pengguna aplikasi mobile; dapat mencari, memesan, check-in/out, dan melapor setelah masuk dengan akun kampus. |
| Admin | Staf manajemen fasilitas; mengelola ruangan, akun, laporan, kalender, dan melihat laporan pemanfaatan lewat web. |
| Check-in / Check-out | Mulai / selesai memakai ruangan; status ruangan menjadi *Terisi* / kembali *Tersedia*. |
| Walk-in | Check-in tanpa booking sebelumnya (ruangan sedang tersedia). |
| Status ruangan | Salah satu dari **Tersedia (Available)**, **Dipesan (Reserved)**, **Terisi (Occupied)**; dihitung dari beberapa sumber (lihat FR-U02). |
| TTL | Masa berlaku status manual (30 menit bila tak dikonfirmasi ulang). |
| QR ruangan | Kode unik per ruangan yang ditempel di pintu; dipindai sebagai bukti kehadiran saat check-in. |
| Anomali | Sesi check-in yang tidak wajar (terlalu lama/singkat/melebihi batas), ditandai otomatis untuk ditinjau admin. |
| WIB | Zona waktu tampilan (UTC+7); API dan basis data menyimpan UTC. |
| API / REST / WebSocket | Antarmuka komunikasi: HTTP JSON (`/api/v1`) dan Socket.IO untuk pembaruan status real-time. |
| SUS | System Usability Scale. |

### 1.4 Referensi
[1] Susanto & Wibowo, *Sistem Reservasi Ruang Kelas Prodi Teknik Informatika UN PGRI Kediri Berbasis Website*. · [2] Pradana & Hartanto, *Pengembangan Aplikasi Sistem Informasi Reservasi Ruangan Berbasis Website*, Transient (Undip). · [3] Rupilele & Lahallo (2023), *Perancangan dan Implementasi Sistem Informasi Pemesanan Ruangan Berbasis Web pada Universitas Victory Sorong*, Jurnal Jendela Ilmu 4(1). · [4] *Pengembangan Sistem Informasi Penjadwalan Ruang Berbasis Web Menggunakan Metode Agile Development*, ITS. · [5] Dokumen pendamping proyek: DPPL MyRuang (final), `docs/03_RTM.md`, `docs/design/api-conventions.md`, `docs/api/openapi.json`, laporan uji `docs/test/`.

---

## 2. Deskripsi Global Perangkat Lunak
### 2.1 Statement of Objective
MyRuang membantu mahasiswa Telkom University **mencari dan memesan ruangan kosong dengan cepat**. Sistem menggabungkan data crowdsourcing dari pengguna dengan data terpusat (reservasi internal, jadwal kalender organisasi, dan keputusan admin) untuk menampilkan status ruangan secara real-time. Manfaatnya: mengurangi waktu mencari ruangan, memaksimalkan pemakaian fasilitas kampus, mendukung kegiatan akademik (responsi, kelas pengganti, belajar kelompok), dan mengurangi konflik penggunaan ruangan.

### 2.2 Perspektif dan Goal
MyRuang adalah produk baru yang berdiri sendiri dan dapat membaca jadwal dari kalender organisasi. (1) Mahasiswa tidak perlu datang ke ruang roster hanya untuk mencari ruangan: cukup membuka aplikasi untuk melihat status seluruh ruangan, memesan, dan check-in dengan QR. (2) Pencarian ruangan yang semula 30–60 menit dipersingkat menjadi hitungan detik. (3) Admin memperoleh data pemanfaatan untuk perencanaan fasilitas.

### 2.3 Profil dan Kelas Pengguna
| Kelas | Platform | Hak |
|---|---|---|
| Mahasiswa | Aplikasi mobile Android/iOS | Mencari, melihat status, memperbarui status, booking, check-in/out, melapor, melihat jadwal, notifikasi, menyimpan ruangan. |
| Admin | Aplikasi web (browser desktop) | Semua fungsi pengelolaan: ruangan + QR, moderasi, akun, kalender, laporan pemanfaatan, audit log. Akun mahasiswa tidak dapat membuka aplikasi admin. |

### 2.4 Lingkungan Operasi
- **Mobile:** Flutter (Dart), Android 10+ (minSdk 29), iOS 13+.
- **Web admin:** React 19 + TypeScript (Vite, Tailwind), browser modern (Chrome, Edge, Firefox, Safari).
- **Server:** Node.js 20+, Fastify (REST `/api/v1`), Socket.IO (real-time), Prisma ORM.
- **Basis data:** PostgreSQL 16. **Notifikasi push:** Firebase Cloud Messaging (FCM). **Kalender:** Google Calendar (adapter) atau kalender tiruan untuk demo.
- Komunikasi melalui jaringan internet; HTTPS/TLS dilayani reverse proxy pada saat deployment.

### 2.5 Batasan
1. Sistem bergantung pada konektivitas jaringan dan kejujuran/keakuratan input pengguna (karena itu ada fitur lapor dan moderasi).
2. **Tidak ada pendaftaran mandiri dan tidak ada "lupa kata sandi" mandiri:** akun dibuat oleh admin dengan email kampus (`@student.telkomuniversity.ac.id` / `@telkomuniversity.ac.id`); kata sandi sementara wajib diganti pada login pertama. (SSO Telkom University tidak tersedia bagi pengembang; autentikasi dirancang berlapis sehingga adapter SSO dapat dipasang kemudian.)
3. Integrasi Google Calendar membutuhkan kredensial milik organisasi; tanpa itu dipakai kalender tiruan.
4. Peta digital kampus tidak diimplementasikan; lokasi ditampilkan sebagai gedung, lantai, dan alamat.
5. Ekspor laporan tersedia dalam format Excel (.xlsx) dan CSV; PDF tidak tersedia.

### 2.6 Asumsi dan Dependensi
1. Kebijakan infrastruktur kampus atau ketidaktersediaan layanan eksternal (Google Calendar, FCM) dapat memengaruhi sebagian fitur; sistem tetap berjalan dengan data terakhir (fallback) dan menampilkan peringatan.
2. Server dan basis data diasumsikan aktif dan dikelola dengan baik.
3. Koneksi pengguna dapat tidak stabil; klien menampilkan status gagal-muat dengan tombol "Coba lagi".
4. Jam operasional ruangan untuk perhitungan utilisasi diasumsikan 07.00–21.00 WIB (14 jam).

---

## 3. Deskripsi Rinci Perangkat Lunak
### 3.1 Deskripsi Kebutuhan
#### 3.1.1 Kebutuhan Fungsional
| Kode | Nama | Deskripsi (perilaku final) |
|---|---|---|
| FR-U01 | Pencarian Ruangan | Pencarian berdasarkan kata kunci, gedung, lantai, kapasitas minimum, fasilitas (multi-pilih), dan filter "hanya yang tersedia"; hasil berstatus real-time dan berpaginasi. Riwayat pencarian dan ruangan tersimpan tersedia. |
| FR-U02 | Status Ketersediaan | Status **Tersedia / Dipesan / Terisi** diperbarui real-time (≤ 1 dtk) tanpa refresh. Status dihitung dengan prioritas: **Admin > check-in aktif > input manual (TTL 30 mnt) > reservasi/kalender > Tersedia**. Status selalu ditampilkan dengan ikon dan label teks, tidak hanya warna. |
| FR-U03 | Input Crowdsourcing | Tombol "Saya masuk", "Saya keluar", dan "Masih terisi" pada detail ruangan memperbarui status; status manual kedaluwarsa setelah 30 menit tanpa konfirmasi; input yang kalah prioritas dicatat tetapi tidak mengubah status. |
| FR-U04 | Booking, Check-in/out | Booking tanggal/jam/durasi (30–240 menit; maks 5 booking mendatang, maks 30 hari ke depan), langsung terkonfirmasi bila tidak bentrok (tanpa double-booking); batal sebelum check-in. Check-in dibuka 15 menit sebelum mulai, dengan **pindai QR ruangan** (atau kode manual / tanpa QR, ditandai tidak terverifikasi) atau walk-in (default 60 menit). Pengingat 10 menit sebelum habis; **auto check-out** saat waktu habis; booking yang tidak di-check-in ditandai tidak hadir (no-show). |
| FR-U05 | Lapor Ketidaksesuaian | Laporan berkategori (status tidak sesuai, kerusakan fasilitas, kebersihan, lainnya) dengan catatan dan foto opsional; maksimum 5 laporan menunggu; dapat dibatalkan selama belum ditinjau. Hasil tinjauan diberitahukan lewat notifikasi. |
| FR-U06 | Integrasi Kalender | Jadwal gabungan (reservasi internal + acara kalender organisasi) per hari dan per bulan; bila sinkronisasi gagal, data terakhir tetap dipakai dengan peringatan "STALE". |
| FR-A01 | Manajemen Data Ruangan | Admin menambah, mengubah, dan menghapus (dengan konfirmasi; hapus = soft delete) ruangan: nomor, nama, gedung, lantai, kapasitas, fasilitas, foto, status aktif; kode QR dihasilkan, ditampilkan, diunduh, dan dicetak. |
| FR-A02 | Validasi & Moderasi | Antrean laporan; **Valid** (dengan catatan opsional; laporan status tidak sesuai mengoreksi status ruangan) atau **Tidak valid** (alasan wajib, diteruskan ke pelapor); riwayat tinjauan; antrean anomali check-in dengan "Tandai selesai". |
| FR-A03 | Manajemen Akun | Admin menambah, mengubah, menonaktifkan/mengaktifkan, mereset kata sandi, dan menghapus (soft delete) akun; konfirmasi untuk aksi merusak; kata sandi sementara tampil sekali. Penonaktifan berlaku seketika dan membatalkan booking mendatang. |
| FR-A04 | Laporan Pemanfaatan | Filter rentang tanggal, gedung, ruangan; KPI (sesi, jam pakai, rata-rata durasi, pengguna unik, tingkat utilisasi), grafik per ruangan dan per hari, heatmap jam×hari, tabel sesi; laporan crowdsourcing; **ekspor Excel/CSV**. |
| FR-X01 | Prediksi Keramaian | Peluang terisi per jam pada tanggal tertentu dari frekuensi historis 8 minggu terakhir, dengan tingkat keyakinan dan "waktu paling lengang". |
| FR-X02 | Deteksi Anomali | Sesi dengan durasi tidak wajar atau melebihi batas ditandai otomatis dan masuk antrean admin. |
| FR-X03 | Rekomendasi Ruangan | Rekomendasi ruangan tersedia berdasarkan riwayat, ruangan tersimpan, kapasitas/fasilitas, dan prediksi, lengkap dengan alasan. |
| FR-S01 | Autentikasi & Akun Sendiri | Login email kampus + kata sandi; sesi dengan token yang diperbarui otomatis; ganti kata sandi (wajib untuk sandi sementara); logout; pembatasan percobaan login. |
| FR-S02 | Notifikasi | Notifikasi in-app (badge, daftar, tandai dibaca) + push FCM: pengingat booking/check-out, hasil tinjauan laporan, ruangan tersimpan menjadi tersedia, pembatalan oleh admin. |
| FR-S03 | Fitur Pendukung | Ruangan tersimpan, riwayat pencarian, Customer service (FAQ + hubungi admin), pengaturan tema terang/gelap, audit log aktivitas admin (hanya baca, tidak dapat diubah). |

#### 3.1.2 Kebutuhan Non-Fungsional
| Kode | Kriteria | Deskripsi / target |
|---|---|---|
| NFR-U01 | Usability | Mudah dipakai tanpa pelatihan; intuitif, konsisten, responsif mobile dan desktop; **SUS ≥ 80**. |
| NFR-P01 | Performance | Status ruangan tampil ≤ 2 detik setelah permintaan; sinkron real-time ≤ 1 detik. |
| NFR-S01 | Security | Komunikasi terenkripsi HTTPS/TLS ≥ 1.2; data hanya untuk pengguna terautentikasi. |
| NFR-C01 | Compatibility | Browser Chrome/Firefox/Edge/Safari versi 2022+; Android 10+; iOS 13+. |
| NFR-SC01 | Scalability | Minimal 500 pengguna aktif bersamaan tanpa penurunan performa signifikan. |
| NFR-A01 | Aksesibilitas (tambahan) | Target sentuh ≥ 48 dp, label semantik, kontras teks AA, status bukan hanya warna, mendukung teks diperbesar 150%. |

### 3.2 Pemodelan Analisis
#### 3.2.1 Diagram Use Case
```mermaid
flowchart LR
  M([Mahasiswa]) --- UC1[UC1 Mencari ruangan]
  M --- UC2[UC2 Melihat status]
  M --- UC3[UC3 Memperbarui status manual]
  M --- UC4[UC4 Booking & check-in/out]
  M --- UC5[UC5 Melaporkan ketidaksesuaian]
  M --- UC6[UC6 Melihat jadwal / kalender]
  A([Admin]) --- UC7[UC7 Mengelola data ruangan]
  A --- UC8[UC8 Moderasi & validasi]
  A --- UC9[UC9 Mengelola akun]
  A --- UC10[UC10 Laporan pemanfaatan]
  A --- UC6
  G([Google Calendar]) -.-> UC6
```
Setiap use case dipetakan ke kebutuhan: UC1→FR-U01, UC2→FR-U02, UC3→FR-U03, UC4→FR-U04, UC5→FR-U05, UC6→FR-U06, UC7→FR-A01, UC8→FR-A02, UC9→FR-A03, UC10→FR-A04. Autentikasi (FR-S01) adalah prasyarat seluruh use case.

#### 3.2.2 Skenario Use Case
Semua skenario di bawah telah diuji otomatis (E2E dan tes API; lihat Bab 5 dan DPPL Bab 5). "Sistem menampilkan pesan" berarti pesan berbahasa Indonesia pada layar.

**UC1 — Mencari Ruangan (FR-U01)**
| | |
|---|---|
| Aktor / Pra | Mahasiswa; sudah login. |
| Pasca | Daftar ruangan sesuai kriteria tampil dengan status terkini. |
| Skenario utama | 1. Mahasiswa membuka tab **Cari**. 2. Mengetik kata kunci dan/atau memilih filter (gedung, kapasitas, fasilitas, hanya yang tersedia) lalu mengirim. 3. Sistem memfilter ruangan (aktif, tidak dihapus), menghitung status tiap ruangan, dan mengurutkannya. 4. Sistem menampilkan daftar berpaginasi (gulir untuk memuat lagi) dan mencatat kata kunci pada riwayat. |
| Alternatif | **Tidak ada hasil:** sistem menampilkan "Ruangan tidak ditemukan — coba kata kunci lain atau longgarkan filter" dengan opsi mengatur ulang filter. **Gagal memuat:** pesan galat + "Coba lagi". Mahasiswa dapat memilih riwayat pencarian, menghapus riwayat, atau menyimpan ruangan (ikon simpan). |

**UC2 — Melihat Status Ketersediaan (FR-U02)**
| | |
|---|---|
| Pra / Pasca | Login; sedang melihat daftar/detail ruangan. Badge status berubah tanpa refresh. |
| Skenario utama | 1. Mahasiswa membuka Beranda/Cari/Detail. 2. Aplikasi memuat status dan berlangganan pembaruan (WebSocket). 3. Saat status berubah (check-in orang lain, override admin, reservasi dimulai, TTL habis), server menghitung ulang dan menyiarkan. 4. Badge (ikon + label) berubah ≤ 1 detik; Detail menampilkan sumber dan rentang waktunya. |
| Alternatif | Koneksi real-time terputus: aplikasi tetap menampilkan data terakhir dan memuat ulang saat pengguna menarik untuk menyegarkan. |

**UC3 — Memperbarui Status Ruangan Secara Manual (FR-U03)**
| | |
|---|---|
| Pra / Pasca | Login; sedang di detail ruangan yang dituju. Status baru tercatat dengan waktu server dan masa berlaku 30 menit. |
| Skenario utama | 1. Mahasiswa menekan **Saya masuk**. 2. Sistem mencatat peristiwa status manual (prioritas di bawah check-in dan admin). 3. Status ruangan menjadi *Terisi* dan disiarkan ke semua klien. 4. Saat keluar, mahasiswa menekan **Saya keluar** → status kembali dihitung dari sumber lain (umumnya *Tersedia*). |
| Alternatif | **Masih terisi:** memperpanjang masa berlaku. **Kalah prioritas:** bila admin/check-in sudah menentukan status, sistem menyatakan "Laporan Anda tercatat, tetapi status ditentukan sumber lain". **Status kedaluwarsa:** setelah 30 menit tanpa konfirmasi status manual dibatalkan otomatis. |

**UC4 — Booking dan Check-in/out (FR-U04)**
| | |
|---|---|
| Pra | Login; ruangan aktif. Untuk check-in: pengguna berada di ruangan (QR) dan tidak punya sesi aktif lain. |
| Pasca | Booking/sesi tercatat; saat check-out ruangan kembali tersedia; pengingat dijadwalkan. |
| Skenario booking | 1. Dari Detail, tekan **Pesan sekarang**. 2. Pilih tanggal, jam mulai (kelipatan 30 menit), dan durasi (30–240 menit; dibatasi celah kosong berikutnya). 3. Sistem menolak slot lewat/bentrok; bila valid, membuat booking **terkonfirmasi** dengan kode (mis. MR-20481). 4. Layar sukses menampilkan kode dan jam check-in dibuka. 5. Booking dapat dibatalkan dari **Pesanan saya**. |
| Skenario check-in | 1. Tekan **Check-in dengan QR** (atau dari booking yang sudah dibuka). 2. Pindai QR di pintu (atau masukkan kode manual / pilih "tanpa QR"). 3. Sistem memvalidasi kode ruangan, jendela waktu (dibuka 15 menit sebelum mulai), dan bentrok; mencatat waktu check-in dan menandai terverifikasi bila QR. 4. Layar sesi aktif menampilkan hitung mundur. 5. 10 menit sebelum habis sistem mengirim pengingat. 6. **Check Out** (dengan konfirmasi) mengakhiri sesi dan ruangan menjadi tersedia. |
| Alternatif | **Bentrok:** "Slot waktu ini sudah dipesan. Pilih waktu lain." **QR salah:** "Kode QR tidak dikenali. Pastikan memindai QR ruangan MyRuang." **Terlalu awal:** tombol nonaktif + "Check-in dibuka HH:mm". **Tidak check-out:** sistem melakukan auto check-out saat waktu habis dan memberi notifikasi. **Tidak hadir:** booking yang tak di-check-in ditandai no-show. **Walk-in:** durasi default 60 menit, dipendekkan bila bentrok jadwal berikutnya. |

**UC5 — Melaporkan Ketidaksesuaian (FR-U05)**
| | |
|---|---|
| Pra / Pasca | Login; sedang melihat ruangan. Laporan berstatus *Menunggu* dan admin diberi notifikasi. |
| Skenario utama | 1. Dari Detail tekan ikon **Lapor**. 2. Pilih jenis masalah; untuk "status tidak sesuai" pilih status yang benar; isi catatan; opsional tambah foto (≤ 5 MB, JPG/PNG/WebP). 3. Kirim laporan. 4. Sistem memvalidasi, menyimpan, dan menampilkan konfirmasi dengan kode laporan (mis. RP-1042). |
| Alternatif | **Validasi:** kategori "lainnya/kerusakan" wajib catatan ≥ 5 karakter. **Batas:** maksimum 5 laporan menunggu dan tidak boleh duplikat. **Foto tak valid:** ditolak dengan pesan. **Batal:** pelapor dapat membatalkan selama belum ditinjau. |

**UC6 — Melihat Jadwal / Integrasi Kalender (FR-U06)**
| | |
|---|---|
| Pra / Pasca | Login; admin telah menghubungkan kalender dan memetakan ruangan (untuk acara organisasi). Jadwal gabungan tampil. |
| Skenario utama | 1. Mahasiswa membuka tab **Kalender**. 2. Sistem memuat titik acara per hari dalam bulan. 3. Memilih tanggal → daftar jadwal gabungan (reservasi + acara kalender) dengan penanda milik sendiri; ruangan yang tersedia hari ini ditampilkan. 4. Ruangan yang terjadwal kalender tampil *Dipesan* pada status real-time. |
| Alternatif | **Sinkronisasi gagal:** sistem memakai data terakhir dan menampilkan peringatan "Kalender gagal disinkronkan…" (STALE). **Belum ada kalender:** hanya reservasi internal yang tampil. **Admin:** menghubungkan kalender (Google/tiruan), memetakan ruangan, sinkron manual, melihat status dan galat terakhir. |

**UC7 — Mengelola Data Dasar Ruangan (FR-A01)**
| | |
|---|---|
| Pra / Pasca | Admin login (web). Data ruangan tersimpan, kode QR tersedia, tercatat di audit log. |
| Skenario utama | 1. Admin membuka **Ruangan** dan mencari/memfilter daftar. 2. **Tambah ruangan:** isi gedung, nomor, nama, lantai, kapasitas, fasilitas, status aktif → simpan. 3. Sistem memvalidasi dan menyimpan; toast "Ruangan ditambahkan." 4. **Edit:** ubah data → simpan. 5. **QR:** buka dialog kode QR → unduh PNG atau cetak. 6. **Hapus:** konfirmasi "Hapus ruangan?" → ruangan dihapus (soft delete) dan pemesanan mendatang dibatalkan. 7. Foto ruangan dapat ditambah/dihapus setelah ruangan ada. |
| Alternatif | **Validasi gagal:** pesan per kolom (nomor wajib, kapasitas wajib). **Nomor ganda pada gedung yang sama:** galat pada kolom Nomor. **Batal** pada konfirmasi: tidak ada perubahan. |

**UC8 — Memoderasi Laporan & Validasi Data (FR-A02)**
| | |
|---|---|
| Pra / Pasca | Admin login; ada laporan menunggu. Laporan ditinjau sekali; pelapor menerima notifikasi; status ruangan terkoreksi bila perlu. |
| Skenario utama | 1. Admin membuka **Moderasi** (tab Crowdsourcing menampilkan antrean, terlama dulu). 2. Memilih laporan → panel detail (pelapor, ruangan, kategori, catatan, foto bukti). 3a. **Valid:** catatan opsional → sistem menandai valid; untuk "status tidak sesuai" status ruangan dikoreksi sementara. 3b. **Tidak valid:** modal, alasan wajib → sistem menandai tidak valid. 4. Sistem mengirim notifikasi hasil ke pelapor dan menyegarkan antrean. |
| Alternatif | **Sudah ditinjau admin lain:** pesan galat dan antrean dimuat ulang. **Alasan kosong:** validasi klien. **Tab Riwayat/Anomali:** melihat hasil tinjauan dan menandai anomali selesai. |

**UC9 — Mengelola Akun (FR-A03)**
| | |
|---|---|
| Pra / Pasca | Admin login. Akun berubah; aksi tercatat di audit log. |
| Skenario utama | 1. Admin membuka **Akun**, memilih tab peran, mencari. 2. **Tambah akun:** nama, email kampus, peran (kata sandi opsional) → sistem membuat akun dan menampilkan **kata sandi sementara satu kali**. 3. Mahasiswa pertama kali login, wajib mengganti kata sandi. 4. **Nonaktifkan/aktifkan:** konfirmasi → akun nonaktif tidak dapat login dan token lama ditolak seketika; pemesanan mendatang dibatalkan. 5. **Reset kata sandi:** konfirmasi → kata sandi sementara baru. 6. **Hapus:** konfirmasi → soft delete. |
| Alternatif | **Email tidak berdomain kampus/duplikat:** galat pada kolom Email. **Menonaktifkan/menghapus admin aktif terakhir:** ditolak ("Tidak bisa: ini satu-satunya admin aktif"); tombol tidak tersedia untuk akun sendiri. |

**UC10 — Melihat Laporan Pemanfaatan (FR-A04)**
| | |
|---|---|
| Pra / Pasca | Admin login; ada data sesi. Laporan tampil dan dapat diunduh. |
| Skenario utama | 1. Admin membuka **Laporan** (default 30 hari terakhir WIB). 2. Mengatur tanggal dari/sampai, gedung, ruangan. 3. Sistem menampilkan KPI, grafik (per ruangan, per hari), heatmap jam×hari, dan tabel sesi (setiap grafik punya tabel data alternatif). 4. Tab **Crowdsourcing** menampilkan statistik laporan. 5. **Ekspor** → Excel (.xlsx) atau CSV. |
| Alternatif | **Periode tanpa data:** "Tidak ada data". **Rentang terbalik/tanggal mustahil/terlalu panjang:** ditolak dengan pesan. **Gagal memuat:** "Coba lagi". |

#### 3.2.3 Diagram Kelas
Diagram kelas lengkap dan skema basis data ada pada DPPL Bab 3 dan Lampiran B (ERD).

---

## 4. Kebutuhan Lain-lain
### 4.1 Antarmuka Pengguna
1. **Responsif & cepat:** muat status < 1 detik pada jaringan normal; indikator memuat (skeleton) dan status kosong/galat disediakan di tiap layar.
2. **Aksi utama satu ketukan:** "Saya masuk/keluar", "Check-in dengan QR", dan "Pesan sekarang" tampil menonjol di Detail ruangan.
3. **Pencarian efisien:** filter gedung, kapasitas, fasilitas, hanya-yang-tersedia, serta riwayat pencarian.
4. **Konsol admin:** dashboard KPI dengan grafik tren, tabel fleksibel (cari, filter, urut, paginasi) untuk ruangan, akun, moderasi, dan audit.
5. **Identitas visual:** warna merek merah Telkom `#B6252A`; status Tersedia hijau, Dipesan kuning, Terisi merah selalu bersama ikon dan teks; tombol berbahaya berupa outline merah tua dengan ikon; mode terang dan gelap pada mobile. Desain acuan: Figma `uKXOoA496iPIR123daqVIQ` (tidak dilampirkan ulang di sini).

### 4.2 Antarmuka Perangkat Keras
1. **Kamera:** pemindaian QR ruangan untuk check-in (jalur cepat) dan sebagai bukti kehadiran. Kamera/galeri untuk foto laporan.
2. **Notifikasi push:** FCM ke perangkat untuk pengingat dan hasil tinjauan (membutuhkan konfigurasi Firebase pada deployment).
3. **Server:** latensi rendah untuk pembaruan real-time (terukur pada Bab 5).

### 4.3 Antarmuka Perangkat Lunak
1. **Kalender digital:** adapter Google Calendar (hanya baca; kredensial OAuth disimpan terenkripsi AES-256-GCM) dan adapter tiruan untuk pengembangan/demo.
2. **FCM** untuk push; **SSO Telkom University** disediakan sebagai titik ekstensi (antarmuka penyedia autentikasi) bila kelak tersedia.

### 4.4 Antarmuka Komunikasi
1. **REST/JSON** `/api/v1` (kontrak mesin-terbaca `docs/api/openapi.json`) dan **Socket.IO** untuk `room:status` dan `notification:new`.
2. **Keamanan:** HTTPS/TLS ≥ 1.2 pada reverse proxy; header keamanan (HSTS, nosniff, X-Frame-Options) pada server; CSP pada build admin; token akses berumur 15 menit + token penyegar terotasi dengan deteksi pemakaian ulang.
3. **Penanganan konflik:** waktu server sebagai acuan; prioritas **Admin > check-in > manual > reservasi/kalender**; booking dijaga constraint basis data agar tidak ada tumpang tindih; semua peristiwa status dicatat.

### 4.5 Fitur Sistem Cerdas
Seluruhnya berbasis statistik/heuristik sederhana (bukan model pembelajaran mesin):
1. **Prediksi (FR-X01):** frekuensi keterisian per jam pada hari yang sama selama 8 pekan terakhir; keyakinan RENDAH/SEDANG/TINGGI menurut jumlah pekan berdata.
2. **Anomali (FR-X02):** aturan durasi (terlalu lama, terlalu singkat, melebihi batas) dan status yang berganti-ganti → antrean admin.
3. **Rekomendasi (FR-X03):** skor dari status saat ini, kecocokan kapasitas/fasilitas, ruangan tersimpan/riwayat, dan prediksi 2 jam ke depan, dengan alasan tertulis.

---

## 5. Status Pemenuhan Kebutuhan (hasil pengujian, 4 Des 2026)
### 5.1 Fungsional
| Kebutuhan | Bukti uji |
|---|---|
| FR-U01–U06, FR-A01–A04, FR-X01–X03, FR-S01–S03 | Tes backend 246 (cakupan baris 97,9%, cabang 90,1%), mobile 110, admin 78; kontrak API vs OpenAPI tanpa penyimpangan; **E2E**: Playwright 19/19 (Chrome dan Edge) memetakan UC1–UC10, serta skenario UI Flutter utuh ↔ backend nyata (masuk, ganti sandi, cari, status real-time, check-in QR, check-out). |
### 5.2 Non-Fungsional
| NFR | Hasil | Status |
|---|---|---|
| NFR-SC01 (500 pengguna) | 504 koneksi WebSocket serentak, 0 galat, tetap terhubung di bawah beban REST | Terpenuhi (satu mesin) |
| NFR-P01 sinkron ≤ 1 dtk | propagasi status admin→504 klien p50 32 ms, p99 55 ms | Terpenuhi |
| NFR-P01 tampil ≤ 2 dtk | REST p99 < 0,9 dtk pada 200 koneksi bersamaan | Terpenuhi |
| NFR-S01 | tanpa token → 401 pada seluruh rute terlindungi; header keamanan, CSP admin; **TLS dikonfigurasi saat deployment** | Sebagian (TLS pada deployment) |
| NFR-C01 | Admin: Chrome 158 dan Edge 158 lulus; Android minSdk 29, iOS 13; Firefox/Safari dan perangkat nyata belum diuji | Sebagian |
| NFR-U01 | Paket SUS siap (`docs/test/sus-kit.md`); **belum diukur** dengan responden | Belum diukur |
| NFR-A01 | Audit otomatis target sentuh, label, kontras, teks 150% pada layar mobile utama; axe-core pada halaman admin; TalkBack/VoiceOver manual belum | Terpenuhi (otomatis) |
Laporan lengkap: `docs/test/9.1` s.d. `9.4`.

---

## Lampiran A: Keputusan dan Penyimpangan terhadap SKPL Revisi A
| # | SKPL A | Keputusan final | Alasan |
|---|---|---|---|
| A-1 | Autentikasi SSO Telkom University | Email kampus + kata sandi (bcrypt, JWT), akun dibuat admin; titik ekstensi SSO | SSO tak dapat diakses pengembang/mahasiswa umum |
| A-2 | Admin "menyetujui" pemesanan | Booking mandiri langsung terkonfirmasi; admin dapat membatalkan; persetujuan manual = opsi konfigurasi | Mengurangi beban admin; judul aplikasi menyebut booking |
| A-3 | Istilah status campur | Satu set: Tersedia / Dipesan / Terisi (+ sumber status) | Konsistensi |
| A-4 | Admin hanya (non)aktifkan akun | Tambah, ubah, nonaktifkan, reset sandi, hapus (soft delete + audit) | Sesuai skenario UC9 |
| A-5/A-6 | Masa berlaku status manual & durasi check-in tak ditentukan | TTL 30 menit; durasi 30–240 menit, default 60; pengingat 10 menit | Kepastian perilaku |
| A-7/A-8 | Pencarian hanya status Available; sinkron kalender menimpa status | Pencarian menampilkan semua status (filter "hanya tersedia"); status diturunkan berprioritas, tidak ditimpa | Keamanan kueri & konsistensi |
| A-10 | Kategori laporan hanya "status tidak sesuai" | + kerusakan fasilitas, kebersihan, lainnya; foto opsional | Selaras dengan DPPL |
| A-11 | Fitur cerdas (4.5) tanpa FR | FR-X01–X03, heuristik statistik | Memenuhi SKPL 4.5 secara terukur |
| A-12 | "Berada di ruangan" tanpa mekanisme | QR ruangan sebagai bukti; tanpa QR ditandai tidak terverifikasi | Kejelasan bukti kehadiran |
| A-13 | Fitur DPPL tanpa FR (simpan, riwayat, bantuan) | FR-S03 | Keutuhan pengalaman pengguna |
| A-16 | Dashboard minta grafik, UC10 hanya tabel | Tabel + grafik + heatmap | Selaras SKPL 4.1 |
| A-17 | Kalender "Google" vs "organisasi jika ada" | Adapter Google + tiruan; admin memetakan kalender→ruangan; token refresh ditempel manual (tanpa alur OAuth interaktif) | Keterbatasan kredensial |
| A-18 | Notifikasi admin tanpa kanal | Notifikasi in-app + real-time | Kejelasan |
| — | Laravel/MySQL, web+mobile hybrid | Node.js/Fastify, PostgreSQL 16, Flutter (mobile), React (admin) | Pilihan teknologi final |
| — | "Digital map kampus" | Tidak dibuat; daftar + detail lokasi (gedung, lantai, alamat) | Di luar cakupan waktu; tak ada data geospasial |
| — | Ekspor laporan | Excel dan CSV (tanpa PDF) | Cukup untuk kebutuhan FR-A04 |

## Lampiran B: Model Analisis
- **ERD dan skema relasi:** lihat DPPL Bab 3 / `docs/design/erd.md` (20 tabel + 1 view).
- **Alur status ruangan:** Admin > check-in aktif > manual (TTL) > reservasi/kalender > Tersedia (DPPL Bab 3.3).

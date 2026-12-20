# Isi Slide Presentasi MyRuang

## Instruksi untuk Gemini (tempel bersama isi di bawah)

> Buatkan slide presentasi 16:9 berbahasa Indonesia dari naskah di bawah, satu bagian "Slide" menjadi satu halaman.
> Warna utama merah `#B6252A`, warna teks navy `#2B3145`, latar putih. Font Plus Jakarta Sans untuk judul, Inter untuk isi.
> Gaya bersih dan akademik, teks ringkas, gunakan ikon, diagram, dan tabel bila cocok.
> Jangan menambah, mengubah, atau mengarang angka, fitur, nama, atau hasil uji. Bagian "Visual" adalah petunjuk tata letak, bukan teks slide.
> Tempat screenshot diberi kotak kosong berlabel nama berkasnya.

---

## Slide 1: Sampul
**MyRuang**
Aplikasi Pantau dan Booking Ruangan Kosong Telkom University

IMPLEMENTASI DAN PENGUJIAN PERANGKAT LUNAK
BS1IF-48-REG07 [IBD]

- Muhammad Vivaldi Rasyid (103012400249)
- Salman Baihaqi (103012400008)
- Dzikra Langit Nandiasa (103012430053)

S1 Informatika · Fakultas Informatika · Universitas Telkom · 2026

**Visual:** logo MyRuang (`docs/design/logo/`).

## Slide 2: Tim dan Peran
| Nama | Peran |
|---|---|
| Salman Baihaqi | Ketua Tim / Manajer Proyek |
| Muhammad Vivaldi Rasyid | Programmer Web dan Android |
| Dzikra Langit Nandiasa | Perwakilan Pengguna (penguji UAT) |

## Slide 3: Latar Belakang
**Mencari ruangan kosong masih manual**
- Mahasiswa harus berkeliling gedung atau mengecek ruang roster.
- Pencarian dapat memakan waktu 30–60 menit.
- Tidak ada informasi status ruangan secara langsung.
- Jadwal bisa bentrok saat ruangan dipakai untuk responsi, kelas pengganti, atau belajar kelompok.

## Slide 4: Solusi dan Tujuan
**MyRuang: cek, pesan, dan check-in ruangan dari satu aplikasi**
- Status ruangan real-time: **Tersedia**, **Dipesan**, **Terisi**.
- Data gabungan: reservasi, check-in, laporan pengguna, kalender, dan keputusan admin.
- Aplikasi mobile untuk mahasiswa, dasbor web untuk admin.
- Tujuan: mempercepat pencarian, memaksimalkan pemakaian fasilitas, mengurangi konflik ruangan.

## Slide 5: Pengguna dan Use Case
| Mahasiswa (mobile) | Admin (web) |
|---|---|
| UC1 Mencari ruangan | UC7 Mengelola data ruangan |
| UC2 Melihat status ruangan | UC8 Moderasi dan validasi laporan |
| UC3 Memperbarui status manual | UC9 Mengelola akun |
| UC4 Booking dan check-in/out | UC10 Laporan pemanfaatan |
| UC5 Melaporkan ketidaksesuaian | |
| UC6 Jadwal dan kalender | |

**Visual:** diagram use case dengan dua aktor, ditambah Google Calendar sebagai sistem eksternal pada UC6.

## Slide 6: Kebutuhan Non-Fungsional
| Aspek | Target |
|---|---|
| Performa | Status tampil ≤ 2 detik, sinkron real-time ≤ 1 detik |
| Skalabilitas | Minimal 500 pengguna bersamaan |
| Keamanan | HTTPS/TLS ≥ 1.2, data hanya untuk pengguna terautentikasi |
| Kompatibilitas | Android 10+, iOS 13+, Chrome/Firefox/Edge/Safari 2022+ |
| Usability | Skor SUS ≥ 80 |

## Slide 7: Arsitektur Sistem
Client–server tiga lapis dengan kanal real-time.
- **Klien:** aplikasi mobile Flutter, web admin React.
- **Server:** REST API (`/api/v1`), Socket.IO, scheduler (auto check-out, pengingat, sinkron kalender).
- **Data:** PostgreSQL 16.
- **Layanan eksternal (lewat adapter):** Google Calendar, Firebase Cloud Messaging.

**Visual:** diagram blok: Mobile + Web → REST API / Socket.IO → Modul layanan → PostgreSQL; cabang ke Google Calendar dan FCM.

## Slide 8: Teknologi
| Bagian | Teknologi |
|---|---|
| Mobile | Flutter, Riverpod, go_router, Dio |
| Backend | Node.js, TypeScript, Fastify 5, Zod, Prisma 6, Socket.IO |
| Web admin | React 19, Vite, Tailwind CSS v4, TanStack Query, Recharts |
| Database | PostgreSQL 16 (Docker Compose) |
| Desain | Figma |
| Pengujian | Vitest, Flutter test, Playwright |

## Slide 9: Perancangan Data dan Logika Status
- Basis data: **20 tabel + 1 view**.
- Status ruangan tidak disimpan, tetapi **dihitung** berdasarkan prioritas:
  **Admin > Check-in aktif > Input manual (berlaku 30 menit) > Reservasi/Kalender > Tersedia**
- Booking ganda dicegah oleh constraint di database.
- Audit log hanya bisa ditambah, tidak bisa diubah.

**Visual:** tangga prioritas status dari atas ke bawah.

## Slide 10: Implementasi Aplikasi Mobile
- Pencarian dengan filter gedung, kapasitas, fasilitas.
- Detail ruangan: status real-time dan prediksi keramaian.
- Booking tanpa bentrok, check-in/out dengan QR atau kode manual.
- Lapor ketidaksesuaian dengan foto, jadwal, notifikasi, ruangan tersimpan.

**Visual:** `docs/screenshots/mobile-03-beranda.png`, `mobile-04-cari.png`, `mobile-05-detail.png`, `mobile-06-booking.png`, `mobile-07-jadwal.png`

## Slide 11: Implementasi Dasbor Admin
- Ringkasan pemanfaatan ruangan.
- Pengelolaan ruangan dan cetak QR.
- Moderasi laporan dan antrean anomali.
- Pengelolaan akun, kalender, audit log.
- Laporan dengan grafik, heatmap, ekspor Excel/CSV.

**Visual:** `docs/screenshots/admin-01-dashboard.png`, `admin-02-ruangan.png`, `admin-03-moderasi.png`, `admin-04-laporan.png`

## Slide 12: Fitur Cerdas dan Keamanan
**Fitur cerdas (berbasis statistik, bukan machine learning)**
- Prediksi keramaian per jam dari data 8 minggu terakhir.
- Deteksi anomali durasi check-in.
- Rekomendasi ruangan sesuai riwayat dan preferensi.

**Keamanan**
- Kata sandi di-hash (bcrypt), token akses 15 menit, hak akses per peran.
- Pembatasan percobaan login, validasi input dan file unggahan.

## Slide 13: Strategi Pengujian
| Tingkat | Cakupan |
|---|---|
| Unit dan database | Fungsi inti dan constraint database |
| API dan widget | Kontrak API, komponen UI, aksesibilitas |
| End-to-End | Alur UC1–UC10 pada sistem yang berjalan nyata |
| Non-fungsional | Uji beban, keamanan dasar, kompatibilitas |
| UAT | Penerimaan oleh perwakilan pengguna |

**Visual:** piramida pengujian.

## Slide 14: Hasil Pengujian Otomatis
| Bagian | Hasil |
|---|---|
| Backend | 250 tes |
| Web admin | 78 tes |
| Mobile | 110 tes |
| End-to-End (Playwright) | 19/19 lulus, di Chrome dan Edge |

**Visual:** empat angka besar.

## Slide 15: Hasil Uji Non-Fungsional
| Pengujian | Hasil |
|---|---|
| Koneksi WebSocket bersamaan | 504 koneksi, 0 galat |
| Penyebaran perubahan status (p99) | 55 ms |
| Respons REST (p99, 200 koneksi) | di bawah 0,9 detik |
| Kompatibilitas web admin | Chrome dan Edge lulus |

Catatan: diukur di satu mesin pengembang.

## Slide 16: User Acceptance Test (11 Desember 2026)
| Aplikasi | Lulus | Belum lulus |
|---|---|---|
| Dasbor web admin | 33 dari 34 skenario | Google Calendar asli |
| Aplikasi mahasiswa (diuji pada Flutter versi web di Chrome) | 25 dari 28 skenario | Pindai QR kamera, foto dari kamera, push notification |

Skenario yang belum lulus membutuhkan kamera perangkat atau kredensial layanan eksternal.

## Slide 17: Bug yang Ditemukan dan Diperbaiki
| Temuan | Perbaikan |
|---|---|
| Aksi ubah/hapus di web admin terblokir CORS | Metode CORS dilengkapi |
| Simpan, batalkan, check-out gagal di mobile | Header request tanpa isi diperbaiki |
| Tertahan di layar ganti kata sandi | Alur navigasi diperbaiki |
| Tanggal mustahil (31 Februari) diterima | Validasi tanggal ditambah |
| Foto laporan tidak tampil di web admin | Kebijakan header sumber daya diperbaiki |

Pelajaran: tes dengan data tiruan tidak cukup, pengujian pada sistem nyata menemukan bug lintas lapisan.

## Slide 18: Keterbatasan dan Pengembangan Selanjutnya
| Keterbatasan | Rencana |
|---|---|
| Google Calendar dan FCM belum diuji ke layanan asli | Konfigurasi kredensial resmi |
| Login memakai akun buatan admin | Integrasi SSO Telkom University |
| Belum diuji di HP fisik | Uji kamera QR dan notifikasi |
| Skor SUS belum diukur | Survei minimal 5 responden |
| Server satu instance, TLS belum dipasang | Deployment dengan HTTPS |

## Slide 19: Demo Aplikasi
1. Admin menambah akun dan ruangan, lalu membuat QR.
2. Mahasiswa login, mencari ruangan, melihat status.
3. Booking, check-in dengan kode, check-out.
4. Mahasiswa melapor, admin memvalidasi, notifikasi diterima.
5. Admin melihat laporan dan mengekspor Excel.

## Slide 20: Kesimpulan
- MyRuang memenuhi 10 use case untuk mahasiswa dan admin.
- Status ruangan tampil real-time dengan aturan prioritas yang jelas.
- Pengujian bertingkat menunjukkan sistem berjalan sesuai kebutuhan, dengan keterbatasan pada layanan eksternal dan perangkat fisik.

**Terima kasih. Ada pertanyaan?**
